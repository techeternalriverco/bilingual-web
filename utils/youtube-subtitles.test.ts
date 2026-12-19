import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { ContentScriptContext } from 'wxt/utils/content-script-context';
import background from '@/entrypoints/background';
import content from '@/entrypoints/content';
import youtube from '@/entrypoints/youtube.content';
import { createFloatingButton } from './floating-button';
import { chromeLanguageDetector } from './language-check';
import { messages } from './messages';
import {
  listenForPageMessages,
  requestOpenOptionsPage,
  requestPageSettings,
  requestTranslation,
  saveFloatingButtonTop,
  watchPageSettings,
} from './messaging';
import { createPageDisplay } from './page-display';
import { createPageTranslator } from './page-translator';
import { collectParagraphs, EXCLUDED_SELECTOR, paragraphAt } from './paragraph-collector';
import { saveSettings } from './settings';
import { DEFAULT_SETTINGS, type PageSettings, toPageSettings } from './settings-values';
import {
  currentObserver,
  installFakeIntersectionObserver,
  intersect,
} from './testing/fake-intersection-observer';
import { visibleCueText } from './testing/visible-cues';
import type { TranslateRequest } from './translation-service';
import { startPlayerBridge } from './youtube-player';
import { startSubtitles } from './youtube-subtitles';

let ctx: ContentScriptContext;
let settings: PageSettings;
let lifetime: AbortController;
const observeRuntime = () => vi.spyOn(browser.runtime, 'sendMessage');
let runtime: ReturnType<typeof observeRuntime>;
function calls(): TranslateRequest[] {
  return runtime.mock.calls.flatMap(([input]) => {
    const message = input as unknown as { type: string; request: TranslateRequest };
    return message.type === 'translateBatch' ? [message.request] : [];
  });
}
const options = vi.fn();
const captions = vi.fn();
const button = () =>
  document.querySelector<HTMLButtonElement>('button[aria-label="Bilingual subtitles"]')!;
const overlay = () => document.querySelector('[data-bw-subtitles]')?.shadowRoot;
const visibleCues = () => visibleCueText(overlay()!);
const controls =
  '<div class="ytp-right-controls"><button class="ytp-subtitles-button"></button></div>';
