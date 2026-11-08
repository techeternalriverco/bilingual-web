import { useEffect, useState } from 'react';
import { getActiveTabPage, type PageStatus } from '@/utils/messaging';
import { siteRuleFor, type Settings } from '@/utils/settings';
import { SiteRuleSelect } from './SiteRuleSelect';
import { TranslateButton } from './TranslateButton';

/** The controls for the active tab's page, shown once its content script answers (or does not). */
export function ActivePageControls({ siteRules }: { siteRules: Settings['siteRules'] }) {
  const [page, setPage] = useState<PageStatus | 'unavailable'>();

  useEffect(() => {
    getActiveTabPage().then((status) => setPage(status ?? 'unavailable'));
  }, []);

  if (!page) return null;

  return (
    <>
      <TranslateButton page={page} />
      {page !== 'unavailable' && (
        <SiteRuleSelect
          hostname={page.hostname}
          savedRule={siteRuleFor({ siteRules }, page.hostname)}
        />
      )}
    </>
  );
}
