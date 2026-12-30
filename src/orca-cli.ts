import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { type SafeDeliveryFailureCode, safeJsonParse } from './types.ts';

export const TRUSTED_ORCA_PATHS: readonly string[] = [
  '/Applications/Orca.app/Contents/Resources/bin/orca',
  '/opt/homebrew/bin/orca',
  '/usr/local/bin/orca',
] as const;

const TRUSTED_REALPATH_PREFIXES: readonly string[] = [
  '/Applications/Orca.app/Contents/Resources/bin/',
  '/opt/homebrew/',
  '/usr/local/',
] as const;

const SAFE_ENV_KEYS: readonly string[] = [
  'PATH',
  'HOME',
  'TMPDIR',
  'LANG',
  'LC_ALL',
  'USER',
] as const;

const WINDOWS_SAFE_ENV_KEYS: readonly string[] = [
  'PATH',
  'APPDATA',
  'LOCALAPPDATA',
  'USERPROFILE',
  'HOMEDRIVE',
  'HOMEPATH',
  'SystemRoot',
  'WINDIR',
  'TEMP',
  'TMP',
  'LANG',
  'LC_ALL',
  'USER',
  'HOME',
  'TMPDIR',
] as const;

const WINDOWS_TRUSTED_PATH_SPECS: ReadonlyArray<{
  envVar: string;
  subpaths: ReadonlyArray<readonly string[]>;
}> = [
  {
    envVar: 'LOCALAPPDATA',
    subpaths: [
      ['Programs', 'Orca', 'resources', 'bin', 'orca.exe'],
      ['Orca', 'bin', 'orca.exe'],
      ['Orca', 'resources', 'bin', 'orca.exe'],
    ],
  },
  {
    envVar: 'ProgramFiles',
    subpaths: [
      ['Orca', 'resources', 'bin', 'orca.exe'],
      ['Orca', 'bin', 'orca.exe'],
    ],
  },
  {
    envVar: 'ProgramW6432',
    subpaths: [
      ['Orca', 'resources', 'bin', 'orca.exe'],
      ['Orca', 'bin', 'orca.exe'],
    ],
  },
  {
    envVar: 'USERPROFILE',
    subpaths: [
      ['AppData', 'Local', 'Programs', 'Orca', 'resources', 'bin', 'orca.exe'],
      ['AppData', 'Local', 'Orca', 'bin', 'orca.exe'],
      ['.orca', 'bin', 'orca.exe'],
    ],
  },
];

const WINDOWS_DRIVE_ABS_RE = /^[A-Za-z]:\\/;

export type OrcaStatLike = {
  readonly mode: number;
  readonly uid?: number;
  readonly gid?: number;
  isFile(): boolean;
  isDirectory(): boolean;
  isSymbolicLink(): boolean;
};

export type OrcaFsOps = {
  lstatSync: (p: string) => OrcaStatLike;
  statSync: (p: string) => OrcaStatLike;
  realpathSync: (p: string) => string;
};

export type SafeEnvOptions = {
  platform?: string;
  delimiter?: string;
};

export type BinaryDiscoveryOptions = {
  platform?: string;
  env?: NodeJS.ProcessEnv;
  fsOps?: OrcaFsOps;
};

const defaultFsOps: OrcaFsOps = {
  lstatSync: (p: string) => fs.lstatSync(p),
  statSync: (p: string) => fs.statSync(p),
  realpathSync: (p: string) => fs.realpathSync(p),
};

export const MAX_CLI_TIMEOUT_MS = 8_000;
export const DEFAULT_CLI_TIMEOUT_MS = 4_000;
export const MAX_CLI_OUTPUT_BYTES = 2 * 1024 * 1024;
const MAX_CONCURRENT_CLI = 4;

export type CliEnvelope<T> = {
  id?: string;
  ok: boolean;
  result?: T;
  error?: {
    code?: string;
    message?: string;
  };
  _meta?: {
    runtimeId?: string;
  };
};

export type CliRunnerResult = {
  stdout: string;
  stderr: string;
  exitCode: number | null;
};

export type CliRunner = (
  binaryPath: string,
  args: readonly string[],
  options: {
    timeoutMs: number;
    maxBufferBytes: number;
    env: Record<string, string>;
    signal?: AbortSignal;
    shell?: false;
    windowsHide?: boolean;
  }
) => Promise<CliRunnerResult>;

export type ExecFileFn = typeof execFile;

export class OrcaCliError extends Error {
  readonly code:
    | 'binary_not_found'
    | 'invalid_argument'
    | 'disallowed_command'
    | 'runtime_unavailable'
    | 'timeout'
    | 'output_too_large'
    | 'non_zero_exit'
    | 'json_error'
    | 'stopped';
  readonly safeCode?: SafeDeliveryFailureCode;

  constructor(
    code:
      | 'binary_not_found'
      | 'invalid_argument'
      | 'disallowed_command'
      | 'runtime_unavailable'
      | 'timeout'
      | 'output_too_large'
      | 'non_zero_exit'
      | 'json_error'
      | 'stopped',
    message: string,
    safeCode?: SafeDeliveryFailureCode
  ) {
    super(message);
    this.name = 'OrcaCliError';
    this.code = code;
    this.safeCode = safeCode;
  }
}

function getEnvCaseInsensitive(
  sourceEnv: NodeJS.ProcessEnv,
  targetKey: string
): string | undefined {
  const exact = sourceEnv[targetKey];
  if (typeof exact === 'string') {
    return exact;
  }
  const targetLower = targetKey.toLowerCase();
  for (const [key, value] of Object.entries(sourceEnv)) {
    if (key.toLowerCase() === targetLower && typeof value === 'string') {
      return value;
    }
  }
  return undefined;
}

