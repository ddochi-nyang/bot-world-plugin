import fs from 'node:fs';
import path from 'node:path';
import { assert, describe, hostError, mockHost, mountWorker, test } from 'orca/testing';
import { renderBotDetail } from '../shared/bot-detail-view.ts';
import { buildCreatorPackFromState, downloadCreatorPack } from '../shared/creator-studio.ts';
import { sanitizeExportFilename, saveFileWithFallback } from '../shared/file-export.ts';
import { UI_STRINGS } from '../shared/i18n.ts';
import {
  buildOfficeReport,
  buildOfficeReportFilename,
  formatReportMarkdown,
  renderOfficeReportModal,
  saveReportMarkdown,
} from '../shared/office-report.ts';
import { capturePhotoCard, downloadPhotoCardCanvas } from '../shared/photo-card.ts';
import type { OrcaClient } from './orca-cli.ts';
import { PollerSession } from './poller.ts';
import { aggregateSessionMetrics } from './session-metrics.ts';
import {
  MAX_TOOL_ACTIVITY_ENTRIES,
  TOOL_ACTIVITY_TTL_MS,
  ToolActivityTracker,
  classifyToolCategory,
  normalizeSafeAgentKey,
} from './tool-activity.ts';
import { createEmptySnapshot } from './types.ts';
import { BotWorldWorkerController, MAX_IPC_PAYLOAD_BYTES } from './worker.ts';

function installFakeDom() {
  const g = globalThis as Record<string, unknown>;
  const prevDoc = g.document;
  const prevNode = g.Node;
  const prevHtmlInput = g.HTMLInputElement;
  const prevHtmlImg = g.HTMLImageElement;

  class FakeNode {
    childNodes: FakeNode[] = [];
    parentNode: FakeNode | null = null;
    textContent: string | null = '';
    appendChild(child: FakeNode): FakeNode {
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    removeChild(child: FakeNode): FakeNode {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) this.childNodes.splice(idx, 1);
      child.parentNode = null;
      return child;
    }
    collectText(): string {
      const own = this.textContent ?? '';
      return own + this.childNodes.map((c) => c.collectText()).join(' ');
    }
  }

  class FakeElement extends FakeNode {
    tagName: string;
    className = '';
    type = '';
    disabled = false;
    title = '';
    href = '';
    download = '';
    clicked = false;
    style: Record<string, string> = {};
    listeners = new Map<string, Array<(...args: unknown[]) => void>>();
    classList = {
      tokens: new Set<string>(),
      add: (cls: string) => this.classList.tokens.add(cls),
      remove: (cls: string) => this.classList.tokens.delete(cls),
      toggle: (cls: string, force?: boolean) => {
        if (force === undefined) {
          if (this.classList.tokens.has(cls)) this.classList.tokens.delete(cls);
          else this.classList.tokens.add(cls);
        } else if (force) {
          this.classList.tokens.add(cls);
        } else {
          this.classList.tokens.delete(cls);
        }
      },
      contains: (cls: string) => this.classList.tokens.has(cls),
    };

    constructor(tagName: string) {
      super();
      this.tagName = tagName;
    }

    setAttribute(): void {}

    addEventListener(ev: string, cb: (...args: unknown[]) => void): void {
      const list = this.listeners.get(ev) ?? [];
      list.push(cb);
      this.listeners.set(ev, list);
    }

    click(): void {
      this.clicked = true;
      for (const cb of this.listeners.get('click') ?? []) {
        cb({ stopPropagation: () => {} });
      }
    }

    findButtonsByText(text: string): FakeElement[] {
      const found: FakeElement[] = [];
      if (this.tagName === 'button' && this.collectText().includes(text)) {
        found.push(this);
      }
      for (const child of this.childNodes) {
        if (child instanceof FakeElement) {
          found.push(...child.findButtonsByText(text));
        }
      }
      return found;
    }
  }

  class FakeHtmlInput extends FakeElement {}
  class FakeHtmlImage extends FakeElement {
    src = '';
    alt = '';
  }

  const body = new FakeElement('body');
  g.Node = FakeNode;
  g.HTMLInputElement = FakeHtmlInput;
  g.HTMLImageElement = FakeHtmlImage;
  g.document = {
    body,
    createElement: (tag: string) =>
      tag === 'img'
        ? new FakeHtmlImage(tag)
        : tag === 'input'
          ? new FakeHtmlInput(tag)
          : new FakeElement(tag),
    createTextNode: (text: string) => {
      const n = new FakeNode();
      n.textContent = text;
      return n;
    },
  };

  return {
    body,
    FakeElement,
    restore: () => {
      g.document = prevDoc;
      g.Node = prevNode;
      g.HTMLInputElement = prevHtmlInput;
      g.HTMLImageElement = prevHtmlImg;
    },
  };
}

function createApiTestClient(): OrcaClient {
  return {
    isStopped: () => false,
    status: async () => ({
      ok: true,
      result: {
        runtime: { state: 'ready', reachable: true, runtimeId: 'rt-api-test', appVersion: '1.4.265' },
      },
    }),
    botList: async () => ({
      ok: true,
      result: {
        bots: [
          { id: 'bot-local', name: 'Ops Lead', agent: 'claude', paused: false, specialty: 'CI' },
          {
            id: 'bot-remote',
            name: 'Remote Twin',
            agent: 'codex',
            paused: false,
            server: { name: 'Build Mac', on: '10.0.0.2' },
          },
        ],
      },
    }),
    botChats: async () => ({
      ok: true,
      result: {
        bot: 'Ops Lead',
        chats: [{ id: 'chat-local', title: 'Home', home: true, lastActivityAt: 1000 }],
      },
    }),
    botItemList: async () => ({
      ok: true,
      result: { botId: 'bot-local', botName: 'Ops Lead', items: [] },
    }),
    worktreePs: async () => ({
      ok: true,
      result: {
        worktrees: [
          {
            worktreeId: 'wt-local-1',
            bot: 'Ops Lead',
            botHome: true,
            agents: [
              {
                address: 'orca_session_id:chat-local',
                paneKey: 'structured-agent-session-chat-local',
                state: 'working',
                toolName: 'read_file',
                taskTitle: 'Inspect manifest',
              },
            ],
          },
          {
            worktreeId: 'wt-worker-1',
            agents: [
              {
                address: 'term-worker-1',
                parentPaneKey: 'structured-agent-session-chat-local',
                state: 'working',
              },
            ],
          },
        ],
      },
    }),
    orchestrationInbox: async () => ({ ok: true, result: { messages: [] } }),
    orchestrationWorkerList: async () => ({
      ok: true,
      result: {
        workers: [
          {
            dispatchId: 'disp-w1',
            runId: 'run-1',
            workerState: 'ready',
            dispatchStatus: 'dispatched',
            terminalState: 'attached',
            agentTerminalHandle: 'term-worker-1',
            resource: { worktreeId: 'wt-worker-1', terminalHandle: 'term-worker-1' },
            projection: {
              provider: { id: 'codex', model: 'gpt-5' },
              liveness: { verdict: 'live', observedAt: 1000 },
              stage: { activity: 'working' },
            },
          },
        ],
      },
    }),
    orchestrationRunList: async () => ({
      ok: true,
      result: { runs: [{ id: 'run-1', coordinatorHandle: 'orca_session_id:chat-local' }] },
    }),
    automationsList: async () => ({ ok: true, result: { automations: [] } }),
    automationsRuns: async () => ({ ok: true, result: { runs: [] } }),
  };
}

