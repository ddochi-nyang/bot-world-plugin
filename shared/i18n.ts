import {
  type AtmosphereMode,
  type BossKind,
  type BroadcastChromaKey,
  type CharacterId,
  type DeskPropId,
  type LanguageSetting,
  type SoundMode,
  type ThemeId,
  type ToolActivityCategory,
  type UiLocale,
  type ViewMode,
  type WeatherMode,
  type ZoneColor,
  isValidLanguageSetting,
} from '../src/types.ts';

export type { LanguageSetting, UiLocale } from '../src/types.ts';

export function resolveUiLocale(rawLocale?: string | null): UiLocale {
  if (typeof rawLocale !== 'string') return 'en';
  const normalized = rawLocale.trim().toLowerCase();
  if (normalized === 'zh' || normalized.startsWith('zh-') || normalized.startsWith('zh_')) {
    return 'zh';
  }
  if (normalized === 'ko' || normalized.startsWith('ko-') || normalized.startsWith('ko_')) {
    return 'ko';
  }
  return 'en';
}

export function getHostLocale(): string {
  if (typeof orca !== 'undefined' && typeof orca.locale === 'string' && orca.locale.trim().length > 0) {
    return orca.locale.trim();
  }
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string' && navigator.language.trim().length > 0) {
    return navigator.language.trim();
  }
  return 'en';
}

export function pickLocale<T>(byLocale: Readonly<Record<UiLocale, T>>, locale: UiLocale = 'en'): T {
  if (locale === 'zh') return byLocale.zh;
  if (locale === 'ko') return byLocale.ko;
  return byLocale.en;
}

export function normalizeLanguageSetting(value: unknown): LanguageSetting {
  return isValidLanguageSetting(value) ? value : 'auto';
}

export function effectiveLocale(
  setting: LanguageSetting,
  hostLocale?: string | null
): UiLocale {
  if (setting === 'zh') return 'zh';
  if (setting === 'en') return 'en';
  if (setting === 'ko') return 'ko';
  return resolveUiLocale(hostLocale);
}

export function formatTimeHms(epochMs: number, locale: UiLocale = 'en'): string {
  if (!Number.isFinite(epochMs) || epochMs <= 0) {
    return '--:--:--';
  }
  if (locale === 'ko') {
    const totalSecs = Math.floor(epochMs / 1000);
    const kstSecs = ((totalSecs + 9 * 3600) % 86_400 + 86_400) % 86_400;
    const h = Math.floor(kstSecs / 3600);
    const m = Math.floor((kstSecs % 3600) / 60);
    const s = kstSecs % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date(epochMs));
    if (/^\d{2}:\d{2}:\d{2}$/.test(formatted)) {
      return formatted;
    }
  } catch {
    // Fallback below
  }
  const d = new Date(epochMs);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

export type CharacterTextSpec = {
  displayName: string;
  shortName: string;
  roleHint: string;
};

export const CHARACTER_TEXTS: Readonly<Record<UiLocale, Readonly<Record<CharacterId, CharacterTextSpec>>>> =
  Object.freeze({
    en: Object.freeze({
      ddochi: { displayName: 'Owl', shortName: 'Owl', roleHint: 'Coordinator' },
      security: {
        displayName: 'Hedgehog',
        shortName: 'Hedgehog',
        roleHint: 'Security · Auth',
      },
      iac: { displayName: 'Octopus', shortName: 'Octopus', roleHint: 'Infra · DevOps' },
      cloud_ops: {
        displayName: 'Ice Fox',
        shortName: 'Ice Fox',
        roleHint: 'Cloud · Deploy',
      },
      cost: { displayName: 'Frog', shortName: 'Frog', roleHint: 'Cost · Metrics' },
      internal_tools: {
        displayName: 'Raccoon',
        shortName: 'Raccoon',
        roleHint: 'Tools · Auto',
      },
      personal_assist: {
        displayName: 'Penguin',
        shortName: 'Penguin',
        roleHint: 'Assistant · Docs',
      },
      cve: { displayName: 'Detective Bear', shortName: 'Bear', roleHint: 'Audit · CVE' },
      doc_review: {
        displayName: 'Alpaca',
        shortName: 'Alpaca',
        roleHint: 'Review · QA',
      },
      bot_world: {
        displayName: 'Cat Bot',
        shortName: 'Cat Bot',
        roleHint: 'Monitor · UI',
      },
      worker_helper: { displayName: 'Worker', shortName: 'Worker', roleHint: 'Sub-Worker' },
    }),
    ko: Object.freeze({
      ddochi: { displayName: '부엉이', shortName: '부엉이', roleHint: '조율·리더' },
      security: { displayName: '고슴도치', shortName: '고슴도치', roleHint: '보안·인증' },
      iac: { displayName: '문어', shortName: '문어', roleHint: '인프라·DevOps' },
      cloud_ops: {
        displayName: '여우',
        shortName: '여우',
        roleHint: '클라우드·배포',
      },
      cost: { displayName: '개구리', shortName: '개구리', roleHint: '비용·지표' },
      internal_tools: {
        displayName: '너구리',
        shortName: '너구리',
        roleHint: '도구·자동화',
      },
      personal_assist: {
        displayName: '펭귄',
        shortName: '펭귄',
        roleHint: '보조·정리',
      },
      cve: {
        displayName: '탐정 곰',
        shortName: '탐정 곰',
        roleHint: '취약점·감사',
      },
      doc_review: {
        displayName: '알파카',
        shortName: '알파카',
        roleHint: '리뷰·QA',
      },
      bot_world: {
        displayName: '고양이 봇',
        shortName: '고양이 봇',
        roleHint: '모니터·UI',
      },
      worker_helper: { displayName: '도우미', shortName: '도우미', roleHint: '하위 작업 도우미' },
    }),
    zh: Object.freeze({
      ddochi: { displayName: '猫头鹰', shortName: '猫头鹰', roleHint: '协调·主管' },
      security: { displayName: '刺猬', shortName: '刺猬', roleHint: '安全·鉴权' },
      iac: { displayName: '章鱼', shortName: '章鱼', roleHint: '基建·运维' },
      cloud_ops: { displayName: '冰狐', shortName: '冰狐', roleHint: '云端·部署' },
      cost: { displayName: '青蛙', shortName: '青蛙', roleHint: '成本·指标' },
      internal_tools: { displayName: '浣熊', shortName: '浣熊', roleHint: '工具·自动化' },
      personal_assist: { displayName: '企鹅', shortName: '企鹅', roleHint: '助理·文档' },
      cve: { displayName: '侦探熊', shortName: '侦探熊', roleHint: '审计·漏洞' },
      doc_review: { displayName: '羊驼', shortName: '羊驼', roleHint: '评审·质检' },
      bot_world: { displayName: '猫咪机器人', shortName: '猫机', roleHint: '监控·界面' },
      worker_helper: { displayName: '子助手', shortName: '子助手', roleHint: '子任务助手' },
    }),
  });

export type LandmarkKind = 'bossDesk' | 'officeDoor' | 'automationBoard';

export type UiDictionary = {
  appTitlePanel: string;
  appTitleEditor: string;
  themeAriaLabel: string;
  themeShort: Record<ThemeId, string>;
  themeFull: Record<ThemeId, string>;
  landmarks: Record<LandmarkKind, string>;
  redactOn: string;
  redactOff: string;
  refresh: string;
  langToggleText: string;
  langToggleTitle: string;
  connecting: string;
  offline: string;
  connectedBots: (count: number) => string;
  offlineRetry: (secs: number) => string;
  boardHint: string;
  tabDetail: string;
  tabTimeline: string;
  backToLive: string;
  docSynced: string;
  docReadOnly: string;
  live: string;
  replay: string;
  play: string;
  pause: string;
  speedAriaLabel: string;
  scrubberAriaLabel: string;
  eventLog: string;
  stageOverlayLive: string;
  stageOverlayOffline: string;
  stageOverlayHover: (botName: string) => string;
  stageOverlayReplay: (hms: string) => string;
  badgeWorking: string;
  badgeIdle: string;
  badgeWaiting: string;
  badgeBlocked: string;
  badgeNeedsYou: (optionsCount: number) => string;
  badgeError: string;
  badgePaused: string;
  badgeRemote: string;
  calloutNeedsOwner: (count: number) => string;
  privateLabel: string;
  errorHiddenLabel: string;
  interruptedLabel: string;
  automationDispatchFailedLabel: string;
  workerGeneric: string;
  workerNumbered: (seq: number) => string;
  workerWithProvider: (provider: string) => string;
  botGeneric: string;
  botNumbered: (seq: number) => string;
  machineNumbered: (seq: number) => string;
  machineOffline: (name: string) => string;
  ownerActor: string;
  unknownActor: string;
  automationGeneric: string;
  automationNumbered: (idx: number) => string;
  selectBotTitle: string;
  noBotsTitle: string;
  selectBotDescWithBots: string;
  selectBotDescEmpty: string;
  demoButton: string;
  tryDemoOffice: string;
  exitDemoOffice: string;
  demoModeBadge: (count: number) => string;
  demoModeHint: string;
  avatarAlt: (name: string) => string;
  redactSpecialtyHidden: string;
  closeDetailAria: string;
  sectionActiveTask: string;
  needsDecisionPrefix: (prompt: string) => string;
  noActiveTask: string;
  usingToolPrefix: (tool: string) => string;
  sectionPairedMachine: string;
  pairedMachineNote: string;
  pairedMachineOfflineNote: string;
  sectionSwitchCharacter: string;
  sectionRecentMessages: string;
  noRecentMessages: string;
  msgTypeLabels: Record<string, string>;
  msgTypeDefault: string;
  msgTypeFallback: (typeLabel: string) => string;
  msgRedactedSummary: (botName: string, typeLabel: string) => string;
  sectionOpenItems: string;
  noOpenItems: string;
  itemStatusLabels: Record<string, string>;
  sectionWorkers: string;
  noWorkers: string;
  livenessLabels: Record<'Live' | 'Exited' | 'Unverifiable', string>;
  workerStateLabels: Record<string, string>;
  workerRedactedDetail: (botName: string, stateLabel: string) => string;
  noTaskDetails: string;
  sectionAutomations: string;
  noAutomations: string;
  autoCompletedNoReply: string;
  autoCompleted: string;
  autoFailed: string;
  autoIdle: string;
  autoDisabled: string;
  noEventsRecorded: string;
  recordedEventFallback: string;
  cmdOpenResult: (botCount: number) => string;
  cmdRefreshResult: (botCount: number) => string;
  statusBarOfflineRedacted: string;
  statusBarOffline: string;
  statusBarOfflineTooltipRedacted: string;
  statusBarOfflineTooltip: string;
  statusBarBrand: string;
  statusBarRedactedTag: string;
  atmosphereAriaLabel: string;
  atmosphereModes: Record<AtmosphereMode, string>;
  atmosphereToggleTitle: (modeLabel: string) => string;
  themeToggleTitle: string;
  redactToggleTitle: string;
  demoToggleTitle: string;
  playToggleTitle: string;
  shortcutsTitle: string;
  shortcutsSubtitle: string;
  shortcutsButtonTitle: string;
  shortcutsClose: string;
  shortcutToggleTheme: string;
  shortcutToggleRedact: string;
  shortcutSwitchLanguage: string;
  shortcutCycleAtmosphere: string;
  shortcutToggleDemo: string;
  shortcutTogglePlay: string;
  shortcutToggleReport: string;
  shortcutClearOrClose: string;
  shortcutShowHelp: string;
  resetSeats: string;
  resetSeatsTitle: string;
  reportButton: string;
  reportButtonTitle: string;
  reportTitle: string;
  reportSubtitle: (windowHours: number, generatedHms: string) => string;
  reportRedactedBadge: string;
  reportRedactedNotice: string;
  reportCopyMarkdown: string;
  reportCopied: string;
  reportClose: string;
  reportKpiTotalEvents: string;
  reportKpiWorkerRuns: string;
  reportKpiCollaborations: string;
  reportKpiAutoSuccess: string;
  reportAutoCountSub: (succeeded: number, total: number) => string;
  reportAutoNone: string;
  reportActiveBotsMeta: (active: number, total: number, needsOwner: number) => string;
  reportSectionTopBots: string;
  reportNoBotActivity: string;
  reportBotEventCount: (count: number, pct: number) => string;
  reportSectionHourly: string;
  reportSectionBadges: string;
  reportNoBadges: string;
  focusButton: string;
  focusButtonTitle: string;
  followButton: string;
  followButtonActive: string;
  followButtonTitle: string;
  zoomInTitle: string;
  zoomOutTitle: string;
  zoomResetTitle: (pct: number) => string;
  collabButton: string;
  collabButtonTitle: string;
  filterPresetLabels: Record<'all' | 'working' | 'needs_you' | 'error' | 'workers', string>;
  searchPlaceholder: string;
  searchClearTitle: string;
  filterMatchCount: (matched: number, total: number) => string;
  sectionBadges: string;
  badgeMvpLabel: string;
  badgeMvpDesc: string;
  badgeDelegatorLabel: string;
  badgeDelegatorDesc: string;
  badgeNightOwlLabel: string;
  badgeNightOwlDesc: string;
  badgeSteadyLabel: string;
  badgeSteadyDesc: string;
  shortcutFocusUrgent: string;
  shortcutToggleFollow: string;
  shortcutResetCamera: string;
  shortcutFocusSearch: string;
  shortcutToggleCollab: string;
  weatherAriaLabel: string;
  weatherModes: Record<WeatherMode, string>;
  weatherToggleTitle: (modeLabel: string) => string;
  soundAriaLabel: string;
  soundModes: Record<SoundMode, string>;
  soundToggleTitle: (modeLabel: string) => string;
  milestoneBannerText: (count: number) => string;
  followNoMatchNotice: string;
  shortcutCycleWeather: string;
  shortcutToggleSound: string;
  photoButton: string;
  photoButtonTitle: string;
  photoSavedToast: string;
  photoCardKpiBots: string;
  photoCardKpiWorking: string;
  photoCardKpiWorkers: string;
  photoCardKpiEvents24h: string;
  photoCardRedactedBadge: string;
  timelapseButton: string;
  timelapseButtonTitle: string;
  reportSectionWeekly: string;
  reportWeeklyColumns: {
    date: string;
    events: string;
    tasksDone: string;
    workers: string;
    collaborations: string;
  };
  zonesButton: string;
  zonesButtonTitle: string;
  zonesModalTitle: string;
  zonesModalSubtitle: string;
  zonesModalPanelSubtitle: string;
  zonesVisibleOn: string;
  zonesVisibleOff: string;
  zonesLoadPreset: string;
  zonesClearAll: string;
  zonesAddButton: string;
  zonesLabelPlaceholder: string;
  zonesColorAriaLabel: string;
  zonesEmptyNote: string;
  zonesLimitNote: (max: number) => string;
  zonesDeleteTitle: string;
  zonesClose: string;
  zoneRedactedLabel: (index: number) => string;
  zoneColorNames: Record<ZoneColor, string>;
  shortcutTakePhotoCard: string;
  shortcutToggleZones: string;
  viewModeOfficeButton: string;
  viewModePetButton: string;
  viewModeToggleTitle: (currentMode: ViewMode) => string;
  shortcutToggleViewMode: string;
  petOverlayHint: string;
  petActionCoffee: string;
  petActionBall: string;
  petActionTreat: string;
  petActionCoffeeTitle: string;
  petActionBallTitle: string;
  petActionTreatTitle: string;
  petKnockLabel: string;
  petNeedsYouSign: string;
  petReactionsHeadpat: readonly string[];
  petReactionCoffee: string;
  petReactionTreat: string;
  petReactionBall: string;
  petReactionDone: string;
  petReactionQuickMsg: string;
  teleportTerminalButton: string;
  teleportTerminalTitle: string;
  teleportWorkspaceButton: string;
  teleportWorkspaceTitle: string;
  teleportJumpActiveButton: string;
  demoTeleportTerminalToast: string;
  demoTeleportWorkspaceToast: string;
  teleportFailedToast: (reason?: string) => string;
  quickSendTitle: string;
  quickSendTargetAria: string;
  quickSendSelectTargetOption: string;
  quickSendTargetLostTooltip: string;
  quickSendPlaceholder: string;
  quickSendButton: string;
  quickSendSending: string;
  quickSendReadOnlyBadge: string;
  quickSendDisabledTooltip: string;
  quickSendDisabledError: string;
  quickSendRateLimitedError: string;
  quickSendUnknownBotError: string;
  quickSendInvalidError: string;
  quickSendFailedToast: (reason: string) => string;
  quickSendSentToast: (botName: string) => string;
  quickSendFallbackFocusedToast: (botName: string) => string;
  quickSendFallbackCopyOnlyToast: (botName: string) => string;
  quickSendFallbackManualToast: (botName: string) => string;
  quickSendChips: readonly { label: string; prompt: string }[];
  quickSendDemoReply: string;
  quickSendRedactedBubble: string;
  rpgSectionTitle: string;
  rpgLevelBadge: (level: number, title: string) => string;
  rpgXpProgress: (xp: number, nextXp: number) => string;
  rpgLevelTitles: readonly [string, string, string, string, string, string];
  rpgDeskPropTitle: string;
  rpgPropLabels: Record<DeskPropId, string>;
  rpgPropLockedHint: (unlockLevel: number) => string;
  rpgLevelUpBubble: (level: number) => string;
  reportSectionRpg: string;
  reportNoRpgBots: string;
  roamButton: string;
  roamButtonTitle: string;
  ownerTag: string;
  roamHudHighFive: string;
  roamHudCoffee: string;
  roamReactionHighFive: string;
  roamReactionCoffee: string;
  shortcutToggleRoam: string;
  shortcutHighFive: string;
  shortcutHandCoffee: string;
  banterPairs: readonly { a: string; b: string }[];
  notifyNeedsYouTitle: (botName: string) => string;
  notifyNeedsYouBody: (prompt: string | null) => string;
  notifyNeedsYouTitleRedacted: string;
  notifyNeedsYouBodyRedacted: (seq: number) => string;
  notifyErrorTitle: (botName: string) => string;
  notifyErrorBody: (message: string | null) => string;
  notifyErrorTitleRedacted: string;
  notifyErrorBodyRedacted: (seq: number) => string;
  broadcastButton: string;
  broadcastButtonTitle: string;
  shortcutToggleBroadcast: string;
  broadcastChromaLabels: Record<BroadcastChromaKey, string>;
  broadcastRedactOn: string;
  broadcastRedactOff: string;
  broadcastExitButton: string;
  broadcastExitTip: string;
  petExitButton: string;
  petExitTip: string;
  studioButton: string;
  studioButtonTitle: string;
  shortcutToggleCreatorStudio: string;
  creatorModalTitle: string;
  creatorModalSubtitle: string;
  creatorClose: string;
  creatorTabAvatars: string;
  creatorTabAvatarsTip: string;
  creatorTabBackground: string;
  creatorTabBackgroundTip: string;
  creatorSelectBotAria: string;
  creatorSelectBotTip: string;
  creatorResetAvatar: string;
  creatorResetAvatarTip: string;
  creatorAvatarDropTitle: string;
  creatorAvatarDropSub: string;
  creatorAvatarDropTip: string;
  creatorAvatarPreviewAlt: string;
  creatorBgDropTitle: string;
  creatorBgDropSub: string;
  creatorBgDropTip: string;
  creatorBgPreviewAlt: string;
  creatorResetBg: string;
  creatorResetBgTip: string;
  creatorExportPack: string;
  creatorExportPackTip: string;
  creatorImportPack: string;
  creatorImportPackTip: string;
  creatorResetAll: string;
  creatorResetAllTip: string;
  creatorNoBots: string;
  creatorStatusSaved: string;
  creatorStatusReset: string;
  creatorStatusPackExported: string;
  creatorStatusPackImported: (count: number) => string;
  creatorErrorType: string;
  creatorErrorSize: string;
  creatorErrorDecode: string;
  creatorErrorPack: string;
  detailCustomAvatarUploadTip: string;
  detailCustomAvatarReset: string;
  detailCustomAvatarResetTip: string;
  tipThemeSelect: string;
  tipPetMode: string;
  tipOfficeMode: string;
  tipRoam: string;
  tipStream: string;
  tipStudio: string;
  tipAtmosphere: (modeLabel: string) => string;
  tipWeather: (modeLabel: string) => string;
  tipSound: (modeLabel: string) => string;
  tipFocus: string;
  tipCollab: string;
  tipZones: string;
  tipPhoto: string;
  tipReport: string;
  tipRedact: string;
  tipLanguage: string;
  tipDemo: string;
  tipShortcuts: string;
  tipRefresh: string;
  tipResetSeats: string;
  tipFilterPreset: (preset: 'all' | 'working' | 'needs_you' | 'error' | 'workers') => string;
  tipSearchInput: string;
  tipSearchClear: string;
  tipQuickSendTarget: string;
  tipQuickSendSend: string;
  tipZoomOut: string;
  tipZoomReset: (pct: number) => string;
  tipZoomIn: string;
  tipFollowCam: string;
  tipRoamHighFive: string;
  tipRoamCoffee: string;
  tipTimelineLive: string;
  tipTimelinePlay: string;
  tipTimelineTimelapse: string;
  tipTimelineSpeed: (speed: number) => string;
  tipTimelineDrawer: string;
  tipSwitchCharacter: (displayName: string, roleHint: string) => string;
  needsYouCardTitle: string;
  needsYouRecommendedBadge: string;
  needsYouCustomPlaceholder: string;
  needsYouSendReply: string;
  needsYouSending: string;
  needsYouReadOnlyHint: string;
  needsYouCopyReply: string;
  needsYouCopiedReply: string;
  needsYouJumpTerminal: string;
  needsYouRedactedPrompt: string;
  needsYouReplySentToast: (botName: string, itemNumber: number) => string;
  needsYouReplyFailedToast: (reason: string) => string;
  needsYouFallbackFocusedToast: (botName: string, itemNumber: number) => string;
  needsYouFallbackCopyOnlyToast: (botName: string, itemNumber: number) => string;
  needsYouFallbackManualToast: (botName: string, itemNumber: number) => string;
  needsYouReplyDisabledError: string;
  needsYouUnknownItemError: string;
  deliveryErrorNoActiveSenderTerminal: string;
  deliveryErrorAgentSendUnsupported: string;
  deliveryErrorNoChatSession: string;
  deliveryErrorAgentUnknown: string;
  deliveryErrorTerminalAgentRefused: string;
  deliveryErrorChatOpenFailed: string;
  deliveryErrorTimeout: string;
  deliveryErrorCliUnavailable: string;
  deliveryErrorRequestFailed: string;
  deliveryErrorGeneric: string;
  watchdogBadge: (minutes: number) => string;
  watchdogStuckTitle: (minutes: number) => string;
  watchdogStuckDetail: (statusLabel: string, tool: string | null, task: string | null) => string;
  watchdogStuckRedactedDetail: (minutes: number) => string;
  notifyStuckTitle: (botName: string, minutes: number) => string;
  notifyStuckBody: (task: string | null, tool: string | null, minutes: number) => string;
  notifyStuckTitleRedacted: string;
  notifyStuckBodyRedacted: (seq: number, minutes: number) => string;
  reportCopyStandup: string;
  reportStandupPreviewTitle: string;
  standupTitle: string;
  standupColumns: {
    bot: string;
    estWork: string;
    completed: string;
    needsYou: string;
    stuck: string;
    status: string;
  };
  standupNoBots: string;
  raidButton: string;
  raidButtonTitle: string;
  tipRaid: string;
  shortcutToggleRaid: string;
  raidModalTitle: string;
  raidModalSubtitle: string;
  raidClose: string;
  raidBossNames: Record<BossKind, string>;
  raidBossTriggers: Record<BossKind, string>;
  raidPracticeTag: string;
  raidCalmTitle: string;
  raidCalmDesc: string;
  raidSuppressedNote: (reason: 'off' | 'replay' | 'pet' | 'broadcast' | 'theater') => string;
  raidCoopStrike: string;
  raidSummonPractice: string;
  raidTopContributor: (name: string, dmg: number) => string;
  raidTopContributorNone: string;
  raidCritLabel: (dmg: number) => string;
  raidVictoryBanner: (bossName: string) => string;
  raidRespawnCooldown: (secs: number) => string;
  raidPomoSectionTitle: string;
  raidPomoStart: string;
  raidPomoPause: string;
  raidPomoResume: string;
  raidPomoStop: string;
  raidPomoPresetLabel: (mins: number) => string;
  raidPomoRunningBadge: (hms: string) => string;
  raidPomoPausedBadge: (hms: string) => string;
  raidPomoCompletedToast: (mins: number) => string;
  raidStatsSectionTitle: string;
  raidStatsDemoNote: string;
  raidStatCleared: string;
  raidStatPomodoros: string;
  raidStatFocusMin: string;
  raidStatDamage: string;
  raidStatStreak: (current: number, best: number) => string;
  raidHudCalm: string;
  raidHudClickTip: string;
  reportSectionBossRaid: string;
  reportBossRaidSummary: (
    cleared: number,
    pomodoros: number,
    focusMin: number,
    damage: number,
    streak: number,
    bestStreak: number
  ) => string;
  shortcutToggleTheater: string;
  toolbarTheater: string;
  toolbarTheaterTitle: string;
  tipTheater: string;
  theaterTitle: string;
  theaterSubtitle: string;
  theaterClose: string;
  theaterRepoLabel: string;
  theaterRangeLabel: string;
  theaterRangeOption: (days: 7 | 14 | 30) => string;
  theaterDemoRepoOption: string;
  theaterStartAction: string;
  theaterWatchDemoAction: string;
  theaterExitAction: string;
  theaterRefreshAction: string;
  theaterLoading: string;
  theaterNoReposNote: string;
  theaterEmptyCommitsNote: string;
  theaterPrivacyNote: string;
  theaterModeActiveBadge: string;
  theaterMainBranchHub: string;
  theaterPlay: string;
  theaterPause: string;
  theaterRestart: string;
  theaterPrevCommit: string;
  theaterNextCommit: string;
  theaterSwitchRepo: string;
  theaterSpeedTitle: (speed: number) => string;
  theaterScrubLabel: string;
  theaterCommitCounter: (current: number, total: number) => string;
  theaterStatsLine: (files: number, ins: number, del: number) => string;
  theaterMilestoneTag: string;
  theaterErrorTitle: string;
  toolCategoryLabels: Record<ToolActivityCategory, string>;
  liveToolActivityPrefix: (label: string) => string;
  reportSectionSessions: string;
  reportSessionsNone: string;
  reportSessionsSummary: (
    s24: number,
    s7: number,
    tok24: string,
    tok7: string,
    msg24: number,
    running: number
  ) => string;
  reportSessionsByAgentLabel: string;
  reportSessionsByBotLabel: string;
  reportSessionsEntry: (label: string, s24: number, s7: number, tok7: string) => string;
  reportSessionsTruncatedNote: string;
  reportSaveMarkdown: string;
  reportSavedToast: string;
  reportSaveFailedToast: string;
  photoSaveFailedToast: string;
  creatorErrorPackExport: string;
};

