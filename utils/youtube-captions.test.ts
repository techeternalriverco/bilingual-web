import { expect, it } from 'vitest';
import { parseCaptions } from './youtube-captions';

it('joins segments within each manual cue and skips empty append events', () => {
  const events = [
    { tStartMs: 120, dDurationMs: 800, segs: [{ utf8: '  Hel' }, { utf8: 'lo\r\n   there\t' }] },
    { tStartMs: 920, segs: [{ utf8: '\n' }], aAppend: 1 },
    { tStartMs: 920, dDurationMs: 400, segs: [{ utf8: 'How\rare\nyou?' }] },
  ];
  expect(parseCaptions({ events }, 'manual')).toEqual([
    { startMs: 120, endMs: 920, text: 'Hello there' },
    { startMs: 920, endMs: 1320, text: 'How are you?' },
  ]);
});

it('ignores malformed payloads and events without usable timing or text', () => {
  const segs = [{ utf8: 'invalid' }];
  const events = [
    null,
    4,
    { segs },
    ...[-1, NaN, Infinity, '20'].map((tStartMs) => ({ tStartMs, segs })),
    { tStartMs: 10 },
    { tStartMs: 12, segs: {} },
    { tStartMs: 0, segs: [null, {}, { utf8: 9 }, { utf8: ' \t ' }] },
  ];
  for (const payload of [null, undefined, 'invalid', {}, { events: 1 }, { events }])
    expect(parseCaptions(payload, 'manual')).toEqual([]);
});

it('uses the next valid start in stable time order when duration cannot provide an end', () => {
  const events = [
    { tStartMs: 300, dDurationMs: Infinity, segs: [{ utf8: 'last' }] },
    { tStartMs: 0, segs: [{ utf8: 'first' }] },
    { tStartMs: 25, segs: [] },
    { tStartMs: 100, dDurationMs: -1, segs: [{ utf8: 'second' }] },
    { tStartMs: 100, dDurationMs: 0, segs: [{ utf8: 'third' }] },
  ];
  expect(parseCaptions({ events }, 'manual')).toEqual([
    { startMs: 0, endMs: 100, text: 'first' },
    { startMs: 100, endMs: 100, text: 'second' },
    { startMs: 100, endMs: 300, text: 'third' },
    { startMs: 300, endMs: 300, text: 'last' },
  ]);
});
