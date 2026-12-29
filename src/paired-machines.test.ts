import fs from 'node:fs';
import path from 'node:path';
import { assert, describe, mockHost, mountWorker, test } from 'orca/testing';
import { getThemeConfig } from '../shared/assets-catalog.ts';
import { renderBotDetail, renderBotQuickPills } from '../shared/bot-detail-view.ts';
import { buildCollabNetwork } from '../shared/collab-network.ts';
import { renderCreatorStudioModal } from '../shared/creator-studio.ts';
import {
  type StatusFilterPreset,
  filterBotIds,
  localSnapshot,
  orderedSnapshotBotIds,
  toyXpTarget,
} from '../shared/filter.ts';
import { UI_STRINGS } from '../shared/i18n.ts';
import { MACHINE_BADGE_COLORS, OFFLINE_MACHINE_BADGE_COLOR } from '../shared/machine-badge.ts';
import { MotionDirector, ReplayController, StageLayout } from '../shared/motion.ts';
import { computeOfficeBadges } from '../shared/office-badges.ts';
import { OwnerAvatarController } from '../shared/owner-avatar.ts';
import { PetTerrariumRenderer } from '../shared/pet-terrarium.ts';
import { buildPhotoCardMetadata } from '../shared/photo-card.ts';
import { QuickSendBar } from '../shared/quick-send.ts';
import { StageRenderer } from '../shared/stage-renderer.ts';
import {
  type CliEnvelope,
  DEFAULT_CLI_TIMEOUT_MS,
  MAX_CLI_TIMEOUT_MS,
  OrcaCli,
  OrcaCliError,
  type OrcaClient,
  assertAllowedSubcommand,
} from './orca-cli.ts';
import { machineTag, readPairedMachines, withPairedMachines } from './paired-machines.ts';
import { PollerSession } from './poller.ts';
import { TimelineBuffer } from './timeline.ts';
import type {
  BotState,
  BotWorldStatePayload,
  UiLocale,
  WorkerState,
  WorldEvent,
  WorldEventRecord,
  WorldSnapshot,
} from './types.ts';
import { BotWorldWorkerController, MAX_IPC_PAYLOAD_BYTES, prepareSnapshotForUi } from './worker.ts';

// Every name and id below is made up. `private-…` stands for ids that must stay in the worker.
const LOCAL_BOTS = [
  { id: 'l-atlas', name: 'Atlas', agent: 'claude', paused: false, specialty: 'Releases' },
  { id: 'l-beacon', name: 'Beacon', agent: 'claude', paused: false, specialty: 'Quality' },
];
const STUDIO = { name: 'Studio Mini', on: 'private-env-1' };
const STUDIO_BOTS = [
  { id: 'r-atlas', name: 'Atlas', agent: 'claude', paused: false, specialty: 'Nightly builds' },
  { id: 'r-comet', name: 'Comet', agent: 'codex', paused: true, specialty: 'Research' },
].map((bot) => ({ ...bot, server: STUDIO }));
const LAPTOP = {
  name: "Ada's MacBook Pro",
  onClient: 'private-install-9',
  bots: [{ id: 'r-fern', name: 'Fern' }],
};
const CEDAR = { ...LOCAL_BOTS[1], id: 'l-cedar', name: 'Cedar' };
const PAIRED_RESULT = { bots: [...LOCAL_BOTS, ...STUDIO_BOTS], unreachable: [], clients: [LAPTOP] };
const LOCAL_RESULT = { bots: LOCAL_BOTS, unreachable: [] };

type FakeOrca = { client: OrcaClient; botCalls: string[]; setTool: (tool: string) => void };
type FakeOrcaOptions = {
  runtimeId?: () => string;
  /** This machine's bots. */
  bots?: () => typeof LOCAL_BOTS;
  /** The ones that `worktree ps` names, which is all of them, or none if Orca could not read them. */
  otherBots?: () => typeof LOCAL_BOTS | undefined;
  /** Bots that wait for an answer from the owner. */
  asking?: string[];
};

/** An Orca that, like the real one, refuses per-bot commands for bots it does not run itself. */
function fakeOrca(
  botList: () => Promise<unknown>,
  {
    runtimeId = () => 'rt-1',
    bots = () => LOCAL_BOTS,
    otherBots = bots,
    asking = [],
  }: FakeOrcaOptions = {}
): FakeOrca {
  let tool = 'read_file';
  const botCalls: string[] = [];
  const ok = (result: unknown, runtime = runtimeId()): CliEnvelope<unknown> => ({
    ok: true,
    result,
    _meta: { runtimeId: runtime },
  });
  const forBot = (name: string, result: (id: string) => unknown): CliEnvelope<unknown> => {
    botCalls.push(name);
    const bot = bots().find((b) => b.name === name);
    if (!bot) throw new OrcaCliError('non_zero_exit', `invalid_argument: No bot named ${name}`);
    return ok(result(bot.id));
  };
  const question = (botId: string) => ({ uid: `q-${botId}`, number: 1, title: 'Ship?', status: 'needs_you' });
  return {
    botCalls,
    setTool: (next) => {
      tool = next;
    },
    client: {
      isStopped: () => false,
      status: async () =>
        ok({ runtime: { state: 'ready', reachable: true, runtimeId: runtimeId() } }),
      botList: async () => {
        const runtime = runtimeId();
        return ok(await botList(), runtime);
      },
      botChats: async (name) =>
        forBot(name, (botId) => ({ bot: name, chats: [{ id: `home-${botId}`, home: true }] })),
      botItemList: async (name) =>
        forBot(name, (botId) => ({
          botId,
          botName: name,
          items: asking.includes(name) ? [question(botId)] : [],
        })),
      worktreePs: async () =>
        ok({
          worktrees: [
            {
              worktreeId: 'w-1',
              bot: 'Atlas',
              botHome: true,
              agents: [
                {
                  address: 'orca_session_id:c-1',
                  paneKey: 'p-1',
                  state: 'working',
                  toolName: tool,
                  taskTitle: 'Prepare the release',
                },
              ],
            },
          ],
          otherBots: otherBots(),
        }),
      orchestrationInbox: async () => ok({ messages: [] }),
      orchestrationWorkerList: async () => ok({ workers: [] }),
      orchestrationRunList: async () => ok({ runs: [] }),
      automationsList: async () => ok({ automations: [] }),
      automationsRuns: async () => ok({ runs: [] }),
    },
  };
}

/** A `bot list` that answers each call when told to. */
function slowBotList() {
  const answers: Array<(result: unknown) => void> = [];
  return { answers, botList: () => new Promise<unknown>((resolve) => answers.push(resolve)) };
}

const timedOut = () => new OrcaCliError('timeout', 'CLI command timed out after 8000ms');

/** A session that hardly waits for a slow `bot list`. */
function quickSession(): PollerSession {
  const session = new PollerSession();
  session.botListFeed.graceMs = 5;
  return session;
}

async function mountBotWorld(orca: FakeOrca, settings: Record<string, unknown> = {}) {
  const host = mockHost({ settings: { pollIntervalSec: 2, ...settings } });
  let now = 1_800_000_000_000;
  const sent: string[] = [];
  let controller!: BotWorldWorkerController;
  let changeSetting!: (key: string, value: unknown) => Promise<unknown>;
  const worker = await mountWorker(
    {
      default: async (api) => {
        changeSetting = (key, value) => api.settings.set(key, value as never);
        controller = new BotWorldWorkerController(api, orca.client, {
          nowMs: () => now,
          quickSend: async (sessionId) => {
            sent.push(sessionId);
            return { ok: true } as never;
          },
        });
        await controller.init({ disableAutoLoop: true });
        controller['session'].botListFeed.graceMs = 5;
      },
      deactivate: async () => controller.dispose(),
    },
    { host }
  );
  return {
    host,
    worker,
    controller,
    sent,
    changeSetting,
    tick: async (force = false) => {
      now += 2_000;
      await controller.runPollTick(force);
    },
    state: () => worker.request('botWorld.getState'),
  };
}

