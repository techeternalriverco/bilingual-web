import type { TargetLanguage } from './languages';
import type {
  DisplayMode,
  HoverModifier,
  PageRegion,
  SiteRuleChoice,
  TranslationStyle,
} from './settings-values';
import type { Failure } from './translation-failure';

export const messages = {
  subtitleNoEnglishCaptions: 'No English captions available for this video.',
  subtitleTargetAlreadyEnglish: 'Target language is already English.',
  subtitleReloadTab: 'Reload this YouTube tab to enable bilingual subtitles.',
  subtitleLabel: 'Bilingual subtitles',
  subtitleOn: 'Turn on bilingual subtitles',
  subtitleOff: 'Turn off bilingual subtitles',
  extensionName: 'bilingual-web',
  extensionDescription: 'Bilingual webpage translation, powered by your own OpenRouter key.',
  settingsLink: 'Settings',
  popupVersion: (version: string) => `v${version}`,
  noApiKeyPrompt: 'Set your OpenRouter API key to start translating.',
  openSettingsLink: 'Open settings',
  optionsTitle: 'bilingual-web settings',
  accountCardTitle: 'OpenRouter account',
  translationCardTitle: 'Translation',
  regionsCardTitle: 'Page regions',
  apiKeyLabel: 'OpenRouter API key',
  apiKeyHelp: 'Your key from openrouter.ai. Translation requests are billed to it.',
  apiKeyStorageNote:
    "Your key is stored only in this browser on this computer. Set a credit limit on this key at OpenRouter so a leaked key can't spend much.",
  manageOpenRouterKeys: 'Manage your OpenRouter keys',
  saveApiKey: 'Save key',
  saved: 'Saved.',
  saveFailed: "Couldn't save. Try again.",
  modelLabel: 'Model',
  modelHelp: "The model that translates. You pay OpenRouter's price for it.",
  targetLanguageLabel: 'Target language',
  targetLanguageHelp: 'The language pages are translated into.',
  translatePage: 'Translate page',
  showOriginal: 'Show original',
  notAvailableOnPage: 'Not available on this page.',
  toggleCommandDescription: 'Translate the page or show the original',
  modelListFailed: "Couldn't load the model list. Your saved model is kept.",
  failureInvalidKey: 'Invalid OpenRouter API key.',
  failureInsufficientCredits: 'OpenRouter credits exhausted.',
  failureRateLimited: 'Rate limited by OpenRouter.',
  failureHttp: (status: number) => `OpenRouter error (HTTP ${status}).`,
  failureNetwork: 'Network error.',
  failureBadResponse: 'Unexpected response from the model.',
  retry: 'Retry',
  displayModeLabel: 'Display mode',
  displayModeNames: {
    bilingual: 'Bilingual',
    translationOnly: 'Translation only',
  } satisfies Record<DisplayMode, string>,
  translationStyleLabel: 'Translation style',
  translationStyleNames: {
    none: 'None',
    grey: 'Grey text',
    dashedUnderline: 'Dashed underline',
  } satisfies Record<TranslationStyle, string>,
  floatingButtonCardTitle: 'Floating button',
  floatingButtonLabel: 'Show floating translate button',
  floatingButtonHelp: 'A button at the right edge of every page that translates it with one click.',
  hoverEnabledLabel: 'Hover translation',
  hoverEnabledHelp: 'Hold a key while pointing at a paragraph to translate just that paragraph.',
  hoverModifierHelp: 'The key to hold.',
  hoverModifierLabel: 'Hover modifier key',
  hoverModifierNames: {
    shift: 'Shift',
    alt: 'Alt',
    ctrl: 'Ctrl',
  } satisfies Record<HoverModifier, string>,
  translateRegionHelp: {
    header: "Translate the site's header too.",
    footer: "Translate the site's footer too.",
    navigation: "Translate the site's navigation menus too.",
    sidebar: "Translate the site's sidebars too.",
  } satisfies Record<PageRegion, string>,
  translateRegionNames: {
    header: 'Header',
    footer: 'Footer',
    navigation: 'Navigation',
    sidebar: 'Sidebar',
  } satisfies Record<PageRegion, string>,
  translateRegionsHint:
    "Off by default: page translation skips the site's header, footer, menus, and sidebars. Hover translation always works.",
  thisSiteLabel: 'This site:',
  siteRuleNames: {
    default: 'Default',
    always: 'Always translate',
    never: 'Never translate',
  } satisfies Record<SiteRuleChoice, string>,
  translationOffForSite: 'Translation is off for this site.',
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

export function failureMessage(failure: Failure): string {
  switch (failure.type) {
    case 'invalidKey':
      return messages.failureInvalidKey;
    case 'insufficientCredits':
      return messages.failureInsufficientCredits;
    case 'rateLimited':
      return messages.failureRateLimited;
    case 'http':
      return messages.failureHttp(failure.status);
    case 'network':
      return messages.failureNetwork;
    case 'badResponse':
      return messages.failureBadResponse;
  }
}
