import {
  applyAutomations,
  applyBotChats,
  applyBotItemsScoped,
  applyBotList,
  applyInbox,
  applyInboxBackfill,
  applyRunList,
  applyStatus,
  applyWorkerList,
  applyWorktreePs,
  asObj,
  pruneSnapshotState,
  rebaselineSnapshot,
  removeBot,
} from './normalize.ts';
import { type CliEnvelope, type OrcaClient, OrcaCliError } from './orca-cli.ts';
import { type PairedMachine, readPairedMachines } from './paired-machines.ts';
import { scrubAll } from './redact.ts';
import { type WorldSnapshot, createEmptySnapshot } from './types.ts';

export const FAST_INTERVAL_MS = 2_000;
export const INACTIVE_FAST_INTERVAL_MS = 12_000;
const DEFAULT_MEDIUM_INTERVAL_MS = 5_000;
const SLOW_INTERVAL_MS = 25_000;
const MAX_BACKOFF_SECS = 30;
const MAX_CONCURRENT_CLI = 4;
const BOT_LIST_GRACE_MS = 750;
const BOT_LIST_FAILURES_UNTIL_OFFLINE = 2;
const MAX_SKIPPED_BOT_LISTS = 3;

function hasValidEnvelopeResult(
  env: CliEnvelope<unknown> | null | undefined
): env is CliEnvelope<unknown> {
  return Boolean(env && env.ok === true && asObj(env.result) !== null);
}

export function computeSnapshotFingerprint(snapshot: WorldSnapshot): string {
  return JSON.stringify({
    runtime: snapshot.runtime,
    bots: snapshot.bots,
    botOrder: snapshot.botOrder,
    chatIndex: snapshot.chatIndex,
    runBotIndex: snapshot.runBotIndex,
    workers: snapshot.workers,
    items: snapshot.items,
    automations: snapshot.automations,
    inboxCursor: {
      lastSequence: snapshot.inboxCursor.lastSequence,
      needsBackfill: snapshot.inboxCursor.needsBackfill,
    },
    recentMessages: snapshot.recentMessages,
    rebaselineNeeded: snapshot.rebaselineNeeded,
    initialSyncComplete: snapshot.initialSyncComplete,
  });
}

async function runWithConcurrency<T>(
  tasks: ReadonlyArray<() => Promise<T>>,
  maxConcurrency: number = MAX_CONCURRENT_CLI
): Promise<Array<PromiseSettledResult<T>>> {
  const results: Array<PromiseSettledResult<T>> = new Array(tasks.length);
  if (tasks.length === 0) return results;
  let nextIndex = 0;
  const workerCount = Math.max(1, Math.min(maxConcurrency, tasks.length));
  const runners = Array.from({ length: workerCount }, async () => {
    for (;;) {
      const idx = nextIndex++;
      if (idx >= tasks.length) break;
      try {
        const value = await tasks[idx]();
        results[idx] = { status: 'fulfilled', value };
      } catch (reason) {
        results[idx] = { status: 'rejected', reason };
      }
    }
  });
  await Promise.all(runners);
  return results;
}

type BotListCall = {
  done: Promise<void>;
  stale: boolean;
  startedAtPsGen: number;
  next: (() => void) | null;
};

/**
 * Runs `bot list` without letting it hold up a tick. Orca waits for every paired computer before it
 * answers, so one that is asleep can take seconds. A tick waits for a short grace period; after that
 * the call keeps running and a later tick picks up the answer.
 */
class BotListFeed {
  machines: PairedMachine[] = [];
  /** `machines` as text, written only when they change, so that every tick can compare it. */
  machinesJson = '[]';
  /** True once a call to this runtime is over, whether or not it worked. */
  settled = false;
  /** True once a call to this runtime has worked. */
  answered = false;
  /** True when the latest finished `bot list` call succeeded. */
  lastSucceeded = false;
  /** The `psGen` when the latest applied `bot list` call was started. */
  appliedStartPsGen = 0;
  /** This computer's bots in the last answer. */
  localBotIds: ReadonlySet<string> = new Set();
  graceMs = BOT_LIST_GRACE_MS;
  private failures = 0;
  private turnsToSkip = 0;
  private call: BotListCall | null = null;
  private result: { env: CliEnvelope<unknown> | null; startedAtPsGen: number } | null = null;