/** A worker that Orca reports with only its parent's name, which bots on two machines can share. */
const workerOf = (dispatchId: string, parentBotName: string, taskTitle: string): WorkerState => ({
  dispatchId,
  taskId: null,
  runId: null,
  parentBotId: null,
  parentBotName,
  provider: 'codex',
  model: null,
  workerState: 'ready',
  dispatchStatus: 'dispatched',
  terminalState: 'attached',
  terminalHandle: 'term_1',
  worktreeId: null,
  liveness: 'Live',
  activity: 'working',
  toolName: null,
  taskTitle,
  updatedAt: null,
});

const machineOf = (snapshot: WorldSnapshot, id: string) => snapshot.bots[id]?.machine;
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** The snapshot both UIs get for PAIRED_RESULT, or for a result where the studio is offline. */
async function uiSnapshot(
  options: { redactMode?: boolean; locale?: UiLocale; studioOffline?: boolean } = {}
): Promise<WorldSnapshot> {
  const session = new PollerSession();
  await session.step(fakeOrca(async () => PAIRED_RESULT).client, { nowMs: 1_800_000_000_000 });
  let machines = session.botListFeed.machines;
  if (options.studioOffline) {
    machines = readPairedMachines(
      { bots: LOCAL_BOTS, unreachable: [{ name: STUDIO.name }], clients: [LAPTOP] },
      machines
    );
  }
  const { redactMode = false, locale = 'en' } = options;
  return withPairedMachines(
    prepareSnapshotForUi(session.snapshot, redactMode, locale),
    machines,
    redactMode,
    locale
  );
}

// ---------------------------------------------------------------------------
// Just enough browser for the views
// ---------------------------------------------------------------------------

class FakeNode {
  children: FakeNode[] = [];
  className = '';
  classList = { add() {}, remove() {}, toggle() {} };
  tagName: string;
  style: Record<string, string> = {};
  attrs = new Map<string, string>();
  value = '';
  inert = false;
  onClick: (() => void) | null = null;
  onKeyDown: ((event: Record<string, unknown>) => void) | null = null;
  private text: string;
  constructor(tagName: string, text = '') {
    this.tagName = tagName;
    this.text = text;
  }
  get firstChild(): FakeNode | null {
    return this.children[0] ?? null;
  }
  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join('');
  }
  set textContent(text: string) {
    this.text = text;
    this.children = [];
  }
  appendChild(child: FakeNode): FakeNode {
    this.children.push(child);
    return child;
  }
  removeChild(child: FakeNode): void {
    this.children = this.children.filter((other) => other !== child);
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attrs.delete(name);
  }
  addEventListener(name: string, fn: () => void): void {
    if (name === 'click') this.onClick = fn;
    if (name === 'keydown') this.onKeyDown = fn;
  }
  all(className: string): FakeNode[] {
    return this.children.flatMap((child) => [
      ...(child.className.split(' ').includes(className) ? [child] : []),
      ...child.all(className),
    ]);
  }
}

type DrawnText = { text: string; box: string };

/** A canvas that notes each text with the fill colour of the shape painted just before it. */
function fakeCanvas(drawn: DrawnText[]): HTMLCanvasElement {
  let box = '';
  const props: Record<string, unknown> = { fillStyle: '' };
  const methods: Record<string, unknown> = {
    fill: () => {
      box = String(props.fillStyle);
    },
    fillText: (text: string) => drawn.push({ text, box }),
    measureText: (text: string) => ({ width: text.length * 5 }),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  const context = new Proxy(props, {
    get: (target, key: string) => methods[key] ?? target[key] ?? (() => {}),
  });
  return {
    width: 1200,
    height: 700,
    style: {},
    getContext: () => context,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 700 }),
    addEventListener: () => {},
    removeEventListener: () => {},
  } as unknown as HTMLCanvasElement;
}

