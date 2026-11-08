import { browser } from 'wxt/browser';
import type { PageState, PageTranslator } from './page-translator';
import type { TranslateRequest, TranslateResponse } from './translation-service';

/** Content script → background: translate one batch. */
interface TranslateMessage {
  type: 'translateBatch';
  request: TranslateRequest;
}

/** Background or popup → content script. */
type PageMessage = { type: 'togglePage' } | { type: 'getPageState' };

type TranslateReply = { ok: true; translations: TranslateResponse } | { ok: false; error: string };

interface PageStateReply {
  state: PageState;
}

// Listeners reply through sendResponse and return true: the long-supported way to answer asynchronously.

/** Background: answers translation requests from content scripts with `service`. */
export function listenForTranslateRequests(service: {
  translate(request: TranslateRequest): Promise<TranslateResponse>;
}): void {
  browser.runtime.onMessage.addListener((message: TranslateMessage, _sender, sendResponse) => {
    if (message?.type !== 'translateBatch') return;
    service.translate(message.request).then(
      (translations) => sendResponse({ ok: true, translations } satisfies TranslateReply),
      (error: unknown) => sendResponse({ ok: false, error: String(error) } satisfies TranslateReply),
    );
    return true;
  });
}

/** Content script: sends one batch to the background. Rejects when the batch fails. */
export async function requestTranslation(request: TranslateRequest): Promise<TranslateResponse> {
  const reply: TranslateReply = await browser.runtime.sendMessage({
    type: 'translateBatch',
    request,
  } satisfies TranslateMessage);
  if (!reply?.ok) throw new Error(reply?.error ?? 'No reply from the translation service');
  return reply.translations;
}

/** Content script: answers toggle and state requests with `translator`. */
export function listenForPageMessages(translator: PageTranslator): void {
  browser.runtime.onMessage.addListener((message: PageMessage, _sender, sendResponse) => {
    if (message?.type === 'getPageState') {
      // Answered synchronously; returning true is harmless and keeps both branches alike.
      sendResponse({ state: translator.getState() } satisfies PageStateReply);
      return true;
    }
    if (message?.type !== 'togglePage') return;
    translator.toggle().then((state) => sendResponse({ state } satisfies PageStateReply));
    return true;
  });
}

async function sendToActiveTab(message: PageMessage): Promise<PageState | undefined> {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) return undefined;
    const reply: PageStateReply | undefined = await browser.tabs.sendMessage(tab.id, message);
    return reply?.state;
  } catch {
    // No content script in this tab (chrome:// pages, the Web Store, tabs opened before install).
    return undefined;
  }
}

/** Toggles the active tab's page. Returns its new state, or undefined when no content script answers. */
export function toggleActiveTab(): Promise<PageState | undefined> {
  return sendToActiveTab({ type: 'togglePage' });
}

/** Reads the active tab's page state, or undefined when no content script answers. */
export function getActiveTabState(): Promise<PageState | undefined> {
  return sendToActiveTab({ type: 'getPageState' });
}
