export function videoId() {
  if (
    window.top !== window ||
    location.origin !== 'https://www.youtube.com' ||
    location.pathname !== '/watch'
  )
    return null;
  return new URLSearchParams(location.search).get('v') || null;
}

export function watchVideo(signal: AbortSignal, reset: () => void) {
  let id = videoId();
  function current() {
    const next = videoId();
    if (next !== id) {
      id = next;
      reset();
    }
    return id;
  }
  window.addEventListener(
    'yt-navigate-finish',
    () => {
      id = videoId();
      reset();
    },
    { capture: true, signal },
  );
  window.addEventListener('bilingual-web-youtube-location', current, { signal });
  window.navigation?.addEventListener('currententrychange', current, { signal });
  window.addEventListener('popstate', current, { signal });
  return current;
}

export function relayHistory(signal: AbortSignal) {
  for (const name of ['pushState', 'replaceState'] as const) {
    const previous = history[name];
    const own = Object.hasOwn(history, name);
    const wrapped: typeof previous = function (this: History, ...args) {
      previous.apply(this, args);
      if (!signal.aborted) window.dispatchEvent(new Event('bilingual-web-youtube-location'));
    };
    signal.addEventListener('abort', () => {
      try {
        if (history[name] !== wrapped) return;
        if (own) history[name] = previous;
        else Reflect.deleteProperty(history, name);
      } catch {}
    });
    history[name] = wrapped;
    if (history[name] !== wrapped) throw new Error('History hook not installed');
  }
}
