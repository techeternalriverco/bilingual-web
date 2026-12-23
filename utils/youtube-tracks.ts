export interface CaptionTrack {
  languageCode: string;
  kind?: string;
  vssId?: string;
  tlang?: string;
  baseUrl?: string;
}

type Selection<T> = { kind: 'manual' | 'asr'; track: T } | { kind: 'unavailable' };

function isSourceEnglish(track: CaptionTrack) {
  if (!/^en(?:-|$)/i.test(track.languageCode) || track.tlang) return false;
  try {
    const url = new URL(track.baseUrl ?? '', 'https://www.youtube.com');
    return !url.searchParams.getAll('tlang').some(Boolean);
  } catch {
    return true;
  }
}

export function selectEnglishTrack<T extends CaptionTrack>(
  tracks?: readonly T[] | null,
): Selection<T> {
  const english = tracks?.filter(isSourceEnglish) ?? [];
  for (const kind of ['manual', 'asr'] as const) {
    const matching = english.filter((track) => {
      const asr =
        track.kind === undefined ? track.vssId?.startsWith('a.') === true : track.kind === 'asr';
      return asr === (kind === 'asr');
    });
    const track =
      matching.find((track) => track.languageCode.toLowerCase() === 'en') ?? matching[0];
    if (track) return { kind, track };
  }
  return { kind: 'unavailable' };
}
