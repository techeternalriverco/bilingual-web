import type { TargetLanguage } from './languages';

/** All extension UI text. Later Specs add their strings here. */
export const messages = {
  extensionName: 'bilingual-web',
  extensionDescription: 'Bilingual webpage translation, powered by your own OpenRouter key.',
  settingsLink: 'Settings',
  noApiKeyPrompt: 'Set your OpenRouter API key to start translating.',
  openSettingsLink: 'Open settings',
  optionsTitle: 'bilingual-web settings',
  apiKeyLabel: 'OpenRouter API key',
  saveApiKey: 'Save key',
  saved: 'Saved.',
  modelLabel: 'Model',
  targetLanguageLabel: 'Target language',
  translatePage: 'Translate page',
  showOriginal: 'Show original',
  notAvailableOnPage: 'Not available on this page.',
  toggleCommandDescription: 'Translate the page or show the original',
  modelListFailed: "Couldn't load the model list. Your saved model is kept.",
  languageNames: {
    'zh-TW': 'Traditional Chinese (Taiwan)',
    'zh-CN': 'Simplified Chinese (China)',
    en: 'English',
    ja: 'Japanese',
    ko: 'Korean',
    es: 'Spanish',
    fr: 'French',
    de: 'German',
  } satisfies Record<TargetLanguage, string>,
} as const;
