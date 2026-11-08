import { Switch } from '@/components/Switch';
import { messages } from '@/utils/messages';
import { PAGE_REGIONS, type Settings, saveTranslateRegion } from '@/utils/settings';

/** Region choices apply at the start of the next page translation run. */
export function RegionSettings({ savedRegions }: { savedRegions: Settings['translateRegions'] }) {
  return (
    <div>
      <p className="help-text" id="translate-regions-hint">{messages.translateRegionsHint}</p>
      {PAGE_REGIONS.map((region) => (
        <div className="setting-row" key={region}>
          <Switch
            id={`translate-region-${region}`}
            label={messages.translateRegionNames[region]}
            help={messages.translateRegionHelp[region]}
            checked={savedRegions[region]}
            onChange={(checked) => void saveTranslateRegion(region, checked)}
          />
        </div>
      ))}
    </div>
  );
}
