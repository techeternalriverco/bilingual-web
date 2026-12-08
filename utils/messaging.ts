import { browser } from 'wxt/browser';
import type { ScriptPublicPath } from 'wxt/utils/inject-script';
import { PAGE_STATES, type PageState, type PageTranslator } from './page-translator';
import {
  DISPLAY_MODES,
  HOVER_MODIFIERS,
  PAGE_REGIONS,
  type PageSettings,
  type Settings,
  SITE_RULE_CHOICES,
  type SiteRuleChoice,
  TRANSLATION_STYLES,
  toPageSettings,
} from './settings-values';
import { type Failure, parseFailure, TranslationFailure, toFailure } from './translation-failure';
import type { TranslateRequest, TranslateResponse } from './translation-service';

/** Content script → background: translate one batch. */
interface TranslateMessage {
  type: 'translateBatch';
  request: TranslateRequest;
}

/** Background or popup → content script. */
type PageMessage = { type: 'togglePage' } | { type: 'getPageStatus' };

/** Content script → background: read, set, or clear the sending page's tab mark. */
export type TabTranslationMarkMessage =
  | { type: 'getTabTranslationMark' }
  | { type: 'setTabTranslationMark'; marked: boolean };

type TranslateReply =
  | { ok: true; translations: TranslateResponse }
  | { ok: false; failure: Failure };

/** What the content script reports about its page, for the popup. */
export interface PageStatus {
  state: PageState;
  /** The page's `location.hostname`. */
  hostname: string;
  /** The site rule in effect for the open page: the one read when it loaded. */
  siteRule: SiteRuleChoice;
}

// Listeners reply through sendResponse and return true: the long-supported way to answer asynchronously.

/** Background: opens setup on behalf of a content script. */
export function listenForOpenOptionsPage(): void {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== 'openOptionsPage') return;
    void browser.runtime.openOptionsPage().then(
      () => sendResponse(true),
      () => sendResponse(false),
    );
    return true;
  });
}

/** Content script: asks the background to open the extension's options page. */
export async function requestOpenOptionsPage(): Promise<void> {
  await browser.runtime.sendMessage({ type: 'openOptionsPage' });
}

/** Content script: persists the global button position through the background. */
export async function saveFloatingButtonTop(top: number): Promise<void> {
  await browser.runtime.sendMessage({ type: 'saveFloatingButtonTop', top });
}

/** Background: accepts only the button position from a page-originated save. */
export function listenForSaveFloatingButtonTop(deps: {
  saveSettings(changes: Partial<Settings>): Promise<void>;
}): void {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== 'saveFloatingButtonTop') return;
    if (typeof message.top !== 'number' || !Number.isFinite(message.top)) return;
    void deps.saveSettings({ floatingButtonTop: Math.max(0, Math.min(1, message.top)) }).then(
      () => sendResponse(true),
      () => sendResponse(false),
    );
    return true;
  });
}

/** Background: supplies page settings without handing the key to a content script. */
export function listenForPageSettings(deps: {
  getSettings(): Promise<Settings>;
  watchSettings(listener: (settings: Settings) => void): () => void;
}): () => void {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type !== 'getPageSettings') return;
    deps.getSettings().then(
      (settings) => sendResponse(toPageSettings(settings)),
      () => sendResponse(undefined),
    );
    return true;
  });
  return deps.watchSettings((settings) => {
    const message = { type: 'pageSettingsChanged', settings: toPageSettings(settings) };
    void browser.tabs.query({}).then(
      (tabs) =>
        Promise.allSettled(
          tabs
            .map((tab) => tab.id)
            .filter((id) => id !== undefined)
            .map((id) => browser.tabs.sendMessage(id, message)),
        ),
      () => {},
    );
  });
}

