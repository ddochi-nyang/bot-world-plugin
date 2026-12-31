import {
  type ToolActivitiesMap,
  type ToolActivityCategory,
  type ToolActivityEntry,
  type WorldSnapshot,
  isSafeKey,
  isWorkerActive,
  isWorkerVisibleOnStage,
  toPlainSafeRecord,
} from './types.ts';

export const TOOL_ACTIVITY_TTL_MS = 15_000;
export const MAX_TOOL_ACTIVITY_ENTRIES = 64;

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;

const KNOWN_AGENT_KEYS = new Set([
  'claude',
  'codebuddy',
  'codex',
  'qoder',
  'qoder-cn',
  'qwen-code',
  'gemini',
  'antigravity',
  'opencode',
  'opencode2',
  'pi',
  'mimo-code',
  'droid',
  'grok',
  'devin',
  'omp',
  'prime-agent',
  'copilot',
  'cursor',
  'kimi',
  'muse',
  'zcode',
  'dsh',
  'jcode',
  'kiro',
  'hermes',
]);

/**
 * Classifies an agent tool name into a coarse, non-PII category.
 * Raw tool names, inputs, and outputs are never stored or forwarded.
 */
export function classifyToolCategory(toolName: unknown): ToolActivityCategory {
  if (typeof toolName !== 'string') return 'tool';
  const norm = toolName.trim().toLowerCase();
  if (!norm) return 'tool';

  if (
    norm.startsWith('mcp') ||
    norm === 'call_mcp_tool' ||
    norm.includes('_mcp_') ||
    norm.includes('mcp_tool')
  ) {
    return 'mcp';
  }

  if (
    norm === 'test' ||
    norm === 'tests' ||
    norm === 'run_test' ||
    norm === 'run_tests' ||
    norm === 'pytest' ||
    norm === 'jest' ||
    norm === 'vitest' ||
    norm === 'mocha' ||
    norm === 'playwright' ||
    norm === 'cypress' ||
    norm.endsWith('_test') ||
    norm.endsWith('_tests') ||
    norm.startsWith('test_') ||
    /^(?:cargo|go|npm|pnpm|yarn|node|orca)[\s_:-]+test\b/.test(norm)
  ) {
    return 'test';
  }

  if (
    norm === 'search_web' ||
    norm === 'web_search' ||
    norm === 'websearch' ||
    norm === 'web_fetch' ||
    norm === 'webfetch' ||
    norm === 'fetch_url' ||
    norm === 'read_url_content' ||
    norm === 'open_url' ||
    norm === 'http_request' ||
    norm.startsWith('browser_')
  ) {
    return 'web';
  }

  if (norm === 'git' || /^git[\s_:-]/.test(norm)) {
    return 'git';
  }

  if (
    norm === 'grep' ||
    norm === 'grep_search' ||
    norm === 'ripgrep' ||
    norm === 'ripgrep_search' ||
    norm === 'rg' ||
    norm === 'glob' ||
    norm === 'find_by_name' ||
    norm === 'find_files' ||
    norm === 'list_dir' ||
    norm === 'ls' ||
    norm === 'search' ||
    norm === 'codebase_search' ||
    norm === 'find_in_files'
  ) {
    return 'search';
  }

  if (
    norm === 'read' ||
    norm === 'read_file' ||
    norm === 'view_file' ||
    norm === 'view_file_outline' ||
    norm === 'view_code_item' ||
    norm === 'cat' ||
    norm === 'read_resource' ||
    norm === 'list_resources' ||
    norm === 'get_file' ||
    norm === 'open_file' ||
    norm === 'notebook_read'
  ) {
    return 'read';
  }

  if (
    norm === 'edit' ||
    norm === 'edit_file' ||
    norm === 'write' ||
    norm === 'write_file' ||
    norm === 'write_to_file' ||
    norm === 'replace_file_content' ||
    norm === 'multi_replace_file_content' ||
    norm === 'create_file' ||
    norm === 'delete_file' ||
    norm === 'remove_file' ||
    norm === 'apply_patch' ||
    norm === 'patch' ||
    norm === 'str_replace' ||
    norm === 'notebook_edit' ||
    norm === 'save_file' ||
    norm === 'update_file'
  ) {
    return 'edit';
  }

  if (
    norm === 'bash' ||
    norm === 'run_command' ||
    norm === 'exec_command' ||
    norm === 'run_shell_command' ||
    norm === 'execute' ||
    norm === 'shell' ||
    norm === 'terminal' ||
    norm === 'command_status' ||
    norm === 'send_command_input' ||
    norm === 'run_script' ||
    norm === 'powershell' ||
    norm === 'cmd'
  ) {
    return 'bash';
  }

  return 'tool';
}

