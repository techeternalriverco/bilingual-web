import { messages } from '@/utils/messages';
import { PAGE_REGIONS, type Settings, saveTranslateRegion } from '@/utils/settings';

/** Region choices apply at the start of the next page translation run. */
export function RegionSettings({ savedRegions }: { savedRegions: Settings['translateRegions'] }) {
  return (
    <fieldset aria-describedby="translate-regions-hint">
      <legend>{messages.translateRegionsLabel}</legend>
      {PAGE_REGIONS.map((region) => (
        <div key={region}>
          <input
            id={`translate-region-${region}`}
            type="checkbox"
            checked={savedRegions[region]}
            onChange={(event) => void saveTranslateRegion(region, event.target.checked)}
          />
          <label htmlFor={`translate-region-${region}`}>{messages.translateRegionNames[region]}</label>
        </div>
      ))}
      <p id="translate-regions-hint">{messages.translateRegionsHint}</p>
    </fieldset>
  );
}