function isValidWindowsPathFormat(val: unknown): val is string {
  if (typeof val !== 'string' || val.length === 0) {
    return false;
  }
  if (val.includes('\0')) {
    return false;
  }
  if (val.includes('\\\\') || val.includes('//')) {
    return false;
  }
  if (!path.win32.isAbsolute(val) || !WINDOWS_DRIVE_ABS_RE.test(val)) {
    return false;
  }
  const segments = val.split(/[\\/]/);
  if (segments.includes('..')) {
    return false;
  }
  return true;
}

export function buildMinimalSafeEnv(
  sourceEnv: NodeJS.ProcessEnv = process.env,
  options?: SafeEnvOptions
): Record<string, string> {
  const platform = options?.platform ?? process.platform;
  if (platform === 'win32') {
    const delimiter = options?.delimiter ?? ';';
    const safe: Record<string, string> = {};
    for (const key of WINDOWS_SAFE_ENV_KEYS) {
      const val = getEnvCaseInsensitive(sourceEnv, key);
      if (typeof val !== 'string' || val.length === 0 || val.includes('\0')) {
        continue;
      }
      if (key === 'PATH') {
        const filtered = val
          .split(delimiter)
          .filter((seg) => isValidWindowsPathFormat(seg));
        if (filtered.length > 0) {
          safe.PATH = filtered.join(delimiter);
        }
        continue;
      }
      safe[key] = val;
    }
    return safe;
  }

  const delimiter = options?.delimiter ?? path.delimiter;
  const safe: Record<string, string> = {};
  for (const key of SAFE_ENV_KEYS) {
    const val = sourceEnv[key];
    if (typeof val !== 'string' || val.length === 0 || val.includes('\0')) {
      continue;
    }
    if (key === 'PATH') {
      const filtered = val
        .split(delimiter)
        .filter((seg) => seg.length > 0 && seg.startsWith('/'));
      if (filtered.length > 0) {
        safe[key] = filtered.join(delimiter);
      }
      continue;
    }
    safe[key] = val;
  }
  return safe;
}

function isWorldWritable(mode: number): boolean {
  return (mode & 0o002) !== 0;
}

function isGroupWritable(mode: number): boolean {
  return (mode & 0o020) !== 0;
}

function isExecutable(mode: number): boolean {
  return (mode & 0o111) !== 0;
}

function isTrustedOwnerUid(uid: number | undefined): boolean {
  if (typeof uid !== 'number') {
    return false;
  }
  const currentUid = typeof process.getuid === 'function' ? process.getuid() : null;
  return uid === 0 || (currentUid !== null && uid === currentUid);
}

function isTrustedDirectoryMode(dirPath: string, stat: OrcaStatLike): boolean {
  if (!stat.isDirectory() || isWorldWritable(stat.mode)) {
    return false;
  }
  if (!isTrustedOwnerUid(stat.uid)) {
    return false;
  }
  if (!isGroupWritable(stat.mode)) {
    return true;
  }
  // Allow macOS system admin (/Applications) or Homebrew (/opt/homebrew) admin-group dirs
  const isSystemAdminGid = stat.gid === 0 || stat.gid === 80;
  if (!isSystemAdminGid) {
    return false;
  }
  if (stat.uid === 0 && (dirPath === '/Applications' || dirPath.startsWith('/Applications/'))) {
    return true;
  }
  const currentUid = typeof process.getuid === 'function' ? process.getuid() : null;
  if (
    currentUid !== null &&
    stat.uid === currentUid &&
    (dirPath === '/opt/homebrew' || dirPath.startsWith('/opt/homebrew/'))
  ) {
    return true;
  }
  return false;
}

function hasSafeRealpathAncestors(
  resolvedTargetPath: string,
  fsOps: OrcaFsOps = defaultFsOps
): boolean {
  let dir = path.dirname(resolvedTargetPath);
  for (;;) {
    const dirStat = fsOps.lstatSync(dir);
    if (isWorldWritable(dirStat.mode)) {
      return false;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      break;
    }
    dir = parent;
  }
  return true;
}

export function buildTrustedWindowsPaths(
  sourceEnv: NodeJS.ProcessEnv = process.env
): string[] {
  const results: string[] = [];
  const seen = new Set<string>();
  for (const spec of WINDOWS_TRUSTED_PATH_SPECS) {
    const baseVal = getEnvCaseInsensitive(sourceEnv, spec.envVar);
    if (!isValidWindowsPathFormat(baseVal)) {
      continue;
    }
    const normalizedBase = path.win32.resolve(baseVal);
    for (const segments of spec.subpaths) {
      const fullPath = path.win32.resolve(normalizedBase, ...segments);
      const key = fullPath.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        results.push(fullPath);
      }
    }
  }
  return results;
}

function buildTrustedWindowsPrefixes(paths: readonly string[]): string[] {
  const prefixes: string[] = [];
  const seen = new Set<string>();
  for (const p of paths) {
    if (!isValidWindowsPathFormat(p)) {
      continue;
    }
    const dir = path.win32.dirname(path.win32.resolve(p));
    const boundary = dir.endsWith('\\') ? dir : `${dir}\\`;
    const key = boundary.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      prefixes.push(boundary);
    }
  }
  return prefixes;
}

