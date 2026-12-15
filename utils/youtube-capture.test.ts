import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { createCaptionController } from './youtube-controller';
import { interceptCaptions } from './youtube-interceptor';
import { startPlayerBridge } from './youtube-player';

const url = '/api/timedtext?v=A&lang=en';
const payload = { events: [{ tStartMs: 10, dDurationMs: 200, segs: [{ utf8: 'Hello' }] }] };
const manual = { kind: 'manual', languageCode: 'EN' } as const;
const network = vi.fn(async () => Response.json(payload));
let lifetime: AbortController;
beforeEach(() => {
  lifetime = new AbortController();
  vi.stubGlobal('location', new URL('https://www.youtube.com/watch?v=A'));
  vi.stubGlobal('fetch', network.mockClear());
});
afterEach(() => {
  lifetime.abort();
  document.body.replaceChildren();
});

it('captures a player fetch without consuming its body or making other requests', async () => {
  const messages = vi.spyOn(fakeBrowser.runtime, 'sendMessage');
  const buffer = interceptCaptions(lifetime.signal);
  expect(await (await fetch(url)).json()).toEqual(payload);
  await vi.waitFor(() => expect(buffer.get(manual)).toEqual(payload));
  expect(network).toHaveBeenCalledTimes(1);
  expect(messages).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'translateBatch' }));
  lifetime.abort();
  expect(buffer.hasPayload()).toBe(false);
  expect(buffer.get(manual)).toBeUndefined();
});

it('rejects invalid, translated, foreign, off-video and unsupported responses and separates English variants', async () => {
  const buffer = interceptCaptions(lifetime.signal);
  for (const input of [
    `${url}&tlang=de`,
    url.replace('en', 'ja'),
    url.replace('A', 'B'),
    url.replace('timedtext', 'other'),
  ])
    await fetch(input);
  for (const response of [
    new Response(''),
    new Response('{'),
    Response.json({}),
    Response.json(payload, { status: 403 }),
  ]) {
    network.mockResolvedValueOnce(response);
    await fetch(url);
  }
  await fetch(`${url}-US`);
  await fetch(`${url}&kind=ASR`);
  await vi.waitFor(() => expect(buffer.get({ kind: 'asr', languageCode: 'en' })).toEqual(payload));
  expect(buffer.get({ ...manual, languageCode: 'en-us' })).toEqual(payload);
  expect(buffer.get(manual)).toBeUndefined();
  location.href = 'https://www.youtube.com/shorts/A';
  await fetch(url);
  expect(buffer.get(manual)).toBeUndefined();
});

it('observes XHR without replacing the player load handler', () => {
  const messages = vi.spyOn(fakeBrowser.runtime, 'sendMessage');
  vi.stubGlobal('XMLHttpRequest', CaptionXHR);
  const buffer = interceptCaptions(lifetime.signal);
  const xhr = new CaptionXHR();
  xhr.responseType = 'text';
  xhr.response = JSON.stringify(payload);
  xhr.open('GET', url);
  const onLoad = vi.fn();
  xhr.addEventListener('load', onLoad);
  xhr.readyState = 4;
  xhr.dispatchEvent(new Event('load'));
  expect(onLoad).toHaveBeenCalledOnce();
  expect(xhr.response).toBe(JSON.stringify(payload));
  expect(buffer.get(manual)).toEqual(payload);
  expect(messages).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'translateBatch' }));
  expect(network).not.toHaveBeenCalled();
});

