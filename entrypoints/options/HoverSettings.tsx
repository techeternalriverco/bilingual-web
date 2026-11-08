import { messages } from '@/utils/messages';
import { HOVER_MODIFIERS, type HoverModifier, saveSettings } from '@/utils/settings';

/** Hover translation on/off and its modifier key; open pages follow the saved settings live. */
export function HoverSettings({
  savedEnabled,
  savedModifier,
}: {
  savedEnabled: boolean;
  savedModifier: HoverModifier;
}) {
  return (
    <div>
      <div className="setting-row">
        <input
          id="hover-enabled"
          aria-describedby="hover-enabled-help"
          type="checkbox"
          checked={savedEnabled}
          onChange={(event) => void saveSettings({ hoverEnabled: event.target.checked })}
        />
        <label htmlFor="hover-enabled">{messages.hoverEnabledLabel}</label>
        <p className="help-text" id="hover-enabled-help">{messages.hoverEnabledHelp}</p>
      </div>
      <div className="setting-row">
        <label htmlFor="hover-modifier">{messages.hoverModifierLabel}</label>
        <select
          id="hover-modifier"
          aria-describedby="hover-modifier-help"
          value={savedModifier}
          onChange={(event) =>
            void saveSettings({ hoverModifier: event.target.value as HoverModifier })
          }
        >
          {HOVER_MODIFIERS.map((modifier) => (
            <option key={modifier} value={modifier}>
              {messages.hoverModifierNames[modifier]}
            </option>
          ))}
        </select>
        <p className="help-text" id="hover-modifier-help">{messages.hoverModifierHelp}</p>
      </div>
    </div>
  );
}