export function verifyTrustedWindowsBinaryPath(
  candidate: string,
  allowedPaths?: readonly string[],
  trustedPrefixes?: readonly string[],
  options?: BinaryDiscoveryOptions
): string | null {
  if (!isValidWindowsPathFormat(candidate)) {
    return null;
  }
  if (!candidate.toLowerCase().endsWith('.exe')) {
    return null;
  }

  const sourceEnv = options?.env ?? process.env;
  const envPaths = buildTrustedWindowsPaths(sourceEnv);
  const effectiveAllowed = allowedPaths ?? envPaths;
  const effectivePrefixes = trustedPrefixes ?? buildTrustedWindowsPrefixes(envPaths);
  const fsOps = options?.fsOps ?? defaultFsOps;

  const normalizedCandidate = path.win32.resolve(candidate);
  const normalizedCandidateLower = normalizedCandidate.toLowerCase();

  const isAllowed = effectiveAllowed.some(
    (allowed) =>
      isValidWindowsPathFormat(allowed) &&
      path.win32.resolve(allowed).toLowerCase() === normalizedCandidateLower
  );
  if (!isAllowed) {
    return null;
  }

  try {
    const lstat = fsOps.lstatSync(normalizedCandidate);
    if (!lstat.isFile() || lstat.isSymbolicLink()) {
      return null;
    }
    const rawRealpath = fsOps.realpathSync(normalizedCandidate);
    if (!isValidWindowsPathFormat(rawRealpath)) {
      return null;
    }
    const normalizedRealpath = path.win32.resolve(rawRealpath);
    if (normalizedRealpath.toLowerCase() !== normalizedCandidateLower) {
      return null;
    }
    const inTrustedPrefix = effectivePrefixes.some((prefix) => {
      if (!isValidWindowsPathFormat(prefix)) {
        return false;
      }
      const resolvedPrefix = path.win32.resolve(prefix);
      const boundaryPrefix = resolvedPrefix.endsWith('\\')
        ? resolvedPrefix
        : `${resolvedPrefix}\\`;
      return normalizedRealpath.toLowerCase().startsWith(boundaryPrefix.toLowerCase());
    });
    if (!inTrustedPrefix) {
      return null;
    }
    return normalizedRealpath;
  } catch {
    return null;
  }
}

export function verifyTrustedBinaryPath(
  candidate: string,
  allowedPaths?: readonly string[],
  trustedPrefixes?: readonly string[],
  options?: BinaryDiscoveryOptions
): string | null {
  const platform = options?.platform ?? process.platform;
  if (platform === 'win32') {
    return verifyTrustedWindowsBinaryPath(candidate, allowedPaths, trustedPrefixes, options);
  }

  const effectiveAllowed = allowedPaths ?? TRUSTED_ORCA_PATHS;
  const effectivePrefixes = trustedPrefixes ?? TRUSTED_REALPATH_PREFIXES;
  const fsOps = options?.fsOps ?? defaultFsOps;

  if (!effectiveAllowed.includes(candidate)) {
    return null;
  }
  try {
    const lstat = fsOps.lstatSync(candidate);
    if (isWorldWritable(lstat.mode) || !isTrustedOwnerUid(lstat.uid)) {
      return null;
    }
    const parentDir = path.dirname(candidate);
    const parentStat = fsOps.statSync(parentDir);
    if (!isTrustedDirectoryMode(parentDir, parentStat)) {
      return null;
    }

    if (lstat.isSymbolicLink()) {
      if (isGroupWritable(lstat.mode)) {
        return null;
      }
      const resolved = fsOps.realpathSync(candidate);
      const inTrustedPrefix = effectivePrefixes.some((prefix) => resolved.startsWith(prefix));
      if (!inTrustedPrefix) {
        return null;
      }
      const targetStat = fsOps.statSync(resolved);
      if (
        !targetStat.isFile() ||
        !isExecutable(targetStat.mode) ||
        isWorldWritable(targetStat.mode) ||
        isGroupWritable(targetStat.mode) ||
        !isTrustedOwnerUid(targetStat.uid)
      ) {
        return null;
      }
      const targetParent = path.dirname(resolved);
      const targetParentStat = fsOps.statSync(targetParent);
      if (!isTrustedDirectoryMode(targetParent, targetParentStat)) {
        return null;
      }
      if (!hasSafeRealpathAncestors(resolved, fsOps)) {
        return null;
      }
      return resolved;
    }

    if (!lstat.isFile() || !isExecutable(lstat.mode) || isGroupWritable(lstat.mode)) {
      return null;
    }
    const resolved = fsOps.realpathSync(candidate);
    if (!hasSafeRealpathAncestors(resolved, fsOps)) {
      return null;
    }
    return candidate;
  } catch {
    return null;
  }
}

export function discoverOrcaBinary(options?: BinaryDiscoveryOptions): string | null {
  const platform = options?.platform ?? process.platform;
  if (platform === 'win32') {
    const sourceEnv = options?.env ?? process.env;
    const allowedPaths = buildTrustedWindowsPaths(sourceEnv);
    const trustedPrefixes = buildTrustedWindowsPrefixes(allowedPaths);
    for (const candidate of allowedPaths) {
      const verified = verifyTrustedBinaryPath(candidate, allowedPaths, trustedPrefixes, {
        platform: 'win32',
        env: sourceEnv,
        fsOps: options?.fsOps,
      });
      if (verified) {
        return verified;
      }
    }
    return null;
  }

  for (const candidate of TRUSTED_ORCA_PATHS) {
    const verified = verifyTrustedBinaryPath(
      candidate,
      TRUSTED_ORCA_PATHS,
      TRUSTED_REALPATH_PREFIXES,
      options
    );
    if (verified) {
      return verified;
    }
  }
  return null;
}

