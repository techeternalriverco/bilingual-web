import { describe, expect, it, vi } from 'vitest';
import { getSettings, hasApiKey, saveSettings, watchSettings } from './settings';

describe('settings', () => {
  it('returns the defaults when nothing is stored', async () => {
    expect(await getSettings()).toEqual({
      apiKey: '',
      model: 'openai/gpt-6-luna',
      targetLanguage: 'zh-TW',
      displayMode: 'bilingual',
      translationStyle: 'none',
      hoverEnabled: true,
      hoverModifier: 'shift',
      siteRules: {},
    });
  });

  it('returns a saved value on a later read and keeps the other defaults', async () => {
    await saveSettings({ apiKey: 'sk-or-123' });

    expect(await getSettings()).toEqual({
      apiKey: 'sk-or-123',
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
        model: 'openai/gpt-6-luna',
        targetLanguage: 'ja',
        displayMode: 'bilingual',
        translationStyle: 'none',
        hoverEnabled: true,
        hoverModifier: 'shift',
        siteRules: {},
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
