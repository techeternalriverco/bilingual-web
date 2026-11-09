import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import userEvent from '@testing-library/user-event';
import { createFloatingButton, isTopFrame } from './floating-button';
import { createPageTranslator } from './page-translator';
import { DEFAULT_SETTINGS, toPageSettings, type PageSettings } from './settings-values';
import { installFakeIntersectionObserver, intersect } from './testing/fake-intersection-observer';
import type { TranslateRequest } from './translation-service';

const controllers: AbortController[] = [];
const host = () => document.querySelector('bilingual-web-floating-button');

function setup(initial: Partial<PageSettings> = {}) {
  let settings = { ...toPageSettings(DEFAULT_SETTINGS), hasApiKey: true, ...initial };
  const listeners = new Set<(next: PageSettings) => void>();
  const watchSettings = (listener: (next: PageSettings) => void) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  const getSettings = vi.fn(async () => settings);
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
});
afterEach(() => {
  controllers.forEach(controller => controller.abort());
  controllers.length = 0;
  host()?.remove();
});

describe('floating button', () => {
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
