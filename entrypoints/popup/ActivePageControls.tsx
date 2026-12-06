import { useEffect, useState } from 'react';
import { FloatingButtonSetting } from '@/components/FloatingButtonSetting';
import { messages } from '@/utils/messages';
import { getActiveTabPage, type PageStatus } from '@/utils/messaging';
import { siteRuleFor, type Settings } from '@/utils/settings';
import { DisplayModeSelect } from './DisplayModeSelect';
import { TranslationStyleSelect } from './TranslationStyleSelect';
import { SiteRuleSelect } from './SiteRuleSelect';
import { TranslateButton } from './TranslateButton';

/** The primary page action followed by the popup's saved settings. */
export function ActivePageControls({ settings }: { settings: Settings }) {
  const [page, setPage] = useState<PageStatus | 'unavailable'>();

  useEffect(() => {
    getActiveTabPage().then((status) => setPage(status ?? 'unavailable'));
  }, []);

  return (
    <>
      {page ? <TranslateButton page={page} /> : (
        <button className="primary-button" type="button" disabled>
          {messages.translatePage}
        </button>
      )}
      <DisplayModeSelect savedMode={settings.displayMode} />
      <TranslationStyleSelect savedStyle={settings.translationStyle} />
      <FloatingButtonSetting savedEnabled={settings.floatingButtonEnabled} />
      {page && page !== 'unavailable' && (
        <SiteRuleSelect
          hostname={page.hostname}
          savedRule={siteRuleFor(settings, page.hostname)}
        />
      )}
    </>
  );
}