export function normalizeSafeAgentKey(rawAgent: unknown): string {
  if (typeof rawAgent !== 'string') return 'other';
  const trimmed = rawAgent.trim().toLowerCase();
  if (!trimmed || CONTROL_CHAR_RE.test(trimmed)) return 'other';
  if (KNOWN_AGENT_KEYS.has(trimmed)) return trimmed;
  if (trimmed.includes('claude')) return 'claude';
  if (trimmed.includes('codex')) return 'codex';
  if (trimmed.includes('gemini')) return 'gemini';
  if (trimmed.includes('antigravity') || trimmed === 'agy') return 'antigravity';
  if (trimmed.includes('copilot')) return 'copilot';
  if (trimmed.includes('cursor')) return 'cursor';
  if (trimmed.includes('opencode2')) return 'opencode2';
  if (trimmed.includes('opencode')) return 'opencode';
  if (trimmed.includes('qwen-code')) return 'qwen-code';
  if (trimmed.includes('mimo-code')) return 'mimo-code';
  if (trimmed.includes('prime-agent')) return 'prime-agent';
  if (trimmed.includes('codebuddy')) return 'codebuddy';
  if (trimmed.includes('qoder-cn')) return 'qoder-cn';
  if (trimmed.includes('qoder')) return 'qoder';
  return 'other';
}

export type ToolAfterPayload = {
  agent: string;
  workspaceId: string | null;
  terminalId?: string;
  tool: string;
};

function evictIfFull(map: Map<string, ToolActivityEntry>): void {
  if (map.size < MAX_TOOL_ACTIVITY_ENTRIES) return;
  let oldestKey: string | undefined;
  let oldestAt = Infinity;
  for (const [k, v] of map) {
    if (v.at < oldestAt) {
      oldestAt = v.at;
      oldestKey = k;
    }
  }
  if (oldestKey !== undefined) {
    map.delete(oldestKey);
  }
}

export class ToolActivityTracker {
  private readonly botActivities = new Map<string, ToolActivityEntry>();
  private readonly workerActivities = new Map<string, ToolActivityEntry>();

  /**
   * Synchronously records a coarse tool category for a matched local bot or active sub-worker.
   * Ignores `input` and `output` completely, and never attributes to remote/paired or unmatched bots.
   */
  recordToolAfter(
    event: ToolAfterPayload,
    snapshot: WorldSnapshot,
    workspaceBotMap: ReadonlyMap<string, string>,
    nowMs: number
  ): boolean {
    if (!event || typeof event !== 'object') return false;
    const toolKind = classifyToolCategory(event.tool);
    const agent = normalizeSafeAgentKey(event.agent);
    const terminalId =
      typeof event.terminalId === 'string' &&
      event.terminalId.trim().length > 0 &&
      !CONTROL_CHAR_RE.test(event.terminalId)
        ? event.terminalId.trim()
        : null;
    const workspaceId =
      typeof event.workspaceId === 'string' &&
      event.workspaceId.trim().length > 0 &&
      !CONTROL_CHAR_RE.test(event.workspaceId)
        ? event.workspaceId.trim()
        : null;

    if (!terminalId && !workspaceId) return false;

    const entry: ToolActivityEntry = { toolKind, at: nowMs, agent };

    // 1. Exact terminalId match: worker first, then local bot.
    if (terminalId) {
      for (const w of Object.values(snapshot.workers)) {
        if (!isSafeKey(w.dispatchId) || !isWorkerVisibleOnStage(w)) continue;
        if (w.parentBotId && snapshot.bots[w.parentBotId]?.machine) continue;
        if (w.terminalHandle === terminalId) {
          this.setWorkerActivity(w.dispatchId, entry);
          return true;
        }
      }
      for (const bot of Object.values(snapshot.bots)) {
        if (!isSafeKey(bot.id) || bot.machine) continue;
        if (bot.terminalHandle === terminalId) {
          this.setBotActivity(bot.id, entry);
          return true;
        }
      }
    }

    // 2. workspaceId match: active sub-worker first, then local bot home worktree, then retained worker.
    if (workspaceId) {
      for (const w of Object.values(snapshot.workers)) {
        if (!isSafeKey(w.dispatchId) || !isWorkerActive(w)) continue;
        if (w.parentBotId && snapshot.bots[w.parentBotId]?.machine) continue;
        if (w.worktreeId === workspaceId) {
          this.setWorkerActivity(w.dispatchId, entry);
          return true;
        }
      }

      const mappedBotId = workspaceBotMap.get(workspaceId);
      if (mappedBotId && isSafeKey(mappedBotId) && Object.hasOwn(snapshot.bots, mappedBotId)) {
        const bot = snapshot.bots[mappedBotId];
        if (!bot.machine) {
          this.setBotActivity(bot.id, entry);
          return true;
        }
      }

      for (const w of Object.values(snapshot.workers)) {
        if (!isSafeKey(w.dispatchId) || !isWorkerVisibleOnStage(w)) continue;
        if (w.parentBotId && snapshot.bots[w.parentBotId]?.machine) continue;
        if (w.worktreeId === workspaceId) {
          this.setWorkerActivity(w.dispatchId, entry);
          return true;
        }
      }
    }

    return false;
  }

