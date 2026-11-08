import { messages } from '@/utils/messages';
import { DISPLAY_MODES, type DisplayMode, saveSettings } from '@/utils/settings';

/** Bilingual or translation-only; the open page restyles live from the saved setting. */
export function DisplayModeSelect({ savedMode }: { savedMode: DisplayMode }) {
  return (
    <div className="setting-row">
      <label htmlFor="display-mode">{messages.displayModeLabel}</label>
      <select
        id="display-mode"
        value={savedMode}
        onChange={(event) => void saveSettings({ displayMode: event.target.value as DisplayMode })}
      >
        {DISPLAY_MODES.map((mode) => (
          <option key={mode} value={mode}>
            {messages.displayModeNames[mode]}
          </option>
        ))}
      </select>
    </div>
  );
}
