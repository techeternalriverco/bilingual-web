import { expect, it, vi } from 'vitest';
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
  const player = document.createElement('div');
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
    player,
    status,
  );
  function move(time: number, type = 'timeupdate') {
    video.currentTime = time;
    video.dispatchEvent(new Event(type));
  }
  return { player, requests, batches, render, scheduler, move, status };
}

it('slides a serial forty-cue window with preceding context', async () => {
  const { requests, batches, move } = setup();
  expect(requests).toHaveLength(1);
  expect(requests[0]).toMatchObject({
    kind: 'subtitle',
    title: 'Film',
    paragraphs: [...Array.from({ length: 20 }, (_, i) => ({ id: String(i), text: `line ${i}` }))],
  });
  expect(requests[0]).not.toHaveProperty('context');
  batches[0]!.resolve({});
  await Promise.resolve();
  expect(requests[1]!.context).toEqual(['line 17', 'line 18', 'line 19']);
  expect(requests[1]!.paragraphs).toHaveLength(20);
  batches[1]!.resolve({});
  await Promise.resolve();
  expect(requests).toHaveLength(2);
  move(1.5);
  expect(requests[2]!.paragraphs).toEqual([{ id: '40', text: 'line 40' }]);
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
  expect(requests).toHaveLength(2);
  expect(render).toHaveBeenCalledWith({ '0': 'first' });
  scheduler.reset();
  expect(render).toHaveBeenLastCalledWith({});
  expect(requests[2]!.paragraphs[0]!.id).toBe('70');
  batches[1]!.resolve({ '70': 'old' });
  await Promise.resolve();
  scheduler.stop();
  batches[2]!.resolve({ '70': 'late' });
  await Promise.resolve();
  move(30);
  move(0, 'seeked');
  expect(render).toHaveBeenCalledTimes(2);
  expect(requests).toHaveLength(3);
});

it('counts active and upcoming captions, not expired overlaps, toward forty', async () => {
  const { requests, batches } = setup(1, 55, 0, 100);
  expect(requests[0]!.paragraphs.slice(0, 2).map((p) => p.id)).toEqual(['0', '55']);
  batches[0]!.resolve({});
  await Promise.resolve();
  expect(requests[1]!.paragraphs.at(-1)?.id).toBe('93');
  batches[1]!.resolve({});
  await Promise.resolve();
  expect(requests).toHaveLength(2);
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
  expect(requests[2]!.paragraphs[0]!.id).toBe('20');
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
  const { player, requests, batches, move } = setup();
  player.classList.add('ad-showing');
  move(70);
  batches[0]!.resolve({});
  await Promise.resolve();
  expect(requests).toHaveLength(1);
  move(50, 'seeked');
  player.classList.remove('ad-showing');
  await Promise.resolve();
  expect(requests[1]?.paragraphs[0]?.id).toBe('50');
});

it('preserves partial translations and retries only missing IDs in playback order', async () => {
  const { status, batches, requests, render, move } = setup(50);
  batches[0]!.resolve({ 0: 'ok', 2: 'ok2' });
  await Promise.resolve();
  expect(status).toHaveBeenLastCalledWith({ type: 'badResponse' }, false, expect.any(Function));
  expect(render).toHaveBeenCalledWith({ 0: 'ok', 2: 'ok2' });
  move(0, 'seeked');
  expect(requests).toHaveLength(1);
  status.mock.lastCall![2]();
  expect(requests[1]).toEqual({
    kind: 'subtitle',
    title: 'Film',
    context: ['line 0'],
    paragraphs: [
      { id: '1', text: 'line 1' },
      { id: '3', text: 'line 3' },
    ],
  });
});

it('holds Retry until all batches settle, merges new failures and ignores stale retries', async () => {
  const { status, batches, requests, move, scheduler, render } = setup();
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
  move(80, 'seeked');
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
  expect(requests[5]).toEqual(requests[1]);
  expect(requests[6]).toEqual(requests[4]);
  scheduler.reset();
  batches[5]!.reject(new Error());
  batches[6]!.resolve({ 80: 'late' });
  await Promise.resolve();
  expect(status).toHaveBeenLastCalledWith(undefined, false, expect.any(Function));
  expect(render).toHaveBeenLastCalledWith({});
});