  /**
   * Starts a call, but never a second one next to it, because each takes up a CLI slot while it
   * runs. After a restart of Orca, the new runtime is asked once the call to the old one is over.
   */
  start(cli: OrcaClient, getPsGen: () => number = () => 0): void {
    if (this.call) {
      if (this.call.stale) this.call.next = () => this.start(cli, getPsGen);
      return;
    }
    if (this.turnsToSkip > 0) {
      this.turnsToSkip--;
      return;
    }
    const call: BotListCall = {
      done: Promise.resolve(),
      stale: false,
      startedAtPsGen: getPsGen(),
      next: null,
    };
    this.call = call;
    call.done = cli
      .botList()
      .catch(() => null)
      .then((env) => {
        this.call = null;
        if (call.stale) call.next?.();
        else this.result = { env, startedAtPsGen: call.startedAtPsGen };
      });
  }

  async wait(): Promise<void> {
    if (!this.call || this.call.stale) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const grace = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, this.graceMs);
    });
    await Promise.race([this.call.done, grace]);
    clearTimeout(timer);
  }

  peekResultStartPsGen(): number | null {
    return this.result ? this.result.startedAtPsGen : null;
  }

  /** Takes in a call that is over. Only for the poller itself, never while a tier is running. */
  applyTo(
    snapshot: WorldSnapshot,
    options?: { skipBotIds?: ReadonlySet<string> }
  ): { ok: boolean; startedAtPsGen: number } | null {
    const { result } = this;
    if (!result) return null;
    this.result = null;
    this.settled = true;
    if (hasValidEnvelopeResult(result.env)) {
      this.answered = true;
      this.lastSucceeded = true;
      this.appliedStartPsGen = result.startedAtPsGen;
      this.failures = 0;
      this.localBotIds = new Set(applyBotList(snapshot, result.env, options));
      this.setMachines(readPairedMachines(result.env.result, this.machines));
      return { ok: true, startedAtPsGen: result.startedAtPsGen };
    }
    // The bots from the last answer stay until a call works again.
    this.lastSucceeded = false;
    this.failures++;
    this.turnsToSkip = Math.min(MAX_SKIPPED_BOT_LISTS, 2 ** (this.failures - 1) - 1);
    if (this.failures === BOT_LIST_FAILURES_UNTIL_OFFLINE) {
      this.setMachines(this.machines.map((machine) => ({ ...machine, reachable: false })));
    }
    return { ok: false, startedAtPsGen: result.startedAtPsGen };
  }

  /** Makes the next start() ask, even after failures. */
  retryNow(): void {
    this.turnsToSkip = 0;
  }

  /** Forgets what a runtime said. An answer that is still on its way is dropped. */
  reset(): void {
    this.setMachines([]);
    this.localBotIds = new Set();
    this.settled = false;
    this.answered = false;
    this.lastSucceeded = false;
    this.appliedStartPsGen = 0;
    this.failures = 0;
    this.turnsToSkip = 0;
    this.result = null;
    if (this.call) this.call.stale = true;
  }

  private setMachines(machines: PairedMachine[]): void {
    this.machines = machines;
    this.machinesJson = JSON.stringify(machines);
  }
}

