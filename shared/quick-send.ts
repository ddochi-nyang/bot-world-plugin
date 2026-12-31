import { scrubAll } from '../src/redact.ts';
import {
  type ItemReplyResponse,
  type QuickSendResponse,
  type UiLocale,
  type WorldSnapshot,
  isSafeKey,
} from '../src/types.ts';
import { clearChildren, copyTextToClipboard, el } from './dom.ts';
import { getBotRedactedAlias, localSnapshot, orderedSnapshotBotIds } from './filter.ts';
import { tStrings } from './i18n.ts';
import { clearTooltip, setTooltip } from './tooltip.ts';

const ABS_PATH_RE = /(?:\/Users\/|\/home\/|\/var\/|\/tmp\/|\/Applications\/|[A-Za-z]:\\)\S+/g;
const RAW_CODE_TOKEN_RE = /^[a-z][a-z0-9_]{2,}$/;

export function localizeDeliveryErrorReason(options: {
  code?: string;
  error?: string;
  locale: UiLocale;
  redactMode: boolean;
  kind?: 'quick_send' | 'needs_you';
}): string {
  const s = tStrings(options.locale);
  const code = (options.code ?? '').trim().toLowerCase();
  const rawErr = (options.error ?? '').trim();
  const rawLower = rawErr.toLowerCase();

  if (code === 'disabled') {
    return options.kind === 'needs_you' ? s.needsYouReplyDisabledError : s.quickSendDisabledError;
  }
  if (code === 'rate_limited') return s.quickSendRateLimitedError;
  if (code === 'unknown_bot') return s.quickSendUnknownBotError;
  if (code === 'unknown_item') return s.needsYouUnknownItemError;
  if (code === 'invalid_params') return s.quickSendInvalidError;

  const combined = `${code} ${rawLower}`;
  if (combined.includes('no_active_sender_terminal')) {
    return s.deliveryErrorNoActiveSenderTerminal;
  }
  if (combined.includes('agent_send_unsupported')) {
    return s.deliveryErrorAgentSendUnsupported;
  }
  if (combined.includes('no_chat_session')) {
    return s.deliveryErrorNoChatSession;
  }
  if (combined.includes('agent_unknown')) {
    return s.deliveryErrorAgentUnknown;
  }
  if (combined.includes('terminal_agent_refused')) {
    return s.deliveryErrorTerminalAgentRefused;
  }
  if (combined.includes('chat_open_failed')) {
    return s.deliveryErrorChatOpenFailed;
  }
  if (combined.includes('timeout')) {
    return s.deliveryErrorTimeout;
  }
  if (combined.includes('cli_unavailable') || combined.includes('runtime_unavailable')) {
    return s.deliveryErrorCliUnavailable;
  }
  if (combined.includes('request_failed') || combined === 'request failed') {
    return s.deliveryErrorRequestFailed;
  }

  if (options.redactMode) {
    return s.deliveryErrorGeneric;
  }
  if (rawErr.length === 0 || RAW_CODE_TOKEN_RE.test(rawErr)) {
    return s.deliveryErrorGeneric;
  }
  const sanitized = scrubAll(rawErr).replace(ABS_PATH_RE, '[path]').trim();
  if (sanitized.length === 0 || sanitized.includes('[path]')) {
    return s.deliveryErrorGeneric;
  }
  return sanitized;
}

export type QuickSendOutcome = {
  ok: boolean;
  clearInput: boolean;
  launchCourier: boolean;
  shouldRefresh: boolean;
  toastMessage: string;
  copiedToClipboard: boolean;
};

