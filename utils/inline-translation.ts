import type { InlineItem } from './paragraph-collector';

/** Comparison ignores inline markers and whitespace-only differences. */
export function comparableText(text: string): string {
  return text.replace(/<\/?a\d+>|<e\d+\/>/g, '').replace(/\s+/g, ' ').trim();
}

/** Drops marker-like syntax only; other model-supplied HTML remains literal text. */
function withoutMarkers(text: string): string {
  return text
    .replace(/<\s*\/?\s*[aAeE](?:\d[^<>]*|[A-Z][^<>]*|\s+\d[^<>]*|\/?)>/g, '')
    // Without a closing angle bracket, remove only the token, never the following words.
    .replace(/<\s*\/?\s*[aAeE]\s*\d+\/?(?=\s|$)/g, '');
}

function isSafeLink(element: HTMLAnchorElement): boolean {
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(element.href).protocol);
  } catch {
    return false;
  }
}

/** Builds translated inline content with DOM APIs; model output is never interpreted as HTML. */
export function buildInlineTranslation(document: Document, text: string, items: InlineItem[]): DocumentFragment {
  const result = document.createDocumentFragment();
  if (!items.length) {
    result.append(text);
    return result;
  }
  const used = new Set<number>();
  const usedEmoji = new Set<number>();

  function appendText(parent: DocumentFragment | Element, value: string) {
    let cursor = 0;
    for (const match of value.matchAll(/<e(\d+)\/>/g)) {
      parent.append(withoutMarkers(value.slice(cursor, match.index)));
      const id = Number(match[1]);
      const item = items.find((item) => item.kind === 'emoji' && item.id === id);
      if (item && !usedEmoji.has(id)) {
        usedEmoji.add(id);
        const image = item.element.cloneNode(false) as HTMLImageElement;
        image.removeAttribute('id');
        parent.append(image);
      }
      cursor = match.index! + match[0].length;
    }
    parent.append(withoutMarkers(value.slice(cursor)));
  }

  let cursor = 0;
  // A nested opening cannot become nested anchors: leave the outer marker as plain text and
  // recover the intact inner pair. Unpaired markers in any text run are stripped below.
  for (const match of text.matchAll(/<a(\d+)>((?:(?!<a\d+>)[\s\S])*?)<\/a\1>/g)) {
    appendText(result, text.slice(cursor, match.index));
    const id = Number(match[1]);
    const item = items.find((item) => item.kind === 'link' && item.id === id);
    if (item?.kind === 'link' && !used.has(id)) {
      used.add(id);
      const content = document.createDocumentFragment();
      if (item.verbatim) {
        for (const child of item.element.childNodes) {
          const clone = child.cloneNode(true);
          if (clone instanceof Element) {
            clone.removeAttribute('id');
            for (const descendant of clone.querySelectorAll('[id]')) descendant.removeAttribute('id');
          }
          content.append(clone);
        }
      } else {
        appendText(content, match[2]!);
      }
      if (isSafeLink(item.element)) {
        const link = document.createElement('a');
        for (const attribute of ['href', 'target', 'rel', 'class']) {
          const value = item.element.getAttribute(attribute);
          if (value !== null) link.setAttribute(attribute, value);
        }
        link.append(content);
        result.append(link);
      } else {
        result.append(content);
      }
    } else {
      appendText(result, match[2]!);
    }
    cursor = match.index! + match[0].length;
  }
  appendText(result, text.slice(cursor));
  return result;
}
