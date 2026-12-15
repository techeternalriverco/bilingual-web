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
import { createSubtitleButton } from './youtube-subtitle-button';

export function startSubtitles(signal: AbortSignal) {
  if (signal.aborted) return;
  const bridge = createCaptionController(signal, () => {
    if (signal.aborted) return;
    stop();
    mount();
  });
  const { button, update } = createSubtitleButton(signal, toggle);
  let settings: PageSettings | undefined;
  let enabled = false;
  let playback: { player: HTMLElement; video: HTMLVideoElement } | undefined;
  let generation = 0;
  let overlay: ReturnType<typeof mountSubtitleOverlay> | undefined;
  let scheduler: ReturnType<typeof scheduleSubtitles> | undefined;
  function removeCopies(root: ParentNode) {
    for (const node of root.querySelectorAll('[data-bw-subtitle-button],[data-bw-subtitles]')) {
      if (node !== button && node !== overlay?.host) node.remove();
    }
  }
  removeCopies(document);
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
    if (!settings) await ready;
    if (version !== generation || !settings) return;
    if (!settings.hasApiKey) return requestOpenOptionsPage().catch(() => {});
    const player = watchPlayer();
    const video = player && media(player);
    if (!player?.contains(button) || !video) return;
    playback = { player, video };
    enabled = true;
    update(enabled, settings.hasApiKey);
    const result = await bridge.requestEnglishCaptions();
    if (version !== generation) return;
    if (!result.cues?.length || result.videoId !== videoId()) return stop();
    overlay = mountSubtitleOverlay(player, video, result.cues, settings.displayMode);
    const title = document.title.replace(/\s*-\s*YouTube\s*$/i, '').trim();
    scheduler = scheduleSubtitles(
      video,
      result.cues,
      title,
      requestTranslation,
      overlay.setTranslations,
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
  function mount() {
    const player = watchPlayer();
    if (
      playback &&
      (player !== playback.player ||
        media(player) !== playback.video ||
        (overlay && overlay.host.parentElement !== player))
    ) {
      stop();
    }
    if (player) removeCopies(player);
    if (!videoId()) return button.remove();
    const controls = player?.querySelector('.ytp-right-controls');
    if (!controls) return button.remove();
    const cc = controls.querySelector('.ytp-subtitles-button');
    if (cc) {
      if (cc.nextElementSibling !== button) cc.after(button);
    } else if (!controls.contains(button)) controls.append(button);
  }
  const observer = new MutationObserver(mount);
  observer.observe(document, { childList: true, subtree: true });
  mount();
  signal.addEventListener(
    'abort',
    () => {
      unwatch();
      observer.disconnect();
      stop();
      button.remove();
      removeCopies(document);
    },
    { once: true },
  );
  return { toggle };
}
