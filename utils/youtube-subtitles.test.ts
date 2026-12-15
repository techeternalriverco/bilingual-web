import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { ContentScriptContext } from 'wxt/utils/content-script-context';
import content from '@/entrypoints/content';
import { messages } from './messages';
import { createPageDisplay } from './page-display';
import { collectParagraphs, EXCLUDED_SELECTOR, paragraphAt } from './paragraph-collector';
import { DEFAULT_SETTINGS, type PageSettings, toPageSettings } from './settings-values';
import {
  currentObserver,
  installFakeIntersectionObserver,
  intersect,
} from './testing/fake-intersection-observer';
import type { TranslateRequest } from './translation-service';

let ctx: ContentScriptContext;
let settings: PageSettings;
const calls: TranslateRequest[] = [];
const options = vi.fn();
const captions = vi.fn();
const button = () =>
  document.querySelector<HTMLButtonElement>('button[aria-label="Bilingual subtitles"]')!;
const overlay = () =>
  document.querySelector('[data-bw-subtitles]')?.shadowRoot?.querySelector('div');
const controls =
  '<div class="ytp-right-controls"><button class="ytp-subtitles-button"></button></div>';
beforeEach(() => {
  installFakeIntersectionObserver();
  vi.stubGlobal('location', new URL('https://www.youtube.com/watch?v=A'));
  document.title = 'Film - YouTube';
  document.body.innerHTML = `<div class="html5-video-player"><video></video><div class="ytp-caption-window-container"></div>${controls}</div>`;
  settings = {
    ...toPageSettings(DEFAULT_SETTINGS),
    hasApiKey: true,
    siteRules: { 'www.youtube.com': 'never' },
    floatingButtonEnabled: false,
  };
  calls.length = 0;
  options.mockClear();
  captions.mockReset().mockResolvedValue({
    track: { kind: 'manual' },
    payload: { events: [{ tStartMs: 0, dDurationMs: 5000, segs: [{ utf8: 'Hello' }] }] },
  });
  vi.spyOn(window, 'postMessage').mockImplementation((data) => {
    if (data.kind !== 'inspect') return;
    void captions().then((result: object) =>
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window,
          origin: location.origin,
          data: { ...data, kind: 'inspection', ...result },
        }),
      ),
    );
  });
  const send = browser.runtime.sendMessage.bind(browser.runtime);
  vi.spyOn(browser.runtime, 'sendMessage').mockImplementation(async (message: unknown) => {
    const { type, request } = message as { type: string; request: TranslateRequest };
    if (type === 'getPageSettings') return settings;
    if (type === 'getTabTranslationMark') return false;
    if (type === 'openOptionsPage') return options();
    if (type === 'translateBatch') {
      calls.push(request);
      return {
        ok: true,
        translations: Object.fromEntries(request.paragraphs.map(({ id }) => [id, '你好'])),
      };
    }
    return send(message);
  });
  ctx = new ContentScriptContext('content');
});
afterEach(() => {
  ctx.notifyInvalidated();
  document.body.replaceChildren();
});

it('inserts one manual toggle next to late CC and survives controls replacement', async () => {
  const player = document.querySelector('.html5-video-player')!;
  document.querySelector('.ytp-right-controls')!.remove();
  content.main(ctx);
  player.insertAdjacentHTML('beforeend', controls);
  await vi.waitFor(() => expect(button()).not.toBeNull());
  expect(button().previousElementSibling).toHaveClass('ytp-subtitles-button');
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  expect(button().title).toBe('Turn on bilingual subtitles');
  expect(captions).not.toHaveBeenCalled();
  document.querySelector('.ytp-right-controls')!.outerHTML = controls;
  await vi.waitFor(() =>
    expect(document.querySelectorAll('[aria-label="Bilingual subtitles"]')).toHaveLength(1),
  );
  ctx.notifyInvalidated();
  expect(button()).toBeNull();
});

