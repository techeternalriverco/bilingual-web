import { useEffect, useRef, useState } from 'react';
import { messages } from '@/utils/messages';

type SaveState = 'idle' | 'saved' | 'error';

/** Shared inline live region; keep it mounted so updates are announced. */
export function SavedStatus({ state }: { state: SaveState }) {
  return (
    <span className="saved-status" role="status" aria-live="polite" data-state={state}>
      {state === 'saved' ? messages.saved : state === 'error' ? messages.saveFailed : ''}
    </span>
  );
}

/** Each control owns its feedback independently of storage change notifications. */
export function useSavedStatus() {
  const [state, setState] = useState<SaveState>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const revision = useRef(0);

  useEffect(
    () => () => {
      revision.current++;
      clearTimeout(timer.current);
    },
    [],
  );

  function clear() {
    revision.current++;
    clearTimeout(timer.current);
    setState('idle');
  }

  async function save(operation: () => Promise<void>): Promise<boolean> {
    clear();
    const attempt = revision.current;
    try {
      await operation();
      if (attempt !== revision.current) return false;
      setState('saved');
      timer.current = setTimeout(() => setState('idle'), 2000);
      return true;
    } catch {
      if (attempt !== revision.current) return false;
      setState('error');
      return false;
    }
  }

  return { state, save, clear };
}
