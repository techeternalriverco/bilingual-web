/** Block tags that can be paragraphs. A fixed list, not computed `display`. See docs/behavior.md. */
const BLOCK_TAGS = [
  'p',
  'li',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'dd',
  'dt',
  'td',
  'th',
  'figcaption',
  'div',
];

export interface Paragraph {
  element: Element;
  /** The element's own text, whitespace collapsed within lines, displayed line breaks kept as `\n`. */
  text: string;
}

export const BLOCK_SELECTOR = BLOCK_TAGS.join(',');

/** Marks every translation the extension inserts into a page. */
export const TRANSLATION_ATTRIBUTE = 'data-bilingual-web-translation';

/** Marks every inline error the extension inserts into a page in place of a translation. */
export const ERROR_ATTRIBUTE = 'data-bilingual-web-error';

/** Marks the spinner shown while a paragraph waits for its translation. */
export const PENDING_ATTRIBUTE = 'data-bilingual-web-pending';

/** Nothing inside these is ever collected or sent. */
export const EXCLUDED_SELECTOR = [
  'bilingual-web-floating-button',
  'code',
  'pre',
  'script',
  'style',
  '.notranslate',
  '[translate="no"]',
  'input',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
  `[${TRANSLATION_ATTRIBUTE}]`,
  `[${ERROR_ATTRIBUTE}]`,
  `[${PENDING_ATTRIBUTE}]`,
].join(',');

/** Text of `element`'s text nodes and inline descendants, skipping nested block-tag children. */
function ownText(element: Element, skip?: (element: Element) => boolean): string {
  let text = '';
  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      const value = child.nodeValue ?? '';
      const preservesNewlines = value.includes('\n') &&
        ['pre', 'pre-wrap', 'pre-line', 'break-spaces'].includes(getComputedStyle(element).whiteSpace);
      text += preservesNewlines ? value : value.replace(/\s+/g, ' ');
    } else if (child instanceof Element) {
      // A nested block is its own paragraph and excluded text is never sent;
      // a space keeps the text on either side apart.
      text += child.matches(BLOCK_SELECTOR) || child.matches(EXCLUDED_SELECTOR) || skip?.(child)
        ? ' ' : child.tagName === 'BR' ? '\n' : ownText(child, skip);
    }
  }
  return text;
}

/** Returns the translatable paragraphs under `root`, in document order. */
export function collectParagraphs(root: Element, skip?: (element: Element) => boolean): Paragraph[] {
  return toParagraphs([...root.querySelectorAll(BLOCK_SELECTOR)], skip);
}

/**
 * Returns the translatable paragraphs in a subtree added to the page: `root` itself when it is a
 * paragraph, then those under it, by the same rules as `collectParagraphs`.
 */
export function collectParagraphsIncludingRoot(root: Element, skip?: (element: Element) => boolean): Paragraph[] {
  const candidates = [...root.querySelectorAll(BLOCK_SELECTOR)];
  if (root.matches(BLOCK_SELECTOR)) candidates.unshift(root);
  return toParagraphs(candidates, skip);
}

/**
 * Returns the paragraph that contains `target` (the nearest block-tag ancestor, `target` included)
 * by the same rules as `collectParagraphs`, or undefined when `target` is in excluded content or
 * that block has no own text.
 */
export function paragraphAt(target: Element, skip?: (element: Element) => boolean): Paragraph | undefined {
  if (target.closest(EXCLUDED_SELECTOR) || skip?.(target)) return undefined;
  const block = target.closest(BLOCK_SELECTOR);
  return block ? toParagraphs([block], skip)[0] : undefined;
}

function toParagraphs(candidates: Element[], skip?: (element: Element) => boolean): Paragraph[] {
  return candidates.flatMap((element) => {
    if (element.closest(EXCLUDED_SELECTOR) || skip?.(element)) return [];
    const text = ownText(element, skip).split('\n')
      .map((line) => line.replace(/[^\S\n]+/g, ' ').trim()).join('\n').trim();
    return text ? [{ element, text }] : [];
  });
}
