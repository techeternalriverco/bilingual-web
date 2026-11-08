import { describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import background from '@/entrypoints/background';
import { requestPageSettings } from '@/utils/messaging';
import { saveSettings } from '@/utils/settings';

describe('background startup', () => {
  it('serves key-free settings to content scripts', async () => {
    await saveSettings({ apiKey: 'sk-or-secret' });
    vi.spyOn(browser.commands.onCommand, 'addListener').mockImplementation(() => {});
    background.main();

    const settings = await requestPageSettings();
    expect(settings.hasApiKey).toBe(true);
    expect(settings).not.toHaveProperty('apiKey');
  });
});
