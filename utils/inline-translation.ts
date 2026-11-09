import type { InlineItem } from './paragraph-collector';

/** Comparison ignores inline markers and whitespace-only differences. */
export function comparableText(text: string): string {
  return text.replace(/<\/?a\d+>|<e\d+\/>/g, '').replace(/\s+/g, ' ').trim();
}

/** Builds translated inline content with DOM APIs; model output is never interpreted as HTML. */
export function buildInlineTranslation(document: Document, text: string, items: InlineItem[]): DocumentFragment {
  const result = document.createDocumentFragment();
  if (!items.length) {
    result.append(text);
    return result;
  }
  const used = new Set<number>();
  let cursor = 0;
  for (const match of text.matchAll(/<a(\d+)>([\s\S]*?)<\/a\1>/g)) {
    result.append(text.slice(cursor, match.index));
    const id = Number(match[1]);
    const item = items.find((item) => item.id === id);
    if (item && !used.has(id)) {
      used.add(id);
      const link = document.createElement('a');
      for (const attribute of ['href', 'target', 'rel', 'class']) {
        const value = item.element.getAttribute(attribute);
        if (value !== null) link.setAttribute(attribute, value);
      }
      if (item.verbatim) {
        for (const child of item.element.childNodes) {
          const clone = child.cloneNode(true);
          if (clone instanceof Element) {
            clone.removeAttribute('id');
            for (const descendant of clone.querySelectorAll('[id]')) descendant.removeAttribute('id');
          }
          link.append(clone);
        }
      } else {
        link.append(match[2]!);
      }
      result.append(link);
    } else {
      result.append(match[2]!);
    }
    cursor = match.index! + match[0].length;
  }
  result.append(text.slice(cursor));
  return result;
}
