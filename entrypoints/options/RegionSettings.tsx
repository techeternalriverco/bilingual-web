import { SavedStatus, useSavedStatus } from '@/components/SavedStatus';
import { Switch } from '@/components/Switch';
import { messages } from '@/utils/messages';
import {
  PAGE_REGIONS,
  type PageRegion,
  type Settings,
  saveTranslateRegion,
} from '@/utils/settings';

/** Region choices apply at the start of the next page translation run. */
export function RegionSettings({ savedRegions }: { savedRegions: Settings['translateRegions'] }) {
  return (
    <div>
      <p className="help-text" id="translate-regions-hint">
        {messages.translateRegionsHint}
      </p>
      {PAGE_REGIONS.map((region) => (
        <RegionSetting key={region} region={region} checked={savedRegions[region]} />
      ))}
    </div>
  );
}

function RegionSetting({ region, checked }: { region: PageRegion; checked: boolean }) {
  const status = useSavedStatus();
  return (
    <div className="setting-row">
      <Switch
        id={`translate-region-${region}`}
        label={messages.translateRegionNames[region]}
        help={messages.translateRegionHelp[region]}
        checked={checked}
        onChange={(include) => void status.save(() => saveTranslateRegion(region, include))}
      />
      <SavedStatus state={status.state} />
    </div>
  );
}
