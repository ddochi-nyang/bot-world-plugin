[English](./README.md) · **한국어** · [中文](./README.zh-CN.md) · [전체 레퍼런스](./docs/REFERENCE.md)

# Bot World for Orca

**Orca 봇과 실시간 서브 워커의 협업을 아이소메트릭 가상 사무실, 포켓 펫 테라리움, 방송용 크로마키 펫 바, 로컬 봇 RPG로 시각화합니다 — 기본 읽기 전용이며 외부 네트워크 통신이 없습니다.**

![Version 1.3.0](https://img.shields.io/badge/version-1.3.0-2563eb) ![Orca >= 1.4.265](https://img.shields.io/badge/Orca-%3E%3D1.4.265-0f766e) ![License MIT](https://img.shields.io/badge/license-MIT-475569) ![Privacy First](https://img.shields.io/badge/privacy--first-zero%20external%20network-16a34a)

![Bot World live preview](assets/showcase/preview.gif)

*가상 사무실, 보스 레이드 & 포모도로 코옵(`X`), Git 히스토리 극장(`Y`), 포켓 펫 테라리움(`G`), 방송용 크로마키 바(`B`), 크리에이터 스튜디오(`U`), 봇 RPG(`V`/`H`/`K`), 빠른 전송·결정 응답, 멈춤 감시, 24시간 리포트(`I`)를 Orca 안에서 모두 로컬로 실행합니다.*

## 빠른 시작

1. **설치**: Orca 플러그인 카탈로그에서 설치하거나 로컬 저장소로 불러옵니다.
   ```sh
   orca plugin install ddochi-nyang/bot-world-plugin
   ```
   ```sh
   git clone https://github.com/ddochi-nyang/bot-world-plugin.git && cd bot-world-plugin && orca plugin dev load .
   ```
2. **화면 실행**: Orca 상태 표시줄의 **Bot World**를 눌러 사이드바 패널을 표시하거나, **새 파일 → 새 봇 월드 보드(`.botworld`)**로 2단 전체 오피스와 24시간 타임라인을 실행합니다.
3. **즉시 체험**: 봇이 없는 워크스페이스에서 **데모 오피스 체험**(또는 상단 **데모** 버튼)을 누르면 CLI 쓰기 없이 애니메이션, RPG 책상 소품, 포켓 펫, 방송용 크로마키 바, 크리에이터 스튜디오를 바로 시험할 수 있습니다.
4. **`v1.2.0`에서 업그레이드 안내**: `v1.3.0`부터 `history:read` 권한과 관찰 전용 `agent.tool.after` 훅이 추가되므로, 업데이트 후 Orca가 권한 재승인을 한 번 요청합니다.

## 주요 기능

- **살아 움직이는 가상 사무실**
  - 4가지 테마(`스타트업`, `대기업`, `코지 카페`, `사이버 관제실`), `자동`/`낮`/`노을`/`야간` 조명(`A`), `비`/`눈`/`별빛` 날씨(`W`)를 지원합니다.
  - Web Audio 기반 로컬 사운드스케이프(`M`, 기본 음소거), 드래그 앤 드롭 좌석 배치, `.botworld` 팀 구역(`Z`)을 제공합니다.
- **보스 레이드와 포모도로 코옵 (`X`)**
  - 실시간 오류·멈춤·집중 스프린트에 맞춰 4종의 오리지널 픽셀 보스(`오류 덩어리`, `지연 골렘`, `CI 와이번`, `스프린트 타이탄`)가 출현하며, `15분`/`25분`/`50분` **포모도로 코옵**으로 봇들과 함께 집중 세션을 진행할 수 있습니다.
  - 봇 작업 이벤트 공격, 오너 클릭 타격, 비영속 연습 보스(라이브·데모 격리), Web Audio 레이드 효과음(`M`), 개인정보 없는 정수 통계(`botWorld.raid.v1`), 24시간 리포트 연동, `bossRaidMode`(`auto`/`off`) 설정을 지원합니다.
- **Git 히스토리 극장 (`Y`)**
  - 불투명 `repoId` 조회와 `shell: false` 읽기 전용 `git log --numstat`(이메일 미수집, 비영속)로 로컬 커밋 이력을 **30초 타임랩스**로 재생하며, `git` 호출 없는 24커밋 데모 릴을 함께 제공합니다.
  - `0.5x`/`1x`/`2x`/`4x` 배속·탐색 막대, 가림 모드 마스킹(`저장소 #N`, `작성자 #N`, 오류 배너 경로 차단), 보스 레이드·24시간 리플레이·포켓 펫·방송 바·모달과의 상호 배타 전환을 지원합니다.
- **포켓 펫과 빠른 전송**
  - 사이드바와 `.botworld` 보드 어디서든 **포켓 펫 테라리움(`G`)**으로 전환해 펫을 쓰다듬거나 **☕ 커피 / 🎾 공 / 🍪 간식**을 건넬 수 있습니다.
  - 오너 책상에서 종이비행기를 날리는 옵트인 **빠른 전송**(`allowQuickSend`, 기본 `false`)은 `orca agent send --id orca_session_id:<id> --text=<value> --json`(`item.chatId` → `homeChatId` → `terminalHandle`)으로 직접 전송하며, 휴면·구버전 채팅일 때는 `orca bot chats open --focus` / `workspace:write` 포커스 및 클립보드 복사로 자동 전환합니다. 1클릭 **↗ 터미널** · **↗ 워크스페이스** 이동도 지원합니다.
- **크리에이터 스튜디오와 방송용 크로마키 바**
  - **크리에이터 스튜디오(`U`)**에서 드래그 앤 드롭으로 커스텀 봇 아바타와 오피스 배경을 등록하고(캔버스 재인코딩 래스터 PNG/JPEG만 허용, SVG/HTML 차단) `.botworld-pack.json` 팩으로 내보내거나 가져옵니다.
  - OBS·스트리밍용 **방송용 크로마키 펫 바(`B`)**(초록/파랑/검정/차콜 배경 및 마우스 오버 종료 알약 버튼)로 전환하고, 모든 컨트롤에서 통일된 네이티브 툴팁을 확인할 수 있습니다.
- **봇 RPG와 오너 산책**
  - 개인정보를 저장하지 않는 로컬 XP·레벨 시스템(`Lv.1 인턴` → `Lv.6+ 아크메이지`)으로 6종의 픽셀 책상 소품(`🦆`, `🪴`, `⌨️`, `🖥️`, `🐱`, `🏆`)을 해금해 책상 위에 배치합니다.
  - **오너 아바타 산책(`V`)**을 켜고 `WASD` · 방향키 · 캔버스 더블클릭으로 이동하며, 봇 근처에서 `H`(**하이파이브**, `+8 XP`)와 `K`(**커피 건네기**, `+10 XP`)를 실행하고 대기 중 소소한 잡담 말풍선을 확인합니다.
- **고정 레이아웃 툴바 및 성능 엔진**
  - 고정 높이·고정 폭 상단바(440px 패널 2단 · 1280px 에디터 단일 행, 클릭 시 `0px` 변동)와 JPEG 오피스 배경 경량화를 적용했습니다.
  - CLI 병렬 폴링, 스냅샷 지문 무변화 시 IPC 억제, UI 비활성 12초 백오프, `ResizeObserver`, `visibilitychange` 정지, 오프스크린 배경 캐시, `DPR <= 2` 상한, 포켓 펫 3단계 감속을 지원합니다.
- **운영 제어 및 스탠드업 내보내기**
  - 옵트인 **결정 대기 1클릭 응답**(`allowQuickSend` 기본 `false`, 데모 즉시 체험)과 **멈춤 봇 감시(Stuck Bot Watchdog)**(`stuckThresholdMin` 기본 15분: 책상 `⏳` 배지 · 상세 배너 · 15분 쿨다운 마스킹 알림)를 제공합니다.
  - 관찰 전용 **실시간 도구 활동 배지**(`agent.tool.after`): `input`과 `output`은 전혀 읽거나 저장하지 않고 허용된 범주 이름만 분류해 로컬 봇과 활성 서브 워커에 일반 활동 라벨(예: 코드 읽는 중, 파일 수정 중, 테스트 실행 중)을 표시합니다(가림 모드 안전, 원격 봇 격리).
  - **에이전트 세션·토큰 집계(24시간/7일)**(`history:read` · `agent.listSessions`)와 **`.md` 파일 저장**: 24시간 오피스 리포트(`I`)에 비식별 정수 집계(`sessionId`·`title`·`branch`·경로 미보존, 26종 허용 목록 외 에이전트는 `'other'`로 합산, 200건 상한 시 `truncated` 생략 안내 표시)를 추가했고 클립보드 복사와 함께 `.md` 저장 버튼을 지원합니다.
- **네이티브 저장 대화상자 및 읽기 전용 CI**
  - **PNG 포토 카드(`P`)**, **크리에이터 스튜디오 `.botworld-pack.json`(`U`)**, **오피스 리포트·스탠드업 `.md`(`I`)** 내보내기에서 파일명을 정제(`sanitizeExportFilename`)한 뒤 Orca 네이티브 저장 대화상자(`files.saveAs`)를 우선 호출하며, 사용자가 취소한 경우 `<a download>` 폴백 없이 조용히 끝내고 실제 저장 실패 시에만 오류 안내를 표시합니다.
  - `ubuntu-latest` · `windows-latest`, Node 22, `permissions: contents: read`, SHA 고정 액션을 쓰는 읽기 전용 GitHub Actions CI(`.github/workflows/ci.yml`, `scripts/ci-check.mjs`)를 통해 매니페스트·정적 보안·단위 테스트를 자동 검증합니다.
- **페어링 머신 표시 및 다국어 UI (`en` / `ko` / `zh`)**
  - 페어링된 서버·클라이언트에서 실행 중인 봇을 기기 배지와 `원격 / 알 수 없음` 상태로 표시하며(`showPairedMachines`, 기본 `true`), 오프라인 서버 유지와 로컬 전용 격리(빠른 전송·결정 대기 RPC, XP, 배지, 협업 링크, 리포트, 저장 타임라인에서 제외)를 적용합니다.
  - **English**, **한국어**, **简体中文 (`zh`)** UI를 모두 지원하며 `L` 단축키 또는 `language` 설정(`auto`는 Orca 로캘 연동)으로 전환할 수 있습니다.
- **리플레이, 다이제스트와 프라이버시**
  - 24시간 스냅샷 탐색, **10초 일간 타임랩스**, **24시간 오피스 리포트(`I`)**(오늘의 MVP, 봇 성장·레벨, **7일 주간 추이**, Markdown 복사), **PNG 포토 카드(`P`)** 저장을 제공합니다.
  - 기본 읽기 전용, 원클릭 **가림 모드(`R`)**, `connect-src 'none'` CSP, 옵트인 빠른 전송 및 OS 데스크톱 알림 보호 장치를 적용합니다.

## 쇼케이스

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/office-rpg-roam.jpg" alt="Bot World 오너 아바타 산책, 근접 하이파이브 HUD, RPG 책상 소품 화면" />
      <br /><strong>오너 산책 및 RPG 책상 소품</strong><br />
      <sub>사무실을 돌아다니며(<code>V</code>) <code>H</code> 하이파이브 · <code>K</code> 커피를 건네고 책상 소품을 해금합니다.</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/pet-terrarium.jpg" alt="Bot World 포켓 펫 테라리움 모드와 장난감 상호작용 화면" />
      <br /><strong>포켓 펫 테라리움 모드</strong><br />
      <sub>앞 유리를 두드리는 <code>결정 대기</code> 펫, 쓰다듬기, ☕/🎾/🍪 상호작용(<code>G</code>).</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/broadcast-chroma.jpg" alt="Bot World 방송용 크로마키 펫 바 초록 배경과 마우스 오버 종료 바 화면" />
      <br /><strong>방송용 크로마키 펫 바</strong><br />
      <sub>초록/파랑/검정/차콜 OBS 크로마키 배경과 마우스 오버 종료 버튼(<code>B</code>).</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/creator-studio.jpg" alt="Bot World 크리에이터 스튜디오 커스텀 아바타, 배경 업로드, .botworld-pack.json 공유 모달" />
      <br /><strong>크리에이터 스튜디오 &amp; 에셋 팩</strong><br />
      <sub>드래그 앤 드롭 커스텀 아바타·배경 등록과 <code>.botworld-pack.json</code> 공유(<code>U</code>).</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/office-quicksend.jpg" alt="Bot World 옵트인 빠른 전송 바에서 황금 종이비행기를 날리는 화면" />
      <br /><strong>옵트인 빠른 전송 종이비행기</strong><br />
      <sub>오너 책상에서 출발하는 황금 종이비행기 전송(실시간 모드는 옵트인, 데모에서 즉시 체험).</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="assets/showcase/office-report.jpg" alt="Bot World 24시간 오피스 리포트 모달의 봇 성장과 7일 주간 추이 화면" />
      <br /><strong>24시간 오피스 리포트 · 봇 성장 · 7일 추이</strong><br />
      <sub>지표, 오늘의 MVP 배지, 봇 성장·레벨, 시간대 막대, Markdown 복사(<code>I</code>).</sub>
    </td>
  </tr>
</table>

<details>
<summary>추가 스크린샷 (10종 더 보기)</summary>

| 화면 | 미리보기 | 화면 | 미리보기 |
| :--- | :---: | :--- | :---: |
| **스타트업 오피스** | ![Startup Office](assets/showcase/startup-office.jpg) | **대기업 오피스** | ![Corporate Office](assets/showcase/corporate-office.jpg) |
| **사이버 관제실** | ![Cyber Ops](assets/showcase/cyber-ops.jpg) | **야간 조명** | ![Night Office](assets/showcase/night-office.jpg) |
| **코지 카페 + 비 (`W`)** | ![Cozy Cafe Rain](assets/showcase/cozy-rain.jpg) | **RPG 레벨 · 책상 소품** | ![RPG Detail Props](assets/showcase/rpg-detail-props.jpg) |
| **팀 구역 (`Z`)** | ![Team Zones](assets/showcase/team-zones.jpg) | **가림 & 24시간 리플레이 (`R`)** | ![Redact & Replay](assets/showcase/redact-replay.jpg) |
| **협업 네트워크 (`C`)** | ![Collab Network](assets/showcase/command-collab.jpg) | **사이드바 패널** | ![Compact Sidebar Panel](assets/showcase/sidebar-panel.jpg) |

</details>

## 핵심 단축키

| 키 | 동작 | 키 | 동작 |
| :---: | :--- | :---: | :--- |
| `G` | 사무실 ↔ 포켓 펫 전환 | `B` | 방송용 크로마키 펫 바 전환 |
| `X` | 보스 레이드 & 포모도로 코옵 전환 | `Y` | Git 히스토리 극장 전환 |
| `U` | 크리에이터 스튜디오 표시/숨김 | `M` | 사운드 순환 (`음소거` / `효과음` / `앰비언트`) |
| `V` | 오너 산책 전환 (`WASD`/방향키 이동) | `I` | 24시간 오피스 리포트 표시/숨김 |
| `H` / `K` | 근처 봇에게 하이파이브 / 커피 건네기 | `P` | PNG 포토 카드 로컬 저장 |
| `T` | 4종 사무실 테마 순환 | `R` | 가림 모드 전환 (`ON` / `OFF`) |
| `W` | 날씨 순환 (`자동` / `맑음` / `비` / `눈` / `별빛`) | `?` | 전체 단축키 안내 보기 |

전체 단축키 20여 종, 설정 항목, 보안 구조는 [전체 레퍼런스](./docs/REFERENCE.md)에서 확인할 수 있습니다.

## 보안 및 프라이버시 요약

- **기본 읽기 전용 및 옵트인 쓰기**: CLI 조회는 `assertAllowedSubcommand()` 허용 목록(`execFile`, `shell: false`, Windows `windowsHide: true`)으로만 실행하며 `worktree ps`의 원격 `runtime:` 행을 제외합니다. Git 히스토리 극장은 불투명 `repoId`와 `assertAllowedGitArgs()` 읽기 전용 `git` 명령(이메일 미수집)만 허용합니다. Windows에서는 고정 `%LOCALAPPDATA%`/`%ProgramFiles%` CLI 경로의 `orca.exe`만 검증(`PATH`·환경 변수 실행 경로 미신뢰, 심볼릭 링크·NTFS 정션 거부)하고 `buildMinimalSafeEnv()`는 최소 Windows 안전 변수(`APPDATA`, `SystemRoot`, 정제된 `PATH` 등)만 전달해 `ORCA_*`와 시크릿을 차단합니다. `allowQuickSend`(빠른 전송 및 1클릭 `결정 대기` 응답 — `orca agent send` 직접 전송 및 `orca bot chats open`/클립보드 폴백, 작성 중 대상 봇 삭제 시 전송 차단)와 `desktopNotifications`(`결정 대기` / `오류` / `멈춤 감시`)는 모두 기본값이 `false`이며, `workspace:write`는 `terminal.focus` / `workspace.open` 1클릭 이동과 폴백 포커스에만 사용합니다. 페어링 머신 봇은 `bot list --json`에서만 읽어 오며, 가림 모드에서 `기기 #N`으로 마스킹하고 제어·비가시 문자를 제거하며 빠른 전송·결정 대기·XP RPC 대상에서 제외합니다.
- **외부 네트워크 통신 없음**: 격리된 에디터 프레임(`frame: "isolated"`)과 `connect-src 'none'` CSP를 적용해 오디오, 날씨 입자, PNG 포토 카드, 크리에이터 스튜디오 이미지 재인코딩, XP 저장이 전부 로컬에서 동작합니다.
- **개인정보 마스킹 및 가림 모드**: 비밀 키, 토큰, 이메일, 카드번호, 12자리 AWS 계정 ID를 저장·렌더링 전에 마스킹하며 `botWorld.weeklyTrend`, `botWorld.rpg.v1`, `botWorld.creator.v1`, `botWorld.raid.v1`에는 개인정보를 저장하지 않습니다. 관찰 전용 `agent.tool.after` 훅은 `event.input`·`event.output`을 무시하고 일반 범주 라벨만 전달하며(로컬 봇 전용, 가림 모드 안전), `history:read`(`agent.listSessions`)는 60초 쿨다운으로 동작하고 `sessionId`·`title`·`branch`·경로를 버린 채 26종 허용 목록 기준 비식별 집계만 `2 KiB` 미만으로 유지합니다(`truncated` 여부 표시, 원격 봇 제외). 네이티브 `files.saveAs` 내보내기는 사용자 클릭 시에만 동작하며 `sanitizeExportFilename`으로 안전한 파일명만 허용합니다.
- **XSS 방지 DOM**: `textContent`와 `createTextNode`만 사용해 렌더링합니다(`innerHTML`, `eval` 미사용).

자세한 내용: [보안 및 권한 레퍼런스](./docs/REFERENCE.md#security--permissions).

---

[MIT License](./LICENSE)에 따라 배포됩니다.
