import { storage } from '#imports';
import {
  DEFAULT_SETTINGS,
  type PageRegion,
  type Settings,
  type SiteRuleChoice,
} from './settings-values';

export * from './settings-values';

const settingsItem = storage.defineItem<Partial<Settings>>('local:settings', {
  fallback: {},
});

function withDefaults(stored: Partial<Settings>): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    translateRegions: { ...DEFAULT_SETTINGS.translateRegions, ...stored.translateRegions },
  };
}

export async function getSettings(): Promise<Settings> {
  return withDefaults(await settingsItem.getValue());
}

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

export function saveTranslateRegion(region: PageRegion, include: boolean): Promise<void> {
  return updateStored((stored) => ({
    ...stored,
    translateRegions: {
      ...DEFAULT_SETTINGS.translateRegions,
      ...stored.translateRegions,
      [region]: include,
    },
  }));
}

export function saveSiteRule(hostname: string, choice: SiteRuleChoice): Promise<void> {
  return updateStored((stored) => {
    const { [hostname]: _previous, ...others } = stored.siteRules ?? {};
    return {
      ...stored,
      siteRules: choice === 'default' ? others : { ...others, [hostname]: choice },
    };
  });
}

export function watchSettings(listener: (settings: Settings) => void): () => void {
  return settingsItem.watch((stored) => {
    listener(withDefaults(stored));
  });
}
