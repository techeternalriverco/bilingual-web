import { describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import {
  getSettings,
  hasApiKey,
  saveSettings,
  saveSiteRule,
  saveTranslateRegion,
  watchSettings,
} from './settings';
import { toPageSettings } from './settings-values';

describe('settings', () => {
  it('defaults a missing global button position to the centre, including page settings', async () => {
    await browser.storage.local.set({ settings: { floatingButtonEnabled: false } });
    expect(await getSettings()).toHaveProperty('floatingButtonTop', 0.5);
    expect(toPageSettings(await getSettings())).toHaveProperty('floatingButtonTop', 0.5);
  });
  it('enables the floating button when never saved', async () => {
    expect(await getSettings()).toHaveProperty('floatingButtonEnabled', true);
  });
  it('returns the defaults when nothing is stored', async () => {
    expect(await getSettings()).toEqual({
      translateRegions: { header: false, footer: false, navigation: false, sidebar: false },
      apiKey: '',
      floatingButtonEnabled: true,
      floatingButtonTop: 0.5,
      model: 'openai/gpt-6-luna',
      targetLanguage: 'zh-TW',
      displayMode: 'bilingual',
      translationStyle: 'none',
      hoverEnabled: true,
      hoverModifier: 'shift',
      siteRules: {},
    });
  });

  it('fills missing region switches on reads, watches, and page settings', async () => {
    const listener = vi.fn();
    const unwatch = watchSettings(listener);
    try {
      await browser.storage.local.set({ settings: { translateRegions: { navigation: true } } });
      const expected = { header: false, footer: false, navigation: true, sidebar: false };
      expect((await getSettings()).translateRegions).toEqual(expected);
      expect(toPageSettings(await getSettings()).translateRegions).toEqual(expected);
      await vi.waitFor(() =>
        expect(listener).toHaveBeenCalledWith(
          expect.objectContaining({ translateRegions: expected }),
        ),
      );
    } finally {
      unwatch();
    }
  });

  it('returns a saved value on a later read and keeps the other defaults', async () => {
    await saveSettings({ apiKey: 'sk-or-123' });

    expect(await getSettings()).toEqual({
      translateRegions: { header: false, footer: false, navigation: false, sidebar: false },
      apiKey: 'sk-or-123',
      floatingButtonEnabled: true,
      floatingButtonTop: 0.5,
      model: 'openai/gpt-6-luna',
      targetLanguage: 'zh-TW',
      displayMode: 'bilingual',
      translationStyle: 'none',
      hoverEnabled: true,
      hoverModifier: 'shift',
      siteRules: {},
    });
  });

  it('reads saved site rules back on a later read', async () => {
    await saveSettings({ siteRules: { 'example.com': 'always', 'news.example.org': 'never' } });

    expect((await getSettings()).siteRules).toEqual({
      'example.com': 'always',
      'news.example.org': 'never',
    });
  });

  it('saves one site rule and keeps the rules for other hostnames', async () => {
    await saveSettings({ siteRules: { 'other.example': 'never' } });

    await saveSiteRule('example.com', 'always');

    expect((await getSettings()).siteRules).toEqual({
      'other.example': 'never',
      'example.com': 'always',
    });
  });

  it('removes a hostname entry when its rule is set back to default', async () => {
    await saveSettings({ siteRules: { 'example.com': 'never', 'other.example': 'always' } });

    await saveSiteRule('example.com', 'default');

    expect((await getSettings()).siteRules).toEqual({ 'other.example': 'always' });
  });

  it('keeps both site rules when two saves overlap', async () => {
    await Promise.all([saveSiteRule('a.example', 'always'), saveSiteRule('b.example', 'never')]);

    expect((await getSettings()).siteRules).toEqual({
      'a.example': 'always',
      'b.example': 'never',
    });
  });

  it('keeps both region choices when two saves overlap', async () => {
    await Promise.all([
      saveTranslateRegion('header', true),
      saveTranslateRegion('navigation', true),
    ]);
    expect((await getSettings()).translateRegions).toEqual({
      header: true,
      footer: false,
      navigation: true,
      sidebar: false,
    });
    await saveTranslateRegion('header', false);
    expect((await getSettings()).translateRegions.header).toBe(false);
    expect((await getSettings()).translateRegions.navigation).toBe(true);
  });

  it('merges successive saves', async () => {
    await saveSettings({ apiKey: 'sk-or-123' });
    await saveSettings({ model: 'anthropic/claude-opus-5-5' });

    const settings = await getSettings();
    expect(settings.apiKey).toBe('sk-or-123');
    expect(settings.model).toBe('anthropic/claude-opus-5-5');
  });

  it('keeps both changes when saves overlap', async () => {
    await Promise.all([
      saveSettings({ model: 'anthropic/claude-opus-5-5' }),
      saveSettings({ targetLanguage: 'ja' }),
    ]);

    const settings = await getSettings();
    expect(settings.model).toBe('anthropic/claude-opus-5-5');
    expect(settings.targetLanguage).toBe('ja');
  });

  it('notifies subscribers with the full settings after a change', async () => {
    const listener = vi.fn();
    watchSettings(listener);

    await saveSettings({ targetLanguage: 'ja' });

    await vi.waitFor(() =>
      expect(listener).toHaveBeenCalledWith({
        apiKey: '',
        floatingButtonEnabled: true,
        floatingButtonTop: 0.5,
        model: 'openai/gpt-6-luna',
        targetLanguage: 'ja',
        displayMode: 'bilingual',
        translationStyle: 'none',
        hoverEnabled: true,
        hoverModifier: 'shift',
        siteRules: {},
        translateRegions: { header: false, footer: false, navigation: false, sidebar: false },
      }),
    );
  });

  it('stops notifying after unsubscribing', async () => {
    const listener = vi.fn();
    const unwatch = watchSettings(listener);
    unwatch();

    await saveSettings({ targetLanguage: 'ja' });

    expect(listener).not.toHaveBeenCalled();
  });

  describe('hasApiKey', () => {
    it('is false when no key is saved', async () => {
      expect(hasApiKey(await getSettings())).toBe(false);
    });

    it('is false for a whitespace-only key', async () => {
      await saveSettings({ apiKey: '   ' });

      expect(hasApiKey(await getSettings())).toBe(false);
    });

    it('is true once a key is saved', async () => {
      await saveSettings({ apiKey: 'sk-or-123' });

      expect(hasApiKey(await getSettings())).toBe(true);
    });
  });
});
