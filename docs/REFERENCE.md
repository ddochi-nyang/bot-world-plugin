[English README](../README.md) · [한국어 README](../README.ko.md) · [中文 README](../README.zh-CN.md) · **Full Reference**

# Bot World Technical Reference (`v1.3.0`)

Complete reference for plugin settings, keyboard shortcuts, Bot RPG mechanics, security architecture, verification commands, and release history.

---

## Complete Settings Reference

### Manifest Settings (`orca-plugin.json`)

| Key | Type | Values / Range | Default | Description |
| --- | --- | --- | --- | --- |
| `defaultTheme` | `string` | `startup_office`, `corporate_office`, `cozy_cafe`, `cyber_ops` | `startup_office` | Default office canvas theme (`Startup Office`, `Corporate Office`, `Cozy Cafe`, or `Cyber Ops`). |
| `redactMode` | `boolean` | `true` / `false` | `false` | Hide sensitive task titles, tool names, message bodies, and event summaries. |
| `pollIntervalSec` | `integer` | `2` – `60` | `5` | Default status polling interval in seconds. |
| `language` | `string` | `auto`, `en`, `ko`, `zh` | `auto` | Display language (`auto` follows Orca UI locale). |
| `atmosphereMode` | `string` | `auto`, `day`, `sunset`, `night` | `auto` | Time-of-day lighting (`auto` follows live or replay timestamp; `day` 07:00–16:59, `sunset` 17:00–19:59, `night` 20:00–06:59). |
| `weatherMode` | `string` | `auto`, `clear`, `rain`, `snow`, `starlight` | `auto` | Ambient weather effect (`auto` matches active theme and time of day). |
| `viewMode` | `string` | `office`, `pet`, `broadcast` | `office` | Default visualization mode (`Isometric Office`, `Pocket Pet Terrarium`, or `Broadcast Chroma Bar`). |
| `allowQuickSend` | `boolean` | `true` / `false` | `false` | Opt-in: allow sending messages and 1-click `Needs You` decision replies to Orca bots via direct agent send or chat-open + clipboard fallback (disabled by default for read-only safety). |
| `desktopNotifications` | `boolean` | `true` / `false` | `false` | Opt-in: OS desktop alerts when a bot enters `Needs You`, `Error`, or `Stuck Watchdog` state (disabled by default; Redact-safe). |
| `stuckThresholdMin` | `integer` | `0` – `180` | `15` | Minutes without status, task, or tool change before flagging a `Working` bot or active sub-worker as stuck (`0` disables watchdog). |
| `bossRaidMode` | `string` | `auto`, `off` | `auto` | Enable automatic office Boss Raid encounters and canvas rendering (`off` suppresses boss raid spawning and rendering). |
| `showPairedMachines` | `boolean` | `true` / `false` | `true` | Show bots that run on paired machines, each with a badge naming its machine (`false` shows this machine's bots only). |

### Workspace & UI Preferences

- **`soundMode`** (`off` | `chimes` | `ambient`, default `off`): Toggled via `M` or the toolbar button and persisted locally in `botWorld.prefs`. Only synthesizes Web Audio cues after an explicit user gesture.
- **`broadcastChroma`** (`green` | `blue` | `black` | `charcoal`, default `green`): Chroma-key backdrop color for the Broadcast Chroma Bar (`B`), kept in view session memory (not persisted).
- **`.botworld` Document Fields**: Custom board files store view preferences only (`themeId`, `atmosphereMode`, `weatherMode`, `redactMode`, `selectedBotId`, `botAppearances`, `customDeskPositions`, `zones`, `showZones`) and never persist sensitive task text.
- **24h Replay Timeline**: Automatically records sanitized snapshots into `botWorld.timeline` for 24h scrubbing (`1x`, `2x`, `5x`, `10x`) and 10-second Daily Timelapse playback.

---

## Complete Keyboard Shortcuts

All shortcuts work outside text inputs in both the Sidebar Panel and `.botworld` Office Board (`Space` applies to `.botworld` Replay; `WASD` / `Arrow` keys apply while Owner Avatar Roaming is active).

| Key | Action | Scope |
| --- | --- | --- |
| `T` | Cycle office theme (`Startup Office` → `Corporate Office` → `Cozy Cafe` → `Cyber Ops`) | Panel & `.botworld` |
| `A` | Cycle atmosphere (`Auto` → `Day` → `Sunset` → `Night`) | Panel & `.botworld` |
| `W` | Cycle weather (`Auto` → `Clear` → `Rain` → `Snow` → `Starlight`) | Panel & `.botworld` |
| `M` | Cycle sound mode (`Off` → `Chimes` → `Ambient`) | Panel & `.botworld` |
| `G` | Toggle visualization mode (`Office` ↔ `Pocket Pet Terrarium`) | Panel & `.botworld` |
| `B` | Toggle Broadcast Chroma-Key Pet Bar (`ON` / `OFF`) | Panel & `.botworld` |
| `U` | Open / close Creator Studio | Panel & `.botworld` |
| `X` | Toggle Boss Raid & Pomodoro Co-op | Panel & `.botworld` |
| `Y` | Toggle Git History Theater | Panel & `.botworld` |
| `V` | Toggle Owner Avatar Roaming (`ON` / `OFF`) | Panel & `.botworld` |
| `WASD` / `Arrow` / Double-click | Walk Owner Avatar across the office floor (when Roaming is `ON`) | Stage Canvas |
| `H` | High-Five nearby bot (`+8 XP`, 3s cooldown) | Panel & `.botworld` |
| `K` | Hand Coffee to nearby bot (`+10 XP`, 3s cooldown) | Panel & `.botworld` |
| `N` | Focus urgent (`Needs You` / `Error`) or active bot (Focus Spotlight) | Panel & `.botworld` |
| `F` | Toggle Follow Cam on selected bot | Panel & `.botworld` |
| `0` | Reset camera zoom & pan | Panel & `.botworld` |
| `/` | Focus bot search input | Panel & `.botworld` |
| `C` | Toggle 24h collaboration network overlay | Panel & `.botworld` |
| `Z` | Toggle `.botworld` Team Zones floor overlay | Panel & `.botworld` |
| `P` | Save 1-click PNG Photo Card snapshot | Panel & `.botworld` |
| `I` | Open / close 24h Office Digest Report | Panel & `.botworld` |
| `R` | Toggle Redact Mode (`ON` / `OFF`) | Panel & `.botworld` |
| `L` | Switch display language (`EN` / `한국어` / `中文`) | Panel & `.botworld` |
| `D` | Toggle Demo Office (`ON` / `OFF`) | Panel & `.botworld` |
| `Space` | Play / pause 24h timeline replay | `.botworld` Editor |
| `Esc` | Close modal, release Follow Cam, clear search/filter, or clear selection | Panel & `.botworld` |
| `?` | Show / hide Keyboard Shortcuts modal | Panel & `.botworld` |

---

## Bot RPG & Owner Roaming Mechanics

### Level Progression & Titles

| Level | XP Floor | English Title | 한국어 칭호 | 简体中文称号 |
| :---: | :---: | :--- | :--- | :--- |
| `Lv.1` | `0` | Intern | 인턴 | 实习生 |
| `Lv.2` | `40` | Junior | 주니어 | 初级 |
| `Lv.3` | `100` | Engineer | 엔지니어 | 工程师 |
| `Lv.4` | `190` | Senior | 시니어 | 高级 |
| `Lv.5` | `320` | Staff | 스태프 | 专家 |
| `Lv.6+` | `500` (`+250` per level above Lv.6) | Archmage | 아크메이지 | 大法师 |

### XP Sources & Desk Props

- **Interactive Actions** (`RPG_ACTION_XP`, 3-second per-bot/action cooldown): `headpat` (`+5 XP`), `toy` (`+5 XP`), `high_five` (`+8 XP`), `coffee` (`+10 XP`).
- **Automated Work Events** (deduplicated per event ID): task/worker/automation completions (`+25 XP`), sub-worker starts & bot messages (`+10 XP`), working state ticks (`+5 XP`).
- **6 Unlockable Pixel Desk Props**: `🦆` Rubber Duck (`Lv.1`), `🪴` Mini Plant (`Lv.2`), `⌨️` Mech Keyboard (`Lv.3`), `🖥️` Dual Monitor (`Lv.4`), `🐱` Cat Plush (`Lv.5`), `🏆` Gold Trophy (`Lv.6`).

---

## Boss Raid, Git History Theater & Worker RPCs

- **Boss Raid & Pomodoro Co-op (`X`)**: `shared/boss-raid.ts` spawns 4 Canvas 2D pixel bosses (`error_blob`, `stall_golem`, `ci_wyvern`, `sprint_titan`) from live errors, stuck/`Needs You` bottlenecks, busy sprints (`workingBots + activeWorkers >= 4`), or Pomodoro Co-op (`15m` / `25m` / `50m`) sprints. Bot events fire attack beams and owner clicks strike the boss; Practice Boss spawns stay isolated in memory (non-persisted in `storage:own`); sound cues (`raid_spawn`, `raid_hit`, `raid_victory`) synthesize via Web Audio only when `soundMode` is not `off`; non-PII integer stats persist in `botWorld.raid.v1` and roll into the 24h Digest (`I`).
- **Git History Theater (`Y`)**: `shared/git-theater.ts` & `src/git-history.ts` play a 30-second (`THEATER_DURATION_SECS`) commit timelapse (`0.5x`, `1x`, `2x`, `4x` speeds + scrubber) over local workspace repositories (`7` / `14` / `30` days, `10–120` commits, default `60`) or a 24-commit Demo reel with zero `git` calls. Mutually exclusive with Boss Raid, 24h timeline replay, Pocket Pet, Broadcast Bar, and modals.
- **Worker RPCs (`src/protocol.ts`)**:
  - **State & Preferences**: `botWorld.getState`, `botWorld.refresh`, `botWorld.setUiActive`, `botWorld.setTheme`, `botWorld.setAtmosphereMode`, `botWorld.setWeatherMode`, `botWorld.setSoundMode`, `botWorld.setViewMode`, `botWorld.setRedactMode`, `botWorld.setBotAppearance`, `botWorld.setLanguage`.
  - **Opt-In Quick Send, Needs You & Teleport**: `botWorld.sendQuickMessage`, `botWorld.replyNeedsOwnerItem`, `botWorld.focusTerminal`, `botWorld.openWorkspace`.
  - **Bot RPG & Creator Studio**: `botWorld.awardRpgXp`, `botWorld.equipDeskProp`, `botWorld.getCreatorAssets`, `botWorld.setCustomAvatar`, `botWorld.setCustomBackground`, `botWorld.importCreatorPack`, `botWorld.resetCustomAssets`.
  - **Boss Raid & Git History Theater**: `botWorld.getRaidStats`, `botWorld.recordRaidOutcome`, `botWorld.listGitRepos`, `botWorld.getGitHistoryReel`.
  - **Panel Push Event**: `botWorld.stateUpdated`.

---

## Security & Permissions

Bot World is built as a **read-only-by-default**, zero-egress plugin with strict opt-in write and alert boundaries.

### Declared Capabilities (`orca-plugin.json`)

| Capability | Purpose & Strict Scope |
| --- | --- |
| `storage:own` | Persists `botWorld.prefs`, `botWorld.timeline`, `botWorld.weeklyTrend`, `botWorld.rpg.v1`, `botWorld.creator.v1`, and `botWorld.raid.v1` locally inside plugin storage. |
| `settings:own` | Reads and reacts to user-configured plugin settings in Orca. |
| `agent:read` | Reads live bot, chat, worktree, orchestration, and automation snapshots. |
| `workspace:write` | Used exclusively for 1-click teleport (`terminal.focus` and `workspace.open`) on `↗ Terminal` / `↗ Workspace` clicks and Quick Send / Needs You fallback focus — never writes files or workspace config. |
| `notifications:show` | Used exclusively for opt-in OS notifications (`desktopNotifications: false` by default) when a bot enters `Needs You`, `Error`, or `Stuck Watchdog`. |
| `history:read` | Reads `agent.listSessions` (with a 60-second cooldown cache) to aggregate strictly de-identified 24h/7d session, message, and token integers — never stores or forwards `sessionId`, `title`, `branch`, or paths; collapses unknown agents outside the 26-agent whitelist to `'other'`; stops retrying on `capability_denied`/`not_permitted`; keeps payloads `< 2 KiB` with `truncated` indication; and supports an early refresh once `snapshot.bots` becomes non-empty after an empty-bot initial fetch. |

> **Upgrade note (`v1.2.0` → `v1.3.0`)**: Because `v1.3.0` adds `history:read` and the observe-only `agent.tool.after` hook, Orca prompts users for a one-time permission re-approval upon upgrading from `v1.2.0`.

### Observe-Only Hooks & Native Export APIs

- **`agent.tool.after` (`contributes.hooks`)**: Registered synchronously as an observe-only hook (no `onError`, zero blocking). Ignores `event.input` and `event.output` completely, maps `event.tool` strictly to coarse category labels (`read`, `edit`, `bash`, `search`, `test`, `web`, `git`, `mcp`, `tool`) for matched local bots or active sub-workers (15s TTL, `MAX_TOOL_ACTIVITY_ENTRIES = 64`), clears cleanly on rebaseline and bot deletion, and displays safe category badges in both normal and Redact Mode (`en` / `ko` / `zh`).
- **Native Save Dialog (`orca.files.saveAs`)**: `shared/file-export.ts` (`saveFileWithFallback`) sanitizes filenames with `sanitizeExportFilename` (stripping path separators, `..`, control chars, Windows reserved characters/device names, capping to 120 chars with surrogate-pair-safe truncation), uses Orca's native save dialog on user-gesture exports for PNG Photo Cards (`P`), Creator Studio `.botworld-pack.json` packs (`U`), and 24h Digest / Standup `.md` reports (`I`), keeps user cancellations silent without `<a download>` fallback, shows error toasts only on actual save failures, and falls back to `<a download>` only when `files.saveAs` is unavailable or unsupported.

### Runtime & Storage Guards

- **Zero External Network (`connect-src 'none'`)**: Both `panel/index.html` and `editor/index.html` enforce `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none';`, and the `.botworld` editor runs with `"frame": "isolated"`.
- **XSS-Safe DOM**: Renders UI solely via `textContent` and `createTextNode` (`shared/dom.ts`), with zero `innerHTML` or `eval`.
- **CLI Subcommand Allowlist & Safe Spawn**: Read-only polling runs via `execFile(..., { shell: false })` (with `windowsHide: true` on `win32`) using `TRUSTED_ORCA_PATHS` and symlink/ownership checks on macOS/Linux, fixed `%LOCALAPPDATA%`/`%ProgramFiles%` CLI `orca.exe` discovery (`verifyTrustedWindowsBinaryPath` rejecting `PATH`/env execution paths, non-`.exe` scripts, UNC/`..`, symlinks, and NTFS junctions) on Windows, `buildMinimalSafeEnv()` (case-insensitive minimal Windows allowlist such as `APPDATA`/`SystemRoot` with `ORCA_*` blocked and `PATH` sanitized), and `assertAllowedSubcommand()` permitting only:
  - `status --json`
  - `bot list --json`, `bot chats --bot <name> --all --json`, `bot item list --bot <name> [--all] --json`
  - `worktree ps --since <dur> --json`
  - `orchestration inbox --limit <n> --full --json`, `orchestration worker-list --limit <n> [--cursor <c>] --full --json`, `orchestration run-list --full --json`
  - `automations list --json`, `automations runs --json`
- **Paired Machines (`showPairedMachines`)**: `src/paired-machines.ts` reads them from the `bot list --json` output above, so no other command runs for them, and `applyWorktreePs` skips remote `worktree ps` rows whose `hostId` starts with `runtime:`. Orca does not report what their bots are doing, so they show as `Remote / unknown` and stay out of messages, notifications, XP, badges, collaboration links, reports, the stored timeline, and the bot counts in the toolbar, status bar, and photo card. Up to 64 of them on up to 8 machines are shown; when there are more, each machine gets an equal share. **Redact Mode** shows machine names as `Machine #N` / `기기 #N` / `设备 #N`, invisible/bidi control characters and blank Braille (`U+2800`) names are stripped, and Orca's own ids for the machines never reach the UI or storage.
  - `bots[].server` and `unreachable[]` are servers this machine is paired to. One that does not answer keeps its last known bots on stage, greyed out, until it answers again or is unpaired.
  - `clients[]` are machines paired to this one. Orca lists them only while they are connected, so a machine that disconnects leaves the stage together with its bots, and comes back when it reconnects.
  - A slow or failing `bot list` does not hold up polling. After two failures in a row, all paired machines are greyed out until a call works again. This machine's own bots do not depend on it, because `worktree ps` names them on every tick. A restart of Orca clears the paired machines until the new runtime has listed them.
- **Opt-In Quick Send, Decision Replies, Notifications & Watchdog**:
  - `allowQuickSend` (`false` by default): When enabled, `sendQuickBotMessage` (`buildQuickSendArgs`) and `botWorld.replyNeedsOwnerItem` (`buildItemReplyArgs` → `replyNeedsOwnerItem`) resolve target sessions (`item.chatId` → `bot.homeChatId` → `bot.terminalHandle`) and dispatch via `orca agent send --id <orca_session_id:...> --text=<value> --json` (using `--text=` to prevent flag injection). When no active chat session is reachable, `deliverWithFallback` attempts `orca bot chats open <chatId> --bot <name> --focus --json` (`buildOpenBotChatArgs` → `openBotChat`) and `workspace:write` (`terminal.focus` / `workspace.open`) focus, then returns `deliveryMode: 'fallback_chat_copy'` for clipboard copy + localized toast guidance. Inputs validate bot/item ownership, reject control characters, enforce `1–500` character limits, apply a 2-second per-bot cooldown, normalize/scrub errors via `normalizeDeliveryFailureCode` + `scrubAll()`, and stay strictly separated from `assertAllowedSubcommand()`.
  - `desktopNotifications` (`false` by default): Skips initial sync bursts, applies a 60-second per-bot/kind cooldown for `Needs You` / `Error` and a 15-minute cooldown (`STUCK_NOTIFY_COOLDOWN_MS`) for `Stuck` alerts, truncates title/body lengths, and masks names/prompts/tasks/tools/errors with `scrubAll()` and **Redact Mode** aliases (`Bot #N` / `봇 #N`).
  - `StuckWatchdogTracker` (`stuckThresholdMin`, default `15`, `0` disables): Monitors `Working` bots and active sub-workers strictly in memory (capped at `MAX_TRACKED_WATCHDOG_ENTRIES = 256` per map), suppresses evaluation when disconnected/offline (`!snapshot.runtime.connected`) or during timeline replay, enforces the 15-minute notification cooldown (`STUCK_NOTIFY_COOLDOWN_MS`), and applies `scrubAll()` plus **Redact Mode** masking (`Bot #N` / `봇 #N`, hiding `lastTaskTitle` and `lastTool`).
- **Read-Only Git History Theater**:
  - `botWorld.listGitRepos` / `botWorld.getGitHistoryReel` assign opaque `repo_<N>` IDs (`^repo_\d+$`, never exposing raw filesystem paths to UI), validate keys via `ALLOWED_RPC_INPUT_KEYS`, run `git` via `execFile(..., { shell: false })` with `buildMinimalGitEnv()` (`GIT_TERMINAL_PROMPT=0`), and enforce `assertAllowedGitArgs()` (`rev-parse --is-inside-work-tree`, `rev-parse --abbrev-ref HEAD`, and `log --no-color --date=unix --numstat --max-count=<10..120> --since=<7|14|30>.days --pretty=format:...` with `%ae`/`%ce`/`%aE`/`%cE` blocked). Raw stderr is collapsed via `summarizeGitFailure()`, history reels remain non-persisted and capped within `MAX_IPC_PAYLOAD_BYTES`, and Redact Mode masks labels to `Repo #N` / `저장소 #N`, `Author #N` / `작성자 #N`, `Area #N` / `영역 #N`, and `branch`/`브랜치`.
- **PII-Free Local Schemas & Secret Scrubbing**:
  - `scrubAll()` masks AWS access keys, Slack/GitHub/Bearer/API tokens, webhook URLs, PEM private key blocks, email addresses, payment card numbers, and 12-digit AWS account IDs before storage or rendering.
  - `botWorld.weeklyTrend` stores daily integer rollups only (`date`, `events`, `tasksDone`, `workerRuns`, `collaborations`).
  - `botWorld.rpg.v1` stores numeric counters and `equippedProp` IDs only (capped at `MAX_RPG_PROFILES = 256`, zero task text or PII).
  - `botWorld.raid.v1` stores non-PII integer counters only (`version`, `raidsCleared`, `pomodorosCompleted`, `totalFocusMinutes`, `totalDamage`, `currentStreak`, `bestStreak`, `updatedAtMs`).
  - `botWorld.creator.v1` stores user-uploaded custom avatars and office backgrounds via canvas-reencoded raster PNG/JPEG only (raw uploads capped at `4 MiB`; SVG, HTML, and non-raster payloads blocked; avatars cropped/re-encoded to `128×128` or `96×96` PNG `<= 120 KiB` up to `24` entries; backgrounds scaled up to `1600×1000` JPEG `<= 450 KiB`; stored payload capped at `900 KiB`; `.botworld-pack.json` export/import capped at `1,200 KiB` with `slot-N` keys, path stripping, and `scrubAll()` on pack names for zero PII).
  - **Redact Mode (`R`)** masks bot names as `Bot #N` / `봇 #N` across Pet mode, Broadcast mode, Quick Send, sidebar quick pills, filters, hover HUD, 24h Digest & Markdown export, and OS desktop notifications, while scrubbing secrets (`scrubAll()`) on stage labels/detail headers and masking all task titles, tool badges, and Team Zones (`Zone #N` / `구역 #N`).

---

## Verification Commands

Run the official Orca plugin verification gates from the repository root:

```sh
orca plugin validate . --json
orca plugin check . --json
orca plugin test . --json
```

For headless environments without the Orca desktop binary (such as read-only GitHub Actions CI across Linux and Windows), run the standalone Node.js 22 verification suite (`scripts/ci-check.mjs` runs manifest validation, static security scan, and Node 22 unit tests via `stripTypeScriptTypes`, while full TypeScript type checking and frame bundle load verification run via `orca plugin validate` and `orca plugin check`):

```sh
node scripts/ci-check.mjs
```

---

## Release History (`v0.1.0` → `v1.3.0`)

- **`v1.3.0`**: **Orca 1.4.248+ APIs (`agent.tool.after`, `history:read`, `files.saveAs`) & Read-Only Cross-Platform CI** —
  - **Observe-only `agent.tool.after` hook**: Added synchronous zero-delay tool activity classification (`src/tool-activity.ts`) mapping `event.tool` strictly to coarse categories (`read`, `edit`, `bash`, `search`, `test`, `web`, `git`, `mcp`, `tool`) with 15s TTL, `MAX_TOOL_ACTIVITY_ENTRIES = 64` cap, zero `input`/`output` access, `rebaselineSeq` + bot-deletion cleanup in `src/poller.ts` / `src/worker.ts`, Redact-safe localization (`en`/`ko`/`zh`), and local-only isolation.
  - **`history:read` (`agent.listSessions`) session & token digest**: Added 60s-cooldown de-identified aggregation (`src/session-metrics.ts`) for 24h/7d session, message, and token totals plus by-agent (26-agent whitelist with `'other'` fallback) and by-local-bot breakdown, keeping `sessionMetrics` `< 2 KiB`, disabling retries on `capability_denied`/`not_permitted`, supporting one-time early refresh after an empty-bot start, and surfacing `truncated: true` notices and Redact aliases in `shared/office-report.ts`.
  - **Native `orca.files.saveAs` export**: Added shared `saveFileWithFallback` and `sanitizeExportFilename` (`shared/file-export.ts`, UTF-16 surrogate-pair-safe 120-char cap) across PNG Photo Cards (`shared/photo-card.ts`), Creator Studio `.botworld-pack.json` packs (`shared/creator-studio.ts`), and 24h Digest / Standup `.md` (`Save .md`) with silent cancellation and failure toast feedback (`en`/`ko`/`zh`).
  - **Read-only GitHub Actions CI & Windows line-ending support**: Added `.github/workflows/ci.yml` (`ubuntu-latest` + `windows-latest`, Node 22, `permissions: contents: read`, SHA-pinned `actions/checkout` and `actions/setup-node`, `timeout-minutes: 10`), standalone `scripts/ci-check.mjs` + `scripts/ts-loader.mjs` + `scripts/orca-testing-shim.mjs`, and `.gitattributes` LF normalization.

- **`v1.2.0`**: **Paired Machines Multi-Host Display (`#7`), Simplified Chinese UI (`#4`) & Chinese README (`#3`), plus Post-Merge Hardening** — added `showPairedMachines` (default `true`) displaying paired server/client bots with colored machine badges (`Remote / unknown`), offline server retention, strict local-only isolation (excluding paired bots from Quick Send/Needs You/XP/events/reports/timeline), and Redact Mode `Machine #N` / `기기 #N` / `设备 #N` masking; added full Simplified Chinese (`zh`) UI localization (`language`: `auto`/`en`/`ko`/`zh`) and `README.zh-CN.md`; and hardened polling/UI edge cases:
  - Preserved newer `worktree ps` local `botOrder`, names, and unpaused states when an older `bot list` resolves late (avoiding transient disappearance and fake `BotPaused` events).
  - Locked `QuickSendBar` submission whenever a composed draft's target local bot disappears (including through 0-bot gaps, consecutive deletions, and remote/invalid selections) until explicit local target confirmation (`confirmTargetSelection`) or clearing the draft.
  - Added a 2-consecutive-miss deletion guard for `worktree ps`, clean removal when the last local bot is deleted and confirmed by empty `bot list`, residual `removeBot` cleanup (`namedByPs`, `polledBots`, `ownerBotName`-matched items, `chatIndex`, `runBotIndex`), immediate empty-office `initialSyncComplete`, and `hasValidEnvelopeResult` guards against non-ok/null envelopes.
  - Tightened `INVISIBLE_CHAR_RE` (preserving emoji/keycap sequences while stripping stray `[\ufe00-\ufe0d]` and blank `U+2800`), made `freeBotId` truncation codepoint-safe across surrogate boundaries, and skipped remote `worktree ps` rows (`hostId: "runtime:..."`).

- **`v1.1.1`**: **Windows Offline Support & Patch Release (`#2`)** — added `win32` trusted `orca.exe` discovery and verification over fixed `%LOCALAPPDATA%` / `%ProgramFiles%` / `%ProgramW6432%` / `%USERPROFILE%` CLI paths (rejecting `PATH`/env execution overrides, non-`.exe` scripts, UNC/`..`, symlinks, and NTFS junctions, with `shell: false` and `windowsHide: true`), case-insensitive `buildMinimalSafeEnv()` Windows allowlist (`APPDATA`, `SystemRoot`, sanitized `PATH`, `ORCA_*` blocked), optional DI hooks for cross-platform `win32` regression testing, CRLF normalization in UI source assertions, and narrow Windows timer stabilization.

- **`v1.1.0`**: **Boss Raid & Pomodoro Co-op** (`X`, `bossRaidMode`: 4 pixel bosses, `15m`/`25m`/`50m` Pomodoro sprints, bot event attacks & owner clicks, isolated Practice Boss, Web Audio raid cues, `botWorld.raid.v1` non-PII stats, 24h Digest integration); **Git History Theater** (`Y`: 30s commit timelapse via opaque `repoId` + read-only `git log --numstat` with `shell: false` and zero emails, 24-commit Demo reel, `0.5x`/`1x`/`2x`/`4x` playback & scrubber, Redact masking, mutual exclusion); and **Quick Send & Needs You 1-Click Delivery Fix (`#1`)** (direct `orca agent send --id orca_session_id:<id> --text=<value> --json` replacing terminal-dependent `orca orchestration send`, plus automatic `orca bot chats open --focus` / `workspace:write` focus & clipboard copy fallback).
- **`v1.0.0`**: Zero-layout-shift fixed-size toolbar (2-row 440px panel · single-row 1280px editor) & performance engine (parallel CLI polling, unchanged-snapshot fingerprint IPC suppression, 12s inactive-UI backoff, `ResizeObserver`, `visibilitychange` pause, offscreen backdrop cache, `DPR <= 2`, 3-tier Pocket Pet throttling, JPEG backdrops); opt-in **Needs You 1-Click Decision Reply** (`buildItemReplyArgs` / `botWorld.replyNeedsOwnerItem`, `allowQuickSend` default `false`, instant in Demo); **Stuck Bot Watchdog** (`StuckWatchdogTracker`, `stuckThresholdMin` default `15`, desk `⏳` badge, detail banner, 15m-cooldown Redact-safe OS alerts); and 24h Digest (`I`) **Daily Standup Markdown Export**.
- **`v0.9.0`**: Creator Studio (`U`) for canvas-sanitized custom avatars, office backgrounds, and `.botworld-pack.json` sharing (`botWorld.creator.v1`); Broadcast Chroma-Key Pet Bar (`B`) with Green/Blue/Black/Charcoal keys & hover-reveal exit pill; universal native hover tooltips across every control; and Redact Mode (`R`) alias coverage across Pet/Broadcast/Quick Send/pills/filters/hover HUD/notifications.
- **`v0.8.0`**: Bot RPG XP/leveling (`Lv.1 Intern` → `Lv.6+ Archmage`) with 6 desk props, Owner Avatar Roaming (`V`, `H` High-Five, `K` Hand Coffee), idle watercooler banter, opt-in OS desktop notifications (`desktopNotifications`), and RPG growth in the 24h Digest.
- **`v0.7.0`**: Pocket Pet Terrarium mode (`G`) with headpats & toys (`☕`/`🎾`/`🍪`), 1-click Terminal/Workspace teleport (`↗ Terminal`/`↗ Workspace`), and opt-in Quick Send paper planes (`allowQuickSend`).
- **`v0.6.0`**: 1-click PNG Photo Card (`P`), 10-second Daily Timelapse, PII-free 7-Day Weekly Activity Trend, and `.botworld` Team Zones (`Z`).
- **`v0.5.0`**: Procedural Web Audio soundscape (`M`), ambient weather particles (`W`), and office micro-events (error beacons, completion milestones, huddle sparkles).
- **`v0.4.0`**: Smart Camera (`N`, `F`, `0`, zoom/pan), status filter chips & `/` search, 24h Collaboration Network overlay (`C`), and Daily MVP / Office Badges.
- **`v0.3.0`**: `Cozy Cafe` & `Cyber Ops` themes (`T`), drag-and-drop custom desk layouts, and 24h Daily Office Digest Report (`I`).
- **`v0.2.0`**: Living Office time-of-day atmosphere (`A`), curved paper-plane/envelope couriers, sub-worker door commutes, and keyboard shortcuts (`?`).
- **`v0.1.3`**: Read-only **Try Demo Office** onboarding mode (`D`) and animated showcase preview.
- **`v0.1.2`**: Generalized role-aware avatar matching and 15+ bot overflow seating grid.
- **`v0.1.1`**: Bilingual English / 한국어 UI (`L` and `language` setting).
- **`v0.1.0`**: Initial public release with Sidebar Panel, `.botworld` Office Board, Redact Mode (`R`), and 24h timeline replay.
