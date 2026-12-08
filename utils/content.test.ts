import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { ContentScriptContext } from 'wxt/utils/content-script-context';
import background from '@/entrypoints/background';
import content from '@/entrypoints/content';
import { toggleActiveTab } from './messaging';
import { getSettings, saveSettings } from './settings';
import { DEFAULT_SETTINGS, toPageSettings } from './settings-values';
import {
  currentObserver,
  installFakeIntersectionObserver,
  intersect,
} from './testing/fake-intersection-observer';
import type { TranslateRequest } from './translation-service';

const settings = {
  ...toPageSettings(DEFAULT_SETTINGS),
  hasApiKey: true,
  displayMode: 'translationOnly' as const,
};
const contexts: ContentScriptContext[] = [];

function start() {
  const ctx = new ContentScriptContext('content');
  contexts.push(ctx);
  content.main(ctx);
  return ctx;
}

function send(type: 'togglePage' | 'getPageStatus') {
  return browser.runtime.sendMessage({ type });
}

beforeEach(() => {
  installFakeIntersectionObserver();
  document.head.innerHTML = '<title>Test</title>';
  document.body.innerHTML = '<p>Hello <em>world</em>.</p><p>Second paragraph.</p>';
  vi.spyOn(browser.i18n, 'detectLanguage').mockImplementation(async () => ({
    isReliable: true,
    languages: [{ language: 'en', percentage: 100 }],
  }));
  // Only the extension boundary is faked; page messages use real registered listeners.
  const runtimeSend = browser.runtime.sendMessage.bind(browser.runtime);
  vi.spyOn(browser.runtime, 'sendMessage').mockImplementation(async (message: unknown) => {
    const incoming = message as { type: string; request: TranslateRequest };
    if (incoming.type === 'getPageSettings') return settings;
    if (incoming.type === 'translateBatch') {
      const request = incoming.request;
      return {
        ok: true,
        translations: Object.fromEntries(request.paragraphs.map((p) => [p.id, `[zh] ${p.text}`])),
      };
    }
    return runtimeSend(message);
  });
});

afterEach(() => {
  for (const ctx of contexts) ctx.notifyInvalidated();
  contexts.length = 0;
  Reflect.deleteProperty(document, 'prerendering');
});

function setPrerendering(value: boolean) {
  Object.defineProperty(document, 'prerendering', { value, configurable: true });
}

// Drive the content and background entrypoints over the browser message boundary. The fake
// runtime has no per-document sender, so supply Chrome's sender metadata for page requests.
async function startBrowser() {
  const siteRules = { 'other.example': 'always' } as const;
  await saveSettings({ apiKey: 'test-key', siteRules });
  await fakeBrowser.windows.create({ focused: true });
  vi.spyOn(browser.storage.local, 'setAccessLevel').mockResolvedValue();
  vi.spyOn(browser.commands.onCommand, 'addListener').mockImplementation(() => {});
  background.main();

  const sendMessage = vi.mocked(browser.runtime.sendMessage);
  const previousSend = sendMessage.getMockImplementation() as (
    message: unknown,
  ) => Promise<unknown>;
  let sender: Parameters<typeof fakeBrowser.runtime.onMessage.trigger>[1];
  let previousPage: ContentScriptContext | undefined;
  vi.spyOn(browser.tabs, 'sendMessage').mockImplementation(async (tabId, message) => {
    if (tabId !== sender?.tab?.id || !previousPage) throw new Error('No receiver');
    return previousSend(message);
  });
  vi.spyOn(browser.scripting, 'executeScript').mockImplementation(async () => {
    previousPage = start();
    return [];
  });
  sendMessage.mockImplementation(async (message: unknown) => {
    const { type } = message as { type: string };
    if (['togglePage', 'getPageStatus', 'translateBatch'].includes(type))
      return previousSend(message);
    let respond!: (value: unknown) => void;
    const response = new Promise((resolve) => {
      respond = resolve;
    });
    const results = await fakeBrowser.runtime.onMessage.trigger(message, sender, respond);
    return results.some((result: unknown) => result === true) ? response : undefined;
  });

  return {
    siteRules,
    async open(url: string, tabId?: number, runAtLoad = true) {
      const tab =
        tabId === undefined
          ? await fakeBrowser.tabs.create({ url, active: true })
          : await fakeBrowser.tabs.update(tabId, { url, active: true });
      previousPage?.notifyInvalidated();
      vi.stubGlobal('location', new URL(url));
      sender = { tab, url, frameId: 0, documentLifecycle: 'active' };
      previousPage = runAtLoad ? start() : undefined;
      return tab!.id!;
    },
  };
}

