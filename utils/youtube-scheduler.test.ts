import { expect, it, vi } from 'vitest';
import { TranslationFailure } from './translation-failure';
import type { TranslateRequest, TranslateResponse } from './translation-service';
import { scheduleSubtitles } from './youtube-scheduler';

function setup(seconds = 1, start = 0, offset = 0, firstDuration = seconds) {
  const video = Object.assign(new EventTarget(), { currentTime: start });
  const cues = Array.from({ length: 100 }, (_, i) => ({
    startMs: (offset + i * seconds) * 1000,
    endMs: (offset + (i === 0 ? firstDuration : (i + 1) * seconds)) * 1000,
    text: `line ${i}`,
  }));
  const requests: TranslateRequest[] = [];
  const batches: PromiseWithResolvers<TranslateResponse>[] = [];
  const render = vi.fn();
  const status = vi.fn();
  let playingAd = false;
  const scheduler = scheduleSubtitles(
    video,
    cues,
    'Film',
    (request) => {
      requests.push(request);
      const batch = Promise.withResolvers<TranslateResponse>();
      batches.push(batch);
      return batch.promise;
    },
    render,
    () => playingAd,
    status,
  );
  function move(time: number, type = 'timeupdate') {
    video.currentTime = time;
    video.dispatchEvent(new Event(type));
  }
  function setAd(active: boolean) {
    playingAd = active;
    if (!active) scheduler.resume();
  }
  return { setAd, requests, batches, render, scheduler, move, status };
}

it('slides a serial forty-cue window with preceding context', async () => {
  const { requests, batches, move } = setup();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    kind: 'subtitle',
    title: 'Film',
    paragraphs: [...Array.from({ length: 10 }, (_, i) => ({ id: String(i), text: `line ${i}` }))],
  });
  expect(requests[0]).not.toHaveProperty('context');
  batches[0]!.resolve({});
  await Promise.resolve();
  expect(requests[1]!.context).toEqual(['line 7', 'line 8', 'line 9']);
  for (let i = 1; i < 4; i++) {
    expect(requests[i]!.paragraphs).toHaveLength(10);
    batches[i]!.resolve({});
    await Promise.resolve();
  }
  expect(requests).toHaveLength(4);
  move(1.5);
  expect(requests[4]!.paragraphs).toEqual([{ id: '40', text: 'line 40' }]);
});

it('limits sparse cues to three minutes and settles failures until reset', async () => {
  const { requests, batches, move } = setup(50);
  expect(requests[0]!.paragraphs).toHaveLength(4);
  batches[0]!.reject(new Error());
  await Promise.resolve();
  move(0, 'seeked');
  move(0);
  expect(requests).toHaveLength(1);
  move(21);
  expect(requests[1]!.paragraphs).toEqual([{ id: '4', text: 'line 4' }]);
});

it('seeks immediately past queued work and ignores stale generations', async () => {
  const { requests, batches, render, scheduler, move } = setup();
  move(70, 'seeked');
  expect(requests[1]!.paragraphs[0]!.id).toBe('70');
  batches[0]!.resolve({ '0': 'first' });
  await Promise.resolve();
  expect(requests).toHaveLength(3);
  expect(requests[2]!.paragraphs).toEqual(requests[0]!.paragraphs.slice(1));
  expect(render).toHaveBeenCalledWith({ '0': 'first' });
  scheduler.reset();
  expect(render).toHaveBeenLastCalledWith({});
  expect(requests[3]!.paragraphs[0]!.id).toBe('70');
  batches[2]!.reject(badResponse);
  batches[1]!.resolve({ '70': 'old' });
  await Promise.resolve();
  scheduler.stop();
  batches[3]!.resolve({ '70': 'late' });
  await Promise.resolve();
  move(30);
  move(0, 'seeked');
  expect(render).toHaveBeenCalledTimes(2);
  expect(requests).toHaveLength(4);
});

it('counts active and upcoming captions, not expired overlaps, toward forty', async () => {
  const { requests, batches } = setup(1, 55, 0, 100);
  expect(requests[0]!.paragraphs.slice(0, 2).map((p) => p.id)).toEqual(['0', '55']);
  batches[0]!.resolve({});
  await Promise.resolve();
  for (let i = 1; i < 4; i++) {
    batches[i]!.resolve({});
    await Promise.resolve();
  }
  expect(requests[3]!.paragraphs.at(-1)?.id).toBe('93');
  expect(requests).toHaveLength(4);
});

