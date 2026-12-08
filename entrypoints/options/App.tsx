import { FloatingButtonSetting } from '@/components/FloatingButtonSetting';
import { messages } from '@/utils/messages';
import { useSettings } from '@/utils/useSettings';
import { ApiKeyField } from './ApiKeyField';
import { HoverSettings } from './HoverSettings';
import { ModelPicker } from './ModelPicker';
import { RegionSettings } from './RegionSettings';
import { TargetLanguageSelect } from './TargetLanguageSelect';

export default function App() {
  const settings = useSettings();

  return (
    <main className="settings-page">
      <h1>{messages.optionsTitle}</h1>
      {settings && (
        <>
          <section className="card" aria-labelledby="account-title">
            <h2 id="account-title">{messages.accountCardTitle}</h2>
            <ApiKeyField savedKey={settings.apiKey} />
            <ModelPicker savedModel={settings.model} />
          </section>
          <section className="card" aria-labelledby="translation-title">
            <h2 id="translation-title">{messages.translationCardTitle}</h2>
            <TargetLanguageSelect savedLanguage={settings.targetLanguage} />
          </section>
          <section
            className="card"
            aria-labelledby="regions-title"
            aria-describedby="translate-regions-hint"
          >
            <h2 id="regions-title">{messages.regionsCardTitle}</h2>
            <RegionSettings savedRegions={settings.translateRegions} />
          </section>
          <section className="card" aria-labelledby="hover-title">
            <h2 id="hover-title">{messages.hoverEnabledLabel}</h2>
            <HoverSettings
              savedEnabled={settings.hoverEnabled}
              savedModifier={settings.hoverModifier}
            />
          </section>
          <section className="card" aria-labelledby="floating-button-title">
            <h2 id="floating-button-title">{messages.floatingButtonCardTitle}</h2>
            <FloatingButtonSetting savedEnabled={settings.floatingButtonEnabled} />
          </section>
        </>
      )}
    </main>
  );
}
