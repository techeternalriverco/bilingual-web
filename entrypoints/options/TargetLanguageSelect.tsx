import { TARGET_LANGUAGES } from '@/utils/languages';
import { messages } from '@/utils/messages';
import { saveSettings } from '@/utils/settings';

export function TargetLanguageSelect({ savedLanguage }: { savedLanguage: string }) {
  return (
    <div>
      <label htmlFor="target-language">{messages.targetLanguageLabel}</label>
      <select
        id="target-language"
        value={savedLanguage}
        onChange={(event) => void saveSettings({ targetLanguage: event.target.value })}
      >
        {TARGET_LANGUAGES.map((language) => (
          <option key={language.code} value={language.code}>
            {language.name} ({language.code})
          </option>
        ))}
      </select>
    </div>
  );
}