it('keeps follow-on work local when seeking just before the first pending cue', async () => {
  const { requests, batches, move } = setup(1, 0, 200);
  move(199);
  move(199, 'seeked');
  expect(requests).toHaveLength(1);
  move(270, 'seeked');
  expect(requests[1]!.paragraphs[0]!.id).toBe('70');
  batches[0]!.resolve({});
  await Promise.resolve();
  expect(requests).toHaveLength(2);
});

it('waits for a revisited pending window before submitting its second batch', async () => {
  const { requests, batches, move } = setup();
  move(70, 'seeked');
  move(0, 'seeked');
  expect(requests).toHaveLength(2);
  batches[1]!.resolve({});
  await Promise.resolve();
  expect(requests).toHaveLength(2);
  batches[0]!.resolve({});
  await Promise.resolve();
  expect(requests[2]!.paragraphs[0]!.id).toBe('10');
});

it('prioritizes fresh active speech even when an old overlapping cue is pending', () => {
  const { requests, move } = setup(1, 0, 0, 120);
  move(55, 'seeked');
  expect(requests[1]?.paragraphs[0]?.id).toBe('55');
  move(55, 'seeked');
  expect(requests).toHaveLength(2);
});

it('keeps a revisited batch at the head even if timeupdate precedes seeked after an empty window', () => {
  const { requests, move } = setup();
  move(120, 'seeked');
  move(0);
  move(0, 'seeked');
  expect(requests).toHaveLength(1);
});

it('holds follow-on work when a batch settles during an ad', async () => {
  const { setAd, requests, batches, move } = setup();
  setAd(true);
  move(70);
  batches[0]!.resolve({});
  await Promise.resolve();
  expect(requests).toHaveLength(1);
  move(50, 'seeked');
  setAd(false);
  await Promise.resolve();
  expect(requests[1]?.paragraphs[0]?.id).toBe('50');
});

it('preserves partial translations and retries only missing IDs in playback order', async () => {
  const { status, batches, requests, render, move } = setup(50);
  batches[0]!.resolve({ 0: 'ok', 2: 'ok2' });
  await Promise.resolve();
  expect(status.mock.lastCall?.[0]).toBeUndefined();
  expect(render).toHaveBeenCalledWith({ 0: 'ok', 2: 'ok2' });
  move(0, 'seeked');
  expect(requests).toHaveLength(2);
  expect(requests[1]).toEqual({
    kind: 'subtitle',
    title: 'Film',
    context: ['line 0'],
    paragraphs: [
      { id: '1', text: 'line 1' },
      { id: '3', text: 'line 3' },
    ],
  });
  batches[1]!.resolve({ 1: 'one' });
  await Promise.resolve();
  expect(status.mock.lastCall![0]).toBeUndefined();
  move(150);
  expect(status).toHaveBeenLastCalledWith({ type: 'badResponse' }, false, expect.any(Function));
  status.mock.lastCall![2]();
  expect(requests.at(-1)!.paragraphs).toEqual([{ id: '3', text: 'line 3' }]);
});

const badResponse = new TranslationFailure({ type: 'badResponse' });

it('retries active overlaps and upcoming cues in separate batches ahead of expired cues', async () => {
  const { batches, requests, status, move, setAd } = setup(1, 0, 0, 100);
  batches[0]!.reject(new Error());
  await Promise.resolve();
  batches[1]!.reject(new Error());
  await Promise.resolve();
  move(6);
  const retry = status.mock.lastCall![2];
  setAd(true);
  retry();
  expect(requests).toHaveLength(3);
  setAd(false);
  retry();
  retry();
  expect(requests.slice(3).map((r) => r.paragraphs.map((p) => p.id))).toEqual([
    ['0', '6', '7', '8', '9', '10', '11', '12', '13', '14'],
    ['15', '16', '17', '18', '19'],
    ['1', '2', '3', '4', '5'],
  ]);
  expect(requests[3]).not.toHaveProperty('context');
  expect(requests[4]!.context).toEqual(['line 12', 'line 13', 'line 14']);
  expect(requests[5]!.context).toEqual(['line 0']);
});

