/**
 * Bots on paired computers.
 *
 * `orca bot list --json` already names them, so no extra command is run. They stay out of the
 * poller's snapshot, because per-bot commands, events, alerts and the stored timeline are all about
 * this computer's bots. They are added only to the copy of the snapshot that the UI gets.
 */
import { visibleMachine } from '../shared/machine-badge.ts';
import { tStrings } from '../shared/i18n.ts';
import { asArray, asBool, asObj, asStr, sanitizeOptionText } from './normalize.ts';
import { type BotState, type UiLocale, type WorldSnapshot, isSafeKey } from './types.ts';

export type PairedBot = {
  id: string;
  name: string;
  agent: string;
  specialty: string;
  paused: boolean;
};

export type PairedMachine = {
  /** Tells computers apart between polls. Can hold a private id, so it never leaves the worker. */
  ref: string;
  /** Kept for as long as the computer is listed, so its desks, colour and alias stay put. */
  index: number;
  name: string;
  /** False when it did not answer the last check. `bots` is then what it had before. */
  reachable: boolean;
  bots: PairedBot[];
};

const MAX_PAIRED_MACHINES = 8;
const MAX_PAIRED_BOTS = 64;
/** Appearance settings take ids of up to 128 characters, and an id clash adds a short suffix. */
const MAX_BOT_ID_CHARS = 120;
const MAX_MACHINE_NAME_CHARS = 60;
const MAX_TAG_COLUMNS = 6;
const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

function readPairedBot(raw: unknown): PairedBot | null {
  const bot = asObj(raw);
  const id = bot ? asStr(bot.id) : null;
  if (!bot || !id || !isSafeKey(id)) return null;
  if (id.length > MAX_BOT_ID_CHARS || CONTROL_CHAR_RE.test(id)) return null;
  return {
    id,
    name: sanitizeOptionText(bot.name, 80) || id,
    agent: sanitizeOptionText(bot.agent, 40),
    specialty: sanitizeOptionText(bot.specialty, 200),
    paused: asBool(bot.paused),
  };
}

/**
 * Reads the paired computers out of a `bot list` result. Orca reports them in three places:
 * - `bots[].server`: the bot runs on a server this computer is paired to.
 * - `unreachable[]`: such a server did not answer. Only its name is given, so it keeps the bots it
 *   had in `previous`.
 * - `clients[]`: a computer paired to this one, with the ids and names of the bots it shares.
 */
export function readPairedMachines(
  result: unknown,
  previous: ReadonlyArray<PairedMachine> = []
): PairedMachine[] {
  const res = asObj(result);
  if (!res) return [...previous];

  const machines = new Map<string, PairedMachine>();
  const seenBotIds = new Set<string>();
  const place = (ref: string, name: string, reachable: boolean, bot: PairedBot | null): void => {
    // Computers paired both ways are listed as a server and as a client: show their bots once.
    if (!bot || seenBotIds.has(bot.id) || seenBotIds.size >= MAX_PAIRED_BOTS) return;
    let machine = machines.get(ref);
    if (!machine) {
      if (machines.size >= MAX_PAIRED_MACHINES) return;
      machine = { ref, index: -1, name, reachable, bots: [] };
      machines.set(ref, machine);
    }
    seenBotIds.add(bot.id);
    machine.bots.push(bot);
  };

  for (const raw of asArray(res.bots)) {
    const server = asObj(asObj(raw)?.server);
    const name = sanitizeOptionText(server?.name, MAX_MACHINE_NAME_CHARS);
    const address = asStr(server?.on) || name;
    if (address) place(`server:${address}`, name, true, readPairedBot(raw));
  }

  const silentNames = new Set(
    asArray(res.unreachable).map((raw) =>
      sanitizeOptionText(asObj(raw)?.name, MAX_MACHINE_NAME_CHARS)
    )
  );
  for (const old of previous) {
    if (machines.has(old.ref) || !old.ref.startsWith('server:')) continue;
    if (!silentNames.has(old.name)) continue;
    for (const bot of old.bots) place(old.ref, old.name, false, bot);
  }

  for (const raw of asArray(res.clients)) {
    const client = asObj(raw);
    const name = sanitizeOptionText(client?.name, MAX_MACHINE_NAME_CHARS);
    const address = asStr(client?.onClient) || name;
    if (!address) continue;
    for (const bot of asArray(client?.bots)) {
      place(`client:${address}`, name, true, readPairedBot(bot));
    }
  }

  const list = [...machines.values()];
  for (const machine of list) {
    machine.index = previous.find((old) => old.ref === machine.ref)?.index ?? -1;
  }
  for (const machine of list) {
    if (machine.index >= 0) continue;
    let free = 0;
    while (list.some((other) => other.index === free)) free++;
    machine.index = free;
  }
  return list.sort((a, b) => a.index - b.index);
}