describe('tab translation', () => {
  it.each(['/next', '/first'])(
    'resumes on same-host load of %s with the translated status and badge',
    async (path) => {
      const { open, siteRules } = await startBrowser();
      const tabId = await open('https://example.com/first');
      expect(await send('togglePage')).toMatchObject({ state: 'translated' });

      const attachShadow = vi.spyOn(Element.prototype, 'attachShadow');
      await open(`https://example.com${path}`, tabId);
      expect(await send('getPageStatus')).toEqual({
        state: 'translated',
        hostname: 'example.com',
        siteRule: 'default',
      });
      const shadow = attachShadow.mock.results.find(({ value }) => value.host.isConnected)?.value;
      expect(shadow.querySelector('button')).toHaveAttribute('aria-pressed', 'true');
      expect(shadow.querySelector('[data-badge]')).not.toBeNull();
      intersect(...document.querySelectorAll('p'));
      await vi.waitFor(() => expect(document.body.textContent).toContain('[zh] Second paragraph.'));
      expect((await getSettings()).siteRules).toEqual(siteRules);
    },
  );

  it('marks an unstarted tab on toggle after injection and does not restore a resumed page on injection', async () => {
    const { open } = await startBrowser();
    const tabId = await open('https://example.com/first', undefined, false);
    expect(await toggleActiveTab()).toBe('translated');

    await open('https://example.com/next', tabId, false);
    expect(await toggleActiveTab()).toBe('translated');
    expect(await send('getPageStatus')).toMatchObject({ state: 'translated', siteRule: 'default' });
  });

  it('does not resume on the next same-host page after the reader shows the original', async () => {
    const { open, siteRules } = await startBrowser();
    const tabId = await open('https://example.com/first');
    expect(await send('togglePage')).toMatchObject({ state: 'translated' });
    await open('https://example.com/second', tabId);
    expect(await send('getPageStatus')).toMatchObject({ state: 'translated' });

    expect(await send('togglePage')).toMatchObject({ state: 'original' });
    await open('https://example.com/third', tabId);
    expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
    expect((await getSettings()).siteRules).toEqual(siteRules);
  });

  it('forgets the mark after a different hostname loads, even for a subdomain', async () => {
    const { open, siteRules } = await startBrowser();
    const tabId = await open('https://example.com/first');
    await send('togglePage');

    await open('https://www.example.com/other', tabId);
    expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
    await open('https://example.com/return', tabId);
    expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
    expect((await getSettings()).siteRules).toEqual(siteRules);
  });

  it('removes the tab mark from session storage when the tab closes', async () => {
    const { open, siteRules } = await startBrowser();
    const tabId = await open('https://example.com/first');
    expect(await send('togglePage')).toMatchObject({ state: 'translated' });

    await fakeBrowser.tabs.remove(tabId);
    await vi.waitFor(async () => expect(await fakeBrowser.storage.session.get()).toEqual({}));
    expect((await getSettings()).siteRules).toEqual(siteRules);
  });

  it('does not resume in a different tab on the same hostname', async () => {
    const { open, siteRules } = await startBrowser();
    const markedTab = await open('https://example.com/first');
    await send('togglePage');

    const otherTab = await open('https://example.com/other-tab');
    expect(otherTab).not.toBe(markedTab);
    expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
    expect((await getSettings()).siteRules).toEqual(siteRules);
  });

  it.each(['never', 'no API key'] as const)(
    'blocks a marked page and a manual toggle with %s',
    async (gate) => {
      const { open, siteRules } = await startBrowser();
      const markedTab = await open('https://example.com/first');
      await send('togglePage');
      const blockedRules =
        gate === 'never' ? { ...siteRules, 'example.com': 'never' as const } : siteRules;
      await saveSettings({
        siteRules: blockedRules,
        apiKey: gate === 'no API key' ? '' : 'test-key',
      });
      const runtime = vi.mocked(browser.runtime.sendMessage);
      runtime.mockClear();

      await open('https://example.com/blocked', markedTab);
      expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
      const unmarkedTab = await open('https://example.com/blocked');
      expect(await send('togglePage')).toMatchObject({ state: 'original' });
      intersect(...document.querySelectorAll('p'));
      expect(currentObserver()).toBeUndefined();
      expect(runtime).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'translateBatch' }));
      expect((await getSettings()).siteRules).toEqual(blockedRules);

      await saveSettings({ apiKey: 'test-key', siteRules });
      await open('https://example.com/unblocked', unmarkedTab);
      expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
      await open('https://example.com/unblocked', markedTab);
      expect(await send('getPageStatus')).toMatchObject({ state: 'translated' });
    },
  );

  it('does not mark the tab when only a paragraph is translated on hover', async () => {
    const { open, siteRules } = await startBrowser();
    const tabId = await open('https://example.com/first');
    await send('getPageStatus');
    document
      .querySelector('p')!
      .dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: true }));
    await vi.waitFor(() => expect(document.body.textContent).toContain('[zh] Hello'));

    await open('https://example.com/next', tabId);
    expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
    expect((await getSettings()).siteRules).toEqual(siteRules);
  });

  it('does not mark the tab when an always rule starts translation', async () => {
    const { open } = await startBrowser();
    const tabId = await open('https://other.example/first');
    expect(await send('getPageStatus')).toMatchObject({ state: 'translated', siteRule: 'always' });

    await saveSettings({ siteRules: {} });
    await open('https://other.example/next', tabId);
    expect(await send('getPageStatus')).toMatchObject({ state: 'original', siteRule: 'default' });
  });

  it('resumes after one unanswered read, but follows the site rule after two', async () => {
    const { open } = await startBrowser();
    const tabId = await open('https://example.com/first');
    await send('togglePage');
    const read = vi.spyOn(browser.storage.session, 'get');
    const error = new Error('Storage unavailable');
    read.mockRejectedValueOnce(error);

    await open('https://example.com/next', tabId);
    expect(await send('getPageStatus')).toMatchObject({ state: 'translated' });

    read.mockRejectedValueOnce(error).mockRejectedValueOnce(error);
    await open('https://example.com/third', tabId);
    expect(await send('getPageStatus')).toMatchObject({ state: 'original', siteRule: 'default' });

    read.mockRejectedValue(error);
    await open('https://other.example/always');
    expect(await send('getPageStatus')).toMatchObject({ state: 'translated', siteRule: 'always' });
  });

  it('leaves the current page translated when saving its mark fails twice', async () => {
    const { open } = await startBrowser();
    const tabId = await open('https://example.com/first');
    const error = new Error('Storage unavailable');
    vi.spyOn(browser.storage.session, 'set')
      .mockRejectedValueOnce(error)
      .mockRejectedValueOnce(error);
    expect(await send('togglePage')).toMatchObject({ state: 'translated' });
    expect(await send('getPageStatus')).toMatchObject({ state: 'translated' });

    await open('https://example.com/next', tabId);
    expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
  });

  it('leaves the original showing when clearing its mark fails twice', async () => {
    const { open } = await startBrowser();
    const tabId = await open('https://example.com/first');
    await send('togglePage');
    const error = new Error('Storage unavailable');
    vi.spyOn(browser.storage.session, 'remove')
      .mockRejectedValueOnce(error)
      .mockRejectedValueOnce(error);

    expect(await send('togglePage')).toMatchObject({ state: 'original' });
    expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
    await open('https://example.com/next', tabId);
    expect(await send('getPageStatus')).toMatchObject({ state: 'translated' });
  });

  it.each([true, false])(
    'clears a foreign prerender’s mark only when shown (%s)',
    async (activate) => {
      const { open, siteRules } = await startBrowser();
      const tabId = await open('https://example.com/first');
      await send('togglePage');
      const runtime = vi.mocked(browser.runtime.sendMessage);
      runtime.mockClear();

      setPrerendering(true);
      await open('https://foreign.example/prerender', tabId);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(runtime).not.toHaveBeenCalledWith({ type: 'getTabTranslationMark' });

      setPrerendering(false);
      if (activate) {
        document.dispatchEvent(new Event('prerenderingchange'));
        expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
      }
      await open('https://example.com/return', tabId);
      expect(await send('getPageStatus')).toMatchObject({
        state: activate ? 'original' : 'translated',
      });
      expect((await getSettings()).siteRules).toEqual(siteRules);
    },
  );

  it('does not read or resume a same-host tab mark until the prerendered page is shown', async () => {
    const { open } = await startBrowser();
    const tabId = await open('https://example.com/first');
    await send('togglePage');
    const runtime = vi.mocked(browser.runtime.sendMessage);
    runtime.mockClear();

    setPrerendering(true);
    await open('https://example.com/next', tabId);
    const status = send('getPageStatus');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(runtime).not.toHaveBeenCalledWith({ type: 'getTabTranslationMark' });
    expect(currentObserver()).toBeUndefined();

    setPrerendering(false);
    document.dispatchEvent(new Event('prerenderingchange'));
    expect(await status).toMatchObject({ state: 'translated' });
  });
});