it.each(['invalidKey', 'insufficientCredits'] as const)(
  'keeps %s global through concurrent failures until retry settles without a blocker',
  async (type) => {
    const { batches, status, move, scheduler } = setup(18);
    batches[0]!.resolve(Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, 'ok'])));
    await Promise.resolve();
    batches[1]!.reject(new TranslationFailure({ type }));
    await Promise.resolve();
    expect(status.mock.lastCall![0]).toEqual({ type });
    move(900, 'seeked');
    expect(status.mock.lastCall![0]).toEqual({ type });
    batches[2]!.reject(new Error());
    await Promise.resolve();
    move(0);
    expect(status.mock.lastCall![0]).toEqual({ type });
    status.mock.lastCall![2]();
    expect(status).toHaveBeenLastCalledWith({ type }, true, expect.any(Function));
    batches[4]!.reject(new Error());
    await Promise.resolve();
    expect(status.mock.lastCall![0]).toEqual({ type });
    batches[5]!.reject(new Error());
    await Promise.resolve();
    expect(status).toHaveBeenLastCalledWith(undefined, false, expect.any(Function));
    move(180);
    expect(status.mock.lastCall![0]).toEqual({ type: 'network' });
    batches[3]!.reject(new TranslationFailure({ type }));
    await Promise.resolve();
    move(0);
    expect(status.mock.lastCall![0]).toEqual({ type });
    scheduler.reset();
    expect(status.mock.lastCall![0]).toBeUndefined();
  },
);

it('hides a recovered active cue while other manual retry work continues', async () => {
  const { batches, status, move } = setup(50);
  batches[0]!.resolve({});
  await Promise.resolve();
  status.mock.lastCall![2]();
  batches[1]!.reject(badResponse);
  await Promise.resolve();
  expect(status).toHaveBeenLastCalledWith({ type: 'badResponse' }, true, expect.any(Function));
  batches[2]!.resolve({ 0: 'ok', 1: 'ok' });
  await Promise.resolve();
  expect(status).toHaveBeenLastCalledWith(undefined, true, expect.any(Function));
  move(100);
  expect(status).toHaveBeenLastCalledWith({ type: 'badResponse' }, true, expect.any(Function));
  move(0);
  expect(status.mock.lastCall![0]).toBeUndefined();
});

it.each([
  { type: 'badResponse' },
  { type: 'rateLimited' },
  { type: 'http', status: 503 },
  { type: 'network' },
] as const)('scopes $type to active failed cues across seeks and ad resume', async (failure) => {
  const { batches, move, setAd, status } = setup(18, 0, 0, 10);
  batches[0]!.resolve(Object.fromEntries(Array.from({ length: 10 }, (_, i) => [i, 'ok'])));
  await Promise.resolve();
  batches[1]!.reject(new TranslationFailure(failure));
  await Promise.resolve();
  expect(status.mock.lastCall![0]).toBeUndefined();
  move(180);
  expect(status).toHaveBeenLastCalledWith(failure, false, expect.any(Function));
  move(198);
  expect(status.mock.lastCall![0]).toBeUndefined();
  move(180, 'seeked');
  expect(status.mock.lastCall![0]).toEqual(failure);
  move(0, 'seeked');
  expect(status.mock.lastCall![0]).toBeUndefined();
  setAd(true);
  move(180);
  setAd(false);
  expect(status.mock.lastCall![0]).toEqual(failure);
  move(10);
  expect(status.mock.lastCall![0]).toBeUndefined();
});

it('splits ten bad cues once and keeps both halves pending until they settle', async () => {
  const { batches, requests, status, move } = setup(20);
  batches[0]!.reject(badResponse);
  await Promise.resolve();
  expect(requests.slice(1).map((r) => r.paragraphs.map((p) => p.id))).toEqual([
    ['0', '1', '2', '3', '4'],
    ['5', '6', '7', '8', '9'],
  ]);
  expect(requests[2]).toMatchObject({ title: 'Film', context: ['line 2', 'line 3', 'line 4'] });
  expect(status.mock.lastCall?.[0]).toBeUndefined();
  move(0, 'seeked');
  batches[1]!.reject(badResponse);
  batches[2]!.reject(badResponse);
  await Promise.resolve();
  expect(status.mock.lastCall?.[0]).toEqual({ type: 'badResponse' });
  move(0);
  move(0, 'seeked');
  expect(requests).toHaveLength(3);
});