it('translates only on click even on a never site and restores CC on OFF', async () => {
  content.main(ctx);
  const hostClick = vi.fn();
  button().parentElement!.addEventListener('click', hostClick);
  button().click();
  expect(hostClick).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(overlay()?.textContent).toBe('Hello你好'));
  expect(captions).toHaveBeenCalledOnce();
  expect(calls).toMatchObject([{ kind: 'subtitle', title: 'Film' }]);
  expect(button()).toHaveAttribute('aria-pressed', 'true');
  expect(button().title).toBe('Turn off bilingual subtitles');
  button().click();
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  expect(overlay()).toBeUndefined();
  expect(
    getComputedStyle(document.querySelector('.ytp-caption-window-container')!).visibility,
  ).toBe('visible');
});

async function push(changes: Partial<PageSettings>) {
  settings = { ...settings, ...changes };
  await browser.runtime.sendMessage({ type: 'pageSettingsChanged', settings });
}
it('waits for settings, gates missing keys, and follows live mode, language, model and key removal', async () => {
  settings.hasApiKey = false;
  content.main(ctx);
  button().click();
  await vi.waitFor(() => expect(options).toHaveBeenCalledOnce());
  expect(button().title).toBe('Set your OpenRouter API key to start translating.');
  expect(captions).not.toHaveBeenCalled();
  expect(calls).toHaveLength(0);
  await push({ hasApiKey: true });
  button().click();
  await vi.waitFor(() => expect(overlay()?.textContent).toBe('Hello你好'));
  await push({ displayMode: 'translationOnly' });
  expect(overlay()?.textContent).toBe('你好');
  expect(calls).toHaveLength(1);
  await push({ targetLanguage: 'ja' });
  await push({ model: 'another-model' });
  expect(calls).toHaveLength(3);
  await push({ hasApiKey: false });
  expect(overlay()).toBeUndefined();
  expect(button()).toHaveAttribute('aria-pressed', 'false');
});