describe('content script lifetime', () => {
  it('removes and restores the button on validated settings pushes without reloading', async () => {
    start();
    await send('getPageStatus');
    expect(document.querySelector('bilingual-web-floating-button')).not.toBeNull();
    await browser.runtime.sendMessage({
      type: 'pageSettingsChanged',
      settings: { ...settings, floatingButtonEnabled: false },
    });
    expect(document.querySelector('bilingual-web-floating-button')).toBeNull();
    await browser.runtime.sendMessage({ type: 'pageSettingsChanged', settings });
    expect(document.querySelector('bilingual-web-floating-button')).not.toBeNull();
  });
  it('mounts one top-frame button and removes it on invalidation', async () => {
    start();
    await send('getPageStatus');
    await vi.waitFor(() =>
      expect(document.querySelectorAll('bilingual-web-floating-button')).toHaveLength(1),
    );
    const second = start();
    await send('getPageStatus');
    expect(document.querySelectorAll('bilingual-web-floating-button')).toHaveLength(1);
    second.notifyInvalidated();
    expect(document.querySelector('bilingual-web-floating-button')).toBeNull();
  });
  it.each(['getPageStatus', 'togglePage'] as const)(
    'settles an accepted %s request on invalidation before settings finish',
    async (type) => {
      const original = document.body.innerHTML;
      let finish!: (value: typeof settings) => void;
      const pendingSettings = new Promise<typeof settings>((resolve) => {
        finish = resolve;
      });
      vi.mocked(browser.runtime.sendMessage).mockImplementation(async () => pendingSettings);
      const register = vi.spyOn(browser.runtime.onMessage, 'addListener');
      const ctx = start();
      const listener = register.mock.calls.at(-1)![0];
      const respond = vi.fn();
      expect(listener({ type }, {}, respond)).toBe(true);

      ctx.notifyInvalidated();

      expect(respond).toHaveBeenCalledExactlyOnceWith(undefined);
      expect(document.body.innerHTML).toBe(original);
      finish(settings);
      // Flush the settings/ready/toggle continuations; none may reply or translate again.
      await vi.waitFor(() =>
        expect(document.querySelector('[data-bilingual-web-stylesheet]')).toBeNull(),
      );
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(respond).toHaveBeenCalledTimes(1);
      expect(document.body.innerHTML).toBe(original);
      expect(currentObserver()).toBeUndefined();
    },
  );

  it('removes page-message and settings listeners and ignores hover after invalidation', async () => {
    const ctx = start();
    await send('getPageStatus');
    ctx.notifyInvalidated();

    await expect(send('getPageStatus')).rejects.toThrow();
    await expect(send('togglePage')).rejects.toThrow();
    await expect(
      browser.runtime.sendMessage({
        type: 'pageSettingsChanged',
        settings: { ...settings, hoverModifier: 'alt' },
      }),
    ).rejects.toThrow();
    document
      .querySelector('p')!
      .dispatchEvent(new MouseEvent('mousemove', { bubbles: true, altKey: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', bubbles: true }));
    document
      .querySelector('p')!
      .dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(
      vi
        .mocked(browser.runtime.sendMessage)
        .mock.calls.some(
          ([message]) => (message as unknown as { type: string }).type === 'translateBatch',
        ),
    ).toBe(false);
    expect(document.querySelector('[data-bilingual-web-translation]')).toBeNull();
  });

  it('a second main takes over a translated tab with one responder and one translation per paragraph', async () => {
    const original = document.body.innerHTML;
    const first = start();
    await send('togglePage');
    intersect(...document.querySelectorAll('p'));
    await vi.waitFor(() =>
      expect(document.querySelectorAll('[data-bilingual-web-translation]')).toHaveLength(2),
    );

    const second = start();
    expect(first.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(false);
    expect(document.body.innerHTML).toBe(original);
    expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
    expect(await send('togglePage')).toMatchObject({ state: 'translated' });
    intersect(...document.querySelectorAll('p'));
    await vi.waitFor(() =>
      expect(document.querySelectorAll('[data-bilingual-web-translation]')).toHaveLength(2),
    );
    for (const paragraph of document.querySelectorAll('p')) {
      expect(paragraph.querySelectorAll('[data-bilingual-web-translation]')).toHaveLength(1);
    }
    // One toggle must restore; a surviving old listener would also run and translate again.
    expect(await send('togglePage')).toMatchObject({ state: 'original' });
    expect(document.body.innerHTML).toBe(original);
  });

  it('restores a translated page when its context is invalidated', async () => {
    const original = document.body.innerHTML;
    const root = document.documentElement.outerHTML.match(/^<html[^>]*>/)![0];
    const ctx = start();
    await send('togglePage');
    intersect(...document.querySelectorAll('p'));
    await vi.waitFor(() =>
      expect(document.querySelectorAll('[data-bilingual-web-translation]')).toHaveLength(2),
    );

    ctx.notifyInvalidated();

    expect(document.body.innerHTML).toBe(original);
    expect(document.querySelector('[data-bilingual-web-stylesheet]')).toBeNull();
    expect(document.documentElement.outerHTML.match(/^<html[^>]*>/)![0]).toBe(root);
    expect(currentObserver()).toBeUndefined();
  });
});