const source = 'bilingual-web-youtube-captions';
function setupPlayer(tracks: object[]) {
  vi.spyOn(window, 'postMessage').mockImplementation((data, origin) => {
    if (origin === location.origin)
      queueMicrotask(() =>
        window.dispatchEvent(
          new MessageEvent('message', { data, origin: location.origin, source: window }),
        ),
      );
  });
  const player = Object.assign(document.createElement('div'), {
    id: 'movie_player',
    getPlayerResponse: () => ({
      videoDetails: { videoId: 'A' },
      captions: { playerCaptionsTracklistRenderer: { captionTracks: tracks } },
    }),
    setOption: vi.fn(),
  });
  document.body.append(player);
  startPlayerBridge(lifetime);
  return player;
}
const ready = {
  status: 'ready',
  videoId: 'A',
  track: manual,
  cues: [{ startMs: 10, endMs: 210, text: 'Hello' }],
};
it('reads pre-idle captions without driving the player and reports parsed state over the page channel', async () => {
  const player = setupPlayer([{ languageCode: 'en', kind: 'asr' }, manual]);
  await fetch(url);
  await fetch(`${url}&kind=asr`);
  const controller = createCaptionController(lifetime.signal);
  await vi.waitFor(async () =>
    expect(await controller.getCaptionState()).toEqual({
      videoId: 'A',
      hasBufferedPayload: true,
      track: null,
      cues: [],
    }),
  );
  expect(await controller.requestEnglishCaptions()).toEqual(ready);
  window.postMessage(
    { source, kind: 'request', requestId: 'test', action: 'getCaptionState' },
    location.origin,
  );
  await vi.waitFor(() =>
    expect(window.postMessage).toHaveBeenCalledWith(
      {
        source,
        kind: 'response',
        requestId: 'test',
        action: 'getCaptionState',
        result: { videoId: 'A', hasBufferedPayload: true, track: manual, cues: ready.cues },
      },
      location.origin,
    ),
  );
  expect(player.setOption).not.toHaveBeenCalled();
  expect(network).toHaveBeenCalledTimes(2);
});

it('drives the exact English player track instead of reusing regional or ASR payloads', async () => {
  const player = setupPlayer([{ languageCode: 'en-US' }, manual]);
  await fetch(`${url}-US`);
  await fetch(`${url}&kind=asr`);
  player.setOption.mockImplementation(() => fetch(url));
  createCaptionController(lifetime.signal);
  window.postMessage(
    { source, kind: 'request', requestId: 'load', action: 'requestEnglishCaptions' },
    location.origin,
  );
  await vi.waitFor(() =>
    expect(window.postMessage).toHaveBeenCalledWith(
      {
        source,
        kind: 'response',
        requestId: 'load',
        action: 'requestEnglishCaptions',
        result: ready,
      },
      location.origin,
    ),
  );
  expect(player.setOption).toHaveBeenCalledWith('captions', 'track', manual);
  expect(network).toHaveBeenCalledTimes(3);
});

it('distinguishes a silent player timeout from missing bridge, stale player, non-English and Shorts', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    const controller = createCaptionController(lifetime.signal);
    const missing = controller.requestEnglishCaptions();
    await vi.advanceTimersByTimeAsync(10000);
    expect(await missing).toEqual({
      status: 'unavailable',
      videoId: 'A',
      reason: 'player-unavailable',
    });
    const tracks = [{ languageCode: 'ja' }];
    const player = setupPlayer(tracks);
    expect(await controller.requestEnglishCaptions()).toMatchObject({ reason: 'no-english-track' });
    tracks.push(manual);
    const waiting = controller.requestEnglishCaptions();
    await vi.advanceTimersByTimeAsync(10000);
    expect(await waiting).toMatchObject({ reason: 'timeout' });
    player.remove();
    expect(await controller.requestEnglishCaptions()).toMatchObject({
      reason: 'player-unavailable',
    });
    location.href = 'https://www.youtube.com/shorts/A';
    expect(await controller.requestEnglishCaptions()).toEqual({
      status: 'unavailable',
      videoId: null,
      reason: 'unsupported-page',
    });
  } finally {
    vi.useRealTimers();
  }
});

it('loads ASR from the player track list when no player response is exposed', async () => {
  const asr = { kind: 'asr', languageCode: 'en' };
  const player = setupPlayer([]);
  Object.assign(player, {
    getPlayerResponse: undefined,
    getOption: () => [asr],
    getVideoData: () => ({ video_id: 'A' }),
  });
  player.setOption.mockImplementation(() => fetch(`${url}&kind=asr`));
  const controller = createCaptionController(lifetime.signal);
  expect(await controller.requestEnglishCaptions()).toEqual({ ...ready, track: asr });
  expect(network).toHaveBeenCalledOnce();
});