  private setBotActivity(botId: string, entry: ToolActivityEntry): void {
    if (!isSafeKey(botId)) return;
    if (!this.botActivities.has(botId)) evictIfFull(this.botActivities);
    this.botActivities.set(botId, entry);
  }

  private setWorkerActivity(dispatchId: string, entry: ToolActivityEntry): void {
    if (!isSafeKey(dispatchId)) return;
    if (!this.workerActivities.has(dispatchId)) evictIfFull(this.workerActivities);
    this.workerActivities.set(dispatchId, entry);
  }

  prune(nowMs: number, snapshot?: WorldSnapshot): boolean {
    let changed = false;
    for (const [botId, entry] of this.botActivities) {
      const expired = nowMs - entry.at > TOOL_ACTIVITY_TTL_MS || entry.at > nowMs + 60_000;
      const missingOrRemote =
        snapshot !== undefined &&
        (!Object.hasOwn(snapshot.bots, botId) || Boolean(snapshot.bots[botId]?.machine));
      if (expired || missingOrRemote) {
        this.botActivities.delete(botId);
        changed = true;
      }
    }
    for (const [dispatchId, entry] of this.workerActivities) {
      const expired = nowMs - entry.at > TOOL_ACTIVITY_TTL_MS || entry.at > nowMs + 60_000;
      const w = snapshot !== undefined ? snapshot.workers[dispatchId] : undefined;
      const missingOrRemote =
        snapshot !== undefined &&
        (!w || !isWorkerVisibleOnStage(w) || Boolean(w.parentBotId && snapshot.bots[w.parentBotId]?.machine));
      if (expired || missingOrRemote) {
        this.workerActivities.delete(dispatchId);
        changed = true;
      }
    }
    return changed;
  }

  clear(): void {
    this.botActivities.clear();
    this.workerActivities.clear();
  }

  hasAny(): boolean {
    return this.botActivities.size > 0 || this.workerActivities.size > 0;
  }

  nextExpiryMs(nowMs: number): number | null {
    let earliest: number | null = null;
    for (const entry of this.botActivities.values()) {
      const rem = entry.at + TOOL_ACTIVITY_TTL_MS - nowMs;
      if (earliest === null || rem < earliest) earliest = rem;
    }
    for (const entry of this.workerActivities.values()) {
      const rem = entry.at + TOOL_ACTIVITY_TTL_MS - nowMs;
      if (earliest === null || rem < earliest) earliest = rem;
    }
    return earliest !== null ? Math.max(50, earliest) : null;
  }

  exportBounded(nowMs: number, snapshot: WorldSnapshot): ToolActivitiesMap | undefined {
    this.prune(nowMs, snapshot);
    if (this.botActivities.size === 0 && this.workerActivities.size === 0) {
      return undefined;
    }
    const bots = toPlainSafeRecord(
      Array.from(this.botActivities.entries()).map(([k, v]) => [k, { ...v }])
    );
    const workers = toPlainSafeRecord(
      Array.from(this.workerActivities.entries()).map(([k, v]) => [k, { ...v }])
    );
    return { bots, workers };
  }
}
