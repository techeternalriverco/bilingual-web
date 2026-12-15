import type { DisplayMode } from './settings-values';
import type { TranslateResponse } from './translation-service';
import type { CaptionCue } from './youtube-captions';

function createLayer(player: HTMLElement, onChange?: () => void) {
  const host = document.createElement('div');

  host.style.cssText = 'pointer-events:none; position:absolute; inset:0; z-index: 50;';
  const box = document.createElement('div');
  box.className = 'notranslate';
  box.style.cssText =
    'position:absolute; left:50%; transform:translateX(-50%); width:max-content; max-width:90%; text-align:center; background:rgba(0,0,0,.75); color:white; padding:.15em .4em; line-height:1.3; overflow-wrap:anywhere;';
  const motion = document.createElement('style');
  motion.textContent =
    '@media (prefers-reduced-motion: no-preference) { .notranslate { transition: bottom 180ms ease } }';
  host.attachShadow({ mode: 'open' }).append(box, motion);
  host.style.containerType = 'inline-size';
  box.style.fontSize = 'clamp(14px, 2.5cqw, 56px)';
  function syncPlayer() {
    box.style.bottom = player.classList.contains('ytp-autohide') ? '12px' : '88px';
    onChange?.();
  }
  const observer = new MutationObserver(syncPlayer);
  observer.observe(player, { attributeFilter: ['class'] });
  return { host, box, syncPlayer, observer };
}
export function mountSubtitleNotice(player: HTMLElement, text: string) {
  const { host, box, syncPlayer, observer } = createLayer(player);
  host.dataset.bwSubtitleNotice = '';
  box.setAttribute('role', 'status');
  box.setAttribute('aria-live', 'polite');
  box.style.fontSize = '16px';
  box.style.borderRadius = '8px';
  box.textContent = text;
  player.append(host);
  syncPlayer();
  return {
    host,
    text,
    stop() {
      observer.disconnect();
      host.remove();
    },
  };
}
export function mountSubtitleOverlay(
  player: HTMLElement,
  video: HTMLVideoElement,
  cues: CaptionCue[],
  mode: DisplayMode,
) {
  for (const stale of player.querySelectorAll('[data-bw-subtitles]')) stale.remove();
  const { host, box, syncPlayer, observer } = createLayer(player, () => {
    host.hidden = player.classList.contains('ad-showing');
    if (!host.hidden) render();
  });
  host.dataset.bwSubtitles = '';
  const style = document.createElement('style');
  style.textContent =
    '.html5-video-player:not(.ad-showing):has(> [data-bw-subtitles]) .ytp-caption-window-container {visibility:hidden !important; opacity:0 !important}';
  host.append(style);
  player.append(host);
  let translations: TranslateResponse = {};
  function line(text: string) {
    const row = document.createElement('div');
    row.textContent = text;
    box.append(row);
  }
  function render() {
    const now = video.currentTime * 1000;
    box.replaceChildren();
    cues.forEach((cue, i) => {
      if (cue.startMs > now || cue.endMs <= now) return;
      const translation = translations[i]?.trim();
      if (!translation || mode === 'bilingual') line(cue.text);
      if (translation) line(translation);
    });
    box.hidden = !box.childElementCount;
  }
  video.addEventListener('timeupdate', render);
  video.addEventListener('seeked', render);
  syncPlayer();
  return {
    host,
    setMode(next: DisplayMode) {
      mode = next;
      render();
    },
    setTranslations(next: TranslateResponse) {
      translations = next;
      render();
    },
    stop() {
      observer.disconnect();
      video.removeEventListener('timeupdate', render);
      video.removeEventListener('seeked', render);
      host.remove();
    },
  };
}
