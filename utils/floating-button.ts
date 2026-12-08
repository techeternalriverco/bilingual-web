import { messages } from './messages';
import type { PageTranslator, PageTranslatorDeps } from './page-translator';
import type { PageSettings } from './settings-values';

interface FloatingButtonDeps
  extends Pick<PageTranslatorDeps, 'document' | 'getSettings' | 'watchSettings'> {
  translator: PageTranslator;
  openOptions(): Promise<void>;
  saveFloatingButtonTop(top: number): Promise<void>;
  signal: AbortSignal;
}

export function isTopFrame(win: { top: unknown; self: unknown }): boolean {
  return win.top === win.self;
}

const HOST_TAG = 'bilingual-web-floating-button';
const BUTTON_SIZE = 40;
const NEAR_DISTANCE = 48;
const DRAG_THRESHOLD = 4;

/*!
 * @license Lucide languages icon — ISC License
 * Copyright (c) 2026 Lucide Icons and Contributors
 * https://github.com/lucide-icons/lucide/blob/main/icons/languages.svg
 *
 * Permission to use, copy, modify, and/or distribute this software for any
 * purpose with or without fee is hereby granted, provided that the above
 * copyright notice and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
 * WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
 * MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
 * ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
 * WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
 * ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
 * OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
 */
const LANGUAGES_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/></svg>`;

const STYLES = `
:host {
  all: initial !important;
  position: fixed !important;
  display: block !important;
  z-index: 2147483647 !important;
  top: 0 !important;
  right: 0 !important;
  bottom: auto !important;
  left: auto !important;
  width: ${BUTTON_SIZE}px !important;
  height: 0 !important;
  margin: 0 !important;
  padding: 0 !important;
  border: 0 !important;
  pointer-events: none !important;
  direction: ltr !important;
}
[data-position] {
  position: absolute;
  right: 0;
  width: ${BUTTON_SIZE}px;
  height: ${BUTTON_SIZE}px;
  pointer-events: none;
}
button {
  all: initial;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  width: ${BUTTON_SIZE}px;
  height: ${BUTTON_SIZE}px;
  border-radius: 50%;
  border: 1px solid #d1d5db;
  background: #fff;
  color: #1f2937;
  box-shadow: 0 2px 8px #0003;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  pointer-events: auto;
  transform: translateX(50%);
  transition: transform 150ms;
}
button.near, button.dragging, :host(:hover) button, button:focus-visible { transform: translateX(0); }
@media (prefers-reduced-motion: reduce) {
  button { transition: none; }
}
button:focus-visible { outline: 2px solid #2563eb; outline-offset: 2px; }
[data-badge] {
  position: absolute;
  top: 0;
  left: 0;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #16a34a;
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
@media (prefers-color-scheme: dark) {
  button { background: #1f2937; color: #f9fafb; border-color: #4b5563; }
}
`;

/** Owns one isolated control outside body; the handle exposes the native button for tests. */
export function createFloatingButton(deps: FloatingButtonDeps): {
  button: HTMLButtonElement;
  wrapper: HTMLDivElement;
} {
  const { document, translator, signal } = deps;
  const host = document.createElement(HOST_TAG);
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = document.createElement('style');
  style.textContent = STYLES;
  const button = document.createElement('button');
  button.type = 'button';
  button.setAttribute('aria-label', messages.translatePage);
  button.innerHTML = LANGUAGES_ICON;
  const wrapper = document.createElement('div');
  wrapper.setAttribute('data-position', '');
  wrapper.append(button);
  shadow.append(style, wrapper);
  const badge = document.createElement('span');
  badge.setAttribute('data-badge', '');
  badge.setAttribute('aria-hidden', 'true');
  badge.innerHTML =
    '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5"><path d="m2 5 2 2 4-4"/></svg>';

  let settings: PageSettings | undefined;
  let translatorReady = false;
  let gesture:
    | { pointerId: number; startY: number; startTop: number; dragging: boolean }
    | undefined;
  let deferredPosition = false;
  let suppressClick = false;
  function applyPosition() {
    if (gesture) return;
    const height = document.defaultView?.innerHeight ?? 0;
    wrapper.style.top = `${Math.max(
      0,
      Math.min(
        height - BUTTON_SIZE,
        (settings?.floatingButtonTop ?? 0.5) * height - BUTTON_SIZE / 2,
      ),
    )}px`;
  }
  function cancelDrag() {
    const pointerId = gesture?.pointerId;
    gesture = undefined;
    suppressClick = false;
    button.classList.remove('dragging');
    if (pointerId !== undefined && button.hasPointerCapture(pointerId)) {
      button.releasePointerCapture(pointerId);
    }
    applyPosition();
  }
  function renderState() {
    applyPosition();
    const translated = translator.getState() === 'translated';
    button.setAttribute('aria-pressed', String(translated));
    button.title = !settings?.hasApiKey
      ? messages.noApiKeyPrompt
      : translated
        ? messages.showOriginal
        : messages.translatePage;
    if (translated) button.append(badge);
    else badge.remove();
    if (
      !signal.aborted &&
      translatorReady &&
      settings?.floatingButtonEnabled &&
      translator.getSiteRule() !== 'never' &&
      !document.fullscreenElement
    ) {
      if (!host.isConnected) document.documentElement.append(host);
    } else {
      cancelDrag();
      host.remove();
    }
  }
  renderState();
  if (signal.aborted) return { button, wrapper };
  const unlisten = translator.onStateChange(renderState);
  document.addEventListener('fullscreenchange', renderState, { signal });
  document.defaultView?.addEventListener('resize', applyPosition, { signal });
  const clearNear = () => button.classList.remove('near');
  const onPointerOut = (event: MouseEvent) => {
    if (event.relatedTarget === null) clearNear();
  };
  document.addEventListener('pointerout', onPointerOut, { capture: true, passive: true, signal });
  document.addEventListener('mouseout', onPointerOut, { capture: true, passive: true, signal });
  document.defaultView?.addEventListener('blur', clearNear, { signal });
  document.addEventListener(
    'pointermove',
    (event) => {
      if (!host.isConnected) return;
      // CSSOM exposes the scrollbar-free viewport on body in quirks mode, root otherwise.
      const viewport =
        document.compatMode === 'BackCompat'
          ? (document.body ?? document.documentElement)
          : document.documentElement;
      const { clientWidth, clientHeight } = viewport;
      const inViewport =
        event.clientX >= 0 &&
        event.clientX <= clientWidth &&
        event.clientY >= 0 &&
        event.clientY <= clientHeight;
      const dx = Math.max(clientWidth - BUTTON_SIZE / 2 - event.clientX, 0);
      const centreY = Number.parseFloat(wrapper.style.top) + BUTTON_SIZE / 2;
      const dy = Math.max(Math.abs(event.clientY - centreY) - BUTTON_SIZE / 2, 0);
      button.classList.toggle('near', inViewport && Math.hypot(dx, dy) <= NEAR_DISTANCE);
    },
    { capture: true, passive: true, signal },
  );
  void translator.ready.then(() => {
    translatorReady = true;
    renderState();
  });
  const unwatch = deps.watchSettings((next) => {
    if (signal.aborted) return;
    settings = next;
    if (gesture) deferredPosition = true;
    renderState();
  });
  void deps.getSettings().then(
    (read) => {
      if (signal.aborted) return;
      settings ??= read;
      renderState();
    },
    () => {},
  );
  let pending = false;
  button.addEventListener(
    'pointerdown',
    (event) => {
      event.stopPropagation();
      if (event.button !== 0 || gesture) return;
      suppressClick = false;
      deferredPosition = false;
      gesture = {
        pointerId: event.pointerId,
        startY: event.clientY,
        startTop: Number.parseFloat(wrapper.style.top),
        dragging: false,
      };
      button.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  button.addEventListener(
    'pointermove',
    (event) => {
      event.stopPropagation();
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      if (!gesture.dragging && Math.abs(event.clientY - gesture.startY) <= DRAG_THRESHOLD) return;
      gesture.dragging = true;
      button.classList.add('dragging');
      const height = document.defaultView?.innerHeight ?? 0;
      wrapper.style.top = `${Math.max(
        0,
        Math.min(height - BUTTON_SIZE, gesture.startTop + event.clientY - gesture.startY),
      )}px`;
    },
    { signal },
  );
  button.addEventListener(
    'pointerup',
    (event) => {
      event.stopPropagation();
      if (!gesture || gesture.pointerId !== event.pointerId) return;
      if (gesture.dragging) {
        suppressClick = true;
        const height = document.defaultView?.innerHeight ?? 0;
        const top =
          height > 0
            ? Math.min(1, (Number.parseFloat(wrapper.style.top) + BUTTON_SIZE / 2) / height)
            : 0.5;
        if (settings && !deferredPosition) settings = { ...settings, floatingButtonTop: top };
        void deps.saveFloatingButtonTop(top).catch(() => {});
      }
      gesture = undefined;
      button.classList.remove('dragging');
      button.releasePointerCapture(event.pointerId);
      applyPosition();
    },
    { signal },
  );
  const cancelGesture = (event: PointerEvent) => {
    event.stopPropagation();
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    cancelDrag();
  };
  button.addEventListener('pointercancel', cancelGesture, { signal });
  button.addEventListener('lostpointercapture', cancelGesture, { signal });
  button.addEventListener(
    'click',
    (event) => {
      event.stopPropagation();
      if (suppressClick && event.detail !== 0) {
        suppressClick = false;
        return;
      }
      if (pending || !settings) return;
      pending = true;
      const action = settings.hasApiKey ? translator.toggle() : deps.openOptions();
      void action
        .catch(() => {})
        .finally(() => {
          pending = false;
        });
    },
    { signal },
  );
  for (const element of document.querySelectorAll(HOST_TAG)) element.remove();
  signal.addEventListener(
    'abort',
    () => {
      host.remove();
      unlisten();
      unwatch();
    },
    { once: true },
  );
  return { button, wrapper };
}
