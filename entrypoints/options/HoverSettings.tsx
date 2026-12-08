import { SavedStatus, useSavedStatus } from '@/components/SavedStatus';
import { Switch } from '@/components/Switch';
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
  const enabledStatus = useSavedStatus();
  const modifierStatus = useSavedStatus();
  return (
    <div>
      <div className="setting-row">
        <Switch
          id="hover-enabled"
          label={messages.hoverEnabledLabel}
          help={messages.hoverEnabledHelp}
          checked={savedEnabled}
          onChange={(checked) =>
            void enabledStatus.save(() => saveSettings({ hoverEnabled: checked }))
          }
        />
        <SavedStatus state={enabledStatus.state} />
      </div>
      <div className="setting-row">
        <label htmlFor="hover-modifier">{messages.hoverModifierLabel}</label>
        <select
          id="hover-modifier"
          aria-describedby="hover-modifier-help"
          value={savedModifier}
          onChange={(event) => {
            const hoverModifier = event.target.value as HoverModifier;
            void modifierStatus.save(() => saveSettings({ hoverModifier }));
          }}
        >
          {HOVER_MODIFIERS.map((modifier) => (
            <option key={modifier} value={modifier}>
              {messages.hoverModifierNames[modifier]}
            </option>
          ))}
        </select>
        <SavedStatus state={modifierStatus.state} />
        <p className="help-text" id="hover-modifier-help">
          {messages.hoverModifierHelp}
        </p>
      </div>
    </div>
  );
}
