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

function fragment(tStartMs: number, utf8: string, dDurationMs = 500) {
  return { tStartMs, dDurationMs, segs: [{ utf8 }] };
}

it('groups ASR speech through closing punctuation and clips rolling ends at the next sentence', () => {
  const events = [
    fragment(0, '  Say\n  ', 3000),
    fragment(120, '\n'),
    fragment(-1, 'ignored'),
    fragment(160, '  '),
    fragment(300, '“hello!”', 2800),
    fragment(900, '(Ready?)', 2500),
    fragment(1400, 'Yes.'),
    fragment(1800, 'all'),
    fragment(2100, 'done'),
  ];
  expect(parseCaptions({ events }, 'asr')).toEqual([
    { startMs: 0, endMs: 900, text: 'Say “hello!”' },
    { startMs: 900, endMs: 1400, text: '(Ready?)' },
    { startMs: 1400, endMs: 1800, text: 'Yes.' },
    { startMs: 1800, endMs: 2600, text: 'all done' },
  ]);
});

it('breaks at 800 ms of silence, not the distance between fragment starts', () => {
  const events = [
    fragment(0, 'continuous', 2000),
    fragment(2000, 'speech'),
    fragment(3299, 'continues'),
    fragment(4599, 'later'),
  ];
  expect(parseCaptions({ events }, 'asr')).toEqual([
    { startMs: 0, endMs: 3799, text: 'continuous speech continues' },
    { startMs: 4599, endMs: 5099, text: 'later' },
  ]);
});

it('detects pauses hidden by ASR display overlap using the last spoken segment, not trailing whitespace', () => {
  const events = [
    {
      tStartMs: 0,
      dDurationMs: 4500,
      segs: [{ utf8: 'still' }, { utf8: ' talking', tOffsetMs: 1400 }],
    },
    {
      tStartMs: 1800,
      dDurationMs: 4000,
      segs: [{ utf8: 'right' }, { utf8: ' now', tOffsetMs: 300 }, { utf8: '\n', tOffsetMs: 1700 }],
    },
    fragment(3600, 'after the pause'),
  ];
  expect(parseCaptions({ events }, 'asr')).toEqual([
    { startMs: 0, endMs: 3600, text: 'still talking right now' },
    { startMs: 3600, endMs: 4100, text: 'after the pause' },
  ]);
});

it('estimates speech length for untimed words when rolling display hides a long gap', () => {
  const events = [
    fragment(0, 'we are still in the same sentence', 4500),
    fragment(2000, 'here', 4000),
    fragment(4500, 'then'),
  ];
  expect(parseCaptions({ events }, 'asr')).toEqual([
    { startMs: 0, endMs: 4500, text: 'we are still in the same sentence here' },
    { startMs: 4500, endMs: 5000, text: 'then' },
  ]);
});

it('caps unpunctuated speech at 120 characters without cutting oversized fragments or losing words', () => {
  const first = 'word '.repeat(23).trim();
  const long = 'extra '.repeat(24).trim();
  const parts = [first, 'today', 'and', long, 'after'];
  const events = parts.map((text, i) => fragment(i * 500, text));
  const cues = parseCaptions({ events }, 'asr');
  expect(cues.map((cue) => cue.text)).toEqual([`${first} today`, 'and', long, 'after']);
  expect(cues.flatMap((cue) => cue.text.split(' '))).toEqual(parts.join(' ').split(' '));
});

it('limits merged speech to eight seconds and emits longer single events intact', () => {
  const events = [
    fragment(0, 'start', 4000),
    fragment(4000, 'here', 4000),
    fragment(8000, 'next'),
    fragment(8500, 'long speech', 9500),
    fragment(18000, 'last'),
  ];
  expect(parseCaptions({ events }, 'asr')).toEqual([
    { startMs: 0, endMs: 8000, text: 'start here' },
    { startMs: 8000, endMs: 8500, text: 'next' },
    { startMs: 8500, endMs: 18000, text: 'long speech' },
    { startMs: 18000, endMs: 18500, text: 'last' },
  ]);
});

it('measures silence to the first spoken segment without shifting the event start', () => {
  const events = [
    fragment(0, 'wait'),
    {
      tStartMs: 500,
      dDurationMs: 2000,
      segs: [
        { utf8: '\n', tOffsetMs: 0 },
        { utf8: 'again', tOffsetMs: 1200 },
      ],
    },
  ];
  expect(parseCaptions({ events }, 'asr')).toEqual([
    { startMs: 0, endMs: 500, text: 'wait' },
    { startMs: 500, endMs: 2500, text: 'again' },
  ]);
});

it('counts all words from the last timed segment through untimed trailing text', () => {
  for (const segs of [
    [{ utf8: 'we are still in the same sentence' }],
    [{ utf8: 'we are still in the same sentence', tOffsetMs: 0 }],
    [{ utf8: 'we are', tOffsetMs: 0 }, { utf8: ' still in the same sentence' }],
  ]) {
    const events = [{ tStartMs: 0, dDurationMs: 4500, segs }, fragment(2000, 'here')];
    expect(parseCaptions({ events }, 'asr')).toEqual([
      { startMs: 0, endMs: 2500, text: 'we are still in the same sentence here' },
    ]);
  }
});

it('does not treat a fallback end as evidence of continuous speech', () => {
  const events = [{ tStartMs: 0, segs: [{ utf8: 'wait' }] }, fragment(6000, 'again')];
  expect(parseCaptions({ events }, 'asr')).toEqual([
    { startMs: 0, endMs: 6000, text: 'wait' },
    { startMs: 6000, endMs: 6500, text: 'again' },
  ]);
});

it('keeps ASR word order across timestamp regressions within and between sentences', () => {
  const events = [
    fragment(0, 'we', 1500),
    fragment(400, 'can', 1500),
    fragment(200, 'do', 1500),
    fragment(600, 'this.', 1500),
    fragment(1000, 'OK!'),
    fragment(900, 'Done'),
  ];
  expect(parseCaptions({ events }, 'asr')).toEqual([
    { startMs: 0, endMs: 1000, text: 'we can do this.' },
    { startMs: 1000, endMs: 1000, text: 'OK!' },
    { startMs: 1000, endMs: 1400, text: 'Done' },
  ]);
});

it('recognizes sentence endings before Unicode closing quotes and brackets', () => {
  const events = [
    fragment(0, 'He said ‹no!›'),
    fragment(500, '【Really?】'),
    fragment(1000, 'Next'),
  ];
  expect(parseCaptions({ events }, 'asr').map((cue) => cue.text)).toEqual([
    'He said ‹no!›',
    '【Really?】',
    'Next',
  ]);
});

it('uses speech estimates when display events overlap but the next word starts after both displays begin', () => {
  const events = [
    fragment(0, 'wait', 2000),
    { tStartMs: 1500, dDurationMs: 2000, segs: [{ utf8: 'again', tOffsetMs: 600 }] },
  ];
  expect(parseCaptions({ events }, 'asr')).toEqual([
    { startMs: 0, endMs: 1500, text: 'wait' },
    { startMs: 1500, endMs: 3500, text: 'again' },
  ]);
});
