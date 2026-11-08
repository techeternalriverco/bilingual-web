import { useEffect, useState } from 'react';
import { messages } from '@/utils/messages';
import type { PageState } from '@/utils/page-translator';
import { getActiveTabPage, toggleActiveTab } from '@/utils/messaging';

/** `unavailable`: no content script answers in the active tab. */
type ButtonState = PageState | 'unavailable';

/** Translate/restore toggle for the active tab, labeled by the page's current state. */
export function TranslateButton() {
  const [state, setState] = useState<ButtonState>();
  // Disabled while a toggle is in flight, so a second click cannot queue another toggle.
  const [pending, setPending] = useState(false);

  useEffect(() => {
    getActiveTabPage().then((page) => setState(page?.state ?? 'unavailable'));
  }, []);

  if (!state) return null;

  async function toggle() {
    setPending(true);
    setState((await toggleActiveTab()) ?? 'unavailable');
    setPending(false);
  }

  return (
    <>
      <button type="button" disabled={pending || state === 'unavailable'} onClick={toggle}>
        {state === 'translated' ? messages.showOriginal : messages.translatePage}
      </button>
      {state === 'unavailable' && <p>{messages.notAvailableOnPage}</p>}
    </>
  );
}