function withFakeBrowser<T>(run: () => T): T {
  const globals = globalThis as unknown as Record<string, unknown>;
  const fakes: Record<string, unknown> = {
    Node: FakeNode,
    HTMLInputElement: class {},
    HTMLImageElement: class {},
    Image: class {},
    window: { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    ResizeObserver: class {
      observe(): void {}
      disconnect(): void {}
    },
    document: {
      createElement: (tag: string) => (tag === 'canvas' ? fakeCanvas([]) : new FakeNode(tag)),
      createTextNode: (text: string) => new FakeNode('#text', text),
      addEventListener() {},
      removeEventListener() {},
    },
  };
  const before = new Map(Object.keys(fakes).map((key) => [key, globals[key]]));
  Object.assign(globals, fakes);
  try {
    return run();
  } finally {
    for (const [key, value] of before) {
      if (value === undefined) delete globals[key];
      else globals[key] = value;
    }
  }
}

const VIEW = {
  themeId: 'startup_office',
  atmosphereMode: 'day',
  weatherMode: 'clear',
  displayTimestampMs: 1_800_000_000_000,
  selectedBotId: null,
  botAppearances: {},
} as const;

function drawStage(snapshot: WorldSnapshot, redactMode = false, locale: UiLocale = 'en') {
  const drawn: DrawnText[] = [];
  withFakeBrowser(() => {
    const renderer = new StageRenderer(fakeCanvas(drawn), { onSelectBot: () => {} });
    const level = { level: 1, xp: 0, equippedProp: 'none', unlockedProps: [] };
    renderer.update({
      ...VIEW,
      snapshot,
      redactMode,
      locale,
      motion: new MotionDirector(),
      rpgProfiles: { 'l-atlas': level, 'l-beacon': level } as never,
    });
    drawn.length = 0;
    renderer.renderNow();
    renderer.dispose();
  });
  return drawn;
}

function renderDetail(
  snapshot: WorldSnapshot,
  bot: BotState,
  redactMode = false,
  locale: UiLocale = 'en'
): FakeNode {
  const container = new FakeNode('div');
  withFakeBrowser(() =>
    renderBotDetail(container as unknown as HTMLElement, {
      snapshot,
      bot,
      redactMode,
      locale,
      botAppearances: {},
      onSelectCharacter: () => {},
      onFocusTerminal: () => {},
    })
  );
  return container;
}

// ---------------------------------------------------------------------------

describe('Paired machines: reading `bot list`', () => {
  test('groups bots by server and client, and keeps this machine out', () => {
    const machines = readPairedMachines(PAIRED_RESULT);
    assert.deepEqual(
      machines.map((m) => [m.index, m.name, m.reachable, m.bots.map((b) => b.name)]),
      [
        [0, 'Studio Mini', true, ['Atlas', 'Comet']],
        [1, "Ada's MacBook Pro", true, ['Fern']],
      ]
    );
    assert.deepEqual(machines[0].bots[1], {
      id: 'r-comet',
      name: 'Comet',
      agent: 'codex',
      specialty: 'Research',
      paused: true,
    });
    assert.deepEqual(readPairedMachines(LOCAL_RESULT), []);
    // Orca before paired machines: no `server`, `unreachable` or `clients` at all
    assert.deepEqual(readPairedMachines({ bots: LOCAL_BOTS }), []);
  });

  test('keeps the last known bots of an unreachable server and drops one that is gone', () => {
    const before = readPairedMachines(PAIRED_RESULT);
    const offline = readPairedMachines(
      { bots: LOCAL_BOTS, unreachable: [{ name: 'Studio Mini' }], clients: [LAPTOP] },
      before
    );
    assert.deepEqual(
      offline.map((m) => [m.index, m.name, m.reachable, m.bots.length]),
      [
        [0, 'Studio Mini', false, 2],
        [1, "Ada's MacBook Pro", true, 1],
      ]
    );
    assert.equal(before[0].reachable, true, 'the earlier list is not changed');
    assert.equal(readPairedMachines(PAIRED_RESULT, offline)[0].reachable, true);

    // Unpaired: the other machine keeps its number, and a new one takes the free one
    const unpaired = readPairedMachines({ bots: LOCAL_BOTS, clients: [LAPTOP] }, offline);
    assert.deepEqual(unpaired.map((m) => [m.index, m.name]), [[1, "Ada's MacBook Pro"]]);
    const added = readPairedMachines(
      { clients: [LAPTOP, { name: 'Lab', onClient: 'private-3', bots: [{ id: 'r-x', name: 'X' }] }] },
      unpaired
    );
    assert.deepEqual(added.map((m) => [m.index, m.name]), [[0, 'Lab'], [1, "Ada's MacBook Pro"]]);

    // Offline from the start: only its name is known, so there is no bot to show
    assert.deepEqual(readPairedMachines({ bots: [], unreachable: [{ name: 'Studio Mini' }] }), []);
  });

  test('a machine without a name is never taken for an unreachable one', () => {
    const nameless = { id: 'r-x', name: 'X', server: { on: 'private-7' } };
    const before = readPairedMachines({ bots: [nameless, ...STUDIO_BOTS] });
    assert.deepEqual(before.map((m) => m.name), ['', 'Studio Mini']);
    assert.deepEqual(readPairedMachines({ unreachable: [{}, null, { name: ' ' }] }, before), []);
    const offline = readPairedMachines({ unreachable: [{}, { name: 'Studio Mini' }] }, before);
    assert.deepEqual(offline.map((m) => m.name), ['Studio Mini']);
  });

  test('lists a machine paired both ways once', () => {
    const names = (...bots: Array<{ id: string; name: string }>) =>
      readPairedMachines({
        bots: STUDIO_BOTS,
        clients: [{ name: 'studio-mini.local', onClient: 'private-2', bots }],
      }).map((m) => m.name);
    const [atlas, comet] = STUDIO_BOTS;
    const nova = { id: 'r-nova', name: 'Nova' };
    assert.deepEqual(names(atlas, comet), ['Studio Mini']);
    assert.deepEqual(names(atlas, comet, nova), ['Studio Mini'], 'one list is a little newer');
    assert.deepEqual(names(atlas, nova), ['Studio Mini', 'studio-mini.local'], 'one equal id');
  });

  test('one machine neither hides the bots of another nor takes all the room', () => {
    const rack = (name: string, count: number) =>
      Array.from({ length: count }, (_, i) => ({ id: `r-${i}`, name: 'Bot', server: { name, on: name } }));
    const sizes = (...lists: unknown[][]) =>
      readPairedMachines({ bots: lists.flat() }).map((m) => m.bots.length);
    assert.deepEqual(sizes(rack('Rack', 3), rack('Copy of Rack', 3)), [3, 3]);
    assert.deepEqual(sizes(rack('Rack', 100)), [64]);
    assert.deepEqual(sizes(rack('Rack', 100), rack('Lab', 3)), [61, 3]);
    assert.deepEqual(sizes(rack('Rack', 100), rack('Lab', 3), rack('Den', 90)), [30, 3, 30]);
  });

  test('takes characters out of names that would hide or reorder them', () => {
    const emoji = '\u{1f469}\u{1f3fd}\u200d\u{1f4bb}\u{1f3f3}\ufe0f\u200d\u{1f308}1\ufe0f\u20e3';
    const [machine] = readPairedMachines({
      bots: [
        { id: 'a', name: '\u202eyrruF\u202c \u200b1', agent: 'co\u2066dex', specialty: 'Re\ufeffsearch' },
        { id: 'b', name: `Dev ${emoji} a\u200db\ufe0f` },
        { id: 'c', name: '\u200b\u3164 \ufe0f\u{e0041}' },
        { id: 'c\u200b', name: 'Looks like the one before' },
      ].map((bot) => ({ ...bot, server: { name: '\u200b\u202e', on: 'x' } })),
    });
    assert.deepEqual(
      machine.bots.map((bot) => [bot.id, bot.name, bot.agent, bot.specialty]),
      [
        ['a', 'yrruF 1', 'codex', 'Research'],
        ['b', `Dev ${emoji} ab`, '', ''],
        ['c', 'c', '', ''],
      ]
    );
    const empty = { bots: {}, botOrder: [] } as unknown as WorldSnapshot;
    assert.deepEqual(machineOf(withPairedMachines(empty, [machine], false, 'en'), 'a'), {
      index: 0,
      name: 'Machine #1',
      tag: '#1',
      reachable: true,
    });
  });

  test('survives malformed data and caps its size', () => {
    const previous = readPairedMachines(PAIRED_RESULT);
    for (const broken of [undefined, null, 'oops', 7, []]) {
      assert.deepEqual(readPairedMachines(broken, previous), previous);
    }
    assert.deepEqual(readPairedMachines({ bots: 'x', unreachable: {}, clients: 3 }), []);
    const machines = readPairedMachines({
      bots: [
        null,
        'x',
        { id: 'a', name: 'No server name', server: {} },
        { id: 'b', name: 'Server is text', server: 'Studio Mini' },
        { name: 'No id', server: STUDIO },
        { id: '__proto__', name: 'Bad id', server: STUDIO },
        { id: 'line\nbreak', name: 'Bad id', server: STUDIO },
        { id: 'x'.repeat(300), name: 'Long id', server: STUDIO },
        { id: 'c', name: 9, agent: {}, paused: 'yes', specialty: null, server: STUDIO },
        { id: 'd', name: ' Two\n lines ', server: STUDIO },
      ],
      unreachable: [null, 5, {}],
      clients: [null, { bots: [{ id: 'e' }] }, { name: 'Lab', bots: 'none' }],
    });
    assert.deepEqual(machines.map((m) => m.bots), [
      [
        { id: 'c', name: 'c', agent: '', specialty: '', paused: false },
        { id: 'd', name: 'Two lines', agent: '', specialty: '', paused: false },
      ],
    ]);

    const many = Array.from({ length: 400 }, (_, i) => ({
      id: `r-${i}`,
      name: 'n'.repeat(500),
      server: { name: `Rack ${i % 40}`, on: `rack-${i % 40}` },
    }));
    const capped = readPairedMachines({ bots: many });
    assert.equal(capped.length, 8);
    assert.ok(capped.reduce((sum, m) => sum + m.bots.length, 0) <= 64);
    assert.ok(capped[0].bots[0].name.length <= 80);
  });

  test('shortens machine names for the badge', () => {
    const cases: Array<[string, string]> = [
      ["Ada's MacBook Pro", 'MBP'],
      ['Ada’s MacBook Pro', 'MBP'],
      ['MacBook-Pro-2.local', 'MBP2'],
      ['Studio Mini', 'SM'],
      ['build-server-12.example.com', 'BS12'],
      ['iMac', 'iMac'],
      ['studio', 'studio'],
      ['workstation', 'works…'],
      ['192.0.2.10', '.10'],
      ['192.0.2.10:6768', '.10'],
      ['맥북 프로 스튜디오', '맥프스'],
      ['거실 맥북 프로 스튜디오', '거맥…'],
      ['工作站', '工作站'],
      ['', ''],
    ];
    for (const [name, tag] of cases) assert.equal(machineTag(name), tag, name);
  });

  test('uses the allowlisted command as it is and only gives it more time', async () => {
    const seen: Array<[string, number]> = [];
    const cli = new OrcaCli({
      runner: async (_binary, args, options) => {
        seen.push([args.join(' '), options.timeoutMs]);
        return { stdout: JSON.stringify({ ok: true, result: {} }), stderr: '', exitCode: 0 };
      },
    });
    await cli.botList();
    await cli.status();
    assert.deepEqual(seen, [
      ['bot list --json', MAX_CLI_TIMEOUT_MS],
      ['status --json', DEFAULT_CLI_TIMEOUT_MS],
    ]);
    for (const args of [
      ['bot', 'list', '--on', 'Studio Mini', '--json'],
      ['bot', 'list', '--on-client', 'private-install-9', '--json'],
      ['bot', 'chats', '--bot', 'Atlas', '--on', 'Studio Mini', '--all', '--json'],
    ]) {
      assert.throws(() => assertAllowedSubcommand(args));
    }
  });
});

describe('Paired machines: polling', () => {
  test('no command runs longer than the limit, whatever its caller asks for', async () => {
    const seen: number[] = [];
    const cli = new OrcaCli({
      runner: async (_binary, _args, options) => {
        seen.push(options.timeoutMs);
        return { stdout: JSON.stringify({ ok: true, result: {} }), stderr: '', exitCode: 0 };
      },
    });
    for (const asked of [60_000, Number.POSITIVE_INFINITY, 1_500.7, 0, -5, Number.NaN]) {
      await cli.runEnvelope(['status', '--json'], asked);
    }
    assert.deepEqual(seen, [
      MAX_CLI_TIMEOUT_MS,
      MAX_CLI_TIMEOUT_MS,
      1_500,
      100,
      100,
      DEFAULT_CLI_TIMEOUT_MS,
    ]);
  });

  test('polls only this machine and finishes the first sync', async () => {
    const orca = fakeOrca(async () => PAIRED_RESULT);
    const session = new PollerSession();
    await session.step(orca.client);
    assert.deepEqual(session.snapshot.botOrder, ['l-atlas', 'l-beacon']);
    assert.deepEqual(Object.keys(session.snapshot.bots), ['l-atlas', 'l-beacon']);
    assert.equal(session.snapshot.initialSyncComplete, true);
    assert.deepEqual([...new Set(orca.botCalls)].sort(), ['Atlas', 'Beacon']);
    assert.equal(session.botListFeed.machines.length, 2);
  });

  test('does not wait for a slow machine, and picks up its answer on a later tick', async () => {
    const { answers, botList } = slowBotList();
    const orca = fakeOrca(botList);
    const session = quickSession();
    const reachable = () => session.botListFeed.machines.map((m) => m.reachable);

    const first = await session.step(orca.client);
    assert.deepEqual(first.snapshot?.botOrder, ['l-atlas', 'l-beacon'], 'local bots are there');
    assert.equal(first.snapshot?.bots['l-atlas'].status.kind, 'Working');
    assert.equal(first.snapshot?.initialSyncComplete, false, 'the first list is still to come');
    await session.step(orca.client, { forceFull: true });
    assert.equal(answers.length, 1, 'one call at a time');

    answers[0](PAIRED_RESULT);
    await flush();
    assert.deepEqual(reachable(), [], 'nothing changes between ticks');
    const later = await session.step(orca.client);
    assert.equal(later.snapshot?.initialSyncComplete, true);
    assert.deepEqual(reachable(), [true, true]);
    assert.equal(session.snapshot.bots['l-beacon'].specialty, 'Quality');
    assert.equal((await session.step(orca.client)).snapshot, null, 'nothing new, nothing sent');

    await session.step(orca.client, { forceFull: true });
    answers[1]({ bots: LOCAL_BOTS, unreachable: [{ name: STUDIO.name }], clients: [LAPTOP] });
    await flush();
    assert.ok((await session.step(orca.client)).snapshot, 'a machine that went offline is news');
    assert.deepEqual(reachable(), [false, true]);
  });

  test('polls every bot before the first sync is over, however late it is named', async () => {
    // `worktree ps` names no bot, or only one, so a slow `bot list` is the first to name the others
    for (const known of [undefined, LOCAL_BOTS.slice(0, 1)]) {
      const { answers, botList } = slowBotList();
      const orca = fakeOrca(botList, { otherBots: () => known, asking: ['Beacon'] });
      const session = quickSession();
      await session.step(orca.client);
      await session.step(orca.client);
      answers[0](LOCAL_RESULT);
      await flush();
      for (let tick = 0; tick < 2 && !session.snapshot.initialSyncComplete; tick++) {
        await session.step(orca.client);
      }
      assert.equal(session.snapshot.initialSyncComplete, true);
      assert.deepEqual(
        Object.values(session.snapshot.bots).map((bot) => [bot.homeChatId, bot.needsYouCount]),
        [['home-l-atlas', 0], ['home-l-beacon', 1]]
      );
    }
  });

  test('takes the office for empty only when `bot list` says so', async () => {
    const empty = quickSession();
    await empty.step(fakeOrca(async () => ({ bots: [] }), { otherBots: () => undefined }).client);
    assert.equal(empty.snapshot.initialSyncComplete, true);

    let works = false;
    const orca = fakeOrca(
      async () => {
        if (!works) throw timedOut();
        return LOCAL_RESULT;
      },
      { otherBots: () => undefined, asking: ['Beacon'] }
    );
    const session = quickSession();
    await session.step(orca.client);
    assert.equal(session.snapshot.initialSyncComplete, false, 'nothing is known yet');
    works = true;
    await session.step(orca.client, { forceFull: true });
    assert.equal(session.snapshot.initialSyncComplete, true);
    assert.equal(session.snapshot.bots['l-beacon'].needsYouCount, 1);
  });

  test('a failed call keeps the last known machines, and after two they are offline', async () => {
    let fail = false;
    const orca = fakeOrca(async () => {
      if (fail) throw timedOut();
      return PAIRED_RESULT;
    });
    const session = new PollerSession();
    const reachable = () => session.botListFeed.machines.map((m) => m.reachable);
    const refresh = () => session.step(orca.client, { forceFull: true });
    await refresh();
    fail = true;
    await refresh();
    assert.deepEqual(reachable(), [true, true], 'one failure says little');
    assert.equal(session.snapshot.runtime.connected, true);
    await refresh();
    await refresh();
    assert.deepEqual(reachable(), [false, false]);
    assert.deepEqual(session.botListFeed.machines.map((m) => m.bots.length), [2, 1]);
    fail = false;
    await refresh();
    assert.deepEqual(reachable(), [true, true]);

    const neverWorked = new PollerSession();
    await neverWorked.step(orca.client);
    assert.equal(neverWorked.snapshot.initialSyncComplete, true, 'a failure does not block sync');
  });

  test('a restart of Orca clears the machines, and only one `bot list` runs at a time', async () => {
    // The new runtime id is first seen in `status`, or in the calls that run on every tick
    for (const forceFull of [true, false]) {
      let runtime = 'rt-1';
      const { answers, botList } = slowBotList();
      const orca = fakeOrca(botList, { runtimeId: () => runtime });
      const session = quickSession();
      await session.step(orca.client);
      answers[0](PAIRED_RESULT);
      await flush();
      await session.step(orca.client);
      assert.equal(session.botListFeed.machines.length, 2);
      assert.equal(session.snapshot.initialSyncComplete, true);

      await session.step(orca.client, { forceFull: true });
      runtime = 'rt-2';
      await session.step(orca.client, { forceFull });
      assert.deepEqual(session.botListFeed.machines, [], 'what the old runtime said is gone');
      assert.equal(session.snapshot.initialSyncComplete, false);
      assert.equal(answers.length, 2, 'the call to the old runtime still takes up a slot');

      answers[1](PAIRED_RESULT);
      await flush();
      assert.equal(answers.length, 3, 'the new runtime is asked as soon as that call is over');
      await session.step(orca.client);
      assert.deepEqual(session.botListFeed.machines, [], 'an answer from before the restart');

      answers[2](PAIRED_RESULT);
      await flush();
      await session.step(orca.client);
      assert.equal(session.botListFeed.machines.length, 2);
      assert.equal(session.snapshot.initialSyncComplete, true);
    }
  });

  test("keeps up with this machine's bots while `bot list` keeps failing", async () => {
    let bots = LOCAL_BOTS;
    let fail = false;
    let runtime = 'rt-1';
    const orca = fakeOrca(
      async () => {
        if (fail) throw timedOut();
        return { ...PAIRED_RESULT, bots: [...bots, ...STUDIO_BOTS] };
      },
      { bots: () => bots, asking: ['Beacon'], runtimeId: () => runtime }
    );
    const session = quickSession();
    await session.step(orca.client);
    assert.equal(Object.keys(session.snapshot.items).length, 1);

    fail = true;
    bots = [{ ...LOCAL_BOTS[0], paused: true }, CEDAR];
    await session.step(orca.client, { forceFull: true });
    assert.deepEqual(session.snapshot.botOrder, ['l-atlas', 'l-cedar']);
    assert.deepEqual(Object.keys(session.snapshot.bots), ['l-atlas', 'l-cedar']);
    assert.equal(session.snapshot.bots['l-atlas'].status.kind, 'Paused');
    assert.deepEqual(session.snapshot.items, {}, 'a deleted bot takes its questions along');

    // A bot that was deleted during a restart cannot be asked for its items any more
    runtime = 'rt-2';
    bots = [CEDAR];
    await session.step(orca.client, { forceFull: true });
    assert.deepEqual(Object.keys(session.snapshot.bots), ['l-cedar']);
    assert.equal(session.snapshot.initialSyncComplete, true);
  });

  test('an older answer neither drops a new bot nor brings a deleted one back', async () => {
    let bots = LOCAL_BOTS;
    const { answers, botList } = slowBotList();
    const orca = fakeOrca(botList, { bots: () => bots });
    const session = quickSession();
    const names = () => Object.values(session.snapshot.bots).map((bot) => bot.name);
    await session.step(orca.client);
    answers[0](LOCAL_RESULT);
    await flush();
    await session.step(orca.client, { forceFull: true });

    bots = [LOCAL_BOTS[0], CEDAR];
    await session.step(orca.client);
    assert.deepEqual(names(), ['Atlas', 'Cedar']);
    answers[1](LOCAL_RESULT);
    await flush();
    await session.step(orca.client);
    assert.deepEqual(names(), ['Atlas', 'Cedar']);
  });

  test('`bot list` decides which bots exist when `worktree ps` names none', async () => {
    let result: unknown = LOCAL_RESULT;
    const orca = fakeOrca(
      async () => {
        if (!result) throw timedOut();
        return result;
      },
      { otherBots: () => undefined }
    );
    const session = quickSession();
    await session.step(orca.client);
    for (const [next, left] of [
      [null, 2],
      [{ bots: [] }, 2],
      [{ bots: LOCAL_BOTS.slice(0, 1) }, 1],
    ] as const) {
      result = next;
      await session.step(orca.client, { forceFull: true });
      assert.equal(Object.keys(session.snapshot.bots).length, left);
      assert.equal(session.snapshot.botOrder.length, left);
    }
  });

  test('a `bot list` that keeps failing takes up a slot less and less often', async () => {
    let calls = 0;
    let fail = true;
    const orca = fakeOrca(async () => {
      calls++;
      if (fail) throw timedOut();
      return PAIRED_RESULT;
    });
    const session = quickSession();
    const runFor = async (seconds: number) => {
      calls = 0;
      for (const end = session.elapsedMs + seconds * 1000; session.elapsedMs < end; ) {
        await session.step(orca.client);
      }
      return calls;
    };
    // The list is due every 25 seconds, so about 12 times in 5 minutes
    assert.ok((await runFor(300)) <= 5, `${calls} calls`);
    calls = 0;
    await session.step(orca.client, { forceFull: true });
    assert.equal(calls, 1, 'a refresh asks at once');
    fail = false;
    await session.step(orca.client, { forceFull: true });
    assert.ok((await runFor(300)) >= 11, `${calls} calls once it works again`);
  });
});

describe('Paired machines: worker payload', () => {
  test('adds remote bots with a badge and an unknown status', async () => {
    const world = await mountBotWorld(fakeOrca(async () => PAIRED_RESULT));
    try {
      await world.tick(true);
      const { snapshot, rpgProfiles } = await world.state();
      assert.deepEqual(snapshot.botOrder, ['l-atlas', 'l-beacon', 'r-atlas', 'r-comet', 'r-fern']);
      assert.deepEqual(
        snapshot.botOrder.map((id) => snapshot.bots[id].status.kind),
        ['Working', 'Idle', 'Unknown', 'Paused', 'Unknown']
      );
      assert.equal(machineOf(snapshot, 'l-atlas'), undefined);
      assert.deepEqual(machineOf(snapshot, 'r-atlas'), {
        index: 0,
        name: 'Studio Mini',
        tag: 'SM',
        reachable: true,
      });
      assert.equal(machineOf(snapshot, 'r-fern')?.tag, 'MBP');
      // The remote bot that shares a name with a working local one shows nothing of its work
      assert.equal(snapshot.bots['r-atlas'].currentTaskTitle, null);
      assert.deepEqual(Object.keys(rpgProfiles ?? {}).sort(), ['l-atlas', 'l-beacon']);
    } finally {
      await world.worker.deactivate();
    }
  });

  test('switched off, the payload is the same as without paired machines', async () => {
    const alone = await mountBotWorld(fakeOrca(async () => LOCAL_RESULT));
    const paired = await mountBotWorld(
      fakeOrca(async () => PAIRED_RESULT),
      { showPairedMachines: false }
    );
    try {
      for (const world of [alone, paired]) {
        await world.tick(true);
        await world.tick();
      }
      assert.deepEqual(await paired.state(), await alone.state());

      await paired.changeSetting('showPairedMachines', true);
      await new Promise((resolve) => setTimeout(resolve, 20));
      assert.equal((await paired.state()).snapshot.botOrder.length, 5, 'on again without a poll');
    } finally {
      await alone.worker.deactivate();
      await paired.worker.deactivate();
    }
  });

  test('records events for this machine only and keeps private ids inside', async () => {
    let result: unknown = PAIRED_RESULT;
    const orca = fakeOrca(async () => result);
    const world = await mountBotWorld(orca, { allowQuickSend: true });
    try {
      await world.tick(true);
      orca.setTool('edit_file');
      await world.tick();
      result = {
        bots: LOCAL_BOTS,
        unreachable: [{ name: STUDIO.name }],
        clients: [LAPTOP, { name: 'Lab', onClient: 'private-3', bots: [{ id: 'r-new', name: 'Nova' }] }],
      };
      await world.tick(true);

      const state = await world.state();
      assert.equal(machineOf(state.snapshot, 'r-atlas')?.reachable, false);
      assert.equal(state.snapshot.bots['r-comet'].status.kind, 'Unknown', 'paused may be outdated');
      assert.equal(machineOf(state.snapshot, 'r-new')?.name, 'Lab');
      assert.deepEqual(state.events.map((e) => e.event.kind), ['ToolChanged']);

      const stored = JSON.stringify(world.host.data().storage);
      const posted = JSON.stringify([state, world.worker.posts]);
      assert.ok(posted.includes('Studio Mini'));
      for (const secret of ['private-env-1', 'private-install-9', 'private-3']) {
        assert.ok(!posted.includes(secret), `${secret} must not reach the UI`);
      }
      for (const text of ['private-', 'Studio Mini', 'MacBook', 'r-atlas', 'r-fern']) {
        assert.ok(!stored.includes(text), `${text} must not be stored`);
      }

      const reply = await world.worker.request('botWorld.sendQuickMessage', {
        botId: 'r-atlas',
        message: 'Hello',
      });
      assert.equal(reply.ok, false);
      if (!reply.ok) assert.equal(reply.code, 'unknown_bot');
      assert.deepEqual(world.sent, []);
    } finally {
      await world.worker.deactivate();
    }
  });

  test('Redact Mode hides machine names', async () => {
    const world = await mountBotWorld(
      fakeOrca(async () => PAIRED_RESULT),
      { redactMode: true }
    );
    try {
      await world.tick(true);
      const { snapshot } = await world.state();
      const { machine, agent, specialty } = snapshot.bots['r-atlas'];
      assert.deepEqual(machine, { index: 0, name: 'Machine #1', tag: '#1', reachable: true });
      assert.deepEqual([agent, specialty], ['Private', '']);
      assert.ok(!/Studio|MacBook|Ada/.test(JSON.stringify(world.worker.posts)));
    } finally {
      await world.worker.deactivate();
    }
  });

  test('an answer that is too big loses old history, then remote bots, then local data', async () => {
    const world = await mountBotWorld(fakeOrca(async () => PAIRED_RESULT));
    try {
      await world.tick(true);
      const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
      const trimmed = async (fill: (payload: BotWorldStatePayload, room: number) => void) => {
        const payload = { ...structuredClone(await world.state()), keyframes: [], events: [] };
        fill(payload, MAX_IPC_PAYLOAD_BYTES - bytes(payload));
        assert.ok(bytes(payload) > MAX_IPC_PAYLOAD_BYTES);
        world.controller['trimPayloadToBudget'](payload);
        assert.ok(bytes(payload) <= MAX_IPC_PAYLOAD_BYTES);
        return payload;
      };
      const event: WorldEvent = { kind: 'BotIdle', botId: 'l-atlas', botName: 'Atlas' };
      const long = await trimmed((payload, room) => {
        const record = { timestampMs: 1, summary: 'x'.repeat(room / 50), redactedSummary: '', event };
        payload.events = Array(50).fill(record);
      });
      assert.ok(long.events.length > 0, 'only the oldest part of a long history goes');
      assert.equal(long.snapshot.botOrder.length, 5);

      const full = await trimmed(({ snapshot }, room) => {
        snapshot.recentMessages = [{ subject: 'x'.repeat(room) }] as never;
      });
      assert.deepEqual(full.snapshot.botOrder, ['l-atlas', 'l-beacon']);
      assert.deepEqual(Object.keys(full.snapshot.bots), ['l-atlas', 'l-beacon']);
      assert.equal(full.snapshot.recentMessages.length, 1);
    } finally {
      await world.worker.deactivate();
    }
  });

  test('gives a remote bot an id that no other bot has', () => {
    const long = 'b'.repeat(120);
    const taken = ['bot-1', 'bot-1~1', long, `${long}~1`, `${'b'.repeat(118)}~1`];
    const local = {
      bots: Object.fromEntries(taken.map((id) => [id, { id, name: `Local ${id}` }])),
      botOrder: taken,
    } as unknown as WorldSnapshot;
    const machines = readPairedMachines({
      bots: ['bot-1', long].map((id) => ({ id, name: 'Remote', server: STUDIO })),
    });
    const merged = withPairedMachines(local, machines, false, 'en');
    assert.equal(merged.botOrder.length, taken.length + 2);
    assert.equal(new Set(merged.botOrder).size, merged.botOrder.length, 'no id twice');
    for (const id of taken) assert.equal(merged.bots[id].name, `Local ${id}`);
    for (const id of merged.botOrder.slice(taken.length)) {
      assert.equal(merged.bots[id].id, id);
      assert.equal(machineOf(merged, id)?.name, 'Studio Mini');
      assert.ok(id.length <= 120, 'still short enough for the appearance settings');
    }
  });

  test('tells apart equal ids and equal badges', () => {
    const twin = { ...LOCAL_BOTS[0], server: { name: "Bo's MacBook Pro", on: 'b' } };
    const machines = readPairedMachines({ bots: [twin], clients: [LAPTOP] });
    const local = {
      bots: { 'l-atlas': { id: 'l-atlas', name: 'Atlas' } },
      botOrder: ['l-atlas'],
    } as unknown as WorldSnapshot;
    const merged = withPairedMachines(local, machines, false, 'en');
    assert.deepEqual(merged.botOrder, ['l-atlas', 'l-atlas~1', 'r-fern']);
    assert.equal(merged.bots['l-atlas~1'].id, 'l-atlas~1');
    assert.equal(machineOf(merged, 'l-atlas~1')?.tag, 'MBP');
    assert.equal(machineOf(merged, 'r-fern')?.tag, 'MBP2');
    assert.deepEqual(local.botOrder, ['l-atlas'], 'the input is not changed');
    assert.equal(withPairedMachines(local, [], false, 'en'), local);
  });
});

describe('Paired machines: views', () => {
  test('the stage draws a machine badge and never a level or task for a remote bot', async () => {
    const snapshot = await uiSnapshot();
    const drawn = drawStage(snapshot);
    const boxes = (text: string) => drawn.filter((d) => d.text === text).map((d) => d.box);
    assert.deepEqual(boxes('SM'), [MACHINE_BADGE_COLORS[0], MACHINE_BADGE_COLORS[0]]);
    assert.deepEqual(boxes('MBP'), [MACHINE_BADGE_COLORS[1]]);
    assert.equal(boxes('? Remote').length, 2);
    assert.equal(boxes('Lv.1').length, 2);
    assert.equal(boxes('Prepare the release').length, 1);

    const offline = drawStage(await uiSnapshot({ studioOffline: true }));
    assert.deepEqual(
      offline.filter((d) => d.text === 'SM').map((d) => d.box),
      [OFFLINE_MACHINE_BADGE_COLOR, OFFLINE_MACHINE_BADGE_COLOR]
    );

    const alone = drawStage(localSnapshot(snapshot)).map((d) => d.text);
    assert.ok(!alone.some((text) => ['SM', 'MBP', '? Remote'].includes(text)));
    assert.ok(alone.includes('Lv.1'));
  });

  test('the board masks machine names with its own Redact switch', async () => {
    // The board can redact a payload that the worker sent unredacted
    const texts = drawStage(await uiSnapshot(), true).map((d) => d.text);
    assert.ok(texts.includes('#1') && texts.includes('#2'));
    assert.ok(!texts.some((text) => ['SM', 'MBP'].includes(text)));

    const snapshot = await uiSnapshot();
    const header = renderDetail(snapshot, snapshot.bots['r-atlas'], true, 'ko').textContent;
    assert.ok(header.includes('기기 #1'));
    assert.ok(!header.includes('Studio'));
  });

  test('details explain a remote bot and show no work of a local namesake', async () => {
    const snapshot = await uiSnapshot();
    snapshot.workers = { d1: workerOf('d1', 'Atlas', 'Check the links') };
    const titles = (view: FakeNode) => view.all('bw-section-title').map((n) => n.textContent);
    const s = UI_STRINGS.en;

    const remote = renderDetail(snapshot, snapshot.bots['r-atlas']);
    assert.equal(remote.all('bw-machine-badge')[0].textContent, 'Studio Mini');
    assert.equal(remote.all('bw-badge-remote')[0].textContent, 'Remote / unknown');
    assert.deepEqual(titles(remote), [s.sectionPairedMachine, s.sectionSwitchCharacter]);
    assert.ok(remote.textContent.includes(s.pairedMachineNote));
    assert.ok(!remote.textContent.includes(s.pairedMachineOfflineNote));
    assert.equal(remote.all('bw-btn-teleport').length, 0);

    const local = renderDetail(snapshot, snapshot.bots['l-atlas']);
    assert.equal(local.all('bw-machine-badge').length, 0);
    assert.ok(titles(local).includes(s.sectionActiveTask));
    assert.ok(local.all('bw-btn-teleport').length > 0);

    for (const [locale, name, status] of [
      ['ko', 'Studio Mini (오프라인)', '원격 / 알 수 없음'],
      ['zh', 'Studio Mini（离线）', '远程 / 未知'],
    ] as const) {
      const offline = await uiSnapshot({ studioOffline: true, locale });
      const view = renderDetail(offline, offline.bots['r-atlas'], false, locale);
      assert.equal(view.all('bw-machine-badge')[0].textContent, name);
      assert.equal(view.all('bw-badge-remote')[0].textContent, status);
      assert.ok(view.textContent.includes(UI_STRINGS[locale].pairedMachineOfflineNote));
    }
  });

  test('bot pills and pet name tags carry the badge', async () => {
    const snapshot = await uiSnapshot();
    const strip = new FakeNode('div');
    withFakeBrowser(() =>
      renderBotQuickPills(strip as unknown as HTMLElement, {
        snapshot,
        selectedBotId: null,
        onSelectBot: () => {},
      })
    );
    assert.deepEqual(
      strip.children.map((pill) => [pill.textContent, pill.all('bw-machine-badge').length]),
      [['Atlas', 0], ['Beacon', 0], ['AtlasSM', 1], ['CometSM', 1], ['FernMBP', 1]]
    );
    assert.equal(strip.children[2].attrs.get('data-bw-tip'), 'Atlas · Studio Mini · Remote / unknown');

    const drawn: DrawnText[] = [];
    withFakeBrowser(() => {
      const pets = new PetTerrariumRenderer(fakeCanvas(drawn), { onSelectAndPet: () => {} });
      pets.update({ ...VIEW, snapshot, redactMode: false, locale: 'en' });
      pets.renderNow();
      const states = new Map(pets.engine.pets.map((pet) => [pet.botId, pet.aiState]));
      assert.equal(states.get('r-fern'), 'sitting', 'a bot in an unknown state does nothing');
      pets.dispose();
    });
    const texts = drawn.map((d) => d.text);
    for (const label of ['Atlas', 'SM · Atlas', 'MBP · Fern']) assert.ok(texts.includes(label), label);
  });

  test('Creator Studio names the machine of each remote bot', async () => {
    const snapshot = await uiSnapshot({ studioOffline: true });
    const labels = (redactMode: boolean) => {
      const modal = new FakeNode('div');
      const noop = () => {};
      withFakeBrowser(() =>
        renderCreatorStudioModal(modal as unknown as HTMLElement, {
          open: true,
          tab: 'avatars',
          snapshot,
          selectedBotId: null,
          creatorAssets: { packName: '', customAvatars: {}, customBackground: null, updatedAtMs: 0 },
          redactMode,
          locale: 'en',
          statusMessage: null,
          onChangeTab: noop,
          onChangeTargetBot: noop,
          onUploadAvatar: noop,
          onResetAvatar: noop,
          onUploadBackground: noop,
          onResetBackground: noop,
          onExportPack: noop,
          onImportPackFile: noop,
          onResetAll: noop,
          onClose: noop,
        })
      );
      return modal.all('bw-creator-select')[0].children.map((option) => option.textContent);
    };
    assert.deepEqual(labels(false), [
      'Atlas',
      'Beacon',
      'Atlas · Studio Mini (offline)',
      'Comet · Studio Mini (offline)',
      "Fern · Ada's MacBook Pro",
    ]);
    assert.equal(labels(true)[4], 'Bot #5 · Machine #2');
  });

  test('search finds bots by machine', async () => {
    const snapshot = await uiSnapshot();
    const find = (query: string, redactMode = false) => [
      ...filterBotIds(snapshot, { preset: 'all', query, redactMode, locale: 'en' }),
    ];
    assert.deepEqual(find('studio'), ['r-atlas', 'r-comet']);
    assert.deepEqual(find('mbp'), ['r-fern']);
    assert.deepEqual(find('studio', true), []);
    assert.deepEqual(find('machine #1', true), ['r-atlas', 'r-comet']);
  });

  test('work on this machine is never shown at a remote bot with the same name', async () => {
    const snapshot = await uiSnapshot();
    snapshot.workers = {
      d1: workerOf('d1', 'Atlas', 'Check the links'),
      d2: workerOf('d2', 'Comet', 'Left by a bot that is gone'),
    };
    const layout = StageLayout.fromSnapshot(snapshot, getThemeConfig(VIEW.themeId));
    assert.deepEqual(
      [...layout.workerSeats].map(([id, seat]) => [id, seat.parentBotId]),
      [['d1', 'l-atlas']]
    );
    assert.deepEqual(
      buildCollabNetwork([], snapshot).map((edge) => edge.id),
      ['bot_worker:l-atlas::d1']
    );
    const filter = (preset: StatusFilterPreset, query = '') => [
      ...filterBotIds(snapshot, { preset, query, redactMode: false, locale: 'en' }),
    ];
    assert.deepEqual(filter('working'), ['l-atlas']);
    assert.deepEqual(filter('workers'), ['l-atlas']);
    assert.deepEqual(filter('all', 'check the links'), ['l-atlas']);
  });

  test('counts, links and badges are about the bots on this machine', async () => {
    const snapshot = await uiSnapshot();
    const now = VIEW.displayTimestampMs;
    const actor = (botId: string, botName: string) => ({ kind: 'Bot', botId, botName }) as const;
    const [fern, comet, beacon] = [
      actor('r-fern', 'Fern'),
      actor('r-comet', 'Comet'),
      actor('l-beacon', 'Beacon'),
    ];
    // A bot that moved to another machine can still be in the last 24 hours of events
    const happened: WorldEvent[] = [
      { kind: 'Handoff', messageId: 'm1', from: fern, to: comet, subject: '' },
      { kind: 'Handoff', messageId: 'm2', from: fern, to: beacon, subject: '' },
      { kind: 'Handoff', messageId: 'm3', from: fern, to: beacon, subject: '' },
      {
        kind: 'AutomationRun',
        automationId: 'a1',
        automationName: 'Nightly',
        botId: 'r-fern',
        botName: 'Fern',
        success: true,
        noReply: false,
        error: null,
      },
    ];
    const events: WorldEventRecord[] = happened.map((event) => ({
      timestampMs: now - 1000,
      summary: '',
      redactedSummary: '',
      event,
    }));
    snapshot.workers = {
      d1: { ...workerOf('d1', 'Comet', 'Moved along'), parentBotId: 'r-comet' },
      d2: { ...workerOf('d2', 'Beacon', 'Check the links'), parentBotId: 'l-beacon' },
    };
    assert.deepEqual(
      buildCollabNetwork(events, snapshot, { nowMs: now }).map((edge) => edge.id),
      ['bot_worker:l-beacon::d2']
    );

    const badges = computeOfficeBadges(events, snapshot, { nowMs: now });
    assert.deepEqual(Object.keys(badges.badgesByBot), ['l-beacon']);
    assert.ok(badges.awards.every((award) => award.botId === 'l-beacon'));
    assert.notEqual(badges.mvpBotId, 'r-fern');

    const photo = buildPhotoCardMetadata({
      snapshot,
      events,
      themeId: VIEW.themeId,
      redactMode: false,
      locale: 'en',
      timestampMs: now,
    });
    assert.deepEqual([photo.bots, photo.working], [2, 1]);
  });

  test('a replay without keyframes shows this machine only, like the stored ones', async () => {
    const live = await uiSnapshot();
    const theme = getThemeConfig(VIEW.themeId);
    const event: WorldEvent = { kind: 'BotIdle', botId: 'l-atlas', botName: 'Atlas' };
    const events = [1, 2, 3].map((n) => ({
      timestampMs: live.capturedAt - 1000 * n,
      summary: '',
      redactedSummary: '',
      event,
    }));
    for (const log of [[], events.reverse()]) {
      const replay = new ReplayController();
      const shown = () => orderedSnapshotBotIds(replay.snapshot);
      replay.advanceToTimestamp(live.capturedAt, 0.1, [], log, live, theme);
      assert.deepEqual(shown(), ['l-atlas', 'l-beacon'], 'timelapse, first frame');
      replay.advanceToTimestamp(live.capturedAt, 0.1, [], log, live, theme);
      assert.deepEqual(shown(), ['l-atlas', 'l-beacon'], 'timelapse');
      replay.resyncSnapshot([], live, theme);
      assert.deepEqual(shown(), ['l-atlas', 'l-beacon'], 'new data');
      replay.seekFraction(0, [], log, live, theme);
      assert.deepEqual(shown(), ['l-atlas', 'l-beacon'], 'seek');
      replay.togglePlay([], log, live, theme);
      replay.step(0.1, [], log, live, theme);
      assert.deepEqual(shown(), ['l-atlas', 'l-beacon'], 'play');
    }
    assert.equal(live.botOrder.length, 5, 'the live snapshot is not changed');
  });

  test('the owner can only greet bots on this machine', async () => {
    const snapshot = await uiSnapshot();
    const owner = new OwnerAvatarController();
    owner.setRoaming(true);
    const nearest = (...ids: string[]) =>
      owner.findNearbyBot(snapshot, new Map(ids.map((id) => [id, [owner.x, owner.y] as const])));
    assert.equal(nearest('r-atlas'), null);
    assert.equal(nearest('l-beacon', 'r-atlas')?.botId, 'l-beacon');
  });

  test('the send bar does nothing while a remote bot is selected', async () => {
    const snapshot = await uiSnapshot();
    withFakeBrowser(() => {
      const sent: string[][] = [];
      const bar = new QuickSendBar({ onSend: (botId, message) => sent.push([botId, message]) });
      const root = bar.root as unknown as FakeNode;
      const input = bar.input as unknown as FakeNode;
      const select = (selectedBotId: string | null) => {
        bar.update({
          snapshot,
          selectedBotId,
          redactMode: false,
          allowQuickSend: true,
          demoMode: false,
          locale: 'en',
          sending: false,
        });
        return [root.inert, root.attrs.get('aria-hidden')];
      };
      const pressEnter = () => input.onKeyDown?.({ key: 'Enter', preventDefault() {} });
      const clickSend = () => root.all('bw-quicksend-btn')[0].onClick?.();
      input.value = 'Hello';

      assert.deepEqual(select('l-beacon'), [false, 'false']);
      const targets = root.all('bw-quicksend-select')[0].children.map((option) => option.textContent);
      assert.deepEqual(targets, ['Atlas', 'Beacon']);
      pressEnter();
      assert.deepEqual(sent.splice(0), [['l-beacon', 'Hello']]);

      assert.deepEqual(select('r-atlas'), [true, 'true']);
      pressEnter();
      clickSend();
      assert.deepEqual(sent, [], 'nothing goes to the last target either');

      assert.deepEqual(select('l-atlas'), [false, 'false']);
      clickSend();
      assert.deepEqual(sent, [['l-atlas', 'Hello']]);
    });
  });

  test('a toy gives XP to a bot on this machine', async () => {
    const snapshot = await uiSnapshot();
    assert.equal(toyXpTarget(snapshot, 'l-beacon'), 'l-beacon');
    assert.equal(toyXpTarget(snapshot, 'r-comet'), 'l-atlas');
    assert.equal(toyXpTarget(snapshot, null), 'l-atlas');
    snapshot.bots = { 'r-comet': snapshot.bots['r-comet'] };
    snapshot.botOrder = ['r-comet'];
    assert.equal(toyXpTarget(snapshot, 'r-comet'), null, 'no bot here, so nobody to ask for');
  });

  test('a stored frame keeps an unknown status', async () => {
    const buffer = new TimelineBuffer();
    buffer.recordKeyframe(await uiSnapshot(), VIEW.displayTimestampMs);
    const stored = JSON.parse(JSON.stringify(buffer.serialize()));
    const [frame] = TimelineBuffer.hydrate(stored, VIEW.displayTimestampMs + 1000).keyframes;
    assert.equal(frame.snapshot.bots['r-fern'].status.kind, 'Unknown');
    assert.equal(frame.snapshot.bots['l-beacon'].status.kind, 'Idle');
  });

  test('the setting is on by default and both pages use it the same way', () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve('orca-plugin.json'), 'utf8')) as {
      contributes: { settings: Array<{ key: string; type: string; default: unknown }> };
    };
    const setting = manifest.contributes.settings.find((s) => s.key === 'showPairedMachines');
    assert.equal(setting?.type, 'boolean');
    assert.equal(setting?.default, true);
    for (const page of ['panel/main.ts', 'editor/main.ts']) {
      const source = fs.readFileSync(path.resolve(page), 'utf8');
      // Events, reports, the count in the toolbar and XP are about this machine's bots
      assert.match(source, /diffSnapshots\(\s*localSnapshot\(/, page);
      assert.match(source, /buildOfficeReport\(state\.payload\.events, localSnapshot\(/, page);
      const toolbars = source.match(/(?<=\n)  const botCount = .*;\n  syncToolbarChrome\(/g) ?? [];
      assert.ok(toolbars.length > 0, page);
      for (const toolbar of toolbars) assert.match(toolbar, /localSnapshot\(snap\)/, page);
      assert.match(source, /const targetId = toyXpTarget\(/, page);
      assert.match(source, /function awardBotRpgXp\(.*\n  if \(.*\.machine\) return;/, page);
    }
  });
});
