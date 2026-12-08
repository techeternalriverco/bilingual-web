import { describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  getActiveTabPage,
  listenForOpenOptionsPage,
  listenForPageMessages,
  listenForPageSettings,
  listenForSaveFloatingButtonTop,
  listenForTranslateRequests,
  requestOpenOptionsPage,
  requestPageSettings,
  requestTranslation,
  saveFloatingButtonTop,
  toggleActiveTab,
  watchPageSettings,
} from './messaging';
import type { PageState, PageTranslator } from './page-translator';
import { getSettings, saveSettings, watchSettings } from './settings';
import { DEFAULT_SETTINGS, toPageSettings } from './settings-values';
import { TranslationFailure } from './translation-failure';

/** Opens `url` as the active tab of a focused window. */
async function openTab(url: string) {
  await fakeBrowser.windows.create({ focused: true });
  return fakeBrowser.tabs.create({ url, active: true });
}

const request = { title: 'Title', paragraphs: [{ id: '0', text: 'Hello.' }] };

describe('runtime messages', () => {
  it.each([
    [-0.3, 0],
    [1.7, 1],
  ])('clamps a saved position %s to %s and ignores extra settings', async (top, expected) => {
    const save = vi.fn(async () => {});
    listenForSaveFloatingButtonTop({ saveSettings: save });
    await browser.runtime.sendMessage({
      type: 'saveFloatingButtonTop',
      top,
      apiKey: 'ignored',
      floatingButtonEnabled: false,
    });
    expect(save).toHaveBeenCalledExactlyOnceWith({ floatingButtonTop: expected });
  });
  it.each(['0.2', null, undefined, NaN, Infinity, -Infinity])(
    'ignores an invalid saved position %s',
    async (top) => {
      const save = vi.fn(async () => {});
      listenForSaveFloatingButtonTop({ saveSettings: save });
      await browser.runtime.sendMessage({ type: 'saveFloatingButtonTop', top }).catch(() => {});
      expect(save).not.toHaveBeenCalled();
    },
  );
  it('ignores unrelated position message types', async () => {
    const save = vi.fn(async () => {});
    listenForSaveFloatingButtonTop({ saveSettings: save });
    await browser.runtime.sendMessage({ type: 'saveSettings', top: 0.2 }).catch(() => {});
    expect(save).not.toHaveBeenCalled();
  });
  it('sends a page-originated position save through the background', async () => {
    const save = vi.fn(async () => {});
    listenForSaveFloatingButtonTop({ saveSettings: save });
    await saveFloatingButtonTop(0.2);
    expect(save).toHaveBeenCalledExactlyOnceWith({ floatingButtonTop: 0.2 });
  });
  it('opens options through a content-to-background message', async () => {
    const open = vi.spyOn(browser.runtime, 'openOptionsPage').mockResolvedValue();
    listenForOpenOptionsPage();
    await requestOpenOptionsPage();
    expect(open).toHaveBeenCalledExactlyOnceWith();
  });
  it('answers a page settings request without exposing the stored key', async () => {
    await saveSettings({ apiKey: 'sk-or-secret', hoverModifier: 'alt' });
    const unwatch = listenForPageSettings({ getSettings, watchSettings });
    try {
      const reply = await requestPageSettings();
      expect(reply).not.toHaveProperty('apiKey');
      expect(reply).toMatchObject({ hasApiKey: true, hoverModifier: 'alt' });
    } finally {
      unwatch();
    }
  });

  it('pushes every saved setting to all tabs without a key even when one tab rejects', async () => {
    await openTab('https://example.com');
    const second = await fakeBrowser.tabs.create({ url: 'https://other.example' });
    const tabs = await fakeBrowser.tabs.query({});
    const send = vi.spyOn(browser.tabs, 'sendMessage').mockImplementation(async (id) => {
      if (id !== second.id) throw new Error('No receiver');
    });
    const unwatch = listenForPageSettings({ getSettings, watchSettings });
    try {
      await saveSettings({
        apiKey: 'sk-or-secret',
        model: 'some/model',
        targetLanguage: 'de',
        displayMode: 'translationOnly',
        translationStyle: 'grey',
        hoverEnabled: false,
        hoverModifier: 'ctrl',
        siteRules: { 'example.com': 'never' },
        translateRegions: { header: true, footer: false, navigation: true, sidebar: false },
      });
      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(tabs.length));
      for (const tab of tabs) {
        expect(send).toHaveBeenCalledWith(tab.id, {
          type: 'pageSettingsChanged',
          settings: {
            floatingButtonEnabled: true,
            floatingButtonTop: 0.5,
            hasApiKey: true,
            model: 'some/model',
            targetLanguage: 'de',
            displayMode: 'translationOnly',
            translationStyle: 'grey',
            hoverEnabled: false,
            hoverModifier: 'ctrl',
            siteRules: { 'example.com': 'never' },
            translateRegions: { header: true, footer: false, navigation: true, sidebar: false },
          },
        });
      }
      send.mockClear();
      await saveSettings({ apiKey: '' });
      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(tabs.length));
      for (const [, message] of send.mock.calls) {
        expect(message).toMatchObject({ settings: { hasApiKey: false } });
        expect(message).not.toHaveProperty('settings.apiKey');
      }
    } finally {
      unwatch();
    }
  });

  it.each(['rejected', 'invalid'] as const)(
    'retries a %s page settings read once, then rejects',
    async (kind) => {
      const send = vi.spyOn(browser.runtime, 'sendMessage');
      if (kind === 'rejected') send.mockRejectedValue(new Error('No receiver'));
      else send.mockImplementation(async () => ({ hasApiKey: true }));

      await expect(requestPageSettings()).rejects.toThrow('Page settings unavailable');
      expect(send).toHaveBeenCalledTimes(2);
    },
  );

  it.each([
    undefined,
    { ...toPageSettings(DEFAULT_SETTINGS), floatingButtonEnabled: undefined },
    ...[undefined, NaN, Infinity, -0.1, 1.1].map((floatingButtonTop) => ({
      ...toPageSettings(DEFAULT_SETTINGS),
      floatingButtonTop,
    })),
    { ...toPageSettings(DEFAULT_SETTINGS), floatingButtonEnabled: 'yes' },
    { ...toPageSettings(DEFAULT_SETTINGS), translateRegions: undefined },
    { ...toPageSettings(DEFAULT_SETTINGS), translateRegions: { navigation: true } },
    {
      ...toPageSettings(DEFAULT_SETTINGS),
      translateRegions: { header: false, footer: false, navigation: 'yes', sidebar: false },
    },
    { ...toPageSettings(DEFAULT_SETTINGS), apiKey: 'sk-or-secret' },
    { ...toPageSettings(DEFAULT_SETTINGS), displayMode: 'unknown' },
    { ...toPageSettings(DEFAULT_SETTINGS), hoverEnabled: 'yes' },
    { ...toPageSettings(DEFAULT_SETTINGS), siteRules: { 'example.com': 'unknown' } },
  ])('retries an invalid settings reply and accepts the next valid reply (%j)', async (invalid) => {
    const valid = toPageSettings({ ...DEFAULT_SETTINGS, apiKey: 'sk-or-secret' });
    const send = vi
      .spyOn(browser.runtime, 'sendMessage')
      .mockImplementationOnce(async () => invalid)
      .mockImplementationOnce(async () => valid);

    expect(await requestPageSettings()).toEqual(valid);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('delivers valid pushed page settings until the content script unsubscribes', async () => {
    const listener = vi.fn();
    const unwatch = watchPageSettings(listener);
    const next = toPageSettings({ ...DEFAULT_SETTINGS, hoverEnabled: false });
    await browser.runtime.sendMessage({ type: 'pageSettingsChanged', settings: next });
    expect(listener).toHaveBeenCalledExactlyOnceWith(next);

    await browser.runtime.sendMessage({
      type: 'pageSettingsChanged',
      settings: { hasApiKey: true },
    });
    await browser.runtime.sendMessage({ type: 'unrelated', settings: next });
    expect(listener).toHaveBeenCalledTimes(1);

    unwatch();
    // With the last receiver gone, the browser rejects the message.
    await expect(
      browser.runtime.sendMessage({ type: 'pageSettingsChanged', settings: next }),
    ).rejects.toThrow();
    expect(listener).toHaveBeenCalledTimes(1);
  });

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

    await expect(requestTranslation(request)).rejects.toMatchObject({
      failure: { type: 'network' },
    });
  });

  it.each([
    ['no reply', undefined],
    ['an unrecognised failure', { ok: false, failure: { type: 'mystery' } }],
  ])('rejects as network on %s', async (_, reply) => {
    browser.runtime.onMessage.addListener((_message, _sender, sendResponse) => {
      sendResponse(reply);
      return true;
    });

    await expect(requestTranslation(request)).rejects.toMatchObject({
      failure: { type: 'network' },
    });
  });

  it('answers toggle and state requests from the page translator', async () => {
    let state: PageState = 'original';
    const translator: PageTranslator = {
      toggle: vi.fn(async () => {
        state = 'translated';
        return state;
      }),
      getState: () => state,
      onStateChange: () => () => {},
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
      onStateChange: () => () => {},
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
    it('injects an unanswered active tab and retries its status once', async () => {
      const tab = await openTab('https://example.com/article');
      const reply = { state: 'original', hostname: 'example.com', siteRule: 'default' };
      const send = vi
        .spyOn(browser.tabs, 'sendMessage')
        .mockRejectedValueOnce(new Error('No receiver'))
        .mockImplementationOnce(async () => reply);
      const inject = vi
        .spyOn(browser.scripting, 'executeScript')
        .mockImplementation(async () => []);

      expect(await getActiveTabPage()).toEqual(reply);
      expect(inject).toHaveBeenCalledExactlyOnceWith({
        target: { tabId: tab.id },
        files: ['content-scripts/content.js'],
      });
      expect(send).toHaveBeenCalledTimes(2);
      expect(send).toHaveBeenNthCalledWith(2, tab.id, { type: 'getPageStatus' });
    });

    it('shares one in-flight injection between concurrent status requests for a tab', async () => {
      await openTab('https://example.com/article');
      const reply = { state: 'original', hostname: 'example.com', siteRule: 'default' };
      const send = vi
        .spyOn(browser.tabs, 'sendMessage')
        .mockRejectedValueOnce(new Error('No receiver'))
        .mockRejectedValueOnce(new Error('No receiver'))
        .mockImplementation(async () => reply);
      let finish!: () => void;
      const pending = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const inject = vi.spyOn(browser.scripting, 'executeScript').mockImplementation(async () => {
        await pending;
        return [];
      });
      const first = getActiveTabPage();
      const second = getActiveTabPage();
      await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(2));
      finish();

      expect(await Promise.all([first, second])).toEqual([reply, reply]);
      expect(inject).toHaveBeenCalledTimes(1);
    });

    it.each([
      undefined,
      { state: 'loading' },
      { state: 'original' },
      { state: 'original', hostname: 'example.com', siteRule: 'sometimes' },
      { state: 'original', hostname: 123, siteRule: 'default' },
    ])('injects after an invalid first status reply (%j)', async (invalid) => {
      await openTab('https://example.com/article');
      const reply = { state: 'original', hostname: 'example.com', siteRule: 'default' };
      vi.spyOn(browser.tabs, 'sendMessage')
        .mockImplementationOnce(async () => invalid)
        .mockImplementationOnce(async () => reply);
      const inject = vi
        .spyOn(browser.scripting, 'executeScript')
        .mockImplementation(async () => []);
      expect(await getActiveTabPage()).toEqual(reply);
      expect(inject).toHaveBeenCalledTimes(1);
    });

    it("returns the active tab's state, hostname, and site rule", async () => {
      const tab = await openTab('https://example.com/article');
      const reply = { state: 'original', hostname: 'example.com', siteRule: 'always' };
      const sendMessage = vi
        .spyOn(fakeBrowser.tabs, 'sendMessage')
        .mockImplementation(async () => reply);
      const inject = vi.spyOn(browser.scripting, 'executeScript');

      expect(await getActiveTabPage()).toEqual(reply);
      expect(sendMessage).toHaveBeenCalledWith(tab.id, { type: 'getPageStatus' });
      expect(inject).not.toHaveBeenCalled();
    });

    it.each(['chrome://extensions', 'https://chromewebstore.google.com/detail/example'])(
      'returns unavailable without a retry when Chrome rejects injection on %s',
      async (url) => {
        await openTab(url);
        const send = vi
          .spyOn(browser.tabs, 'sendMessage')
          .mockRejectedValue(new Error('No receiver'));
        const inject = vi
          .spyOn(browser.scripting, 'executeScript')
          .mockRejectedValue(new Error('Cannot access this page'));

        expect(await getActiveTabPage()).toBeUndefined();
        expect(inject).toHaveBeenCalledTimes(1);
        expect(send).toHaveBeenCalledTimes(1);
      },
    );

    it.each(['rejected', 'invalid'] as const)(
      'stops after an injected status retry is %s',
      async (kind) => {
        await openTab('https://example.com/article');
        const send = vi
          .spyOn(browser.tabs, 'sendMessage')
          .mockRejectedValueOnce(new Error('No receiver'));
        if (kind === 'rejected') send.mockRejectedValue(new Error('Still no receiver'));
        else send.mockImplementation(async () => ({ state: 'unknown' }));
        const inject = vi
          .spyOn(browser.scripting, 'executeScript')
          .mockImplementation(async () => []);
        expect(await getActiveTabPage()).toBeUndefined();
        expect(send).toHaveBeenCalledTimes(2);
        expect(inject).toHaveBeenCalledTimes(1);
      },
    );

    it('allows another injection after a failed one instead of retaining a failed promise', async () => {
      await openTab('https://example.com/article');
      const reply = { state: 'original', hostname: 'example.com', siteRule: 'default' };
      vi.spyOn(browser.tabs, 'sendMessage')
        .mockRejectedValueOnce(new Error('No receiver'))
        .mockRejectedValueOnce(new Error('No receiver'))
        .mockImplementation(async () => reply);
      const inject = vi
        .spyOn(browser.scripting, 'executeScript')
        .mockRejectedValueOnce(new Error('Injection failed'))
        .mockImplementation(async () => []);
      expect(await getActiveTabPage()).toBeUndefined();
      expect(await getActiveTabPage()).toEqual(reply);
      expect(inject).toHaveBeenCalledTimes(2);
    });
  });

  describe('toggleActiveTab', () => {
    it.each(['original', 'translated'] as const)(
      'checks readiness after injection and only toggles an original page (%s)',
      async (state) => {
        const tab = await openTab('https://example.com');
        const send = vi
          .spyOn(browser.tabs, 'sendMessage')
          .mockRejectedValueOnce(new Error('No receiver'))
          .mockImplementationOnce(async () => ({
            state,
            hostname: 'example.com',
            siteRule: state === 'translated' ? 'always' : 'default',
          }))
          .mockImplementationOnce(async () => ({
            state: 'translated',
            hostname: 'example.com',
            siteRule: 'default',
          }));
        const inject = vi
          .spyOn(browser.scripting, 'executeScript')
          .mockImplementation(async () => []);

        expect(await toggleActiveTab()).toBe('translated');
        expect(inject).toHaveBeenCalledExactlyOnceWith({
          target: { tabId: tab.id },
          files: ['content-scripts/content.js'],
        });
        expect(send).toHaveBeenNthCalledWith(1, tab.id, { type: 'togglePage' });
        expect(send).toHaveBeenNthCalledWith(2, tab.id, { type: 'getPageStatus' });
        expect(send).toHaveBeenCalledTimes(state === 'original' ? 3 : 2);
        if (state === 'original')
          expect(send).toHaveBeenNthCalledWith(3, tab.id, { type: 'togglePage' });
      },
    );

    it('sends a toggle to the active tab and returns its new state', async () => {
      const tab = await openTab('https://example.com');
      const sendMessage = vi
        .spyOn(fakeBrowser.tabs, 'sendMessage')
        .mockImplementation(async () => ({
          state: 'translated',
          hostname: 'example.com',
          siteRule: 'default',
        }));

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
