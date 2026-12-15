import type { TranslateRequest, TranslateResponse } from './translation-service';
import type { CaptionCue } from './youtube-captions';

export function scheduleSubtitles(
  video: EventTarget & { readonly currentTime: number },
  cues: CaptionCue[],
  title: string,
  translate: (request: TranslateRequest) => Promise<TranslateResponse>,
  render: (translations: TranslateResponse) => void,
) {
  const cueAt = (i: number) => cues[i] as CaptionCue;
  const submitted = new Set<number>();
  let active: number[] | undefined;
  let translations: TranslateResponse = {};
  async function pump() {
    if (active) return;
    const now = video.currentTime * 1000;
    const first = cues.findIndex((cue) => cue.endMs > now);
    if (first < 0) return;
    const indices: number[] = [];
    let remaining = 40;
    for (let i = first; i < cues.length && remaining && indices.length < 20; i++) {
      if (cueAt(i).startMs > now + 180000) break;
      if (cueAt(i).endMs <= now) continue;
      remaining--;
      if (!submitted.has(i)) indices.push(i);
    }
    if (!indices.length) return;
    active = indices;
    const generation = translations;
    for (const i of indices) submitted.add(i);
    const context = cues
      .slice(0, indices[0])
      .map((c) => c.text)
      .filter((text) => text.trim())
      .slice(-3);
    try {
      const result = await translate({
        kind: 'subtitle',
        title,
        ...(context.length ? { context } : {}),
        paragraphs: indices.map((i) => ({ id: String(i), text: cueAt(i).text })),
      });
      if (generation === translations) render(Object.assign(translations, result));
    } catch {}
    if (active !== indices) return;
    active = undefined;
    void pump();
  }
  function seek() {
    const now = video.currentTime * 1000;
    if (active) {
      const first = cues.findIndex(
        (cue, i) => cue.endMs > now && (!submitted.has(i) || active?.includes(i)),
      );
      if (active.includes(first)) return;
    }
    active = undefined;
    void pump();
  }
  video.addEventListener('timeupdate', pump);
  video.addEventListener('seeked', seek);
  void pump();
  return {
    reset() {
      translations = {};
      render(translations);
      submitted.clear();
      active = undefined;
      void pump();
    },
    stop() {
      translations = {};
      active = undefined;
      video.removeEventListener('timeupdate', pump);
      video.removeEventListener('seeked', seek);
    },
  };
}