export class PollerSession {
  snapshot: WorldSnapshot = createEmptySnapshot();
  backoffSecs = 2;
  mediumBotCursor = 0;
  slowItemCursor = 0;
  lastFastMs = 0;
  lastMediumMs = 0;
  lastSlowMs = 0;
  elapsedMs = 0;
  slowSynced = false;
  fastSynced = false;
  mediumSynced = false;
  rebaselineSuppressEmpty = false;
  mediumIntervalMs = DEFAULT_MEDIUM_INTERVAL_MS;
  fastIntervalMs = FAST_INTERVAL_MS;
  uiActive = true;
  readonly botListFeed = new BotListFeed();
  /** Every bot that `worktree ps` has named, mapped to consecutive miss count (0 = seen in latest). */
  private readonly namedByPs = new Map<string, number>();
  /** The `psGen` when each bot was first seen by `worktree ps`. */
  private readonly seenByPsFirstGen = new Map<string, number>();
  /** Bots deleted after `worktree ps`, mapped to the `psGen` when deleted. */
  private readonly deletedAtPsGen = new Map<string, number>();
  /** Bots whose items and chats have been read. */
  private readonly polledBots = new Set<string>();
  private psGen = 0;
  private lastWorktreePs: CliEnvelope<unknown> | null = null;
  private lastWorktreePsGen = 0;
  private lastPsNamedEmpty = false;
  private lastEmittedFingerprint: string | null = null;
  private hasEmittedInitial = false;
  rebaselineSeq = 0;
  readonly workspaceBotMap = new Map<string, string>();

  currentPsGen(): number {
    return this.psGen;
  }

  private fingerprint(): string {
    return computeSnapshotFingerprint(this.snapshot) + this.botListFeed.machinesJson;
  }

  setPollIntervalSec(sec: number): void {
    const clamped = Math.max(2, Math.min(60, Math.trunc(sec)));
    this.mediumIntervalMs = clamped * 1000;
  }

  setUiActive(active: boolean): void {
    this.uiActive = active;
    this.fastIntervalMs = active ? FAST_INTERVAL_MS : INACTIVE_FAST_INTERVAL_MS;
  }

  isUiActive(): boolean {
    return this.uiActive;
  }

  getFastIntervalMs(): number {
    return this.fastIntervalMs;
  }

  getLatestSnapshot(): WorldSnapshot {
    return this.snapshot;
  }

  prepareDue(): { runSlow: boolean; runFast: boolean; runMedium: boolean } {
    const runSlow = !this.slowSynced || this.elapsedMs - this.lastSlowMs >= SLOW_INTERVAL_MS;
    const runFast = !this.fastSynced || this.elapsedMs - this.lastFastMs >= this.fastIntervalMs;
    const effectiveMediumMs = Math.max(this.mediumIntervalMs, this.fastIntervalMs);
    const runMedium =
      !this.mediumSynced || this.elapsedMs - this.lastMediumMs >= effectiveMediumMs;
    return { runSlow, runFast, runMedium };
  }

  /** Forgets what an earlier runtime said. This computer's bots stay until the new one names them. */
  startOver(): void {
    rebaselineSnapshot(this.snapshot);
    this.botListFeed.reset();
    this.namedByPs.clear();
    this.seenByPsFirstGen.clear();
    this.deletedAtPsGen.clear();
    this.polledBots.clear();
    this.psGen = 0;
    this.lastWorktreePs = null;
    this.lastWorktreePsGen = 0;
    this.lastPsNamedEmpty = false;
    this.workspaceBotMap.clear();
    this.rebaselineSeq++;
  }

  triggerRebaseline(): void {
    this.startOver();
    this.slowSynced = false;
    this.fastSynced = false;
    this.mediumSynced = false;
    this.rebaselineSuppressEmpty = true;
  }

  markRuntimeUnavailable(err: unknown): void {
    const msg = err instanceof Error ? err.message : String(err);
    this.snapshot.runtime.connected = false;
    this.snapshot.runtime.reachable = false;
    this.snapshot.runtime.state = 'unavailable';
    this.snapshot.runtime.errorMessage = scrubAll(msg);
    this.snapshot.initialSyncComplete = false;
  }

