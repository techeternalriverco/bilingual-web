import { expect, it } from 'vitest';
import { selectEnglishTrack } from './youtube-tracks';

it('prefers manual English even over exact ASR, then exact English and the first tie', () => {
  const asr = { languageCode: 'en', kind: 'asr' };
  const regional = { languageCode: 'EN-GB' };
  const exact = { languageCode: 'EN', vssId: '.en' };
  expect(selectEnglishTrack([asr, regional])).toEqual({ kind: 'manual', track: regional });
  expect(selectEnglishTrack([asr, regional, exact, { languageCode: 'en' }])).toEqual({
    kind: 'manual',
    track: exact,
  });
});

it('falls back to ASR, reading a. only when kind is absent', () => {
  const regional = { languageCode: 'en-orig', kind: 'asr' };
  const exact = { languageCode: 'en', vssId: 'a.en' };
  const manual = { ...exact, kind: 'standard' };
  expect(selectEnglishTrack([regional])).toEqual({ kind: 'asr', track: regional });
  expect(selectEnglishTrack([regional, exact, { languageCode: 'en', kind: 'asr' }])).toEqual({
    kind: 'asr',
    track: exact,
  });
  expect(selectEnglishTrack([exact, manual])).toEqual({ kind: 'manual', track: manual });
});

it('reports unavailable for missing, empty, non-English or translated tracks', () => {
  for (const tracks of [
    undefined,
    null,
    [],
    ['ja', 'ko', 'zh-TW', 'es', 'eng'].map((languageCode) => ({ languageCode })),
    [
      { languageCode: 'en', tlang: 'en' },
      { languageCode: 'en-US', baseUrl: '/api/timedtext?tlang=&tlang=en' },
      {
        languageCode: 'en',
        kind: 'asr',
        baseUrl: 'https://www.youtube.com/api/timedtext?v=1&tlang=fr',
      },
    ],
  ])
    expect(selectEnglishTrack(tracks)).toEqual({ kind: 'unavailable' });
});

it('selects a sole exact English ASR track', () => {
  const track = { languageCode: 'en', kind: 'asr' };
  expect(selectEnglishTrack([track])).toEqual({ kind: 'asr', track });
});