beforeEach(async () => {
  installFakeIntersectionObserver();
  vi.stubGlobal('location', new URL('https://www.youtube.com/watch?v=A'));
  document.title = 'Film - YouTube';
  document.body.innerHTML = `<div id="movie_player" class="html5-video-player"><video></video><div class="ytp-caption-window-container"></div>${controls}</div>`;
  settings = {
    ...toPageSettings(DEFAULT_SETTINGS),
    hasApiKey: true,
    siteRules: { 'www.youtube.com': 'never' },
    floatingButtonEnabled: false,
  };
  Object.defineProperty(navigator, 'userActivation', {
    configurable: true,
    value: { isActive: true },
  });
  vi.stubGlobal('indexedDB', new IDBFactory());
  vi.spyOn(browser.runtime, 'openOptionsPage').mockImplementation(
    options.mockReset().mockResolvedValue(undefined),
  );
  vi.spyOn(browser.storage.local, 'setAccessLevel').mockResolvedValue();
  vi.spyOn(browser.commands.onCommand, 'addListener').mockImplementation(() => {});
  vi.spyOn(window, 'postMessage').mockImplementation((data, origin) => {
    if (origin === location.origin)
      queueMicrotask(() =>
        window.dispatchEvent(
          new MessageEvent('message', { source: window, origin: location.origin, data }),
        ),
      );
  });
  captions
    .mockReset()
    .mockResolvedValue({ events: [{ tStartMs: 0, dDurationMs: 5000, segs: [{ utf8: 'Hello' }] }] });
  vi.stubGlobal('fetch', async (input: RequestInfo | URL) => {
    if (String(input).startsWith('/api/timedtext')) return Response.json(await captions());
    if (String(input).startsWith('https://openrouter.ai/'))
      return Response.json({ choices: [{ message: { content: '["你好"]' } }] });
    throw new Error('Unexpected request');
  });
  Object.assign(document.getElementById('movie_player')!, {
    getOption: () => [{ languageCode: 'en' }],
    setOption: () =>
      void fetch(`/api/timedtext?v=${new URLSearchParams(location.search).get('v')}&lang=en`),
  });
  lifetime = new AbortController();
  startPlayerBridge(lifetime);
  runtime = observeRuntime();
  vi.spyOn(browser.tabs, 'sendMessage').mockImplementation(async (_tab, message) =>
    browser.runtime.sendMessage(message),
  );
  await saveSettings({ ...DEFAULT_SETTINGS, ...settings, apiKey: 'test-key' });
  background.main();
  ctx = new ContentScriptContext('content');
});
afterEach(() => {
  ctx.notifyInvalidated();
  lifetime.abort();
  Reflect.deleteProperty(navigator, 'userActivation');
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

it('shows vector A and 文 tiles with a transparent gap on the subtitle toggle', () => {
  startSubtitles(ctx.signal);
  expect(button()).toHaveClass('ytp-button');
  const icon = button().querySelector('svg')!;
  expect(icon).toHaveAttribute('viewBox', '0 0 36 36');
  expect(icon).toHaveAttribute('aria-hidden', 'true');
  expect(icon.querySelector('text')).toBeNull();
  expect(icon.querySelectorAll('rect')).toHaveLength(4);
  expect(icon.querySelectorAll('path')).toHaveLength(2);

  function check(selector: string, attributes: Record<string, string>) {
    const element = icon.querySelector(selector);
    for (const [name, value] of Object.entries(attributes)) {
      expect(element).toHaveAttribute(name, value);
    }
  }

  const mask = 'defs > mask#bw-v3-cut';
  check(`${mask} > rect:first-child`, { width: '36', height: '36', fill: '#FFFFFF' });
  check(`${mask} > rect:last-child`, {
    x: '13.8',
    y: '13.3',
    width: '17.4',
    height: '17.4',
    rx: '4.4',
    fill: '#000000',
  });
  const tile = { width: '15', height: '15', rx: '3.2' };
  const glyph = {
    fill: 'none',
    stroke: '#18181B',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
  const upper = 'g[mask="url(#bw-v3-cut)"]';
  check(`${upper} > rect`, { ...tile, x: '5.5', y: '6.5', fill: '#F8FAFC' });
  check(`${upper} > path`, {
    ...glyph,
    'stroke-width': '1.9',
    d: 'M10.2 17.8 L13 10.2 L15.8 17.8 M11.1 15.6 H14.9',
  });
  check('svg > rect', { ...tile, x: '15.5', y: '15', fill: '#F59E0B' });
  check('svg > path', {
    ...glyph,
    'stroke-width': '1.8',
    d: 'M23 18.2 V19.9 M19.2 20.1 H26.8 M25.1 20.1 Q23.8 24.3 19.4 26.7 M20.9 21.4 Q22.8 24.5 26.6 26.7',
  });
});

it('translates on manual toggle even on a never site and restores CC on OFF', async () => {
  const { toggle: activate } = startSubtitles(ctx.signal)!;
  void activate();
  await vi.waitFor(() => expect(visibleCues()).toBe('Hello你好'));
  expect(captions).toHaveBeenCalledOnce();
  expect(calls()).toMatchObject([{ kind: 'subtitle', title: 'Film' }]);
  expect(button()).toHaveAttribute('aria-pressed', 'true');
  expect(button().title).toBe('Turn off bilingual subtitles');
  expect(button()).toHaveStyle({ boxShadow: 'inset 0 -3px #f33' });
  activate();
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  expect(button().style.boxShadow).toBe('');
  expect(overlay()).toBeUndefined();
  expect(
    getComputedStyle(document.querySelector('.ytp-caption-window-container')!).visibility,
  ).toBe('visible');
});

async function push(changes: Partial<PageSettings>) {
  settings = { ...settings, ...changes };
  await saveSettings({ ...settings, apiKey: settings.hasApiKey ? 'test-key' : '' });
  await new Promise((resolve) => setTimeout(resolve, 0));
}
it('waits for settings, gates missing keys, and follows live mode, language, model and key removal', async () => {
  await push({ hasApiKey: false });
  const { toggle: activate } = startSubtitles(ctx.signal)!;
  activate();
  await vi.waitFor(() => expect(options).toHaveBeenCalledOnce());
  expect(button().title).toBe('Set your OpenRouter API key to start translating.');
  expect(captions).not.toHaveBeenCalled();
  expect(calls()).toHaveLength(0);
  await push({ hasApiKey: true });
  activate();
  await vi.waitFor(() => expect(visibleCues()).toBe('Hello你好'));
  await push({ displayMode: 'translationOnly' });
  expect(visibleCues()).toBe('你好');
  expect(calls()).toHaveLength(1);
  await push({ targetLanguage: 'ja' });
  await push({ model: 'another-model' });
  expect(calls()).toHaveLength(3);
  await push({ hasApiKey: false });
  expect(overlay()).toBeUndefined();
  expect(button()).toHaveAttribute('aria-pressed', 'false');
});

it('resets active and pending sessions on navigation, leaving watch and invalidation', async () => {
  const { toggle: activate } = startSubtitles(ctx.signal)!;
  activate();
  await vi.waitFor(() => expect(overlay()).toBeTruthy());
  location.search = '?v=B';
  window.dispatchEvent(new Event('bilingual-web-youtube-location'));
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  expect(overlay()).toBeUndefined();
  const late = Promise.withResolvers<object>();
  captions.mockReturnValueOnce(late.promise);
  activate();
  await vi.waitFor(() => expect(captions).toHaveBeenCalledTimes(2));
  location.search = '?v=C';
  window.dispatchEvent(new Event('popstate'));
  late.resolve({
    events: [{ tStartMs: 0, dDurationMs: 5000, segs: [{ utf8: 'late' }] }],
  });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(calls()).toHaveLength(1);
  expect(overlay()).toBeUndefined();
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  location.pathname = '/';
  window.dispatchEvent(new Event('yt-navigate-finish'));
  expect(button()).toBeNull();
  location.pathname = '/watch';
  window.dispatchEvent(new Event('yt-navigate-finish'));
  activate();
  await vi.waitFor(() => expect(overlay()).toBeTruthy());
  ctx.notifyInvalidated();
  expect(button()).toBeNull();
  expect(overlay()).toBeUndefined();
  expect(
    getComputedStyle(document.querySelector('.ytp-caption-window-container')!).visibility,
  ).toBe('visible');
});

it('stays off when settings are unavailable', async () => {
  vi.spyOn(browser.storage.local, 'get').mockRejectedValue(new Error('unavailable'));
  const { toggle: activate } = startSubtitles(ctx.signal)!;
  activate();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(button().title).toBe('Turn on bilingual subtitles');
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  expect(captions).not.toHaveBeenCalled();
});

it('does not auto-enable on always, rolls back empty and unavailable captures, and ignores a late OFF result', async () => {
  await push({ siteRules: { 'www.youtube.com': 'always' } });
  const { toggle: activate } = startSubtitles(ctx.signal)!;
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(captions).not.toHaveBeenCalled();
  vi.spyOn(
    document.getElementById('movie_player')! as HTMLElement & { getOption(): object[] },
    'getOption',
  ).mockReturnValueOnce([]);
  activate();
  await vi.waitFor(() => expect(button()).toHaveAttribute('aria-pressed', 'false'));
  captions.mockResolvedValueOnce({ events: [] });
  activate();
  await vi.waitFor(() => expect(button()).toHaveAttribute('aria-pressed', 'false'));
  expect(overlay()).toBeUndefined();
  activate();
  activate();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(overlay()).toBeUndefined();
  expect(calls().filter((c) => c.kind === 'subtitle')).toHaveLength(0);
});

it('keeps the player UI out of page collection, hover and translation-only restore', async () => {
  const { toggle: activate } = startSubtitles(ctx.signal)!;
  activate();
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
  expect(visibleCues()).toBe('Hello你好');
});

it('defines all English player strings in the message catalog', () => {
  expect(messages).toMatchObject({
    subtitleLabel: 'Bilingual subtitles',
    subtitleReloadTab: 'Reload this YouTube tab to enable bilingual subtitles.',
    subtitleOn: 'Turn on bilingual subtitles',
    subtitleOff: 'Turn off bilingual subtitles',
    noApiKeyPrompt: 'Set your OpenRouter API key to start translating.',
  });
});

it.each(['popup and Alt+A channel', 'floating button'])(
  'translates and restores page text via the %s without touching subtitles',
  async (source) => {
    function mountWithFloatingButton() {
      const signal = ctx.signal;
      const deps = {
        document,
        signal,
        getSettings: requestPageSettings,
        watchSettings: watchPageSettings,
      };
      const translator = createPageTranslator({
        ...deps,
        hostname: location.hostname,
        detector: chromeLanguageDetector,
        translate: requestTranslation,
      });
      listenForPageMessages(translator, signal);
      return createFloatingButton({
        ...deps,
        translator,
        openOptions: requestOpenOptionsPage,
        saveFloatingButtonTop,
      }).button;
    }
    await push({ siteRules: {}, floatingButtonEnabled: true });
    vi.spyOn(browser.i18n, 'detectLanguage').mockImplementation(async () => ({
      isReliable: true,
      languages: [{ language: 'en', percentage: 100 }],
    }));
    document.body.insertAdjacentHTML('afterbegin', '<p>Only page text.</p>');
    const { toggle: activate } = startSubtitles(ctx.signal)!;
    const floating = mountWithFloatingButton();
    const toggle = button();
    activate();
    await vi.waitFor(() => expect(visibleCues()).toBe('Hello你好'));
    const box = overlay();
    toggle.insertAdjacentHTML('beforeend', '<span>Not page text.</span>');
    async function togglePage() {
      if (source === 'floating button') floating.click();
      else await browser.runtime.sendMessage({ type: 'togglePage' });
    }
    await togglePage();
    await vi.waitFor(() => expect(currentObserver()).toBeDefined());
    intersect(...currentObserver()!.observed);
    await vi.waitFor(() => expect(document.querySelector('p')?.textContent).toContain('你好'));
    expect(calls().flatMap((request) => request.paragraphs.map((p) => p.text))).toEqual([
      'Hello',
      'Only page text.',
    ]);
    await togglePage();
    await vi.waitFor(() =>
      expect(document.querySelector('p')?.textContent).toBe('Only page text.'),
    );
    expect(button()).toBe(toggle);
    expect(overlay()).toBe(box);
    expect(visibleCues()).toBe('Hello你好');
  },
);

it('rejects synthetic clicks before opening options or requesting captions', async () => {
  content.main(ctx);
  button().click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(captions).not.toHaveBeenCalled();
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  await push({ hasApiKey: false });
  button().click();
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(options).not.toHaveBeenCalled();
});

it('waits for the watch player rather than attaching to an earlier preview', async () => {
  const player = document.getElementById('movie_player')!;
  player.remove();
  document.body.innerHTML = `<div class="html5-video-player"><video></video>${controls}</div>`;
  const { toggle: activate } = startSubtitles(ctx.signal)!;
  expect(button()).toBeNull();
  document.body.append(player);
  await vi.waitFor(() => expect(player).toContainElement(button()));
  activate();
  await vi.waitFor(() => expect(player.querySelector('[data-bw-subtitles]')).not.toBeNull());
});

it('keeps exactly one CC-adjacent button after cloning and cleans up', async () => {
  content.main(ctx);
  const strip = document.querySelector('.ytp-right-controls')!;
  strip.replaceWith(strip.cloneNode(true));
  await Promise.resolve();
  expect(document.querySelectorAll('[data-bw-subtitle-button]')).toHaveLength(1);
  expect(button().previousElementSibling).toHaveClass('ytp-subtitles-button');
  ctx.notifyInvalidated();
  expect(button()).toBeNull();
});

it.each(['video', '#movie_player'])(
  'restores native CC and discards detached playback after replacing %s',
  async (selector) => {
    const { toggle: activate } = startSubtitles(ctx.signal)!;
    activate();
    await vi.waitFor(() => expect(visibleCues()).toBe('Hello你好'));
    const old = document.querySelector(selector)!;
    old.replaceWith(old.cloneNode(true));
    await Promise.resolve();
    expect(button()).toHaveAttribute('aria-pressed', 'false');
    expect(overlay()).toBeUndefined();
    expect(document.querySelector('[data-bw-subtitles]')).toBeNull();
    expect(
      getComputedStyle(document.querySelector('.ytp-caption-window-container')!).visibility,
    ).toBe('visible');
  },
);

it('removes a delayed stale overlay after the original player disappeared', async () => {
  const { toggle: activate } = startSubtitles(ctx.signal)!;
  activate();
  await vi.waitFor(() => expect(overlay()).toBeTruthy());
  const player = document.getElementById('movie_player')!;
  const clone = player.cloneNode(true);
  player.remove();
  await Promise.resolve();
  document.body.append(clone);
  await Promise.resolve();
  expect(document.querySelector('[data-bw-subtitles]')).toBeNull();
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  expect(
    getComputedStyle(document.querySelector('.ytp-caption-window-container')!).visibility,
  ).toBe('visible');
});

it('stops the session if the player removes its overlay alone', async () => {
  const { toggle: activate } = startSubtitles(ctx.signal)!;
  activate();
  await vi.waitFor(() => expect(overlay()).toBeTruthy());
  document.querySelector('[data-bw-subtitles]')!.remove();
  await Promise.resolve();
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  await push({ model: 'different' });
  expect(calls()).toHaveLength(1);
});

it('keeps only the live button while two control strips overlap', async () => {
  content.main(ctx);
  const strip = document.querySelector('.ytp-right-controls')!;
  strip.after(strip.cloneNode(true));
  await Promise.resolve();
  expect(document.querySelectorAll('[data-bw-subtitle-button]')).toHaveLength(1);
  ctx.notifyInvalidated();
  expect(button()).toBeNull();
});

it('cleans cloned controls and captions even when invalidated before the observer runs', async () => {
  const { toggle } = startSubtitles(ctx.signal)!;
  await toggle();
  const player = document.getElementById('movie_player')!;
  player.replaceWith(player.cloneNode(true));
  ctx.notifyInvalidated();
  expect(button()).toBeNull();
  expect(document.querySelector('[data-bw-subtitles]')).toBeNull();
});

it('does not hide native captions or pay for a track with only zero-duration cues', async () => {
  captions.mockResolvedValueOnce({
    events: [{ tStartMs: 1000, segs: [{ utf8: 'Never visible' }] }],
  });
  const session = startSubtitles(ctx.signal)!;
  await session.toggle();
  expectNotice(messages.subtitleNoEnglishCaptions);
  expect(calls()).toHaveLength(0);
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  expect(document.querySelector('[data-bw-subtitles]')).toBeNull();
});

it('removes copied controls and caption styles outside the watch player', async () => {
  const session = startSubtitles(ctx.signal)!;
  await session.toggle();
  const player = document.getElementById('movie_player')!;
  const preview = player.cloneNode(true) as HTMLElement;
  preview.id = 'preview';
  document.body.append(preview);
  await Promise.resolve();
  expect(document.querySelectorAll('[data-bw-subtitle-button]')).toHaveLength(1);
  expect(document.querySelectorAll('[data-bw-subtitles]')).toHaveLength(1);
  expect(getComputedStyle(preview.querySelector('.ytp-caption-window-container')!).visibility).toBe(
    'visible',
  );
  expect(button()).toHaveAttribute('aria-pressed', 'true');
  preview.append(button().cloneNode(true));
  location.pathname = '/';
  window.dispatchEvent(new Event('yt-navigate-finish'));
  expect(button()).toBeNull();
  expect(document.querySelector('[data-bw-subtitles]')).toBeNull();
});

it('reacts to late player ID, control strip and CC classes without child insertions', async () => {
  const player = document.getElementById('movie_player')!;
  const strip = player.querySelector('.ytp-right-controls')!;
  const cc = strip.querySelector('.ytp-subtitles-button')!;
  strip.append(document.createElement('span'));
  player.id = 'pending';
  strip.className = '';
  cc.className = '';
  content.main(ctx);
  expect(button()).toBeNull();
  player.id = 'movie_player';
  await Promise.resolve();
  strip.className = 'ytp-right-controls';
  await Promise.resolve();
  expect(button()).not.toBeNull();
  expect(cc.nextElementSibling).not.toBe(button());
  cc.className = 'ytp-subtitles-button';
  await Promise.resolve();
  expect(cc.nextElementSibling).toBe(button());
  player.id = 'preview';
  await Promise.resolve();
  expect(button()).toBeNull();
  player.id = 'movie_player';
  await Promise.resolve();
  expect(cc.nextElementSibling).toBe(button());
});

it.each(['video', '#movie_player'])(
  'discards activation when %s changes during the initial settings read',
  async (selector) => {
    const stored = await browser.storage.local.get(null);
    const pending = Promise.withResolvers<typeof stored>();
    vi.spyOn(browser.storage.local, 'get').mockImplementationOnce(() => pending.promise);
    const session = startSubtitles(ctx.signal)!;
    const activation = session.toggle();
    const original = document.querySelector(selector)!;
    const replacement = original.cloneNode(true) as HTMLElement;
    if (selector === '#movie_player') {
      Object.assign(replacement, original);
      replacement.querySelector('video')!.replaceWith(original.querySelector('video')!);
    }
    original.replaceWith(replacement);
    await Promise.resolve();
    pending.resolve(stored);
    await activation;
    expect(button()).toHaveAttribute('aria-pressed', 'false');
    expect(captions).not.toHaveBeenCalled();
    expect(calls()).toHaveLength(0);
    expect(overlay()).toBeUndefined();
    expect(
      getComputedStyle(document.querySelector('.ytp-caption-window-container')!).visibility,
    ).toBe('visible');
  },
);

it('holds initial, seek and reset requests in ads and resumes at main time', async () => {
  const player = document.getElementById('movie_player')!;
  const video = player.querySelector('video')!;
  player.classList.add('ad-showing');
  const session = startSubtitles(ctx.signal)!;
  await session.toggle();
  expect(calls()).toHaveLength(0);
  expect(button()).toHaveAttribute('aria-pressed', 'true');
  video.dispatchEvent(new Event('seeked'));
  await push({ model: 'new' });
  expect(calls()).toHaveLength(0);
  player.classList.remove('ad-showing');
  await Promise.resolve();
  expect(calls()).toHaveLength(1);
  player.classList.add('ad-showing');
  await push({ targetLanguage: 'ja' });
  video.dispatchEvent(new Event('timeupdate'));
  expect(calls()).toHaveLength(1);
  expect(button()).toHaveAttribute('aria-pressed', 'true');
  await session.toggle();
  player.classList.remove('ad-showing');
  await Promise.resolve();
  expect(overlay()).toBeUndefined();
  expect(calls()).toHaveLength(1);
});

const notice = () => document.querySelector<HTMLElement>('[data-bw-subtitle-notice]');
function expectNotice(text: string) {
  expect(button().title).toBe(text);
  expect(button()).toHaveAttribute('aria-pressed', 'false');
  expect(overlay()).toBeUndefined();
  expect(
    getComputedStyle(document.querySelector('.ytp-caption-window-container')!).visibility,
  ).toBe('visible');
  const status = notice()?.shadowRoot?.querySelector('[role=status]');
  expect(status?.textContent).toBe(text);
  expect(status?.getAttribute('aria-live')).toBe('polite');
}
it('explains missing English tracks without translating or hiding native CC', async () => {
  const player = document.getElementById('movie_player')!;
  Object.assign(player, { getOption: () => [] });
  const session = startSubtitles(ctx.signal)!;
  await session.toggle();
  expectNotice('No English captions available for this video.');
  expect(calls()).toHaveLength(0);
  notice()!.insertAdjacentHTML('beforeend', '<p>Notice</p>');
  expect(paragraphAt(notice()!.firstElementChild!)).toBeUndefined();
  expect(collectParagraphs(document.body)).toHaveLength(0);
  player.append(notice()!.cloneNode(true));
  await Promise.resolve();
  expect(document.querySelectorAll('[data-bw-subtitle-notice]')).toHaveLength(1);
  player.replaceWith(player.cloneNode(true));
  await Promise.resolve();
  expect(notice()).toBeNull();
  expect(button().title).toBe(messages.subtitleOn);
});

it('stops on live English, blocks English clicks and clears feedback after five seconds', async () => {
  const session = startSubtitles(ctx.signal)!;
  await session.toggle();
  await push({ targetLanguage: 'en' });
  expectNotice('Target language is already English.');
  await push({ targetLanguage: 'ja' });
  expect(notice()).toBeNull();
  await push({ targetLanguage: 'en' });
  const player = document.getElementById('movie_player')!;
  player.classList.add('ad-showing');
  vi.useFakeTimers();
  try {
    await session.toggle();
    expectNotice(messages.subtitleTargetAlreadyEnglish);
    expect(captions).toHaveBeenCalledOnce();
    expect(calls()).toHaveLength(1);
    expect(notice()?.shadowRoot?.querySelector('[role=status]')?.textContent).toBe(
      messages.subtitleTargetAlreadyEnglish,
    );
    vi.advanceTimersByTime(4999);
    expect(notice()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(notice()).toBeNull();
    expect(button().title).toBe(messages.subtitleOn);
  } finally {
    vi.useRealTimers();
  }
});

it('keeps English on failure and isolates Retry from video playback', async () => {
  const fetchOriginal = window.fetch;

  vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
    if (String(input).startsWith('https://openrouter.ai/'))
      return new Response(null, { status: 429 });
    return fetchOriginal(input, init);
  });
  const session = startSubtitles(ctx.signal)!;
  await session.toggle();
  const host = document.querySelector<HTMLElement>('[data-bw-subtitles]')!;
  const status = () => host.shadowRoot!.querySelector('[role=status]');
  await vi.waitFor(() => expect(status()?.textContent).toContain(messages.failureRateLimited));
  expect(visibleCues()).toBe('Hello');
  await push({ displayMode: 'translationOnly' });
  expect(visibleCues()).toBe('Hello');
  expect(button()).toHaveAttribute('aria-pressed', 'true');
  const clicked = vi.fn();
  host.addEventListener('click', clicked);
  const retry = status()!.querySelector('button')!;
  expect(retry.textContent).toBe('Retry');
  retry.click();
  expect(clicked).not.toHaveBeenCalled();
  expect(calls()).toHaveLength(1);
  expect(retry.disabled).toBe(false);

  const player = document.getElementById('movie_player')!;
  const video = player.querySelector('video')!;
  const bar = status()!;
  const container = bar.parentElement!;
  expect(getComputedStyle(host).pointerEvents).toBe('none');
  expect(getComputedStyle(container).pointerEvents).toBe('none');
  expect(getComputedStyle(bar).pointerEvents).toBe('auto');
  expect(getComputedStyle(container).bottom).toBe('88px');
  player.classList.add('ytp-autohide', 'ad-showing');
  await Promise.resolve();
  expect(host.hidden).toBe(true);
  video.currentTime = 5;
  player.classList.remove('ad-showing');
  await Promise.resolve();
  expect(host.hidden).toBe(false);
  expect(getComputedStyle(container).bottom).toBe('12px');
  expect(status()).toBeNull();
  video.currentTime = 0;
  video.dispatchEvent(new Event('seeked'));
  expect(status()?.textContent).toContain(messages.failureRateLimited);
  await session.toggle();
  expect(host.isConnected).toBe(false);
});

it('recovers a missing MAIN bridge once before triggering English captions', async () => {
  lifetime.abort();
  const session = startSubtitles(ctx.signal)!;
  await push({ model: 'changed' });
  lifetime = new AbortController();
  runtime.mockImplementationOnce(async () => {
    youtube.main(ctx);
    return true;
  });
  await session.toggle();
  expect(runtime).toHaveBeenCalledWith({ type: 'injectYouTubeBridge' });
  expect(captions).toHaveBeenCalledOnce();
  await vi.waitFor(() => expect(visibleCues()).toBe('Hello你好'));
});

it('shows reload instead of reinjecting a live but unavailable player', async () => {
  Reflect.deleteProperty(document.getElementById('movie_player')!, 'getOption');
  const session = startSubtitles(ctx.signal)!;
  await session.toggle();
  expectNotice('Reload this YouTube tab to enable bilingual subtitles.');
  expect(runtime).not.toHaveBeenCalledWith({ type: 'injectYouTubeBridge' });
  expect(calls()).toHaveLength(0);
});

it.each(['reject', 'missing after injection', 'toggle off'])(
  'settles bridge recovery safely: %s',
  async (scenario) => {
    lifetime.abort();
    const session = startSubtitles(ctx.signal)!;
    await push({ model: 'changed' });
    const injection = Promise.withResolvers<boolean>();
    runtime.mockImplementationOnce(async () => injection.promise);
    vi.useFakeTimers();
    try {
      const activation = session.toggle();
      await vi.advanceTimersByTimeAsync(1000);
      if (scenario === 'toggle off') await session.toggle();
      if (scenario === 'reject') injection.reject(new Error('invalidated'));
      else injection.resolve(true);
      await vi.advanceTimersByTimeAsync(1000);
      await activation;
      expect(
        runtime.mock.calls.filter(
          ([m]) => (m as unknown as { type: string }).type === 'injectYouTubeBridge',
        ),
      ).toHaveLength(1);
      if (scenario === 'toggle off') expect(notice()).toBeNull();
      else expectNotice(messages.subtitleReloadTab);
      expect(calls()).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  },
);

it('does not inject again when a confirmed bridge times out waiting for captions', async () => {
  Object.assign(document.getElementById('movie_player')!, { setOption: () => {} });
  const session = startSubtitles(ctx.signal)!;
  await push({ model: 'changed' });
  vi.useFakeTimers();
  try {
    const activation = session.toggle();
    await vi.advanceTimersByTimeAsync(5500);
    await activation;
    expectNotice(messages.subtitleReloadTab);
    expect(runtime).not.toHaveBeenCalledWith({ type: 'injectYouTubeBridge' });
    expect(calls()).toHaveLength(0);
  } finally {
    vi.useRealTimers();
  }
});

it('explains unavailable playback when controls arrive before video', async () => {
  document.querySelector('video')!.remove();
  await startSubtitles(ctx.signal)!.toggle();
  expectNotice(messages.subtitleReloadTab);
  expect(calls()).toHaveLength(0);
  expect(captions).not.toHaveBeenCalled();
});

it('blocks subtitle batches while the English settings push is delayed', async () => {
  captions.mockResolvedValueOnce({
    events: [{ tStartMs: 200000, dDurationMs: 3000, segs: [{ utf8: 'Later' }] }],
  });
  const session = startSubtitles(ctx.signal)!;
  await session.toggle();
  expect(calls()).toHaveLength(0);
  const pending = Promise.withResolvers<never[]>();
  const query = vi.spyOn(browser.tabs, 'query').mockImplementation(async () => pending.promise);
  const network = vi.spyOn(window, 'fetch');
  await push({ targetLanguage: 'en' });
  expect(query).toHaveBeenCalled();
  expect(button()).toHaveAttribute('aria-pressed', 'true');
  const video = document.querySelector('video')!;
  video.currentTime = 200;
  video.dispatchEvent(new Event('seeked'));
  expect(calls()).toHaveLength(1);
  await runtime.mock.results.at(-1)!.value;
  expect(network).not.toHaveBeenCalled();
  pending.resolve([]);
});

it('leaves no MAIN hooks when injection arrives after invalidation', async () => {
  lifetime.abort();
  const original = window.fetch;
  const pushState = history.pushState;
  const session = startSubtitles(ctx.signal)!;
  await push({ model: 'changed' });
  const pending = Promise.withResolvers<boolean>();
  runtime.mockImplementationOnce(async () => pending.promise);
  vi.useFakeTimers();
  try {
    const activation = session.toggle();
    await vi.advanceTimersByTimeAsync(1000);
    ctx.notifyInvalidated();
    await vi.advanceTimersByTimeAsync(1);
    youtube.main(ctx);
    pending.resolve(true);
    await activation;
    expect(window.fetch).toBe(original);
    expect(history.pushState).toBe(pushState);
  } finally {
    vi.useRealTimers();
  }
});