  private async runFastTier(cli: OrcaClient): Promise<void> {
    const { named, worktreesEnv } = await pollFastTier(cli, this.snapshot, this.workspaceBotMap);
    if (!hasValidEnvelopeResult(worktreesEnv)) {
      return;
    }
    this.psGen++;
    this.lastWorktreePs = worktreesEnv;
    this.lastWorktreePsGen = this.psGen;
    if (named.length === 0) {
      this.lastPsNamedEmpty = true;
      return;
    }
    this.lastPsNamedEmpty = false;
    for (const [id, misses] of this.namedByPs) {
      this.namedByPs.set(id, misses + 1);
    }
    for (const id of named) {
      this.namedByPs.set(id, 0);
      if (!this.seenByPsFirstGen.has(id)) {
        this.seenByPsFirstGen.set(id, this.psGen);
      }
      this.deletedAtPsGen.delete(id);
    }
  }

  applyPendingBotList(): void {
    const pendingStartPsGen = this.botListFeed.peekResultStartPsGen();
    let skipBotIds: Set<string> | undefined;
    if (pendingStartPsGen !== null) {
      for (const [id, deletedGen] of this.deletedAtPsGen) {
        if (deletedGen > pendingStartPsGen) {
          skipBotIds ??= new Set();
          skipBotIds.add(id);
        } else {
          this.deletedAtPsGen.delete(id);
        }
      }
    }
    const outcome = this.botListFeed.applyTo(this.snapshot, { skipBotIds });
    if (!outcome?.ok) return;
    // If worktree ps ran more recently than when this bot list started, re-apply it so that
    // newer local bots stay in botOrder and newer names/paused states are not reverted.
    if (this.lastWorktreePs !== null && this.lastWorktreePsGen > outcome.startedAtPsGen) {
      applyWorktreePs(this.snapshot, this.lastWorktreePs, this.workspaceBotMap);
    }
  }

  private deleteBot(id: string): void {
    removeBot(this.snapshot, id);
    this.namedByPs.delete(id);
    this.seenByPsFirstGen.delete(id);
    this.polledBots.delete(id);
    this.deletedAtPsGen.set(id, this.psGen);
    for (const [wsId, botId] of this.workspaceBotMap) {
      if (botId === id) {
        this.workspaceBotMap.delete(wsId);
      }
    }
  }

  /**
   * Takes out bots that were deleted in Orca. `worktree ps` runs on every tick, so a bot it
   * previously named is removed after two consecutive misses (or one miss if a newer `bot list`
   * confirms it gone). When the last local bot is deleted and `worktree ps` omits `otherBots`,
   * a succeeding empty `bot list` confirms removal.
   */
  private removeDeletedBots(): void {
    const { localBotIds, lastSucceeded, appliedStartPsGen } = this.botListFeed;
    if (this.namedByPs.size === 0 && localBotIds.size === 0) return;
    const emptyConfirmedByPs =
      this.namedByPs.size > 0 && this.lastPsNamedEmpty && lastSucceeded && localBotIds.size === 0;
    for (const id of Object.keys(this.snapshot.bots)) {
      if (emptyConfirmedByPs && appliedStartPsGen >= (this.seenByPsFirstGen.get(id) ?? 0)) {
        this.deleteBot(id);
        continue;
      }
      const psMisses = this.namedByPs.get(id);
      if (psMisses !== undefined) {
        if (psMisses >= 2) {
          this.deleteBot(id);
        } else if (
          psMisses === 1 &&
          lastSucceeded &&
          !localBotIds.has(id) &&
          appliedStartPsGen >= (this.seenByPsFirstGen.get(id) ?? 0)
        ) {
          this.deleteBot(id);
        }
      } else if (!localBotIds.has(id)) {
        this.deleteBot(id);
      }
    }
  }

