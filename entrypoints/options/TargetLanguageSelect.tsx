import { SavedStatus, useSavedStatus } from '@/components/SavedStatus';
import { TARGET_LANGUAGES } from '@/utils/languages';
import { messages } from '@/utils/messages';
import { saveSettings } from '@/utils/settings';

export function TargetLanguageSelect({ savedLanguage }: { savedLanguage: string }) {
  const status = useSavedStatus();
  return (
    <div className="setting-row">
      <label htmlFor="target-language">{messages.targetLanguageLabel}</label>
      <select
        id="target-language"
        aria-describedby="target-language-help"
        value={savedLanguage}
        onChange={(event) => {
          const targetLanguage = event.target.value;
          void status.save(() => saveSettings({ targetLanguage }));
        }}
      >
        {TARGET_LANGUAGES.map((code) => (
          <option key={code} value={code}>
            {messages.languageNames[code]} ({code})
          </option>
        ))}
      </select>
      <SavedStatus state={status.state} />
      <p className="help-text" id="target-language-help">
        {messages.targetLanguageHelp}
      </p>
    </div>
  );
}