const empty = { hasBufferedPayload: false, track: null, cues: [] };
it('drops raw and parsed captions across SPA changes, including late fetches after returning to A', async () => {
  setupPlayer([manual]);
  const controller = createCaptionController(lifetime.signal);
  await fetch(url);
  await vi.waitFor(async () =>
    expect((await controller.getCaptionState()).hasBufferedPayload).toBe(true),
  );
  expect(await controller.requestEnglishCaptions()).toEqual(ready);
  const late = Promise.withResolvers<Response>();
  network.mockReturnValueOnce(late.promise);
  const old = fetch(url);
  location.href = 'https://www.youtube.com/watch?v=B';
  document.dispatchEvent(new Event('yt-navigate-finish'));
  expect(await controller.getCaptionState()).toEqual({ videoId: 'B', ...empty });
  location.href = 'https://www.youtube.com/shorts/B';
  window.dispatchEvent(new PopStateEvent('popstate'));
  expect(await controller.getCaptionState()).toEqual({ videoId: null, ...empty });
  location.href = 'https://www.youtube.com/watch?v=A';
  window.dispatchEvent(new PopStateEvent('popstate'));
  late.resolve(Response.json(payload));
  await old;
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(await controller.getCaptionState()).toEqual({ videoId: 'A', ...empty });
});

it('aborts pending selection immediately on History API navigation even with no YouTube event', async () => {
  vi.spyOn(history, 'pushState').mockImplementation((_state, _title, path) => {
    location.href = new URL(String(path), location.href).href;
  });
  const player = setupPlayer([manual]);
  const controller = createCaptionController(lifetime.signal);
  const requested = controller.requestEnglishCaptions();
  await vi.waitFor(() => expect(player.setOption).toHaveBeenCalledOnce());
  history.pushState({}, '', '/watch?v=B');
  const aborted = await Promise.race([
    requested,
    new Promise((resolve) => setTimeout(resolve, 50)),
  ]);
  expect(aborted).toEqual({ status: 'unavailable', videoId: 'A', reason: 'aborted' });
});

it('tears down both worlds when only the isolated script aborts; reinjection requires reload', async () => {
  const open = XMLHttpRequest.prototype.open;
  const push = history.pushState;
  const tracks = [{ languageCode: 'en-US' }];
  const player = setupPlayer(tracks);
  const isolated = new AbortController();
  const controller = createCaptionController(isolated.signal);
  await fetch(`${url}-US`);
  await vi.waitFor(async () =>
    expect((await controller.getCaptionState()).hasBufferedPayload).toBe(true),
  );
  expect(await controller.requestEnglishCaptions()).toMatchObject({
    status: 'ready',
    cues: ready.cues,
  });
  expect(await controller.getCaptionState()).toMatchObject({
    hasBufferedPayload: true,
    cues: ready.cues,
    track: { languageCode: 'en-US' },
  });
  tracks.push(manual);
  const request = controller.requestEnglishCaptions();
  await vi.waitFor(() => expect(player.setOption).toHaveBeenCalledOnce());
  isolated.abort();
  await Promise.resolve();
  expect(fetch).toBe(network);
  expect(XMLHttpRequest.prototype.open).toBe(open);
  expect(history.pushState).toBe(push);
  expect(await request).toEqual({ status: 'unavailable', videoId: 'A', reason: 'aborted' });
  expect(await controller.getCaptionState()).toEqual({ videoId: 'A', ...empty });
  const publicRequest = {
    source,
    kind: 'request',
    requestId: 'after',
    action: 'requestEnglishCaptions',
  };
  const responses = () =>
    vi
      .mocked(window.postMessage)
      .mock.calls.filter(
        ([message]) => message.kind === 'response' && message.requestId === 'after',
      );
  window.postMessage(publicRequest, location.origin);
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(responses()).toHaveLength(0);
  const reloaded = new AbortController();
  createCaptionController(reloaded.signal);
  window.postMessage(publicRequest, location.origin);
  await vi.waitFor(() => expect(responses()).toHaveLength(1), { timeout: 2000 });
  expect(responses()[0]?.[0].result).toEqual({
    status: 'unavailable',
    videoId: 'A',
    reason: 'player-unavailable',
  });
  reloaded.abort();
  expect(player.setOption).toHaveBeenCalledOnce();
});