export async function resolveQuickSendResponseOutcome(options: {
  response: QuickSendResponse;
  botId: string;
  snapshot: WorldSnapshot;
  locale: UiLocale;
  redactMode: boolean;
  message: string;
  copyText?: (text: string) => Promise<boolean>;
}): Promise<QuickSendOutcome> {
  const s = tStrings(options.locale);
  const res = options.response;
  if (!res.ok) {
    const reason = localizeDeliveryErrorReason({
      code: res.code,
      error: res.error,
      locale: options.locale,
      redactMode: options.redactMode,
      kind: 'quick_send',
    });
    return {
      ok: false,
      clearInput: false,
      launchCourier: false,
      shouldRefresh: false,
      toastMessage: s.quickSendFailedToast(reason),
      copiedToClipboard: false,
    };
  }

  const targetDisplay = options.redactMode
    ? getBotRedactedAlias(options.botId, options.snapshot, options.locale)
    : scrubAll(res.botName);

  if (res.deliveryMode === 'fallback_chat_copy') {
    const textToCopy =
      typeof res.clipboardText === 'string' && res.clipboardText.length > 0
        ? res.clipboardText
        : options.message;
    const copyFn = options.copyText ?? copyTextToClipboard;
    const copied = await copyFn(textToCopy);
    if (copied) {
      return {
        ok: true,
        clearInput: true,
        launchCourier: false,
        shouldRefresh: false,
        toastMessage: res.chatFocused
          ? s.quickSendFallbackFocusedToast(targetDisplay)
          : s.quickSendFallbackCopyOnlyToast(targetDisplay),
        copiedToClipboard: true,
      };
    }
    return {
      ok: true,
      clearInput: false,
      launchCourier: false,
      shouldRefresh: false,
      toastMessage: s.quickSendFallbackManualToast(targetDisplay),
      copiedToClipboard: false,
    };
  }

  return {
    ok: true,
    clearInput: true,
    launchCourier: true,
    shouldRefresh: res.deliveryMode !== 'demo',
    toastMessage: s.quickSendSentToast(targetDisplay),
    copiedToClipboard: false,
  };
}

export type ItemReplyOutcome = {
  ok: boolean;
  clearDraft: boolean;
  preserveTextForDraft: string | null;
  launchCourier: boolean;
  shouldRefresh: boolean;
  toastMessage: string;
  copiedToClipboard: boolean;
};

export async function resolveItemReplyResponseOutcome(options: {
  response: ItemReplyResponse;
  botId: string;
  itemNumber: number;
  snapshot: WorldSnapshot;
  locale: UiLocale;
  redactMode: boolean;
  answerText: string;
  copyText?: (text: string) => Promise<boolean>;
}): Promise<ItemReplyOutcome> {
  const s = tStrings(options.locale);
  const res = options.response;
  if (!res.ok) {
    const reason = localizeDeliveryErrorReason({
      code: res.code,
      error: res.error,
      locale: options.locale,
      redactMode: options.redactMode,
      kind: 'needs_you',
    });
    return {
      ok: false,
      clearDraft: false,
      preserveTextForDraft: null,
      launchCourier: false,
      shouldRefresh: false,
      toastMessage: s.needsYouReplyFailedToast(reason),
      copiedToClipboard: false,
    };
  }

  const targetDisplay = options.redactMode
    ? getBotRedactedAlias(options.botId, options.snapshot, options.locale)
    : scrubAll(res.botName);

  if (res.deliveryMode === 'fallback_chat_copy') {
    const textToCopy =
      typeof res.clipboardText === 'string' && res.clipboardText.length > 0
        ? res.clipboardText
        : `[Item #${options.itemNumber}] ${options.answerText}`;
    const copyFn = options.copyText ?? copyTextToClipboard;
    const copied = await copyFn(textToCopy);
    if (copied) {
      return {
        ok: true,
        clearDraft: true,
        preserveTextForDraft: null,
        launchCourier: false,
        shouldRefresh: false,
        toastMessage: res.chatFocused
          ? s.needsYouFallbackFocusedToast(targetDisplay, options.itemNumber)
          : s.needsYouFallbackCopyOnlyToast(targetDisplay, options.itemNumber),
        copiedToClipboard: true,
      };
    }
    return {
      ok: true,
      clearDraft: false,
      preserveTextForDraft: options.redactMode ? null : textToCopy,
      launchCourier: false,
      shouldRefresh: false,
      toastMessage: s.needsYouFallbackManualToast(targetDisplay, options.itemNumber),
      copiedToClipboard: false,
    };
  }

  return {
    ok: true,
    clearDraft: true,
    preserveTextForDraft: null,
    launchCourier: true,
    shouldRefresh: res.deliveryMode !== 'demo',
    toastMessage: s.needsYouReplySentToast(targetDisplay, options.itemNumber),
    copiedToClipboard: false,
  };
}

export type QuickSendBarState = {
  snapshot: WorldSnapshot;
  selectedBotId: string | null;
  redactMode: boolean;
  allowQuickSend: boolean;
  demoMode: boolean;
  locale: UiLocale;
  sending: boolean;
};

