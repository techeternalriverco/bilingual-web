import { afterEach, expect, it } from 'vitest';
import { visibleCueText } from './testing/visible-cues';
import { mountSubtitleOverlay } from './youtube-overlay';

afterEach(() => document.body.replaceChildren());

function setup() {
  const player = document.createElement('div');
  player.className = 'html5-video-player';
  const video = document.createElement('video');
  const native = document.createElement('div');
  native.className = 'ytp-caption-window-container';
  player.append(video, native);
  document.body.append(player);
  const overlay = mountSubtitleOverlay(
    player,
    video,
    [
      { startMs: 0, endMs: 1000, text: '<b>Hello</b>' },
      { startMs: 3000, endMs: 4000, text: 'Next cue' },
    ],
    'bilingual',
  );
  const host = player.querySelector<HTMLElement>('[data-bw-subtitles]')!;
  const visible = () => visibleCueText(host.shadowRoot!);
  return { player, video, native, overlay, host, visible };
}

it('shows safe English above translations and follows playback and mode immediately', () => {
  const { overlay, video, visible, host } = setup();
  expect(visible()).toBe('<b>Hello</b>');
  overlay.setMode('translationOnly');
  expect(visible()).toBe('<b>Hello</b>');
  overlay.setTranslations({ '0': '<i>你好</i>' });
  expect(visible()).toBe('<i>你好</i>');
  overlay.setMode('bilingual');
  expect(visible()).toBe('<b>Hello</b><i>你好</i>');
  expect(host.shadowRoot!.querySelector('b,i')).toBeNull();
  video.currentTime = 1;
  video.dispatchEvent(new Event('timeupdate'));
  expect(visible()).toBe('');
  video.currentTime = 0;
  video.dispatchEvent(new Event('seeked'));
  expect(visible()).toBe('<b>Hello</b><i>你好</i>');
  overlay.stop();
  expect(host.isConnected).toBe(false);
});

it('hides existing and future native captions only while mounted', () => {
  const { player, native, overlay } = setup();
  expect(getComputedStyle(native).visibility).toBe('hidden');
  const later = native.cloneNode() as HTMLElement;
  player.append(later);
  expect(getComputedStyle(later).visibility).toBe('hidden');
  overlay.stop();
  expect(getComputedStyle(native).visibility).toBe('visible');
  expect(getComputedStyle(later).visibility).toBe('visible');
  expect(player.querySelector('style')).toBeNull();
});

it('keeps English readable when a translation is blank', () => {
  const { visible, overlay } = setup();
  overlay.setMode('translationOnly');
  overlay.setTranslations({ 0: '  ' });
  expect(visible()).toBe('<b>Hello</b>');
  overlay.stop();
});

it.each([
  [2, ''],
  [3, 'Next cue'],
] as const)(
  'restores native captions during ads and redraws at %i seconds',
  async (time, expected) => {
    const { player, video, native, overlay, visible } = setup();
    player.classList.add('ad-showing');
    await Promise.resolve();
    expect(getComputedStyle(native).visibility).toBe('visible');
    video.currentTime = time;
    player.classList.remove('ad-showing');
    await Promise.resolve();
    expect(visible()).toBe(expected);
    video.currentTime = 3;
    video.dispatchEvent(new Event('timeupdate'));
    expect(visible()).toBe('Next cue');
    expect(getComputedStyle(native).visibility).toBe('hidden');
    overlay.stop();
  },
);

it('reports HTTP failures in a polite status', () => {
  const { host, overlay } = setup();
  overlay.setFailure({ type: 'http', status: 503 }, false, () => {});
  const status = host.shadowRoot!.querySelector('[role=status]');
  expect(status?.textContent).toContain('OpenRouter error (HTTP 503).');
  expect(status?.getAttribute('aria-live')).toBe('polite');
  const observer = new MutationObserver(() => {});
  observer.observe(host.shadowRoot!, { childList: true, subtree: true, attributes: true });
  overlay.setFailure({ type: 'http', status: 503 }, false, () => {});
  expect(observer.takeRecords()).toHaveLength(0);
  observer.disconnect();
  overlay.stop();
});
