import { browser } from 'wxt/browser';
import { messages } from '@/utils/messages';
import { hasApiKey } from '@/utils/settings';
import { useSettings } from '@/utils/useSettings';
import { ActivePageControls } from './ActivePageControls';

const optionsUrl = browser.runtime.getURL('/options.html');

export default function App() {
  const settings = useSettings();
  const version = browser.runtime.getManifest().version;

  return (
    <main className="popup">
      {settings && !hasApiKey(settings) && (
        <p className="notice">
          {messages.noApiKeyPrompt}{' '}
          <a href={optionsUrl} target="_blank" rel="noreferrer">
            {messages.openSettingsLink}
          </a>
        </p>
      )}
      {settings && hasApiKey(settings) && (
        <ActivePageControls settings={settings} />
      )}
      <footer className="popup-footer">
        <a className="settings-link" href={optionsUrl} target="_blank" rel="noreferrer">
          {messages.settingsLink}
        </a>
        <span className="popup-version">{messages.popupVersion(version)}</span>
      </footer>
    </main>
  );
}
