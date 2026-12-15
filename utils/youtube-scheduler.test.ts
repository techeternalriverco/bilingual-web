import { expect, it, vi } from 'vitest';
import type { TranslateRequest, TranslateResponse } from './translation-service';
import { scheduleSubtitles } from './youtube-scheduler';

function setup(seconds = 1) {
  const video = document.createElement('video');
  const cues = Array.from({ length: 100 }, (_, i) => ({
    startMs: i * seconds * 1000,
    endMs: (i + 1) * seconds * 1000,
    text: `line ${i}`,
  }));
  const requests: TranslateRequest[] = [];
  const batches: PromiseWithResolvers<TranslateResponse>[] = [];
  const render = vi.fn();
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
  );
  function move(time: number, type = 'timeupdate') {
    video.currentTime = time;
    video.dispatchEvent(new Event(type));
  }
  return { requests, batches, render, scheduler, move };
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
