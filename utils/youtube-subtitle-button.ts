import { messages } from './messages';

function svgElement(tag: keyof SVGElementTagNameMap, attributes: Record<string, string> = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  return element;
}

function subtitleIcon() {
  const icon = svgElement('svg', { viewBox: '0 0 36 36', 'aria-hidden': 'true' });
  const defs = svgElement('defs');
  const mask = svgElement('mask', { id: 'bw-v3-cut' });
  mask.append(
    svgElement('rect', { width: '36', height: '36', fill: '#FFFFFF' }),
    svgElement('rect', {
      x: '13.8',
      y: '13.3',
      width: '17.4',
      height: '17.4',
      rx: '4.4',
      fill: '#000000',
    }),
  );
  defs.append(mask);

  const tile = { width: '15', height: '15', rx: '3.2' };
  const glyph = {
    fill: 'none',
    stroke: '#18181B',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
  };
  const upper = svgElement('g', { mask: 'url(#bw-v3-cut)' });
  upper.append(
    svgElement('rect', { ...tile, x: '5.5', y: '6.5', fill: '#F8FAFC' }),
    svgElement('path', {
      ...glyph,
      d: 'M10.2 17.8 L13 10.2 L15.8 17.8 M11.1 15.6 H14.9',
      'stroke-width': '1.9',
    }),
  );
  icon.append(
    defs,
    upper,
    svgElement('rect', { ...tile, x: '15.5', y: '15', fill: '#F59E0B' }),
    svgElement('path', {
      ...glyph,
      d: 'M23 18.2 V19.9 M19.2 20.1 H26.8 M25.1 20.1 Q23.8 24.3 19.4 26.7 M20.9 21.4 Q22.8 24.5 26.6 26.7',
      'stroke-width': '1.8',
    }),
  );
  return icon;
}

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
  button.append(subtitleIcon());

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
