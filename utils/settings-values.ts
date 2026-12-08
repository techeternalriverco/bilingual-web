/** User settings, stored only in `chrome.storage.local`. See docs/behavior.md. */
export interface Settings {
  apiKey: string;
  model: string;
  /** BCP 47 language code. */
  targetLanguage: string;
  /** Bilingual shows original and translation; translation-only hides translated originals. */
  displayMode: DisplayMode;
  /** How translations look: like page text, grey, or with a dashed underline. */
  translationStyle: TranslationStyle;
  /** Whether holding the hover modifier over a paragraph translates just that paragraph. */
  hoverEnabled: boolean;
  /** Whether the on-page translate button is shown. */
  floatingButtonEnabled: boolean;
  /** The button centre's vertical position as a global viewport-height fraction. */
  floatingButtonTop: number;
  /** The key that triggers hover translation. */
  hoverModifier: HoverModifier;
  /** Per-site rules by `location.hostname`; a hostname with no entry follows the default. */
  siteRules: Record<string, SiteRule>;
  /** Page-level regions included in the next page translation run. */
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

/** `always` translates the site's pages on load; `never` turns translation off there. */
export type SiteRule = 'always' | 'never';

/** A site's rule as the popup shows it: `default` when the hostname has no entry. */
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

/** The rule saved for `hostname`, or `default` when it has none. */
export function siteRuleFor(
  settings: Pick<Settings, 'siteRules'>,
  hostname: string,
): SiteRuleChoice {
  return settings.siteRules[hostname] ?? 'default';
}

/** The only settings shape delivered to content scripts. */
export type PageSettings = Omit<Settings, 'apiKey'> & { hasApiKey: boolean };

export function toPageSettings(settings: Settings): PageSettings {
  const { apiKey: _key, ...page } = settings;
  return { ...page, hasApiKey: hasApiKey(settings) };
}

/** The single "has API key" check in trusted contexts. */
export function hasApiKey(settings: Pick<Settings, 'apiKey'>): boolean {
  return settings.apiKey.trim() !== '';
}
