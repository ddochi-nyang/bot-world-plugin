[English](./README.md) · [한국어](./README.ko.md) · **中文** · [完整参考](./docs/REFERENCE.md)

# Bot World for Orca — 中文版

**将你的 Orca bots 和实时子工作者变成一个生动的等距办公室、口袋宠物生态缸、广播色度栏和本地 Bot RPG — 默认只读，零外部网络调用。**

![Version 1.3.0](https://img.shields.io/badge/version-1.3.0-2563eb) ![Orca >= 1.4.265](https://img.shields.io/badge/Orca-%3E%3D1.4.265-0f766e) ![License MIT](https://img.shields.io/badge/license-MIT-475569) ![Privacy First](https://img.shields.io/badge/privacy--first-zero%20external%20network-16a34a)

![Bot World live preview](assets/showcase/preview.gif)

*虚拟办公室、Boss Raid 与番茄钟协作 (`X`)、Git 历史剧场 (`Y`)、口袋宠物生态缸 (`G`)、广播色度栏 (`B`)、创作者工作室 (`U`)、Bot RPG (`V`/`H`/`K`)、快速发送与决策回复、卡住看门狗和 24 小时摘要 (`I`) — 全部在 Orca 内部本地运行。*

## 快速开始

1. **安装**：从 Orca 插件目录安装或本地加载：
   ```sh
   orca plugin install ddochi-nyang/bot-world-plugin
   ```
   ```sh
   git clone https://github.com/ddochi-nyang/bot-world-plugin.git && cd bot-world-plugin && orca plugin dev load .
   ```
2. **打开视图**：点击 Orca 状态栏中的 **Bot World**（侧边栏面板），或创建 **新文件 → 新 Bot World 看板 (`.botworld`)** 以获得全屏双栏舞台和 24 小时时间线。
3. **立即预览**：在空工作区点击 **试用演示办公室**（或工具栏中的 **Demo**），无需任何 CLI 写入即可测试实时动画、RPG 道具、口袋宠物玩具、广播色度栏和创作者工作室。
4. **从 `v1.2.0` 升级说明**：`v1.3.0` 新增了 `history:read` 权限与仅观察的 `agent.tool.after` 钩子，因此更新后 Orca 会提示用户进行一次性的权限重新确认。

## 功能亮点

- **生动的虚拟办公室**
  - 4 种主题（`Startup Office`、`Corporate Office`、`Cozy Cafe`、`Cyber Ops`），支持 `Auto`/`Day`/`Sunset`/`Night` 光照 (`A`) 和 `Rain`/`Snow`/`Starlight` 天气 (`W`)。
  - 零资源程序化 Web Audio 音景（`M`，默认关闭），支持拖拽自定义座位，以及半透明 `.botworld` 团队区域 (`Z`)。
- **Boss Raid 与番茄钟协作 (`X`)**
  - 4 个原创像素 Boss（`Error Blob`、`Stall Golem`、`CI Wyvern`、`Sprint Titan`），由实时威胁或**番茄钟协作**（`15m`/`25m`/`50m`）冲刺驱动。
  - Bot 事件攻击光束 + 主人点击，独立的非持久化练习 Boss，程序化 Web Audio 突袭提示音 (`M`)，非 PII 整数统计 (`botWorld.raid.v1`)，24 小时摘要汇总，以及 `bossRaidMode`（`auto`/`off`）。
- **Git 历史剧场 (`Y`)**
  - 通过不透明 `repoId` 查找和只读 `git log --numstat`（`shell: false`，零邮箱收集，非持久化）实现本地提交的 **30 秒延时回放**，另有零 `git` 调用的 24 条提交演示卷。
  - `0.5x`/`1x`/`2x`/`4x` 播放速度、拖动条、脱敏遮罩（`Repo #N`、`Author #N`、汇总错误），以及与 Boss Raid、24 小时回放、宠物、广播和模态框互斥的视图状态。
- **口袋宠物与快速发送**
  - 在侧边栏或 `.botworld` 看板中切换至口袋宠物生态缸 (`G`) — 抚摸 bot 触发爱心反应，或投掷 **☕ 咖啡 / 🎾 球 / 🍪 零食** 玩具。
  - 选择性启用 **快速发送**纸飞机从主人桌发出（`allowQuickSend`，默认 `false`），通过 `orca agent send --id orca_session_id:<id> --text=<value> --json` 投递（`item.chatId` → `homeChatId` → `terminalHandle`），自动执行 `orca bot chats open --focus` / `workspace:write` 聚焦 + 剪贴板复制回退，另有一键 **↗ 终端** 和 **↗ 工作区** 传送。
- **创作者工作室与广播栏**
  - 打开**创作者工作室** (`U`) 可拖拽自定义 bot 头像和办公室背景（canvas 净化的光栅 PNG/JPEG，阻止 SVG/HTML），并分享可移植的 `.botworld-pack.json` 资源包。
  - 切换至 OBS/直播**广播色度键宠物栏** (`B`)，支持绿/蓝/黑/炭色色度键、悬停显示的退出按钮，以及所有控件的通用原生悬停提示。
- **Bot RPG 与主人漫游**
  - 隐私安全的本地 XP 与升级系统（`Lv.1 Intern` → `Lv.6+ Archmage`）解锁 6 个像素桌面道具（`🦆`、`🪴`、`⌨️`、`🖥️`、`🐱`、`🏆`），直接显示在每个 bot 的桌面上。
  - 切换**主人头像漫游** (`V`)，使用 `WASD` / 方向键 / 画布双击行走，按 `H` **击掌**（`+8 XP`）或 `K` **递咖啡**（`+10 XP`），享受空闲时的饮水机闲聊。
- **零布局偏移工具栏与性能引擎**
  - 固定高度、固定宽度的工具栏（2 行 440px 面板 · 单行 1280px 编辑器，点击时 `0px` 偏移），以及轻量级 JPEG 办公室背景。
  - 并行 CLI 轮询，未变更快照指纹 IPC 抑制和 12 秒非活跃 UI 退避，配合 `ResizeObserver`、`visibilitychange` 暂停、离屏背景缓存、`DPR <= 2` 上限和三级口袋宠物节流。
- **命令与运维控制**
  - 选择性启用 **Needs You 一键决策回复**（`allowQuickSend` 默认 `false`，Demo 中即时生效）和**卡住 Bot 看门狗**（`stuckThresholdMin` 默认 `15` 分钟：桌面 `⏳` 徽章、详情横幅和 15 分钟冷却的脱敏安全系统通知）。
  - **仅观察实时工具活动徽章**（`agent.tool.after`）：绝不读取或存储 `input`/`output`，仅通过粗粒度类别白名单在本地 bot 和活跃子工作者上显示通用活动标签（脱敏安全，远程隔离）。
  - **Agent 会话与 Token 聚合（24h / 7d）**（`history:read` / `agent.listSessions`）与**保存 `.md`**：24 小时办公室摘要 (`I`) 新增去标识化汇总计数（零 `sessionId`/`title`/`branch`/路径保留、26 种 Agent 白名单外合并为 `'other'`、达 200 条上限时显示 `truncated` 提示），并在剪贴板复制旁新增原生 `.md` 导出。
- **原生保存对话框与只读 CI**
  - **PNG 照片卡片 (`P`)**、**创作者工作室 `.botworld-pack.json` (`U`)** 与 **办公室摘要/站会 `.md` (`I`)** 均通过 `sanitizeExportFilename` 清理文件名后调用 Orca 原生 `files.saveAs` 对话框，用户取消时静默返回（不触发 `<a download>` 回退），仅在真实保存失败时提示错误。
  - 由只读 GitHub Actions CI（`ubuntu-latest` + `windows-latest`、Node 22、`permissions: contents: read`、SHA 固定 Actions 与 `scripts/ci-check.mjs`）自动校验清单、静态安全与单元测试。
- **配对设备显示与多语言界面 (`en` / `ko` / `zh`)**
  - 在舞台、宠物模式与详情面板中展示配对服务器与客户端上运行的 bot（`showPairedMachines`，默认 `true`），附带设备徽章与 `远程 / 未知` 状态、离线服务器保留及严格的本地隔离（不参与快速发送/Needs You RPC、XP、徽章、协作网络、报告与本地时间线存储）。
  - 完整支持 **English**、**한국어** 与 **简体中文 (`zh`)** 界面（快捷键 `L` 或 `language` 设置，`auto` 自动跟随 Orca 语言）。
- **回放、摘要与隐私优先设计**
  - 拖动 24 小时快照、播放 **10 秒每日延时**、查看 **24 小时办公室摘要** (`I`)（含每日 MVP、Bot 成长和 **7 天周趋势**），或保存 **PNG 照片卡片** (`P`)。
  - 默认只读，一键**脱敏模式** (`R`)，严格 `connect-src 'none'` CSP 零外部网络，快速发送和 OS 桌面通知均为选择性启用。

## 展示

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/office-rpg-roam.jpg" alt="Bot World Owner Avatar Roaming, High-Five proximity HUD, and RPG desk props" />
      <br /><strong>主人漫游与 RPG 桌面道具</strong><br />
      <sub>在地板上行走 (<code>V</code>)，触发邻近 <code>H</code> 击掌 / <code>K</code> 递咖啡，解锁桌面道具。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/pet-terrarium.jpg" alt="Bot World Pocket Pet Terrarium mode with interactive toys and live animations" />
      <br /><strong>口袋宠物生态缸模式</strong><br />
      <sub>敲玻璃的 <code>Needs You</code> 宠物、抚摸和 ☕/🎾/🍪 玩具 (<code>G</code>)。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/broadcast-chroma.jpg" alt="Bot World Broadcast Chroma-Key Pet Bar with Green chroma background and hover-reveal toolbar" />
      <br /><strong>广播色度键宠物栏</strong><br />
      <sub>OBS 就绪的绿/蓝/黑/炭色色度栏，悬停显示的退出按钮 (<code>B</code>)。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/creator-studio.jpg" alt="Bot World Creator Studio modal for custom avatars, backgrounds, and .botworld-pack.json export" />
      <br /><strong>创作者工作室与资源包</strong><br />
      <sub>拖拽 canvas 净化的头像与背景，导出 <code>.botworld-pack.json</code> (<code>U</code>)。</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/office-quicksend.jpg" alt="Bot World opt-in Quick Send bar launching a golden paper-plane courier" />
      <br /><strong>选择性启用快速发送纸飞机</strong><br />
      <sub>从主人桌发出的金色纸飞机投递（实时模式中选择性启用，Demo 中激活）。</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/office-report.jpg" alt="Bot World 24h Office Digest modal with Bot Growth and Levels and 7-Day Weekly Trend" />
      <br /><strong>24 小时办公室摘要、Bot 成长与 7 天趋势</strong><br />
      <sub>KPI、每日 MVP 徽章、Bot 成长与等级、小时图表和 Markdown 导出 (<code>I</code>)。</sub>
    </td>
  </tr>
</table>

<details>
<summary>更多截图（10 个额外视图）</summary>

| 视图 | 预览 | 视图 | 预览 |
| :--- | :---: | :--- | :---: |
| **Startup Office** | ![Startup Office](assets/showcase/startup-office.jpg) | **Corporate Office** | ![Corporate Office](assets/showcase/corporate-office.jpg) |
| **Cyber Ops** | ![Cyber Ops](assets/showcase/cyber-ops.jpg) | **夜间氛围** | ![Night Office](assets/showcase/night-office.jpg) |
| **Cozy Cafe + 下雨 (`W`)** | ![Cozy Cafe Rain](assets/showcase/cozy-rain.jpg) | **RPG 等级与桌面道具** | ![RPG Detail Props](assets/showcase/rpg-detail-props.jpg) |
| **团队区域 (`Z`)** | ![Team Zones](assets/showcase/team-zones.jpg) | **脱敏与 24 小时回放 (`R`)** | ![Redact & Replay](assets/showcase/redact-replay.jpg) |
| **协作网络 (`C`)** | ![Collab Network](assets/showcase/command-collab.jpg) | **紧凑侧边栏面板** | ![Compact Sidebar Panel](assets/showcase/sidebar-panel.jpg) |

</details>

## 常用快捷键

| 按键 | 操作 | 按键 | 操作 |
| :---: | :--- | :---: | :--- |
| `G` | 切换 办公室 ↔ 口袋宠物 | `B` | 切换广播色度键宠物栏 |
| `X` | 切换 Boss Raid 与番茄钟协作 | `Y` | 切换 Git 历史剧场 |
| `U` | 打开/关闭创作者工作室 | `M` | 切换音效（`Off` / `Chimes` / `Ambient`） |
| `V` | 切换主人头像漫游（`WASD`/方向键） | `I` | 打开/关闭 24 小时办公室摘要 |
| `H` / `K` | 向附近的 bot 击掌/递咖啡 | `P` | 保存一键 PNG 照片卡片 |
| `T` | 循环 4 种办公室主题 | `R` | 切换脱敏模式（`ON` / `OFF`） |
| `W` | 循环天气（`Auto` / `Clear` / `Rain` / `Snow` / `Starlight`） | `?` | 打开所有键盘快捷键 |

查看 [完整快捷键、设置与安全参考](./docs/REFERENCE.md) 了解全部 20+ 快捷键、`.botworld` 选项和 RPG 表格。

## 安全与隐私摘要

- **只读与选择性写入**：CLI 轮询使用严格的 `assertAllowedSubcommand()` 白名单（`execFile`，`shell: false`，Windows 下启用 `windowsHide: true`）并忽略远程 `worktree ps` 的 `runtime:` 行，Git 历史剧场使用不透明 `repoId` 令牌配合 `assertAllowedGitArgs()`（`shell: false`，零邮箱占位符）。在 Windows 上仅信任固定 `%LOCALAPPDATA%`/`%ProgramFiles%` CLI 路径下的 `orca.exe`（拒绝 `PATH`/环境变量覆盖与符号链接/NTFS 联接点），且 `buildMinimalSafeEnv()` 仅传递最小 Windows 环境变量白名单并屏蔽 `ORCA_*`。`allowQuickSend`（快速发送与一键 `Needs You` 回复，通过 `orca agent send` 配合 `orca bot chats open` + 剪贴板回退，并在草稿撰写期间目标 bot 删除时锁定发送）和 `desktopNotifications`（`Needs You` / `Error` / `Stuck Watchdog`）均默认为 `false`，`workspace:write` 仅用于 `terminal.focus` / `workspace.open` 传送和回退聚焦。配对设备 bot 仅从 `bot list --json` 读取，在**脱敏模式**下遮蔽为 `设备 #N` 并清除不可见/双向控制字符，且不可用于快速发送、Needs You 或 XP RPC。
- **零外部网络**：隔离自定义编辑器框架（`frame: "isolated"`）配合 `connect-src 'none'`；所有音频、粒子、PNG 照片卡片、创作者工作室重编码和 XP 存储均 100% 本地运行。
- **PII 清洗与脱敏模式**：密钥、令牌、邮箱、卡片和 12 位 AWS 账户 ID 在存储或渲染前被遮蔽；`botWorld.weeklyTrend`、`botWorld.rpg.v1`、`botWorld.creator.v1` 和 `botWorld.raid.v1` 强制严格 schema，零 PII。仅观察 `agent.tool.after` 完全忽略 `event.input` 和 `event.output`，仅向本地 bot 传递通用类别标签（脱敏安全）；`history:read`（`agent.listSessions`）采用 60 秒冷却缓存，丢弃 `sessionId`/`title`/`branch` 与路径字段，26 种 Agent 白名单之外均归入 `'other'`，负载限制在 `2 KiB` 以内并提示 `truncated`（配对设备不参与）。原生 `files.saveAs` 导出仅在用户点击手势下触发，并经过 `sanitizeExportFilename` 安全清理。
- **XSS 安全 DOM**：完全使用 `textContent` 和 `createTextNode` 构建（零 `innerHTML` 或 `eval`）。

完整详情：[安全与权限参考](./docs/REFERENCE.md#security--permissions)。

---

基于 [MIT 许可证](./LICENSE) 授权。
