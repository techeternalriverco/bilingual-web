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
  let sequence = 0;
  const entries = new Map<string, { order: number; payload: unknown }>();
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
  function store(
    request: NonNullable<ReturnType<typeof captionRequest>>,
    order: number,
    payload: unknown,
  ) {
    if (
      !signal.aborted &&
      request.id === current() &&
      request.generation === generation &&
      order > (entries.get(request.key)?.order ?? 0) &&
      payload &&
      typeof payload === 'object' &&
      'events' in payload &&
      Array.isArray(payload.events)
    ) {
      entries.set(request.key, { order, payload });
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
              store(request, ++sequence, await readPayload(response));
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
  const lastOpen = new WeakMap<XMLHttpRequest, symbol>();
  const observeOpen = new Proxy(open, {
    apply(target, xhr: XMLHttpRequest, args) {
      const previous = lastOpen.get(xhr);
      const result = Reflect.apply(target, xhr, args);
      if (signal.aborted || lastOpen.get(xhr) !== previous) return result;
      lastOpen.set(xhr, Symbol());
      try {
        listeners.get(xhr)?.();
        const request = captionRequest(args[1], current(), generation);
        if (request) {
          const detach = () => {
            xhr.removeEventListener('readystatechange', complete, true);
            xhr.removeEventListener('load', complete, true);
            listeners.delete(xhr);
          };
          const complete = async (event: Event) => {
            if (event.type === 'readystatechange' && xhr.readyState !== 4) return;
            detach();
            if (xhr.status < 200 || xhr.status >= 300) return;
            try {
              const order = ++sequence;
              const value = xhr.response;
              if (xhr.responseType === 'arraybuffer')
                store(request, order, JSON.parse(new TextDecoder().decode(value)));
              else if (xhr.responseType === 'blob')
                store(request, order, JSON.parse(await value.text()));
              else if (xhr.responseType === 'json') store(request, order, structuredClone(value));
              else if (!xhr.responseType || xhr.responseType === 'text')
                store(request, order, JSON.parse(value));
            } catch {
              return;
            }
          };
          listeners.set(xhr, detach);
          xhr.addEventListener('readystatechange', complete, { capture: true, signal });
          xhr.addEventListener('load', complete, { capture: true, signal });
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
    get: (track: Track) => entries.get(key(track))?.payload,
  };
}
