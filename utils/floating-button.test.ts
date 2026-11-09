import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { createFloatingButton, isTopFrame } from './floating-button';
import { createPageTranslator } from './page-translator';
import { DEFAULT_SETTINGS, toPageSettings, type PageSettings } from './settings-values';
import { installFakeIntersectionObserver, intersect } from './testing/fake-intersection-observer';
import type { TranslateRequest } from './translation-service';

const controllers: AbortController[] = [];
const host = () => document.querySelector('bilingual-web-floating-button');

function setup(initial: Partial<PageSettings> = {}, read?: () => Promise<PageSettings>) {
  let settings = { ...toPageSettings(DEFAULT_SETTINGS), hasApiKey: true, ...initial };
  const listeners = new Set<(next: PageSettings) => void>();
  const watchSettings = (listener: (next: PageSettings) => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  const getSettings = vi.fn(read ?? (async () => settings));
  const controller = new AbortController();
  controllers.push(controller);
  const translate = vi.fn(async (request: TranslateRequest) =>
    Object.fromEntries(request.paragraphs.map(p => [p.id, '[zh] ' + p.text])));
  const translator = createPageTranslator({
    document, getSettings, watchSettings, translate, hostname: 'example.com',
    detector: { detect: async () => ({ language: 'en', reliable: true }) },
    signal: controller.signal,
  });
  const openOptions = vi.fn(async () => {});
  const handle = createFloatingButton({
    document, translator, getSettings, watchSettings, openOptions, signal: controller.signal,
  });
  return {
    ...handle, translator, translate, controller, openOptions, getSettings,
    changeSettings(changes: Partial<PageSettings>) {
      settings = { ...settings, ...changes };
      for (const listener of listeners) listener(settings);
    },
  };
}

beforeEach(() => {
  document.head.innerHTML = '<title>Test</title>';
  document.body.innerHTML = '<p>Hello <em>world</em>.</p>';
  installFakeIntersectionObserver();
  // jsdom has no layout; match the layout viewport to the window unless a test adds scrollbars.
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(window.innerWidth);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(window.innerHeight);
});
afterEach(() => {
  controllers.forEach(controller => controller.abort());
  controllers.length = 0;
  host()?.remove();
});

describe('floating button', () => {
  it.each([[0, '0px'], [1, '728px']] as const)('clamps the position fraction %s inside the viewport', async (floatingButtonTop, top) => {
    const { wrapper, translator } = setup({ floatingButtonTop });
    await translator.ready;
    expect(wrapper.style.top).toBe(top);
  });
  it('keeps the fraction and clamp across resize, and removes the resize listener on abort', async () => {
    const { wrapper, translator, controller } = setup({ floatingButtonTop: 0.2 });
    await translator.ready;
    vi.stubGlobal('innerHeight', 1000);
    window.dispatchEvent(new Event('resize'));
    expect(wrapper.style.top).toBe('180px');
    vi.stubGlobal('innerHeight', 30);
    window.dispatchEvent(new Event('resize'));
    expect(wrapper.style.top).toBe('0px');
    controller.abort();
    vi.stubGlobal('innerHeight', 1000);
    window.dispatchEvent(new Event('resize'));
    expect(wrapper.style.top).toBe('0px');
  });
  it('detects proximity around the applied position, not the viewport centre', async () => {
    const { button, translator } = setup({ floatingButtonTop: 0.2 });
    await translator.ready;
    document.dispatchEvent(new PointerEvent('pointermove', { clientX: 1020, clientY: 200 }));
    expect(button).toHaveClass('near');
    document.dispatchEvent(new PointerEvent('pointermove', { clientX: 1020, clientY: 384 }));
    expect(button).not.toHaveClass('near');
  });
  it('positions fresh buttons and settings pushes at the global centre fraction', async () => {
    const first = setup({ floatingButtonTop: 0.2 });
    await first.translator.ready;
    expect(first.wrapper.style.top).toBe('133.6px');
    first.changeSettings({ floatingButtonTop: 0.75 });
    expect(first.wrapper.style.top).toBe('556px');
    first.controller.abort();
    const second = setup({ floatingButtonTop: 0.75 });
    await second.translator.ready;
    expect(second.wrapper.style.top).toBe('556px');
  });
  it('falls back to the root viewport if a quirks-mode body is temporarily absent', async () => {
    vi.spyOn(document, 'compatMode', 'get').mockReturnValue('BackCompat');
    const { button, translator } = setup();
    await translator.ready;
    const body = document.body;
    body.remove();
    try {
      document.dispatchEvent(new MouseEvent('pointermove', {
        clientX: window.innerWidth - 60, clientY: window.innerHeight / 2,
      }));
      expect(button).toHaveClass('near');
    } finally {
      document.documentElement.insertBefore(body, host());
    }
  });
  it('uses the body viewport for proximity on a long quirks-mode page', async () => {
    vi.stubGlobal('innerHeight', 600);
    vi.spyOn(document, 'compatMode', 'get').mockReturnValue('BackCompat');
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1200);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(5000);
    vi.spyOn(document.body, 'clientWidth', 'get').mockReturnValue(1009);
    vi.spyOn(document.body, 'clientHeight', 'get').mockReturnValue(600);
    const { button, translator } = setup();
    await translator.ready;
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 941, clientY: 300 }));
    expect(button).toHaveClass('near');
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 940, clientY: 300 }));
    expect(button).not.toHaveClass('near');
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 1000, clientY: 368 }));
    expect(button).toHaveClass('near');
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 1000, clientY: 369 }));
    expect(button).not.toHaveClass('near');
  });
  it.each(['pointerout', 'mouseout', 'blur'] as const)('returns to idle on %s and detaches leave tracking on abort', async (type) => {
    const { button, translator, controller } = setup();
    await translator.ready;
    const moveNear = () => document.dispatchEvent(new MouseEvent('pointermove', {
      clientX: window.innerWidth - 10, clientY: window.innerHeight / 2,
    }));
    const leave = () => type === 'blur'
      ? window.dispatchEvent(new Event('blur'))
      : document.dispatchEvent(new MouseEvent(type, { relatedTarget: null }));
    moveNear();
    expect(button).toHaveClass('near');
    if (type !== 'blur') {
      document.dispatchEvent(new MouseEvent(type, { relatedTarget: document.body }));
      expect(button).toHaveClass('near');
    }
    leave();
    expect(button).not.toHaveClass('near');
    moveNear();
    expect(button).toHaveClass('near');
    controller.abort();
    leave();
    expect(button).toHaveClass('near');
  });
  it('measures the 48px proximity boundary from the viewport inside classic scrollbars', async () => {
    vi.stubGlobal('innerHeight', 600);
    vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1009);
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(600);
    const { button, translator } = setup();
    await translator.ready;
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 941, clientY: 300 }));
    expect(button).toHaveClass('near');
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 940, clientY: 300 }));
    expect(button).not.toHaveClass('near');
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 1000, clientY: 368 }));
    expect(button).toHaveClass('near');
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 1000, clientY: 369 }));
    expect(button).not.toHaveClass('near');
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: 1015, clientY: 300 }));
    expect(button).not.toHaveClass('near');
  });
  it('defines the idle, approach, hover, focus, and reduced-motion slide without an overlay', async () => {
    const { button, translator } = setup();
    await translator.ready;
    const shadow = button.getRootNode() as ShadowRoot;
    const css = shadow.querySelector('style')!.textContent!;
    expect(css).toContain('transform: translateX(50%)');
    expect(css).toContain('button.near');
    expect(css).toContain(':host(:hover) button');
    expect(css).toContain('button:focus-visible');
    expect(css).toContain('transform: translateX(0)');
    expect(css).toContain('transition: transform 150ms');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('transition: none');
    expect(css).toContain('pointer-events: none !important');
    const pageClick = vi.fn();
    expect(css).toContain('height: 0 !important');
    expect(css).toContain('[data-position]');
    const above = document.createElement('p');
    const below = document.createElement('p');
    above.textContent = 'Above the button';
    below.textContent = 'Below the button';
    document.body.append(above, below);
    for (const paragraph of [above, below]) {
      paragraph.addEventListener('click', pageClick);
      await userEvent.click(paragraph);
    }
    expect(pageClick).toHaveBeenCalledTimes(2);
  });
  it('slides in only near the visible area and detaches proximity tracking on abort', async () => {
    const { button, translator, controller } = setup();
    await translator.ready;
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: window.innerWidth - 60, clientY: window.innerHeight / 2 }));
    expect(button).toHaveClass('near');
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: window.innerWidth - 100, clientY: window.innerHeight / 2 }));
    expect(button).not.toHaveClass('near');
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: window.innerWidth, clientY: window.innerHeight / 2 + 100 }));
    expect(button).not.toHaveClass('near');
    controller.abort();
    document.dispatchEvent(new MouseEvent('pointermove', { clientX: window.innerWidth, clientY: window.innerHeight / 2 }));
    expect(button).not.toHaveClass('near');
  });
  it.each(['resolve', 'reject', 'abort'] as const)('stays hidden until a delayed settings read can %s', async (outcome) => {
    let resolve!: (settings: PageSettings) => void;
    let reject!: (error: Error) => void;
    const pending = new Promise<PageSettings>((done, fail) => { resolve = done; reject = fail; });
    const { translator, controller } = setup({}, () => pending);
    expect(host()).toBeNull();
    if (outcome === 'abort') controller.abort();
    if (outcome === 'reject') reject(new Error('Settings unavailable'));
    else resolve({ ...toPageSettings(DEFAULT_SETTINGS), hasApiKey: true });
    await translator.ready;
    await vi.waitFor(() => {
      if (outcome === 'resolve') expect(host()).not.toBeNull();
      else expect(host()).toBeNull();
    });
  });

  it('keeps a newer settings push instead of a stale initial read', async () => {
    let resolve!: (settings: PageSettings) => void;
    const pending = new Promise<PageSettings>(done => { resolve = done; });
    const { translator, changeSettings } = setup({}, () => pending);
    changeSettings({ floatingButtonEnabled: false });
    resolve({ ...toPageSettings(DEFAULT_SETTINGS), hasApiKey: true });
    await translator.ready;
    expect(host()).toBeNull();
    changeSettings({ floatingButtonEnabled: true });
    expect(host()).not.toBeNull();
  });
  it('hides in fullscreen and restores on exit, but never remounts after abort', async () => {
    let fullscreen: Element | null = null;
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => fullscreen });
    const { translator, controller, changeSettings } = setup();
    await translator.ready;
    try {
      expect(host()).not.toBeNull();
      fullscreen = document.body;
      document.dispatchEvent(new Event('fullscreenchange'));
      expect(host()).toBeNull();
      fullscreen = null;
      document.dispatchEvent(new Event('fullscreenchange'));
      expect(host()).not.toBeNull();
      controller.abort();
      document.dispatchEvent(new Event('fullscreenchange'));
      changeSettings({ floatingButtonEnabled: true });
      expect(host()).toBeNull();
    } finally {
      Reflect.deleteProperty(document, 'fullscreenElement');
    }
  });
  it('stays hidden under the rule in effect even after the saved rule changes', async () => {
    const { translator, changeSettings } = setup({ siteRules: { 'example.com': 'never' } });
    await translator.ready;
    expect(host()).toBeNull();
    changeSettings({ siteRules: {} });
    expect(host()).toBeNull();
  });
  it('follows the global visibility switch live while keeping the same button', async () => {
    const { button, translator, changeSettings } = setup();
    await translator.ready;
    expect(host()).not.toBeNull();
    changeSettings({ floatingButtonEnabled: false });
    expect(host()).toBeNull();
    changeSettings({ floatingButtonEnabled: true });
    expect(host()).not.toBeNull();
    expect(button.isConnected).toBe(true);
  });
  it('opens setup without translating when no key is set and follows live key changes', async () => {
    const { button, translator, translate, openOptions, changeSettings } = setup({ hasApiKey: false });
    await translator.ready;
    expect(host()).not.toBeNull();
    expect(button.title).toBe('Set your OpenRouter API key to start translating.');
    await userEvent.click(button);
    expect(openOptions).toHaveBeenCalledTimes(1);
    expect(translate).not.toHaveBeenCalled();
    expect(translator.getState()).toBe('original');
    changeSettings({ hasApiKey: true });
    expect(button.title).toBe('Translate page');
    await userEvent.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(openOptions).toHaveBeenCalledTimes(1);
    changeSettings({ hasApiKey: false });
    expect(button.title).toBe('Set your OpenRouter API key to start translating.');
  });
  it.each(['bilingual', 'translationOnly'] as const)('preserves body and root after restore in %s mode', async (displayMode) => {
    document.documentElement.setAttribute('data-host', 'unchanged');
    const originalBody = document.body.innerHTML;
    const rootAttributes = document.documentElement.outerHTML.match(/^<html[^>]*>/)![0];
    const { button, translator } = setup({ displayMode });
    await translator.ready;
    await userEvent.click(button);
    intersect(document.querySelector('p')!);
    await vi.waitFor(() => expect(document.querySelector('[data-bilingual-web-translation]')).not.toBeNull());
    await userEvent.click(button);
    expect(document.body.innerHTML).toBe(originalBody);
    expect(document.documentElement.outerHTML.match(/^<html[^>]*>/)![0]).toBe(rootAttributes);
    expect(host()).not.toBeNull();
    document.documentElement.removeAttribute('data-host');
  });

  it('follows external toggles and always startup, but not hover translations', async () => {
    const { button, translator, translate } = setup({ siteRules: { 'example.com': 'always' } });
    await translator.ready;
    expect(button).toHaveAttribute('aria-pressed', 'true');
    await translator.toggle();
    expect(button).toHaveAttribute('aria-pressed', 'false');
    document.querySelector('p')!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: true }));
    await vi.waitFor(() => expect(translate).toHaveBeenCalled());
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button.querySelector('[data-badge]')).toBeNull();
  });

  it('ignores duplicate activation while the key read is pending and contains page events', async () => {
    const { button, translator, getSettings } = setup();
    await translator.ready;
    let finish!: (settings: PageSettings) => void;
    getSettings.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const pageClick = vi.fn();
    const pageDown = vi.fn();
    document.addEventListener('click', pageClick);
    document.addEventListener('pointerdown', pageDown);
    try {
      await userEvent.click(button);
      await userEvent.click(button);
      expect(pageClick).not.toHaveBeenCalled();
      expect(pageDown).not.toHaveBeenCalled();
      finish({ ...toPageSettings(DEFAULT_SETTINGS), hasApiKey: true });
      await vi.waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));
      expect(translator.getState()).toBe('translated');
    } finally {
      document.removeEventListener('click', pageClick);
      document.removeEventListener('pointerdown', pageDown);
    }
  });

  it('ignores modifier hover over the host and keeps just one control across replacement', async () => {
    const first = setup();
    await first.translator.ready;
    host()!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: true }));
    await new Promise(resolve => setTimeout(resolve, 150));
    expect(first.translate).not.toHaveBeenCalled();
    const second = setup();
    await second.translator.ready;
    expect(document.querySelectorAll('bilingual-web-floating-button')).toHaveLength(1);
    first.controller.abort();
    expect(host()).not.toBeNull();
    second.controller.abort();
    expect(host()).toBeNull();
    await second.translator.toggle();
    expect(second.button).toHaveAttribute('aria-pressed', 'false');
  });

  it('distinguishes top frames without depending on a mutable window.top', () => {
    const self = {};
    expect(isTopFrame({ self, top: self })).toBe(true);
    expect(isTopFrame({ self, top: {} })).toBe(false);
  });
  it('is a native accessible button isolated from aggressive page CSS', async () => {
    document.head.innerHTML += '<style>* { all: unset } button { display: none }</style>';
    const { button } = setup();
    await vi.waitFor(() => expect(host()).not.toBeNull());
    expect(host()!.parentElement).toBe(document.documentElement);
    expect(host()!.shadowRoot).toBeNull();
    expect(getComputedStyle(host()!).position).toBe('fixed');
    expect(getComputedStyle(button).display).not.toBe('none');
    expect(button.tagName).toBe('BUTTON');
    expect(button.type).toBe('button');
    expect(button.disabled).toBe(false);
    expect(button.tabIndex).toBeGreaterThanOrEqual(0);
    expect(button).toHaveAttribute('aria-label', 'Translate page');
  });
  it('toggles the real page translator and exposes the badge, title, and pressed state', async () => {
    const { button, translator } = setup();
    await translator.ready;
    await vi.waitFor(() => expect(host()).not.toBeNull());
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button.title).toBe('Translate page');
    await userEvent.click(button);
    expect(translator.getState()).toBe('translated');
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(button.title).toBe('Show original');
    expect(button.querySelector('[data-badge]')).not.toBeNull();
    await userEvent.click(button);
    expect(translator.getState()).toBe('original');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(button.querySelector('[data-badge]')).toBeNull();
  });
});
