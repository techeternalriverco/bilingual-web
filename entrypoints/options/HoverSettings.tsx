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
      <div>
        <input
          id="hover-enabled"
          type="checkbox"
          checked={savedEnabled}
          onChange={(event) => void saveSettings({ hoverEnabled: event.target.checked })}
        />
        <label htmlFor="hover-enabled">{messages.hoverEnabledLabel}</label>
      </div>
      <div>
        <label htmlFor="hover-modifier">{messages.hoverModifierLabel}</label>
        <select
          id="hover-modifier"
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
      </div>
    </div>
  );
}
