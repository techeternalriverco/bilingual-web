import { PAGE_REGIONS, type PageRegion, type Settings } from './settings-values';

export const REGION_SELECTORS = {
  header: 'header, [role="banner"]',
  footer: 'footer, [role="contentinfo"]',
  navigation: 'nav, [role="navigation"]',
  sidebar: 'aside, [role="complementary"]',
} satisfies Record<PageRegion, string>;

const CONTENT_SELECTOR = 'main, [role="main"], article';

export function isInSkippedPageRegion(
  element: Element,
  regions: Settings['translateRegions'],
): boolean {
  for (let ancestor: Element | null = element; ancestor; ancestor = ancestor.parentElement) {
    if (ancestor.parentElement?.closest(CONTENT_SELECTOR)) continue;
    const current = ancestor;
    if (
      PAGE_REGIONS.some((region) => !regions[region] && current.matches(REGION_SELECTORS[region]))
    ) {
      return true;
    }
  }
  return false;
}
