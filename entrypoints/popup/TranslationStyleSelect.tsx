import { SavedStatus, useSavedStatus } from '@/components/SavedStatus';
import { messages } from '@/utils/messages';
import { saveSettings, TRANSLATION_STYLES, type TranslationStyle } from '@/utils/settings';

/** None, grey text, or dashed underline; the open page restyles live from the saved setting. */
export function TranslationStyleSelect({ savedStyle }: { savedStyle: TranslationStyle }) {
  const feedback = useSavedStatus();
  return (
    <div className="setting-row">
      <label htmlFor="translation-style">{messages.translationStyleLabel}</label>
      <select
        id="translation-style"
        value={savedStyle}
        onChange={(event) =>
          void feedback.save(() =>
            saveSettings({ translationStyle: event.target.value as TranslationStyle }),
          )
        }
      >
        {TRANSLATION_STYLES.map((style) => (
          <option key={style} value={style}>
            {messages.translationStyleNames[style]}
          </option>
        ))}
      </select>
      <SavedStatus state={feedback.state} />
    </div>
  );
}
