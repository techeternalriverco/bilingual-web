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
  'details',
  'summary',
  'figure',
  'section',
  'article',
  'ul',
  'ol',
  'dl',
  'table',
  'caption',
];

export interface LinkItem {
  kind: 'link';
  id: number;
  element: HTMLAnchorElement;
  /** Unmarked, normalised original label, also used to match lost verbatim links. */
  text: string;
  verbatim: boolean;
  /** Computed color captured from the live original at the first paragraph snapshot. */
  color?: string;
}

export interface EmojiItem {
  kind: 'emoji';
  id: number;
  element: HTMLImageElement;
}

export type InlineItem = LinkItem | EmojiItem;

export const EMOJI = /^(?:\p{RGI_Emoji}|\p{Extended_Pictographic})+$/v;

function unmarkedText(text: string, items: InlineItem[]): string {
  return text.replace(/<\/?a\d+>/g, '').replace(/<e(\d+)\/>/g, (_marker, id: string) => {
    const item = items.find((item) => item.kind === 'emoji' && item.id === Number(id));
    return item?.element.getAttribute('alt')?.trim() ?? '';
  });
}

export interface Paragraph {
  element: Element;
  /** Own text with numbered inline markers and displayed line breaks kept as `\n`. */
  text: string;
  /** Unmarked own text, used for language detection only. */
  plainText: string;
  items: InlineItem[];
}

function normalize(text: string): string {
  return text
    .split('\n')
    .map((line) => line.replace(/[^\S\n]+/g, ' ').trim())
    .join('\n')
    .trim();
}

