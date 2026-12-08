import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, toPageSettings } from './settings-values';

describe('page settings', () => {
  it.each(['', '   ', 'sk-or-secret'])('never includes the key %j', (apiKey) => {
    const page = toPageSettings({ ...DEFAULT_SETTINGS, apiKey });

    expect(page).not.toHaveProperty('apiKey');
    expect(page.hasApiKey).toBe(apiKey === 'sk-or-secret');
    expect(page).toMatchObject({
      model: 'openai/gpt-6-luna',
      targetLanguage: 'zh-TW',
      displayMode: 'bilingual',
      translationStyle: 'none',
      hoverEnabled: true,
      hoverModifier: 'shift',
      siteRules: {},
      floatingButtonEnabled: true,
      floatingButtonTop: 0.5,
      translateRegions: { header: false, footer: false, navigation: false, sidebar: false },
    });
  });
});
