import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { ContentScriptContext } from 'wxt/utils/content-script-context';
import content from '@/entrypoints/content';
import { DEFAULT_SETTINGS, toPageSettings } from './settings-values';
import { installFakeIntersectionObserver, intersect, currentObserver } from './testing/fake-intersection-observer';
import type { TranslateRequest } from './translation-service';

const settings = { ...toPageSettings(DEFAULT_SETTINGS), hasApiKey: true, displayMode: 'translationOnly' as const };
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
    isReliable: true, languages: [{ language: 'en', percentage: 100 }],
  }));
  // Only the extension boundary is faked; page messages use real registered listeners.
  const runtimeSend = browser.runtime.sendMessage.bind(browser.runtime);
  vi.spyOn(browser.runtime, 'sendMessage').mockImplementation(async (message: unknown) => {
    const incoming = message as { type: string; request: TranslateRequest };
    if (incoming.type === 'getPageSettings') return settings;
    if (incoming.type === 'translateBatch') {
      const request = incoming.request;
      return { ok: true, translations: Object.fromEntries(request.paragraphs.map(p => [p.id, '[zh] ' + p.text])) };
    }
    return runtimeSend(message);
  });
});

afterEach(() => {
  for (const ctx of contexts) ctx.notifyInvalidated();
  contexts.length = 0;
});

describe('content script lifetime', () => {
  it('removes and restores the button on validated settings pushes without reloading', async () => {
    start();
    await send('getPageStatus');
    expect(document.querySelector('bilingual-web-floating-button')).not.toBeNull();
    await browser.runtime.sendMessage({ type: 'pageSettingsChanged', settings: { ...settings, floatingButtonEnabled: false } });
    expect(document.querySelector('bilingual-web-floating-button')).toBeNull();
    await browser.runtime.sendMessage({ type: 'pageSettingsChanged', settings });
    expect(document.querySelector('bilingual-web-floating-button')).not.toBeNull();
  });
  it('mounts one top-frame button and removes it on invalidation', async () => {
    start();
    await send('getPageStatus');
    await vi.waitFor(() => expect(document.querySelectorAll('bilingual-web-floating-button')).toHaveLength(1));
    const second = start();
    await send('getPageStatus');
    expect(document.querySelectorAll('bilingual-web-floating-button')).toHaveLength(1);
    second.notifyInvalidated();
    expect(document.querySelector('bilingual-web-floating-button')).toBeNull();
  });
  it.each(['getPageStatus', 'togglePage'] as const)(
    'settles an accepted %s request on invalidation before settings finish', async (type) => {
      const original = document.body.innerHTML;
      let finish!: (value: typeof settings) => void;
      const pendingSettings = new Promise<typeof settings>(resolve => { finish = resolve; });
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
      await vi.waitFor(() => expect(document.querySelector('[data-bilingual-web-stylesheet]')).toBeNull());
      await new Promise(resolve => setTimeout(resolve, 0));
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
    await expect(browser.runtime.sendMessage({
      type: 'pageSettingsChanged', settings: { ...settings, hoverModifier: 'alt' },
    })).rejects.toThrow();
    document.querySelector('p')!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, altKey: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Alt', bubbles: true }));
    document.querySelector('p')!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
    await new Promise(resolve => setTimeout(resolve, 150));
    expect(vi.mocked(browser.runtime.sendMessage).mock.calls.some(([message]) =>
      (message as unknown as { type: string }).type === 'translateBatch')).toBe(false);
    expect(document.querySelector('[data-bilingual-web-translation]')).toBeNull();
  });

  it('a second main takes over a translated tab with one responder and one translation per paragraph', async () => {
    const original = document.body.innerHTML;
    const first = start();
    await send('togglePage');
    intersect(...document.querySelectorAll('p'));
    await vi.waitFor(() => expect(document.querySelectorAll('[data-bilingual-web-translation]')).toHaveLength(2));

    const second = start();
    expect(first.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(false);
    expect(document.body.innerHTML).toBe(original);
    expect(await send('getPageStatus')).toMatchObject({ state: 'original' });
    expect(await send('togglePage')).toMatchObject({ state: 'translated' });
    intersect(...document.querySelectorAll('p'));
    await vi.waitFor(() => expect(document.querySelectorAll('[data-bilingual-web-translation]')).toHaveLength(2));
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
    await vi.waitFor(() => expect(document.querySelectorAll('[data-bilingual-web-translation]')).toHaveLength(2));

    ctx.notifyInvalidated();

    expect(document.body.innerHTML).toBe(original);
    expect(document.querySelector('[data-bilingual-web-stylesheet]')).toBeNull();
    expect(document.documentElement.outerHTML.match(/^<html[^>]*>/)![0]).toBe(root);
    expect(currentObserver()).toBeUndefined();
  });
});
