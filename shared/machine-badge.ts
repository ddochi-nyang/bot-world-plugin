import type { BotMachine, BotState, UiLocale } from '../src/types.ts';
import { tStrings } from './i18n.ts';

/**
 * Fill colours for machine badges, away from the indigo and amber of the level badge that sits in the
 * same corner. White text on each has a contrast of at least 4.5:1.
 */
export const MACHINE_BADGE_COLORS: readonly string[] = [
  '#0f766e',
  '#be185d',
  '#0369a1',
  '#4d7c0f',
  '#a21caf',
  '#9a3412',
];
export const OFFLINE_MACHINE_BADGE_COLOR = '#64748b';

export function machineBadgeColor(machine: BotMachine): string {
  return machine.reachable
    ? MACHINE_BADGE_COLORS[machine.index % MACHINE_BADGE_COLORS.length]
    : OFFLINE_MACHINE_BADGE_COLOR;
}

/** What to show for a bot's machine. Redact Mode hides its name, which often holds the owner's. */
export function visibleMachine(
  machine: BotMachine,
  redactMode: boolean,
  locale: UiLocale
): BotMachine {
  if (!redactMode) return machine;
  const number = machine.index + 1;
  return { ...machine, name: tStrings(locale).machineNumbered(number), tag: `#${number}` };
}

/** The machine's name, with a note when it is offline. */
export function machineTitle(machine: BotMachine, redactMode: boolean, locale: UiLocale): string {
  const { name, reachable } = visibleMachine(machine, redactMode, locale);
  return reachable ? name : tStrings(locale).machineOffline(name);
}

/** Adds the machine to a bot's label. A bot on this machine keeps its label as it is. */
export function labelWithMachine(
  label: string,
  bot: BotState,
  redactMode: boolean,
  locale: UiLocale
): string {
  return bot.machine ? `${label} · ${machineTitle(bot.machine, redactMode, locale)}` : label;
}
