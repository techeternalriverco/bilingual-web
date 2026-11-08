import { storage } from '#imports';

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
  /** The key that triggers hover translation. */
  hoverModifier: HoverModifier;
  /** Per-site rules by `location.hostname`; a hostname with no entry follows the default. */
  siteRules: Record<string, SiteRule>;
}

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
  hoverModifier: 'shift',
  siteRules: {},
};

const settingsItem = storage.defineItem<Partial<Settings>>('local:settings', {
  fallback: {},
});

function withDefaults(stored: Partial<Settings>): Settings {
  return { ...DEFAULT_SETTINGS, ...stored };
}

export async function getSettings(): Promise<Settings> {
  return withDefaults(await settingsItem.getValue());
}

// Saves are read-modify-write, so they run one at a time to keep overlapping changes.
let pendingSave: Promise<void> = Promise.resolve();

function updateStored(update: (stored: Partial<Settings>) => Partial<Settings>): Promise<void> {
  const save = pendingSave.then(async () => {
    await settingsItem.setValue(update(await settingsItem.getValue()));
  });
  pendingSave = save.catch(() => {});
  return save;
}

export function saveSettings(changes: Partial<Settings>): Promise<void> {
  return updateStored((stored) => ({ ...stored, ...changes }));
}

/** Saves `hostname`'s site rule, keeping the other hostnames'; `default` removes its entry. */
export function saveSiteRule(hostname: string, choice: SiteRuleChoice): Promise<void> {
  return updateStored((stored) => {
    const { [hostname]: _previous, ...others } = stored.siteRules ?? {};
    return { ...stored, siteRules: choice === 'default' ? others : { ...others, [hostname]: choice } };
  });
}

/** Calls `listener` with the full settings whenever they change. Returns an unsubscribe function. */
export function watchSettings(listener: (settings: Settings) => void): () => void {
  return settingsItem.watch((stored) => {
    listener(withDefaults(stored));
  });
}

/** The rule saved for `hostname`, or `default` when it has none. */
export function siteRuleFor(settings: Pick<Settings, 'siteRules'>, hostname: string): SiteRuleChoice {
  return settings.siteRules[hostname] ?? 'default';
}

/** The single "has API key" check. Every translate path calls it before any request. */
export function hasApiKey(settings: Pick<Settings, 'apiKey'>): boolean {
  return settings.apiKey.trim() !== '';
}
