import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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
  const buffer = interceptCaptions(lifetime.signal);
  expect(await (await fetch(url)).json()).toEqual(payload);
  await vi.waitFor(() => expect(buffer.get(manual)).toEqual(payload));
  expect(network).toHaveBeenCalledTimes(1);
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
  class PlayerXHR extends EventTarget {
    status = 200;
    responseType = 'text';
    response = JSON.stringify(payload);
    open() {}
  }
  vi.stubGlobal('XMLHttpRequest', PlayerXHR);
  const buffer = interceptCaptions(lifetime.signal);
  const xhr = new XMLHttpRequest();
  xhr.open('GET', url);
  const onLoad = vi.fn();
  xhr.addEventListener('load', onLoad);
  xhr.dispatchEvent(new Event('load'));
  expect(onLoad).toHaveBeenCalledOnce();
  expect(xhr.response).toBe(JSON.stringify(payload));
  expect(buffer.get(manual)).toEqual(payload);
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
  const player = setupPlayer([manual]);
  const isolated = new AbortController();
  const controller = createCaptionController(isolated.signal);
  const request = controller.requestEnglishCaptions();
  await vi.waitFor(() => expect(player.setOption).toHaveBeenCalledOnce());
  isolated.abort();
  await Promise.resolve();
  expect(fetch).toBe(network);
  expect(XMLHttpRequest.prototype.open).toBe(open);
  expect(history.pushState).toBe(push);
  expect(await request).toEqual({ status: 'unavailable', videoId: 'A', reason: 'aborted' });
  expect(await controller.getCaptionState()).toEqual({ videoId: 'A', ...empty });
  const reloaded = new AbortController();
  const replacement = createCaptionController(reloaded.signal);
  expect(await replacement.requestEnglishCaptions()).toEqual({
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
