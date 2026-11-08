import { useEffect, useState } from 'react';
import { getSettings, type Settings, watchSettings } from './settings';

/** Current settings for React pages; `undefined` until the first read finishes. */
export function useSettings(): Settings | undefined {
  const [settings, setSettings] = useState<Settings>();

  useEffect(() => {
    let active = true;
    const unwatch = watchSettings((next) => {
      if (active) setSettings(next);
    });
    getSettings().then((current) => {
      if (active) setSettings((prev) => prev ?? current);
    });
    return () => {
      active = false;
      unwatch();
    };
  }, []);

  return settings;
}
