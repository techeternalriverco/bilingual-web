import type { TranslateRequest, TranslateResponse } from './translation-service';
import type { CaptionCue } from './youtube-captions';

export function scheduleSubtitles(
  video: EventTarget & { readonly currentTime: number },
  cues: CaptionCue[],
  title: string,
  translate: (request: TranslateRequest) => Promise<TranslateResponse>,
  render: (translations: TranslateResponse) => void,
  player?: HTMLElement,
) {
  const cueAt = (i: number) => cues[i] as CaptionCue;
  const submitted = new Set<number>();
  const pending = new Set<number>();
  let translations: TranslateResponse = {};
  const adPlaying = () => player?.classList.contains('ad-showing');
  let paused = adPlaying();
  const observer =
    player &&
    new MutationObserver(() => {
      const wasPaused = paused;
      paused = adPlaying();
      if (wasPaused && !paused) void pump();
    });
  if (player) observer?.observe(player, { attributeFilter: ['class'] });
  async function pump() {
    if (adPlaying()) return;
    const now = video.currentTime * 1000;
    const first = cues.findIndex((cue) => cue.endMs > now);
    if (first < 0) return;
    const indices: number[] = [];
    let remaining = 40;
    let waiting = false;
    for (let i = first; i < cues.length && remaining && indices.length < 20; i++) {
      if (cueAt(i).startMs > now + 180000) break;
      if (cueAt(i).endMs <= now) continue;
      remaining--;
      if (!indices.length && pending.has(i)) waiting = true;
      if (submitted.has(i)) continue;
      if (!indices.length && waiting && cueAt(i).startMs > now) return;
      indices.push(i);
    }
    if (!indices.length) return;
    const generation = translations;
    for (const i of indices) {
      submitted.add(i);
      pending.add(i);
    }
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
    if (generation !== translations) return;
    for (const i of indices) pending.delete(i);
    void pump();
  }
  video.addEventListener('timeupdate', pump);
  video.addEventListener('seeked', pump);
  void pump();
  return {
    reset() {
      translations = {};
      render(translations);
      submitted.clear();
      pending.clear();
      void pump();
    },
    stop() {
      observer?.disconnect();
      translations = {};
      pending.clear();
      video.removeEventListener('timeupdate', pump);
      video.removeEventListener('seeked', pump);
    },
  };
}
