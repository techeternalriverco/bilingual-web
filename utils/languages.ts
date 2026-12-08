export const TARGET_LANGUAGES = ['zh-TW', 'zh-CN', 'en', 'ja', 'ko', 'es', 'fr', 'de'] as const;

export type TargetLanguage = (typeof TARGET_LANGUAGES)[number];
