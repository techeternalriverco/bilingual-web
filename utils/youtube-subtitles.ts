import { messages } from './messages';
import {
  requestOpenOptionsPage,
  requestPageSettings,
  requestTranslation,
  requestYouTubeBridge,
  watchPageSettings,
} from './messaging';
import type { PageSettings } from './settings-values';
import { createCaptionController } from './youtube-controller';
import { videoId } from './youtube-navigation';
import { mountSubtitleNotice, mountSubtitleOverlay } from './youtube-overlay';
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
  let notice: ReturnType<typeof mountSubtitleNotice> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let scheduler: ReturnType<typeof scheduleSubtitles> | undefined;
  const { button, update, refresh } = mountSubtitleButton(
    signal,
    toggle,
    currentPlayer,
    () => overlay?.host ?? notice?.host,
  );
  function clearNotice() {
    if (!notice) return;
    clearTimeout(timer);
    notice.stop();
    notice = undefined;
    update(enabled, settings?.hasApiKey);
  }
  function showNotice(player: HTMLElement, text: string) {
    stop();
    notice = mountSubtitleNotice(player, text);
    button.title = text;
    timer = setTimeout(clearNotice, 5000);
  }
  function stop() {
    clearNotice();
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
    if (!next.hasApiKey || previous?.targetLanguage !== next.targetLanguage) clearNotice();
    if (!notice) update(enabled, next.hasApiKey);
    if (!enabled) return;
    if (!next.hasApiKey) return stop();
    if (next.targetLanguage === 'en' && playback)
      return showNotice(playback.player, messages.subtitleTargetAlreadyEnglish);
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
    clearNotice();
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
    if (settings.targetLanguage === 'en')
      return showNotice(player, messages.subtitleTargetAlreadyEnglish);
    if (!player.contains(button)) return;
    if (!video) return showNotice(player, messages.subtitleReloadTab);
    playback = { player, video };
    enabled = true;
    update(enabled, settings.hasApiKey);
    const current = () =>
      version === generation &&
      !signal.aborted &&
      watchPlayer() === player &&
      media(player) === video;
    const result = await bridge.requestEnglishCaptions(
      async () => current() && (await requestYouTubeBridge()) && current(),
    );
    if (version !== generation) return;
    const cues = result.cues?.filter((cue) => cue.endMs > cue.startMs);
    if (result.videoId !== videoId()) return stop();
    if (result.reason === 'no-english-track' || (result.status === 'ready' && !cues?.length))
      return showNotice(player, messages.subtitleNoEnglishCaptions);
    if (result.reason === 'timeout' || result.reason === 'player-unavailable')
      return showNotice(player, messages.subtitleReloadTab);
    if (!cues?.length) return stop();
    overlay = mountSubtitleOverlay(player, video, cues, settings.displayMode, () =>
      scheduler?.resume(),
    );
    const title = document.title.replace(/\s*-\s*YouTube\s*$/i, '').trim();
    scheduler = scheduleSubtitles(
      video,
      cues,
      title,
      requestTranslation,
      overlay.setTranslations,
      () => player.classList.contains('ad-showing'),
      overlay.setFailure,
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
    if (notice && notice.host.parentElement !== player) clearNotice();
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
