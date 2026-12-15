import { afterEach, expect, it } from 'vitest';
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
    [{ startMs: 0, endMs: 1000, text: '<b>Hello</b>' }],
    'bilingual',
  );
  const host = player.querySelector<HTMLElement>('[data-bw-subtitles]')!;
  const box = host.shadowRoot!.querySelector('div')!;
  return { player, video, native, overlay, host, box, container: box.parentElement! };
}

it('shows safe English above translations and follows playback and mode immediately', () => {
  const { overlay, video, box, host } = setup();
  expect(box.textContent).toBe('<b>Hello</b>');
  overlay.setMode('translationOnly');
  expect(box.textContent).toBe('<b>Hello</b>');
  overlay.setTranslations({ '0': '<i>你好</i>' });
  expect(box.textContent).toBe('<i>你好</i>');
  overlay.setMode('bilingual');
  expect([...box.children].map((line) => line.textContent)).toEqual([
    '<b>Hello</b>',
    '<i>你好</i>',
  ]);
  expect(box.querySelector('b,i')).toBeNull();
  video.currentTime = 1;
  video.dispatchEvent(new Event('timeupdate'));
  expect(box.hidden).toBe(true);
  video.currentTime = 0;
  video.dispatchEvent(new Event('seeked'));
  expect(box.hidden).toBe(false);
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
  const { box, overlay } = setup();
  overlay.setMode('translationOnly');
  overlay.setTranslations({ 0: '  ' });
  expect(box.textContent).toBe('<b>Hello</b>');
  overlay.stop();
});

it('hides only main captions during ads and restores at the new playback time', async () => {
  const { player, video, native, overlay, host, box } = setup();
  player.classList.add('ad-showing');
  await Promise.resolve();
  expect(host.hidden).toBe(true);
  expect(getComputedStyle(native).visibility).toBe('visible');
  video.currentTime = 2;
  player.classList.remove('ad-showing');
  await Promise.resolve();
  expect(host.hidden).toBe(false);
  expect(box.hidden).toBe(true);
  expect(getComputedStyle(native).visibility).toBe('hidden');
  overlay.stop();
});

it('lifts above visible controls and settles when they hide', async () => {
  const { player, container: box, overlay } = setup();
  expect(parseFloat(box.style.bottom)).toBeGreaterThanOrEqual(80);
  player.classList.add('ytp-autohide');
  await Promise.resolve();
  expect(box.style.bottom).toBe('12px');
  player.classList.remove('ytp-autohide');
  await Promise.resolve();
  expect(box.style.bottom).toBe('88px');
  overlay.stop();
});

it('hides interactive failure feedback with main captions during ads', async () => {
  const { player, host, box, overlay } = setup();
  overlay.setFailure({ type: 'http', status: 503 }, false, () => {});
  const bar = host.shadowRoot!.querySelector<HTMLElement>('[role=status]')!;
  expect(bar.textContent).toContain('OpenRouter error (HTTP 503).');
  expect(bar.style.pointerEvents).toBe('auto');
  expect(box.style.pointerEvents).toBe('none');
  expect(host.style.pointerEvents).toBe('none');
  player.classList.add('ad-showing');
  await Promise.resolve();
  expect(host.hidden).toBe(true);
  player.classList.remove('ad-showing');
  await Promise.resolve();
  expect(host.hidden).toBe(false);
  expect(bar.isConnected).toBe(true);
  overlay.stop();
});
