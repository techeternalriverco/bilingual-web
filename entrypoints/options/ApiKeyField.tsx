import { type FormEvent, useState } from 'react';
import { SavedStatus, useSavedStatus } from '@/components/SavedStatus';
import { messages } from '@/utils/messages';
import { saveSettings } from '@/utils/settings';

export function ApiKeyField({ savedKey }: { savedKey: string }) {
  const [draft, setDraft] = useState(savedKey);
  const status = useSavedStatus();

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const apiKey = draft.trim();
    if (await status.save(() => saveSettings({ apiKey }))) setDraft(apiKey);
  }

  return (
    <form className="setting-row" onSubmit={onSubmit}>
      <label htmlFor="api-key">{messages.apiKeyLabel}</label>
      <input
        id="api-key"
        aria-describedby="api-key-help"
        type="password"
        autoComplete="off"
        spellCheck={false}
        value={draft}
        onChange={(event) => {
          setDraft(event.target.value);
          status.clear();
        }}
      />
      <p className="help-text" id="api-key-help">
        {messages.apiKeyHelp}
      </p>
      <p className="help-text">
        {messages.apiKeyStorageNote}{' '}
        <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener noreferrer">
          {messages.manageOpenRouterKeys}
        </a>
      </p>
      <button className="primary-button" type="submit">
        {messages.saveApiKey}
      </button>
      <SavedStatus state={status.state} />
    </form>
  );
}
