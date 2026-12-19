import fs from 'node:fs';
import path from 'node:path';
import { assert, describe, test } from 'orca/testing';
import {
  type ExecFileFn,
  MAX_CLI_OUTPUT_BYTES,
  MAX_CLI_TIMEOUT_MS,
  OrcaCli,
  OrcaCliError,
  type OrcaFsOps,
  assertAllowedSubcommand,
  buildItemReplyArgs,
  buildMinimalSafeEnv,
  buildOpenBotChatArgs,
  buildQuickSendArgs,
  buildTrustedWindowsPaths,
  clampLimit,
  discoverOrcaBinary,
  normalizeAgentSessionId,
  normalizeChatId,
  openBotChat,
  replyNeedsOwnerItem,
  sendQuickBotMessage,
  validateBotName,
  validateCursor,
  validateSince,
  verifyTrustedBinaryPath,
} from './orca-cli.ts';
import { PollerSession } from './poller.ts';

const isOrcaCliError = (err: unknown): boolean => err instanceof OrcaCliError;

describe('OrcaCli security & argument validation', () => {
  test('blocks command injection, flag injection, and control chars in botName', () => {
    for (const bad of [
      '',
      '   ',
      '-evil-flag',
      '--json',
      '; rm -rf /',
      'bot|cat',
      'bot$(id)',
      'bot\0name',
      'bot\nname',
      'bot\rname',
      'x'.repeat(129),
    ]) {
      assert.throws(() => validateBotName(bad), isOrcaCliError);
    }
    assert.equal(validateBotName('Ops Lead'), 'Ops Lead');
    assert.equal(validateBotName('클라우드 운영'), '클라우드 운영');
    assert.equal(validateBotName('bot_world-1'), 'bot_world-1');
  });

  test('validates since and clamps limit strictly', () => {
    assert.equal(validateSince('24h'), '24h');
    assert.equal(validateSince('30m'), '30m');
    assert.throws(() => validateSince('-24h'), isOrcaCliError);
    assert.throws(() => validateSince('24h;rm'), isOrcaCliError);
    assert.throws(() => validateSince('0h'), isOrcaCliError);

    assert.equal(clampLimit(0), 1);
    assert.equal(clampLimit(-50), 1);
    assert.equal(clampLimit(30), 30);
    assert.equal(clampLimit(9999), 200);
    assert.throws(() => clampLimit(Number.NaN), isOrcaCliError);
  });

  test('enforces read-only subcommand allowlist at runtime', () => {
    assertAllowedSubcommand(['status', '--json']);
    assertAllowedSubcommand(['bot', 'list', '--json']);
    assertAllowedSubcommand(['bot', 'chats', '--bot', 'Ops Lead', '--all', '--json']);
    assertAllowedSubcommand(['bot', 'item', 'list', '--bot', 'Ops Lead', '--json']);
    assertAllowedSubcommand(['bot', 'item', 'list', '--bot', 'Ops Lead', '--all', '--json']);
    assertAllowedSubcommand(['worktree', 'ps', '--since', '24h', '--json']);
    assertAllowedSubcommand(['orchestration', 'inbox', '--limit', '30', '--full', '--json']);
    assertAllowedSubcommand(['orchestration', 'worker-list', '--limit', '100', '--full', '--json']);
    assertAllowedSubcommand(['orchestration', 'run-list', '--full', '--json']);
    assertAllowedSubcommand(['automations', 'list', '--json']);
    assertAllowedSubcommand(['automations', 'runs', '--json']);

    for (const disallowed of [
      ['terminal', 'send', '--text', 'rm -rf /'],
      ['bot', 'send', '--bot', 'Ops Lead', '--text', 'hi'],
      ['orchestration', 'send', '--body', 'x'],
      ['agent', 'launch', '--agent', 'claude'],
      ['automations', 'create', '--name', 'evil'],
      ['bot', 'chats', '--bot', '--flag-inject', '--all', '--json'],
      ['bot', 'chats', '--bot', 'Ops Lead;id', '--all', '--json'],
    ]) {
      assert.throws(() => assertAllowedSubcommand(disallowed), isOrcaCliError);
    }
  });

  test('scrubs sensitive session & credential environment variables', () => {
    const posixEnvOptions =
      process.platform === 'win32' ? { platform: 'linux', delimiter: ':' } : undefined;
    const env = buildMinimalSafeEnv(
      {
        PATH: '/usr/bin:/bin',
        HOME: '/Users/tester',
        TMPDIR: '/tmp',
        LANG: 'en_US.UTF-8',
        LC_ALL: 'en_US.UTF-8',
        USER: 'tester',
        ORCA_BOT_TOOLS_TOKEN: 'secret-bot-token',
        ORCA_AGENT_SESSION_ID: 'sess-123',
        ORCA_SESSION_ID: 'orca-sess',
        ORCA_TERMINAL_ID: 'term-1',
        ORCA_PANE_KEY: 'pane-1',
        ORCA_CHAT_ID: 'chat-1',
        ANTHROPIC_API_KEY: 'sk-' + 'ant-secret',
        OPENAI_API_KEY: 'sk-' + 'openai-secret',
        GEMINI_API_KEY: 'AIza' + '-secret',
        AWS_SECRET_ACCESS_KEY: 'aws-secret',
        GITHUB_TOKEN: 'ghp' + '_secret',
        GH_TOKEN: 'gho' + '_secret',
        SLACK_BOT_TOKEN: 'xoxb' + '-secret',
      },
      posixEnvOptions
    );

    assert.deepEqual(Object.keys(env).sort(), ['HOME', 'LANG', 'LC_ALL', 'PATH', 'TMPDIR', 'USER']);
    assert.equal(env.ORCA_BOT_TOOLS_TOKEN, undefined);
    assert.equal(env.ANTHROPIC_API_KEY, undefined);
    assert.equal(env.AWS_SECRET_ACCESS_KEY, undefined);
    assert.equal(env.GH_TOKEN, undefined);
  });

  test('rejects world-writable binaries and untrusted symlinks', () => {
    if (process.platform === 'win32') {
      return;
    }
    const tmpDir = fs.mkdtempSync(path.join(process.cwd(), '.tmp-cli-test-'));
    try {
      const goodBin = path.join(tmpDir, 'orca');
      fs.writeFileSync(goodBin, '#!/bin/sh\necho ok\n');
      fs.chmodSync(goodBin, 0o755);

      // Untrusted path not in allowlist
      assert.equal(verifyTrustedBinaryPath(goodBin), null);

      // Allowed path check with explicit allowlist & prefix
      assert.equal(verifyTrustedBinaryPath(goodBin, [goodBin], [tmpDir + path.sep]), goodBin);

      // World-writable binary must be rejected
      fs.chmodSync(goodBin, 0o777);
      assert.equal(verifyTrustedBinaryPath(goodBin, [goodBin], [tmpDir + path.sep]), null);
      fs.chmodSync(goodBin, 0o755);

      // Binary or symlink target under a world-writable ancestor directory must be rejected
      const wwAncestor = path.join(tmpDir, 'ww-ancestor');
      fs.mkdirSync(wwAncestor);
      fs.chmodSync(wwAncestor, 0o777);
      const safeChildDir = path.join(wwAncestor, 'bin');
      fs.mkdirSync(safeChildDir);
      fs.chmodSync(safeChildDir, 0o755);
      const nestedBin = path.join(safeChildDir, 'orca');
      fs.writeFileSync(nestedBin, '#!/bin/sh\necho ok\n');
      fs.chmodSync(nestedBin, 0o755);
      assert.equal(verifyTrustedBinaryPath(nestedBin, [nestedBin], [tmpDir + path.sep]), null);

      const nestedLink = path.join(tmpDir, 'orca-ww-ancestor-link');
      fs.symlinkSync(nestedBin, nestedLink);
      assert.equal(verifyTrustedBinaryPath(nestedLink, [nestedLink], [tmpDir + path.sep]), null);

      // Symlink pointing outside trusted prefix must be rejected
      const outsideDir = fs.mkdtempSync(path.join(process.cwd(), '.tmp-cli-outside-'));
      try {
        const outsideTarget = path.join(outsideDir, 'orca');
        fs.writeFileSync(outsideTarget, '#!/bin/sh\necho evil\n');
        fs.chmodSync(outsideTarget, 0o755);
        const symlinkPath = path.join(tmpDir, 'orca-link');
        fs.symlinkSync(outsideTarget, symlinkPath);
        assert.equal(verifyTrustedBinaryPath(symlinkPath, [symlinkPath], [tmpDir + path.sep]), null);
      } finally {
        fs.rmSync(outsideDir, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  test('clamps timeout <= 8000ms and rejects oversized stdout > 2 MiB', async () => {
    let seenTimeout = 0;
    let seenEnvKeys: string[] = [];
    const cli = new OrcaCli({
      timeoutMs: 99_999,
      env: buildMinimalSafeEnv(
        { PATH: '/usr/bin', AWS_SECRET_ACCESS_KEY: 'secret' },
        process.platform === 'win32' ? { platform: 'linux', delimiter: ':' } : undefined
      ),
      runner: async (_bin, _args, opts) => {
        seenTimeout = opts.timeoutMs;
        seenEnvKeys = Object.keys(opts.env);
        return { stdout: JSON.stringify({ ok: true, result: { bots: [] } }), stderr: '', exitCode: 0 };
      },
    });
    await cli.botList();
    assert.equal(seenTimeout, MAX_CLI_TIMEOUT_MS);
    assert.deepEqual(seenEnvKeys, ['PATH']);

    const bigCli = new OrcaCli({
      runner: async () => ({
        stdout: 'x'.repeat(MAX_CLI_OUTPUT_BYTES + 10),
        stderr: '',
        exitCode: 0,
      }),
    });
    await assert.rejects(() => bigCli.status(), (err: unknown) => {
      return err instanceof OrcaCliError && err.code === 'output_too_large';
    });
  });

  test('rejects botName containing shell metacharacters or control sequences via runner', async () => {
    const cli = new OrcaCli({
      runner: async () => ({ stdout: '{}', stderr: '', exitCode: 0 }),
    });
    await assert.rejects(() => cli.botChats('; rm -rf /'), isOrcaCliError);
    await assert.rejects(() => cli.botChats('-flag'), isOrcaCliError);
    await assert.rejects(() => cli.botItemList('bot\x00evil', false), isOrcaCliError);
  });

  test('enforces group-writable check, PATH sanitization, strict cursor validation, and concurrency cap <= 4', async () => {
    // PATH strips empty segments and relative paths
    const env = buildMinimalSafeEnv(
      {
        PATH: '/usr/bin::.:../bin:/bin:relative/dir',
        HOME: '/Users/tester',
      },
      process.platform === 'win32' ? { platform: 'linux', delimiter: ':' } : undefined
    );
    assert.equal(env.PATH, '/usr/bin:/bin');

    // validateCursor trims and blocks flags/spaces/disallowed chars
    assert.equal(validateCursor('  cur_123:abc  '), 'cur_123:abc');
    for (const badCursor of ['', '   ', '-flag', ' --evil', 'cur sor', 'cur;id', 'cur\n1']) {
      assert.throws(() => validateCursor(badCursor), isOrcaCliError);
    }

    // group-writable binary is rejected (POSIX-only chmod/uid/mode check)
    if (process.platform !== 'win32') {
      const tmpDir = fs.mkdtempSync(path.join(process.cwd(), '.tmp-cli-gw-test-'));
      try {
        const bin = path.join(tmpDir, 'orca');
        fs.writeFileSync(bin, '#!/bin/sh\necho ok\n');
        fs.chmodSync(bin, 0o775);
        assert.equal(verifyTrustedBinaryPath(bin, [bin], [tmpDir + path.sep]), null);
        fs.chmodSync(bin, 0o755);
        assert.equal(verifyTrustedBinaryPath(bin, [bin], [tmpDir + path.sep]), bin);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    }

    // Slot hand-off keeps activeCount <= 4 even under 12 simultaneous requests
    let currentConcurrent = 0;
    let maxObservedConcurrent = 0;
    const cli = new OrcaCli({
      runner: async () => {
        currentConcurrent++;
        if (currentConcurrent > maxObservedConcurrent) {
          maxObservedConcurrent = currentConcurrent;
        }
        await new Promise((r) => setTimeout(r, 15));
        currentConcurrent--;
        return { stdout: JSON.stringify({ ok: true, result: { bots: [] } }), stderr: '', exitCode: 0 };
      },
    });
    await Promise.all(Array.from({ length: 12 }, () => cli.botList()));
    assert.ok(maxObservedConcurrent <= 4, `Expected max 4 concurrent, saw ${maxObservedConcurrent}`);

    // Poller type guards survive malformed CLI items/page fields
    const session = new PollerSession();
    const malformedClient = {
      isStopped: () => false,
      status: async () => ({
        ok: true,
        result: { runtime: { state: 'ready', reachable: true, runtimeId: 'rt-g' } },
      }),
      botList: async () => ({
        ok: true,
        result: { bots: [{ id: 'b1', name: 'Ops Lead', agent: 'claude', paused: false }] },
      }),
      botChats: async () => ({ ok: true, result: { bot: 'Ops Lead', chats: [] } }),
      botItemList: async () => ({
        ok: true,
        result: { botId: 'b1', botName: 'Ops Lead', items: 'not-an-array' },
      }),
      worktreePs: async () => ({ ok: true, result: { worktrees: [] } }),
      orchestrationInbox: async () => ({ ok: true, result: { messages: [] } }),
      orchestrationWorkerList: async () => ({
        ok: true,
        result: { workers: [], page: { hasMore: true, nextCursor: '-bad-flag' } },
      }),
      orchestrationRunList: async () => ({ ok: true, result: { runs: [] } }),
      automationsList: async () => ({ ok: true, result: { automations: [] } }),
      automationsRuns: async () => ({ ok: true, result: { runs: [] } }),
    };
    await session.step(malformedClient, { forceFull: true });
    assert.equal(session.snapshot.runtime.connected, true);
  });

  test('normalizes agent session & chat IDs, prevents hyphen flag injection, and scrubs stderr/paths on write errors', async () => {
    const uuid = '00000000-0000-0000-0000-000000000000';
    assert.equal(normalizeAgentSessionId(uuid), `orca_session_id:${uuid}`);
    assert.equal(normalizeAgentSessionId(`orca_session_id:${uuid}`), `orca_session_id:${uuid}`);
    assert.equal(normalizeAgentSessionId(`chat:orca_session_id:${uuid}`), `orca_session_id:${uuid}`);
    assert.equal(normalizeAgentSessionId(`chat:${uuid}`), `orca_session_id:${uuid}`);
    assert.equal(normalizeAgentSessionId('chat-work'), 'orca_session_id:chat-work');

    assert.equal(normalizeChatId(uuid), uuid);
    assert.equal(normalizeChatId(`chat:${uuid}`), uuid);
    assert.equal(normalizeChatId(`chat:orca_session_id:${uuid}`), uuid);

    for (const badId of [
      '',
      '   ',
      ' id',
      'id ',
      'id with space',
      '-flag',
      '--json',
      'orca_session_id:-flag',
      'chat:-flag',
      'chat:orca_session_id:-flag',
      'term_worker_1',
      'chat:term_worker_1',
      'bot:Ops',
      'id\n1',
      'id\x001',
      'id;rm',
    ]) {
      assert.throws(() => normalizeAgentSessionId(badId), isOrcaCliError);
      assert.throws(() => normalizeChatId(badId), isOrcaCliError);
    }

    // Leading '-' and '--now' messages use --text=<value> so CLI parser cannot interpret them as flags
    assert.deepEqual(buildQuickSendArgs(uuid, '-hello'), [
      'agent',
      'send',
      '--id',
      `orca_session_id:${uuid}`,
      '--text=-hello',
      '--json',
    ]);
    assert.deepEqual(buildQuickSendArgs(`chat:${uuid}`, '--now'), [
      'agent',
      'send',
      '--id',
      `orca_session_id:${uuid}`,
      '--text=--now',
      '--json',
    ]);
    assert.deepEqual(buildItemReplyArgs(`chat:orca_session_id:${uuid}`, 14, '--now'), [
      'agent',
      'send',
      '--id',
      `orca_session_id:${uuid}`,
      '--text=[Item #14] --now',
      '--json',
    ]);
    assert.deepEqual(buildOpenBotChatArgs(`chat:${uuid}`, 'Ops Lead'), [
      'bot',
      'chats',
      'open',
      uuid,
      '--bot',
      'Ops Lead',
      '--focus',
      '--json',
    ]);

    // Write commands remain outside read-only allowlist
    for (const writeArgs of [
      buildQuickSendArgs(uuid, 'probe'),
      buildItemReplyArgs(uuid, 1, 'ok'),
      buildOpenBotChatArgs(uuid, 'Ops Lead'),
    ]) {
      assert.throws(
        () => assertAllowedSubcommand(writeArgs),
        (err: unknown) => err instanceof OrcaCliError && err.code === 'disallowed_command'
      );
    }

    // Write errors normalize to safe codes without leaking raw stderr or filesystem paths
    await assert.rejects(
      () =>
        sendQuickBotMessage(uuid, 'probe', {
          runner: async () => ({
            stdout: JSON.stringify({
              ok: false,
              error: { code: 'invalid_argument', message: 'Unknown command: agent send at /Users/alice/secret' },
            }),
            stderr: '',
            exitCode: 1,
          }),
        }),
      (err: unknown) =>
        err instanceof OrcaCliError &&
        err.safeCode === 'agent_send_unsupported' &&
        !err.message.includes('/Users/') &&
        !err.message.includes('alice')
    );

    await assert.rejects(
      () =>
        replyNeedsOwnerItem(uuid, 7, 'yes', {
          runner: async () => ({
            stdout: '',
            stderr: 'Terminal agents are refused at /Users/alice/.orca/runtime',
            exitCode: 1,
          }),
        }),
      (err: unknown) =>
        err instanceof OrcaCliError &&
        err.safeCode === 'terminal_agent_refused' &&
        !err.message.includes('/Users/')
    );

    await assert.rejects(
      () =>
        openBotChat(uuid, 'Ops Lead', {
          runner: async () => ({
            stdout: JSON.stringify({
              ok: false,
              error: { code: 'invalid_argument', message: 'Chat closed at /Users/alice/bots' },
            }),
            stderr: '',
            exitCode: 1,
          }),
        }),
      (err: unknown) =>
        err instanceof OrcaCliError &&
        err.safeCode === 'chat_open_failed' &&
        !err.message.includes('/Users/')
    );
  });

  test('win32 discoverOrcaBinary & verifyTrustedBinaryPath allow trusted .exe paths and reject untrusted/symlink/junction/script targets', () => {
    const createMockWinFs = (
      entries: Record<string, { isFile?: boolean; isSymlink?: boolean; realpath?: string; mode?: number }>
    ): OrcaFsOps => {
      const byLower = new Map<
        string,
        { key: string; isFile?: boolean; isSymlink?: boolean; realpath?: string; mode?: number }
      >();
      for (const [k, v] of Object.entries(entries)) {
        byLower.set(path.win32.resolve(k).toLowerCase(), { key: k, ...v });
      }
      const getEntry = (p: string) => {
        const hit = byLower.get(path.win32.resolve(p).toLowerCase());
        if (!hit) {
          const err = new Error(`ENOENT: ${p}`) as NodeJS.ErrnoException;
          err.code = 'ENOENT';
          throw err;
        }
        return hit;
      };
      return {
        lstatSync: (p) => {
          const e = getEntry(p);
          const isSymlink = e.isSymlink ?? false;
          const isFile = e.isFile ?? !isSymlink;
          return {
            mode: e.mode ?? 0o666, // Intentionally non-0o111 & world-writable in POSIX bits to verify win32 skips POSIX mode checks
            isFile: () => isFile,
            isDirectory: () => false,
            isSymbolicLink: () => isSymlink,
          };
        },
        statSync: (p) => {
          const e = getEntry(p);
          return {
            mode: e.mode ?? 0o666,
            isFile: () => e.isFile ?? true,
            isDirectory: () => false,
            isSymbolicLink: () => false,
          };
        },
        realpathSync: (p) => {
          const e = getEntry(p);
          return e.realpath ?? e.key;
        },
      };
    };

    const winEnv: NodeJS.ProcessEnv = {
      LocalAppData: 'C:\\Users\\Alice\\AppData\\Local',
      ProgramFiles: 'C:\\Program Files',
      ProgramW6432: 'C:\\Program Files',
      UserProfile: 'C:\\Users\\Alice',
      PATH: 'C:\\Evil\\bin;C:\\Windows\\System32',
      PATHEXT: '.COM;.EXE;.BAT;.CMD',
      ORCA_CLI_COMMAND: 'C:\\Evil\\orca.exe',
      ORCA_BOT_TOOLS_TOKEN: 'secret-token',
    };

    // Case-insensitive deduplication removes duplicate ProgramW6432 / USERPROFILE entries
    const trustedPaths = buildTrustedWindowsPaths(winEnv);
    assert.equal(trustedPaths.length, 6);

    // 1) All 3 primary trusted paths succeed
    const primaryPaths = [
      'C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\resources\\bin\\orca.exe',
      'C:\\Users\\Alice\\AppData\\Local\\Orca\\bin\\orca.exe',
      'C:\\Program Files\\Orca\\resources\\bin\\orca.exe',
    ];
    for (const p of primaryPaths) {
      const fsOps = createMockWinFs({ [p]: { isFile: true } });
      assert.equal(discoverOrcaBinary({ platform: 'win32', env: winEnv, fsOps }), p);
      // Case-insensitive candidate verification
      assert.equal(
        verifyTrustedBinaryPath(p.toLowerCase(), undefined, undefined, {
          platform: 'win32',
          env: winEnv,
          fsOps,
        }),
        p
      );
    }

    // 2) Rejects PATH binary, ORCA_CLI_COMMAND, parent GUI Orca.exe, .cmd/.bat/.ps1/no-ext, UNC, .., symlink, and NTFS junction
    const evilCandidates = [
      'C:\\Evil\\bin\\orca.exe',
      'C:\\Evil\\orca.exe',
      'C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\Orca.exe',
      'C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\resources\\bin\\orca.cmd',
      'C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\resources\\bin\\orca.bat',
      'C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\resources\\bin\\orca.ps1',
      'C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\resources\\bin\\orca',
      '\\\\server\\share\\Orca\\bin\\orca.exe',
      '//server/share/Orca/bin/orca.exe',
      'C:\\Users\\Alice\\AppData\\Local\\..\\Evil\\orca.exe',
      'C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\resources\\bin\\orca.exe\0.txt',
      'C:/Users/Alice/AppData/Local/Programs/Orca/resources/bin/orca.exe',
    ];
    for (const bad of evilCandidates) {
      const fsOps = createMockWinFs({ [bad]: { isFile: true } });
      assert.equal(discoverOrcaBinary({ platform: 'win32', env: winEnv, fsOps }), null);
      assert.equal(
        verifyTrustedBinaryPath(bad, [bad], ['C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\resources\\bin\\'], {
          platform: 'win32',
          env: winEnv,
          fsOps,
        }),
        bad.toLowerCase().endsWith('.exe') &&
          /^[A-Za-z]:\\/.test(bad) &&
          !bad.includes('\0') &&
          !bad.includes('\\\\') &&
          !bad.includes('//') &&
          !bad.split(/[\\/]/).includes('..') &&
          bad.toLowerCase().startsWith('c:\\users\\alice\\appdata\\local\\programs\\orca\\resources\\bin\\')
          ? bad
          : null
      );
      // With default trusted env allowlist, ALL of them must be null
      assert.equal(
        verifyTrustedBinaryPath(bad, undefined, undefined, {
          platform: 'win32',
          env: winEnv,
          fsOps,
        }),
        null
      );
    }

    // Symlink rejected
    const trustedBin = primaryPaths[0];
    const symlinkFs = createMockWinFs({
      [trustedBin]: { isFile: false, isSymlink: true, realpath: trustedBin },
    });
    assert.equal(discoverOrcaBinary({ platform: 'win32', env: winEnv, fsOps: symlinkFs }), null);

    // NTFS directory junction (lstat.isFile() === true & !isSymbolicLink(), but realpath resolves elsewhere) rejected
    const junctionFs = createMockWinFs({
      [trustedBin]: {
        isFile: true,
        isSymlink: false,
        realpath: 'C:\\Temp\\Evil\\orca.exe',
      },
    });
    assert.equal(discoverOrcaBinary({ platform: 'win32', env: winEnv, fsOps: junctionFs }), null);

    // Prefix boundary mismatch (bin2 vs bin) rejected
    const bin2Path = 'C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\resources\\bin2\\orca.exe';
    const boundaryFs = createMockWinFs({ [bin2Path]: { isFile: true } });
    assert.equal(
      verifyTrustedBinaryPath(
        bin2Path,
        [bin2Path],
        ['C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\resources\\bin'],
        { platform: 'win32', env: winEnv, fsOps: boundaryFs }
      ),
      null
    );

    // Untrusted env base paths (UNC / ..) are ignored during discovery
    const poisonedFs = createMockWinFs({
      'C:\\Evil\\Programs\\Orca\\resources\\bin\\orca.exe': { isFile: true },
    });
    assert.equal(
      discoverOrcaBinary({
        platform: 'win32',
        env: {
          LOCALAPPDATA: '\\\\evil\\share',
          ProgramFiles: 'C:\\Program Files\\..\\Evil',
          USERPROFILE: 'C:/Users/Alice',
          ORCA_CLI_COMMAND: 'C:\\Evil\\Programs\\Orca\\resources\\bin\\orca.exe',
        },
        fsOps: poisonedFs,
      }),
      null
    );
  });

  test('win32 buildMinimalSafeEnv handles case-insensitive keys, filters Windows PATH, and scrubs ORCA_* and secrets', () => {
    const safeEnv = buildMinimalSafeEnv(
      {
        AppData: 'C:\\Users\\Alice\\AppData\\Roaming',
        localappdata: 'C:\\Users\\Alice\\AppData\\Local',
        UserProfile: 'C:\\Users\\Alice',
        HOMEDRIVE: 'C:',
        HOMEPATH: '\\Users\\Alice',
        SystemRoot: 'C:\\Windows',
        windir: 'C:\\Windows',
        temp: 'C:\\Users\\Alice\\AppData\\Local\\Temp',
        TMP: 'C:\\Users\\Alice\\AppData\\Local\\Temp',
        LANG: 'ko_KR.UTF-8',
        LC_ALL: 'en_US.UTF-8',
        USER: 'Alice',
        HOME: 'C:\\Users\\Alice',
        TMPDIR: 'C:\\Temp',
        Path: 'C:\\Windows\\System32;;.;..\\evil;relative\\dir;\\\\evil\\share\\bin;//evil/share;C:\\a\\..\\b;C:/slash;C:\\Program Files\\Orca\\bin',
        ORCA_BOT_TOOLS_TOKEN: 'secret-bot-token',
        ORCA_SESSION_ID: 'orca-sess',
        ORCA_CLI_COMMAND: 'C:\\Evil\\orca.exe',
        ANTHROPIC_API_KEY: 'sk-' + 'ant-secret',
        AWS_SECRET_ACCESS_KEY: 'aws-secret',
        GH_TOKEN: 'gho' + '_secret',
      },
      { platform: 'win32' }
    );

    assert.equal(safeEnv.APPDATA, 'C:\\Users\\Alice\\AppData\\Roaming');
    assert.equal(safeEnv.LOCALAPPDATA, 'C:\\Users\\Alice\\AppData\\Local');
    assert.equal(safeEnv.USERPROFILE, 'C:\\Users\\Alice');
    assert.equal(safeEnv.HOMEDRIVE, 'C:');
    assert.equal(safeEnv.HOMEPATH, '\\Users\\Alice');
    assert.equal(safeEnv.SystemRoot, 'C:\\Windows');
    assert.equal(safeEnv.WINDIR, 'C:\\Windows');
    assert.equal(safeEnv.TEMP, 'C:\\Users\\Alice\\AppData\\Local\\Temp');
    assert.equal(safeEnv.TMP, 'C:\\Users\\Alice\\AppData\\Local\\Temp');
    assert.equal(safeEnv.PATH, 'C:\\Windows\\System32;C:\\Program Files\\Orca\\bin');
    assert.equal(safeEnv.ORCA_BOT_TOOLS_TOKEN, undefined);
    assert.equal(safeEnv.ORCA_SESSION_ID, undefined);
    assert.equal(safeEnv.ORCA_CLI_COMMAND, undefined);
    assert.equal(safeEnv.ANTHROPIC_API_KEY, undefined);
    assert.equal(safeEnv.AWS_SECRET_ACCESS_KEY, undefined);
    assert.equal(safeEnv.GH_TOKEN, undefined);
  });

  test('OrcaCli win32 integration invokes discovered orca.exe for status() and botList() with APPDATA, scrubbed ORCA_*, shell=false, windowsHide=true', async () => {
    const trustedExe = 'C:\\Users\\Alice\\AppData\\Local\\Programs\\Orca\\resources\\bin\\orca.exe';
    const fsOps: OrcaFsOps = {
      lstatSync: (p) => {
        if (path.win32.resolve(p).toLowerCase() !== trustedExe.toLowerCase()) {
          throw new Error('ENOENT');
        }
        return {
          mode: 0o666,
          isFile: () => true,
          isDirectory: () => false,
          isSymbolicLink: () => false,
        };
      },
      statSync: (p) => {
        if (path.win32.resolve(p).toLowerCase() !== trustedExe.toLowerCase()) {
          throw new Error('ENOENT');
        }
        return {
          mode: 0o666,
          isFile: () => true,
          isDirectory: () => false,
          isSymbolicLink: () => false,
        };
      },
      realpathSync: () => trustedExe,
    };

    const calls: Array<{
      bin: string;
      args: readonly string[];
      shell: boolean | undefined;
      windowsHide: boolean | undefined;
      env: Record<string, string> | undefined;
    }> = [];

    const cli = new OrcaCli({
      platform: 'win32',
      sourceEnv: {
        AppData: 'C:\\Users\\Alice\\AppData\\Roaming',
        LocalAppData: 'C:\\Users\\Alice\\AppData\\Local',
        SystemRoot: 'C:\\Windows',
        Path: 'C:\\Windows\\System32;\\\\evil\\share',
        ORCA_BOT_TOOLS_TOKEN: 'secret-token',
        ORCA_SESSION_ID: 'sess-123',
        GITHUB_TOKEN: 'ghp' + '_secret',
      },
      fsOps,
      execFileFn: ((bin, args, opts, cb) => {
        calls.push({
          bin,
          args,
          shell: opts.shell,
          windowsHide: opts.windowsHide,
          env: opts.env,
        });
        const payload =
          args[0] === 'status'
            ? { ok: true, result: { runtime: { state: 'ready', reachable: true } } }
            : { ok: true, result: { bots: [] } };
        cb(null, JSON.stringify(payload), '');
      }) as ExecFileFn,
    });

    const statusRes = await cli.status();
    const botListRes = await cli.botList();

    assert.equal(statusRes.ok, true);
    assert.equal(botListRes.ok, true);
    assert.equal(calls.length, 2);

    assert.deepEqual(calls[0].args, ['status', '--json']);
    assert.deepEqual(calls[1].args, ['bot', 'list', '--json']);

    for (const call of calls) {
      assert.equal(call.bin, trustedExe);
      assert.equal(call.shell, false);
      assert.equal(call.windowsHide, true);
      assert.equal(call.env?.APPDATA, 'C:\\Users\\Alice\\AppData\\Roaming');
      assert.equal(call.env?.PATH, 'C:\\Windows\\System32');
      assert.equal(call.env?.ORCA_BOT_TOOLS_TOKEN, undefined);
      assert.equal(call.env?.ORCA_SESSION_ID, undefined);
      assert.equal(call.env?.GITHUB_TOKEN, undefined);
    }
  });
});
