import { browser } from 'wxt/browser';
import type { TabTranslationMarkMessage } from './messaging';

/** Background only: session storage defaults to trusted extension contexts. */
export function listenForTabTranslationMarks(): void {
  const inFlight = new Map<number, Promise<void>>();
  // Serialize operations in a tab so a host-mismatch read cannot remove a newer mark.
  function inTab<T>(tabId: number, operation: (key: string) => Promise<T>): Promise<T> {
    const pending = Promise.resolve(inFlight.get(tabId)).then(() =>
      operation(`tabTranslationMark:${tabId}`),
    );
    const settled = pending.then(
      () => {},
      () => {},
    );
    inFlight.set(tabId, settled);
    void settled.then(() => {
      if (inFlight.get(tabId) === settled) inFlight.delete(tabId);
    });
    return pending;
  }

  browser.runtime.onMessage.addListener(
    (message: TabTranslationMarkMessage, sender, sendResponse) => {
      if (message?.type !== 'getTabTranslationMark' && message?.type !== 'setTabTranslationMark')
        return;
      const tabId = sender.tab?.id;
      if (
        tabId === undefined ||
        sender.frameId !== 0 ||
        !sender.url ||
        (sender.documentLifecycle !== undefined && sender.documentLifecycle !== 'active')
      )
        return;
      // Use the sending document, not the URL the tab may have since navigated to.
      const url = new URL(sender.url);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return;

      if (message.type === 'setTabTranslationMark' && typeof message.marked !== 'boolean') return;
      const pending = inTab(tabId, async (key) => {
        if (message.type === 'setTabTranslationMark') {
          if (message.marked) await browser.storage.session.set({ [key]: url.hostname });
          else await browser.storage.session.remove(key);
          return true;
        }
        const marks = await browser.storage.session.get(key);
        if (marks[key] === url.hostname) return true;
        if (marks[key] !== undefined) await browser.storage.session.remove(key);
        return false;
      });
      void pending.then(sendResponse, () => sendResponse(undefined));
      return true;
    },
  );

  browser.tabs.onRemoved.addListener((tabId) => {
    void inTab(tabId, (key) => browser.storage.session.remove(key)).catch((error: unknown) => {
      console.error('Failed to remove closed tab translation mark', error);
    });
  });
}
