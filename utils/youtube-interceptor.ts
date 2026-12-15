import { watchVideo } from './youtube-navigation';
export interface Track {
  kind: 'manual' | 'asr';
  languageCode: string;
}

function key(track: Track) {
  return `${track.kind}:${track.languageCode.toLowerCase()}`;
}

function captionRequest({ url, id, generation }: { url: URL; id: string; generation: number }) {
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
  function snapshot(input: RequestInfo | URL) {
    if (signal.aborted) return;
    try {
      const id = current();
      if (!id) return;
      const href = input instanceof Request ? input.url : String(input);
      return { url: new URL(href, location.href), id, generation };
    } catch {
      return;
    }
  }
  const original = window.fetch;
  const observe: typeof fetch = (input, init) => {
    const before = snapshot(input);
    const result = original(input, init);
    if (signal.aborted || !before || before.generation !== generation) return result;
    try {
      const request = captionRequest(before);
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
  signal.addEventListener('abort', clear);
  signal.addEventListener('abort', () => {
    try {
      if (window.fetch === observe) window.fetch = original;
    } catch {}
  });
  window.fetch = observe;
  if (window.fetch !== observe) throw new Error('Fetch hook not installed');
  const prototype = XMLHttpRequest.prototype;
  const open = prototype.open;
  const listeners = new WeakMap<XMLHttpRequest, () => void>();
  const lastOpen = new WeakMap<XMLHttpRequest, symbol>();
  const observeOpen = new Proxy(open, {
    apply(target, xhr: XMLHttpRequest, args) {
      const before = snapshot(args[1]);
      if (signal.aborted) return Reflect.apply(target, xhr, args);
      const previous = lastOpen.get(xhr);
      const token = Symbol();
      lastOpen.set(xhr, token);
      let result: ReturnType<typeof open>;
      try {
        result = Reflect.apply(target, xhr, args);
      } catch (error) {
        if (lastOpen.get(xhr) === token) {
          if (previous) lastOpen.set(xhr, previous);
          else lastOpen.delete(xhr);
        }
        throw error;
      }
      if (signal.aborted || lastOpen.get(xhr) !== token) return result;
      try {
        listeners.get(xhr)?.();
        if (!before || before.generation !== generation) return result;
        const request = captionRequest(before);
        if (request) {
          const detach = () => {
            xhr.removeEventListener('readystatechange', complete, true);
            xhr.removeEventListener('load', complete, true);
            listeners.delete(xhr);
          };
          const complete = async () => {
            if (lastOpen.get(xhr) !== token || xhr.readyState !== 4) return;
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
          if (xhr.readyState === 4) {
            void complete();
            return result;
          }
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
  signal.addEventListener('abort', () => {
    try {
      if (prototype.open === observeOpen) prototype.open = open;
    } catch {}
  });
  prototype.open = observeOpen;
  if (prototype.open !== observeOpen) throw new Error('XHR hook not installed');
  return {
    current,
    hasPayload: () => entries.size > 0,
    get: (track: Track) => entries.get(key(track))?.payload,
  };
}