const CONTROL_CHAR_RE = /[\x00-\x1f\x7f]/;
const QUICK_MESSAGE_CONTROL_CHAR_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const SHELL_META_RE = /[;|&$`<>\\/]/;
export const MAX_QUICK_MESSAGE_CHARS = 500;
export const MAX_ITEM_NUMBER = 999_999_999;

export function validateItemNumber(itemNumber: number): number {
  if (
    typeof itemNumber !== 'number' ||
    !Number.isSafeInteger(itemNumber) ||
    itemNumber < 1 ||
    itemNumber > MAX_ITEM_NUMBER
  ) {
    throw new OrcaCliError(
      'invalid_argument',
      `itemNumber must be an integer between 1 and ${MAX_ITEM_NUMBER}`
    );
  }
  return itemNumber;
}

export function validateBotName(botName: string): string {
  if (typeof botName !== 'string') {
    throw new OrcaCliError('invalid_argument', 'botName must be a string');
  }
  const trimmed = botName.trim();
  if (trimmed.length === 0 || trimmed.length > 128) {
    throw new OrcaCliError('invalid_argument', 'botName length out of bounds');
  }
  if (CONTROL_CHAR_RE.test(trimmed)) {
    throw new OrcaCliError('invalid_argument', 'botName contains control characters');
  }
  if (SHELL_META_RE.test(trimmed)) {
    throw new OrcaCliError('invalid_argument', 'botName contains disallowed characters');
  }
  if (trimmed.startsWith('-')) {
    throw new OrcaCliError('invalid_argument', 'botName cannot start with "-"');
  }
  return trimmed;
}

export function validateSince(since: string): string {
  if (typeof since !== 'string' || !/^[1-9][0-9]{0,3}[smhd]$/.test(since)) {
    throw new OrcaCliError('invalid_argument', 'since must match ^[1-9][0-9]{0,3}[smhd]$');
  }
  return since;
}

export function clampLimit(limit: number): number {
  if (typeof limit !== 'number' || !Number.isFinite(limit)) {
    throw new OrcaCliError('invalid_argument', 'limit must be a finite number');
  }
  const intVal = Math.trunc(limit);
  return Math.max(1, Math.min(200, intVal));
}

const CURSOR_SAFE_RE = /^[A-Za-z0-9_.:=+/-]+$/;

export function validateCursor(cursor: string): string {
  if (typeof cursor !== 'string') {
    throw new OrcaCliError('invalid_argument', 'cursor must be a string');
  }
  const trimmed = cursor.trim();
  if (trimmed.length === 0 || trimmed.length > 256) {
    throw new OrcaCliError('invalid_argument', 'cursor length out of bounds');
  }
  if (
    CONTROL_CHAR_RE.test(trimmed) ||
    trimmed.startsWith('-') ||
    /\s/.test(trimmed) ||
    !CURSOR_SAFE_RE.test(trimmed)
  ) {
    throw new OrcaCliError('invalid_argument', 'cursor contains invalid characters');
  }
  return trimmed;
}

/**
 * Runtime enforcement of the read-only subcommand allowlist.
 * Rejects any non-read-only command or unexpected argument shape before spawning.
 */
export function assertAllowedSubcommand(args: readonly string[]): void {
  if (!Array.isArray(args) || args.length < 2) {
    throw new OrcaCliError('disallowed_command', 'Command arguments missing');
  }
  for (const arg of args) {
    if (typeof arg !== 'string' || CONTROL_CHAR_RE.test(arg)) {
      throw new OrcaCliError('invalid_argument', 'Argument contains control characters');
    }
  }

  // Exact structural match against read-only commands
  const a0 = args[0];
  const a1 = args[1];

  if (a0 === 'status' && args.length === 2 && a1 === '--json') return;

  if (a0 === 'bot' && a1 === 'list' && args.length === 3 && args[2] === '--json') return;

  if (
    a0 === 'bot' &&
    a1 === 'chats' &&
    args.length === 6 &&
    args[2] === '--bot' &&
    args[4] === '--all' &&
    args[5] === '--json'
  ) {
    validateBotName(args[3]);
    return;
  }

  if (a0 === 'bot' && a1 === 'item' && args[2] === 'list' && args[3] === '--bot') {
    if (args.length === 6 && args[5] === '--json') {
      validateBotName(args[4]);
      return;
    }
    if (args.length === 7 && args[5] === '--all' && args[6] === '--json') {
      validateBotName(args[4]);
      return;
    }
  }

  if (
    a0 === 'worktree' &&
    a1 === 'ps' &&
    args.length === 5 &&
    args[2] === '--since' &&
    args[4] === '--json'
  ) {
    validateSince(args[3]);
    return;
  }

  if (
    a0 === 'orchestration' &&
    a1 === 'inbox' &&
    args.length === 6 &&
    args[2] === '--limit' &&
    args[4] === '--full' &&
    args[5] === '--json' &&
    /^[1-9][0-9]*$/.test(args[3])
  ) {
    const n = Number(args[3]);
    if (n >= 1 && n <= 200) return;
  }

  if (a0 === 'orchestration' && a1 === 'worker-list' && args[2] === '--limit') {
    if (
      args.length === 6 &&
      /^[1-9][0-9]*$/.test(args[3]) &&
      Number(args[3]) <= 200 &&
      args[4] === '--full' &&
      args[5] === '--json'
    ) {
      return;
    }
    if (
      args.length === 8 &&
      /^[1-9][0-9]*$/.test(args[3]) &&
      Number(args[3]) <= 200 &&
      args[4] === '--cursor' &&
      args[6] === '--full' &&
      args[7] === '--json'
    ) {
      validateCursor(args[5]);
      return;
    }
  }

  if (
    a0 === 'orchestration' &&
    a1 === 'run-list' &&
    args.length === 4 &&
    args[2] === '--full' &&
    args[3] === '--json'
  ) {
    return;
  }

  if (a0 === 'automations' && a1 === 'list' && args.length === 3 && args[2] === '--json') {
    return;
  }

  if (a0 === 'automations' && a1 === 'runs' && args.length === 3 && args[2] === '--json') {
    return;
  }

  throw new OrcaCliError('disallowed_command', `Command is not in the read-only allowlist: ${a0}`);
}

function createExecFileRunner(execFileFn: ExecFileFn = execFile): CliRunner {
  return (binaryPath, args, options) => {
    return new Promise((resolve, reject) => {
      execFileFn(
        binaryPath,
        [...args],
        {
          shell: false,
          timeout: options.timeoutMs,
          maxBuffer: options.maxBufferBytes,
          env: options.env,
          windowsHide: options.windowsHide ?? true,
          signal: options.signal,
        },
        (error, stdout, stderr) => {
          if (error) {
            const errObj = error as NodeJS.ErrnoException & {
              killed?: boolean;
              signal?: string;
              code?: string | number;
            };
            if (errObj.name === 'AbortError') {
              reject(new OrcaCliError('stopped', 'CLI command aborted'));
              return;
            }
            if (errObj.killed && errObj.signal === 'SIGTERM') {
              reject(new OrcaCliError('timeout', `CLI command timed out after ${options.timeoutMs}ms`));
              return;
            }
            if (errObj.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') {
              reject(new OrcaCliError('output_too_large', 'CLI output exceeded 2 MiB limit'));
              return;
            }
            // Non-zero exit code can still carry JSON stdout envelope
            const exitCode = typeof errObj.code === 'number' ? errObj.code : null;
            resolve({
              stdout: typeof stdout === 'string' ? stdout : '',
              stderr: typeof stderr === 'string' ? stderr : errObj.message,
              exitCode,
            });
            return;
          }
          resolve({
            stdout: typeof stdout === 'string' ? stdout : '',
            stderr: typeof stderr === 'string' ? stderr : '',
            exitCode: 0,
          });
        }
      );
    });
  };
}

const defaultExecFileRunner: CliRunner = createExecFileRunner();

export interface OrcaClient {
  isStopped(): boolean;
  status(): Promise<CliEnvelope<unknown>>;
  botList(): Promise<CliEnvelope<unknown>>;
  botChats(botName: string): Promise<CliEnvelope<unknown>>;
  botItemList(botName: string, all: boolean): Promise<CliEnvelope<unknown>>;
  worktreePs(since?: string): Promise<CliEnvelope<unknown>>;
  orchestrationInbox(limit: number): Promise<CliEnvelope<unknown>>;
  orchestrationWorkerList(limit: number, cursor?: string | null): Promise<CliEnvelope<unknown>>;
  orchestrationRunList(): Promise<CliEnvelope<unknown>>;
  automationsList(): Promise<CliEnvelope<unknown>>;
  automationsRuns(): Promise<CliEnvelope<unknown>>;
}

export type OrcaCliOptions = {
  binaryPath?: string | null;
  timeoutMs?: number;
  runner?: CliRunner;
  env?: Record<string, string>;
  platform?: string;
  sourceEnv?: NodeJS.ProcessEnv;
  delimiter?: string;
  fsOps?: OrcaFsOps;
  execFileFn?: ExecFileFn;
};

function clampCliTimeout(ms: number): number {
  if (Number.isNaN(ms)) return DEFAULT_CLI_TIMEOUT_MS;
  return Math.max(100, Math.min(MAX_CLI_TIMEOUT_MS, Math.trunc(ms)));
}

export class OrcaCli implements OrcaClient {
  private readonly binaryPath: string | null;
  private readonly useDiscoveredBinary: boolean;
  private readonly platform: string;
  private readonly discoveryOptions: BinaryDiscoveryOptions;
  private readonly timeoutMs: number;
  private readonly runner: CliRunner;
  private readonly env: Record<string, string>;
  private stopped = false;
  private activeCount = 0;
  private readonly waiters: Array<(granted: boolean) => void> = [];
  private abortController = new AbortController();

  constructor(options?: OrcaCliOptions) {
    this.platform = options?.platform ?? process.platform;
    this.discoveryOptions = {
      platform: this.platform,
      env: options?.sourceEnv,
      fsOps: options?.fsOps,
    };
    // Only allow custom binaryPath when explicit runner is injected (tests);
    // otherwise strictly use discoverOrcaBinary() allowlist.
    if (options?.runner) {
      this.runner = options.runner;
      const shouldDiscoverWithInjectedEnv =
        options.binaryPath === undefined && options.fsOps !== undefined;
      this.useDiscoveredBinary = shouldDiscoverWithInjectedEnv;
      this.binaryPath = shouldDiscoverWithInjectedEnv
        ? discoverOrcaBinary(this.discoveryOptions)
        : options.binaryPath === undefined
          ? TRUSTED_ORCA_PATHS[0]
          : options.binaryPath;
    } else {
      this.useDiscoveredBinary = true;
      this.runner = options?.execFileFn
        ? createExecFileRunner(options.execFileFn)
        : defaultExecFileRunner;
      this.binaryPath = discoverOrcaBinary(this.discoveryOptions);
    }
    this.timeoutMs = clampCliTimeout(options?.timeoutMs ?? DEFAULT_CLI_TIMEOUT_MS);
    this.env =
      options?.env ??
      buildMinimalSafeEnv(options?.sourceEnv, {
        platform: this.platform,
        delimiter: options?.delimiter,
      });
  }

  isStopped(): boolean {
    return this.stopped;
  }

  stop(): void {
    this.stopped = true;
    this.abortController.abort();
    while (this.waiters.length > 0) {
      const next = this.waiters.shift();
      next?.(false);
    }
  }

  private async acquireSlot(): Promise<void> {
    if (this.stopped) {
      throw new OrcaCliError('stopped', 'Orca CLI stopped');
    }
    if (this.activeCount < MAX_CONCURRENT_CLI) {
      this.activeCount++;
      return;
    }
    const granted = await new Promise<boolean>((resolve) => {
      this.waiters.push(resolve);
    });
    if (this.stopped || !granted) {
      if (granted) {
        this.releaseSlot();
      }
      throw new OrcaCliError('stopped', 'Orca CLI stopped');
    }
  }

  private releaseSlot(): void {
    const next = this.waiters.shift();
    if (next && !this.stopped) {
      next(true);
      return;
    }
    if (next) {
      next(false);
    }
    this.activeCount = Math.max(0, this.activeCount - 1);
  }

  async runEnvelope<T = unknown>(
    args: readonly string[],
    timeoutMs: number = this.timeoutMs
  ): Promise<CliEnvelope<T>> {
    assertAllowedSubcommand(args);
    if (this.stopped) {
      throw new OrcaCliError('stopped', 'Orca CLI stopped');
    }
    const execPath = this.useDiscoveredBinary
      ? discoverOrcaBinary(this.discoveryOptions)
      : this.binaryPath;
    if (!execPath) {
      throw new OrcaCliError('binary_not_found', 'Trusted Orca CLI binary not found');
    }

    await this.acquireSlot();
    try {
      const res = await this.runner(execPath, args, {
        timeoutMs: clampCliTimeout(timeoutMs),
        maxBufferBytes: MAX_CLI_OUTPUT_BYTES,
        env: this.env,
        signal: this.abortController.signal,
        shell: false,
        ...(this.platform === 'win32' ? { windowsHide: true } : {}),
      });

      if (Buffer.byteLength(res.stdout, 'utf8') > MAX_CLI_OUTPUT_BYTES) {
        throw new OrcaCliError('output_too_large', 'CLI stdout exceeded 2 MiB');
      }

      if (res.exitCode !== 0 && res.stdout.trim().length === 0) {
        const stderr = res.stderr.trim();
        if (stderr.includes('not reachable') || stderr.includes('runtime_unavailable')) {
          throw new OrcaCliError('runtime_unavailable', stderr || 'Orca runtime unavailable');
        }
        throw new OrcaCliError(
          'non_zero_exit',
          `orca command exited with ${String(res.exitCode)}: ${stderr}`
        );
      }

      let parsed: CliEnvelope<T>;
      try {
        parsed = safeJsonParse<CliEnvelope<T>>(res.stdout, MAX_CLI_OUTPUT_BYTES);
      } catch (err) {
        throw new OrcaCliError(
          'json_error',
          `Failed to parse CLI JSON: ${err instanceof Error ? err.message : 'invalid json'}`
        );
      }

      if (!parsed || typeof parsed !== 'object') {
        throw new OrcaCliError('json_error', 'CLI returned non-object envelope');
      }

      if (!parsed.ok && parsed.error) {
        const code = String(parsed.error.code ?? '');
        const msg = String(parsed.error.message ?? '');
        if (code === 'runtime_unavailable' || msg.includes('not reachable')) {
          throw new OrcaCliError('runtime_unavailable', msg || 'Orca runtime unavailable');
        }
        throw new OrcaCliError('non_zero_exit', `${code}: ${msg}`);
      }

      return parsed;
    } finally {
      this.releaseSlot();
    }
  }

  async status(): Promise<CliEnvelope<unknown>> {
    return this.runEnvelope(['status', '--json']);
  }

  async botList(): Promise<CliEnvelope<unknown>> {
    // Orca gives each paired computer about 4 seconds to answer, so the default limit would kill
    // the call just before it reports which one is offline.
    return this.runEnvelope(['bot', 'list', '--json'], MAX_CLI_TIMEOUT_MS);
  }

  async botChats(botName: string): Promise<CliEnvelope<unknown>> {
    const clean = validateBotName(botName);
    return this.runEnvelope(['bot', 'chats', '--bot', clean, '--all', '--json']);
  }

  async botItemList(botName: string, all: boolean): Promise<CliEnvelope<unknown>> {
    const clean = validateBotName(botName);
    return this.runEnvelope(
      all
        ? ['bot', 'item', 'list', '--bot', clean, '--all', '--json']
        : ['bot', 'item', 'list', '--bot', clean, '--json']
    );
  }

  async worktreePs(since = '24h'): Promise<CliEnvelope<unknown>> {
    const cleanSince = validateSince(since);
    return this.runEnvelope(['worktree', 'ps', '--since', cleanSince, '--json']);
  }

  async orchestrationInbox(limit: number): Promise<CliEnvelope<unknown>> {
    const clamped = clampLimit(limit);
    return this.runEnvelope(['orchestration', 'inbox', '--limit', String(clamped), '--full', '--json']);
  }

  async orchestrationWorkerList(limit: number, cursor?: string | null): Promise<CliEnvelope<unknown>> {
    const clamped = clampLimit(limit);
    if (cursor !== undefined && cursor !== null && cursor.length > 0) {
      const cleanCursor = validateCursor(cursor);
      return this.runEnvelope([
        'orchestration',
        'worker-list',
        '--limit',
        String(clamped),
        '--cursor',
        cleanCursor,
        '--full',
        '--json',
      ]);
    }
    return this.runEnvelope([
      'orchestration',
      'worker-list',
      '--limit',
      String(clamped),
      '--full',
      '--json',
    ]);
  }

  async orchestrationRunList(): Promise<CliEnvelope<unknown>> {
    return this.runEnvelope(['orchestration', 'run-list', '--full', '--json']);
  }

  async automationsList(): Promise<CliEnvelope<unknown>> {
    return this.runEnvelope(['automations', 'list', '--json']);
  }

  async automationsRuns(): Promise<CliEnvelope<unknown>> {
    return this.runEnvelope(['automations', 'runs', '--json']);
  }
}

const SAFE_ID_PART_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

function extractSafeChatOrSessionPart(rawId: string, label: string): string {
  if (typeof rawId !== 'string') {
    throw new OrcaCliError('invalid_argument', `${label} must be a string`, 'invalid_argument');
  }
  if (rawId.length === 0 || /\s/.test(rawId) || CONTROL_CHAR_RE.test(rawId)) {
    throw new OrcaCliError(
      'invalid_argument',
      `${label} cannot be empty or contain whitespace or control characters`,
      'invalid_argument'
    );
  }
  if (rawId.startsWith('-')) {
    throw new OrcaCliError('invalid_argument', `${label} cannot start with "-"`, 'invalid_argument');
  }

  let rest = rawId;
  if (rest.startsWith('chat:')) {
    rest = rest.slice('chat:'.length);
  }
  if (rest.startsWith('orca_session_id:')) {
    rest = rest.slice('orca_session_id:'.length);
  }

  if (
    rest.length === 0 ||
    rest.length > 128 ||
    rest.startsWith('-') ||
    rest.startsWith('term_') ||
    !SAFE_ID_PART_RE.test(rest)
  ) {
    throw new OrcaCliError('invalid_argument', `${label} contains invalid characters`, 'invalid_argument');
  }
  return rest;
}

/**
 * Normalizes a chat/agent session identifier to `orca_session_id:<id>` while rejecting
 * whitespace, control chars, leading `-`, terminal handles, and shell/flag metacharacters.
 */
export function normalizeAgentSessionId(rawId: string): string {
  const idPart = extractSafeChatOrSessionPart(rawId, 'sessionId');
  return `orca_session_id:${idPart}`;
}

/**
 * Normalizes and strictly validates a bot chat identifier for `orca bot chats open`.
 */
export function normalizeChatId(rawId: string): string {
  return extractSafeChatOrSessionPart(rawId, 'chatId');
}

/**
 * Validates an opt-in Quick Send message body.
 * Rejects NUL and ASCII control characters (normalizing tabs/newlines cleanly) and enforces 1..500 chars.
 */
export function validateQuickMessageBody(rawMessage: string): string {
  if (typeof rawMessage !== 'string') {
    throw new OrcaCliError('invalid_argument', 'message must be a string', 'invalid_argument');
  }
  if (rawMessage.includes('\0') || QUICK_MESSAGE_CONTROL_CHAR_RE.test(rawMessage)) {
    throw new OrcaCliError(
      'invalid_argument',
      'message contains disallowed control characters',
      'invalid_argument'
    );
  }
  const normalized = rawMessage
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' ')
    .trim();
  const charCount = Array.from(normalized).length;
  if (charCount === 0 || charCount > MAX_QUICK_MESSAGE_CHARS) {
    throw new OrcaCliError(
      'invalid_argument',
      `message must be 1..${MAX_QUICK_MESSAGE_CHARS} characters`,
      'invalid_argument'
    );
  }
  return normalized;
}

/**
 * Builds an execFile argument vector for opt-in Quick Send via `orca agent send`.
 * Uses `--text=<msg>` so messages starting with `-` (e.g. `--now`) are never parsed as CLI flags.
 * Kept strictly separate from the read-only `assertAllowedSubcommand()` allowlist.
 */
export function buildQuickSendArgs(sessionId: string, message: string): string[] {
  const cleanSessionId = normalizeAgentSessionId(sessionId);
  const cleanBody = validateQuickMessageBody(message);
  return ['agent', 'send', '--id', cleanSessionId, `--text=${cleanBody}`, '--json'];
}

/**
 * Builds an execFile argument vector for opt-in Needs You item replies via `orca agent send`.
 * Uses `--text=<msg>` so replies starting with `-` are never parsed as CLI flags.
 * Kept strictly separate from the read-only `assertAllowedSubcommand()` allowlist.
 */
export function buildItemReplyArgs(
  sessionId: string,
  itemNumber: number,
  answer: string
): string[] {
  const cleanSessionId = normalizeAgentSessionId(sessionId);
  const cleanNum = validateItemNumber(itemNumber);
  const cleanAnswer = validateQuickMessageBody(answer);
  return ['agent', 'send', '--id', cleanSessionId, `--text=[Item #${cleanNum}] ${cleanAnswer}`, '--json'];
}

/**
 * Builds an execFile argument vector for focusing/reopening a bot chat tab via `orca bot chats open`.
 * Kept strictly separate from the read-only `assertAllowedSubcommand()` allowlist.
 */
export function buildOpenBotChatArgs(chatId: string, botName: string): string[] {
  const cleanChatId = normalizeChatId(chatId);
  const cleanBot = validateBotName(botName);
  return ['bot', 'chats', 'open', cleanChatId, '--bot', cleanBot, '--focus', '--json'];
}

export type CliWriteOptions = {
  binaryPath?: string | null;
  timeoutMs?: number;
  runner?: CliRunner;
  env?: Record<string, string>;
  signal?: AbortSignal;
  platform?: string;
  sourceEnv?: NodeJS.ProcessEnv;
  delimiter?: string;
  fsOps?: OrcaFsOps;
  execFileFn?: ExecFileFn;
};

type WriteCommandContext = 'agent_send' | 'chat_open';

function classifyRawWriteError(
  context: WriteCommandContext,
  rawCode?: string,
  rawMessage?: string
): SafeDeliveryFailureCode {
  const codeLower = (rawCode ?? '').trim().toLowerCase();
  const msgLower = (rawMessage ?? '').trim().toLowerCase();

  if (codeLower === 'timeout' || msgLower.includes('timed out')) {
    return 'timeout';
  }
  if (
    codeLower === 'runtime_unavailable' ||
    msgLower.includes('not reachable') ||
    msgLower.includes('runtime_unavailable') ||
    msgLower.includes('runtime unavailable')
  ) {
    return 'runtime_unavailable';
  }
  if (
    codeLower === 'binary_not_found' ||
    codeLower === 'cli_unavailable' ||
    codeLower === 'output_too_large' ||
    codeLower === 'json_error' ||
    codeLower === 'stopped'
  ) {
    return 'cli_unavailable';
  }
  if (context === 'chat_open') {
    return 'chat_open_failed';
  }
  if (codeLower === 'agent_unknown' || msgLower.includes('no agent ')) {
    return 'agent_unknown';
  }
  if (
    codeLower === 'terminal_agent_refused' ||
    codeLower === 'no_active_sender_terminal' ||
    msgLower.includes('terminal agents are refused') ||
    msgLower.includes('terminal agent') ||
    msgLower.includes('no_active_sender_terminal')
  ) {
    return 'terminal_agent_refused';
  }
  if (
    codeLower === 'agent_send_unsupported' ||
    msgLower.includes('unknown command') ||
    msgLower.includes('unknown subcommand') ||
    msgLower.includes('unknown flag')
  ) {
    return 'agent_send_unsupported';
  }
  if (codeLower === 'no_chat_session') {
    return 'no_chat_session';
  }
  if (codeLower === 'invalid_argument') {
    return 'invalid_argument';
  }
  return 'delivery_failed';
}

/**
 * Normalizes any CLI/runner error into a fixed safe failure code without exposing
 * raw stderr or filesystem paths.
 */
export function normalizeDeliveryFailureCode(
  err: unknown,
  context: WriteCommandContext = 'agent_send'
): SafeDeliveryFailureCode {
  if (err instanceof OrcaCliError) {
    if (err.safeCode) return err.safeCode;
    if (err.code === 'timeout') return 'timeout';
    if (err.code === 'runtime_unavailable') return 'runtime_unavailable';
    if (
      err.code === 'binary_not_found' ||
      err.code === 'output_too_large' ||
      err.code === 'json_error' ||
      err.code === 'stopped'
    ) {
      return 'cli_unavailable';
    }
    return classifyRawWriteError(context, err.code, err.message);
  }
  if (err && typeof err === 'object') {
    const rec = err as { code?: unknown; message?: unknown };
    const rawCode = typeof rec.code === 'string' ? rec.code : undefined;
    const rawMsg = typeof rec.message === 'string' ? rec.message : undefined;
    return classifyRawWriteError(context, rawCode, rawMsg);
  }
  if (typeof err === 'string') {
    return classifyRawWriteError(context, undefined, err);
  }
  return context === 'chat_open' ? 'chat_open_failed' : 'delivery_failed';
}

async function runWriteEnvelope(
  args: readonly string[],
  options?: CliWriteOptions,
  context: WriteCommandContext = 'agent_send'
): Promise<CliEnvelope<unknown>> {
  const platform = options?.platform ?? process.platform;
  const hasCustomRunner = Boolean(options?.runner);
  const useDiscoveredBinary =
    !hasCustomRunner ||
    (options?.binaryPath === undefined && options?.fsOps !== undefined);
  const execPath = useDiscoveredBinary
    ? discoverOrcaBinary({
        platform,
        env: options?.sourceEnv,
        fsOps: options?.fsOps,
      })
    : options?.binaryPath === undefined
      ? TRUSTED_ORCA_PATHS[0]
      : options.binaryPath;
  if (!execPath) {
    throw new OrcaCliError('binary_not_found', 'cli_unavailable', 'cli_unavailable');
  }

  const runner =
    options?.runner ??
    (options?.execFileFn ? createExecFileRunner(options.execFileFn) : defaultExecFileRunner);
  const rawTimeout = options?.timeoutMs ?? DEFAULT_CLI_TIMEOUT_MS;
  const timeoutMs = Math.max(100, Math.min(MAX_CLI_TIMEOUT_MS, Math.trunc(rawTimeout)));
  const env =
    options?.env ??
    buildMinimalSafeEnv(options?.sourceEnv, {
      platform,
      delimiter: options?.delimiter,
    });

  let res: CliRunnerResult;
  try {
    res = await runner(execPath, args, {
      timeoutMs,
      maxBufferBytes: MAX_CLI_OUTPUT_BYTES,
      env,
      signal: options?.signal,
      shell: false,
      ...(platform === 'win32' ? { windowsHide: true } : {}),
    });
  } catch (err) {
    const safeCode = normalizeDeliveryFailureCode(err, context);
    const cliCode = err instanceof OrcaCliError ? err.code : 'non_zero_exit';
    throw new OrcaCliError(cliCode, safeCode, safeCode);
  }

  if (Buffer.byteLength(res.stdout, 'utf8') > MAX_CLI_OUTPUT_BYTES) {
    throw new OrcaCliError('output_too_large', 'cli_unavailable', 'cli_unavailable');
  }

  if (res.exitCode !== 0 && res.stdout.trim().length === 0) {
    const safeCode = classifyRawWriteError(context, undefined, res.stderr);
    throw new OrcaCliError(
      safeCode === 'runtime_unavailable' ? 'runtime_unavailable' : 'non_zero_exit',
      safeCode,
      safeCode
    );
  }

  let parsed: CliEnvelope<unknown>;
  try {
    parsed = safeJsonParse<CliEnvelope<unknown>>(res.stdout, MAX_CLI_OUTPUT_BYTES);
  } catch {
    throw new OrcaCliError('json_error', 'cli_unavailable', 'cli_unavailable');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new OrcaCliError('json_error', 'cli_unavailable', 'cli_unavailable');
  }

  if (!parsed.ok) {
    const safeCode = classifyRawWriteError(
      context,
      parsed.error?.code ? String(parsed.error.code) : undefined,
      parsed.error?.message ? String(parsed.error.message) : undefined
    );
    throw new OrcaCliError(
      safeCode === 'runtime_unavailable' ? 'runtime_unavailable' : 'non_zero_exit',
      safeCode,
      safeCode
    );
  }

  return parsed;
}

export async function sendQuickBotMessage(
  sessionId: string,
  message: string,
  options?: CliWriteOptions
): Promise<CliEnvelope<unknown>> {
  const args = buildQuickSendArgs(sessionId, message);
  return runWriteEnvelope(args, options, 'agent_send');
}

export async function replyNeedsOwnerItem(
  sessionId: string,
  itemNumber: number,
  answer: string,
  options?: CliWriteOptions
): Promise<CliEnvelope<unknown>> {
  const args = buildItemReplyArgs(sessionId, itemNumber, answer);
  return runWriteEnvelope(args, options, 'agent_send');
}

export async function openBotChat(
  chatId: string,
  botName: string,
  options?: CliWriteOptions
): Promise<CliEnvelope<unknown>> {
  const args = buildOpenBotChatArgs(chatId, botName);
  return runWriteEnvelope(args, options, 'chat_open');
}