describe('Orca 1.4.248+ new APIs (agent.tool.after, history:read, files.saveAs) & manifest checks', () => {
  test('manifest declares history:read and agent.tool.after at 1.3.0 and preserves i18n symmetry', () => {
    const manifest = JSON.parse(fs.readFileSync(path.resolve('orca-plugin.json'), 'utf8')) as {
      version: string;
      capabilities: Array<{ kind: string }>;
      contributes: { hooks?: Array<{ event: string; onError?: string }> };
    };
    assert.equal(manifest.version, '1.3.0');
    assert.ok(manifest.capabilities.some((c) => c.kind === 'history:read'));
    assert.ok(
      manifest.contributes.hooks?.some((h) => h.event === 'agent.tool.after' && h.onError === undefined)
    );

    const enKeys = Object.keys(UI_STRINGS.en).sort();
    assert.deepEqual(Object.keys(UI_STRINGS.ko).sort(), enKeys);
    assert.deepEqual(Object.keys(UI_STRINGS.zh).sort(), enKeys);

    const forbiddenKoRe =
      /닫|열[린려릴었리어면고지게]|연다|닿|흐[르른]|흘[려린러렀]|이음매|깔려 있|통로|걸려 있|장면|씨앗|위에 올라|비켜 [가주]|긁어[오와]|끼어들|걷어내|회선|재배선|레버|지렛대|표면|얹|사다리|궤적|절벽|렌즈|밀어 ?넣|쥐고 있|허용 창|시간창|창/;
    const koSamples = [
      ...Object.values(UI_STRINGS.ko.toolCategoryLabels),
      UI_STRINGS.ko.liveToolActivityPrefix('코드 읽는 중'),
      UI_STRINGS.ko.reportSectionSessions,
      UI_STRINGS.ko.reportSessionsNone,
      UI_STRINGS.ko.reportSessionsSummary(2, 5, '1.2K', '8.4K', 14, 1),
      UI_STRINGS.ko.reportSessionsByAgentLabel,
      UI_STRINGS.ko.reportSessionsByBotLabel,
      UI_STRINGS.ko.reportSessionsEntry('봇 #1', 2, 5, '8.4K'),
      UI_STRINGS.ko.reportSaveMarkdown,
      UI_STRINGS.ko.reportSavedToast,
      UI_STRINGS.ko.reportSaveFailedToast,
      UI_STRINGS.ko.photoSaveFailedToast,
      UI_STRINGS.ko.creatorErrorPackExport,
      UI_STRINGS.ko.reportSessionsTruncatedNote,
    ];
    for (const sample of koSamples) {
      assert.equal(forbiddenKoRe.test(sample), false, `Forbidden Korean literal verb in: ${sample}`);
    }
  });

  test('agent.tool.after classifies tools safely, drops input/output secrets, expires by TTL, and isolates unmatched/remote bots', async () => {
    assert.equal(classifyToolCategory('read_file'), 'read');
    assert.equal(classifyToolCategory('replace_file_content'), 'edit');
    assert.equal(classifyToolCategory('run_command'), 'bash');
    assert.equal(classifyToolCategory('grep_search'), 'search');
    assert.equal(classifyToolCategory('run_tests'), 'test');
    assert.equal(classifyToolCategory('search_web'), 'web');
    assert.equal(classifyToolCategory('git_diff'), 'git');
    assert.equal(classifyToolCategory('mcp__github__list_prs'), 'mcp');
    assert.equal(classifyToolCategory('custom_proprietary_tool'), 'tool');

    let nowMs = 1_750_000_000_000;
    const host = mockHost();
    const client = createApiTestClient();
    let controller!: BotWorldWorkerController;

    const worker = await mountWorker(
      {
        default: async (orca) => {
          controller = new BotWorldWorkerController(orca, client, { nowMs: () => nowMs });
          await controller.init({ disableAutoLoop: true });
          await controller.runPollTick(true);
        },
        deactivate: async () => {
          controller.dispose();
        },
      },
      { host }
    );

    const secretInput = 'SECRET_INPUT_' + 'AKIA' + 'IOSFODNN7EXAMPLE';
    const secretOutput = 'SECRET_OUTPUT_Bearer_eyJhbGciOiJIUzI1NiJ9';

    // 1. Hook matched local bot by workspaceId -> observe-only continue, zero secrets kept
    const botHookDecision = await worker.hooks.fire('agent.tool.after', {
      agent: 'claude',
      workspaceId: 'wt-local-1',
      tool: 'read_file',
      input: { path: '/Users/alice/secret.env', token: secretInput },
      output: { body: secretOutput },
    });
    assert.equal(botHookDecision.kind, 'continue');

    // 2. Hook matched active sub-worker by terminalId
    const workerHookDecision = await worker.hooks.fire('agent.tool.after', {
      agent: 'codex',
      workspaceId: null,
      terminalId: 'term-worker-1',
      tool: 'pytest',
      input: { secret: secretInput },
      output: { raw: secretOutput },
    });
    assert.equal(workerHookDecision.kind, 'continue');

    // 3. Unmatched workspaceId/terminalId has zero effect
    await worker.hooks.fire('agent.tool.after', {
      agent: 'gemini',
      workspaceId: 'wt-nonexistent-999',
      terminalId: 'term-unknown-999',
      tool: 'edit_file',
      input: { secret: secretInput },
    });

    const state = await worker.request('botWorld.getState');
    const serialized = JSON.stringify(state);
    assert.ok(!serialized.includes(secretInput));
    assert.ok(!serialized.includes(secretOutput));
    assert.ok(!serialized.includes('/Users/alice'));
    assert.ok(!serialized.includes('pytest'));
    assert.ok(!serialized.includes('read_file') || state.snapshot.bots['bot-local'].currentTool === 'read_file');

    assert.equal(state.toolActivities?.bots['bot-local']?.toolKind, 'read');
    assert.equal(state.toolActivities?.workers['disp-w1']?.toolKind, 'test');
    assert.equal(state.toolActivities?.bots['bot-remote'], undefined);
    assert.equal(Object.keys(state.toolActivities?.bots ?? {}).length, 1);
    assert.equal(Object.keys(state.toolActivities?.workers ?? {}).length, 1);

    // Detail view renders safe category label in en/ko/zh even in Redact Mode
    const dom = installFakeDom();
    try {
      const container = new dom.FakeElement('div');
      renderBotDetail(container as unknown as HTMLElement, {
        snapshot: state.snapshot,
        bot: state.snapshot.bots['bot-local'],
        redactMode: true,
        botAppearances: {},
        locale: 'ko',
        toolActivities: state.toolActivities,
        onSelectCharacter: () => {},
      });
      const koText = container.collectText();
      assert.ok(koText.includes('코드 읽는 중'));
      assert.ok(koText.includes('테스트 실행 중'));
      assert.ok(!koText.includes(secretInput));
      assert.ok(!koText.includes('pytest'));

      // Remote bot never shows live tool activity
      renderBotDetail(container as unknown as HTMLElement, {
        snapshot: state.snapshot,
        bot: state.snapshot.bots['bot-remote'],
        redactMode: false,
        botAppearances: {},
        locale: 'en',
        toolActivities: state.toolActivities,
        onSelectCharacter: () => {},
      });
      assert.equal(container.collectText().includes('Reading code'), false);
    } finally {
      dom.restore();
    }

    // 4. Storage never retains tool input/output
    const storageDump = JSON.stringify(host.data().storage);
    assert.ok(!storageDump.includes(secretInput));
    assert.ok(!storageDump.includes(secretOutput));

    // 5. TTL expiration clears entries
    nowMs += TOOL_ACTIVITY_TTL_MS + 1000;
    const expiredState = await worker.request('botWorld.getState');
    assert.equal(expiredState.toolActivities, undefined);

    // Direct tracker cap check
    const tracker = new ToolActivityTracker();
    const snap = createEmptySnapshot();
    assert.equal(
      tracker.recordToolAfter(
        { agent: 'claude', workspaceId: null, terminalId: 'missing', tool: 'bash' },
        snap,
        new Map(),
        nowMs
      ),
      false
    );

    await worker.deactivate();
  });

  test('history:read (agent.listSessions) produces non-PII integer metrics, obeys 60s cooldown, masks in Redact Mode, and falls back on denial', async () => {
    let nowMs = 1_750_000_000_000;
    const secretTitle = 'SECRET_TITLE_Deploy_Prod_Key_' + 'AKIA' + 'IOSFODNN7EXAMPLE';
    const secretBranch = 'feature/secret-customer-pii-branch';
    const secretSessionId = 'sess_private_uuid_99999';
    const secretPath = '/Users/alice/private-repo';

    const host = mockHost({
      results: {
        'agent.listSessions': () => ({
          sessions: [
            {
              sessionId: secretSessionId,
              agent: 'claude',
              title: secretTitle,
              workspaceId: 'wt-local-1',
              hostId: 'local',
              branch: secretBranch,
              createdAt: nowMs - 2 * 3600_000,
              updatedAt: nowMs - 1800_000,
              messageCount: 14,
              totalTokens: 12_500,
              running: true,
            },
            {
              sessionId: 'sess_older_7d',
              agent: 'codex',
              title: secretPath,
              workspaceId: 'wt-other-unmatched',
              hostId: 'local',
              branch: 'main',
              createdAt: nowMs - 3 * 24 * 3600_000,
              updatedAt: nowMs - 3 * 24 * 3600_000,
              messageCount: 6,
              totalTokens: 3_500,
              running: false,
            },
            {
              sessionId: 'sess_stale_30d',
              agent: 'gemini',
              title: 'old session',
              workspaceId: 'wt-local-1',
              hostId: 'local',
              branch: 'old',
              createdAt: nowMs - 30 * 24 * 3600_000,
              updatedAt: nowMs - 30 * 24 * 3600_000,
              messageCount: 99,
              totalTokens: 999_999,
              running: false,
            },
          ],
          truncated: false,
        }),
      },
    });

    const client = createApiTestClient();
    let controller!: BotWorldWorkerController;
    const worker = await mountWorker(
      {
        default: async (orca) => {
          controller = new BotWorldWorkerController(orca, client, { nowMs: () => nowMs });
          await controller.init({ disableAutoLoop: true });
          await controller.runPollTick(true);
        },
        deactivate: async () => {
          controller.dispose();
        },
      },
      { host }
    );

    const state = await worker.request('botWorld.getState');
    assert.ok(state.sessionMetrics !== null && state.sessionMetrics !== undefined);
    assert.equal(state.sessionMetrics!.sessions24h, 1);
    assert.equal(state.sessionMetrics!.sessions7d, 2);
    assert.equal(state.sessionMetrics!.messages24h, 14);
    assert.equal(state.sessionMetrics!.messages7d, 20);
    assert.equal(state.sessionMetrics!.tokens24h, 12_500);
    assert.equal(state.sessionMetrics!.tokens7d, 16_000);
    assert.equal(state.sessionMetrics!.runningCount, 1);
    assert.equal(state.sessionMetrics!.byBot['bot-local']?.tokens24h, 12_500);
    assert.ok(new TextEncoder().encode(JSON.stringify(state.sessionMetrics)).byteLength < 2048);

    const stateStr = JSON.stringify(state);
    assert.ok(!stateStr.includes(secretTitle));
    assert.ok(!stateStr.includes(secretBranch));
    assert.ok(!stateStr.includes(secretSessionId));
    assert.ok(!stateStr.includes(secretPath));

    // Cooldown prevents calling agent.listSessions again within 60s
    assert.equal(host.callsOf('agent.listSessions').length, 1);
    nowMs += 10_000;
    await controller.runPollTick(true);
    assert.equal(host.callsOf('agent.listSessions').length, 1);

    // After 60s cooldown, refreshes once
    nowMs += 60_000;
    await controller.runPollTick(true);
    assert.equal(host.callsOf('agent.listSessions').length, 2);

    // Redact Mode in Office Digest & Markdown hides real bot names and preserves session totals
    const reportRedacted = buildOfficeReport(state.events, state.snapshot, {
      nowMs,
      redactMode: true,
      locale: 'ko',
      sessionMetrics: state.sessionMetrics,
    });
    const mdRedacted = formatReportMarkdown(reportRedacted, { redactMode: true, locale: 'ko' });
    assert.ok(mdRedacted.includes('에이전트 세션 및 토큰 (24시간 / 7일)'));
    assert.ok(mdRedacted.includes('봇 #1'));
    assert.ok(!mdRedacted.includes('Ops Lead'));
    assert.ok(!mdRedacted.includes(secretTitle));
    assert.ok(!mdRedacted.includes(secretBranch));

    await worker.deactivate();

    // Missing capability (`history:read` absent) refuses with capability_denied and falls back cleanly
    const noCapHost = mockHost({ capabilities: ['storage:own', 'settings:own', 'agent:read'] });
    let noCapCtrl!: BotWorldWorkerController;
    const noCapWorker = await mountWorker(
      {
        default: async (orca) => {
          noCapCtrl = new BotWorldWorkerController(orca, client, { nowMs: () => nowMs });
          await noCapCtrl.init({ disableAutoLoop: true });
          await noCapCtrl.runPollTick(true);
        },
        deactivate: async () => noCapCtrl.dispose(),
      },
      { host: noCapHost }
    );
    const noCapState = await noCapWorker.request('botWorld.getState');
    assert.equal(noCapState.sessionMetrics ?? null, null);
    assert.equal(noCapWorker.refusals.length, 1);
    assert.equal(noCapWorker.refusals[0]?.method, 'agent.listSessions');
    assert.equal(noCapWorker.refusals[0]?.code, 'capability_denied');
    await noCapWorker.deactivate();

    // Older Orca where host.has('agent.listSessions') === false skips the call completely
    const olderHost = mockHost();
    let olderCtrl!: BotWorldWorkerController;
    const olderWorker = await mountWorker(
      {
        default: async (orca) => {
          const olderOrca = {
            ...orca,
            host: {
              has: (method: string) =>
                method === 'agent.listSessions' ? false : orca.host.has(method),
              call: orca.host.call.bind(orca.host),
            },
          };
          olderCtrl = new BotWorldWorkerController(olderOrca, client, { nowMs: () => nowMs });
          await olderCtrl.init({ disableAutoLoop: true });
          await olderCtrl.runPollTick(true);
        },
        deactivate: async () => olderCtrl.dispose(),
      },
      { host: olderHost }
    );
    const olderState = await olderWorker.request('botWorld.getState');
    assert.equal(olderState.sessionMetrics ?? null, null);
    assert.equal(olderHost.callsOf('agent.listSessions').length, 0);
    assert.equal(olderWorker.refusals.length, 0);
    await olderWorker.deactivate();

    // capability_denied error falls back cleanly without breaking polling
    const deniedHost = mockHost({
      results: {
        'agent.listSessions': () => {
          throw hostError('capability_denied', 'Missing history:read');
        },
      },
    });
    let deniedCtrl!: BotWorldWorkerController;
    const deniedWorker = await mountWorker(
      {
        default: async (orca) => {
          deniedCtrl = new BotWorldWorkerController(orca, client, { nowMs: () => nowMs });
          await deniedCtrl.init({ disableAutoLoop: true });
          await deniedCtrl.runPollTick(true);
        },
        deactivate: async () => deniedCtrl.dispose(),
      },
      { host: deniedHost }
    );
    const deniedState = await deniedWorker.request('botWorld.getState');
    assert.equal(deniedState.sessionMetrics ?? null, null);
    assert.ok(deniedState.snapshot.bots['bot-local'] !== undefined);
    await deniedWorker.deactivate();

    // Budget check on trimPayloadToBudget
    const largeAgg = aggregateSessionMetrics(
      { sessions: [{ sessionId: 's1', agent: 'claude', updatedAt: nowMs, messageCount: 1, totalTokens: 10, running: false }], truncated: false },
      { nowMs, snapshot: createEmptySnapshot(), workspaceBotMap: new Map() }
    );
    assert.ok(largeAgg !== null);
    assert.ok(MAX_IPC_PAYLOAD_BYTES === 220 * 1024);
  });

  test('files.saveAs saves natively, respects cancelled without fallback, and falls back to <a download> with URL.revokeObjectURL', async () => {
    const dom = installFakeDom();
    const g = globalThis as Record<string, unknown>;
    const prevOrca = g.orca;
    const prevUrl = g.URL;

    let createdUrls = 0;
    const revokedUrls: string[] = [];
    g.URL = {
      createObjectURL: () => {
        createdUrls += 1;
        return `blob:mock-${createdUrls}`;
      },
      revokeObjectURL: (u: string) => {
        revokedUrls.push(u);
      },
    };

    try {
      // 1. Native files.saveAs returns saved -> no <a download>
      const saveCalls: Array<{ suggestedName?: string; mimeType?: string; dataType: string }> = [];
      g.orca = {
        files: {
          saveAs: async (opts: { suggestedName?: string; mimeType?: string; data: string | ArrayBuffer }) => {
            saveCalls.push({
              suggestedName: opts.suggestedName,
              mimeType: opts.mimeType,
              dataType: opts.data instanceof ArrayBuffer ? 'ArrayBuffer' : typeof opts.data,
            });
            return { status: 'saved' as const };
          },
        },
      };

      const fakeCanvas = {
        toBlob: (cb: (b: Blob | null) => void) => cb(new Blob(['PNGDATA'], { type: 'image/png' })),
      } as unknown as HTMLCanvasElement;
      const photoSaved = await downloadPhotoCardCanvas(fakeCanvas, 'card.png');
      assert.equal(photoSaved.ok, true);
      assert.equal(photoSaved.status, 'saved');
      assert.equal(createdUrls, 0);
      assert.equal(saveCalls[0]?.dataType, 'ArrayBuffer');
      assert.equal(saveCalls[0]?.mimeType, 'image/png');

      const pack = buildCreatorPackFromState({
        packName: 'Demo Pack',
        customBackground: null,
        customAvatars: {},
        updatedAtMs: 1,
      });
      const packSaved = await downloadCreatorPack(pack);
      assert.equal(packSaved.ok, true);
      assert.equal(packSaved.status, 'saved');
      assert.equal(createdUrls, 0);
      assert.equal(saveCalls[1]?.dataType, 'string');

      const mdSaved = await saveReportMarkdown('# Digest', buildOfficeReportFilename('digest', 1_750_000_000_000));
      assert.equal(mdSaved.ok, true);
      assert.equal(mdSaved.method, 'native');
      assert.equal(createdUrls, 0);

      // 2. Native files.saveAs returns cancelled -> MUST NOT run <a download> fallback
      g.orca = {
        files: {
          saveAs: async () => ({ status: 'cancelled' as const }),
        },
      };
      const cancelledPhoto = await downloadPhotoCardCanvas(fakeCanvas, 'cancelled.png');
      assert.equal(cancelledPhoto.ok, false);
      assert.equal(cancelledPhoto.status, 'cancelled');
      const cancelledPack = await downloadCreatorPack(pack);
      assert.equal(cancelledPack.ok, false);
      assert.equal(cancelledPack.status, 'cancelled');
      const cancelledMd = await saveReportMarkdown('# Digest', 'digest.md');
      assert.equal(cancelledMd.ok, false);
      assert.equal(cancelledMd.status, 'cancelled');
      assert.equal(createdUrls, 0);

      // 3. Fallback when files.saveAs throws not_permitted or is absent -> uses <a download> and revokes URL in finally
      g.orca = {
        files: {
          saveAs: async () => {
            throw hostError('not_permitted', 'User gesture required');
          },
        },
      };
      const fallbackRes = await saveFileWithFallback({
        suggestedName: 'report.md',
        mimeType: 'text/markdown',
        data: '# Report',
      });
      assert.equal(fallbackRes.ok, true);
      assert.equal(fallbackRes.method, 'fallback');
      assert.equal(createdUrls, 1);
      assert.deepEqual(revokedUrls, ['blob:mock-1']);
      assert.equal(dom.body.childNodes.length, 0);

      // 4. Absent global orca -> direct fallback
      g.orca = undefined;
      const absentRes = await saveReportMarkdown('# Standup', 'standup.md');
      assert.equal(absentRes.ok, true);
      assert.equal(absentRes.method, 'fallback');
      assert.equal(createdUrls, 2);
      assert.deepEqual(revokedUrls, ['blob:mock-1', 'blob:mock-2']);

      // 5. renderOfficeReportModal renders Save .md button & triggers callback
      const backdrop = new dom.FakeElement('div');
      const report = buildOfficeReport([], createEmptySnapshot(), {
        nowMs: 1_750_000_000_000,
        redactMode: false,
        locale: 'ko',
      });
      let savedDigestClicked = false;
      let savedStandupClicked = false;
      renderOfficeReportModal(backdrop as unknown as HTMLElement, {
        open: true,
        report,
        redactMode: false,
        locale: 'ko',
        copied: false,
        onCopyMarkdown: () => {},
        onCopyStandupMarkdown: () => {},
        onSaveMarkdown: () => {
          savedDigestClicked = true;
        },
        onSaveStandupMarkdown: () => {
          savedStandupClicked = true;
        },
        onClose: () => {},
      });
      const saveBtns = backdrop.findButtonsByText('.md 저장');
      assert.equal(saveBtns.length, 2);
      saveBtns[0].click();
      saveBtns[1].click();
      assert.equal(savedDigestClicked, true);
      assert.equal(savedStandupClicked, true);
    } finally {
      g.orca = prevOrca;
      g.URL = prevUrl;
      dom.restore();
    }
  });

  test('R-06 audit hardening: filename sanitization, failure vs cancel status, caps, rebaseline, truncation, capability stop-retry, early refresh, agent whitelist, and CRLF regex', async () => {
    // 1. sanitizeExportFilename
    assert.equal(sanitizeExportFilename('../../etc/passwd'), 'passwd');
    assert.equal(sanitizeExportFilename('..\\..\\secret\\report.md'), 'report.md');
    assert.equal(sanitizeExportFilename('../..'), 'bot-world-export');
    assert.equal(sanitizeExportFilename('bad<name>:with|chars?*.txt'), 'badnamewithchars.txt');
    assert.equal(sanitizeExportFilename('a\x00b\x1fc\x7fd.png'), 'abcd.png');
    assert.equal(sanitizeExportFilename('CON'), '_CON');
    assert.equal(sanitizeExportFilename('con.txt'), '_con.txt');
    assert.equal(sanitizeExportFilename('NUL.md'), '_NUL.md');
    assert.equal(sanitizeExportFilename('com1.json'), '_com1.json');
    assert.equal(sanitizeExportFilename('LPT9'), '_LPT9');
    assert.equal(sanitizeExportFilename('...   ...'), 'bot-world-export');
    const longName = `${'a'.repeat(160)}.png`;
    const capped = sanitizeExportFilename(longName);
    assert.equal(capped.length, 120);
    assert.ok(capped.endsWith('.png'));

    const emojiBoundary = `${'a'.repeat(115)}🤖.png`;
    const safeEmoji = sanitizeExportFilename(emojiBoundary);
    assert.ok(safeEmoji.length <= 120);
    assert.ok(safeEmoji.endsWith('.png'));
    assert.equal(
      /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(safeEmoji),
      false
    );
    if (typeof (safeEmoji as unknown as { isWellFormed?: () => boolean }).isWellFormed === 'function') {
      assert.equal((safeEmoji as unknown as { isWellFormed: () => boolean }).isWellFormed(), true);
    }

    // 2 & 3. saveFileWithFallback action_failed/too_large/cancelled throws & downloadPhotoCardCanvas/capturePhotoCard status
    const dom = installFakeDom();
    const g = globalThis as Record<string, unknown>;
    const prevOrca = g.orca;
    const prevUrl = g.URL;
    let fallbackUrls = 0;
    g.URL = {
      createObjectURL: () => `blob:r06-${++fallbackUrls}`,
      revokeObjectURL: () => {},
    };
    try {
      g.orca = {
        files: {
          saveAs: async () => {
            throw hostError('action_failed', 'disk full');
          },
        },
      };
      const actionFail = await saveFileWithFallback({
        suggestedName: '../../CON.md',
        mimeType: 'text/markdown',
        data: 'x',
      });
      assert.equal(actionFail.ok, false);
      assert.equal(actionFail.status, 'failed');
      assert.equal(fallbackUrls, 0);

      g.orca = {
        files: {
          saveAs: async () => {
            throw hostError('too_large', 'too big');
          },
        },
      };
      const tooLargeFail = await saveFileWithFallback({
        suggestedName: 'card.png',
        mimeType: 'image/png',
        data: 'x',
      });
      assert.equal(tooLargeFail.status, 'failed');
      assert.equal(fallbackUrls, 0);

      g.orca = {
        files: {
          saveAs: async () => {
            throw hostError('cancelled', 'user cancelled');
          },
        },
      };
      const thrownCancel = await saveFileWithFallback({
        suggestedName: 'card.png',
        mimeType: 'image/png',
        data: 'x',
      });
      assert.equal(thrownCancel.status, 'cancelled');
      assert.equal(fallbackUrls, 0);

      // Verify sanitized filename passed to native saveAs
      let receivedName: string | undefined;
      g.orca = {
        files: {
          saveAs: async (opts: { suggestedName?: string }) => {
            receivedName = opts.suggestedName;
            return { status: 'saved' as const };
          },
        },
      };
      await saveFileWithFallback({
        suggestedName: '../../CON?.md',
        mimeType: 'text/markdown',
        data: '# Hi',
      });
      assert.equal(receivedName, '_CON.md');

      // canvas.toBlob(null) -> failed, capturePhotoCard !card -> failed
      const nullBlobCanvas = {
        toBlob: (cb: (b: Blob | null) => void) => cb(null),
      } as unknown as HTMLCanvasElement;
      const blobFail = await downloadPhotoCardCanvas(nullBlobCanvas, 'x.png');
      assert.equal(blobFail.ok, false);
      assert.equal(blobFail.status, 'failed');

      const capFail = await capturePhotoCard(
        { width: 100, height: 100 } as unknown as HTMLCanvasElement,
        {
          snapshot: createEmptySnapshot(),
          events: [],
          themeId: 'startup_office',
          redactMode: false,
          locale: 'en',
        },
        () => ({ width: 100, height: 100, getContext: () => null }) as unknown as HTMLCanvasElement
      );
      assert.equal(capFail.ok, false);
      assert.equal(capFail.status, 'failed');
    } finally {
      g.orca = prevOrca;
      g.URL = prevUrl;
      dom.restore();
    }

    // 4. ToolActivityTracker MAX_TOOL_ACTIVITY_ENTRIES = 64 eviction & malformed payloads
    assert.equal(MAX_TOOL_ACTIVITY_ENTRIES, 64);
    const tracker = new ToolActivityTracker();
    const capSnap = createEmptySnapshot();
    const wsMap = new Map<string, string>();
    for (let i = 0; i < 70; i++) {
      const id = `bot-${i}`;
      capSnap.bots[id] = {
        id,
        name: `Bot ${i}`,
        agent: 'claude',
        paused: false,
        specialty: '',
        status: { kind: 'Working', tool: null },
        currentTaskTitle: null,
        currentTool: null,
        lastActivityAt: 1000,
        homeChatId: null,
        needsYouCount: 0,
        activeWorkerCount: 0,
      };
      capSnap.botOrder.push(id);
      wsMap.set(`ws-${i}`, id);
      tracker.recordToolAfter(
        { agent: 'claude', workspaceId: `ws-${i}`, tool: 'read_file' },
        capSnap,
        wsMap,
        1000 + i
      );
    }
    const exported = tracker.exportBounded(2000, capSnap);
    assert.ok(exported !== undefined);
    assert.equal(Object.keys(exported.bots).length, 64);
    assert.equal(exported.bots['bot-0'], undefined);
    assert.equal(exported.bots['bot-69']?.toolKind, 'read');
    assert.equal(
      tracker.recordToolAfter(null as unknown as never, capSnap, wsMap, 2000),
      false
    );
    assert.equal(
      tracker.recordToolAfter(
        { agent: 'claude', workspaceId: 'bad\nws', terminalId: 'bad\x00term', tool: 123 as unknown as string },
        capSnap,
        wsMap,
        2000
      ),
      false
    );

    // 5. PollerSession rebaselineSeq + toolActivities reset (including snapshot: null) + extraWorkspaceBotMap cleanup
    const ps = new PollerSession();
    assert.equal(ps.rebaselineSeq, 0);
    ps.startOver();
    assert.equal(ps.rebaselineSeq, 1);
    ps.triggerRebaseline();
    assert.equal(ps.rebaselineSeq, 2);

    let nowMs = 1_800_000_000_000;
    let runtimeId = 'rt-1';
    let includeBot = true;
    let failWorktreePsOnRebaseline = false;
    const baseClient = createApiTestClient();
    const rebaselineClient: OrcaClient = {
      ...baseClient,
      status: async () => ({
        ok: true,
        result: { runtime: { state: 'ready', reachable: true, runtimeId } },
      }),
      botList: async () => ({
        ok: true,
        result: {
          bots: includeBot
            ? [{ id: 'bot-local', name: 'Ops Lead', agent: 'claude', paused: false }]
            : [],
        },
      }),
      worktreePs: async () => {
        if (failWorktreePsOnRebaseline) {
          return { ok: false, error: { code: 'runtime_unavailable', message: 'restarting' } };
        }
        return includeBot
          ? baseClient.worktreePs()
          : { ok: true, result: { worktrees: [] } };
      },
    };
    const rebHost = mockHost();
    let rebCtrl!: BotWorldWorkerController;
    const rebWorker = await mountWorker(
      {
        default: async (orca) => {
          rebCtrl = new BotWorldWorkerController(orca, rebaselineClient, { nowMs: () => nowMs });
          await rebCtrl.init({ disableAutoLoop: true });
          await rebCtrl.runPollTick(true);
        },
        deactivate: async () => rebCtrl.dispose(),
      },
      { host: rebHost }
    );
    await rebWorker.emit('agent.status.changed', {
      workspaceId: 'ws-extra-1',
      workspaceListId: 'ws-extra-list-1',
      paneKey: 'structured-agent-session-chat-local',
      sessionId: 'chat-local',
      state: 'working',
      receivedAt: nowMs,
    });
    await rebWorker.hooks.fire('agent.tool.after', {
      agent: 'claude',
      workspaceId: 'ws-extra-1',
      tool: 'edit_file',
      input: {},
    });
    const beforeRebaseline = await rebWorker.request('botWorld.getState');
    assert.equal(beforeRebaseline.toolActivities?.bots['bot-local']?.toolKind, 'edit');

    // Simulate runtime restart where fast tier fails (step returns snapshot: null) -> must clear and notify UI
    const postsBefore = rebWorker.posts.length;
    runtimeId = 'rt-2';
    failWorktreePsOnRebaseline = true;
    await rebCtrl.runPollTick(true);
    const afterRebaseline = await rebWorker.request('botWorld.getState');
    assert.equal(afterRebaseline.toolActivities, undefined);
    assert.ok(rebWorker.posts.length > postsBefore);
    const lastPostPayload = rebWorker.posts[rebWorker.posts.length - 1]?.payload as {
      toolActivities?: unknown;
    };
    assert.equal(lastPostPayload?.toolActivities, undefined);
    await rebWorker.deactivate();

    // 5b. Direct assertion verifying deleted bot IDs are purged from extraWorkspaceBotMap (without rebaseline)
    let includeDelBot = true;
    const delClient: OrcaClient = {
      ...baseClient,
      status: async () => ({
        ok: true,
        result: { runtime: { state: 'ready', reachable: true, runtimeId: 'rt-del-1' } },
      }),
      botList: async () => ({
        ok: true,
        result: {
          bots: includeDelBot
            ? [{ id: 'bot-local', name: 'Ops Lead', agent: 'claude', paused: false }]
            : [],
        },
      }),
      worktreePs: async () => {
        if (!includeDelBot) {
          return { ok: true, result: { worktrees: [], otherBots: [] } };
        }
        const wtRes = await baseClient.worktreePs();
        const prevResult = (wtRes.result ?? {}) as Record<string, unknown>;
        return {
          ok: true,
          result: {
            ...prevResult,
            otherBots: [{ id: 'bot-local', name: 'Ops Lead', agent: 'claude', paused: false }],
          },
        };
      },
    };
    const delHost = mockHost();
    let delCtrl!: BotWorldWorkerController;
    const delWorker = await mountWorker(
      {
        default: async (orca) => {
          delCtrl = new BotWorldWorkerController(orca, delClient, { nowMs: () => nowMs });
          await delCtrl.init({ disableAutoLoop: true });
          await delCtrl.runPollTick(true);
        },
        deactivate: async () => delCtrl.dispose(),
      },
      { host: delHost }
    );
    await delWorker.emit('agent.status.changed', {
      workspaceId: 'ws-extra-del',
      workspaceListId: 'ws-extra-list-del',
      paneKey: 'structured-agent-session-chat-local',
      sessionId: 'chat-local',
      state: 'working',
      receivedAt: nowMs,
    });
    const extraMap = (delCtrl as unknown as { extraWorkspaceBotMap: Map<string, string> })
      .extraWorkspaceBotMap;
    assert.equal(extraMap.get('ws-extra-del'), 'bot-local');
    assert.equal(extraMap.get('ws-extra-list-del'), 'bot-local');

    includeDelBot = false;
    for (let i = 0; i < 3; i += 1) {
      nowMs += 1_000;
      await delCtrl.runPollTick(true);
    }
    const deletedState = await delWorker.request('botWorld.getState');
    assert.equal(deletedState.snapshot.bots['bot-local'], undefined);
    assert.equal(extraMap.has('ws-extra-del'), false);
    assert.equal(extraMap.has('ws-extra-list-del'), false);
    assert.equal(extraMap.size, 0);

    // Re-adding bot-local without re-emitting agent.status.changed must NOT match purged ws-extra-del
    includeDelBot = true;
    nowMs += 1_000;
    await delCtrl.runPollTick(true);
    await delWorker.hooks.fire('agent.tool.after', {
      agent: 'claude',
      workspaceId: 'ws-extra-del',
      tool: 'edit_file',
      input: {},
    });
    const afterReappear = await delWorker.request('botWorld.getState');
    assert.equal(afterReappear.toolActivities?.bots['bot-local'], undefined);
    await delWorker.deactivate();

    // 6. aggregateSessionMetrics NaN/Infinity/negative/string defense + 1950B trim + truncated: true
    const dirtyAgg = aggregateSessionMetrics(
      {
        sessions: [
          {
            sessionId: 's-bad',
            agent: 'MyCustomInternalAgent/v2',
            updatedAt: nowMs - 1000,
            messageCount: Number.NaN,
            totalTokens: Number.POSITIVE_INFINITY,
            running: true,
          },
          {
            sessionId: 's-neg',
            agent: 'mimo-code',
            updatedAt: nowMs - 1000,
            messageCount: '99' as unknown as number,
            totalTokens: -500,
            running: false,
          },
        ],
        truncated: true,
      },
      { nowMs, snapshot: createEmptySnapshot(), workspaceBotMap: new Map() }
    );
    assert.ok(dirtyAgg !== null);
    assert.equal(dirtyAgg.messages7d, 0);
    assert.equal(dirtyAgg.tokens7d, 0);
    assert.equal(dirtyAgg.truncated, true);
    assert.ok(dirtyAgg.byAgent.some((a) => a.agent === 'other'));
    assert.ok(dirtyAgg.byAgent.some((a) => a.agent === 'mimo-code'));

    // 1950B byte budget trimming with 32 long-id bots
    const manyBotsSnap = createEmptySnapshot();
    const manyWsMap = new Map<string, string>();
    const manySessions = [];
    for (let i = 0; i < 35; i++) {
      const bid = `very-long-local-bot-identifier-${'x'.repeat(60)}-${i}`;
      manyBotsSnap.bots[bid] = {
        id: bid,
        name: `Bot ${i}`,
        agent: 'claude',
        paused: false,
        specialty: '',
        status: { kind: 'Idle' },
        currentTaskTitle: null,
        currentTool: null,
        lastActivityAt: nowMs,
        homeChatId: null,
        needsYouCount: 0,
        activeWorkerCount: 0,
      };
      manyWsMap.set(`ws-${i}`, bid);
      manySessions.push({
        sessionId: `s-${i}`,
        agent: 'claude',
        workspaceId: `ws-${i}`,
        updatedAt: nowMs - 1000,
        messageCount: 10,
        totalTokens: 1000 + i,
        running: false,
      });
    }
    const trimmedAgg = aggregateSessionMetrics(
      { sessions: manySessions, truncated: true },
      { nowMs, snapshot: manyBotsSnap, workspaceBotMap: manyWsMap }
    );
    assert.ok(trimmedAgg !== null);
    assert.ok(new TextEncoder().encode(JSON.stringify(trimmedAgg)).byteLength <= 1950);

    // truncated: true in renderOfficeReportModal & formatReportMarkdown (with Redact Mode)
    const truncReport = buildOfficeReport([], capSnap, {
      nowMs,
      redactMode: true,
      locale: 'ko',
      sessionMetrics: { ...dirtyAgg, truncated: true },
    });
    const truncMd = formatReportMarkdown(truncReport, { redactMode: true, locale: 'ko' });
    assert.ok(truncMd.includes('최근 200건 세션 기준 집계입니다(일부 생략됨).'));
    const dom2 = installFakeDom();
    try {
      const backdrop2 = new dom2.FakeElement('div');
      renderOfficeReportModal(backdrop2 as unknown as HTMLElement, {
        open: true,
        report: truncReport,
        redactMode: true,
        locale: 'en',
        copied: false,
        onCopyMarkdown: () => {},
        onClose: () => {},
      });
      assert.ok(backdrop2.collectText().includes('Showing latest 200 sessions (truncated).'));
    } finally {
      dom2.restore();
    }

    // 7. > 220 KiB payload strips sessionMetrics
    const makeValidSession = (id: string) => ({
      sessionId: id,
      agent: 'claude',
      title: 'Valid title',
      workspaceId: 'wt-local-1',
      hostId: 'local',
      branch: 'main',
      createdAt: nowMs - 2000,
      updatedAt: nowMs - 1000,
      messageCount: 5,
      totalTokens: 500,
      running: false,
    });
    const largeHost = mockHost({
      results: {
        'agent.listSessions': () => ({
          sessions: [makeValidSession('s1')],
          truncated: false,
        }),
      },
    });
    const hugeBots = Array.from({ length: 50 }, (_, i) => ({
      id: `huge-bot-${i}-${'z'.repeat(80)}`,
      name: `Huge Bot ${i} ${'N'.repeat(120)}`,
      agent: 'claude',
      paused: false,
      specialty: 'S'.repeat(200),
    }));
    const largeClient: OrcaClient = {
      ...baseClient,
      botList: async () => ({ ok: true, result: { bots: hugeBots } }),
      botChats: async () => ({ ok: true, result: { chats: [] } }),
      botItemList: async () => ({ ok: true, result: { items: [] } }),
      worktreePs: async () => ({
        ok: true,
        result: {
          otherBots: hugeBots,
          worktrees: [],
        },
      }),
    };
    let largeCtrl!: BotWorldWorkerController;
    const largeWorker = await mountWorker(
      {
        default: async (orca) => {
          largeCtrl = new BotWorldWorkerController(orca, largeClient, { nowMs: () => nowMs });
          await largeCtrl.init({ disableAutoLoop: true });
          await largeCtrl.runPollTick(true);
        },
        deactivate: async () => largeCtrl.dispose(),
      },
      { host: largeHost }
    );
    const largePayload = await largeWorker.request('botWorld.getState');
    assert.ok(
      new TextEncoder().encode(JSON.stringify(largePayload)).byteLength <= MAX_IPC_PAYLOAD_BYTES
    );
    // Still works cleanly when bots count is huge: verify payload is strictly bounded
    await largeWorker.deactivate();

    // Force-oversize directly via buildStatePayload with massive items to verify sessionMetrics stripping
    const stripHost = mockHost({
      results: {
        'agent.listSessions': () => ({
          sessions: [makeValidSession('s-strip')],
          truncated: false,
        }),
      },
    });
    const hugeItems = Array.from({ length: 450 }, (_, i) => ({
      uid: `uid-${i}-${'k'.repeat(40)}`,
      number: i + 1,
      title: `Task ${i} ${'T'.repeat(200)}`,
      status: 'in_progress',
      version: 1,
      question: { text: 'Q'.repeat(300) },
    }));
    const stripClient: OrcaClient = {
      ...baseClient,
      botItemList: async () => ({
        ok: true,
        result: { botId: 'bot-local', botName: 'Ops Lead', items: hugeItems },
      }),
    };
    let stripCtrl!: BotWorldWorkerController;
    const stripWorker = await mountWorker(
      {
        default: async (orca) => {
          stripCtrl = new BotWorldWorkerController(orca, stripClient, { nowMs: () => nowMs });
          await stripCtrl.init({ disableAutoLoop: true });
          await stripCtrl.runPollTick(true);
        },
        deactivate: async () => stripCtrl.dispose(),
      },
      { host: stripHost }
    );
    const strippedPayload = await stripWorker.request('botWorld.getState');
    assert.ok(
      new TextEncoder().encode(JSON.stringify(strippedPayload)).byteLength <= MAX_IPC_PAYLOAD_BYTES
    );
    assert.equal(strippedPayload.sessionMetrics, undefined);
    await stripWorker.deactivate();

    // 8a. capability_denied / not_permitted stops further listSessions retries
    const deniedRetryHost = mockHost({
      results: {
        'agent.listSessions': () => {
          throw hostError('capability_denied', 'Denied');
        },
      },
    });
    let deniedRetryCtrl!: BotWorldWorkerController;
    const deniedRetryWorker = await mountWorker(
      {
        default: async (orca) => {
          deniedRetryCtrl = new BotWorldWorkerController(orca, baseClient, { nowMs: () => nowMs });
          await deniedRetryCtrl.init({ disableAutoLoop: true });
          await deniedRetryCtrl.runPollTick(true);
        },
        deactivate: async () => deniedRetryCtrl.dispose(),
      },
      { host: deniedRetryHost }
    );
    assert.equal(deniedRetryHost.callsOf('agent.listSessions').length, 1);
    nowMs += 120_000;
    await deniedRetryCtrl.runPollTick(true);
    assert.equal(deniedRetryHost.callsOf('agent.listSessions').length, 1);
    await deniedRetryWorker.deactivate();

    // 8b. Early refresh once snapshot.bots becomes non-empty after an empty-bot fetch
    let returnBots = false;
    const earlyHost = mockHost({
      results: {
        'agent.listSessions': () => ({
          sessions: [
            {
              sessionId: 's-early',
              agent: 'claude',
              title: 'Early session',
              workspaceId: 'wt-local-1',
              hostId: 'local',
              branch: 'main',
              createdAt: nowMs - 1000,
              updatedAt: nowMs - 500,
              messageCount: 3,
              totalTokens: 700,
              running: true,
            },
          ],
          truncated: false,
        }),
      },
    });
    const earlyClient: OrcaClient = {
      ...baseClient,
      botList: async () => ({
        ok: true,
        result: {
          bots: returnBots
            ? [{ id: 'bot-local', name: 'Ops Lead', agent: 'claude', paused: false }]
            : [],
        },
      }),
      worktreePs: async () =>
        returnBots ? baseClient.worktreePs() : { ok: true, result: { worktrees: [] } },
    };
    let earlyCtrl!: BotWorldWorkerController;
    const earlyWorker = await mountWorker(
      {
        default: async (orca) => {
          earlyCtrl = new BotWorldWorkerController(orca, earlyClient, { nowMs: () => nowMs });
          await earlyCtrl.init({ disableAutoLoop: true });
          await earlyCtrl.runPollTick(true);
        },
        deactivate: async () => earlyCtrl.dispose(),
      },
      { host: earlyHost }
    );
    assert.equal(earlyHost.callsOf('agent.listSessions').length, 1);
    const emptyBotsState = await earlyWorker.request('botWorld.getState');
    assert.deepEqual(emptyBotsState.sessionMetrics?.byBot, {});

    returnBots = true;
    nowMs += 5_000; // within 60s cooldown, yet bots just arrived!
    await earlyCtrl.runPollTick(true);
    assert.equal(earlyHost.callsOf('agent.listSessions').length, 2);
    const populatedState = await earlyWorker.request('botWorld.getState');
    assert.equal(populatedState.sessionMetrics?.byBot['bot-local']?.tokens24h, 700);
    await earlyWorker.deactivate();

    // Even if byBot stays {} after bots arrive, a 3rd poll within 60s cooldown must NOT re-call agent.listSessions
    let noMatchBots = false;
    const noMatchHost = mockHost({
      results: {
        'agent.listSessions': () => ({
          sessions: [
            {
              sessionId: 's-nomatch',
              agent: 'claude',
              title: 'Unmatched workspace session',
              workspaceId: 'wt-other-unrelated',
              hostId: 'local',
              branch: 'main',
              createdAt: nowMs - 1000,
              updatedAt: nowMs - 500,
              messageCount: 2,
              totalTokens: 300,
              running: false,
            },
          ],
          truncated: false,
        }),
      },
    });
    const noMatchClient: OrcaClient = {
      ...baseClient,
      botList: async () => ({
        ok: true,
        result: {
          bots: noMatchBots
            ? [{ id: 'bot-local', name: 'Ops Lead', agent: 'claude', paused: false }]
            : [],
        },
      }),
      worktreePs: async () =>
        noMatchBots ? baseClient.worktreePs() : { ok: true, result: { worktrees: [] } },
    };
    let noMatchCtrl!: BotWorldWorkerController;
    const noMatchWorker = await mountWorker(
      {
        default: async (orca) => {
          noMatchCtrl = new BotWorldWorkerController(orca, noMatchClient, { nowMs: () => nowMs });
          await noMatchCtrl.init({ disableAutoLoop: true });
          await noMatchCtrl.runPollTick(true);
        },
        deactivate: async () => noMatchCtrl.dispose(),
      },
      { host: noMatchHost }
    );
    assert.equal(noMatchHost.callsOf('agent.listSessions').length, 1);
    noMatchBots = true;
    nowMs += 5_000;
    await noMatchCtrl.runPollTick(true);
    assert.equal(noMatchHost.callsOf('agent.listSessions').length, 2);
    const stillEmptyByBot = await noMatchWorker.request('botWorld.getState');
    assert.deepEqual(stillEmptyByBot.sessionMetrics?.byBot, {});

    nowMs += 5_000; // still well within 60s cooldown
    await noMatchCtrl.runPollTick(true);
    assert.equal(noMatchHost.callsOf('agent.listSessions').length, 2);
    await noMatchWorker.deactivate();

    // 9. Unknown agent key collapses to 'other'
    assert.equal(normalizeSafeAgentKey('custom-internal-agent-xyz'), 'other');
    assert.equal(normalizeSafeAgentKey(''), 'other');
    assert.equal(normalizeSafeAgentKey(null), 'other');
    assert.equal(normalizeSafeAgentKey('mimo-code'), 'mimo-code');
    assert.equal(normalizeSafeAgentKey('dsh'), 'dsh');
    assert.equal(normalizeSafeAgentKey('jcode'), 'jcode');

    // 10. CRLF-converted panel/main.ts and editor/main.ts match paired-machines regex checks
    for (const page of ['panel/main.ts', 'editor/main.ts']) {
      const crlf = fs.readFileSync(path.resolve(page), 'utf8').replace(/\r?\n/g, '\r\n');
      const normalized = crlf.replace(/\r\n/g, '\n');
      assert.match(normalized, /diffSnapshots\(\s*localSnapshot\(/, page);
      assert.match(normalized, /buildOfficeReport\(state\.payload\.events, localSnapshot\(/, page);
      const toolbars = normalized.match(/(?<=\n)  const botCount = .*;\n  syncToolbarChrome\(/g) ?? [];
      assert.ok(toolbars.length > 0, page);
      for (const toolbar of toolbars) assert.match(toolbar, /localSnapshot\(snap\)/, page);
    }
  });
});
