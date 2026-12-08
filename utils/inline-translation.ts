import type { InlineItem, LinkItem } from './paragraph-collector';

export function comparableText(text: string): string {
  return text
    .replace(/<\/?a\d+>|<e\d+\/>/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function withoutMarkers(text: string): string {
  return text
    .replace(/<\s*\/?\s*[aAeE](?:\d[^<>]*|[A-Z][^<>]*|\s+\d[^<>]*|\/?)>/g, '')
    .replace(/<\s*\/?\s*[aAeE]\s*\d+\/?(?=\s|$)/g, '');
}

function isSafeLink(element: HTMLAnchorElement): boolean {
  try {
    return ['http:', 'https:', 'mailto:'].includes(new URL(element.href).protocol);
  } catch {
    return false;
  }
}

function verbatimContent(document: Document, element: HTMLAnchorElement): DocumentFragment {
  const content = document.createDocumentFragment();
  for (const child of element.childNodes) {
    const clone = child.cloneNode(true);
    if (clone instanceof Element) {
      clone.removeAttribute('id');
      for (const descendant of clone.querySelectorAll('[id]')) descendant.removeAttribute('id');
    }
    content.append(clone);
  }
  return content;
}

function copyLink(
  document: Document,
  item: LinkItem,
  content: DocumentFragment,
): HTMLAnchorElement {
  const { element, color } = item;
  const link = document.createElement('a');
  for (const attribute of ['href', 'target', 'rel', 'class']) {
    const value = element.getAttribute(attribute);
    if (value !== null) link.setAttribute(attribute, value);
  }
  if (color) link.style.setProperty('color', color, 'important');
  link.append(content);
  return link;
}

export function buildInlineTranslation(
  document: Document,
  text: string,
  items: InlineItem[],
): DocumentFragment {
  const result = document.createDocumentFragment();
  if (!items.length) {
    result.append(text);
    return result;
  }
  const used = new Set<number>();
  const usedEmoji = new Set<number>();
  const intactMarkers = [...text.matchAll(/<a(\d+)>((?:(?!<a\d+>)[\s\S])*?)<\/a\1>/g)];
  const intactVerbatim = new Set(
    intactMarkers.flatMap((match) => {
      const id = Number(match[1]);
      return items.some((item) => item.kind === 'link' && item.id === id && item.verbatim)
        ? [id]
        : [];
    }),
  );

  function appendText(parent: DocumentFragment | Element, value: string) {
    value = value.replace(
      /<\s*[aA]\s*(\d+)[^<>]*>((?:(?!<\s*[aA]\s*\d+)[\s\S])*?)(?:<\s*\/\s*[aA]\s*(\d+)[^<>]*>|(?=<\s*[aA]\s*\d+)|$)/g,
      (marker, id: string, content: string, closingId: string | undefined) => {
        if (!intactVerbatim.has(Number(id))) return marker;
        if (closingId !== undefined && Number(closingId) === Number(id)) return '';
        const item = items.find((item) => item.kind === 'link' && item.id === Number(id));
        return item?.kind === 'link' ? content.replaceAll(item.text, '') : marker;
      },
    );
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
      cursor = (match.index ?? 0) + match[0].length;
    }
    parent.append(withoutMarkers(value.slice(cursor)));
  }

  let cursor = 0;
  for (const match of intactMarkers) {
    appendText(result, text.slice(cursor, match.index));
    const id = Number(match[1]);
    const item = items.find((item) => item.kind === 'link' && item.id === id);
    if (item?.kind === 'link' && !used.has(id)) {
      used.add(id);
      const content = document.createDocumentFragment();
      if (item.verbatim) {
        content.append(verbatimContent(document, item.element));
      } else {
        appendText(content, match[2] ?? '');
      }
      if (isSafeLink(item.element)) {
        result.append(copyLink(document, item, content));
      } else {
        result.append(content);
      }
    } else if (item?.kind !== 'link' || !item.verbatim) {
      appendText(result, match[2] ?? '');
    }
    cursor = (match.index ?? 0) + match[0].length;
  }
  appendText(result, text.slice(cursor));
  for (const item of items) {
    if (item.kind !== 'link' || !item.verbatim || used.has(item.id) || !isSafeLink(item.element))
      continue;
    const walker = document.createTreeWalker(result, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const textNode = node as Text;
      if (textNode.parentElement?.closest('a')) continue;
      const offset = textNode.data.indexOf(item.text);
      if (offset === -1) continue;
      const after = textNode.splitText(offset);
      after.splitText(item.text.length);
      after.replaceWith(copyLink(document, item, verbatimContent(document, item.element)));
      used.add(item.id);
      break;
    }
    if (!used.has(item.id)) {
      result.append(' ', copyLink(document, item, verbatimContent(document, item.element)));
      used.add(item.id);
    }
  }
  return result;
}
