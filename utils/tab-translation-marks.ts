import { browser } from 'wxt/browser';
import type { TabTranslationMarkMessage } from './messaging';

/** Background only: session storage defaults to trusted extension contexts. */
export function listenForTabTranslationMarks(): void {
  browser.runtime.onMessage.addListener((message: TabTranslationMarkMessage, sender, sendResponse) => {
    if (message?.type !== 'getTabTranslationMark' && message?.type !== 'setTabTranslationMark') return;
    const tabId = sender.tab?.id;
    if (tabId === undefined || sender.frameId !== 0 || !sender.url
        || (sender.documentLifecycle !== undefined && sender.documentLifecycle !== 'active')) return;
    // Use the sending document, not the URL the tab may have since navigated to.
    const url = new URL(sender.url);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

    const key = `tabTranslationMark:${tabId}`;
    const pending = message.type === 'setTabTranslationMark'
      ? browser.storage.session.set({ [key]: url.hostname }).then(() => true)
      : browser.storage.session.get(key).then((marks) => marks[key] === url.hostname);
    void pending.then(sendResponse, () => sendResponse(undefined));
    return true;
  });
}
