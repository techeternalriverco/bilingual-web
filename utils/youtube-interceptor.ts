export interface Track {
  kind: 'manual' | 'asr';
  languageCode: string;
}

function key(track: Track) {
  return `${track.kind}:${track.languageCode.toLowerCase()}`;
}

export function videoId() {
  if (
    window.top !== window ||
    location.origin !== 'https://www.youtube.com' ||
    location.pathname !== '/watch'
  )
    return null;
  return new URLSearchParams(location.search).get('v') || null;
}

function captionRequest(input: RequestInfo | URL) {
  const id = videoId();
  if (!id) return;
  const url = URL.parse(input instanceof Request ? input.url : String(input), location.href);
  if (url?.origin !== location.origin || url.pathname !== '/api/timedtext') return;
  const params = url.searchParams;
  const languageCode = params.get('lang') ?? '';
  if (params.get('v') !== id || params.has('tlang') || !/^en(?:-.+)?$/i.test(languageCode)) return;
  return {
    id,
    key: key({
      languageCode,
      kind: params.get('kind')?.toLowerCase() === 'asr' ? 'asr' : 'manual',
    }),
  };
}

export function interceptCaptions(signal: AbortSignal, onChange?: () => void) {
  const entries = new Map<string, unknown>();
  function store(request: NonNullable<ReturnType<typeof captionRequest>>, payload: unknown) {
    if (
      !signal.aborted &&
      request.id === videoId() &&
      payload &&
      typeof payload === 'object' &&
      'events' in payload &&
      Array.isArray(payload.events)
    ) {
      entries.set(request.key, payload);
      onChange?.();
    }
  }
  const original = window.fetch;
  const observe: typeof fetch = (input, init) => {
    const result = original(input, init);
    const request = captionRequest(input);
    if (request)
      result
        .then(async (response) => {
          if (response.ok) store(request, await response.clone().json());
        })
        .catch(() => {});
    return result;
  };
  window.fetch = observe;
  const prototype = XMLHttpRequest.prototype;
  const open = prototype.open;
  const listeners = new WeakMap<XMLHttpRequest, () => void>();
  const observeOpen = new Proxy(open, {
    apply(target, xhr: XMLHttpRequest, args) {
      const result = Reflect.apply(target, xhr, args);
      const previous = listeners.get(xhr);
      if (previous) xhr.removeEventListener('load', previous);
      const request = captionRequest(args[1]);
      if (request && !signal.aborted) {
        const load = () => {
          if (xhr.status < 200 || xhr.status >= 300) return;
          try {
            const value = xhr.response;
            store(request, typeof value === 'string' ? JSON.parse(value) : structuredClone(value));
          } catch {
            return;
          }
        };
        listeners.set(xhr, load);
        xhr.addEventListener('load', load, { once: true, signal });
      }
      return result;
    },
  });
  prototype.open = observeOpen;
  signal.addEventListener('abort', () => {
    if (window.fetch === observe) window.fetch = original;
    if (prototype.open === observeOpen) prototype.open = open;
    entries.clear();
  });
  return { hasPayload: () => entries.size > 0, get: (track: Track) => entries.get(key(track)) };
}
