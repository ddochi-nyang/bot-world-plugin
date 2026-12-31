import { normalizeSafeAgentKey } from './tool-activity.ts';
import {
  type SessionAgentSummary,
  type SessionBotSummary,
  type SessionMetricsSummary,
  type WorldSnapshot,
  isSafeKey,
  toPlainSafeRecord,
} from './types.ts';

export const SESSION_METRICS_COOLDOWN_MS = 60_000;
export const SESSION_LIST_LIMIT = 200;
const MAX_SESSION_AGENT_SUMMARIES = 12;
const MAX_SESSION_BOT_SUMMARIES = 32;
const MAX_SESSION_METRICS_BYTES = 1950;
const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const utf8Encoder = new TextEncoder();

export type RawAgentSession = {
  sessionId?: unknown;
  agent?: unknown;
  title?: unknown;
  workspaceId?: unknown;
  hostId?: unknown;
  branch?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
  messageCount?: unknown;
  totalTokens?: unknown;
  running?: unknown;
};

function clampNonNegInt(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return 0;
  return Math.min(Number.MAX_SAFE_INTEGER, Math.trunc(raw));
}

/**
 * Aggregates past/running Orca sessions into strictly de-identified integer counts.
 * `sessionId`, `title`, `branch`, `hostId`, and raw paths are never stored or returned.
 */
export function aggregateSessionMetrics(
  rawResponse: unknown,
  options: {
    nowMs: number;
    snapshot: WorldSnapshot;
    workspaceBotMap: ReadonlyMap<string, string>;
  }
): SessionMetricsSummary | null {
  if (!rawResponse || typeof rawResponse !== 'object' || Array.isArray(rawResponse)) {
    return null;
  }
  const rec = rawResponse as { sessions?: unknown; truncated?: unknown };
  if (!Array.isArray(rec.sessions)) {
    return null;
  }

  const nowMs = Number.isFinite(options.nowMs) && options.nowMs > 0 ? options.nowMs : Date.now();
  const cutoff24h = nowMs - DAY_MS;
  const cutoff7d = nowMs - WEEK_MS;
  const futureSlack = nowMs + 5 * 60_000;

  let sessions24h = 0;
  let sessions7d = 0;
  let messages24h = 0;
  let messages7d = 0;
  let tokens24h = 0;
  let tokens7d = 0;
  let runningCount = 0;

  const agentMap = new Map<string, SessionAgentSummary>();
  const botMap = new Map<string, SessionBotSummary>();

  const workerWorktreeBot = new Map<string, string>();
  for (const w of Object.values(options.snapshot.workers)) {
    if (
      w.worktreeId &&
      w.parentBotId &&
      isSafeKey(w.parentBotId) &&
      Object.hasOwn(options.snapshot.bots, w.parentBotId) &&
      !options.snapshot.bots[w.parentBotId].machine
    ) {
      workerWorktreeBot.set(w.worktreeId, w.parentBotId);
    }
  }

  for (const raw of rec.sessions) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const s = raw as RawAgentSession;
    const updatedAt =
      typeof s.updatedAt === 'number' && Number.isFinite(s.updatedAt) && s.updatedAt > 0
        ? s.updatedAt
        : 0;
    const running = s.running === true;
    const in24h = running || (updatedAt >= cutoff24h && updatedAt <= futureSlack);
    const in7d = running || (updatedAt >= cutoff7d && updatedAt <= futureSlack);
    if (!in7d) continue;

    const msgCount = clampNonNegInt(s.messageCount);
    const tokCount = clampNonNegInt(s.totalTokens);
    const agentKey = normalizeSafeAgentKey(s.agent);

    if (running) runningCount += 1;
    sessions7d += 1;
    messages7d += msgCount;
    tokens7d += tokCount;
    if (in24h) {
      sessions24h += 1;
      messages24h += msgCount;
      tokens24h += tokCount;
    }

    let ag = agentMap.get(agentKey);
    if (!ag) {
      ag = {
        agent: agentKey,
        sessions24h: 0,
        sessions7d: 0,
        messages24h: 0,
        messages7d: 0,
        tokens24h: 0,
        tokens7d: 0,
        runningCount: 0,
      };
      agentMap.set(agentKey, ag);
    }
    if (running) ag.runningCount += 1;
    ag.sessions7d += 1;
    ag.messages7d += msgCount;
    ag.tokens7d += tokCount;
    if (in24h) {
      ag.sessions24h += 1;
      ag.messages24h += msgCount;
      ag.tokens24h += tokCount;
    }

    if (typeof s.workspaceId === 'string' && s.workspaceId.trim().length > 0) {
      const wsId = s.workspaceId.trim();
      const matchedBotId =
        options.workspaceBotMap.get(wsId) ?? workerWorktreeBot.get(wsId) ?? null;
      if (
        matchedBotId &&
        isSafeKey(matchedBotId) &&
        Object.hasOwn(options.snapshot.bots, matchedBotId) &&
        !options.snapshot.bots[matchedBotId].machine
      ) {
        let bm = botMap.get(matchedBotId);
        if (!bm) {
          bm = {
            botId: matchedBotId,
            sessions24h: 0,
            sessions7d: 0,
            tokens24h: 0,
            tokens7d: 0,
            runningCount: 0,
          };
          botMap.set(matchedBotId, bm);
        }
        if (running) bm.runningCount += 1;
        bm.sessions7d += 1;
        bm.tokens7d += tokCount;
        if (in24h) {
          bm.sessions24h += 1;
          bm.tokens24h += tokCount;
        }
      }
    }
  }

  const byAgent = Array.from(agentMap.values())
    .sort(
      (a, b) =>
        b.tokens7d - a.tokens7d ||
        b.sessions7d - a.sessions7d ||
        a.agent.localeCompare(b.agent)
    )
    .slice(0, MAX_SESSION_AGENT_SUMMARIES);

  const sortedBots = Array.from(botMap.values())
    .sort(
      (a, b) =>
        b.tokens7d - a.tokens7d ||
        b.sessions7d - a.sessions7d ||
        a.botId.localeCompare(b.botId)
    )
    .slice(0, MAX_SESSION_BOT_SUMMARIES);

  const summary: SessionMetricsSummary = {
    capturedAtMs: nowMs,
    sessions24h,
    sessions7d,
    messages24h,
    messages7d,
    tokens24h,
    tokens7d,
    runningCount,
    truncated: rec.truncated === true,
    byAgent,
    byBot: toPlainSafeRecord(sortedBots.map((b) => [b.botId, b])),
  };

  // Enforce strict < 2 KiB budget
  const botKeys = Object.keys(summary.byBot);
  while (
    utf8Encoder.encode(JSON.stringify(summary)).byteLength > MAX_SESSION_METRICS_BYTES &&
    botKeys.length > 0
  ) {
    const tail = botKeys.pop();
    if (tail) delete summary.byBot[tail];
  }
  while (
    utf8Encoder.encode(JSON.stringify(summary)).byteLength > MAX_SESSION_METRICS_BYTES &&
    summary.byAgent.length > 0
  ) {
    summary.byAgent.pop();
  }

  return summary;
}
