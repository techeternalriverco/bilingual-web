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

interface TranslateMessage {
  type: 'translateBatch';
  request: TranslateRequest;
}

type PageMessage = { type: 'togglePage' } | { type: 'getPageStatus' };

export type TabTranslationMarkMessage =
  | { type: 'getTabTranslationMark' }
  | { type: 'setTabTranslationMark'; marked: boolean };

type TranslateReply =
  | { ok: true; translations: TranslateResponse }
  | { ok: false; failure: Failure };

export interface PageStatus {
  state: PageState;
  hostname: string;
  siteRule: SiteRuleChoice;
}

export async function requestYouTubeBridge(): Promise<boolean> {
  try {
    return (await browser.runtime.sendMessage({ type: 'injectYouTubeBridge' })) === true;
  } catch {
    return false;
  }
}

export function listenForYouTubeBridge() {
  const pending = new Map<string, Promise<boolean>>();
  async function inject(tabId: number, documentId: string) {
    try {
      await browser.scripting.executeScript({
        target: { tabId, documentIds: [documentId] },
        world: 'MAIN',
        files: ['content-scripts/youtube.js' as ScriptPublicPath],
      });
      return true;
    } catch {
      return false;
    }
  }
  browser.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.type !== 'injectYouTubeBridge') return;
    const tabId = sender?.tab?.id;
    const documentId = sender?.documentId;
    if (
      tabId === undefined ||
      sender.frameId !== 0 ||
      typeof documentId !== 'string' ||
      !documentId.trim() ||
      (sender.documentLifecycle !== undefined && sender.documentLifecycle !== 'active') ||
      !sender.url ||
      !URL.canParse(sender.url) ||
      new URL(sender.url).origin !== 'https://www.youtube.com'
    ) {
      respond(false);
      return;
    }
    let task = pending.get(documentId);
    if (!task) {
      task = inject(tabId, documentId).finally(() => pending.delete(documentId));
      pending.set(documentId, task);
    }
    void task.then(respond);
    return true;
  });
}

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

export async function requestOpenOptionsPage(): Promise<void> {
  await browser.runtime.sendMessage({ type: 'openOptionsPage' });
}

export async function saveFloatingButtonTop(top: number): Promise<void> {
  await browser.runtime.sendMessage({ type: 'saveFloatingButtonTop', top });
}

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
    } catch {}
  }
}

export async function requestPageSettings(): Promise<PageSettings> {
  const settings = await requestWithRetry({ type: 'getPageSettings' }, isPageSettings);
  if (settings) return settings;
  throw new Error('Page settings unavailable');
}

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

export async function setTabTranslationMark(marked: boolean, signal: AbortSignal): Promise<void> {
  const message: TabTranslationMarkMessage = { type: 'setTabTranslationMark', marked };
  await requestWithRetry(message, (reply): reply is true => reply === true, signal);
}

export function watchPageSettings(listener: (settings: PageSettings) => void): () => void {
  const onMessage: Parameters<typeof browser.runtime.onMessage.addListener>[0] = (message) => {
    if (message?.type === 'pageSettingsChanged' && isPageSettings(message.settings)) {
      listener(message.settings);
    }
  };
  browser.runtime.onMessage.addListener(onMessage);
  return () => browser.runtime.onMessage.removeListener(onMessage);
}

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
          failure: toFailure(error),
        } satisfies TranslateReply),
    );
    return true;
  });
}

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
    const onAbort = () => answer();
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) {
      answer();
      return true;
    }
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

const CONTENT_SCRIPT_FILE = 'content-scripts/content.js' as ScriptPublicPath;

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
    } catch {}
    if (isPageStatus(reply)) return reply;
    await injectContentScript(tab.id);
    reply = await browser.tabs.sendMessage(tab.id, { type: 'getPageStatus' });
    if (!isPageStatus(reply)) return undefined;
    if (message.type === 'togglePage' && reply.state === 'original') {
      reply = await browser.tabs.sendMessage(tab.id, message);
    }
    return isPageStatus(reply) ? reply : undefined;
  } catch {
    return undefined;
  }
}

export async function toggleActiveTab(): Promise<PageState | undefined> {
  return (await sendToActiveTab({ type: 'togglePage' }))?.state;
}

export function getActiveTabPage(): Promise<PageStatus | undefined> {
  return sendToActiveTab({ type: 'getPageStatus' });
}