  finishTick(
    runtimeUnavailable: boolean,
    anyChanged: boolean,
    nowMs: number = Date.now()
  ): { emitted: WorldSnapshot | null; sleepMs: number } {
    if (runtimeUnavailable) {
      this.snapshot.runtime.retryAfterSecs = this.backoffSecs;
      this.snapshot.initialSyncComplete = false;
      const sleepMs = this.backoffSecs * 1000;
      this.elapsedMs += sleepMs;
      this.backoffSecs = Math.min(MAX_BACKOFF_SECS, this.backoffSecs * 2);
      if (this.rebaselineSuppressEmpty && !this.fastSynced) {
        return { emitted: null, sleepMs };
      }
      this.snapshot.capturedAt = nowMs;
      this.lastEmittedFingerprint = this.fingerprint();
      return { emitted: structuredClone(this.snapshot), sleepMs };
    }

    this.backoffSecs = 2;
    if (this.fastSynced) {
      this.rebaselineSuppressEmpty = false;
    }
    this.snapshot.initialSyncComplete =
      this.slowSynced &&
      this.fastSynced &&
      this.mediumSynced &&
      this.botListFeed.settled &&
      !this.snapshot.rebaselineNeeded;

    const emitted =
      anyChanged && !(this.rebaselineSuppressEmpty && !this.fastSynced)
        ? (() => {
            this.snapshot.capturedAt = nowMs;
            pruneSnapshotState(this.snapshot, nowMs);
            this.lastEmittedFingerprint = this.fingerprint();
            this.hasEmittedInitial = true;
            return structuredClone(this.snapshot);
          })()
        : null;
    this.elapsedMs += this.fastIntervalMs;
    return { emitted, sleepMs: this.fastIntervalMs };
  }

  async step(
    cli: OrcaClient,
    options?: { forceFull?: boolean; forceFast?: boolean; nowMs?: number }
  ): Promise<{ snapshot: WorldSnapshot | null; sleepMs: number }> {
    const due = this.prepareDue();
    let runSlow = options?.forceFull ? true : due.runSlow;
    let runFast = options?.forceFull || options?.forceFast ? true : due.runFast;
    let runMedium = options?.forceFull ? true : due.runMedium;
    const prevConnected = this.snapshot.runtime.connected;
    const prevInitialSync = this.snapshot.initialSyncComplete;
    let runtimeUnavailable = false;

    if (runSlow) {
      this.lastSlowMs = this.elapsedMs;
      if (options?.forceFull) this.botListFeed.retryNow();
      try {
        const rebaselined = await pollSlowTier(cli, this);
        this.slowItemCursor = (this.slowItemCursor + 1) >>> 0;
        if (rebaselined || this.snapshot.rebaselineNeeded) {
          if (this.snapshot.rebaselineNeeded) {
            this.triggerRebaseline();
            try {
              await pollSlowTier(cli, this);
              this.slowSynced = true;
            } catch (err) {
              if (err instanceof OrcaCliError && err.code === 'stopped') throw err;
              runtimeUnavailable = true;
              this.markRuntimeUnavailable(err);
            }
          } else {
            this.slowSynced = true;
            this.fastSynced = false;
            this.mediumSynced = false;
            this.rebaselineSuppressEmpty = true;
          }
          runFast = true;
          runMedium = true;
        } else {
          this.slowSynced = true;
        }
      } catch (err) {
        if (err instanceof OrcaCliError && err.code === 'stopped') throw err;
        runtimeUnavailable = true;
        this.markRuntimeUnavailable(err);
      }
    }

    if (!runtimeUnavailable && runFast) {
      this.lastFastMs = this.elapsedMs;
      try {
        await this.runFastTier(cli);
        if (this.snapshot.rebaselineNeeded) {
          this.triggerRebaseline();
          runMedium = true;
          try {
            await pollSlowTier(cli, this);
            this.slowSynced = true;
            await this.runFastTier(cli);
            this.fastSynced = true;
          } catch (err) {
            if (err instanceof OrcaCliError && err.code === 'stopped') throw err;
            runtimeUnavailable = true;
            this.markRuntimeUnavailable(err);
          }
        } else {
          this.fastSynced = true;
        }
      } catch (err) {
        if (err instanceof OrcaCliError && err.code === 'stopped') throw err;
        runtimeUnavailable = true;
        this.markRuntimeUnavailable(err);
      }
    }

    if (!runtimeUnavailable) {
      this.applyPendingBotList();
      this.removeDeletedBots();
      if (this.slowSynced && this.botListFeed.answered && this.snapshot.botOrder.length === 0) {
        this.mediumSynced = true;
      }
      // The first sync needs the items and chats of every bot, also of one that was named late.
      const unpolled = this.snapshot.botOrder.some((id) => !this.polledBots.has(id));
      if (unpolled && !this.snapshot.initialSyncComplete) {
        this.mediumSynced = false;
        runMedium = true;
      }
    }

    if (!runtimeUnavailable && runMedium) {
      this.lastMediumMs = this.elapsedMs;
      const fetchAll = !this.mediumSynced;
      try {
        const polled = await pollMediumTier(cli, this.snapshot, this.mediumBotCursor, fetchAll);
        for (const id of polled) this.polledBots.add(id);
        this.mediumBotCursor = (this.mediumBotCursor + 1) >>> 0;
        if (this.snapshot.rebaselineNeeded) {
          this.triggerRebaseline();
        } else if (this.slowSynced && (polled.length > 0 || this.botListFeed.answered)) {
          // With no bot to poll, only `bot list` can tell whether there really is none.
          this.mediumSynced = true;
        }
      } catch (err) {
        if (err instanceof OrcaCliError && err.code === 'stopped') throw err;
        if (
          err instanceof OrcaCliError &&
          (err.code === 'runtime_unavailable' || err.code === 'binary_not_found')
        ) {
          runtimeUnavailable = true;
          this.markRuntimeUnavailable(err);
        }
      }
    }

    let anyChanged = false;
    if (!runtimeUnavailable) {
      const nextInitialSync =
        this.slowSynced &&
        this.fastSynced &&
        this.mediumSynced &&
        this.botListFeed.settled &&
        !this.snapshot.rebaselineNeeded;
      this.snapshot.initialSyncComplete = nextInitialSync;
      const nextFingerprint = this.fingerprint();
      anyChanged =
        !this.hasEmittedInitial ||
        Boolean(options?.forceFull) ||
        prevConnected !== this.snapshot.runtime.connected ||
        (!prevInitialSync && nextInitialSync) ||
        nextFingerprint !== this.lastEmittedFingerprint;
    }

    const { emitted, sleepMs } = this.finishTick(
      runtimeUnavailable,
      anyChanged,
      options?.nowMs ?? Date.now()
    );
    return { snapshot: emitted, sleepMs };
  }
}