it('resets active and pending sessions on navigation, leaving watch and invalidation', async () => {
  content.main(ctx);
  button().click();
  await vi.waitFor(() => expect(overlay()).toBeTruthy());
  location.search = '?v=B';
  window.dispatchEvent(new Event('bilingual-web-youtube-location'));
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  expect(overlay()).toBeUndefined();
  const late = Promise.withResolvers<object>();
  captions.mockReturnValueOnce(late.promise);
  button().click();
  location.search = '?v=C';
  window.dispatchEvent(new Event('popstate'));
  late.resolve({
    track: { kind: 'manual' },
    payload: { events: [{ tStartMs: 0, dDurationMs: 5000, segs: [{ utf8: 'late' }] }] },
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(calls).toHaveLength(1);
  expect(overlay()).toBeUndefined();
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  location.pathname = '/';
  window.dispatchEvent(new Event('yt-navigate-finish'));
  expect(button()).toBeNull();
  location.pathname = '/watch';
  window.dispatchEvent(new Event('yt-navigate-finish'));
  button().click();
  await vi.waitFor(() => expect(overlay()).toBeTruthy());
  ctx.notifyInvalidated();
  expect(button()).toBeNull();
  expect(overlay()).toBeUndefined();
  expect(
    getComputedStyle(document.querySelector('.ytp-caption-window-container')!).visibility,
  ).toBe('visible');
});

it('stays off when settings are unavailable', async () => {
  vi.mocked(browser.runtime.sendMessage).mockResolvedValue(undefined);
  content.main(ctx);
  button().click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(button().title).toBe('Turn on bilingual subtitles');
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  expect(captions).not.toHaveBeenCalled();
});

it('does not auto-enable on always, rolls back empty and unavailable captures, and ignores a late OFF result', async () => {
  settings.siteRules = { 'www.youtube.com': 'always' };
  content.main(ctx);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(captions).not.toHaveBeenCalled();
  for (const result of [
    { reason: 'unavailable' },
    { track: { kind: 'manual' }, payload: { events: [] } },
  ]) {
    captions.mockResolvedValueOnce(result);
    button().click();
    await vi.waitFor(() => expect(button()).toHaveAttribute('aria-pressed', 'false'));
    expect(overlay()).toBeUndefined();
  }
  button().click();
  button().click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(overlay()).toBeUndefined();
  expect(calls.filter((c) => c.kind === 'subtitle')).toHaveLength(0);
});

it('keeps the player UI out of page collection, hover and translation-only restore', async () => {
  content.main(ctx);
  button().click();
  await vi.waitFor(() => expect(overlay()).toBeTruthy());
  const toggle = button();
  const host = document.querySelector('[data-bw-subtitles]')!;
  const controls = toggle.parentElement!;
  controls.prepend('Page text');
  toggle.insertAdjacentHTML('beforeend', '<span>Button text</span>');
  host.insertAdjacentHTML('beforeend', '<p>Overlay text</p>');
  expect(collectParagraphs(document.body).map((item) => item.text)).toEqual(['Page text']);
  for (const element of [
    toggle,
    toggle.lastElementChild!,
    host,
    host.lastElementChild!,
    overlay()!.firstElementChild!,
  ]) {
    expect(paragraphAt(element)).toBeUndefined();
  }
  expect(() => document.querySelector(`:not(${EXCLUDED_SELECTOR})`)).not.toThrow();
  const display = createPageDisplay(document);
  display.start({ mode: 'translationOnly', style: 'none' });
  display.markTranslated(controls);
  expect(getComputedStyle(toggle).display).not.toBe('none');
  display.clear();
  expect(button()).toBe(toggle);
  expect(overlay()?.textContent).toBe('Hello你好');
});

it('defines all English player strings in the message catalog', () => {
  expect(messages).toMatchObject({
    subtitleLabel: 'Bilingual subtitles',
    subtitleOn: 'Turn on bilingual subtitles',
    subtitleOff: 'Turn off bilingual subtitles',
    noApiKeyPrompt: 'Set your OpenRouter API key to start translating.',
  });
});

it.each(['popup and Alt+A channel', 'floating button'])(
  'translates and restores page text via the %s without touching subtitles',
  async (source) => {
    const roots = vi.spyOn(Element.prototype, 'attachShadow');
    settings = { ...settings, siteRules: {}, floatingButtonEnabled: true };
    vi.spyOn(browser.i18n, 'detectLanguage').mockImplementation(async () => ({
      isReliable: true,
      languages: [{ language: 'en', percentage: 100 }],
    }));
    document.body.insertAdjacentHTML('afterbegin', '<p>Only page text.</p>');
    content.main(ctx);
    const toggle = button();
    toggle.click();
    await vi.waitFor(() => expect(overlay()?.textContent).toBe('Hello你好'));
    const box = overlay();
    toggle.insertAdjacentHTML('beforeend', '<span>Not page text.</span>');
    const floating = roots.mock.results
      .map((result) => result.value as ShadowRoot)
      .find((root) => root.host.matches('bilingual-web-floating-button'))
      ?.querySelector('button');
    expect(floating).toBeTruthy();
    async function togglePage() {
      if (source === 'floating button') floating!.click();
      else await browser.runtime.sendMessage({ type: 'togglePage' });
    }
    await togglePage();
    await vi.waitFor(() => expect(currentObserver()).toBeDefined());
    intersect(...currentObserver()!.observed);
    await vi.waitFor(() => expect(document.querySelector('p')?.textContent).toContain('你好'));
    expect(calls.flatMap((request) => request.paragraphs.map((p) => p.text))).toEqual([
      'Hello',
      'Only page text.',
    ]);
    await togglePage();
    await vi.waitFor(() =>
      expect(document.querySelector('p')?.textContent).toBe('Only page text.'),
    );
    expect(button()).toBe(toggle);
    expect(overlay()).toBe(box);
    expect(overlay()?.textContent).toBe('Hello你好');
  },
);
