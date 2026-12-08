import { buildInlineTranslation } from './inline-translation';
import { type Paragraph, POST_COPY_ATTRIBUTE } from './paragraph-collector';
import { segmentPostText } from './post-segments';

export const SEGMENTED_POST_ATTRIBUTE = 'data-bilingual-web-segmented-post';
export const POST_SEGMENT_ORIGINAL_ATTRIBUTE = 'data-bilingual-web-segment-original';

export function createPostCopy(paragraph: Paragraph, isExcluded: (element: Element) => boolean) {
  const post = paragraph.element;
  const document = post.ownerDocument;
  if (
    [...post.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim())
  )
    return;
  const segments = segmentPostText(paragraph.text);
  if (segments.length < 2) return;

  const copy = document.createElement('span');
  copy.setAttribute(POST_COPY_ATTRIBUTE, '');
  const groups = segments.map(({ text, hasOwnText }) => {
    const items = paragraph.items.filter(({ kind, id }) =>
      text.includes(kind === 'link' ? `<a${id}>` : `<e${id}/>`),
    );
    const element = document.createElement('span');
    const original = document.createElement('span');
    original.setAttribute(POST_SEGMENT_ORIGINAL_ATTRIBUTE, '');
    original.append(buildInlineTranslation(document, text, items));
    element.append(original);
    copy.append(element);
    return { element, text, items, hasOwnText };
  });

  const hasFeedback = () => groups.some(({ element }) => element.childElementCount > 1);

  function remove() {
    copy.remove();
    post.removeAttribute(SEGMENTED_POST_ATTRIBUTE);
  }

  return {
    groups,
    hasFeedback,
    show() {
      if (copy.parentElement === post) return;
      let before: Element | null = null;
      for (let node = post.lastChild; node; node = node.previousSibling) {
        if (node instanceof Element) {
          if (!isExcluded(node)) break;
          before = node;
        }
      }
      post.insertBefore(copy, before);
      post.setAttribute(SEGMENTED_POST_ATTRIBUTE, '');
    },
    removeIfNoFeedback() {
      if (!hasFeedback()) remove();
    },
    remove,
  };
}