async function pollSlowTier(cli: OrcaClient, session: PollerSession): Promise<boolean> {
  const { snapshot, botListFeed, slowItemCursor: botCursor } = session;
  if (cli.isStopped()) throw new OrcaCliError('stopped', 'Poller stopped');
  const status = await cli.status();
  applyStatus(snapshot, status);
  if (!snapshot.runtime.reachable) {
    throw new OrcaCliError(
      'runtime_unavailable',
      snapshot.runtime.errorMessage ?? 'Orca runtime unreachable'
    );
  }

  let rebaselined = false;
  if (snapshot.rebaselineNeeded) {
    session.startOver();
    rebaselined = true;
  }

  if (cli.isStopped()) throw new OrcaCliError('stopped', 'Poller stopped');
  botListFeed.start(cli, () => session.currentPsGen());
  const [runsRes, autoListRes, autoRunsRes] = await Promise.allSettled([
    cli.orchestrationRunList(),
    cli.automationsList(),
    cli.automationsRuns(),
  ]);
  await botListFeed.wait();

  if (cli.isStopped()) throw new OrcaCliError('stopped', 'Poller stopped');
  for (const res of [runsRes, autoListRes, autoRunsRes]) {
    if (res.status === 'rejected') {
      const err = res.reason;
      if (err instanceof OrcaCliError && err.code === 'stopped') throw err;
    }
  }

  session.applyPendingBotList();
  if (runsRes.status === 'fulfilled') {
    applyRunList(snapshot, runsRes.value);
  }
  const autoList = autoListRes.status === 'fulfilled' ? autoListRes.value : null;
  const autoRuns = autoRunsRes.status === 'fulfilled' ? autoRunsRes.value : null;
  applyAutomations(snapshot, autoList, autoRuns);

  if (cli.isStopped()) throw new OrcaCliError('stopped', 'Poller stopped');
  if (snapshot.botOrder.length > 0) {
    const idx = botCursor % snapshot.botOrder.length;
    const botId = snapshot.botOrder[idx];
    const bot = botId && Object.hasOwn(snapshot.bots, botId) ? snapshot.bots[botId] : undefined;
    if (bot) {
      try {
        const items = await cli.botItemList(bot.name, true);
        applyBotItemsScoped(snapshot, items, true);
      } catch (err) {
        if (err instanceof OrcaCliError && err.code === 'stopped') throw err;
      }
    }
  }

  return rebaselined;
}

