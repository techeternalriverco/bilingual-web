import { type FormEvent, useState } from 'react';
import { messages } from '@/utils/messages';
import { saveSettings } from '@/utils/settings';

export function ApiKeyField({ savedKey }: { savedKey: string }) {
  const [draft, setDraft] = useState(savedKey);
  const [saved, setSaved] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const apiKey = draft.trim();
    await saveSettings({ apiKey });
    setDraft(apiKey);
    setSaved(true);
  }

  return (
    <form onSubmit={onSubmit}>
      <label htmlFor="api-key">{messages.apiKeyLabel}</label>
      <input
        id="api-key"
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          setSaved(false);
        }}
      />
      <p>
        {messages.apiKeyStorageNote}{' '}
        <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener noreferrer">
          {messages.manageOpenRouterKeys}
        </a>
      </p>
      <button type="submit">{messages.saveApiKey}</button>
      {saved && <span role="status">{messages.saved}</span>}
    </form>
  );
}