function isPageSettings(value: unknown): value is PageSettings {
  if (!value || typeof value !== 'object' || 'apiKey' in value) return false;
  const settings = value as Record<string, unknown>;
  return (
    typeof settings.hasApiKey === 'boolean' &&
    typeof settings.model === 'string' &&
    typeof settings.targetLanguage === 'string' &&
    DISPLAY_MODES.some((mode) => mode === settings.displayMode) &&
    TRANSLATION_STYLES.some((style) => style === settings.translationStyle) &&
    typeof settings.hoverEnabled === 'boolean' &&
    typeof settings.floatingButtonEnabled === 'boolean' &&
    typeof settings.floatingButtonTop === 'number' &&
    Number.isFinite(settings.floatingButtonTop) &&
    settings.floatingButtonTop >= 0 &&
    settings.floatingButtonTop <= 1 &&
    HOVER_MODIFIERS.some((modifier) => modifier === settings.hoverModifier) &&
    !!settings.translateRegions &&
    typeof settings.translateRegions === 'object' &&
    !Array.isArray(settings.translateRegions) &&
    PAGE_REGIONS.every(
      (region) =>
        typeof (settings.translateRegions as Record<string, unknown>)[region] === 'boolean',
    ) &&
    !!settings.siteRules &&
    typeof settings.siteRules === 'object' &&
    !Array.isArray(settings.siteRules) &&
    Object.values(settings.siteRules).every((rule) => rule === 'always' || rule === 'never')
  );
}

async function requestWithRetry<T>(
  message: { type: string },
  isValid: (reply: unknown) => reply is T,
  signal?: AbortSignal,
): Promise<T | undefined> {
  for (let attempt = 0; attempt < 2 && !signal?.aborted; attempt++) {
    try {
      const reply: unknown = await browser.runtime.sendMessage(message);
      if (isValid(reply)) return reply;
    } catch {
      // A sleeping or unavailable worker may leave the first request unanswered.
    }
  }
}

/** Content script: retries an unanswered read once, then fails closed. */
export async function requestPageSettings(): Promise<PageSettings> {
  const settings = await requestWithRetry({ type: 'getPageSettings' }, isPageSettings);
  if (settings) return settings;
  throw new Error('Page settings unavailable');
}

/** Content script: resumes only when the background confirms a matching mark. */
export async function requestTabTranslationMark(signal: AbortSignal): Promise<boolean> {
  const message: TabTranslationMarkMessage = { type: 'getTabTranslationMark' };
  return (
    (await requestWithRetry(
      message,
      (reply): reply is boolean => typeof reply === 'boolean',
      signal,
    )) === true
  );
}

/** Content script: leaves the current page state unchanged even if updating the mark fails. */
export async function setTabTranslationMark(marked: boolean, signal: AbortSignal): Promise<void> {
  const message: TabTranslationMarkMessage = { type: 'setTabTranslationMark', marked };
  await requestWithRetry(message, (reply): reply is true => reply === true, signal);
}

/** Content script: follows validated settings pushes from the background. */
export function watchPageSettings(listener: (settings: PageSettings) => void): () => void {
  const onMessage: Parameters<typeof browser.runtime.onMessage.addListener>[0] = (message) => {
    if (message?.type === 'pageSettingsChanged' && isPageSettings(message.settings)) {
      listener(message.settings);
    }
  };
  browser.runtime.onMessage.addListener(onMessage);
  return () => browser.runtime.onMessage.removeListener(onMessage);
}

/** Background: answers translation requests from content scripts with `service`. */
export function listenForTranslateRequests(service: {
  translate(request: TranslateRequest): Promise<TranslateResponse>;
}): void {
  browser.runtime.onMessage.addListener((message: TranslateMessage, _sender, sendResponse) => {
    if (message?.type !== 'translateBatch') return;
    service.translate(message.request).then(
      (translations) => sendResponse({ ok: true, translations } satisfies TranslateReply),
      (error: unknown) =>
        sendResponse({
          ok: false,
          // An error that is not a typed failure (for example, settings that cannot be read)
          // is reported as `network`, the same as a missing reply.
          failure: toFailure(error),
        } satisfies TranslateReply),
    );
    return true;
  });
}

/**
 * Content script: sends one batch to the background. Rejects with a `TranslationFailure` when the
 * batch fails; a missing or unrecognised reply counts as `network`.
 */