/** Returns the ids of the bots that `worktree ps` names, along with the raw envelope. */
async function pollFastTier(
  cli: OrcaClient,
  snapshot: WorldSnapshot,
  workspaceBotMap?: Map<string, string>
): Promise<{ named: string[]; worktreesEnv: CliEnvelope<unknown> }> {
  if (cli.isStopped()) throw new OrcaCliError('stopped', 'Poller stopped');
  const [inbox, firstWorkers, worktrees] = await Promise.all([
    cli.orchestrationInbox(30),
    cli.orchestrationWorkerList(100, null),
    cli.worktreePs('24h'),
  ]);

  applyInbox(snapshot, inbox);
  if (snapshot.inboxCursor.needsBackfill) {
    if (cli.isStopped()) throw new OrcaCliError('stopped', 'Poller stopped');
    try {
      const fullInbox = await cli.orchestrationInbox(100);
      applyInboxBackfill(snapshot, fullInbox);
    } catch (err) {
      if (err instanceof OrcaCliError && err.code === 'stopped') throw err;
    }
  }

  applyWorkerList(snapshot, firstWorkers);
  let cursor = extractNextWorkerCursor(firstWorkers);
  for (let page = 1; page < 5 && cursor !== null; page++) {
    if (cli.isStopped()) throw new OrcaCliError('stopped', 'Poller stopped');
    let workers: Awaited<ReturnType<OrcaClient['orchestrationWorkerList']>>;
    try {
      workers = await cli.orchestrationWorkerList(100, cursor);
    } catch (err) {
      if (err instanceof OrcaCliError && err.code === 'invalid_argument') {
        break;
      }
      throw err;
    }
    applyWorkerList(snapshot, workers);
    cursor = extractNextWorkerCursor(workers);
  }

  const namedBots = applyWorktreePs(snapshot, worktrees, workspaceBotMap);
  snapshot.runtime.connected = true;
  snapshot.runtime.reachable = true;
  snapshot.runtime.retryAfterSecs = null;
  return { named: namedBots, worktreesEnv: worktrees };
}

function extractNextWorkerCursor(workers: Awaited<ReturnType<OrcaClient['orchestrationWorkerList']>>): string | null {
  const res =
    workers.result && typeof workers.result === 'object' && !Array.isArray(workers.result)
      ? (workers.result as Record<string, unknown>)
      : null;
  const pageObj =
    res?.page && typeof res.page === 'object' && !Array.isArray(res.page)
      ? (res.page as Record<string, unknown>)
      : null;
  const nextRaw =
    pageObj?.hasMore === true && typeof pageObj.nextCursor === 'string'
      ? pageObj.nextCursor.trim()
      : '';
  if (nextRaw.length === 0 || nextRaw.startsWith('-')) return null;
  return nextRaw;
}

