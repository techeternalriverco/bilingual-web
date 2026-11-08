import { messages } from '@/utils/messages';
import { PAGE_REGIONS, type Settings, saveTranslateRegion } from '@/utils/settings';

/** Region choices apply at the start of the next page translation run. */
export function RegionSettings({ savedRegions }: { savedRegions: Settings['translateRegions'] }) {
  return (
    <div>
      <p className="help-text" id="translate-regions-hint">{messages.translateRegionsHint}</p>
      {PAGE_REGIONS.map((region) => (
        <div className="setting-row" key={region}>
          <input
            id={`translate-region-${region}`}
            type="checkbox"
            aria-describedby={`translate-region-${region}-help`}
            checked={savedRegions[region]}
            onChange={(event) => void saveTranslateRegion(region, event.target.checked)}
          />
          <label htmlFor={`translate-region-${region}`}>{messages.translateRegionNames[region]}</label>
          <p className="help-text" id={`translate-region-${region}-help`}>{messages.translateRegionHelp[region]}</p>
        </div>
      ))}
    </div>
  );
}
