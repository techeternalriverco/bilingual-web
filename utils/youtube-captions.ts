export interface CaptionCue {
  startMs: number;
  endMs: number;
  text: string;
}

export function parseCaptions(payload: unknown, kind: 'manual' | 'asr'): CaptionCue[] {
  if (
    !payload ||
    typeof payload !== 'object' ||
    !('events' in payload) ||
    !Array.isArray(payload.events)
  )
    return [];
  const fragments: Fragment[] = [];
  for (const event of payload.events) {
    if (!Number.isFinite(event?.tStartMs) || event.tStartMs < 0 || !Array.isArray(event.segs))
      continue;
    let raw = '';
    let lastOffset: number | undefined;
    for (const segment of event.segs) {
      if (typeof segment?.utf8 !== 'string') continue;
      raw += segment.utf8;
      if (segment.utf8.trim() && Number.isFinite(segment.tOffsetMs) && segment.tOffsetMs >= 0)
        lastOffset = segment.tOffsetMs;
    }
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const { tStartMs: startMs, dDurationMs: duration } = event;
    const endMs = Number.isFinite(duration) && duration > 0 ? startMs + duration : startMs;
    fragments.push({ cue: { startMs, endMs, text }, lastOffset });
  }
  fragments.sort((a, b) => a.cue.startMs - b.cue.startMs);
  const cues = fragments.map((fragment) => fragment.cue);
  for (const [i, cue] of cues.entries()) {
    if (!Number.isFinite(cue.endMs) || cue.endMs === cue.startMs)
      cue.endMs = cues[i + 1]?.startMs ?? cue.startMs;
  }
  return kind === 'manual' ? cues : mergeSpeech(fragments);
}

interface Fragment {
  cue: CaptionCue;
  lastOffset?: number;
}
const maxDurationMs = 8000;
const maxCharacters = 120;
const wordMs = 300;
const pauseMs = 800;
const sentenceEnd = /[.?!]["'”’»)}\]]*$/u;

function hasPause({ cue, lastOffset }: Fragment, nextStart: number) {
  if (lastOffset === undefined && cue.endMs <= nextStart) return nextStart - cue.endMs >= pauseMs;
  const spokenMs =
    lastOffset === undefined ? cue.text.split(' ').length * wordMs : lastOffset + wordMs;
  return nextStart - Math.min(cue.endMs, cue.startMs + spokenMs) >= pauseMs;
}

function mergeSpeech(fragments: Fragment[]) {
  const result: CaptionCue[] = [];
  for (const [i, { cue: fragment }] of fragments.entries()) {
    const current = result.at(-1);
    const previous = fragments[i - 1];
    if (
      !current ||
      !previous ||
      sentenceEnd.test(current.text) ||
      current.text.length + 1 + fragment.text.length > maxCharacters ||
      Math.max(current.endMs, fragment.endMs) - current.startMs > maxDurationMs ||
      hasPause(previous, fragment.startMs)
    ) {
      if (current) current.endMs = Math.min(current.endMs, fragment.startMs);
      result.push({ ...fragment });
    } else {
      current.text += ` ${fragment.text}`;
      current.endMs = fragment.endMs;
    }
  }
  return result;
}