/** Returns the ids of the bots it polled. */
async function pollMediumTier(
  cli: OrcaClient,
  snapshot: WorldSnapshot,
  botCursor: number,
  allOnBoot: boolean
): Promise<string[]> {
  if (snapshot.botOrder.length === 0) return [];

  const targets: Array<{ id: string; name: string }> = [];
  if (allOnBoot) {
    for (const id of snapshot.botOrder) {
      const bot = Object.hasOwn(snapshot.bots, id) ? snapshot.bots[id] : undefined;
      if (bot) targets.push({ id: bot.id, name: bot.name });
    }
  } else {
    const len = snapshot.botOrder.length;
    const count = Math.min(2, len);
    for (let offset = 0; offset < count; offset++) {
      const idx = (botCursor * 2 + offset) % len;
      const id = snapshot.botOrder[idx];
      const bot = id && Object.hasOwn(snapshot.bots, id) ? snapshot.bots[id] : undefined;
      if (bot) targets.push({ id: bot.id, name: bot.name });
    }
  }

  if (targets.length === 0) return [];
  if (cli.isStopped()) throw new OrcaCliError('stopped', 'Poller stopped');

  type BotFetchPair = {
    id: string;
    name: string;
    itemsRes: PromiseSettledResult<Awaited<ReturnType<OrcaClient['botItemList']>>>;
    chatsRes: PromiseSettledResult<Awaited<ReturnType<OrcaClient['botChats']>>>;
  };

  const tasks: Array<() => Promise<unknown>> = [];
  for (const t of targets) {
    tasks.push(() => cli.botItemList(t.name, false));
    tasks.push(() => cli.botChats(t.name));
  }
  const rawResults = await runWithConcurrency(tasks, MAX_CONCURRENT_CLI);

  const pairs: BotFetchPair[] = [];
  for (let i = 0; i < targets.length; i++) {
    pairs.push({
      id: targets[i].id,
      name: targets[i].name,
      itemsRes: rawResults[i * 2] as PromiseSettledResult<Awaited<ReturnType<OrcaClient['botItemList']>>>,
      chatsRes: rawResults[i * 2 + 1] as PromiseSettledResult<Awaited<ReturnType<OrcaClient['botChats']>>>,
    });
  }

  for (const { id: botId, name: botName, itemsRes, chatsRes } of pairs) {
    if (itemsRes.status === 'fulfilled') {
      const items = itemsRes.value;
      const res =
        items.result && typeof items.result === 'object' && !Array.isArray(items.result)
          ? (items.result as Record<string, unknown>)
          : null;
      const rawItems = Array.isArray(res?.items) ? res.items : [];
      const returnedUids = new Set(
        rawItems
          .map((it) =>
            it && typeof it === 'object' && !Array.isArray(it)
              ? (it as Record<string, unknown>).uid
              : undefined
          )
          .filter((u): u is string => typeof u === 'string')
      );
      const hadDisappearedOpen =
        !allOnBoot &&
        Object.values(snapshot.items).some(
          (it) =>
            (it.ownerBotId === botId || it.ownerBotName === botName) &&
            it.status !== 'done' &&
            it.status !== 'canceled' &&
            it.status !== 'closed' &&
            !returnedUids.has(it.uid)
        );
      if (hadDisappearedOpen) {
        try {
          const allItems = await cli.botItemList(botName, true);
          applyBotItemsScoped(snapshot, allItems, true);
        } catch {
          applyBotItemsScoped(snapshot, items, false);
        }
      } else {
        applyBotItemsScoped(snapshot, items, false);
      }
    } else {
      const err = itemsRes.reason;
      if (
        allOnBoot ||
        (err instanceof OrcaCliError &&
          (err.code === 'stopped' || err.code === 'runtime_unavailable'))
      ) {
        throw err;
      }
    }

    if (chatsRes.status === 'fulfilled') {
      applyBotChats(snapshot, chatsRes.value);
    } else {
      const err = chatsRes.reason;
      if (
        allOnBoot ||
        (err instanceof OrcaCliError &&
          (err.code === 'stopped' || err.code === 'runtime_unavailable'))
      ) {
        throw err;
      }
    }
  }
  return targets.map((target) => target.id);
}