it('deactivates even a fetch hook retained by a later page wrapper', async () => {
  interceptCaptions(lifetime.signal);
  const saved = window.fetch;
  const response = Response.json(payload);
  const clone = vi.spyOn(response, 'clone');
  network.mockResolvedValueOnce(response);
  lifetime.abort();
  expect(await saved(url)).toBe(response);
  expect(clone).not.toHaveBeenCalled();
});

it.each(['navigation', 'invalidation'])(
  'does not drive the player for queued inspections cancelled by %s',
  async (reason) => {
    const player = setupPlayer([manual]);
    const isolated = new AbortController();
    const pending = createCaptionController(isolated.signal).requestEnglishCaptions();
    if (reason === 'navigation') {
      for (const id of ['B', 'A']) {
        location.search = `?v=${id}`;
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } else isolated.abort();
    expect(await pending).toMatchObject({ reason: 'aborted' });
    expect(player.setOption).not.toHaveBeenCalled();
    isolated.abort();
  },
);

it('clears a populated buffer and parsed cues on a same-video navigation finish', async () => {
  setupPlayer([manual]);
  const controller = createCaptionController(lifetime.signal);
  await fetch(url);
  await vi.waitFor(async () =>
    expect((await controller.getCaptionState()).hasBufferedPayload).toBe(true),
  );
  expect(await controller.requestEnglishCaptions()).toEqual(ready);
  document.dispatchEvent(new Event('yt-navigate-finish'));
  expect(await controller.getCaptionState()).toEqual({ videoId: 'A', ...empty });
});

it('prioritizes the live manual track over ASR in the player response', async () => {
  const player = setupPlayer([{ kind: 'asr', languageCode: 'en' }]);
  Object.assign(player, { getOption: () => [manual] });
  player.setOption.mockImplementation(() => fetch(url));
  const controller = createCaptionController(lifetime.signal);
  const pending = controller.requestEnglishCaptions();
  await vi.waitFor(() =>
    expect(player.setOption).toHaveBeenCalledWith('captions', 'track', manual),
  );
  expect(await pending).toEqual(ready);
});

it('keeps player requests and track selection working without URL.parse', async () => {
  vi.stubGlobal('URL', Object.defineProperty(class extends URL {}, 'parse', { value: undefined }));
  const player = setupPlayer([manual]);
  expect(await (await fetch('/youtubei/v1/player')).json()).toEqual(payload);
  const xhr = new XMLHttpRequest();
  expect(() => xhr.open('GET', 'https://www.youtube.com/youtubei/v1/player')).not.toThrow();
  player.setOption.mockImplementation(() => fetch(url));
  expect(await createCaptionController(lifetime.signal).requestEnglishCaptions()).toEqual(ready);
});

it.each(['abort', 'navigation'])('releases a stalled fetch clone on %s', async (reason) => {
  const cancel = vi.fn();
  network.mockResolvedValueOnce(new Response(new ReadableStream({ cancel })));
  interceptCaptions(lifetime.signal);
  const response = await fetch(url);
  const cancelled = response.body?.cancel();
  if (reason === 'abort') lifetime.abort();
  else window.dispatchEvent(new Event('yt-navigate-finish'));
  await vi.waitFor(() => expect(cancel).toHaveBeenCalledOnce());
  await cancelled;
});

class CaptionXHR extends EventTarget {
  readyState = 0;
  status = 200;
  responseType = '';
  response: unknown;
  open(_method: string, _url: string | URL) {
    this.readyState = 1;
  }
}
it.each(['arraybuffer', 'blob'])(
  'captures binary XHR %s without changing player bytes',
  async (type) => {
    vi.stubGlobal('XMLHttpRequest', CaptionXHR);
    const buffer = interceptCaptions(lifetime.signal);
    const xhr = new CaptionXHR();
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    const body = type === 'blob' ? new Blob([bytes]) : bytes.buffer;
    xhr.responseType = type;
    xhr.response = body;
    xhr.open('GET', url);
    xhr.readyState = 4;
    xhr.dispatchEvent(new Event('load'));
    expect(xhr.response).toBe(body);
    await vi.waitFor(() => expect(buffer.get(manual)).toEqual(payload));
  },
);

it('avoids double-decoding JSON strings in JSON-mode XHR', () => {
  vi.stubGlobal('XMLHttpRequest', CaptionXHR);
  const buffer = interceptCaptions(lifetime.signal);
  const xhr = new CaptionXHR();
  xhr.responseType = 'json';
  xhr.response = JSON.stringify(payload);
  xhr.open('GET', url);
  xhr.readyState = 4;
  xhr.dispatchEvent(new Event('load'));
  expect(buffer.hasPayload()).toBe(false);
});

it('does not let a slow Blob overwrite a newer valid response for the same track', async () => {
  vi.stubGlobal('XMLHttpRequest', CaptionXHR);
  const buffer = interceptCaptions(lifetime.signal);
  const decoding = Promise.withResolvers<string>();
  const older = new CaptionXHR();
  older.open('GET', url);
  older.responseType = 'blob';
  older.response = { text: () => decoding.promise };
  older.readyState = 4;
  older.dispatchEvent(new Event('load'));
  const newer = new CaptionXHR();
  newer.open('GET', url);
  newer.response = JSON.stringify(payload);
  newer.readyState = 4;
  newer.dispatchEvent(new Event('load'));
  expect(buffer.get(manual)).toEqual(payload);
  decoding.resolve(JSON.stringify({ events: [] }));
  await decoding.promise;
  expect(buffer.get(manual)).toEqual(payload);
});

it('takes a snapshot at DONE before the player consumes mutable JSON', () => {
  vi.stubGlobal('XMLHttpRequest', CaptionXHR);
  const buffer = interceptCaptions(lifetime.signal);
  const xhr = new CaptionXHR();
  const data = structuredClone(payload);
  xhr.responseType = 'json';
  xhr.response = data;
  xhr.addEventListener('readystatechange', () => {
    if (xhr.readyState === 4) data.events.splice(0);
  });
  xhr.open('GET', url);
  xhr.readyState = 3;
  xhr.dispatchEvent(new Event('readystatechange'));
  expect(buffer.hasPayload()).toBe(false);
  xhr.readyState = 4;
  xhr.dispatchEvent(new Event('readystatechange'));
  xhr.dispatchEvent(new Event('load'));
  expect(data.events).toEqual([]);
  expect(buffer.get(manual)).toEqual(payload);
});

it('reuses buffered response tracks if the optional live track lookup throws', async () => {
  const player = setupPlayer([manual]);
  Object.assign(player, {
    getOption: () => {
      throw new Error('Captions module not loaded');
    },
  });
  const controller = createCaptionController(lifetime.signal);
  await fetch(url);
  await vi.waitFor(async () =>
    expect((await controller.getCaptionState()).hasBufferedPayload).toBe(true),
  );
  expect(await controller.requestEnglishCaptions()).toEqual(ready);
  expect(player.setOption).not.toHaveBeenCalled();
  Object.assign(player, { getPlayerResponse: undefined });
  expect(await controller.requestEnglishCaptions()).toMatchObject({ reason: 'player-unavailable' });
});

it.each([true, false])(
  'observes only the successful reentrant XHR open (translated: %s)',
  (translated) => {
    class ReopeningXHR extends CaptionXHR {
      override open(_method: string, _url: string) {
        if (this.readyState === 1) return;
        this.readyState = 1;
        this.dispatchEvent(new Event('readystatechange'));
      }
    }
    vi.stubGlobal('XMLHttpRequest', ReopeningXHR);
    const buffer = interceptCaptions(lifetime.signal);
    const xhr = new ReopeningXHR();
    const french = `${url}&tlang=fr`;
    xhr.addEventListener('readystatechange', () => xhr.open('GET', translated ? french : url), {
      once: true,
    });
    xhr.open('GET', translated ? url : french);
    xhr.response = JSON.stringify(payload);
    xhr.readyState = 4;
    xhr.dispatchEvent(new Event('readystatechange'));
    xhr.dispatchEvent(new Event('load'));
    expect(buffer.get(manual)).toEqual(translated ? undefined : payload);
  },
);

it.each(['getPlayerResponse', 'getVideoData'])(
  'uses remaining metadata after %s throws, but rejects a conflicting ID',
  async (failed) => {
    const player = setupPlayer([manual]);
    let id = 'A';
    Object.assign(player, {
      getVideoData: () => ({ video_id: id }),
      getPlayerResponse: () => ({
        videoDetails: { videoId: id },
        captions: { playerCaptionsTracklistRenderer: { captionTracks: [manual] } },
      }),
      getOption: () => [manual],
      [failed]: () => {
        throw new Error('metadata unavailable');
      },
    });
    const controller = createCaptionController(lifetime.signal);
    await fetch(url);
    await vi.waitFor(async () =>
      expect((await controller.getCaptionState()).hasBufferedPayload).toBe(true),
    );
    expect(await controller.requestEnglishCaptions()).toEqual(ready);
    id = 'B';
    expect(await controller.requestEnglishCaptions()).toMatchObject({
      reason: 'player-unavailable',
    });
    expect(player.setOption).not.toHaveBeenCalled();
  },
);

it('keeps observing a reused XHR when the previous load fires before DONE', () => {
  vi.stubGlobal('XMLHttpRequest', CaptionXHR);
  const buffer = interceptCaptions(lifetime.signal);
  const xhr = new CaptionXHR();
  xhr.open('GET', '/previous');
  xhr.readyState = 4;
  xhr.addEventListener(
    'readystatechange',
    () => {
      xhr.open('GET', url);
      xhr.readyState = 1;
      xhr.status = 0;
    },
    { once: true },
  );
  xhr.dispatchEvent(new Event('readystatechange'));
  xhr.dispatchEvent(new Event('load'));
  expect(buffer.hasPayload()).toBe(false);
  xhr.status = 200;
  xhr.response = JSON.stringify(payload);
  xhr.readyState = 4;
  xhr.dispatchEvent(new Event('load'));
  expect(buffer.get(manual)).toEqual(payload);
});

it('classifies XHR by the mutable URL as it was before OPENED handlers ran', () => {
  class OpeningXHR extends CaptionXHR {
    override open(method: string, input: string | URL) {
      super.open(method, input);
      this.dispatchEvent(new Event('readystatechange'));
    }
  }
  vi.stubGlobal('XMLHttpRequest', OpeningXHR);
  const buffer = interceptCaptions(lifetime.signal);
  const xhr = new OpeningXHR();
  const input = new URL(`${url}&tlang=fr`, location.href);
  xhr.addEventListener('readystatechange', () => input.searchParams.delete('tlang'));
  xhr.open('GET', input);
  xhr.readyState = 4;
  xhr.response = JSON.stringify(payload);
  xhr.dispatchEvent(new Event('load'));
  expect(buffer.hasPayload()).toBe(false);
});

it('classifies fetch by the mutable URL before the underlying fetch changes it', async () => {
  const input = new URL(url, location.href);
  network.mockImplementationOnce(async () => {
    input.searchParams.set('lang', 'fr');
    return Response.json(payload);
  });
  const buffer = interceptCaptions(lifetime.signal);
  await fetch(input);
  await vi.waitFor(() => expect(buffer.get(manual)).toEqual(payload));
});

it.each(['complete', 'abort', 'navigate'])(
  'handles synchronous XHR completion inside open: %s',
  (mode) => {
    class SynchronousXHR extends CaptionXHR {
      override open(method: string, input: string | URL) {
        super.open(method, input);
        this.dispatchEvent(new Event('readystatechange'));
      }
      send() {
        this.response = JSON.stringify(payload);
        this.readyState = 4;
        this.dispatchEvent(new Event('readystatechange'));
        this.dispatchEvent(new Event('load'));
      }
    }
    vi.stubGlobal('XMLHttpRequest', SynchronousXHR);
    const buffer = interceptCaptions(lifetime.signal);
    const xhr = new SynchronousXHR();
    xhr.addEventListener(
      'readystatechange',
      () => {
        xhr.send();
        if (mode === 'abort') lifetime.abort();
        if (mode === 'navigate') window.dispatchEvent(new Event('yt-navigate-finish'));
      },
      { once: true },
    );
    xhr.open('GET', url);
    expect(xhr.readyState).toBe(4);
    expect(buffer.get(manual)).toEqual(mode === 'complete' ? payload : undefined);
  },
);

it('does not let a superseded listener capture a translated send inside open', () => {
  class ReusedXHR extends CaptionXHR {
    override open(method: string, input: string | URL) {
      super.open(method, input);
      this.dispatchEvent(new Event('readystatechange'));
    }
  }
  vi.stubGlobal('XMLHttpRequest', ReusedXHR);
  const buffer = interceptCaptions(lifetime.signal);
  const xhr = new ReusedXHR();
  xhr.open('GET', url);
  xhr.addEventListener(
    'readystatechange',
    () => {
      xhr.readyState = 4;
      xhr.response = JSON.stringify(payload);
      xhr.dispatchEvent(new Event('readystatechange'));
      xhr.dispatchEvent(new Event('load'));
    },
    { once: true },
  );
  xhr.open('GET', `${url}&tlang=fr`);
  expect(buffer.hasPayload()).toBe(false);
});

it('does not stack MAIN hooks when a second injection lands in the same document', async () => {
  const original = window.fetch;
  const owner = new AbortController();
  setupPlayer([manual]);
  createCaptionController(owner.signal);
  const extra = new AbortController();
  try {
    startPlayerBridge(extra);
    owner.abort();
    await Promise.resolve();
    expect(window.fetch).toBe(original);
  } finally {
    extra.abort();
  }
});

it.each([
  ['open', 'throws'],
  ['open', 'ignores writes'],
  ['fetch', 'ignores writes'],
  ['pushState', 'ignores writes'],
  ['replaceState', 'ignores writes'],
] as const)(
  'restores partial hooks and allows another bridge when %s setup %s',
  async (name, mode) => {
    const originalFetch = window.fetch;
    const originalPush = history.pushState;
    const originalReplace = history.replaceState;
    const originalOpen = XMLHttpRequest.prototype.open;
    const target = name === 'open' ? XMLHttpRequest.prototype : name === 'fetch' ? window : history;
    const descriptor = Object.getOwnPropertyDescriptor(target, name);
    const original = Reflect.get(target, name);
    Object.defineProperty(target, name, {
      configurable: true,
      get: () => original,
      set: () => {
        if (mode === 'throws') throw new Error('blocked');
      },
    });
    const failed = new AbortController();
    lifetime.signal.addEventListener('abort', () => failed.abort());
    try {
      expect(() => startPlayerBridge(failed)).not.toThrow();
    } finally {
      if (descriptor) Object.defineProperty(target, name, descriptor);
      else Reflect.deleteProperty(target, name);
    }
    expect(window.fetch).toBe(originalFetch);
    expect(history.pushState).toBe(originalPush);
    expect(history.replaceState).toBe(originalReplace);
    expect(XMLHttpRequest.prototype.open).toBe(originalOpen);
    setupPlayer([manual]);
    const controller = createCaptionController(lifetime.signal);
    await fetch(url);
    await vi.waitFor(async () =>
      expect(await controller.getCaptionState()).toMatchObject({ hasBufferedPayload: true }),
    );
  },
);