export class QuickSendBar {
  readonly root: HTMLElement;
  private readonly targetSelect: HTMLSelectElement;
  readonly input: HTMLInputElement;
  private readonly sendBtn: HTMLButtonElement;
  private readonly readOnlyBadge: HTMLSpanElement;
  private readonly chipsWrap: HTMLDivElement;
  private readonly onSelectBot?: (botId: string) => void;
  private readonly onSend: (botId: string, message: string) => void;

  private lastTargetBotId: string | null = null;
  private lastLocale: UiLocale | null = null;
  private lastOptionSig = '';
  private currentAllowQuickSend = false;
  private currentDemoMode = false;
  private currentSending = false;
  private remoteSelected = false;
  private targetLostWithDraft = false;
  private currentValidBotIds: Set<string> = new Set();
  private lastState: QuickSendBarState | null = null;

  constructor(options: {
    compact?: boolean;
    onSelectBot?: (botId: string) => void;
    onSend: (botId: string, message: string) => void;
  }) {
    this.onSelectBot = options.onSelectBot;
    this.onSend = options.onSend;

    this.targetSelect = el('select', {
      className: 'bw-select bw-quicksend-select',
      ariaLabel: 'Target bot',
      onChange: () => {
        const val = this.targetSelect.value;
        this.lastTargetBotId = val || null;
        if (val && this.currentValidBotIds.has(val)) {
          this.confirmTargetSelection(val);
          this.onSelectBot?.(val);
        }
      },
    }) as HTMLSelectElement;

    this.input = el('input', {
      type: 'text',
      className: 'bw-quicksend-input',
      maxLength: 500,
      placeholder: 'Message selected bot… (Enter to send)',
      onInput: () => {
        if (this.targetLostWithDraft && !this.hasDraft() && this.lastState) {
          this.update(this.lastState);
        }
      },
      onKeyDown: (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) {
          ev.preventDefault();
          this.submit();
        } else if (ev.key === 'Escape') {
          ev.stopPropagation();
          this.input.blur();
        }
      },
    }) as HTMLInputElement;

    this.sendBtn = el(
      'button',
      {
        type: 'button',
        className: 'bw-btn bw-btn-primary bw-quicksend-btn',
        onClick: () => this.submit(),
      },
      '✈ Send'
    ) as HTMLButtonElement;

    this.readOnlyBadge = el('span', { className: 'bw-quicksend-ro-badge bw-hidden' }, 'Read-only');

    this.chipsWrap = el('div', { className: 'bw-quicksend-chips' }) as HTMLDivElement;

    const mainRow = el(
      'div',
      { className: 'bw-quicksend-row' },
      this.targetSelect,
      this.input,
      this.sendBtn,
      this.readOnlyBadge
    );

