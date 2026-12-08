import { describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  chromeLanguageDetector,
  isInTargetLanguage,
  matchesTargetLanguage,
} from './language-check';

describe('language check', () => {
  it.each([
    ['en-US', 'en', true],
    ['en', 'en', true],
    ['fr', 'en', false],
    ['ja', 'ja', true],
    ['zh-TW', 'zh-TW', true],
    ['zh-Hant', 'zh-TW', true],
    ['zh', 'zh-CN', true],
    ['zh-CN', 'zh-CN', true],
    ['zh-Hans', 'zh-CN', true],
    ['zh', 'zh-TW', false],
    ['zh-CN', 'zh-TW', false],
    ['zh-Hans', 'zh-TW', false],
    ['zh-TW', 'zh-CN', false],
    ['zh-Hant', 'zh-CN', false],
    ['en', 'zh-TW', false],
  ])('detected %s matches target %s: %s', (detected, target, expected) => {
    expect(matchesTargetLanguage(detected, target)).toBe(expected);
  });

  it('is in the target language only when detection is reliable and matches', async () => {
    const reliable = { detect: async () => ({ language: 'zh-Hant', reliable: true }) };
    const unreliable = { detect: async () => ({ language: 'zh-Hant', reliable: false }) };

    expect(await isInTargetLanguage(reliable, '中文段落。', 'zh-TW')).toBe(true);
    expect(await isInTargetLanguage(unreliable, '中文段落。', 'zh-TW')).toBe(false);
  });

  it('treats a failing detector as unreliable', async () => {
    const failing = { detect: async () => Promise.reject(new Error('unavailable')) };

    expect(await isInTargetLanguage(failing, 'Text.', 'en')).toBe(false);
  });

  // The fake browser types detectLanguage by its callback overload, hence `as never`.
  it('wraps chrome.i18n.detectLanguage, taking its top language', async () => {
    vi.spyOn(fakeBrowser.i18n, 'detectLanguage').mockResolvedValue({
      isReliable: true,
      languages: [
        { language: 'zh-Hant', percentage: 90 },
        { language: 'en', percentage: 10 },
      ],
    } as never);

    expect(await chromeLanguageDetector.detect('中文段落。')).toEqual({
      language: 'zh-Hant',
      reliable: true,
    });
  });

  it('reports no language as unreliable', async () => {
    vi.spyOn(fakeBrowser.i18n, 'detectLanguage').mockResolvedValue({
      isReliable: false,
      languages: [],
    } as never);

    expect(await chromeLanguageDetector.detect('???')).toEqual({ language: '', reliable: false });
  });
});
