import { messages } from '@/utils/messages';
import { saveSettings } from '@/utils/settings';
import { SavedStatus, useSavedStatus } from './SavedStatus';
import { Switch } from './Switch';

/** Shared live setting for the popup and options page. */
export function FloatingButtonSetting({ savedEnabled }: { savedEnabled: boolean }) {
  const status = useSavedStatus();
  return (
    <div className="setting-row">
      <Switch
        label={messages.floatingButtonLabel}
        help={messages.floatingButtonHelp}
        checked={savedEnabled}
        onChange={(floatingButtonEnabled) =>
          void status.save(() => saveSettings({ floatingButtonEnabled }))
        }
      />
      <SavedStatus state={status.state} />
    </div>
  );
}
