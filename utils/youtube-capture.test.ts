import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { interceptCaptions } from './youtube-interceptor';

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
afterEach(() => lifetime.abort());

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
