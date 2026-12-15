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
    let firstOffset: number | undefined;
    let lastOffset: number | undefined;
    let suffixStart = 0;
    for (const segment of event.segs) {
      if (typeof segment?.utf8 !== 'string') continue;
      raw += segment.utf8;
      if (!segment.utf8.trim()) continue;
      const offset =
        Number.isFinite(segment.tOffsetMs) && segment.tOffsetMs >= 0
          ? segment.tOffsetMs
          : undefined;
      firstOffset ??= offset ?? 0;
      if (offset !== undefined) {
        lastOffset = offset;
        suffixStart = raw.length - segment.utf8.length;
      }
    }
    const text = raw.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const { tStartMs: startMs, dDurationMs: duration } = event;
    const endMs = Number.isFinite(duration) && duration > 0 ? startMs + duration : startMs;
    fragments.push({
      cue: { startMs, endMs, text },
      firstOffset: firstOffset ?? 0,
      estimatedSpeechMs:
        (lastOffset ?? 0) + raw.slice(suffixStart).trim().split(/\s+/).length * wordMs,
      useDuration: lastOffset === undefined && Number.isFinite(endMs) && endMs > startMs,
    });
  }
  if (kind === 'manual') fragments.sort((a, b) => a.cue.startMs - b.cue.startMs);
  const cues = fragments.map((fragment) => fragment.cue);
  for (const [i, cue] of cues.entries()) {
    if (!Number.isFinite(cue.endMs) || cue.endMs === cue.startMs)
      cue.endMs = Math.max(cue.startMs, cues[i + 1]?.startMs ?? cue.startMs);
  }
  return kind === 'manual' ? cues : mergeSpeech(fragments);
}

interface Fragment {
  cue: CaptionCue;
  firstOffset: number;
  estimatedSpeechMs: number;
  useDuration: boolean;
}
const maxDurationMs = 8000;
const maxCharacters = 120;
const wordMs = 300;
const pauseMs = 800;
const sentenceEnd = /[.?!]["'\p{Pf}\p{Pe}]*$/u;

function hasPause({ cue, estimatedSpeechMs, useDuration }: Fragment, next: Fragment) {
  const speechEnd =
    useDuration && cue.endMs <= next.cue.startMs
      ? cue.endMs
      : Math.min(cue.endMs, cue.startMs + estimatedSpeechMs);
  return next.cue.startMs + next.firstOffset - speechEnd >= pauseMs;
}

function mergeSpeech(fragments: Fragment[]) {
  const result: CaptionCue[] = [];
  for (const [i, next] of fragments.entries()) {
    const fragment = next.cue;
    const current = result.at(-1);
    const previous = fragments[i - 1];
    if (
      !current ||
      !previous ||
      sentenceEnd.test(current.text) ||
      current.text.length + 1 + fragment.text.length > maxCharacters ||
      Math.max(current.endMs, fragment.endMs) - current.startMs > maxDurationMs ||
      hasPause(previous, next)
    ) {
      const startMs = Math.max(current?.startMs ?? 0, fragment.startMs);
      if (current) current.endMs = Math.min(current.endMs, startMs);
      result.push({ ...fragment, startMs, endMs: Math.max(startMs, fragment.endMs) });
    } else {
      current.text += ` ${fragment.text}`;
      current.endMs = Math.max(current.startMs, fragment.endMs);
    }
  }
  return result;
}
