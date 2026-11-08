import { useEffect, useState } from 'react';
import { messages } from '@/utils/messages';
import type { PageState } from '@/utils/page-translator';
import { getActiveTabState, toggleActiveTab } from '@/utils/runtime-messages';

/** `unavailable`: no content script answers in the active tab. */
type ButtonState = PageState | 'unavailable';

/** Translate/restore toggle for the active tab, labeled by the page's current state. */
export function TranslateButton() {
  const [state, setState] = useState<ButtonState>();

  useEffect(() => {
    getActiveTabState().then((pageState) => setState(pageState ?? 'unavailable'));
  }, []);

  if (!state) return null;

  async function toggle() {
    setState((await toggleActiveTab()) ?? 'unavailable');
  }

  return (
    <>
      <button type="button" disabled={state === 'unavailable'} onClick={toggle}>
        {state === 'translated' ? messages.showOriginal : messages.translatePage}
      </button>
      {state === 'unavailable' && <p>{messages.notAvailableOnPage}</p>}
    </>
  );
}
