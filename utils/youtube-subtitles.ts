import {
  requestOpenOptionsPage,
  requestPageSettings,
  requestTranslation,
  watchPageSettings,
} from './messaging';
import type { PageSettings } from './settings-values';
import { createCaptionController } from './youtube-controller';
import { videoId } from './youtube-navigation';
import { mountSubtitleOverlay } from './youtube-overlay';
import { scheduleSubtitles } from './youtube-scheduler';
import { mountSubtitleButton } from './youtube-subtitle-button';

export function startSubtitles(signal: AbortSignal) {
  if (signal.aborted) return;
  const bridge = createCaptionController(signal, () => {
    if (signal.aborted) return;
    stop();
    refresh();
  });
  let settings: PageSettings | undefined;
  let enabled = false;
  let playback: { player: HTMLElement; video: HTMLVideoElement } | undefined;
  let generation = 0;
  let overlay: ReturnType<typeof mountSubtitleOverlay> | undefined;
  let scheduler: ReturnType<typeof scheduleSubtitles> | undefined;
  const { button, update, refresh } = mountSubtitleButton(
    signal,
    toggle,
    currentPlayer,
    () => overlay?.host,
  );
  function stop() {
    generation++;
    enabled = false;
    playback = undefined;
    scheduler?.stop();
    scheduler = undefined;
    overlay?.stop();
    overlay = undefined;
    update(enabled, settings?.hasApiKey);
  }
  function apply(next: PageSettings) {
    const previous = settings;
    settings = next;
    update(enabled, next.hasApiKey);
    if (!enabled) return;
    if (!next.hasApiKey) return stop();
    overlay?.setMode(next.displayMode);
    if (previous?.targetLanguage !== next.targetLanguage || previous?.model !== next.model)
      scheduler?.reset();
  }
  const unwatch = watchPageSettings(apply);
  const ready = requestPageSettings().then(
    (next) => {
      if (!signal.aborted && !settings) apply(next);
    },
    () => {},
  );
  async function toggle() {
    if (signal.aborted) return;
    if (enabled) return stop();
    const version = ++generation;
    const player = watchPlayer();
    if (!player?.contains(button)) return;
    const video = media(player);
    if (!settings) {
      await ready;
      if (
        version !== generation ||
        !settings ||
        watchPlayer() !== player ||
        media(player) !== video
      )
        return;
    }
    if (!settings.hasApiKey) return requestOpenOptionsPage().catch(() => {});
    if (!video || !player.contains(button)) return;
    playback = { player, video };
    enabled = true;
    update(enabled, settings.hasApiKey);
    const result = await bridge.requestEnglishCaptions();
    if (version !== generation) return;
    const cues = result.cues?.filter((cue) => cue.endMs > cue.startMs);
    if (!cues?.length || result.videoId !== videoId()) return stop();
    overlay = mountSubtitleOverlay(player, video, cues, settings.displayMode);
    const title = document.title.replace(/\s*-\s*YouTube\s*$/i, '').trim();
    scheduler = scheduleSubtitles(
      video,
      cues,
      title,
      requestTranslation,
      overlay.setTranslations,
      player,
    );
  }
  function watchPlayer() {
    return document.getElementById('movie_player');
  }
  function media(player: HTMLElement) {
    return (
      player.querySelector<HTMLVideoElement>('video.html5-main-video') ??
      player.querySelector('video')
    );
  }
  function currentPlayer() {
    const player = watchPlayer();
    if (
      playback &&
      (player !== playback.player ||
        media(player) !== playback.video ||
        (overlay && overlay.host.parentElement !== player))
    ) {
      stop();
    }
    return videoId() ? player : null;
  }
  signal.addEventListener(
    'abort',
    () => {
      unwatch();
      stop();
    },
    { once: true },
  );
  return { toggle };
}