    this.root = el(
      'div',
      {
        className: options.compact ? 'bw-quicksend-bar bw-quicksend-bar-compact' : 'bw-quicksend-bar',
      },
      mainRow,
      this.chipsWrap
    );
  }

  hasDraft(): boolean {
    return this.input.value.trim().length > 0;
  }

  confirmTargetSelection(botId?: string): void {
    const targetId = botId ?? this.lastState?.selectedBotId ?? null;
    if (!targetId || !this.currentValidBotIds.has(targetId)) {
      return;
    }
    this.targetLostWithDraft = false;
    if (this.lastState) {
      this.update({
        ...this.lastState,
        selectedBotId: targetId,
      });
    }
  }

  private submit(): void {
    if (this.currentSending || this.remoteSelected || this.targetLostWithDraft) return;
    const targetId = this.targetSelect.value;
    const msg = this.input.value.trim();
    if (!targetId || !this.currentValidBotIds.has(targetId) || msg.length === 0) return;
    this.onSend(targetId, msg);
  }

  clearInput(): void {
    this.input.value = '';
    this.targetLostWithDraft = false;
  }

  update(state: QuickSendBarState): void {
    const s = tStrings(state.locale);
    this.lastState = state;
    this.currentAllowQuickSend = state.allowQuickSend;
    this.currentDemoMode = state.demoMode;
    this.currentSending = state.sending;

    // Messages only go to this computer's bots. While a bot on a paired one is selected, the bar is
    // empty and sends nothing, because its last target is not the bot the owner is looking at.
    const { selectedBotId } = state;
    this.remoteSelected = Boolean(selectedBotId && state.snapshot.bots[selectedBotId]?.machine);
    this.root.classList.toggle('bw-bar-empty', this.remoteSelected);
    this.root.inert = this.remoteSelected;
    this.root.setAttribute('aria-hidden', String(this.remoteSelected));

    const snapshot = localSnapshot(state.snapshot);
    const botIds = orderedSnapshotBotIds(snapshot);
    const optPairs: Array<{ id: string; label: string }> = botIds
      .filter((id) => isSafeKey(id) && Object.hasOwn(snapshot.bots, id))
      .map((id) => ({
        id,
        label: state.redactMode
          ? getBotRedactedAlias(id, snapshot, state.locale)
          : scrubAll(snapshot.bots[id].name),
      }));

    this.currentValidBotIds = new Set(optPairs.map((o) => o.id));
    const draft = this.hasDraft();
    const previousTargetLost =
      this.lastTargetBotId !== null && !this.currentValidBotIds.has(this.lastTargetBotId);

    if (previousTargetLost && draft) {
      this.targetLostWithDraft = true;
      this.lastTargetBotId = null;
    } else if (!draft) {
      this.targetLostWithDraft = false;
    }

    const localeChanged = this.lastLocale !== state.locale;
    const sig = `${this.targetLostWithDraft ? `lost:${s.quickSendSelectTargetOption}|` : ''}${optPairs.map((o) => `${o.id}:${o.label}`).join('|')}`;
    if (sig !== this.lastOptionSig) {
      this.lastOptionSig = sig;
      clearChildren(this.targetSelect);
      if (this.targetLostWithDraft) {
        this.targetSelect.appendChild(
          el('option', { value: '', disabled: true }, s.quickSendSelectTargetOption) as HTMLOptionElement
        );
      }
      for (const pair of optPairs) {
        this.targetSelect.appendChild(
          el('option', { value: pair.id }, pair.label) as HTMLOptionElement
        );
      }
    }

    const desiredTarget = this.targetLostWithDraft
      ? ''
      : state.selectedBotId && this.currentValidBotIds.has(state.selectedBotId)
        ? state.selectedBotId
        : this.lastTargetBotId && this.currentValidBotIds.has(this.lastTargetBotId)
          ? this.lastTargetBotId
          : (optPairs[0]?.id ?? '');

    if (this.targetSelect.value !== desiredTarget) {
      this.targetSelect.value = desiredTarget;
    }
    this.lastTargetBotId = desiredTarget || null;

    if (localeChanged) {
      this.lastLocale = state.locale;
      this.targetSelect.setAttribute('aria-label', s.quickSendTargetAria);
      this.input.placeholder = s.quickSendPlaceholder;
      this.input.setAttribute('aria-label', s.quickSendTitle);

      clearChildren(this.chipsWrap);
      for (const chip of s.quickSendChips) {
        this.chipsWrap.appendChild(
          el(
            'button',
            {
              type: 'button',
              className: 'bw-quicksend-chip',
              tooltip: chip.prompt,
              onClick: () => {
                this.input.value = chip.prompt;
                this.input.focus();
              },
            },
            chip.label
          )
        );
      }
    }

    const hasTarget = desiredTarget.length > 0;
    const canSend = hasTarget && optPairs.length > 0 && (state.demoMode || state.allowQuickSend);
    this.sendBtn.textContent = state.sending ? s.quickSendSending : s.quickSendButton;
    this.sendBtn.disabled =
      state.sending || !hasTarget || optPairs.length === 0 || (!state.demoMode && !state.allowQuickSend);
    this.targetSelect.disabled = optPairs.length === 0;
    this.input.disabled = optPairs.length === 0;

    setTooltip(
      this.targetSelect,
      this.targetLostWithDraft ? s.quickSendTargetLostTooltip : s.tipQuickSendTarget
    );

    if (!state.demoMode && !state.allowQuickSend) {
      this.readOnlyBadge.textContent = s.quickSendReadOnlyBadge;
      setTooltip(this.readOnlyBadge, s.quickSendDisabledTooltip);
      this.readOnlyBadge.classList.remove('bw-hidden');
      setTooltip(this.sendBtn, s.quickSendDisabledTooltip);
      setTooltip(this.input, s.quickSendDisabledTooltip);
    } else {
      this.readOnlyBadge.classList.add('bw-hidden');
      clearTooltip(this.readOnlyBadge);
      setTooltip(
        this.sendBtn,
        this.targetLostWithDraft
          ? s.quickSendTargetLostTooltip
          : canSend
            ? s.tipQuickSendSend
            : s.quickSendButton
      );
      clearTooltip(this.input);
    }
  }
}