it('keeps manual Retry busy across both recovery batches without replenishing used attempts', async () => {
  const { batches, requests, status } = setup(50);
  batches[0]!.resolve({});
  await Promise.resolve();
  expect(requests).toHaveLength(1);
  const retry = status.mock.lastCall![2];
  retry();
  batches[1]!.reject(badResponse);
  await Promise.resolve();
  expect(status.mock.lastCall![1]).toBe(true);
  batches[2]!.reject(badResponse);
  await Promise.resolve();
  retry();
  expect(requests).toHaveLength(4);
  batches[3]!.resolve({ 2: 'two', 3: 'three' });
  await Promise.resolve();
  expect(status.mock.lastCall![1]).toBe(false);
  retry();
  batches[4]!.reject(badResponse);
  await Promise.resolve();
  expect(requests).toHaveLength(5);
});

it('fails omissions during ads without spending recovery on them', async () => {
  const { setAd, batches, requests, status } = setup(50);
  setAd(true);
  batches[0]!.resolve({ 1: 'ok' });
  await Promise.resolve();
  expect(requests).toHaveLength(1);
  expect(status.mock.lastCall![0]).toEqual({ type: 'badResponse' });
  setAd(false);
  status.mock.lastCall![2]();
  batches[1]!.reject(badResponse);
  await Promise.resolve();
  expect(requests.slice(2).map((r) => r.paragraphs.length)).toEqual([2, 1]);
});

it('renews recovery after reset and ignores stale recovery replies', async () => {
  const { scheduler, batches, requests, render, status } = setup(50);
  batches[0]!.reject(badResponse);
  await Promise.resolve();
  scheduler.reset();
  batches[1]!.resolve({ 0: 'old' });
  batches[2]!.reject(badResponse);
  batches[3]!.reject(badResponse);
  await Promise.resolve();
  expect(requests).toHaveLength(6);
  expect(render).toHaveBeenCalledTimes(1);
  expect(status.mock.lastCall![0]).toBeUndefined();
});

it.each([
  { type: 'invalidKey' },
  { type: 'insufficientCredits' },
  { type: 'rateLimited' },
  { type: 'http', status: 500 },
  { type: 'network' },
] as const)('does not recover a $type failure on playback events', async (failure) => {
  const { batches, requests, status, move } = setup(50);
  batches[0]!.reject(new TranslationFailure(failure));
  await Promise.resolve();
  move(0, 'seeked');
  move(0);
  expect(requests).toHaveLength(1);
  expect(status.mock.lastCall![0]).toEqual(failure);
});

it('fails a single bad cue without resending it', async () => {
  const { batches, requests, status } = setup(181);
  batches[0]!.reject(badResponse);
  await Promise.resolve();
  expect(requests).toHaveLength(1);
  expect(status.mock.lastCall![0]).toEqual({ type: 'badResponse' });
});

it('holds Retry until all batches settle, merges new failures and ignores stale retries', async () => {
  const { status, batches, requests, move, scheduler, render } = setup(9.4);
  batches[0]!.reject(new Error());
  await Promise.resolve();
  batches[1]!.reject(new Error());
  await Promise.resolve();
  const retry = status.mock.lastCall![2];
  retry();
  retry();
  expect(requests).toHaveLength(4);
  expect(requests[2]).toEqual(requests[0]);
  expect(requests[3]).toEqual(requests[1]);
  move(846, 'seeked');
  batches[4]!.resolve({});
  await Promise.resolve();
  expect(status).toHaveBeenLastCalledWith({ type: 'badResponse' }, true, expect.any(Function));
  batches[3]!.reject(new Error());
  await Promise.resolve();
  expect(status).toHaveBeenLastCalledWith({ type: 'network' }, true, expect.any(Function));
  batches[2]!.resolve(Object.fromEntries(requests[2]!.paragraphs.map((p) => [p.id, 'ok'])));
  await Promise.resolve();
  expect(status).toHaveBeenLastCalledWith({ type: 'network' }, false, expect.any(Function));
  status.mock.lastCall![2]();
  expect(requests[5]).toEqual(requests[4]);
  expect(requests[6]).toEqual(requests[1]);
  scheduler.reset();
  batches[6]!.reject(new Error());
  batches[5]!.resolve({ 90: 'late' });
  await Promise.resolve();
  expect(status).toHaveBeenLastCalledWith(undefined, false, expect.any(Function));
  expect(render).toHaveBeenLastCalledWith({});
});
