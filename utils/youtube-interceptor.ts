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
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  if (url.origin !== location.origin || url.pathname !== '/api/timedtext') return;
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
  const readers = new Set<ReadableStreamDefaultReader<Uint8Array>>();
  function clear() {
    entries.clear();
    for (const reader of readers) void reader.cancel().catch(() => {});
    readers.clear();
  }
  async function readPayload(response: Response) {
    const reader = response.clone().body?.getReader();
    if (!reader) return;
    readers.add(reader);
    try {
      const decoder = new TextDecoder();
      let text = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) return JSON.parse(text + decoder.decode());
        text += decoder.decode(value, { stream: true });
      }
    } finally {
      readers.delete(reader);
      reader.releaseLock();
    }
  }
  let generation = 0;
  const current = watchVideo(signal, () => {
    generation++;
    clear();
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
    try {
      const request = captionRequest(input, current(), generation);
      if (request)
        result
          .then(async (response) => {
            if (!signal.aborted && response.ok && request.generation === generation)
              store(request, await readPayload(response));
          })
          .catch(() => {});
    } catch {
      return result;
    }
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
      try {
        const previous = listeners.get(xhr);
        if (previous) xhr.removeEventListener('load', previous);
        const request = captionRequest(args[1], current(), generation);
        if (request) {
          const load = async () => {
            if (xhr.status < 200 || xhr.status >= 300) return;
            try {
              const value = xhr.response;
              if (xhr.responseType === 'arraybuffer')
                store(request, JSON.parse(new TextDecoder().decode(value)));
              else if (xhr.responseType === 'blob') store(request, JSON.parse(await value.text()));
              else if (xhr.responseType === 'json') store(request, structuredClone(value));
              else if (!xhr.responseType || xhr.responseType === 'text')
                store(request, JSON.parse(value));
            } catch {
              return;
            }
          };
          listeners.set(xhr, load);
          xhr.addEventListener('load', load, { once: true, signal });
        }
      } catch {
        return result;
      }
      return result;
    },
  });
  prototype.open = observeOpen;
  signal.addEventListener('abort', () => {
    if (window.fetch === observe) window.fetch = original;
    if (prototype.open === observeOpen) prototype.open = open;
    clear();
  });
  return {
    current,
    hasPayload: () => entries.size > 0,
    get: (track: Track) => entries.get(key(track)),
  };
}
