import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { describe, expect, it, vi } from 'vitest';
import {
  getActiveTabPage,
  listenForPageMessages,
  listenForTranslateRequests,
  requestTranslation,
  toggleActiveTab,
} from './messaging';
import type { PageState, PageTranslator } from './page-translator';
import { TranslationFailure } from './translation-failure';

/** Opens `url` as the active tab of a focused window. */
async function openTab(url: string) {
  await fakeBrowser.windows.create({ focused: true });
  return fakeBrowser.tabs.create({ url, active: true });
}

const request = { title: 'Title', paragraphs: [{ id: '0', text: 'Hello.' }] };

describe('runtime messages', () => {
  it('delivers a content-script translation request to the background service', async () => {
    const translate = vi.fn(async () => ({ '0': '你好。' }));
    listenForTranslateRequests({ translate });

    expect(await requestTranslation(request)).toEqual({ '0': '你好。' });
    expect(translate).toHaveBeenCalledWith(request);
  });

  it.each([
    [{ type: 'invalidKey' } as const],
    [{ type: 'http', status: 503 } as const],
    [{ type: 'badResponse' } as const],
  ])('rejects in the content script with the background failure %o', async (failure) => {
    listenForTranslateRequests({
      translate: async () => Promise.reject(new TranslationFailure(failure)),
    });

    const error = await requestTranslation(request).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(TranslationFailure);
    expect((error as TranslationFailure).failure).toEqual(failure);
  });

  it('rejects as network when the background fails with an untyped error', async () => {
    listenForTranslateRequests({ translate: async () => Promise.reject(new Error('boom')) });

    await expect(requestTranslation(request)).rejects.toMatchObject({ failure: { type: 'network' } });
  });

  it.each([
    ['no reply', undefined],
    ['an unrecognised failure', { ok: false, failure: { type: 'mystery' } }],
  ])('rejects as network on %s', async (_, reply) => {
    browser.runtime.onMessage.addListener((_message, _sender, sendResponse) => {
      sendResponse(reply);
      return true;
    });

    await expect(requestTranslation(request)).rejects.toMatchObject({ failure: { type: 'network' } });
  });

  it('answers toggle and state requests from the page translator', async () => {
    let state: PageState = 'original';
    const translator: PageTranslator = {
      toggle: vi.fn(async () => {
        state = 'translated';
        return state;
      }),
      getState: () => state,
      getSiteRule: () => 'never',
      hostname: 'example.com',
      ready: Promise.resolve(),
    };
    listenForPageMessages(translator);

    expect(await browser.runtime.sendMessage({ type: 'getPageStatus' })).toEqual({
      state: 'original',
      hostname: 'example.com',
      siteRule: 'never',
    });
    expect(await browser.runtime.sendMessage({ type: 'togglePage' })).toEqual({
      state: 'translated',
      hostname: 'example.com',
      siteRule: 'never',
    });
  });

  it('answers a state request only once the page translator has read its settings', async () => {
    let loaded: () => void = () => {};
    let siteRule: 'default' | 'never' = 'default';
    const translator: PageTranslator = {
      toggle: vi.fn(async () => 'original' as const),
      getState: () => 'original',
      getSiteRule: () => siteRule,
      hostname: 'example.com',
      ready: new Promise<void>((resolve) => (loaded = resolve)),
    };
    listenForPageMessages(translator);

    const reply = browser.runtime.sendMessage({ type: 'getPageStatus' });
    siteRule = 'never';
    loaded();

    expect(await reply).toMatchObject({ siteRule: 'never' });
  });

  describe('getActiveTabPage', () => {
    it("returns the active tab's state, hostname, and site rule", async () => {
      const tab = await openTab('https://example.com/article');
      const reply = { state: 'original', hostname: 'example.com', siteRule: 'always' };
      const sendMessage = vi
        .spyOn(fakeBrowser.tabs, 'sendMessage')
        .mockImplementation(async () => reply);

      expect(await getActiveTabPage()).toEqual(reply);
      expect(sendMessage).toHaveBeenCalledWith(tab.id, { type: 'getPageStatus' });
    });

    it('returns undefined when no content script answers', async () => {
      await openTab('chrome://extensions');
      vi.spyOn(fakeBrowser.tabs, 'sendMessage').mockRejectedValue(new Error('No receiver'));

      expect(await getActiveTabPage()).toBeUndefined();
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
