export interface CaptionCue {
  startMs: number;
  endMs: number;
  text: string;
}

export function parseCaptions(payload: unknown, _kind: 'manual'): CaptionCue[] {
  if (
    !payload ||
    typeof payload !== 'object' ||
    !('events' in payload) ||
    !Array.isArray(payload.events)
  )
    return [];
  const cues: CaptionCue[] = [];
  for (const event of payload.events) {
    if (!Number.isFinite(event?.tStartMs) || event.tStartMs < 0 || !Array.isArray(event.segs))
      continue;
    const text = event.segs
      .map((segment: { utf8?: unknown } | null) =>
        typeof segment?.utf8 === 'string' ? segment.utf8 : '',
      )
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    const { tStartMs: startMs, dDurationMs: duration } = event;
    const endMs = Number.isFinite(duration) && duration > 0 ? startMs + duration : startMs;
    cues.push({ startMs, endMs, text });
  }
  cues.sort((a, b) => a.startMs - b.startMs);
  for (const [i, cue] of cues.entries()) {
    if (!Number.isFinite(cue.endMs) || cue.endMs === cue.startMs)
      cue.endMs = cues[i + 1]?.startMs ?? cue.startMs;
  }
  return cues;
}
