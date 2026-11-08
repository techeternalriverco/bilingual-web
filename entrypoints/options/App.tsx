import { messages } from '@/utils/messages';
import { useSettings } from '@/utils/useSettings';
import { ApiKeyField } from './ApiKeyField';

export default function App() {
  const settings = useSettings();

  return (
    <main>
      <h1>{messages.optionsTitle}</h1>
      {settings && <ApiKeyField savedKey={settings.apiKey} />}
    </main>
  );
}
