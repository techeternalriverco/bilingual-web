import { useState } from 'react';
import { messages } from '@/utils/messages';
import type { PageStatus } from '@/utils/messaging';
import { toggleActiveTab } from '@/utils/messaging';
import type { PageState } from '@/utils/page-translator';

/** `unavailable`: no content script answers in the active tab. */
type ButtonState = PageState | 'unavailable';

/**
 * Translate/restore toggle for the active tab, labeled by the page's current state. Disabled on a
 * page whose content script runs under the `never` site rule.
 */
export function TranslateButton({ page }: { page: PageStatus | 'unavailable' }) {
  const [state, setState] = useState<ButtonState>(page === 'unavailable' ? page : page.state);
  // Disabled while a toggle is in flight, so a second click cannot queue another toggle.
  const [pending, setPending] = useState(false);
  const offForSite = page !== 'unavailable' && page.siteRule === 'never';

  async function toggle() {
    setPending(true);
    setState((await toggleActiveTab()) ?? 'unavailable');
    setPending(false);
  }

  return (
    <>
      <button
        className="primary-button"
        type="button"
        disabled={pending || state === 'unavailable' || offForSite}
        onClick={toggle}
      >
        {state === 'translated' ? messages.showOriginal : messages.translatePage}
      </button>
      {state === 'unavailable' && <p className="notice">{messages.notAvailableOnPage}</p>}
      {offForSite && <p className="notice">{messages.translationOffForSite}</p>}
    </>
  );
}
