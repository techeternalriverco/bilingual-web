import { type Failure, toFailure } from './translation-failure';
import type { TranslateRequest, TranslateResponse } from './translation-service';
import type { CaptionCue } from './youtube-captions';

const BATCH_SIZE = 10;

export function scheduleSubtitles(
  video: EventTarget & { readonly currentTime: number },
  cues: CaptionCue[],
  title: string,
  translate: (request: TranslateRequest) => Promise<TranslateResponse>,
  render: (translations: TranslateResponse) => void,
  adPlaying: () => boolean = () => false,
  status?: (failure: Failure | undefined, busy: boolean, retry: () => void) => void,
) {
  const cueAt = (i: number) => cues[i] as CaptionCue;
  const submitted = new Set<number>();
  const recovered = new Set<number>();
  const pending = new Set<number>();
  let translations: TranslateResponse = {};
  const failed = new Set<number>();
  let latest: Failure | undefined;
  let blocking: Failure | undefined;
  let retryBlock: Failure | undefined;
  const retrying = new Set<number>();
  function notify() {
    const now = video.currentTime * 1000;
    function hasActive(indices: Set<number>) {
      for (const i of indices) {
        if (cueAt(i).startMs <= now && now < cueAt(i).endMs) return true;
      }
      return false;
    }
    const visible = hasActive(failed) || hasActive(retrying);
    status?.(blocking ?? retryBlock ?? (visible ? latest : undefined), retrying.size > 0, retry);
  }
  function retry() {
    if (retrying.size || !failed.size || adPlaying()) return;
    const now = video.currentTime * 1000;
    const upcoming: number[] = [];
    const expired: number[] = [];
    for (const i of [...failed].sort((a, b) => a - b)) {
      if (cueAt(i).endMs > now) upcoming.push(i);
      else expired.push(i);
      retrying.add(i);
    }
    failed.clear();
    retryBlock = blocking;
    blocking = undefined;
    notify();
    for (const indices of [upcoming, expired]) {
      for (let i = 0; i < indices.length; i += BATCH_SIZE)
        void send(indices.slice(i, i + BATCH_SIZE));
    }
  }
  function pump() {
    if (adPlaying()) return;
    const now = video.currentTime * 1000;
    const first = cues.findIndex((cue) => cue.endMs > now);
    if (first < 0) return;
    const indices: number[] = [];
    let remaining = 40;
    let waiting = false;
    for (let i = first; i < cues.length && remaining && indices.length < BATCH_SIZE; i++) {
      if (cueAt(i).startMs > now + 180000) break;
      if (cueAt(i).endMs <= now) continue;
      remaining--;
      if (!indices.length && pending.has(i)) waiting = true;
      if (submitted.has(i)) continue;
      if (!indices.length && waiting && cueAt(i).startMs > now) return;
      indices.push(i);
    }
    if (!indices.length) return;
    void send(indices);
  }
  async function send(indices: number[]) {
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
    let missing: number[] = [];
    let failure: Failure = { type: 'badResponse' };
    let split = false;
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
        if (typeof text === 'string' && text.trim()) {
          translations[i] = text;
          retrying.delete(i);
        } else missing.push(i);
      }
      render(translations);
    } catch (error) {
      if (generation !== translations) return;
      failure = toFailure(error);
      missing = indices;
      split = failure.type === 'badResponse' && indices.length > 1;
    }
    if (generation !== translations) return;
    for (const i of indices) pending.delete(i);
    const canRecover = !adPlaying() && (split || missing.length < indices.length);
    const eligible: number[] = [];
    for (const i of missing) {
      if (canRecover && !recovered.has(i)) {
        recovered.add(i);
        eligible.push(i);
      } else {
        if (failure.type === 'invalidKey' || failure.type === 'insufficientCredits')
          blocking = failure;
        else latest = failure;
        retrying.delete(i);
        failed.add(i);
      }
    }
    if (eligible.length) {
      const middle = split ? Math.ceil(eligible.length / 2) : eligible.length;
      const batches =
        eligible.length > middle ? [eligible.slice(0, middle), eligible.slice(middle)] : [eligible];
      for (const batch of batches) void send(batch);
    }
    if (!retrying.size) retryBlock = undefined;
    notify();
    void pump();
  }
  function updatePlayback() {
    if (adPlaying()) return;
    notify();
    pump();
  }
  video.addEventListener('timeupdate', updatePlayback);
  video.addEventListener('seeked', updatePlayback);
  void pump();
  function clearFailures() {
    recovered.clear();
    failed.clear();
    latest = undefined;
    blocking = undefined;
    retryBlock = undefined;
    retrying.clear();
    notify();
  }
  return {
    resume: updatePlayback,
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
      translations = {};
      pending.clear();
      video.removeEventListener('timeupdate', updatePlayback);
      video.removeEventListener('seeked', updatePlayback);
    },
  };
}
