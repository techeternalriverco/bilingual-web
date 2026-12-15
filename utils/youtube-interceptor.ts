import { watchVideo } from './youtube-navigation';
export interface Track {
  kind: 'manual' | 'asr';
  languageCode: string;
}

function key(track: Track) {
  return `${track.kind}:${track.languageCode.toLowerCase()}`;
}

function captionRequest(input: RequestInfo | URL, id: string | null, generation: number) {
  if (!id) return;
  const url = URL.parse(input instanceof Request ? input.url : String(input), location.href);
  if (url?.origin !== location.origin || url.pathname !== '/api/timedtext') return;
  const params = url.searchParams;
  const languageCode = params.get('lang') ?? '';
  if (params.get('v') !== id || params.has('tlang') || !/^en(?:-.+)?$/i.test(languageCode)) return;
  return {
    id,
    generation,
    key: key({
      languageCode,
      kind: params.get('kind')?.toLowerCase() === 'asr' ? 'asr' : 'manual',
    }),
  };
}

export function interceptCaptions(
  signal: AbortSignal,
  onChange?: () => void,
  onReset?: () => void,
) {
  const entries = new Map<string, unknown>();
  let generation = 0;
  const current = watchVideo(signal, () => {
    generation++;
    entries.clear();
    onReset?.();
  });
  function store(request: NonNullable<ReturnType<typeof captionRequest>>, payload: unknown) {
    if (
      !signal.aborted &&
      request.id === current() &&
      request.generation === generation &&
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
    if (signal.aborted) return result;
    const request = captionRequest(input, current(), generation);
    if (request)
      result
        .then(async (response) => {
          if (!signal.aborted && response.ok && request.generation === generation)
            store(request, await response.clone().json());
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
      if (signal.aborted) return result;
      const previous = listeners.get(xhr);
      if (previous) xhr.removeEventListener('load', previous);
      const request = captionRequest(args[1], current(), generation);
      if (request) {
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
  return {
    current,
    hasPayload: () => entries.size > 0,
    get: (track: Track) => entries.get(key(track)),
  };
}
