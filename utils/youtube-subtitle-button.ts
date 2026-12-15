import { messages } from './messages';

export function createSubtitleButton(signal: AbortSignal, activate: () => void) {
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
  return { button, update };
}
