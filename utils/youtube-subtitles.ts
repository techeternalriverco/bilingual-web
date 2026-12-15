import { messages } from './messages';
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

export function startSubtitles(signal: AbortSignal) {
  if (signal.aborted) return;
  const bridge = createCaptionController(signal, () => {
    if (signal.aborted) return;
    stop();
    mount();
  });
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.bwSubtitleButton = '';
  button.className = 'ytp-button';
  button.setAttribute('aria-label', messages.subtitleLabel);
  button.setAttribute('aria-pressed', 'false');
  button.title = messages.subtitleOn;
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 36 36');
  icon.setAttribute('aria-hidden', 'true');
  const lines = document.createElementNS(icon.namespaceURI, 'path');
  lines.setAttribute('fill', 'currentColor');
  lines.setAttribute('d', 'M6 9h24v18H6z M8 11v14h20V11z M11 15h14v2H11z M13 20h10v2H13z');
  lines.setAttribute('fill-rule', 'evenodd');
  icon.append(lines);
  button.append(icon);
  for (const stale of document.querySelectorAll('[data-bw-subtitle-button],[data-bw-subtitles]'))
    stale.remove();
  let settings: PageSettings | undefined;
  let enabled = false;
  let playback: { player: HTMLElement; video: HTMLVideoElement } | undefined;
  let generation = 0;
  let overlay: ReturnType<typeof mountSubtitleOverlay> | undefined;
  let scheduler: ReturnType<typeof scheduleSubtitles> | undefined;
  function update() {
    button.setAttribute('aria-pressed', String(enabled));
    button.title =
      settings?.hasApiKey === false
        ? messages.noApiKeyPrompt
        : enabled
          ? messages.subtitleOff
          : messages.subtitleOn;
    button.style.boxShadow = enabled ? 'inset 0 -3px #f33' : '';
  }
  function stop() {
    generation++;
    enabled = false;
    playback = undefined;
    scheduler?.stop();
    scheduler = undefined;
    overlay?.stop();
    overlay = undefined;
    update();
  }
  function apply(next: PageSettings) {
    const previous = settings;
    settings = next;
    update();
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
  button.addEventListener(
    'click',
    async (event) => {
      event.stopPropagation();
      if (!event.isTrusted || !navigator.userActivation.isActive) return;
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
      update();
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
    },
    { signal },
  );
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
    if (playback && (player !== playback.player || media(player) !== playback.video)) {
      stop();
      for (const stale of player?.querySelectorAll('[data-bw-subtitles]') ?? []) stale.remove();
    }
    if (!videoId()) return button.remove();
    const controls = player?.querySelector('.ytp-right-controls');
    if (!controls) return button.remove();
    for (const copy of controls.querySelectorAll('[data-bw-subtitle-button]')) {
      if (copy !== button) copy.remove();
    }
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
    },
    { once: true },
  );
}