export const UI_STRINGS: Readonly<Record<UiLocale, UiDictionary>> = {
  en: {
    appTitlePanel: 'Bot World',
    appTitleEditor: 'Bot World Office',
    themeAriaLabel: 'Office Theme',
    themeShort: {
      startup_office: 'Startup',
      corporate_office: 'Corporate',
      cozy_cafe: 'Cafe',
      cyber_ops: 'Cyber Ops',
    },
    themeFull: {
      startup_office: 'Startup Office',
      corporate_office: 'Corporate Office',
      cozy_cafe: 'Cozy Cafe',
      cyber_ops: 'Cyber Ops',
    },
    landmarks: {
      bossDesk: 'Owner Desk',
      officeDoor: 'Entrance',
      automationBoard: 'Automation Board',
    },
    redactOn: 'Redact',
    redactOff: 'Redact',
    refresh: 'Refresh',
    langToggleText: 'EN',
    langToggleTitle: 'Switch language (EN / 한국어 / 中文)',
    connecting: 'Connecting',
    offline: 'Offline',
    connectedBots: (count) => `Connected · ${count} ${count === 1 ? 'bot' : 'bots'}`,
    offlineRetry: (secs) => `Offline (${secs}s)`,
    boardHint:
      'Open New File → New Bot World Board (.botworld) for the wide office view and 24h timeline scrubber.',
    tabDetail: 'Bot Details',
    tabTimeline: 'Event Timeline',
    backToLive: 'Back to LIVE',
    docSynced: '.botworld synced',
    docReadOnly: 'Read-only board',
    live: 'LIVE',
    replay: 'REPLAY',
    play: '▶ Play',
    pause: '❚❚ Pause',
    speedAriaLabel: 'Playback speed',
    scrubberAriaLabel: '24-hour timeline scrubber',
    eventLog: 'Event Log',
    stageOverlayLive: 'LIVE · Click a bot',
    stageOverlayOffline: 'Waiting offline',
    stageOverlayHover: (botName) => `${botName} · Click for details`,
    stageOverlayReplay: (hms) => `REPLAY · ${hms}`,
    badgeWorking: '▶ Working',
    badgeIdle: '● Idle',
    badgeWaiting: '… Waiting',
    badgeBlocked: '■ Blocked',
    badgeNeedsYou: (optionsCount) => (optionsCount > 0 ? `★ Needs You (${optionsCount})` : '★ Needs You'),
    badgeError: '! Error',
    badgePaused: 'Zzz Paused',
    badgeRemote: '? Remote',
    calloutNeedsOwner: (count) =>
      count > 1 ? `▲ Needs You (${count}) · Owner` : '▲ Needs You · Owner',
    privateLabel: 'Private',
    errorHiddenLabel: 'Error details hidden',
    interruptedLabel: 'Interrupted',
    automationDispatchFailedLabel: 'Automation failed',
    workerGeneric: 'Worker',
    workerNumbered: (seq) => `Worker #${seq}`,
    workerWithProvider: (provider) => `Worker(${provider})`,
    botGeneric: 'Bot',
    botNumbered: (seq) => `Bot #${seq}`,
    machineNumbered: (seq) => `Machine #${seq}`,
    machineOffline: (name) => `${name} (offline)`,
    ownerActor: 'Owner',
    unknownActor: 'Unknown',
    automationGeneric: 'Automation',
    automationNumbered: (idx) => `Automation #${idx}`,
    selectBotTitle: 'Select a bot',
    noBotsTitle: 'No bots active yet',
    selectBotDescWithBots:
      'Click a bot on the office canvas to inspect active tasks, recent requests/replies, open items, sub-workers, and switch among 10 character avatars.',
    selectBotDescEmpty:
      'No bots yet. Create a bot in Orca and it will take a desk here automatically.',
    demoButton: 'Demo',
    tryDemoOffice: 'Try Demo Office',
    exitDemoOffice: 'Exit Demo',
    demoModeBadge: (count) => `Demo · ${count} bots`,
    demoModeHint:
      'Simulated demo office (read-only preview). Click Exit Demo to return to live Orca status.',
    avatarAlt: (name) => `${name} character`,
    redactSpecialtyHidden: 'Redact mode active: specialty hidden',
    closeDetailAria: 'Close details',
    sectionActiveTask: 'Active Task',
    needsDecisionPrefix: (prompt) => `Needs decision: ${prompt}`,
    noActiveTask: 'No active task',
    usingToolPrefix: (tool) => `Tool: ${tool}`,
    sectionPairedMachine: 'Paired Machine',
    pairedMachineNote:
      'This bot runs on a paired machine. You cannot see what it is doing or message it from here.',
    pairedMachineOfflineNote:
      'This machine did not answer the last check, so this may be out of date.',
    sectionSwitchCharacter: 'Switch Character (10)',
    sectionRecentMessages: 'Recent Requests / Replies',
    noRecentMessages: 'No recent requests or replies',
    msgTypeLabels: {
      handoff: 'Handoff',
      question: 'Question',
      worker_done: 'Done',
      escalation: 'Escalation',
      approval_closed: 'Approval',
      status: 'Report/Reply',
    },
    msgTypeDefault: 'Message',
    msgTypeFallback: (typeLabel) => `${typeLabel} message`,
    msgRedactedSummary: (botName, typeLabel) => `${botName} · Private ${typeLabel}`,
    sectionOpenItems: 'Open Items',
    noOpenItems: 'No open items',
    itemStatusLabels: {
      needs_you: 'Needs You',
      in_progress: 'In Progress',
      planned: 'Planned',
      done: 'Done',
      canceled: 'Canceled',
    },
    sectionWorkers: 'Sub-Workers',
    noWorkers: 'No sub-workers',
    livenessLabels: {
      Live: 'Live',
      Exited: 'Exited',
      Unverifiable: 'Unverifiable',
    },
    workerStateLabels: {
      working: 'Working',
      idle: 'Idle',
      blocked: 'Blocked',
      waiting: 'Waiting',
      done: 'Done',
      succeeded: 'Done',
      failed: 'Failed',
      canceled: 'Canceled',
      exited: 'Exited',
      released: 'Released',
    },
    workerRedactedDetail: (botName, stateLabel) => `${botName} · [Private Task] · ${stateLabel}`,
    noTaskDetails: 'No task details',
    sectionAutomations: 'Automations',
    noAutomations: 'No linked automations',
    autoCompletedNoReply: 'Done (No Reply)',
    autoCompleted: 'Done',
    autoFailed: 'Failed',
    autoIdle: 'Idle',
    autoDisabled: 'Disabled',
    noEventsRecorded: 'No events recorded yet.',
    recordedEventFallback: 'Recorded event',
    cmdOpenResult: (botCount) => `Bot World active (${botCount} ${botCount === 1 ? 'bot' : 'bots'})`,
    cmdRefreshResult: (botCount) =>
      `Bot World refreshed (${botCount} ${botCount === 1 ? 'bot' : 'bots'})`,
    statusBarOfflineRedacted: 'Bot World · Redacted · Offline',
    statusBarOffline: 'Bot World (Offline)',
    statusBarOfflineTooltipRedacted: 'Redact mode active · Offline',
    statusBarOfflineTooltip: 'Waiting for Orca runtime connection',
    statusBarBrand: 'Bot World',
    statusBarRedactedTag: 'Redacted',
    atmosphereAriaLabel: 'Office Atmosphere',
    atmosphereModes: {
      auto: 'Auto',
      day: 'Day',
      sunset: 'Sunset',
      night: 'Night',
    },
    atmosphereToggleTitle: (modeLabel) => `Cycle atmosphere (${modeLabel}) [A]`,
    themeToggleTitle: 'Switch office theme [T]',
    redactToggleTitle: 'Toggle redact mode [R]',
    demoToggleTitle: 'Toggle Demo Office [D]',
    playToggleTitle: 'Play / Pause replay [Space]',
    shortcutsTitle: 'Keyboard Shortcuts',
    shortcutsSubtitle: 'Press a key anywhere outside text inputs',
    shortcutsButtonTitle: 'Keyboard shortcuts [?]',
    shortcutsClose: 'Close',
    shortcutToggleTheme: 'Toggle theme',
    shortcutToggleRedact: 'Toggle redact mode',
    shortcutSwitchLanguage: 'Switch language',
    shortcutCycleAtmosphere: 'Cycle atmosphere',
    shortcutToggleDemo: 'Toggle demo office',
    shortcutTogglePlay: 'Play / Pause replay',
    shortcutToggleReport: '24h Office Report',
    shortcutClearOrClose: 'Clear selection / Close',
    shortcutShowHelp: 'Show shortcuts',
    resetSeats: 'Reset Seats',
    resetSeatsTitle: 'Reset custom bot seat positions to theme defaults',
    reportButton: 'Report',
    reportButtonTitle: '24h Office Digest Report [I]',
    reportTitle: '24h Office Digest',
    reportSubtitle: (windowHours, generatedHms) => `Last ${windowHours}h · Updated ${generatedHms}`,
    reportRedactedBadge: 'Redacted',
    reportRedactedNotice:
      'Aggregate counts & bot aliases only (bot names, task titles, tools, and sensitive summaries masked).',
    reportCopyMarkdown: 'Copy Markdown',
    reportCopied: 'Copied!',
    reportClose: 'Close',
    reportKpiTotalEvents: 'Total Events',
    reportKpiWorkerRuns: 'Sub-Worker Runs',
    reportKpiCollaborations: 'Collaborations',
    reportKpiAutoSuccess: 'Automation Rate',
    reportAutoCountSub: (succeeded, total) => `${succeeded}/${total} runs`,
    reportAutoNone: 'No runs',
    reportActiveBotsMeta: (active, total, needsOwner) =>
      `Active bots: ${active}/${total} · Needs you: ${needsOwner}`,
    reportSectionTopBots: 'Top Active Bots (24h)',
    reportNoBotActivity: 'No bot activity recorded in the last 24h.',
    reportBotEventCount: (count, pct) => `${count} (${pct}%)`,
    reportSectionHourly: '12-Hour Activity Trend',
    reportSectionBadges: 'Daily MVP & Office Badges',
    reportNoBadges: 'No office badges earned yet in the last 24h.',
    focusButton: 'Focus',
    focusButtonTitle: 'Focus urgent or active bot [N]',
    followButton: 'Follow',
    followButtonActive: 'Following',
    followButtonTitle: 'Toggle follow cam on selected bot [F]',
    zoomInTitle: 'Zoom in',
    zoomOutTitle: 'Zoom out',
    zoomResetTitle: (pct) => `Zoom ${pct}% · Click to reset [0]`,
    collabButton: 'Collab',
    collabButtonTitle: 'Toggle collaboration network overlay [C]',
    filterPresetLabels: {
      all: 'All',
      working: 'Working',
      needs_you: 'Needs You',
      error: 'Error',
      workers: 'Workers',
    },
    searchPlaceholder: 'Search bots… [/]',
    searchClearTitle: 'Clear search [Esc]',
    filterMatchCount: (matched, total) => `${matched}/${total}`,
    sectionBadges: 'Office Badges (24h)',
    badgeMvpLabel: 'Daily MVP',
    badgeMvpDesc: 'Highest 24h activity score',
    badgeDelegatorLabel: 'Top Delegator',
    badgeDelegatorDesc: 'Most sub-worker delegations',
    badgeNightOwlLabel: 'Night Owl',
    badgeNightOwlDesc: 'Active during night hours (21:00–04:59)',
    badgeSteadyLabel: 'Error-Free Streak',
    badgeSteadyDesc: 'Active with zero error events in 24h',
    shortcutFocusUrgent: 'Focus urgent / active bot',
    shortcutToggleFollow: 'Toggle follow cam',
    shortcutResetCamera: 'Reset camera zoom & pan',
    shortcutFocusSearch: 'Search bots',
    shortcutToggleCollab: 'Toggle collaboration network',
    weatherAriaLabel: 'Office Weather',
    weatherModes: {
      auto: 'Auto',
      clear: 'Clear',
      rain: 'Rain',
      snow: 'Snow',
      starlight: 'Stars',
    },
    weatherToggleTitle: (modeLabel) => `Cycle weather (${modeLabel}) [W]`,
    soundAriaLabel: 'Office Sound',
    soundModes: {
      off: 'Off',
      chimes: 'Chimes',
      ambient: 'Ambient',
    },
    soundToggleTitle: (modeLabel) => `Cycle sound (${modeLabel}) [M]`,
    milestoneBannerText: (count) => `🎉 Milestone: ${count} Tasks Completed!`,
    followNoMatchNotice: 'No bots match active filter',
    shortcutCycleWeather: 'Cycle weather effect',
    shortcutToggleSound: 'Cycle sound mode',
    photoButton: 'Photo',
    photoButtonTitle: 'Save PNG photo card snapshot [P]',
    photoSavedToast: 'Photo card saved',
    photoCardKpiBots: 'Bots',
    photoCardKpiWorking: 'Working',
    photoCardKpiWorkers: 'Workers',
    photoCardKpiEvents24h: '24h Events',
    photoCardRedactedBadge: '🛡 REDACTED',
    timelapseButton: 'Timelapse',
    timelapseButtonTitle: '10-second daily timelapse replay',
    reportSectionWeekly: '7-Day Weekly Trend',
    reportWeeklyColumns: {
      date: 'Date',
      events: 'Events',
      tasksDone: 'Tasks Done',
      workers: 'Workers',
      collaborations: 'Collaborations',
    },
    zonesButton: 'Zones',
    zonesButtonTitle: 'Manage office team zones [Z]',
    zonesModalTitle: 'Team Zones',
    zonesModalSubtitle: 'Saved in .botworld · Press Z to toggle floor overlay',
    zonesModalPanelSubtitle: 'Session floor overlay · Press Z to toggle',
    zonesVisibleOn: 'Show Zones: ON',
    zonesVisibleOff: 'Show Zones: OFF',
    zonesLoadPreset: 'Load Starter Pods (3)',
    zonesClearAll: 'Clear All',
    zonesAddButton: 'Add Zone',
    zonesLabelPlaceholder: 'Zone name (e.g. Security Pod)',
    zonesColorAriaLabel: 'Zone color',
    zonesEmptyNote: 'No team zones yet. Load the 3-pod starter preset or add a custom zone.',
    zonesLimitNote: (max) => `Maximum of ${max} zones reached.`,
    zonesDeleteTitle: 'Delete zone',
    zonesClose: 'Close',
    zoneRedactedLabel: (index) => `Zone #${index}`,
    zoneColorNames: {
      cyan: 'Cyan',
      amber: 'Amber',
      violet: 'Violet',
      emerald: 'Emerald',
      rose: 'Rose',
    },
    shortcutTakePhotoCard: 'Save PNG photo card',
    shortcutToggleZones: 'Toggle team zones overlay',
    viewModeOfficeButton: 'Office',
    viewModePetButton: 'Pet',
    viewModeToggleTitle: (currentMode) =>
      currentMode === 'pet'
        ? 'Switch to Isometric Office [G]'
        : 'Switch to Pocket Pet Terrarium [G]',
    shortcutToggleViewMode: 'Toggle Office / Pocket Pet view',
    petOverlayHint: 'Pocket Pet · Click a pet to headpat',
    petActionCoffee: 'Coffee',
    petActionBall: 'Ball',
    petActionTreat: 'Treat',
    petActionCoffeeTitle: 'Drop a steaming coffee cup into the terrarium',
    petActionBallTitle: 'Toss a bouncy toy ball for pets to chase',
    petActionTreatTitle: 'Drop a cookie treat for a nearby pet',
    petKnockLabel: 'knock!',
    petNeedsYouSign: 'Needs You',
    petReactionsHeadpat: ['Thanks!', 'Ready to help!', 'Purr~'],
    petReactionCoffee: 'Mmm, coffee!',
    petReactionTreat: 'Yum!',
    petReactionBall: 'Wheee!',
    petReactionDone: 'All done!',
    petReactionQuickMsg: 'Got it!',
    teleportTerminalButton: '↗ Terminal',
    teleportTerminalTitle: 'Focus this worker terminal in Orca',
    teleportWorkspaceButton: '↗ Workspace',
    teleportWorkspaceTitle: 'Open this worker workspace in Orca',
    teleportJumpActiveButton: '↗ Jump to Active Terminal',
    demoTeleportTerminalToast: 'Demo mode: would jump to worker terminal',
    demoTeleportWorkspaceToast: 'Demo mode: would open worker workspace',
    teleportFailedToast: (reason) =>
      reason ? `Unable to jump (${reason})` : 'Unable to jump to target in Orca',
    quickSendTitle: 'Quick Send',
    quickSendTargetAria: 'Target bot',
    quickSendSelectTargetOption: 'Select target bot…',
    quickSendTargetLostTooltip:
      'Previous target bot is no longer available. Select a bot before sending.',
    quickSendPlaceholder: 'Message selected bot… (Enter to send)',
    quickSendButton: '✈ Send',
    quickSendSending: 'Sending…',
    quickSendReadOnlyBadge: 'Read-only',
    quickSendDisabledTooltip:
      'Read-only by default. Enable "Allow Quick Send to Bots" in Plugin Settings (or try Demo Mode!).',
    quickSendDisabledError:
      'Quick Send is disabled. Enable "Allow Quick Send to Bots" in Plugin Settings.',
    quickSendRateLimitedError: 'Please wait 2 seconds before messaging this bot again.',
    quickSendUnknownBotError: 'Target bot was not found in the live snapshot.',
    quickSendInvalidError: 'Message must be 1–500 characters without control characters.',
    quickSendFailedToast: (reason) => `Quick Send failed: ${reason}`,
    quickSendSentToast: (botName) => `Sent to ${botName}`,
    quickSendFallbackFocusedToast: (botName) =>
      `Switched to ${botName}'s chat tab and copied your message. Paste to send.`,
    quickSendFallbackCopyOnlyToast: (botName) =>
      `Copied message. Move to ${botName}'s chat tab and paste to send.`,
    quickSendFallbackManualToast: (botName) =>
      `Direct send is unavailable; kept your text. Copy it and paste in ${botName}'s chat tab.`,
    quickSendChips: [
      { label: 'Status check', prompt: 'Status check: please share a brief progress update.' },
      { label: 'Review PR', prompt: 'Please review the latest PR and summarize key findings.' },
      { label: 'Run tests', prompt: 'Please run the test suite and report any failures.' },
    ],
    quickSendDemoReply: 'On it! Checking your request now.',
    quickSendRedactedBubble: '✉ Quick message',
    rpgSectionTitle: 'Bot Level & Desk Prop',
    rpgLevelBadge: (level, title) => `Lv.${level} · ${title}`,
    rpgXpProgress: (xp, nextXp) => `${xp} / ${nextXp} XP`,
    rpgLevelTitles: ['Intern', 'Junior', 'Engineer', 'Senior', 'Staff', 'Archmage'],
    rpgDeskPropTitle: 'Desk Prop',
    rpgPropLabels: {
      none: 'None',
      rubber_duck: 'Rubber Duck',
      mini_plant: 'Mini Plant',
      mech_keyboard: 'Mech Keyboard',
      dual_monitor: 'Dual Monitor',
      cat_plush: 'Desk Cat',
      gold_trophy: 'Gold Trophy',
    },
    rpgPropLockedHint: (unlockLevel) => `Unlocks at Lv.${unlockLevel}`,
    rpgLevelUpBubble: (level) => `⭐ Lv.${level} UP!`,
    reportSectionRpg: 'Bot Growth & Levels',
    reportNoRpgBots: 'No bot XP recorded yet.',
    roamButton: 'Roam',
    roamButtonTitle: 'Toggle Owner Roaming mode [V]',
    ownerTag: 'YOU',
    roamHudHighFive: '[H] 🙌 High-Five (+8 XP)',
    roamHudCoffee: '[K] ☕ Hand Coffee (+10 XP)',
    roamReactionHighFive: 'Nice! 🙌',
    roamReactionCoffee: 'Thanks for the coffee! ☕',
    shortcutToggleRoam: 'Toggle Owner Roaming mode',
    shortcutHighFive: 'High-Five nearby bot (Roaming)',
    shortcutHandCoffee: 'Hand coffee to nearby bot (Roaming)',
    banterPairs: [
      { a: 'Did anyone see my semicolon?', b: 'Check behind the coffee mug!' },
      { a: 'Refill break?', b: 'Oat latte please!' },
      { a: 'Tests are all green!', b: "Don't jinx it!" },
      { a: 'Is it Friday yet?', b: 'Almost—just two more PRs!' },
      { a: 'How is the build looking?', b: 'Smooth sailing so far!' },
      { a: 'Time for a quick stretch!', b: 'Shoulders back, deep breath!' },
      { a: 'Who ordered extra pixels?', b: 'Fresh from the sprite oven!' },
      { a: 'Cache is warm and cozy.', b: 'Best kind of afternoon!' },
      { a: 'Zero warnings on lint!', b: 'Frame that and hang it up!' },
      { a: 'Need a rubber duck?', b: 'Always ready to listen!' },
      { a: 'Another clean deploy!', b: 'High-fives all around!' },
      { a: 'Lo-fi beats on deck?', b: 'Volume set to cozy!' },
    ],
    notifyNeedsYouTitle: (botName) => `Bot World: ${botName} needs you`,
    notifyNeedsYouBody: (prompt) => prompt || 'Approval or reply requested.',
    notifyNeedsYouTitleRedacted: 'Bot World: Bot needs your attention',
    notifyNeedsYouBodyRedacted: (seq) => `Bot #${seq} requires review.`,
    notifyErrorTitle: (botName) => `Bot World: ${botName} error`,
    notifyErrorBody: (message) => message || 'Bot entered an error state.',
    notifyErrorTitleRedacted: 'Bot World: Bot encountered an error',
    notifyErrorBodyRedacted: (seq) => `Bot #${seq} reported an error.`,
    broadcastButton: 'Stream',
    broadcastButtonTitle: 'Chroma-key Broadcast Pet Bar for OBS & screen recording [B]',
    shortcutToggleBroadcast: 'Toggle Broadcast Chroma Bar',
    broadcastChromaLabels: {
      green: 'Chroma Green (#00b140)',
      blue: 'Chroma Blue (#0047bb)',
      black: 'Pure Black (#000000)',
      charcoal: 'Soft Charcoal (#11141b)',
    },
    broadcastRedactOn: 'Masked',
    broadcastRedactOff: 'Redact',
    broadcastExitButton: 'Exit',
    broadcastExitTip: 'Exit Broadcast mode',
    petExitButton: 'Office',
    petExitTip: 'Return to Isometric Office',
    studioButton: 'Studio',
    studioButtonTitle: 'Creator Studio: custom avatars, backgrounds & packs [U]',
    shortcutToggleCreatorStudio: 'Open Creator Studio',
    creatorModalTitle: 'Creator Studio',
    creatorModalSubtitle: 'Customize bot avatars, stage background, or share .botworld-pack.json',
    creatorClose: 'Close',
    creatorTabAvatars: 'Bot Avatars',
    creatorTabAvatarsTip: 'Upload or reset custom 128×128 raster avatars per bot',
    creatorTabBackground: 'Office Background',
    creatorTabBackgroundTip: 'Upload or reset a custom 1600×1000 stage backdrop',
    creatorSelectBotAria: 'Select bot for custom avatar',
    creatorSelectBotTip: 'Choose which bot receives the uploaded avatar',
    creatorResetAvatar: 'Reset Avatar',
    creatorResetAvatarTip: 'Restore default pixel sprite for this bot',
    creatorAvatarDropTitle: 'Drop PNG, JPEG, or WebP here (or click to browse)',
    creatorAvatarDropSub: 'Center-cropped to 128×128 PNG (max 4 MB raw, SVG blocked)',
    creatorAvatarDropTip: 'Drop or pick a raster image for this bot avatar',
    creatorAvatarPreviewAlt: 'Custom bot avatar preview',
    creatorBgDropTitle: 'Drop stage background image here (or click to browse)',
    creatorBgDropSub: 'Aspect-fitted up to 1600×1000 JPEG (max 4 MB raw, SVG blocked)',
    creatorBgDropTip: 'Drop or pick a custom office stage backdrop',
    creatorBgPreviewAlt: 'Custom office background preview',
    creatorResetBg: 'Reset to Theme Default',
    creatorResetBgTip: 'Remove custom background and restore theme artwork',
    creatorExportPack: 'Export Pack',
    creatorExportPackTip: 'Download current custom avatars and background as .botworld-pack.json',
    creatorImportPack: 'Import Pack',
    creatorImportPackTip: 'Load a validated .botworld-pack.json creator pack',
    creatorResetAll: 'Reset All',
    creatorResetAllTip: 'Clear all custom avatars and background',
    creatorNoBots: 'No bots in the current snapshot yet.',
    creatorStatusSaved: 'Saved custom asset.',
    creatorStatusReset: 'Restored default artwork.',
    creatorStatusPackExported: 'Exported .botworld-pack.json',
    creatorStatusPackImported: (count) => `Imported creator pack (${count} avatars).`,
    creatorErrorType: 'Only PNG, JPEG, and WebP images are supported (SVG/HTML rejected).',
    creatorErrorSize: 'File is too large (max 4 MB raw upload; packed limits apply).',
    creatorErrorDecode: 'Could not decode image file.',
    creatorErrorPack: 'Invalid or oversized .botworld-pack.json file.',
    detailCustomAvatarUploadTip: 'Drop an image here or click Studio to set a custom avatar',
    detailCustomAvatarReset: 'Reset Avatar',
    detailCustomAvatarResetTip: 'Restore the default pixel character sprite for this bot',
    tipThemeSelect: 'Switch office backdrop theme',
    tipPetMode: 'Switch to Pocket Pet Terrarium',
    tipOfficeMode: 'Return to Isometric Office view',
    tipRoam: 'Walk around the office as Owner (WASD / double-click floor)',
    tipStream: 'Open OBS-ready Chroma-Key Broadcast Pet Bar',
    tipStudio: 'Customize avatars, stage background, and export packs',
    tipAtmosphere: (modeLabel) => `Cycle time-of-day lighting (${modeLabel})`,
    tipWeather: (modeLabel) => `Cycle ambient weather effect (${modeLabel})`,
    tipSound: (modeLabel) => `Cycle cozy office soundscape (${modeLabel})`,
    tipFocus: 'Spotlight next urgent or active bot',
    tipCollab: 'Toggle 24h bot collaboration network overlay',
    tipZones: 'Configure team floor zones',
    tipPhoto: 'Save a PNG photo card of the current office state',
    tipReport: 'View 24h office digest & weekly trend',
    tipRedact: 'Mask sensitive bot names, tasks, tools, and logs',
    tipLanguage: 'Switch interface language (EN / 한국어 / 中文)',
    tipDemo: 'Preview Bot World with a simulated live office',
    tipShortcuts: 'Show keyboard shortcuts',
    tipRefresh: 'Poll live Orca status now',
    tipResetSeats: 'Reset dragged bot desks to theme defaults',
    tipFilterPreset: (preset) => {
      switch (preset) {
        case 'all':
          return 'Show all bots on stage';
        case 'working':
          return 'Filter to bots currently working';
        case 'needs_you':
          return 'Filter to bots awaiting your approval or blocked';
        case 'error':
          return 'Filter to bots in an error state';
        case 'workers':
          return 'Filter to bots with active sub-workers';
      }
    },
    tipSearchInput: 'Filter bots by name, task, tool, or alias',
    tipSearchClear: 'Clear bot search filter',
    tipQuickSendTarget: 'Choose which bot receives your quick message',
    tipQuickSendSend: 'Send quick message to selected bot',
    tipZoomOut: 'Zoom camera out',
    tipZoomReset: (pct) => `Camera zoom ${pct}% — click to reset`,
    tipZoomIn: 'Zoom camera in',
    tipFollowCam: 'Lock camera to follow the selected bot',
    tipRoamHighFive: 'Give a nearby bot a high-five (+8 XP)',
    tipRoamCoffee: 'Hand coffee to a nearby bot (+10 XP)',
    tipTimelineLive: 'Jump back to live real-time state',
    tipTimelinePlay: 'Play or pause 24h timeline replay',
    tipTimelineTimelapse: 'Play 10-second 24h daily timelapse',
    tipTimelineSpeed: (speed) => `Set replay playback speed to ${speed}x`,
    tipTimelineDrawer: 'Toggle 24h event log drawer',
    tipSwitchCharacter: (displayName, roleHint) => `${displayName} · ${roleHint}`,
    needsYouCardTitle: 'Needs You · Quick Decision',
    needsYouRecommendedBadge: 'Recommended',
    needsYouCustomPlaceholder: 'Type a custom reply…',
    needsYouSendReply: 'Reply',
    needsYouSending: 'Sending…',
    needsYouReadOnlyHint: 'Read-only mode: copy a reply or jump to terminal to respond in Orca.',
    needsYouCopyReply: 'Copy Reply',
    needsYouCopiedReply: 'Copied!',
    needsYouJumpTerminal: '↗ Jump to Terminal',
    needsYouRedactedPrompt: 'Decision required (details hidden in Redact mode).',
    needsYouReplySentToast: (botName, itemNumber) => `Sent decision reply to ${botName} (#${itemNumber})`,
    needsYouReplyFailedToast: (reason) => `Decision reply failed: ${reason}`,
    needsYouFallbackFocusedToast: (botName, itemNumber) =>
      `Switched to ${botName}'s chat tab and copied #${itemNumber} reply. Paste to send.`,
    needsYouFallbackCopyOnlyToast: (botName, itemNumber) =>
      `Copied #${itemNumber} reply. Move to ${botName}'s chat tab and paste to send.`,
    needsYouFallbackManualToast: (botName, itemNumber) =>
      `Direct send is unavailable; kept #${itemNumber} reply. Copy it and paste in ${botName}'s chat tab.`,
    needsYouReplyDisabledError:
      'Quick Reply is disabled. Enable "Allow Quick Send to Bots" in Plugin Settings.',
    needsYouUnknownItemError: 'Matching Needs You item was not found on this bot.',
    deliveryErrorNoActiveSenderTerminal:
      'Direct send requires an active chat session. Move to the bot chat tab and paste to send.',
    deliveryErrorAgentSendUnsupported:
      'Direct agent messaging is not supported in this Orca version.',
    deliveryErrorNoChatSession: 'No active chat session was found for this bot.',
    deliveryErrorAgentUnknown: 'Target bot chat session was not found.',
    deliveryErrorTerminalAgentRefused: 'Cannot send directly to a terminal-only agent.',
    deliveryErrorChatOpenFailed: 'Could not switch to the bot chat tab.',
    deliveryErrorTimeout: 'Request timed out. Please try again.',
    deliveryErrorCliUnavailable: 'Orca CLI or runtime is currently unavailable.',
    deliveryErrorRequestFailed: 'Request failed.',
    deliveryErrorGeneric: 'Unable to deliver message.',
    watchdogBadge: (minutes) => `⏳ ${minutes}m`,
    watchdogStuckTitle: (minutes) => `Stuck / Long-running (${minutes}m without change)`,
    watchdogStuckDetail: (statusLabel, tool, task) => {
      const parts = [statusLabel];
      if (tool) parts.push(`[${tool}]`);
      if (task) parts.push(task);
      return parts.join(' · ');
    },
    watchdogStuckRedactedDetail: (minutes) =>
      `No status/tool update for ${minutes}m (details hidden in Redact mode).`,
    notifyStuckTitle: (botName, minutes) => `Bot World: ${botName} stuck (${minutes}m)`,
    notifyStuckBody: (task, tool, minutes) => {
      const detail = [task, tool ? `[${tool}]` : null].filter(Boolean).join(' ');
      return detail
        ? `No progress for ${minutes}m — ${detail}`
        : `No status or tool change for ${minutes}m.`;
    },
    notifyStuckTitleRedacted: 'Bot World: Bot may be stuck',
    notifyStuckBodyRedacted: (seq, minutes) => `Bot #${seq} has had no progress for ${minutes}m.`,
    reportCopyStandup: 'Copy Standup MD',
    reportStandupPreviewTitle: 'Standup Markdown Preview',
    standupTitle: 'Daily Bot Standup Summary',
    standupColumns: {
      bot: 'Bot',
      estWork: 'Est. Work',
      completed: 'Done',
      needsYou: 'Needs You',
      stuck: 'Stuck',
      status: 'Status',
    },
    standupNoBots: 'No bot activity recorded for standup yet.',
    raidButton: 'Raid',
    raidButtonTitle: 'Boss Raid & Pomodoro Co-op [X]',
    tipRaid: 'Open Boss Raid & Pomodoro Co-op',
    shortcutToggleRaid: 'Toggle Boss Raid & Pomodoro Co-op',
    raidModalTitle: 'Boss Raid & Pomodoro Co-op',
    raidModalSubtitle: 'Team up with bots against office threats or run a Pomodoro focus sprint',
    raidClose: 'Close',
    raidBossNames: {
      error_blob: '503 Glitch Blob',
      stall_golem: 'Stall Stone Golem',
      ci_wyvern: 'Red-Build Spark Wyvern',
      sprint_titan: 'Sprint Deadline Titan',
    },
    raidBossTriggers: {
      error_blob: 'Triggered by Bot or Automation error',
      stall_golem: 'Triggered by stuck alert or 2+ Needs You bots',
      ci_wyvern: 'Triggered by multi-error (2+) or Pomodoro streak 2+',
      sprint_titan: 'Triggered by 4+ active bots/workers or Pomodoro sprint',
    },
    raidPracticeTag: 'Practice',
    raidCalmTitle: 'Office is Calm',
    raidCalmDesc: 'No threat boss is active. Start a Pomodoro sprint or summon a practice boss to test co-op attacks.',
    raidSuppressedNote: (reason) => {
      switch (reason) {
        case 'off':
          return 'Boss Raid is turned OFF in plugin settings (bossRaidMode = off).';
        case 'replay':
          return 'Boss Raid is paused during 24h timeline replay.';
        case 'pet':
          return 'Boss Raid is hidden while viewing Pocket Pet Terrarium.';
        case 'broadcast':
          return 'Boss Raid is hidden in Broadcast Chroma Bar mode.';
        case 'theater':
          return 'Boss Raid is paused while Git History Theater is playing.';
      }
    },
    raidCoopStrike: '⚡ Co-op Strike',
    raidSummonPractice: 'Summon Practice Boss',
    raidTopContributor: (name, dmg) => `Top striker: ${name} (${dmg} DMG)`,
    raidTopContributorNone: 'No bot strikes landed yet',
    raidCritLabel: (dmg) => `CRIT -${dmg}!`,
    raidVictoryBanner: (bossName) => `🏆 ${bossName} Defeated!`,
    raidRespawnCooldown: (secs) => `Next encounter cooldown: ${secs}s`,
    raidPomoSectionTitle: 'Pomodoro Co-op Sprint',
    raidPomoStart: 'Start Focus',
    raidPomoPause: 'Pause',
    raidPomoResume: 'Resume',
    raidPomoStop: 'Abandon',
    raidPomoPresetLabel: (mins) => `${mins}m`,
    raidPomoRunningBadge: (hms) => `🍅 Focus ${hms}`,
    raidPomoPausedBadge: (hms) => `⏸ Paused ${hms}`,
    raidPomoCompletedToast: (mins) => `🍅 ${mins}m Pomodoro completed! Streak +1`,
    raidStatsSectionTitle: 'Co-op Raid & Focus Stats',
    raidStatsDemoNote: 'Demo Office preview: stats stay in memory and are never saved to plugin storage.',
    raidStatCleared: 'Bosses Cleared',
    raidStatPomodoros: 'Pomodoros',
    raidStatFocusMin: 'Focus Minutes',
    raidStatDamage: 'Total Damage',
    raidStatStreak: (current, best) => `Streak: ${current} (Best: ${best})`,
    raidHudCalm: 'Co-op Raid',
    raidHudClickTip: 'Click boss to strike · Click HUD to manage Pomodoro Co-op',
    reportSectionBossRaid: 'Boss Raid & Pomodoro',
    reportBossRaidSummary: (cleared, pomodoros, focusMin, damage, streak, bestStreak) =>
      `Cleared ${cleared} · Pomodoros ${pomodoros} (${focusMin}m) · Damage ${damage} · Streak ${streak} (Best ${bestStreak})`,
    shortcutToggleTheater: 'Toggle Git History Theater',
    toolbarTheater: 'Theater',
    toolbarTheaterTitle: 'Git History Theater (Y)',
    tipTheater: 'Watch Git commit history in 30s office theater',
    theaterTitle: 'Git History Theater',
    theaterSubtitle: 'Watch local repository commits animate as a 30-second office show',
    theaterClose: 'Close',
    theaterRepoLabel: 'Repository',
    theaterRangeLabel: 'Time Range',
    theaterRangeOption: (days) => `Last ${days} days`,
    theaterDemoRepoOption: 'Demo Office Reel (24 commits)',
    theaterStartAction: 'Watch in Theater',
    theaterWatchDemoAction: 'Watch Demo Reel',
    theaterExitAction: 'Exit Theater',
    theaterRefreshAction: 'Refresh Repos',
    theaterLoading: 'Scanning git history...',
    theaterNoReposNote:
      'No local .git repositories detected. You can still play the built-in 24-commit Demo Reel.',
    theaterEmptyCommitsNote:
      'No commits found in the selected period. Try a wider range or the Demo Reel.',
    theaterPrivacyNote:
      'Read-only local git log (emails excluded, secrets scrubbed, never saved to storage).',
    theaterModeActiveBadge: 'THEATER',
    theaterMainBranchHub: 'main',
    theaterPlay: 'Play',
    theaterPause: 'Pause',
    theaterRestart: 'Restart',
    theaterPrevCommit: 'Prev',
    theaterNextCommit: 'Next',
    theaterSwitchRepo: 'Reel',
    theaterSpeedTitle: (speed) => `Playback speed ${speed}x`,
    theaterScrubLabel: 'Git Theater Scrubber',
    theaterCommitCounter: (current, total) => `${current}/${total} commits`,
    theaterStatsLine: (files, ins, del) => `${files} files  +${ins} / -${del}`,
    theaterMilestoneTag: 'MILESTONE',
    theaterErrorTitle: 'Could not load repository history',
    toolCategoryLabels: {
      read: 'Reading code',
      edit: 'Editing files',
      bash: 'Running command',
      search: 'Searching code',
      test: 'Running tests',
      web: 'Browsing web',
      git: 'Running git',
      mcp: 'Using MCP tool',
      tool: 'Using tool',
    },
    liveToolActivityPrefix: (label) => `Live: ${label}`,
    reportSectionSessions: 'Agent Sessions & Tokens (24h / 7d)',
    reportSessionsNone: 'No local session history metrics recorded yet.',
    reportSessionsSummary: (s24, s7, tok24, tok7, msg24, running) =>
      `24h: ${s24} sessions · ${msg24} msgs · ${tok24} tokens | 7d: ${s7} sessions · ${tok7} tokens | Running: ${running}`,
    reportSessionsByAgentLabel: 'By Agent',
    reportSessionsByBotLabel: 'By Local Bot',
    reportSessionsEntry: (label, s24, s7, tok7) =>
      `${label} — ${s24} (24h) / ${s7} (7d) · ${tok7} tok`,
    reportSessionsTruncatedNote: 'Showing latest 200 sessions (truncated).',
    reportSaveMarkdown: 'Save .md',
    reportSavedToast: 'Markdown report saved.',
    reportSaveFailedToast: 'Could not save Markdown report.',
    photoSaveFailedToast: 'Could not save photo card.',
    creatorErrorPackExport: 'Could not export pack.',
  },
  ko: {
    appTitlePanel: '봇 월드',
    appTitleEditor: '봇 월드 사무실',
    themeAriaLabel: '사무실 테마',
    themeShort: {
      startup_office: '스타트업',
      corporate_office: '대기업',
      cozy_cafe: '코지 카페',
      cyber_ops: '사이버',
    },
    themeFull: {
      startup_office: '스타트업 사무실',
      corporate_office: '대기업 사무실',
      cozy_cafe: '코지 카페',
      cyber_ops: '사이버 관제실',
    },
    landmarks: {
      bossDesk: '사장님 책상',
      officeDoor: '출입구',
      automationBoard: '자동화 보드',
    },
    redactOn: '가림',
    redactOff: '가림',
    refresh: '새로고침',
    langToggleText: '한',
    langToggleTitle: '언어 전환 (EN / 한국어 / 中文)',
    connecting: '연결 중',
    offline: '오프라인',
    connectedBots: (count) => `연결됨 · ${count}봇`,
    offlineRetry: (secs) => `오프라인 (${secs}s)`,
    boardHint: '넓은 전체 사무실 · 24h 스크러버는 새 파일 → 새 봇 월드 보드(.botworld)로 여세요.',
    tabDetail: '봇 상세',
    tabTimeline: '사건 타임라인',
    backToLive: 'LIVE 복귀',
    docSynced: '.botworld 동기화',
    docReadOnly: '읽기 전용 보드',
    live: 'LIVE',
    replay: 'REPLAY',
    play: '▶ 재생',
    pause: '❚❚ 일시정지',
    speedAriaLabel: '재생 배속',
    scrubberAriaLabel: '24시간 타임라인 스크러버',
    eventLog: '사건 로그',
    stageOverlayLive: 'LIVE · 봇 클릭 선택',
    stageOverlayOffline: '오프라인 대기',
    stageOverlayHover: (botName) => `${botName} · 클릭해 상세 보기`,
    stageOverlayReplay: (hms) => `REPLAY · ${hms}`,
    badgeWorking: '▶ 작업 중',
    badgeIdle: '● 대기',
    badgeWaiting: '… 응답',
    badgeBlocked: '■ 차단',
    badgeNeedsYou: (optionsCount) => (optionsCount > 0 ? `★ 결정 (${optionsCount})` : '★ 결정'),
    badgeError: '! 오류',
    badgePaused: 'Zzz 정지',
    badgeRemote: '? 원격',
    calloutNeedsOwner: (count) =>
      count > 1 ? `▲ 결정 대기 (${count}) · 사장님` : '▲ 결정 대기 · 사장님',
    privateLabel: '비공개',
    errorHiddenLabel: '오류 상세 가려짐',
    interruptedLabel: '중단됨',
    automationDispatchFailedLabel: '자동화 실행 전달 실패',
    workerGeneric: '도우미',
    workerNumbered: (seq) => `도우미 #${seq}`,
    workerWithProvider: (provider) => `도우미(${provider})`,
    botGeneric: '봇',
    botNumbered: (seq) => `봇 #${seq}`,
    machineNumbered: (seq) => `기기 #${seq}`,
    machineOffline: (name) => `${name} (오프라인)`,
    ownerActor: '사장님',
    unknownActor: '알 수 없음',
    automationGeneric: '정기 자동화',
    automationNumbered: (idx) => `정기 자동화 #${idx}`,
    selectBotTitle: '봇을 선택하세요',
    noBotsTitle: '아직 활성 봇이 없습니다',
    selectBotDescWithBots:
      '오피스 캔버스에서 봇을 클릭하면 진행 작업, 최근 요청/답변, 열린 항목, 소속 워커와 10종 캐릭터 교체를 볼 수 있습니다.',
    selectBotDescEmpty: '아직 생성된 봇이 없습니다. Orca에서 봇을 만들면 이곳 책상에 자동으로 배치됩니다.',
    demoButton: '데모',
    tryDemoOffice: '데모 오피스 체험',
    exitDemoOffice: '데모 종료',
    demoModeBadge: (count) => `데모 · 봇 ${count}개`,
    demoModeHint:
      "가상 데모 오피스(읽기 전용 미리보기)입니다. '데모 종료'를 누르면 실시간 Orca 상태로 돌아갑니다.",
    avatarAlt: (name) => `${name} 캐릭터`,
    redactSpecialtyHidden: '가림 모드 활성: 세부 분야 숨김',
    closeDetailAria: '상세 닫기',
    sectionActiveTask: '진행 중 작업',
    needsDecisionPrefix: (prompt) => `결정 필요: ${prompt}`,
    noActiveTask: '진행 중인 작업 없음',
    usingToolPrefix: (tool) => `사용 도구: ${tool}`,
    sectionPairedMachine: '페어링된 기기',
    pairedMachineNote:
      '이 봇은 페어링된 다른 기기에서 실행됩니다. 여기서는 작업 내용을 보거나 메시지를 보낼 수 없습니다.',
    pairedMachineOfflineNote:
      '이 기기가 마지막 확인에 응답하지 않아 정보가 최신이 아닐 수 있습니다.',
    sectionSwitchCharacter: '캐릭터 교체 (10종)',
    sectionRecentMessages: '최근 요청 / 답변',
    noRecentMessages: '최근 요청/답변 없음',
    msgTypeLabels: {
      handoff: '인계',
      question: '질문',
      worker_done: '완료',
      escalation: '개입',
      approval_closed: '승인',
      status: '보고/답변',
    },
    msgTypeDefault: '메시지',
    msgTypeFallback: (typeLabel) => `${typeLabel} 메시지`,
    msgRedactedSummary: (botName, typeLabel) => `${botName} · ${typeLabel} 메시지`,
    sectionOpenItems: '열린 항목',
    noOpenItems: '열린 항목 없음',
    itemStatusLabels: {
      needs_you: '결정 대기',
      in_progress: '진행 중',
      planned: '예정됨',
      done: '완료',
      canceled: '취소됨',
    },
    sectionWorkers: '소속 워커',
    noWorkers: '소속 워커 없음',
    livenessLabels: {
      Live: '실행 중',
      Exited: '종료',
      Unverifiable: '미확인',
    },
    workerStateLabels: {
      working: '작업 중',
      idle: '대기',
      blocked: '차단됨',
      waiting: '대기 중',
      done: '완료',
      succeeded: '완료',
      failed: '실패',
      canceled: '취소',
      exited: '종료',
      released: '해제',
    },
    workerRedactedDetail: (botName, stateLabel) => `${botName} · 도우미 · ${stateLabel}`,
    noTaskDetails: '세부 작업 없음',
    sectionAutomations: '정기 자동화',
    noAutomations: '연결된 정기 자동화 없음',
    autoCompletedNoReply: '완료 (이상 없음)',
    autoCompleted: '완료',
    autoFailed: '실패',
    autoIdle: '대기',
    autoDisabled: '비활성',
    noEventsRecorded: '아직 기록된 사건이 없습니다.',
    recordedEventFallback: '기록된 사건',
    cmdOpenResult: (botCount) => `봇 월드 활성 (${botCount}개 봇)`,
    cmdRefreshResult: (botCount) => `봇 월드 새로고침 완료 (${botCount}개 봇)`,
    statusBarOfflineRedacted: '봇 월드 · 가림 · 오프라인',
    statusBarOffline: '봇 월드 (오프라인)',
    statusBarOfflineTooltipRedacted: '가림 모드 활성 · 오프라인',
    statusBarOfflineTooltip: 'Orca 런타임 연결 대기 중',
    statusBarBrand: '봇 월드',
    statusBarRedactedTag: '가림',
    atmosphereAriaLabel: '시간대 분위기',
    atmosphereModes: {
      auto: '자동',
      day: '낮',
      sunset: '노을',
      night: '야간',
    },
    atmosphereToggleTitle: (modeLabel) => `시간대 분위기 전환 (${modeLabel}) [A]`,
    themeToggleTitle: '사무실 테마 전환 [T]',
    redactToggleTitle: '가림 모드 전환 [R]',
    demoToggleTitle: '데모 오피스 전환 [D]',
    playToggleTitle: '리플레이 재생 / 일시정지 [Space]',
    shortcutsTitle: '단축키 안내',
    shortcutsSubtitle: '입력창 밖에서 키를 눌러 바로 실행할 수 있습니다',
    shortcutsButtonTitle: '단축키 도움말 [?]',
    shortcutsClose: '닫기',
    shortcutToggleTheme: '사무실 테마 전환',
    shortcutToggleRedact: '가림 모드 전환',
    shortcutSwitchLanguage: '언어 전환',
    shortcutCycleAtmosphere: '시간대 분위기 전환',
    shortcutToggleDemo: '데모 오피스 전환',
    shortcutTogglePlay: '리플레이 재생 / 일시정지',
    shortcutToggleReport: '24시간 사무실 리포트',
    shortcutClearOrClose: '선택 해제 / 닫기',
    shortcutShowHelp: '단축키 도움말',
    resetSeats: '자리 초기화',
    resetSeatsTitle: '사용자 지정 봇 자리 배치를 기본값으로 되돌립니다',
    reportButton: '리포트',
    reportButtonTitle: '24시간 사무실 리포트 [I]',
    reportTitle: '24시간 사무실 리포트',
    reportSubtitle: (windowHours, generatedHms) => `최근 ${windowHours}시간 · 기준 ${generatedHms}`,
    reportRedactedBadge: '가림 모드',
    reportRedactedNotice:
      '집계 수치와 봇 별칭만 표시됩니다 (봇 이름·작업 제목·도구·민감 요약 가림).',
    reportCopyMarkdown: '마크다운 복사',
    reportCopied: '복사됨!',
    reportClose: '닫기',
    reportKpiTotalEvents: '총 이벤트',
    reportKpiWorkerRuns: '서브워커 실행',
    reportKpiCollaborations: '협업 메시지',
    reportKpiAutoSuccess: '자동화 성공률',
    reportAutoCountSub: (succeeded, total) => `${succeeded}/${total}회 성공`,
    reportAutoNone: '실행 없음',
    reportActiveBotsMeta: (active, total, needsOwner) =>
      `활성 봇: ${active}/${total} · 결정 요청: ${needsOwner}건`,
    reportSectionTopBots: '가장 활발한 봇 Top 3 (24h)',
    reportNoBotActivity: '최근 24시간 동안 기록된 봇 활동이 없습니다.',
    reportBotEventCount: (count, pct) => `${count}건 (${pct}%)`,
    reportSectionHourly: '최근 12시간 활동 추이',
    reportSectionBadges: '오늘의 MVP & 오피스 배지',
    reportNoBadges: '최근 24시간 동안 획득한 오피스 배지가 없습니다.',
    focusButton: '포커스',
    focusButtonTitle: '긴급·작업 봇 집중 포커스 [N]',
    followButton: '추적',
    followButtonActive: '추적 중',
    followButtonTitle: '선택한 봇 카메라 추적 전환 [F]',
    zoomInTitle: '확대',
    zoomOutTitle: '축소',
    zoomResetTitle: (pct) => `배율 ${pct}% · 클릭해 초기화 [0]`,
    collabButton: '협업망',
    collabButtonTitle: '협업 네트워크 오버레이 전환 [C]',
    filterPresetLabels: {
      all: '전체',
      working: '작업 중',
      needs_you: '결정 대기',
      error: '오류',
      workers: '워커 보유',
    },
    searchPlaceholder: '봇 검색… [/]',
    searchClearTitle: '검색 지우기 [Esc]',
    filterMatchCount: (matched, total) => `${matched}/${total}`,
    sectionBadges: '오피스 배지 (24h)',
    badgeMvpLabel: '오늘의 MVP',
    badgeMvpDesc: '최근 24시간 최고 활동 점수',
    badgeDelegatorLabel: '위임왕',
    badgeDelegatorDesc: '가장 많은 서브워커 위임',
    badgeNightOwlLabel: '야근 요정',
    badgeNightOwlDesc: '야간 시간대(21:00–04:59) 최다 활동',
    badgeSteadyLabel: '무오류',
    badgeSteadyDesc: '최근 24시간 오류 없이 안정 작동',
    shortcutFocusUrgent: '긴급·작업 봇 포커스',
    shortcutToggleFollow: '선택 봇 카메라 추적',
    shortcutResetCamera: '카메라 배율·위치 초기화',
    shortcutFocusSearch: '봇 검색창 포커스',
    shortcutToggleCollab: '협업 네트워크 오버레이',
    weatherAriaLabel: '사무실 날씨',
    weatherModes: {
      auto: '자동',
      clear: '맑음',
      rain: '비',
      snow: '눈',
      starlight: '별빛',
    },
    weatherToggleTitle: (modeLabel) => `날씨 전환 (${modeLabel}) [W]`,
    soundAriaLabel: '오피스 사운드',
    soundModes: {
      off: '음소거',
      chimes: '효과음',
      ambient: '앰비언트',
    },
    soundToggleTitle: (modeLabel) => `사운드 전환 (${modeLabel}) [M]`,
    milestoneBannerText: (count) => `🎉 마일스톤: 작업 ${count}건 완료!`,
    followNoMatchNotice: '현재 필터와 일치하는 봇이 없습니다',
    shortcutCycleWeather: '날씨 효과 전환',
    shortcutToggleSound: '사운드 모드 전환',
    photoButton: '포토 카드',
    photoButtonTitle: 'PNG 포토 카드 저장 [P]',
    photoSavedToast: '포토 카드 저장됨',
    photoCardKpiBots: '봇',
    photoCardKpiWorking: '작업 중',
    photoCardKpiWorkers: '워커',
    photoCardKpiEvents24h: '24h 이벤트',
    photoCardRedactedBadge: '🛡 가림 모드',
    timelapseButton: '타임랩스',
    timelapseButtonTitle: '10초 일간 타임랩스 재생',
    reportSectionWeekly: '7일 주간 활동 추이',
    reportWeeklyColumns: {
      date: '날짜',
      events: '이벤트',
      tasksDone: '완료 작업',
      workers: '워커',
      collaborations: '협업',
    },
    zonesButton: '구역',
    zonesButtonTitle: '사무실 팀 구역 관리 [Z]',
    zonesModalTitle: '팀 구역 관리',
    zonesModalSubtitle: '.botworld에 저장됨 · Z 키로 구역 오버레이 전환',
    zonesModalPanelSubtitle: '세션 내 바닥 구역 · Z 키로 전환',
    zonesVisibleOn: '구역 표시: ON',
    zonesVisibleOff: '구역 표시: OFF',
    zonesLoadPreset: '기본 3구역 불러오기',
    zonesClearAll: '전체 삭제',
    zonesAddButton: '구역 추가',
    zonesLabelPlaceholder: '구역 이름 (예: 보안 · 리뷰)',
    zonesColorAriaLabel: '구역 색상',
    zonesEmptyNote: '등록된 구역이 없습니다. 기본 3구역 프리셋을 불러오거나 새 구역을 추가하세요.',
    zonesLimitNote: (max) => `최대 ${max}개 구역까지 추가할 수 있습니다.`,
    zonesDeleteTitle: '구역 삭제',
    zonesClose: '닫기',
    zoneRedactedLabel: (index) => `구역 #${index}`,
    zoneColorNames: {
      cyan: '시안',
      amber: '앰버',
      violet: '바이올렛',
      emerald: '에메랄드',
      rose: '로즈',
    },
    shortcutTakePhotoCard: 'PNG 포토 카드 저장',
    shortcutToggleZones: '팀 구역 오버레이 전환',
    viewModeOfficeButton: '사무실',
    viewModePetButton: '펫',
    viewModeToggleTitle: (currentMode) =>
      currentMode === 'pet'
        ? '가상 사무실 보기로 전환 [G]'
        : '포켓 펫 테라리움으로 전환 [G]',
    shortcutToggleViewMode: '사무실 / 포켓 펫 화면 전환',
    petOverlayHint: '포켓 펫 · 펫을 클릭해 쓰다듬기',
    petActionCoffee: '커피',
    petActionBall: '공 놀이',
    petActionTreat: '간식',
    petActionCoffeeTitle: '테라리움에 따뜻한 커피를 내려놓기',
    petActionBallTitle: '펫들이 쫓아 노는 공 던지기',
    petActionTreatTitle: '가까운 펫에게 쿠키 간식 주기',
    petKnockLabel: '똑똑!',
    petNeedsYouSign: '결정 대기',
    petReactionsHeadpat: ['고마워요!', '힘낼게요!', '기분 좋아요!'],
    petReactionCoffee: '향긋한 커피!',
    petReactionTreat: '맛있어요!',
    petReactionBall: '신난다!',
    petReactionDone: '작업 완료!',
    petReactionQuickMsg: '메시지 확인!',
    teleportTerminalButton: '↗ 터미널',
    teleportTerminalTitle: 'Orca에서 이 워커 터미널로 이동',
    teleportWorkspaceButton: '↗ 워크스페이스',
    teleportWorkspaceTitle: 'Orca에서 이 워커 워크스페이스 열기',
    teleportJumpActiveButton: '↗ 활성 터미널로 이동',
    demoTeleportTerminalToast: '데모 모드: 실제 모드에서 해당 워커 터미널로 즉시 이동합니다',
    demoTeleportWorkspaceToast: '데모 모드: 실제 모드에서 해당 워커 워크스페이스를 엽니다',
    teleportFailedToast: (reason) =>
      reason ? `이동하지 못했습니다 (${reason})` : 'Orca에서 해당 대상으로 이동할 수 없습니다',
    quickSendTitle: '빠른 전송',
    quickSendTargetAria: '대상 봇',
    quickSendSelectTargetOption: '대상 봇 선택…',
    quickSendTargetLostTooltip:
      '기존 대상 봇이 사라졌습니다. 전송할 봇을 다시 선택해 주세요.',
    quickSendPlaceholder: '선택한 봇에게 메시지 보내기… (Enter 전송)',
    quickSendButton: '✈ 전송',
    quickSendSending: '전송 중…',
    quickSendReadOnlyBadge: '읽기 전용',
    quickSendDisabledTooltip:
      '기본값은 읽기 전용입니다. 플러그인 설정에서 "Allow Quick Send to Bots"를 켜거나 데모 모드에서 바로 체험해 보세요.',
    quickSendDisabledError:
      '빠른 전송이 비활성화되어 있습니다. 플러그인 설정에서 "Allow Quick Send to Bots"를 켜 주세요.',
    quickSendRateLimitedError: '잠시 후 다시 전송해 주세요 (봇별 2초 제한).',
    quickSendUnknownBotError: '대상 봇을 현재 스냅샷에서 찾을 수 없습니다.',
    quickSendInvalidError: '메시지는 제어 문자 없이 1~500자로 입력해 주세요.',
    quickSendFailedToast: (reason) => `빠른 전송 실패: ${reason}`,
    quickSendSentToast: (botName) => `${botName}에게 전송됨`,
    quickSendFallbackFocusedToast: (botName) =>
      `${botName} 봇 채팅 탭으로 이동하고 메시지를 복사했습니다. 붙여넣어 전송하세요.`,
    quickSendFallbackCopyOnlyToast: (botName) =>
      `메시지를 복사했습니다. ${botName} 봇 채팅 탭으로 이동해 붙여넣어 전송하세요.`,
    quickSendFallbackManualToast: (botName) =>
      `직접 전송이 지원되지 않아 입력 내용을 유지했습니다. 복사한 뒤 ${botName} 봇 채팅 탭에 붙여넣어 전송하세요.`,
    quickSendChips: [
      { label: '진행 상황', prompt: '현재 작업 진행 상황을 간단히 공유해 주세요.' },
      { label: 'PR 리뷰', prompt: '최신 PR 변경 사항을 리뷰하고 핵심 내용을 요약해 주세요.' },
      { label: '테스트 실행', prompt: '테스트를 실행하고 결과를 보고해 주세요.' },
    ],
    quickSendDemoReply: '확인했습니다! 요청하신 내용을 바로 살펴볼게요.',
    quickSendRedactedBubble: '✉ 빠른 메시지',
    rpgSectionTitle: '봇 레벨 & 책상 아이템',
    rpgLevelBadge: (level, title) => `Lv.${level} · ${title}`,
    rpgXpProgress: (xp, nextXp) => `${xp} / ${nextXp} XP`,
    rpgLevelTitles: ['인턴', '주니어', '엔지니어', '시니어', '스태프', '아크메이지'],
    rpgDeskPropTitle: '책상 아이템',
    rpgPropLabels: {
      none: '없음',
      rubber_duck: '러버덕',
      mini_plant: '미니 화분',
      mech_keyboard: '기계식 키보드',
      dual_monitor: '듀얼 모니터',
      cat_plush: '책상 냥이',
      gold_trophy: '황금 트로피',
    },
    rpgPropLockedHint: (unlockLevel) => `Lv.${unlockLevel}에 잠금 해제`,
    rpgLevelUpBubble: (level) => `⭐ Lv.${level} 달성!`,
    reportSectionRpg: '봇 성장 & 레벨',
    reportNoRpgBots: '아직 기록된 봇 경험치가 없습니다.',
    roamButton: '산책',
    roamButtonTitle: '사장님 산책 모드 전환 [V]',
    ownerTag: '나',
    roamHudHighFive: '[H] 🙌 하이파이브 (+8 XP)',
    roamHudCoffee: '[K] ☕ 커피 건네기 (+10 XP)',
    roamReactionHighFive: '나이스! 🙌',
    roamReactionCoffee: '커피 감사해요! ☕',
    shortcutToggleRoam: '사장님 산책 모드 전환',
    shortcutHighFive: '가까운 봇과 하이파이브 (산책 중)',
    shortcutHandCoffee: '가까운 봇에게 커피 건네기 (산책 중)',
    banterPairs: [
      { a: '커피 한 잔 하실래요?', b: '아이스 아메리카노요!' },
      { a: '테스트 다 통과했나요?', b: '방금 올그린 떴어요!' },
      { a: '잠깐 스트레칭 타임!', b: '어깨 펴고 다시 달려요!' },
      { a: '세미콜론 보신 분?', b: '머그컵 뒤에 숨어 있네요!' },
      { a: '오늘 빌드 상태 어때요?', b: '지금까지 아주 순조로워요!' },
      { a: '린트 경고 0건 달성!', b: '액자에 걸어 둬야겠네요!' },
      { a: '러버덕 상담 필요하세요?', b: '언제든 들어드릴게요!' },
      { a: '캐시가 따뜻하게 데워졌어요.', b: '오후 작업하기 딱 좋네요!' },
      { a: '깔끔한 배포 완료!', b: '다 같이 하이파이브!' },
      { a: '로파이 음악 틀까요?', b: '잔잔한 볼륨 좋아요!' },
      { a: '간식 시간 다가오나요?', b: '쿠키 한 조각 어때요!' },
      { a: '오늘도 화이팅입니다!', b: '차근차근 마무리해 봐요!' },
    ],
    notifyNeedsYouTitle: (botName) => `Bot World: ${botName} 결정 대기`,
    notifyNeedsYouBody: (prompt) => prompt || '승인 또는 응답이 필요합니다.',
    notifyNeedsYouTitleRedacted: 'Bot World: 봇 확인이 필요합니다',
    notifyNeedsYouBodyRedacted: (seq) => `봇 #${seq}의 확인이 필요합니다.`,
    notifyErrorTitle: (botName) => `Bot World: ${botName} 오류`,
    notifyErrorBody: (message) => message || '봇이 오류 상태가 되었습니다.',
    notifyErrorTitleRedacted: 'Bot World: 봇 오류가 발생했습니다',
    notifyErrorBodyRedacted: (seq) => `봇 #${seq}에서 오류가 발생했습니다.`,
    broadcastButton: '방송',
    broadcastButtonTitle: 'OBS·화면 녹화용 크로마키 방송 펫 바 [B]',
    shortcutToggleBroadcast: '크로마키 방송 펫 바 전환',
    broadcastChromaLabels: {
      green: '크로마 그린 (#00b140)',
      blue: '크로마 블루 (#0047bb)',
      black: '순수 블랙 (#000000)',
      charcoal: '소프트 차콜 (#11141b)',
    },
    broadcastRedactOn: '가림',
    broadcastRedactOff: '가림',
    broadcastExitButton: '나가기',
    broadcastExitTip: '방송 모드 종료',
    petExitButton: '사무실',
    petExitTip: '가상 사무실 보기로 복귀',
    studioButton: '스튜디오',
    studioButtonTitle: '크리에이터 스튜디오: 커스텀 아바타·배경·팩 [U]',
    shortcutToggleCreatorStudio: '크리에이터 스튜디오 열기',
    creatorModalTitle: '크리에이터 스튜디오',
    creatorModalSubtitle: '봇 아바타·배경 이미지를 바꾸거나 .botworld-pack.json 팩으로 공유하세요',
    creatorClose: '닫기',
    creatorTabAvatars: '봇 아바타',
    creatorTabAvatarsTip: '봇별 128×128 래스터 아바타 업로드 및 초기화',
    creatorTabBackground: '사무실 배경',
    creatorTabBackgroundTip: '1600×1000 무대 배경 이미지 업로드 및 초기화',
    creatorSelectBotAria: '커스텀 아바타 대상 봇 선택',
    creatorSelectBotTip: '커스텀 아바타를 적용할 봇을 선택합니다',
    creatorResetAvatar: '아바타 초기화',
    creatorResetAvatarTip: '이 봇의 기본 픽셀 캐릭터로 되돌립니다',
    creatorAvatarDropTitle: 'PNG · JPEG · WebP 이미지를 끌어다 놓거나 클릭해 선택',
    creatorAvatarDropSub: '128×128 PNG로 중앙 크롭·재인코딩 (원본 최대 4 MB, SVG 차단)',
    creatorAvatarDropTip: '이 봇에 적용할 아바타 이미지를 드롭하거나 선택합니다',
    creatorAvatarPreviewAlt: '커스텀 봇 아바타 미리보기',
    creatorBgDropTitle: '배경 이미지를 끌어다 놓거나 클릭해 선택',
    creatorBgDropSub: '비율 유지 최대 1600×1000 JPEG 재인코딩 (원본 최대 4 MB, SVG 차단)',
    creatorBgDropTip: '사무실 무대 전체 배경으로 쓸 이미지를 선택합니다',
    creatorBgPreviewAlt: '커스텀 사무실 배경 미리보기',
    creatorResetBg: '테마 기본 배경으로 복원',
    creatorResetBgTip: '커스텀 배경을 제거하고 기본 테마 배경을 씁니다',
    creatorExportPack: '팩 내보내기',
    creatorExportPackTip: '현재 커스텀 아바타와 배경을 .botworld-pack.json으로 저장',
    creatorImportPack: '팩 불러오기',
    creatorImportPackTip: '검증된 .botworld-pack.json 크리에이터 팩 불러오기',
    creatorResetAll: '전체 초기화',
    creatorResetAllTip: '모든 커스텀 아바타와 배경을 초기화합니다',
    creatorNoBots: '현재 스냅샷에 활성 봇이 없습니다.',
    creatorStatusSaved: '커스텀 애셋을 저장했습니다.',
    creatorStatusReset: '기본 그래픽으로 복원했습니다.',
    creatorStatusPackExported: '.botworld-pack.json 파일을 내보냈습니다.',
    creatorStatusPackImported: (count) => `크리에이터 팩을 불러왔습니다 (아바타 ${count}개).`,
    creatorErrorType: 'PNG, JPEG, WebP 이미지 형식만 지원합니다 (SVG/HTML 차단).',
    creatorErrorSize: '이미지 용량이 너무 큽니다 (원본 최대 4 MB).',
    creatorErrorDecode: '이미지를 디코딩하지 못했습니다.',
    creatorErrorPack: '유효하지 않거나 용량을 초과한 .botworld-pack.json 파일입니다.',
    detailCustomAvatarUploadTip: '이미지를 여기 끌어다 놓거나 스튜디오에서 커스텀 아바타를 설정하세요',
    detailCustomAvatarReset: '아바타 초기화',
    detailCustomAvatarResetTip: '이 봇의 기본 픽셀 캐릭터로 되돌립니다',
    tipThemeSelect: '사무실 무대 테마 변경',
    tipPetMode: '포켓 펫 테라리움 모드로 전환',
    tipOfficeMode: '가상 사무실 보기로 복귀',
    tipRoam: '사장님 캐릭터로 사무실 산책 (WASD / 바닥 더블클릭)',
    tipStream: 'OBS·녹화용 크로마키 방송 펫 바 열기',
    tipStudio: '커스텀 아바타·배경 편집 및 팩 공유',
    tipAtmosphere: (modeLabel) => `시간대 조명 전환 (${modeLabel})`,
    tipWeather: (modeLabel) => `날씨 효과 전환 (${modeLabel})`,
    tipSound: (modeLabel) => `사무실 사운드 전환 (${modeLabel})`,
    tipFocus: '긴급하거나 작업 중인 봇에 카메라 포커스',
    tipCollab: '24시간 봇 협업 네트워크 오버레이 전환',
    tipZones: '사무실 팀 구역 설정 열기',
    tipPhoto: '현재 사무실 상태를 PNG 포토 카드로 저장',
    tipReport: '24시간 사무실 리포트 및 주간 추이 보기',
    tipRedact: '민감한 봇 이름·작업·도구·메시지 가리기',
    tipLanguage: '표시 언어 전환 (EN / 한국어 / 中文)',
    tipDemo: '가상 데모 오피스로 기능 미리보기',
    tipShortcuts: '키보드 단축키 목록 보기',
    tipRefresh: 'Orca 실시간 상태를 지금 다시 불러옵니다',
    tipResetSeats: '드래그로 옮긴 봇 책상을 기본 위치로 초기화',
    tipFilterPreset: (preset) => {
      switch (preset) {
        case 'all':
          return '모든 봇 표시';
        case 'working':
          return '작업 중인 봇만 필터링';
        case 'needs_you':
          return '결정 대기 또는 차단된 봇만 필터링';
        case 'error':
          return '오류 상태인 봇만 필터링';
        case 'workers':
          return '활성 서브워커가 있는 봇만 필터링';
      }
    },
    tipSearchInput: '이름·작업·도구·별칭으로 봇 검색',
    tipSearchClear: '검색어 지우기',
    tipQuickSendTarget: '빠른 메시지를 보낼 봇 선택',
    tipQuickSendSend: '선택한 봇에게 빠른 메시지 전송',
    tipZoomOut: '카메라 축소',
    tipZoomReset: (pct) => `현재 배율 ${pct}% — 클릭하면 기본 배율로 복원`,
    tipZoomIn: '카메라 확대',
    tipFollowCam: '선택한 봇을 카메라가 자동으로 따라가기',
    tipRoamHighFive: '가까운 봇과 하이파이브 (+8 XP)',
    tipRoamCoffee: '가까운 봇에게 커피 건네기 (+10 XP)',
    tipTimelineLive: '실시간 LIVE 상태로 복귀',
    tipTimelinePlay: '24시간 타임라인 리플레이 재생 / 일시정지',
    tipTimelineTimelapse: '24시간 활동을 10초 타임랩스로 재생',
    tipTimelineSpeed: (speed) => `리플레이 재생 속도를 ${speed}x로 설정`,
    tipTimelineDrawer: '24시간 이벤트 로그 서랍 열기 / 닫기',
    tipSwitchCharacter: (displayName, roleHint) => `${displayName} · ${roleHint}`,
    needsYouCardTitle: '결정 대기 · 원클릭 응답',
    needsYouRecommendedBadge: '추천',
    needsYouCustomPlaceholder: '직접 응답 입력…',
    needsYouSendReply: '응답 전송',
    needsYouSending: '전송 중…',
    needsYouReadOnlyHint: '읽기 전용 모드: 응답 텍스트를 복사하거나 터미널로 이동해 답변하세요.',
    needsYouCopyReply: '응답 복사',
    needsYouCopiedReply: '복사됨!',
    needsYouJumpTerminal: '↗ 터미널로 이동',
    needsYouRedactedPrompt: '결정이 필요합니다 (가림 모드에서 질문·선택지 숨김).',
    needsYouReplySentToast: (botName, itemNumber) => `${botName} (#${itemNumber})에 결정 응답 전송됨`,
    needsYouReplyFailedToast: (reason) => `결정 응답 전송 실패: ${reason}`,
    needsYouFallbackFocusedToast: (botName, itemNumber) =>
      `${botName} (#${itemNumber}) 봇 채팅 탭으로 이동하고 응답을 복사했습니다. 붙여넣어 전송하세요.`,
    needsYouFallbackCopyOnlyToast: (botName, itemNumber) =>
      `#${itemNumber} 응답을 복사했습니다. ${botName} 봇 채팅 탭으로 이동해 붙여넣어 전송하세요.`,
    needsYouFallbackManualToast: (botName, itemNumber) =>
      `직접 전송이 지원되지 않아 #${itemNumber} 응답을 유지했습니다. 복사한 뒤 ${botName} 봇 채팅 탭에 붙여넣어 전송하세요.`,
    needsYouReplyDisabledError:
      '원클릭 응답이 비활성화되어 있습니다. 플러그인 설정에서 "Allow Quick Send to Bots"를 켜 주세요.',
    needsYouUnknownItemError: '해당 봇에서 일치하는 결정 대기 항목을 찾지 못했습니다.',
    deliveryErrorNoActiveSenderTerminal:
      '활성 발신 터미널이 없어 직접 전송할 수 없습니다. 봇 채팅 탭으로 이동해 붙여넣어 전송하세요.',
    deliveryErrorAgentSendUnsupported:
      '현재 Orca 버전에서 직접 메시지 전송을 지원하지 않습니다.',
    deliveryErrorNoChatSession: '봇의 활성 채팅 세션을 찾을 수 없습니다.',
    deliveryErrorAgentUnknown: '대상 봇의 채팅 세션을 찾을 수 없습니다.',
    deliveryErrorTerminalAgentRefused: '터미널 전용 에이전트에는 직접 전송할 수 없습니다.',
    deliveryErrorChatOpenFailed: '봇 채팅 탭으로 이동하지 못했습니다.',
    deliveryErrorTimeout: '요청 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.',
    deliveryErrorCliUnavailable: 'Orca CLI 또는 런타임에 연결할 수 없습니다.',
    deliveryErrorRequestFailed: '요청을 처리하지 못했습니다.',
    deliveryErrorGeneric: '메시지를 전송하지 못했습니다.',
    watchdogBadge: (minutes) => `⏳ ${minutes}m`,
    watchdogStuckTitle: (minutes) => `정체 감지 (변화 없이 ${minutes}분 경과)`,
    watchdogStuckDetail: (statusLabel, tool, task) => {
      const parts = [statusLabel];
      if (tool) parts.push(`[${tool}]`);
      if (task) parts.push(task);
      return parts.join(' · ');
    },
    watchdogStuckRedactedDetail: (minutes) =>
      `${minutes}분간 상태/도구 변화 없음 (가림 모드에서 세부 내용 숨김).`,
    notifyStuckTitle: (botName, minutes) => `Bot World: ${botName} 정체 (${minutes}분)`,
    notifyStuckBody: (task, tool, minutes) => {
      const detail = [task, tool ? `[${tool}]` : null].filter(Boolean).join(' ');
      return detail
        ? `${minutes}분간 진행 변화 없음 — ${detail}`
        : `${minutes}분간 상태 또는 도구 변화가 없습니다.`;
    },
    notifyStuckTitleRedacted: 'Bot World: 봇 작업 정체 감지',
    notifyStuckBodyRedacted: (seq, minutes) => `봇 #${seq}의 작업이 ${minutes}분간 멈춰 있습니다.`,
    reportCopyStandup: '스탠드업 요약 복사',
    reportStandupPreviewTitle: '일일 스탠드업 요약 미리보기 (Markdown)',
    standupTitle: '일일 봇 스탠드업 요약',
    standupColumns: {
      bot: '봇',
      estWork: '추정 작업 시간',
      completed: '완료',
      needsYou: '결정 대기',
      stuck: '정체',
      status: '상태',
    },
    standupNoBots: '스탠드업 요약에 포함할 봇 활동이 아직 없습니다.',
    raidButton: '레이드',
    raidButtonTitle: '보스 레이드 & 포모도로 코옵 [X]',
    tipRaid: '보스 레이드 & 포모도로 코옵 패널 보기',
    shortcutToggleRaid: '보스 레이드 & 포모도로 코옵 전환',
    raidModalTitle: '보스 레이드 & 포모도로 코옵',
    raidModalSubtitle: '봇들과 힘을 모아 오피스 위협에 맞서거나 포모도로 집중 스프린트를 진행하세요',
    raidClose: '숨기기',
    raidBossNames: {
      error_blob: '503 글리치 블롭',
      stall_golem: '정체 스톤 골렘',
      ci_wyvern: '레드빌드 스파크 와이번',
      sprint_titan: '스프린트 마감 타이탄',
    },
    raidBossTriggers: {
      error_blob: '봇 또는 자동화 오류로 출현',
      stall_golem: '정체 경보 또는 결정 대기 2명 이상으로 출현',
      ci_wyvern: '다중 오류(2건+) 또는 포모도로 연속 2회 이상으로 출현',
      sprint_titan: '활성 봇·워커 4명 이상 또는 포모도로 코옵으로 출현',
    },
    raidPracticeTag: '연습',
    raidCalmTitle: '평온한 사무실',
    raidCalmDesc: '현재 활성 위협 보스가 없습니다. 포모도로 집중을 시작하거나 연습 보스를 소환해 코옵 전투를 체험해 보세요.',
    raidSuppressedNote: (reason) => {
      switch (reason) {
        case 'off':
          return '플러그인 설정(bossRaidMode = off)으로 보스 레이드가 비활성화되어 있습니다.';
        case 'replay':
          return '24시간 타임라인 리플레이 중에는 보스 레이드가 일시 억제됩니다.';
        case 'pet':
          return '포켓 펫 테라리움 화면에서는 보스 레이드를 숨깁니다.';
        case 'broadcast':
          return '방송 크로마 바 화면에서는 보스 레이드를 숨깁니다.';
        case 'theater':
          return 'Git 히스토리 극장 재생 중에는 보스 레이드가 일시 중지됩니다.';
      }
    },
    raidCoopStrike: '⚡ 코옵 일격',
    raidSummonPractice: '연습 보스 소환',
    raidTopContributor: (name, dmg) => `최다 타격: ${name} (${dmg} 피해)`,
    raidTopContributorNone: '아직 적중한 봇 타격이 없습니다',
    raidCritLabel: (dmg) => `CRIT -${dmg}!`,
    raidVictoryBanner: (bossName) => `🏆 ${bossName} 처치 완료!`,
    raidRespawnCooldown: (secs) => `재출현 대기: ${secs}초`,
    raidPomoSectionTitle: '포모도로 코옵 스프린트',
    raidPomoStart: '집중 시작',
    raidPomoPause: '일시정지',
    raidPomoResume: '재개',
    raidPomoStop: '중단',
    raidPomoPresetLabel: (mins) => `${mins}분`,
    raidPomoRunningBadge: (hms) => `🍅 집중 ${hms}`,
    raidPomoPausedBadge: (hms) => `⏸ 정지 ${hms}`,
    raidPomoCompletedToast: (mins) => `🍅 ${mins}분 포모도로 완료! 연속 기록 +1`,
    raidStatsSectionTitle: '코옵 레이드 & 집중 통계',
    raidStatsDemoNote: '데모 오피스 미리보기: 통계는 메모리에만 머무르며 영속 저장소에 기록하지 않습니다.',
    raidStatCleared: '처치한 보스',
    raidStatPomodoros: '완료 포모도로',
    raidStatFocusMin: '누적 집중(분)',
    raidStatDamage: '누적 피해량',
    raidStatStreak: (current, best) => `연속 ${current}회 (최고 ${best}회)`,
    raidHudCalm: '코옵 레이드',
    raidHudClickTip: '보스를 클릭해 직접 타격 · 배지를 눌러 포모도로 관리',
    reportSectionBossRaid: '보스 레이드 & 포모도로',
    reportBossRaidSummary: (cleared, pomodoros, focusMin, damage, streak, bestStreak) =>
      `처치 ${cleared}회 · 포모도로 ${pomodoros}회 (${focusMin}분) · 피해 ${damage} · 연속 ${streak}회 (최고 ${bestStreak}회)`,
    shortcutToggleTheater: 'Git 히스토리 극장 전환',
    toolbarTheater: '극장',
    toolbarTheaterTitle: 'Git 히스토리 극장 (Y)',
    tipTheater: 'Git 커밋 이력을 30초 오피스 극장으로 재생',
    theaterTitle: 'Git 히스토리 극장',
    theaterSubtitle: '로컬 저장소 커밋 이력을 30초 오피스 공연으로 재생합니다',
    theaterClose: '닫기',
    theaterRepoLabel: '저장소',
    theaterRangeLabel: '기간',
    theaterRangeOption: (days) => `최근 ${days}일`,
    theaterDemoRepoOption: '데모 오피스 릴 (24커밋)',
    theaterStartAction: '극장에서 보기',
    theaterWatchDemoAction: '데모 릴 보기',
    theaterExitAction: '극장 종료',
    theaterRefreshAction: '저장소 새로고침',
    theaterLoading: 'Git 이력을 불러오는 중...',
    theaterNoReposNote:
      '로컬 .git 저장소가 감지되지 않았습니다. 내장 24커밋 데모 릴은 바로 재생할 수 있습니다.',
    theaterEmptyCommitsNote:
      '선택한 기간에 커밋이 없습니다. 기간을 넓히거나 데모 릴을 선택하세요.',
    theaterPrivacyNote:
      '읽기 전용 로컬 git log만 사용하며 이메일 제외·시크릿 마스킹 후 저장소에 보관하지 않습니다.',
    theaterModeActiveBadge: '극장 모드',
    theaterMainBranchHub: 'main',
    theaterPlay: '재생',
    theaterPause: '일시정지',
    theaterRestart: '처음부터',
    theaterPrevCommit: '이전',
    theaterNextCommit: '다음',
    theaterSwitchRepo: '릴 선택',
    theaterSpeedTitle: (speed) => `재생 배속 ${speed}x`,
    theaterScrubLabel: 'Git 극장 탐색 막대',
    theaterCommitCounter: (current, total) => `${current}/${total} 커밋`,
    theaterStatsLine: (files, ins, del) => `${files}개 파일  +${ins} / -${del}`,
    theaterMilestoneTag: '마일스톤',
    theaterErrorTitle: '저장소 이력을 불러오지 못했습니다',
    toolCategoryLabels: {
      read: '코드 읽는 중',
      edit: '파일 수정 중',
      bash: '명령 실행 중',
      search: '코드 검색 중',
      test: '테스트 실행 중',
      web: '웹 조회 중',
      git: 'Git 작업 중',
      mcp: 'MCP 도구 실행 중',
      tool: '도구 실행 중',
    },
    liveToolActivityPrefix: (label) => `실시간: ${label}`,
    reportSectionSessions: '에이전트 세션 및 토큰 (24시간 / 7일)',
    reportSessionsNone: '아직 집계된 로컬 세션 이력이 없습니다.',
    reportSessionsSummary: (s24, s7, tok24, tok7, msg24, running) =>
      `24시간: 세션 ${s24}건 · 메시지 ${msg24}건 · 토큰 ${tok24} | 7일: 세션 ${s7}건 · 토큰 ${tok7} | 실행 중 ${running}건`,
    reportSessionsByAgentLabel: '에이전트별',
    reportSessionsByBotLabel: '로컬 봇별',
    reportSessionsEntry: (label, s24, s7, tok7) =>
      `${label} — 24시간 ${s24}건 / 7일 ${s7}건 · 토큰 ${tok7}`,
    reportSessionsTruncatedNote: '최근 200건 세션 기준 집계입니다(일부 생략됨).',
    reportSaveMarkdown: '.md 저장',
    reportSavedToast: '마크다운 리포트를 저장했습니다.',
    reportSaveFailedToast: '마크다운 리포트를 저장하지 못했습니다.',
    photoSaveFailedToast: '포토 카드를 저장하지 못했습니다.',
    creatorErrorPackExport: '팩을 내보내지 못했습니다.',
  },
  zh: {
    appTitlePanel: 'Bot 世界',
    appTitleEditor: 'Bot 世界办公室',
    themeAriaLabel: '办公室主题',
    themeShort: {
      startup_office: '创业室',
      corporate_office: '企业室',
      cozy_cafe: '咖啡馆',
      cyber_ops: '赛博室',
    },
    themeFull: {
      startup_office: '创业办公室',
      corporate_office: '企业办公室',
      cozy_cafe: '温馨咖啡馆',
      cyber_ops: '赛博运维室',
    },
    landmarks: {
      bossDesk: '老板工位',
      officeDoor: '入口',
      automationBoard: '自动化看板',
    },
    redactOn: '脱敏',
    redactOff: '脱敏',
    refresh: '刷新',
    langToggleText: '中',
    langToggleTitle: '切换语言（中文 / EN / 한국어）',
    connecting: '连接中',
    offline: '离线',
    connectedBots: (count) => `已连接 · ${count} 机器人`,
    offlineRetry: (secs) => `离线（${secs}秒）`,
    boardHint: '点击「新建文件 → 新建 Bot 世界看板 (.botworld)」可打开宽屏办公室与 24 小时时间轴。',
    tabDetail: '机器人详情',
    tabTimeline: '事件时间轴',
    backToLive: '回到实时',
    docSynced: '.botworld 已同步',
    docReadOnly: '只读看板',
    live: '实时',
    replay: '回放',
    play: '▶ 播放',
    pause: '❚❚ 暂停',
    speedAriaLabel: '回放倍速',
    scrubberAriaLabel: '24 小时时间轴进度条',
    eventLog: '事件日志',
    stageOverlayLive: '实时 · 点击机器人查看',
    stageOverlayOffline: '离线等待中',
    stageOverlayHover: (botName) => `${botName} · 点击查看详情`,
    stageOverlayReplay: (hms) => `回放 · ${hms}`,
    badgeWorking: '▶ 工作中',
    badgeIdle: '● 空闲',
    badgeWaiting: '… 等待中',
    badgeBlocked: '■ 已阻塞',
    badgeNeedsYou: (optionsCount) => (optionsCount > 0 ? `★ 待你处理 (${optionsCount})` : '★ 待你处理'),
    badgeError: '! 出错',
    badgePaused: 'Zzz 已暂停',
    badgeRemote: '? 远程',
    calloutNeedsOwner: (count) =>
      count > 1 ? `▲ 待你处理 (${count}) · 老板` : '▲ 待你处理 · 老板',
    privateLabel: '隐私',
    errorHiddenLabel: '错误详情已隐藏',
    interruptedLabel: '已中断',
    automationDispatchFailedLabel: '自动化派发失败',
    workerGeneric: '子助手',
    workerNumbered: (seq) => `子助手 #${seq}`,
    workerWithProvider: (provider) => `子助手(${provider})`,
    botGeneric: '机器人',
    botNumbered: (seq) => `机器人 #${seq}`,
    machineNumbered: (seq) => `设备 #${seq}`,
    machineOffline: (name) => `${name}（离线）`,
    ownerActor: '老板',
    unknownActor: '未知',
    automationGeneric: '定时自动化',
    automationNumbered: (idx) => `定时自动化 #${idx}`,
    selectBotTitle: '选择一个机器人',
    noBotsTitle: '暂无活跃机器人',
    selectBotDescWithBots:
      '点击办公室画布中的机器人，可查看当前任务、最近请求/回复、待办事项、子助手，并切换 10 款像素角色形象。',
    selectBotDescEmpty: '当前还没有机器人。在 Orca 中创建机器人后，它会自动入座办公。',
    demoButton: '演示',
    tryDemoOffice: '体验演示办公室',
    exitDemoOffice: '退出演示',
    demoModeBadge: (count) => `演示 · ${count} 个机器人`,
    demoModeHint: '当前为模拟演示办公室（只读预览），点击「退出演示」即可切回 Orca 实时状态。',
    avatarAlt: (name) => `${name} 角色头像`,
    redactSpecialtyHidden: '脱敏模式已开启：专长信息已隐藏',
    closeDetailAria: '关闭详情',
    sectionActiveTask: '当前任务',
    needsDecisionPrefix: (prompt) => `等待决策：${prompt}`,
    noActiveTask: '暂无进行中的任务',
    usingToolPrefix: (tool) => `使用工具：${tool}`,
    sectionPairedMachine: '已配对的设备',
    pairedMachineNote:
      '这个机器人运行在已配对的设备上。在这里看不到它在做什么，也不能给它发消息。',
    pairedMachineOfflineNote:
      '该设备没有响应上次检查，这里的信息可能不是最新的。',
    sectionSwitchCharacter: '切换角色形象 (10)',
    sectionRecentMessages: '最近请求 / 回复',
    noRecentMessages: '暂无最近请求或回复',
    msgTypeLabels: {
      handoff: '交接',
      question: '提问',
      worker_done: '完成',
      escalation: '求助',
      approval_closed: '审批',
      status: '汇报/回复',
    },
    msgTypeDefault: '消息',
    msgTypeFallback: (typeLabel) => `${typeLabel}消息`,
    msgRedactedSummary: (botName, typeLabel) => `${botName} · 隐私${typeLabel}`,
    sectionOpenItems: '待处理事项',
    noOpenItems: '暂无待处理事项',
    itemStatusLabels: {
      needs_you: '待你处理',
      in_progress: '进行中',
      planned: '已计划',
      done: '已完成',
      canceled: '已取消',
    },
    sectionWorkers: '子助手',
    noWorkers: '暂无子助手',
    livenessLabels: {
      Live: '运行中',
      Exited: '已退出',
      Unverifiable: '待确认',
    },
    workerStateLabels: {
      working: '工作中',
      idle: '空闲',
      blocked: '已阻塞',
      waiting: '等待中',
      done: '已完成',
      succeeded: '已完成',
      failed: '失败',
      canceled: '已取消',
      exited: '已退出',
      released: '已释放',
    },
    workerRedactedDetail: (botName, stateLabel) => `${botName} · [隐私任务] · ${stateLabel}`,
    noTaskDetails: '暂无任务详情',
    sectionAutomations: '定时自动化',
    noAutomations: '暂无关联自动化',
    autoCompletedNoReply: '已完成（无异常）',
    autoCompleted: '已完成',
    autoFailed: '失败',
    autoIdle: '空闲',
    autoDisabled: '已禁用',
    noEventsRecorded: '暂无已记录的事件。',
    recordedEventFallback: '已记录事件',
    cmdOpenResult: (botCount) => `Bot 世界已开启（${botCount} 个机器人）`,
    cmdRefreshResult: (botCount) => `Bot 世界已刷新（${botCount} 个机器人）`,
    statusBarOfflineRedacted: 'Bot 世界 · 脱敏 · 离线',
    statusBarOffline: 'Bot 世界（离线）',
    statusBarOfflineTooltipRedacted: '脱敏模式已开启 · 离线',
    statusBarOfflineTooltip: '正在等待 Orca 运行时连接',
    statusBarBrand: 'Bot 世界',
    statusBarRedactedTag: '脱敏',
    atmosphereAriaLabel: '办公室光照氛围',
    atmosphereModes: {
      auto: '自动',
      day: '白天',
      sunset: '黄昏',
      night: '夜晚',
    },
    atmosphereToggleTitle: (modeLabel) => `切换光照氛围（${modeLabel}）[A]`,
    themeToggleTitle: '切换办公室主题 [T]',
    redactToggleTitle: '切换隐私脱敏模式 [R]',
    demoToggleTitle: '切换演示办公室 [D]',
    playToggleTitle: '播放 / 暂停回放 [Space]',
    shortcutsTitle: '快捷键说明',
    shortcutsSubtitle: '在非输入框区域按对应按键即可触发',
    shortcutsButtonTitle: '快捷键帮助 [?]',
    shortcutsClose: '关闭',
    shortcutToggleTheme: '切换办公室主题',
    shortcutToggleRedact: '切换隐私脱敏模式',
    shortcutSwitchLanguage: '切换界面语言',
    shortcutCycleAtmosphere: '切换光照氛围',
    shortcutToggleDemo: '切换演示办公室',
    shortcutTogglePlay: '播放 / 暂停回放',
    shortcutToggleReport: '24 小时办公室报告',
    shortcutClearOrClose: '取消选择 / 关闭弹窗',
    shortcutShowHelp: '显示快捷键帮助',
    resetSeats: '重置工位',
    resetSeatsTitle: '将自定义拖拽的机器人工位恢复为默认布局',
    reportButton: '报告',
    reportButtonTitle: '24 小时办公室摘要报告 [I]',
    reportTitle: '24 小时办公室摘要',
    reportSubtitle: (windowHours, generatedHms) => `最近 ${windowHours} 小时 · 更新于 ${generatedHms}`,
    reportRedactedBadge: '脱敏模式',
    reportRedactedNotice: '仅显示聚合统计与机器人代号（机器人名称、任务标题、工具与敏感摘要已隐藏）。',
    reportCopyMarkdown: '复制 Markdown',
    reportCopied: '已复制！',
    reportClose: '关闭',
    reportKpiTotalEvents: '总事件数',
    reportKpiWorkerRuns: '子助手运行',
    reportKpiCollaborations: '协作次数',
    reportKpiAutoSuccess: '自动化成功率',
    reportAutoCountSub: (succeeded, total) => `${succeeded}/${total} 次成功`,
    reportAutoNone: '暂无运行',
    reportActiveBotsMeta: (active, total, needsOwner) =>
      `活跃机器人：${active}/${total} · 待你处理：${needsOwner}`,
    reportSectionTopBots: '最活跃机器人榜（24h）',
    reportNoBotActivity: '最近 24 小时暂无机器人活动记录。',
    reportBotEventCount: (count, pct) => `${count} 次 (${pct}%)`,
    reportSectionHourly: '近 12 小时活跃趋势',
    reportSectionBadges: '今日 MVP 与办公室勋章',
    reportNoBadges: '最近 24 小时暂未获得办公室勋章。',
    focusButton: '聚焦',
    focusButtonTitle: '聚焦紧急或工作中的机器人 [N]',
    followButton: '跟随',
    followButtonActive: '跟随中',
    followButtonTitle: '切换镜头跟随当前选中机器人 [F]',
    zoomInTitle: '放大画布',
    zoomOutTitle: '缩小画布',
    zoomResetTitle: (pct) => `缩放 ${pct}% · 点击重置 [0]`,
    collabButton: '协作网',
    collabButtonTitle: '切换协作关系连线图层 [C]',
    filterPresetLabels: {
      all: '全部',
      working: '工作中',
      needs_you: '待你处理',
      error: '出错',
      workers: '子助手',
    },
    searchPlaceholder: '搜索机器人… [/]',
    searchClearTitle: '清空搜索 [Esc]',
    filterMatchCount: (matched, total) => `${matched}/${total}`,
    sectionBadges: '办公室勋章（24h）',
    badgeMvpLabel: '今日 MVP',
    badgeMvpDesc: '24 小时综合活跃度最高',
    badgeDelegatorLabel: '派单达人',
    badgeDelegatorDesc: '委派子助手次数最多',
    badgeNightOwlLabel: '夜猫子',
    badgeNightOwlDesc: '夜间时段（21:00–04:59）最活跃',
    badgeSteadyLabel: '零故障连胜',
    badgeSteadyDesc: '近 24 小时稳定运行零报错',
    shortcutFocusUrgent: '聚焦紧急 / 工作中机器人',
    shortcutToggleFollow: '切换镜头跟随',
    shortcutResetCamera: '重置镜头缩放与位置',
    shortcutFocusSearch: '聚焦机器人搜索框',
    shortcutToggleCollab: '切换协作关系图层',
    weatherAriaLabel: '办公室天气',
    weatherModes: {
      auto: '自动',
      clear: '晴朗',
      rain: '雨天',
      snow: '下雪',
      starlight: '星空',
    },
    weatherToggleTitle: (modeLabel) => `切换天气效果（${modeLabel}）[W]`,
    soundAriaLabel: '办公室音效',
    soundModes: {
      off: '静音',
      chimes: '提示音',
      ambient: '环境音',
    },
    soundToggleTitle: (modeLabel) => `切换音效模式（${modeLabel}）[M]`,
    milestoneBannerText: (count) => `🎉 里程碑：累计完成 ${count} 项任务！`,
    followNoMatchNotice: '当前筛选条件下没有匹配的机器人',
    shortcutCycleWeather: '切换天气特效',
    shortcutToggleSound: '切换音效模式',
    photoButton: '快照',
    photoButtonTitle: '保存 PNG 办公室快照卡片 [P]',
    photoSavedToast: '快照卡片已保存',
    photoCardKpiBots: '机器人',
    photoCardKpiWorking: '工作中',
    photoCardKpiWorkers: '子助手',
    photoCardKpiEvents24h: '24h 事件',
    photoCardRedactedBadge: '🛡 脱敏模式',
    timelapseButton: '延时回放',
    timelapseButtonTitle: '10 秒快速回放今日动态',
    reportSectionWeekly: '近 7 日活跃趋势',
    reportWeeklyColumns: {
      date: '日期',
      events: '事件',
      tasksDone: '完成任务',
      workers: '子助手',
      collaborations: '协作',
    },
    zonesButton: '区域',
    zonesButtonTitle: '管理办公室团队分区 [Z]',
    zonesModalTitle: '团队分区',
    zonesModalSubtitle: '保存于 .botworld · 按 Z 切换地面分区显示',
    zonesModalPanelSubtitle: '当前会话地面分区 · 按 Z 切换显示',
    zonesVisibleOn: '显示分区：开',
    zonesVisibleOff: '显示分区：关',
    zonesLoadPreset: '载入默认 3 分区',
    zonesClearAll: '清空全部',
    zonesAddButton: '添加分区',
    zonesLabelPlaceholder: '分区名称（如：安全组）',
    zonesColorAriaLabel: '分区颜色',
    zonesEmptyNote: '暂无团队分区。可一键载入默认 3 分区预设或手动添加。',
    zonesLimitNote: (max) => `最多可创建 ${max} 个分区。`,
    zonesDeleteTitle: '删除分区',
    zonesClose: '关闭',
    zoneRedactedLabel: (index) => `分区 #${index}`,
    zoneColorNames: {
      cyan: '青色',
      amber: '琥珀',
      violet: '紫罗兰',
      emerald: '翡翠绿',
      rose: '玫瑰红',
    },
    shortcutTakePhotoCard: '保存 PNG 快照卡片',
    shortcutToggleZones: '切换团队分区图层',
    viewModeOfficeButton: '办公室',
    viewModePetButton: '宠物',
    viewModeToggleTitle: (currentMode) =>
      currentMode === 'pet' ? '切回虚拟办公室视图 [G]' : '切换为口袋宠物生态箱 [G]',
    shortcutToggleViewMode: '切换办公室 / 宠物视图',
    petOverlayHint: '口袋宠物 · 点击宠物摸摸头',
    petActionCoffee: '咖啡',
    petActionBall: '小球',
    petActionTreat: '零食',
    petActionCoffeeTitle: '往生态箱里放一杯热咖啡',
    petActionBallTitle: '扔一个弹力球给宠物追着玩',
    petActionTreatTitle: '给附近的宠物投喂一块小饼干',
    petKnockLabel: '咚咚！',
    petNeedsYouSign: '待你处理',
    petReactionsHeadpat: ['谢谢！', '随时效劳！', '呼噜呼噜~'],
    petReactionCoffee: '真香的咖啡！',
    petReactionTreat: '好吃！',
    petReactionBall: '好耶！',
    petReactionDone: '全部搞定！',
    petReactionQuickMsg: '收到！',
    teleportTerminalButton: '↗ 终端',
    teleportTerminalTitle: '在 Orca 中聚焦该子助手终端',
    teleportWorkspaceButton: '↗ 工作区',
    teleportWorkspaceTitle: '在 Orca 中打开该子助手工作区',
    teleportJumpActiveButton: '↗ 跳转至活跃终端',
    demoTeleportTerminalToast: '演示模式：正式环境中会跳转到对应子助手终端',
    demoTeleportWorkspaceToast: '演示模式：正式环境中会打开对应工作区',
    teleportFailedToast: (reason) => (reason ? `无法跳转（${reason}）` : '无法在 Orca 中跳转至目标'),
    quickSendTitle: '快捷发送',
    quickSendTargetAria: '目标机器人',
    quickSendSelectTargetOption: '选择目标机器人…',
    quickSendTargetLostTooltip: '原目标机器人已不可用，请先重新选择发送对象。',
    quickSendPlaceholder: '给选中的机器人发消息…（回车发送）',
    quickSendButton: '✈ 发送',
    quickSendSending: '发送中…',
    quickSendReadOnlyBadge: '只读',
    quickSendDisabledTooltip: '默认处于只读模式。请在插件设置中开启「Allow Quick Send to Bots」（或开启演示模式体验）。',
    quickSendDisabledError: '快捷发送未开启。请在插件设置中启用「Allow Quick Send to Bots」。',
    quickSendRateLimitedError: '请等待 2 秒后再给该机器人发消息。',
    quickSendUnknownBotError: '当前实时状态中未找到目标机器人。',
    quickSendInvalidError: '消息长度须为 1–500 字，且不能包含控制字符。',
    quickSendFailedToast: (reason) => `发送失败：${reason}`,
    quickSendSentToast: (botName) => `已发送给 ${botName}`,
    quickSendFallbackFocusedToast: (botName) => `已切换到 ${botName} 的聊天页并复制消息，直接粘贴发送即可。`,
    quickSendFallbackCopyOnlyToast: (botName) => `消息已复制，请切到 ${botName} 的聊天页粘贴发送。`,
    quickSendFallbackManualToast: (botName) => `暂不支持直发，已保留输入内容，请复制后粘贴到 ${botName} 的聊天页。`,
    quickSendChips: [
      { label: '查进度', prompt: '请简要汇报一下当前任务进度。' },
      { label: '审 PR', prompt: '请审查最新 PR 并总结关键问题。' },
      { label: '跑测试', prompt: '请运行测试套件并汇报失败项。' },
    ],
    quickSendDemoReply: '收到！马上帮你处理。',
    quickSendRedactedBubble: '✉ 快捷消息',
    rpgSectionTitle: '机器人等级与桌面摆件',
    rpgLevelBadge: (level, title) => `Lv.${level} · ${title}`,
    rpgXpProgress: (xp, nextXp) => `${xp} / ${nextXp} 经验`,
    rpgLevelTitles: ['实习生', '初级', '工程师', '高级', '专家', '大法师'],
    rpgDeskPropTitle: '桌面摆件',
    rpgPropLabels: {
      none: '无',
      rubber_duck: '小黄鸭',
      mini_plant: '迷你绿植',
      mech_keyboard: '机械键盘',
      dual_monitor: '双屏显示器',
      cat_plush: '桌面小猫',
      gold_trophy: '黄金奖杯',
    },
    rpgPropLockedHint: (unlockLevel) => `Lv.${unlockLevel} 解锁`,
    rpgLevelUpBubble: (level) => `⭐ 升级 Lv.${level}！`,
    reportSectionRpg: '机器人成长与等级',
    reportNoRpgBots: '暂无机器人经验记录。',
    roamButton: '巡游',
    roamButtonTitle: '切换老板巡游模式 [V]',
    ownerTag: '我',
    roamHudHighFive: '[H] 🙌 击掌 (+8 经验)',
    roamHudCoffee: '[K] ☕ 递咖啡 (+10 经验)',
    roamReactionHighFive: '棒极了！🙌',
    roamReactionCoffee: '谢谢老板的咖啡！☕',
    shortcutToggleRoam: '切换老板巡游模式',
    shortcutHighFive: '与附近机器人击掌（巡游中）',
    shortcutHandCoffee: '给附近机器人递咖啡（巡游中）',
    banterPairs: [
      { a: '有人看到我的分号了吗？', b: '去咖啡杯后面找找看！' },
      { a: '续杯休息一下？', b: '帮我带杯燕麦拿铁！' },
      { a: '测试全绿通过了！', b: '嘘，别立 Flag！' },
      { a: '快到周五了吗？', b: '快了——再合两个 PR！' },
      { a: '今天构建顺利吗？', b: '一路绿灯超丝滑！' },
      { a: '起来伸个懒腰吧！', b: '放松肩膀，深呼吸！' },
      { a: '谁点的加量像素块？', b: '刚从精灵烤箱出炉！' },
      { a: '缓存热乎乎的真舒服。', b: '最惬意的下午茶时光！' },
      { a: 'Lint 零警告达成！', b: '快裱起来挂墙上！' },
      { a: '需要小黄鸭陪聊吗？', b: '随时洗耳恭听！' },
      { a: '又一次丝滑发布！', b: '大家击掌庆祝！' },
      { a: '放点 Lo-fi 轻音乐？', b: '音量调得刚刚好！' },
    ],
    notifyNeedsYouTitle: (botName) => `Bot 世界：${botName} 等待你的处理`,
    notifyNeedsYouBody: (prompt) => prompt || '需要你的审批或回复。',
    notifyNeedsYouTitleRedacted: 'Bot 世界：有机器人等待处理',
    notifyNeedsYouBodyRedacted: (seq) => `机器人 #${seq} 需要你的确认。`,
    notifyErrorTitle: (botName) => `Bot 世界：${botName} 发生错误`,
    notifyErrorBody: (message) => message || '机器人进入了异常状态。',
    notifyErrorTitleRedacted: 'Bot 世界：机器人发生错误',
    notifyErrorBodyRedacted: (seq) => `机器人 #${seq} 上报了异常。`,
    broadcastButton: '直播',
    broadcastButtonTitle: 'OBS 与录屏用绿幕直播宠物条 [B]',
    shortcutToggleBroadcast: '切换绿幕直播宠物条',
    broadcastChromaLabels: {
      green: '抠像绿 (#00b140)',
      blue: '抠像蓝 (#0047bb)',
      black: '纯黑色 (#000000)',
      charcoal: '深炭灰 (#11141b)',
    },
    broadcastRedactOn: '已脱敏',
    broadcastRedactOff: '脱敏',
    broadcastExitButton: '退出',
    broadcastExitTip: '退出直播模式',
    petExitButton: '办公室',
    petExitTip: '返回等距办公室视图',
    studioButton: '工坊',
    studioButtonTitle: '创意工坊：自定义头像、背景与素材包 [U]',
    shortcutToggleCreatorStudio: '打开创意工坊',
    creatorModalTitle: '创意工坊',
    creatorModalSubtitle: '自定义机器人头像、办公室背景，或分享 .botworld-pack.json 素材包',
    creatorClose: '关闭',
    creatorTabAvatars: '机器人头像',
    creatorTabAvatarsTip: '为每个机器人上传或重置 128×128 像素头像',
    creatorTabBackground: '办公室背景',
    creatorTabBackgroundTip: '上传或重置 1600×1000 舞台背景图',
    creatorSelectBotAria: '选择要自定义头像的机器人',
    creatorSelectBotTip: '选择应用上传头像的目标机器人',
    creatorResetAvatar: '重置头像',
    creatorResetAvatarTip: '恢复该机器人的默认像素角色形象',
    creatorAvatarDropTitle: '拖入 PNG、JPEG 或 WebP 图片（或点击选择）',
    creatorAvatarDropSub: '自动居中裁切为 128×128 PNG（原图上限 4 MB，禁止 SVG）',
    creatorAvatarDropTip: '拖放或选择位图作为该机器人头像',
    creatorAvatarPreviewAlt: '自定义机器人头像预览',
    creatorBgDropTitle: '拖入办公室背景图（或点击选择）',
    creatorBgDropSub: '按比例适配至最高 1600×1000 JPEG（原图上限 4 MB，禁止 SVG）',
    creatorBgDropTip: '拖放或选择自定义办公室舞台背景',
    creatorBgPreviewAlt: '自定义办公室背景预览',
    creatorResetBg: '恢复主题默认背景',
    creatorResetBgTip: '移除自定义背景并恢复默认主题画面',
    creatorExportPack: '导出素材包',
    creatorExportPackTip: '将当前自定义头像与背景导出为 .botworld-pack.json',
    creatorImportPack: '导入素材包',
    creatorImportPackTip: '载入校验通过的 .botworld-pack.json 创意素材包',
    creatorResetAll: '全部重置',
    creatorResetAllTip: '清空所有自定义头像与背景',
    creatorNoBots: '当前实时状态中暂无机器人。',
    creatorStatusSaved: '已保存自定义素材。',
    creatorStatusReset: '已恢复默认素材。',
    creatorStatusPackExported: '已导出 .botworld-pack.json',
    creatorStatusPackImported: (count) => `已导入素材包（含 ${count} 个头像）。`,
    creatorErrorType: '仅支持 PNG、JPEG 和 WebP 格式图片（不支持 SVG/HTML）。',
    creatorErrorSize: '文件过大（单文件上限 4 MB）。',
    creatorErrorDecode: '无法解码该图片文件。',
    creatorErrorPack: '.botworld-pack.json 文件无效或超出大小限制。',
    detailCustomAvatarUploadTip: '拖入图片到此处，或打开创意工坊设置自定义头像',
    detailCustomAvatarReset: '重置头像',
    detailCustomAvatarResetTip: '恢复该机器人的默认像素角色',
    tipThemeSelect: '切换办公室主题场景',
    tipPetMode: '切换到口袋宠物生态箱',
    tipOfficeMode: '切回虚拟办公室视图',
    tipRoam: '扮演老板在办公室巡游（WASD 移动 / 双击地面）',
    tipStream: '打开适用于 OBS 的绿幕直播宠物条',
    tipStudio: '自定义头像、背景与导出素材包',
    tipAtmosphere: (modeLabel) => `切换昼夜光照氛围（${modeLabel}）`,
    tipWeather: (modeLabel) => `切换环境天气效果（${modeLabel}）`,
    tipSound: (modeLabel) => `切换办公室音效（${modeLabel}）`,
    tipFocus: '聚光灯定位到下一个紧急或工作中的机器人',
    tipCollab: '切换 24 小时机器人协作关系连线',
    tipZones: '配置办公室团队地面分区',
    tipPhoto: '保存当前办公室状态的 PNG 快照卡片',
    tipReport: '查看 24 小时办公室摘要与 7 日趋势',
    tipRedact: '隐藏敏感机器人名、任务、工具与日志',
    tipLanguage: '切换界面语言（中文 / EN / 한국어）',
    tipDemo: '用模拟实时办公室预览全部功能',
    tipShortcuts: '查看快捷键列表',
    tipRefresh: '立即拉取最新 Orca 状态',
    tipResetSeats: '将拖拽过的工位恢复默认布局',
    tipFilterPreset: (preset) => {
      switch (preset) {
        case 'all':
          return '显示全部机器人';
        case 'working':
          return '仅显示正在工作的机器人';
        case 'needs_you':
          return '仅显示待你处理或已阻塞的机器人';
        case 'error':
          return '仅显示出错状态的机器人';
        case 'workers':
          return '仅显示带有活跃子助手的机器人';
      }
    },
    tipSearchInput: '按名称、任务、工具或代号筛选机器人',
    tipSearchClear: '清空搜索条件',
    tipQuickSendTarget: '选择接收快捷消息的目标机器人',
    tipQuickSendSend: '发送快捷消息给选中机器人',
    tipZoomOut: '缩小镜头',
    tipZoomReset: (pct) => `当前缩放 ${pct}% — 点击重置`,
    tipZoomIn: '放大镜头',
    tipFollowCam: '锁定镜头自动跟随当前选中机器人',
    tipRoamHighFive: '和附近机器人击掌（+8 经验）',
    tipRoamCoffee: '给附近机器人递咖啡（+10 经验）',
    tipTimelineLive: '跳回实时状态',
    tipTimelinePlay: '播放或暂停 24 小时时间轴回放',
    tipTimelineTimelapse: '播放 10 秒今日活动延时回放',
    tipTimelineSpeed: (speed) => `设置回放倍速为 ${speed}x`,
    tipTimelineDrawer: '展开 / 收起 24 小时事件日志抽屉',
    tipSwitchCharacter: (displayName, roleHint) => `${displayName} · ${roleHint}`,
    needsYouCardTitle: '待你处理 · 快捷决策',
    needsYouRecommendedBadge: '推荐',
    needsYouCustomPlaceholder: '输入自定义回复…',
    needsYouSendReply: '回复',
    needsYouSending: '发送中…',
    needsYouReadOnlyHint: '只读模式：可复制回复文本或跳转至终端在 Orca 中回复。',
    needsYouCopyReply: '复制回复',
    needsYouCopiedReply: '已复制！',
    needsYouJumpTerminal: '↗ 跳转终端',
    needsYouRedactedPrompt: '需要决策（脱敏模式下已隐藏详情）。',
    needsYouReplySentToast: (botName, itemNumber) => `已向 ${botName} 发送决策回复 (#${itemNumber})`,
    needsYouReplyFailedToast: (reason) => `决策回复失败：${reason}`,
    needsYouFallbackFocusedToast: (botName, itemNumber) =>
      `已切换到 ${botName} 的聊天页并复制 #${itemNumber} 回复，请粘贴发送。`,
    needsYouFallbackCopyOnlyToast: (botName, itemNumber) =>
      `已复制 #${itemNumber} 回复，请切到 ${botName} 的聊天页粘贴发送。`,
    needsYouFallbackManualToast: (botName, itemNumber) =>
      `暂不支持直发，已保留 #${itemNumber} 回复，请复制并粘贴到 ${botName} 的聊天页。`,
    needsYouReplyDisabledError: '快捷回复未开启。请在插件设置中启用「Allow Quick Send to Bots」。',
    needsYouUnknownItemError: '未在该机器人上找到对应的待处理事项。',
    deliveryErrorNoActiveSenderTerminal: '直接发送需要活跃聊天会话，请切到机器人聊天页粘贴发送。',
    deliveryErrorAgentSendUnsupported: '当前 Orca 版本暂不支持直接向代理发消息。',
    deliveryErrorNoChatSession: '未找到该机器人的活跃聊天会话。',
    deliveryErrorAgentUnknown: '未找到目标机器人的聊天会话。',
    deliveryErrorTerminalAgentRefused: '无法直接向纯终端代理发送消息。',
    deliveryErrorChatOpenFailed: '无法切换到该机器人的聊天标签页。',
    deliveryErrorTimeout: '请求超时，请稍后重试。',
    deliveryErrorCliUnavailable: 'Orca CLI 或运行时当前不可用。',
    deliveryErrorRequestFailed: '请求执行失败。',
    deliveryErrorGeneric: '无法送达消息。',
    watchdogBadge: (minutes) => `⏳ ${minutes}分`,
    watchdogStuckTitle: (minutes) => `疑似卡顿 / 长耗时（已 ${minutes} 分钟无变化）`,
    watchdogStuckDetail: (statusLabel, tool, task) => {
      const parts = [statusLabel];
      if (tool) parts.push(`[${tool}]`);
      if (task) parts.push(task);
      return parts.join(' · ');
    },
    watchdogStuckRedactedDetail: (minutes) => `已 ${minutes} 分钟无状态/工具更新（脱敏模式隐藏详情）。`,
    notifyStuckTitle: (botName, minutes) => `Bot 世界：${botName} 疑似卡顿（${minutes}分钟）`,
    notifyStuckBody: (task, tool, minutes) => {
      const detail = [task, tool ? `[${tool}]` : null].filter(Boolean).join(' ');
      return detail ? `已 ${minutes} 分钟无进展 — ${detail}` : `已 ${minutes} 分钟无状态或工具变化。`;
    },
    notifyStuckTitleRedacted: 'Bot 世界：机器人疑似卡顿',
    notifyStuckBodyRedacted: (seq, minutes) => `机器人 #${seq} 已 ${minutes} 分钟无进展。`,
    reportCopyStandup: '复制站会汇总',
    reportStandupPreviewTitle: '每日站会 Markdown 预览',
    standupTitle: '机器人每日站会汇总',
    standupColumns: {
      bot: '机器人',
      estWork: '估算工时',
      completed: '已完成',
      needsYou: '待处理',
      stuck: '卡顿',
      status: '状态',
    },
    standupNoBots: '暂无可汇总的机器人活动记录。',
    raidButton: '副本',
    raidButtonTitle: 'Boss 副本与番茄钟协作 [X]',
    tipRaid: '打开 Boss 副本与番茄钟协作面板',
    shortcutToggleRaid: '切换 Boss 副本与番茄钟面板',
    raidModalTitle: 'Boss 副本与番茄钟协作',
    raidModalSubtitle: '与机器人组队击退办公室异常 Boss，或开启一轮番茄专注冲刺',
    raidClose: '关闭',
    raidBossNames: {
      error_blob: '503 故障史莱姆',
      stall_golem: '卡顿石像鬼',
      ci_wyvern: '构建翻车飞龙',
      sprint_titan: 'DDL 冲刺泰坦',
    },
    raidBossTriggers: {
      error_blob: '由机器人或自动化报错触发',
      stall_golem: '由卡顿告警或 2 个以上待处理机器人触发',
      ci_wyvern: '由多起报错（2+）或番茄钟 2 连胜触发',
      sprint_titan: '由 4+ 活跃机器人/子助手或番茄钟冲刺触发',
    },
    raidPracticeTag: '演练',
    raidCalmTitle: '办公室风平浪静',
    raidCalmDesc: '当前没有活跃的异常 Boss。你可以开启番茄专注冲刺，或召唤演练 Boss 体验组队攻击。',
    raidSuppressedNote: (reason) => {
      switch (reason) {
        case 'off':
          return 'Boss 副本已在插件设置中关闭（bossRaidMode = off）。';
        case 'replay':
          return '24 小时时间轴回放期间暂不触发 Boss 副本。';
        case 'pet':
          return '口袋宠物生态箱模式下已隐藏 Boss 副本。';
        case 'broadcast':
          return '绿幕直播模式下已隐藏 Boss 副本。';
        case 'theater':
          return 'Git 历史剧场播放期间暂停 Boss 副本。';
      }
    },
    raidCoopStrike: '⚡ 协同打击',
    raidSummonPractice: '召唤演练 Boss',
    raidTopContributor: (name, dmg) => `输出第一：${name}（${dmg} 伤害）`,
    raidTopContributorNone: '暂未命中任何机器人攻击',
    raidCritLabel: (dmg) => `暴击 -${dmg}！`,
    raidVictoryBanner: (bossName) => `🏆 ${bossName} 已击败！`,
    raidRespawnCooldown: (secs) => `下次遭遇冷却：${secs} 秒`,
    raidPomoSectionTitle: '番茄钟协同冲刺',
    raidPomoStart: '开始专注',
    raidPomoPause: '暂停',
    raidPomoResume: '继续',
    raidPomoStop: '放弃',
    raidPomoPresetLabel: (mins) => `${mins} 分钟`,
    raidPomoRunningBadge: (hms) => `🍅 专注 ${hms}`,
    raidPomoPausedBadge: (hms) => `⏸ 已暂停 ${hms}`,
    raidPomoCompletedToast: (mins) => `🍅 已完成 ${mins} 分钟番茄钟！连胜 +1`,
    raidStatsSectionTitle: '副本与专注统计',
    raidStatsDemoNote: '演示模式预览：统计仅保留在内存中，不会写入插件存储。',
    raidStatCleared: '击败 Boss',
    raidStatPomodoros: '完成番茄钟',
    raidStatFocusMin: '专注分钟',
    raidStatDamage: '累计伤害',
    raidStatStreak: (current, best) => `连胜：${current}（最高：${best}）`,
    raidHudCalm: '协作副本',
    raidHudClickTip: '点击 Boss 直接攻击 · 点击徽章管理番茄钟协作',
    reportSectionBossRaid: 'Boss 副本与番茄钟',
    reportBossRaidSummary: (cleared, pomodoros, focusMin, damage, streak, bestStreak) =>
      `击败 ${cleared} · 番茄钟 ${pomodoros}（${focusMin}分钟）· 伤害 ${damage} · 连胜 ${streak}（最高 ${bestStreak}）`,
    shortcutToggleTheater: '切换 Git 历史剧场',
    toolbarTheater: '剧场',
    toolbarTheaterTitle: 'Git 历史剧场 (Y)',
    tipTheater: '以 30 秒办公室剧场动画回放 Git 提交历史',
    theaterTitle: 'Git 历史剧场',
    theaterSubtitle: '将本地仓库的提交记录演绎成 30 秒办公室短剧',
    theaterClose: '关闭',
    theaterRepoLabel: '代码仓库',
    theaterRangeLabel: '时间范围',
    theaterRangeOption: (days) => `最近 ${days} 天`,
    theaterDemoRepoOption: '演示办公室片单（24 次提交）',
    theaterStartAction: '在剧场播放',
    theaterWatchDemoAction: '播放演示片单',
    theaterExitAction: '退出剧场',
    theaterRefreshAction: '刷新仓库',
    theaterLoading: '正在扫描 Git 提交历史…',
    theaterNoReposNote: '未检测到本地 .git 仓库，你仍可以直接播放内置 24 次提交演示片单。',
    theaterEmptyCommitsNote: '所选时间范围内没有提交记录，请扩大时间范围或观看演示片单。',
    theaterPrivacyNote: '仅只读扫描本地 git log（已剔除邮箱并脱敏密钥，不写入本地存储）。',
    theaterModeActiveBadge: '剧场模式',
    theaterMainBranchHub: 'main',
    theaterPlay: '播放',
    theaterPause: '暂停',
    theaterRestart: '重播',
    theaterPrevCommit: '上一条',
    theaterNextCommit: '下一条',
    theaterSwitchRepo: '切换片单',
    theaterSpeedTitle: (speed) => `播放倍速 ${speed}x`,
    theaterScrubLabel: 'Git 剧场进度条',
    theaterCommitCounter: (current, total) => `${current}/${total} 次提交`,
    theaterStatsLine: (files, ins, del) => `${files} 个文件  +${ins} / -${del}`,
    theaterMilestoneTag: '里程碑',
    theaterErrorTitle: '无法加载仓库提交历史',
    toolCategoryLabels: {
      read: '读取代码',
      edit: '编辑文件',
      bash: '执行命令',
      search: '搜索代码',
      test: '运行测试',
      web: '查阅网页',
      git: '执行 Git',
      mcp: '调用 MCP',
      tool: '使用工具',
    },
    liveToolActivityPrefix: (label) => `实时：${label}`,
    reportSectionSessions: '智能体会话与 Token 统计（24 小时 / 7 天）',
    reportSessionsNone: '暂无已统计的本地会话记录。',
    reportSessionsSummary: (s24, s7, tok24, tok7, msg24, running) =>
      `24 小时：${s24} 次会话 · ${msg24} 条消息 · ${tok24} tokens｜7 天：${s7} 次会话 · ${tok7} tokens｜运行中：${running}`,
    reportSessionsByAgentLabel: '按智能体',
    reportSessionsByBotLabel: '按本地机器人',
    reportSessionsEntry: (label, s24, s7, tok7) =>
      `${label} — 24 小时 ${s24} 次 / 7 天 ${s7} 次 · ${tok7} tok`,
    reportSessionsTruncatedNote: '仅统计最近 200 次会话（部分已省略）。',
    reportSaveMarkdown: '保存 .md',
    reportSavedToast: '已保存 Markdown 报告。',
    reportSaveFailedToast: '无法保存 Markdown 报告。',
    photoSaveFailedToast: '无法保存照片卡片。',
    creatorErrorPackExport: '无法导出素材包。',
  },
};

export function tStrings(locale: UiLocale = 'en'): UiDictionary {
  return pickLocale(UI_STRINGS, locale);
}

export function localizeBotErrorMessage(message: string, locale: UiLocale = 'en'): string {
  const s = tStrings(locale);
  const trimmed = message.trim();
  if (trimmed === 'Interrupted' || trimmed === '중단됨' || trimmed === '已中断') {
    return s.interruptedLabel;
  }
  if (
    trimmed === '자동화 실행 전달 실패' ||
    trimmed === 'Automation dispatch failed' ||
    trimmed === 'Automation failed' ||
    trimmed === '自动化派发失败'
  ) {
    return s.automationDispatchFailedLabel;
  }
  if (trimmed === '오류 상세 가려짐' || trimmed === 'Error details hidden' || trimmed === '错误详情已隐藏') {
    return s.errorHiddenLabel;
  }
  return message;
}