export async function requestTranslation(request: TranslateRequest): Promise<TranslateResponse> {
  let reply: TranslateReply | undefined;
  try {
    reply = await browser.runtime.sendMessage({
      type: 'translateBatch',
      request,
    } satisfies TranslateMessage);
  } catch {
    throw new TranslationFailure({ type: 'network' });
  }
  if (reply?.ok === true && reply.translations) return reply.translations;
  throw new TranslationFailure(parseFailure(reply?.ok === false ? reply.failure : undefined));
}

/** Content script: answers toggle and state requests with `translator`. */
export function listenForPageMessages(translator: PageTranslator, signal?: AbortSignal): void {
  if (signal?.aborted) return;
  const onMessage: Parameters<typeof browser.runtime.onMessage.addListener>[0] = (
    message: PageMessage,
    _sender,
    sendResponse,
  ) => {
    if (message?.type !== 'getPageStatus' && message?.type !== 'togglePage') return;
    let answered = false;
    const answer = (state?: PageState) => {
      if (answered) return;
      answered = true;
      signal?.removeEventListener('abort', onAbort);
      sendResponse(
        state === undefined || signal?.aborted
          ? undefined
          : ({
              state,
              hostname: translator.hostname,
              siteRule: translator.getSiteRule(),
            } satisfies PageStatus),
      );
    };
    // Returning true keeps the channel open: close it even if pending settings never settle.
    const onAbort = () => answer();
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) {
      answer();
      return true;
    }
    // Status waits for the site rule, so the popup never sees a stale default.
    const pending =
      message.type === 'getPageStatus'
        ? translator.ready.then(() => translator.getState())
        : translator.toggle();
    void pending.then(answer, () => answer());
    return true;
  };
  browser.runtime.onMessage.addListener(onMessage);
  signal?.addEventListener('abort', () => browser.runtime.onMessage.removeListener(onMessage), {
    once: true,
  });
}

function isPageStatus(value: unknown): value is PageStatus {
  if (!value || typeof value !== 'object') return false;
  const status = value as Record<string, unknown>;
  return (
    PAGE_STATES.some((state) => state === status.state) &&
    typeof status.hostname === 'string' &&
    SITE_RULE_CHOICES.some((choice) => choice === status.siteRule)
  );
}

// Chrome accepts extension-relative paths; WXT types public paths with a leading slash.
const CONTENT_SCRIPT_FILE = 'content-scripts/content.js' as ScriptPublicPath;

// Each extension context coalesces its own requests; WXT handles cross-context races.
const injections = new Map<number, Promise<unknown>>();

async function injectContentScript(tabId: number): Promise<void> {
  let pending = injections.get(tabId);
  if (!pending) {
    pending = browser.scripting.executeScript({
      target: { tabId },
      files: [CONTENT_SCRIPT_FILE],
    });
    injections.set(tabId, pending);
  }
  try {
    await pending;
  } finally {
    if (injections.get(tabId) === pending) injections.delete(tabId);
  }
}

async function sendToActiveTab(message: PageMessage): Promise<PageStatus | undefined> {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) return undefined;
    let reply: unknown;
    try {
      reply = await browser.tabs.sendMessage(tab.id, message);
    } catch {
      // A tab opened before the extension started may not have a receiver yet.
    }
    if (isPageStatus(reply)) return reply;
    await injectContentScript(tab.id);
    reply = await browser.tabs.sendMessage(tab.id, { type: 'getPageStatus' });
    if (!isPageStatus(reply)) return undefined;
    // Never toggle back a page that already translated during startup.
    if (message.type === 'togglePage' && reply.state === 'original') {
      reply = await browser.tabs.sendMessage(tab.id, message);
    }
    return isPageStatus(reply) ? reply : undefined;
  } catch {
    // Chrome forbids injection on restricted pages; an unanswered retry is also unavailable.
    return undefined;
  }
}

/** Toggles the active tab's page. Returns its new state, or undefined when no content script answers. */
export async function toggleActiveTab(): Promise<PageState | undefined> {
  return (await sendToActiveTab({ type: 'togglePage' }))?.state;
}

/** Reads the active tab's page status, or undefined when no content script answers. */
export function getActiveTabPage(): Promise<PageStatus | undefined> {
  return sendToActiveTab({ type: 'getPageStatus' });
}
