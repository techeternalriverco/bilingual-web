import { messages } from './messages';

export function mountSubtitleButton(
  signal: AbortSignal,
  activate: () => void,
  getPlayer: () => HTMLElement | null,
  getOverlay: () => HTMLElement | undefined,
) {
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

  function update(enabled: boolean, hasApiKey?: boolean) {
    button.setAttribute('aria-pressed', String(enabled));
    button.title =
      hasApiKey === false
        ? messages.noApiKeyPrompt
        : enabled
          ? messages.subtitleOff
          : messages.subtitleOn;
    button.style.boxShadow = enabled ? 'inset 0 -3px #f33' : '';
  }

  button.addEventListener(
    'click',
    (event) => {
      event.stopPropagation();
      if (event.isTrusted && navigator.userActivation.isActive) activate();
    },
    { signal },
  );
  const selector = '[data-bw-subtitle-button],[data-bw-subtitles],[data-bw-subtitle-notice]';
  function removeCopy(node: Element) {
    if (node !== button && node !== getOverlay()) node.remove();
  }
  function removeCopies(root: Document | Element) {
    if (root instanceof Element && root.matches(selector)) removeCopy(root);
    for (const node of root.querySelectorAll(selector)) removeCopy(node);
  }
  function refresh() {
    removeCopies(document);
    mount();
  }
  function mount() {
    const player = getPlayer();
    const controls = player?.querySelector('.ytp-right-controls');
    if (!controls) return button.remove();
    const cc = controls.querySelector('.ytp-subtitles-button');
    if (cc) {
      if (cc.nextElementSibling !== button) cc.after(button);
    } else if (!controls.contains(button)) controls.append(button);
  }
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof Element && node.isConnected) removeCopies(node);
      }
    }
    mount();
  });
  observer.observe(document, { childList: true, subtree: true, attributeFilter: ['class', 'id'] });
  refresh();

  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect();
      button.remove();
      removeCopies(document);
    },
    { once: true },
  );
  return { button, update, refresh };
}
