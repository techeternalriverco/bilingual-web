import { messages } from '@/utils/messages';
import { useSettings } from '@/utils/useSettings';
import { ApiKeyField } from './ApiKeyField';
import { HoverSettings } from './HoverSettings';
import { RegionSettings } from './RegionSettings';
import { ModelPicker } from './ModelPicker';
import { TargetLanguageSelect } from './TargetLanguageSelect';

export default function App() {
  const settings = useSettings();

  return (
    <main>
      <h1>{messages.optionsTitle}</h1>
      {settings && (
        <>
          <ApiKeyField savedKey={settings.apiKey} />
          <ModelPicker savedModel={settings.model} />
          <TargetLanguageSelect savedLanguage={settings.targetLanguage} />
          <RegionSettings savedRegions={settings.translateRegions} />
          <HoverSettings
            savedEnabled={settings.hoverEnabled}
            savedModifier={settings.hoverModifier}
          />
        </>
      )}
    </main>
  );
}
