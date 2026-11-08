import {
  BLOCK_SELECTOR,
  ERROR_ATTRIBUTE,
  EXCLUDED_SELECTOR,
  TRANSLATION_ATTRIBUTE,
} from './paragraph-collector';
import type { DisplayMode } from './settings';

/** On the document root while the page is translated: the current display mode. */
export const MODE_ATTRIBUTE = 'data-bilingual-web-mode';

/** On a paragraph whose translation is shown. */
export const TRANSLATED_ATTRIBUTE = 'data-bilingual-web-translated';

/** On the inline span that wraps a translated paragraph's bare text in translation-only mode. */
export const ORIGINAL_TEXT_ATTRIBUTE = 'data-bilingual-web-original';

/** On the injected stylesheet. */
export const STYLESHEET_ATTRIBUTE = 'data-bilingual-web-style';

/**
 * In translation-only mode, a translated paragraph hides its original child nodes: wrapped bare
 * text and inline elements. Its translation stays visible, and so do nested blocks (their own
 * paragraphs) and excluded content such as code, which no translation replaces.
 */
const STYLESHEET = `
html[${MODE_ATTRIBUTE}="translationOnly"] [${TRANSLATED_ATTRIBUTE}] > :not([${TRANSLATION_ATTRIBUTE}], [${ERROR_ATTRIBUTE}], ${BLOCK_SELECTOR}, ${EXCLUDED_SELECTOR}) {
  display: none !important;
}
`;

/**
 * Applies the display mode to the page through extension-owned attributes, wrappers, and one
 * scoped stylesheet. `clear` removes all of them, leaving the original markup unchanged.
 */
export function createPageDisplay(document: Document) {
  let mode: DisplayMode = 'bilingual';
  let stylesheet: HTMLStyleElement | undefined;
  const translated = new Set<Element>();
  const wrappers = new Set<Element>();

  function wrapText(paragraph: Element) {
    for (const child of [...paragraph.childNodes]) {
      if (child.nodeType !== Node.TEXT_NODE || !child.nodeValue?.trim()) continue;
      const wrapper = document.createElement('span');
      wrapper.setAttribute(ORIGINAL_TEXT_ATTRIBUTE, '');
      child.replaceWith(wrapper);
      wrapper.append(child);
      wrappers.add(wrapper);
    }
  }

  function unwrapAll() {
    // The original Text node moves back in place of its wrapper, so host references stay valid.
    for (const wrapper of wrappers) wrapper.replaceWith(...wrapper.childNodes);
    wrappers.clear();
  }

  return {
    /** Starts showing the page in `initialMode`. */
    start(initialMode: DisplayMode) {
      mode = initialMode;
      stylesheet = document.createElement('style');
      stylesheet.setAttribute(STYLESHEET_ATTRIBUTE, '');
      stylesheet.textContent = STYLESHEET;
      (document.head ?? document.documentElement).append(stylesheet);
      document.documentElement.setAttribute(MODE_ATTRIBUTE, mode);
    },

    /** Marks `paragraph` as showing its translation. */
    markTranslated(paragraph: Element) {
      translated.add(paragraph);
      paragraph.setAttribute(TRANSLATED_ATTRIBUTE, '');
      if (mode === 'translationOnly') wrapText(paragraph);
    },

    setMode(next: DisplayMode) {
      if (next === mode) return;
      mode = next;
      document.documentElement.setAttribute(MODE_ATTRIBUTE, mode);
      if (mode === 'translationOnly') translated.forEach(wrapText);
      else unwrapAll();
    },

    clear() {
      unwrapAll();
      for (const paragraph of translated) paragraph.removeAttribute(TRANSLATED_ATTRIBUTE);
      translated.clear();
      stylesheet?.remove();
      stylesheet = undefined;
      document.documentElement.removeAttribute(MODE_ATTRIBUTE);
    },
  };
}