/** CJK characters and emoji take up about two columns. */
function columns(text: string): number {
  let total = 0;
  for (const ch of text) total += (ch.codePointAt(0) ?? 0) >= 0x1100 ? 2 : 1;
  return total;
}

function clipTag(text: string): string {
  if (columns(text) <= MAX_TAG_COLUMNS) return text;
  let out = '';
  for (const ch of text) {
    if (columns(out + ch) >= MAX_TAG_COLUMNS) break;
    out += ch;
  }
  return `${out}…`;
}

/**
 * Shortens a computer name for a badge: `Ada's MacBook Pro` gives `MBP`, `build-server-12` gives
 * `BS12`, and a name that is already short stays as it is.
 */
export function machineTag(name: string): string {
  const lastOctet = /^(?:\d{1,3}\.){3}(\d{1,3})(?::\d+)?$/.exec(name)?.[1];
  if (lastOctet) return `.${lastOctet}`;

  const host = name.includes(' ') ? name : name.replace(/(?!^)\..*$/, '');
  const base = host.replace(/^\S+['’]s\s+/, '');
  if (columns(base) <= MAX_TAG_COLUMNS) return base;

  const words = base.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').match(/\p{N}+|[\p{L}\p{M}]+/gu) ?? [];
  if (words.length < 2) return clipTag(base);
  return clipTag(
    words
      .map((word) => (/^\p{N}/u.test(word) ? word : (Array.from(word)[0] ?? '').toUpperCase()))
      .join('')
  );
}

/**
 * Adds the bots of paired computers after this computer's own. Orca does not report what they are
 * doing, so their status is unknown. Returns the same snapshot when there is nothing to add.
 */
export function withPairedMachines(
  snapshot: WorldSnapshot,
  machines: ReadonlyArray<PairedMachine>,
  redactMode: boolean,
  locale: UiLocale
): WorldSnapshot {
  if (machines.length === 0) return snapshot;
  const s = tStrings(locale);
  const bots = { ...snapshot.bots };
  const botOrder = [...snapshot.botOrder];
  const usedTags = new Set<string>();

  for (const { index, name, reachable, bots: machineBots } of machines) {
    const baseTag = machineTag(name) || `#${index + 1}`;
    let tag = baseTag;
    for (let n = 2; usedTags.has(tag); n++) tag = `${baseTag}${n}`;
    usedTags.add(tag);
    const machine = visibleMachine(
      { index, name: name || s.machineNumbered(index + 1), tag, reachable },
      redactMode,
      locale
    );

    for (const bot of machineBots) {
      // A computer set up from a copy of this one can have bots with the same ids.
      const id = Object.hasOwn(bots, bot.id) ? `${bot.id}~${index + 1}` : bot.id;
      const state: BotState = {
        id,
        name: bot.name,
        agent: redactMode ? s.privateLabel : bot.agent,
        paused: bot.paused,
        specialty: redactMode ? '' : bot.specialty,
        status: bot.paused && reachable ? { kind: 'Paused' } : { kind: 'Unknown' },
        currentTaskTitle: null,
        currentTool: null,
        lastActivityAt: null,
        homeChatId: null,
        needsYouCount: 0,
        activeWorkerCount: 0,
        machine,
      };
      bots[id] = state;
      botOrder.push(id);
    }
  }
  return { ...snapshot, bots, botOrder };
}
