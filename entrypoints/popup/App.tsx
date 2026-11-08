import { browser } from 'wxt/browser';
import { messages } from '@/utils/messages';
import { hasApiKey } from '@/utils/settings';
import { useSettings } from '@/utils/useSettings';
import { DisplayModeSelect } from './DisplayModeSelect';
import { TranslateButton } from './TranslateButton';

const optionsUrl = browser.runtime.getURL('/options.html');

export default function App() {
  const settings = useSettings();

  return (
    <main>
      {settings && !hasApiKey(settings) && (
        <p>
          {messages.noApiKeyPrompt}{' '}
          <a href={optionsUrl} target="_blank" rel="noreferrer">
            {messages.openSettingsLink}
          </a>
        </p>
      )}
      {settings && hasApiKey(settings) && (
        <>
          <TranslateButton />
          <DisplayModeSelect savedMode={settings.displayMode} />
        </>
      )}
      <a href={optionsUrl} target="_blank" rel="noreferrer">
        {messages.settingsLink}
      </a>
    </main>
  );
}
