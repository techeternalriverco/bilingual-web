import { browser } from 'wxt/browser';
import type { PageState, PageTranslator } from './page-translator';
import type { SiteRuleChoice } from './settings';
import { parseFailure, toFailure, TranslationFailure, type Failure } from './translation-failure';
import type { TranslateRequest, TranslateResponse } from './translation-service';

/** Content script → background: translate one batch. */
interface TranslateMessage {
  type: 'translateBatch';
  request: TranslateRequest;
}

/** Background or popup → content script. */
type PageMessage = { type: 'togglePage' } | { type: 'getPageStatus' };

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
export function listenForPageMessages(translator: PageTranslator): void {
  browser.runtime.onMessage.addListener((message: PageMessage, _sender, sendResponse) => {
    const status = (state: PageState): PageStatus => ({
      state,
      hostname: translator.hostname,
      siteRule: translator.getSiteRule(),
    });
    if (message?.type === 'getPageStatus') {
      // Answered once the page has read its site rule, so the popup never sees a stale default.
      void translator.ready.then(() => sendResponse(status(translator.getState())));
      return true;
    }
    if (message?.type !== 'togglePage') return;
    translator.toggle().then((state) => sendResponse(status(state)));
    return true;
  });
}

async function sendToActiveTab(message: PageMessage): Promise<PageStatus | undefined> {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id === undefined) return undefined;
    const reply: PageStatus | undefined = await browser.tabs.sendMessage(tab.id, message);
    return reply?.state ? reply : undefined;
  } catch {
    // No content script in this tab (chrome:// pages, the Web Store, tabs opened before install).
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
