export interface Settings {
  apiKey: string;
  model: string;
  targetLanguage: string;
  displayMode: DisplayMode;
  translationStyle: TranslationStyle;
  hoverEnabled: boolean;
  floatingButtonEnabled: boolean;
  floatingButtonTop: number;
  hoverModifier: HoverModifier;
  siteRules: Record<string, SiteRule>;
  translateRegions: Record<PageRegion, boolean>;
}

export const PAGE_REGIONS = ['header', 'footer', 'navigation', 'sidebar'] as const;
export type PageRegion = (typeof PAGE_REGIONS)[number];

export const DISPLAY_MODES = ['bilingual', 'translationOnly'] as const;
export type DisplayMode = (typeof DISPLAY_MODES)[number];

export const TRANSLATION_STYLES = ['none', 'grey', 'dashedUnderline'] as const;
export type TranslationStyle = (typeof TRANSLATION_STYLES)[number];

export const HOVER_MODIFIERS = ['shift', 'alt', 'ctrl'] as const;
export type HoverModifier = (typeof HOVER_MODIFIERS)[number];

export type SiteRule = 'always' | 'never';

export const SITE_RULE_CHOICES = ['default', 'always', 'never'] as const;
export type SiteRuleChoice = (typeof SITE_RULE_CHOICES)[number];

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  apiKey: '',
  model: 'openai/gpt-6-luna',
  targetLanguage: 'zh-TW',
  displayMode: 'bilingual',
  translationStyle: 'none',
  hoverEnabled: true,
  floatingButtonEnabled: true,
  floatingButtonTop: 0.5,
  hoverModifier: 'shift',
  siteRules: {},
  translateRegions: { header: false, footer: false, navigation: false, sidebar: false },
};

export function siteRuleFor(
  settings: Pick<Settings, 'siteRules'>,
  hostname: string,
): SiteRuleChoice {
  return settings.siteRules[hostname] ?? 'default';
}

export type PageSettings = Omit<Settings, 'apiKey'> & { hasApiKey: boolean };

export function toPageSettings(settings: Settings): PageSettings {
  const { apiKey: _key, ...page } = settings;
  return { ...page, hasApiKey: hasApiKey(settings) };
}

export function hasApiKey(settings: Pick<Settings, 'apiKey'>): boolean {
  return settings.apiKey.trim() !== '';
}
