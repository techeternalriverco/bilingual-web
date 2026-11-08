import { storage } from '#imports';

/** User settings, stored only in `chrome.storage.local`. See docs/behavior.md. */
export interface Settings {
  apiKey: string;
  model: string;
  /** BCP 47 language code. */
  targetLanguage: string;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  apiKey: '',
  model: 'openai/gpt-6-luna',
  targetLanguage: 'zh-TW',
};

const settingsItem = storage.defineItem<Partial<Settings>>('local:settings', {
  fallback: {},
});

export async function getSettings(): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await settingsItem.getValue()) };
}

export async function saveSettings(changes: Partial<Settings>): Promise<void> {
  await settingsItem.setValue({ ...(await settingsItem.getValue()), ...changes });
}

/** Calls `listener` with the full settings whenever they change. Returns an unsubscribe function. */
export function watchSettings(listener: (settings: Settings) => void): () => void {
  return settingsItem.watch((stored) => {
    listener({ ...DEFAULT_SETTINGS, ...stored });
  });
}

/** The single "has API key" check. Every translate path calls it before any request. */
export function hasApiKey(settings: Pick<Settings, 'apiKey'>): boolean {
  return settings.apiKey.trim() !== '';
}
