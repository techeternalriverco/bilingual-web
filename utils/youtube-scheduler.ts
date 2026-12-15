import { type Failure, toFailure } from './translation-failure';
import type { TranslateRequest, TranslateResponse } from './translation-service';
import type { CaptionCue } from './youtube-captions';

export function scheduleSubtitles(
  video: EventTarget & { readonly currentTime: number },
  cues: CaptionCue[],
  title: string,
  translate: (request: TranslateRequest) => Promise<TranslateResponse>,
  render: (translations: TranslateResponse) => void,
  player?: HTMLElement,
  status?: (failure: Failure | undefined, busy: boolean, retry: () => void) => void,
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
  const failed = new Set<number>();
  let latest: Failure | undefined;
  let retrying = 0;
  function notify() {
    status?.(failed.size || retrying ? latest : undefined, retrying > 0, retry);
  }
  function retry() {
    if (retrying || !failed.size || adPlaying()) return;
    const indices = [...failed].sort((a, b) => a - b);
    failed.clear();
    retrying = Math.ceil(indices.length / 20);
    notify();
    for (let i = 0; i < indices.length; i += 20) void send(indices.slice(i, i + 20), true);
  }
  function pump() {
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
    void send(indices, false);
  }
  async function send(indices: number[], isRetry: boolean) {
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
      if (generation !== translations) return;
      for (const i of indices) {
        const text = result[i];
        if (typeof text === 'string') translations[i] = text;
        else {
          latest = { type: 'badResponse' };
          failed.add(i);
        }
      }
      render(translations);
    } catch (error) {
      if (generation !== translations) return;
      latest = toFailure(error);
      for (const i of indices) failed.add(i);
    }
    if (generation !== translations) return;
    for (const i of indices) pending.delete(i);
    if (isRetry) retrying--;
    notify();
    void pump();
  }
  video.addEventListener('timeupdate', pump);
  video.addEventListener('seeked', pump);
  void pump();
  function clearFailures() {
    failed.clear();
    latest = undefined;
    retrying = 0;
    notify();
  }
  return {
    reset() {
      clearFailures();
      translations = {};
      render(translations);
      submitted.clear();
      pending.clear();
      void pump();
    },
    stop() {
      clearFailures();
      observer?.disconnect();
      translations = {};
      pending.clear();
      video.removeEventListener('timeupdate', pump);
      video.removeEventListener('seeked', pump);
    },
  };
}
