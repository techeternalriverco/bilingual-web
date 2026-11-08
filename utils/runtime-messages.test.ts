import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  listenForPageMessages,
  listenForTranslateRequests,
  requestTranslation,
  toggleActiveTab,
} from './runtime-messages';
import type { PageState, PageTranslator } from './page-translator';

/** Opens `url` as the active tab of a focused window. */
async function openTab(url: string) {
  await fakeBrowser.windows.create({ focused: true });
  return fakeBrowser.tabs.create({ url, active: true });
}

afterEach(() => {
  vi.restoreAllMocks();
});

const request = { title: 'Title', paragraphs: [{ id: '0', text: 'Hello.' }] };

describe('runtime messages', () => {
  it('delivers a content-script translation request to the background service', async () => {
    const translate = vi.fn(async () => ({ '0': '你好。' }));
    listenForTranslateRequests({ translate });

    expect(await requestTranslation(request)).toEqual({ '0': '你好。' });
    expect(translate).toHaveBeenCalledWith(request);
  });

  it('rejects in the content script when the background batch fails', async () => {
    listenForTranslateRequests({ translate: async () => Promise.reject(new Error('mismatch')) });

    await expect(requestTranslation(request)).rejects.toThrow('mismatch');
  });

  it('answers toggle and state requests from the page translator', async () => {
    let state: PageState = 'original';
    const translator: PageTranslator = {
      toggle: vi.fn(async () => {
        state = 'translated';
        return state;
      }),
      getState: () => state,
    };
    listenForPageMessages(translator);

    expect(await browser.runtime.sendMessage({ type: 'getPageState' })).toEqual({
      state: 'original',
    });
    expect(await browser.runtime.sendMessage({ type: 'togglePage' })).toEqual({
      state: 'translated',
    });
  });

  describe('toggleActiveTab', () => {
    it('sends a toggle to the active tab and returns its new state', async () => {
      const tab = await openTab('https://example.com');
      const sendMessage = vi
        .spyOn(fakeBrowser.tabs, 'sendMessage')
        .mockImplementation(async () => ({ state: 'translated' }));

      expect(await toggleActiveTab()).toBe('translated');
      expect(sendMessage).toHaveBeenCalledWith(tab.id, { type: 'togglePage' });
    });

    it('returns undefined when no content script answers', async () => {
      await openTab('chrome://extensions');
      vi.spyOn(fakeBrowser.tabs, 'sendMessage').mockRejectedValue(
        new Error('Could not establish connection. Receiving end does not exist.'),
      );

      expect(await toggleActiveTab()).toBeUndefined();
    });
  });
});