function isVerbatim(element: HTMLAnchorElement, text: string): boolean {
  const value = text.trim();
  return (
    /^[@#＃$][\p{L}\p{N}_]+$/u.test(value) ||
    (!/\s/.test(value) &&
      /^(?:https?:\/\/|www\.|[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)*\.[\p{L}]{2,}(?:[/:?#…]|$))/iu.test(
        value,
      )) ||
    value === element.getAttribute('href') ||
    value === element.href
  );
}

export const BLOCK_SELECTOR = BLOCK_TAGS.join(',');

/** Marks every translation the extension inserts into a page. */
export const TRANSLATION_ATTRIBUTE = 'data-bilingual-web-translation';

/** Marks every inline error the extension inserts into a page in place of a translation. */
export const ERROR_ATTRIBUTE = 'data-bilingual-web-error';

/** Marks the spinner shown while a paragraph waits for its translation. */
export const PENDING_ATTRIBUTE = 'data-bilingual-web-pending';

/** Marks the extension-owned rendering of a segmented X post. */
export const POST_COPY_ATTRIBUTE = 'data-bilingual-web-post-copy';

/** Nothing inside these is ever collected or sent. */
export const EXCLUDED_SELECTOR = [
  'bilingual-web-floating-button',
  'code',
  'pre',
  'script',
  'style',
  '.notranslate',
  '[translate="no"]:not(html):not(body)',
  'input',
  'textarea',
  'select',
  '[contenteditable]:not([contenteditable="false"])',
  `[${TRANSLATION_ATTRIBUTE}]`,
  `[${ERROR_ATTRIBUTE}]`,
  `[${PENDING_ATTRIBUTE}]`,
  `[${POST_COPY_ATTRIBUTE}]`,
].join(',');

/** Text of `element`'s text nodes and inline descendants, skipping nested block-tag children. */
function ownText(
  element: Element,
  items: InlineItem[],
  skip?: (element: Element) => boolean,
  inlineBlocks = false,
): string {
  let text = '';
  for (const child of element.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      const value = child.nodeValue ?? '';
      const preservesNewlines =
        value.includes('\n') &&
        ['pre', 'pre-wrap', 'pre-line', 'break-spaces'].includes(
          getComputedStyle(element).whiteSpace,
        );
      text += preservesNewlines ? value : value.replace(/\s+/g, ' ');
    } else if (child instanceof Element) {
      // Unit descendants are inline; elsewhere nested blocks are separate paragraphs.
      // A space keeps text on either side of skipped content apart.
      if (
        (!inlineBlocks && child.matches(BLOCK_SELECTOR)) ||
        child.matches(EXCLUDED_SELECTOR) ||
        skip?.(child)
      ) {
        text += ' ';
      } else if (child.tagName === 'BR') {
        text += '\n';
      } else if (child instanceof HTMLImageElement && EMOJI.test(child.alt.trim())) {
        const id = items.filter((item) => item.kind === 'emoji').length + 1;
        items.push({ kind: 'emoji', id, element: child });
        text += `<e${id}/>`;
      } else if (child instanceof HTMLAnchorElement && child.hasAttribute('href')) {
        const id = items.filter((item) => item.kind === 'link').length + 1;
        const item: LinkItem = { kind: 'link', id, element: child, text: '', verbatim: false };
        items.push(item);
        const content = ownText(child, items, skip, inlineBlocks);
        const plain = normalize(unmarkedText(content, items));
        if (plain) {
          item.text = plain;
          item.verbatim = isVerbatim(child, plain);
          text += `<a${id}>${content}</a${id}>`;
        } else {
          items.splice(items.indexOf(item), 1);
          text += content;
        }
      } else {
        text += ownText(child, items, skip, inlineBlocks);
      }
    }
  }
  return text;
}

/** Returns the translatable paragraphs under `root`, in document order. */
export function collectParagraphs(
  root: Element,
  skip?: (element: Element) => boolean,
  unitSelector?: string,
): Paragraph[] {
  const candidates = [...root.querySelectorAll(unitSelector ?? BLOCK_SELECTOR)];
  if (unitSelector && root.matches(unitSelector)) candidates.unshift(root);
  return toParagraphs(candidates, skip, unitSelector);
}

/**
 * Returns the translatable paragraphs in a subtree added to the page: `root` itself when it is a
 * paragraph, then those under it, by the same rules as `collectParagraphs`.
 */
export function collectParagraphsIncludingRoot(
  root: Element,
  skip?: (element: Element) => boolean,
  unitSelector?: string,
): Paragraph[] {
  const candidates = [...root.querySelectorAll(unitSelector ?? BLOCK_SELECTOR)];
  const enclosing = unitSelector
    ? root.closest(unitSelector)
    : root.matches(BLOCK_SELECTOR)
      ? root
      : null;
  if (enclosing) candidates.unshift(enclosing);
  return toParagraphs(candidates, skip, unitSelector);
}

/**
 * Returns the paragraph that contains `target` (the nearest block-tag ancestor, `target` included)
 * by the same rules as `collectParagraphs`, or undefined when `target` is in excluded content or
 * that block has no own text.
 */
export function paragraphAt(
  target: Element,
  skip?: (element: Element) => boolean,
  unitSelector?: string,
): Paragraph | undefined {
  if (target.closest(EXCLUDED_SELECTOR) || skip?.(target)) return undefined;
  const block = (unitSelector && target.closest(unitSelector)) || target.closest(BLOCK_SELECTOR);
  return block ? toParagraphs([block], skip, unitSelector)[0] : undefined;
}

function toParagraphs(
  candidates: Element[],
  skip?: (element: Element) => boolean,
  unitSelector?: string,
): Paragraph[] {
  return candidates.flatMap((element) => {
    if (element.closest(EXCLUDED_SELECTOR) || skip?.(element)) return [];
    const items: InlineItem[] = [];
    const text = normalize(
      ownText(element, items, skip, !!unitSelector && element.matches(unitSelector)),
    );
    const plainText = normalize(unmarkedText(text, items));
    const hasOwnText = normalize(text.replace(/<\/?a\d+>|<e\d+\/>/g, '')).length > 0;
    return hasOwnText ? [{ element, text, plainText, items }] : [];
  });
}
