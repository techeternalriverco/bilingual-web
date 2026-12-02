import {
  BLOCK_SELECTOR,
  ERROR_ATTRIBUTE,
  EXCLUDED_SELECTOR,
  PENDING_ATTRIBUTE,
  POST_COPY_ATTRIBUTE,
  TRANSLATION_ATTRIBUTE,
} from './paragraph-collector';
import { POST_SEGMENT_ORIGINAL_ATTRIBUTE, SEGMENTED_POST_ATTRIBUTE } from './post-copy';
import type { DisplayMode, TranslationStyle } from './settings-values';

/** On the document root while the page is translated: the current display mode. */
export const MODE_ATTRIBUTE = 'data-bilingual-web-mode';

/** On the document root while the page is translated: the current translation style. */
export const STYLE_ATTRIBUTE = 'data-bilingual-web-translation-style';

/** On a paragraph whose translation is shown. */
export const TRANSLATED_ATTRIBUTE = 'data-bilingual-web-translated';

/** On a translated site unit whose nested block wrappers are original inline content. */
export const UNIT_ATTRIBUTE = 'data-bilingual-web-unit';

/** On the inline span that wraps a translated paragraph's bare text in translation-only mode. */
export const ORIGINAL_TEXT_ATTRIBUTE = 'data-bilingual-web-original';

/** On the injected stylesheet. */
export const STYLESHEET_ATTRIBUTE = 'data-bilingual-web-stylesheet';

/**
 * In translation-only mode, a translated paragraph hides its original child nodes: wrapped bare
 * text and inline elements, including nested blocks inside site units. Its translation stays
 * visible, as do separate nested paragraphs and excluded content such as code.
 */
const stylesheetText = (excludedSelector: string) => `
[${SEGMENTED_POST_ATTRIBUTE}] > :not(${excludedSelector}) {
  display: none !important;
}
[${POST_COPY_ATTRIBUTE}], [${POST_COPY_ATTRIBUTE}] > span {
  display: block !important;
}
[${POST_COPY_ATTRIBUTE}] {
  white-space: pre-wrap !important;
  user-select: text !important;
}
[${POST_COPY_ATTRIBUTE}] > span + span {
  margin-top: 1lh !important;
}
html[${MODE_ATTRIBUTE}="translationOnly"] [${POST_COPY_ATTRIBUTE}] > :has(> :is([${TRANSLATION_ATTRIBUTE}], [${PENDING_ATTRIBUTE}], [${ERROR_ATTRIBUTE}])) > [${POST_SEGMENT_ORIGINAL_ATTRIBUTE}] {
  display: none !important;
}
[${TRANSLATION_ATTRIBUTE}] {
  white-space: pre-line !important;
}
html[${MODE_ATTRIBUTE}="bilingual"] :is(p, div, blockquote, figcaption) > [${TRANSLATION_ATTRIBUTE}],
html[${MODE_ATTRIBUTE}="bilingual"] [${POST_COPY_ATTRIBUTE}] > span > [${TRANSLATION_ATTRIBUTE}] {
  margin-top: 1lh !important;
}
html[${MODE_ATTRIBUTE}="translationOnly"] [${TRANSLATED_ATTRIBUTE}] > :not([${TRANSLATION_ATTRIBUTE}], [${ERROR_ATTRIBUTE}], ${BLOCK_SELECTOR}, ${excludedSelector}) {
  display: none !important;
}
html[${MODE_ATTRIBUTE}="translationOnly"] [${TRANSLATED_ATTRIBUTE}][${UNIT_ATTRIBUTE}] > :not([${TRANSLATION_ATTRIBUTE}], [${ERROR_ATTRIBUTE}], ${excludedSelector}) {
  display: none !important;
}
html[${STYLE_ATTRIBUTE}="grey"] [${TRANSLATION_ATTRIBUTE}] {
  color: #808080 !important;
}
html[${STYLE_ATTRIBUTE}="dashedUnderline"] [${TRANSLATION_ATTRIBUTE}] {
  text-decoration: underline dashed !important;
}
[${PENDING_ATTRIBUTE}] {
  display: block !important;
  color: inherit !important;
  font: inherit !important;
  opacity: 0.4 !important;
}
[${PENDING_ATTRIBUTE}]::before {
  content: "" !important;
  display: inline-block !important;
  box-sizing: border-box !important;
  width: 1em !important;
  height: 1em !important;
  border: 0.1em solid currentColor !important;
  border-top-color: transparent !important;
  border-radius: 50% !important;
  vertical-align: middle !important;
  animation: bilingual-web-spin 0.8s linear infinite !important;
}
@keyframes bilingual-web-spin {
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  [${PENDING_ATTRIBUTE}]::before {
    animation: none !important;
    display: none !important;
  }
  [${PENDING_ATTRIBUTE}]::after {
    content: "…" !important;
    color: inherit !important;
  }
}
`;

/** The display settings the page follows. */
export interface DisplayOptions {
  mode: DisplayMode;
  style: TranslationStyle;
}

/**
 * Applies the display mode and translation style to the page through extension-owned attributes, wrappers, and one
 * scoped stylesheet. `clear` removes all of them, leaving the original markup unchanged.
 */
export function createPageDisplay(document: Document, rules?: { unitSelector?: string; excludedSelector?: string }) {
  let mode: DisplayMode = 'bilingual';
  let stylesheet: HTMLStyleElement | undefined;
  const translated = new Set<Element>();
  const wrappers = new Map<Element, Element>();

  function wrapText(paragraph: Element) {
    for (const child of [...paragraph.childNodes]) {
      if (child.nodeType !== Node.TEXT_NODE || !child.nodeValue?.trim()) continue;
      const wrapper = document.createElement('span');
      wrapper.setAttribute(ORIGINAL_TEXT_ATTRIBUTE, '');
      child.replaceWith(wrapper);
      wrapper.append(child);
      wrappers.set(wrapper, paragraph);
    }
  }

  function unwrapAll() {
    // The original Text node moves back in place of its wrapper, so host references stay valid.
    for (const wrapper of wrappers.keys()) wrapper.replaceWith(...wrapper.childNodes);
    wrappers.clear();
  }

  return {
    /** Starts showing the page with `options`. */
    start(options: DisplayOptions) {
      mode = options.mode;
      stylesheet = document.createElement('style');
      stylesheet.setAttribute(STYLESHEET_ATTRIBUTE, '');
      stylesheet.textContent = stylesheetText([EXCLUDED_SELECTOR, rules?.excludedSelector].filter(Boolean).join(','));
      (document.head ?? document.documentElement).append(stylesheet);
      document.documentElement.setAttribute(MODE_ATTRIBUTE, mode);
      document.documentElement.setAttribute(STYLE_ATTRIBUTE, options.style);
    },

    /** Marks `paragraph` as showing its translation. */
    markTranslated(paragraph: Element) {
      translated.add(paragraph);
      paragraph.setAttribute(TRANSLATED_ATTRIBUTE, '');
      if (rules?.unitSelector && paragraph.matches(rules.unitSelector)) paragraph.setAttribute(UNIT_ATTRIBUTE, '');
      if (mode === 'translationOnly') wrapText(paragraph);
    },

    /** Reveals just this paragraph while a replacement translation is pending. */
    unmarkTranslated(paragraph: Element) {
      translated.delete(paragraph);
      paragraph.removeAttribute(TRANSLATED_ATTRIBUTE);
      paragraph.removeAttribute(UNIT_ATTRIBUTE);
      for (const [wrapper, owner] of wrappers) {
        if (owner !== paragraph) continue;
        wrapper.replaceWith(...wrapper.childNodes);
        wrappers.delete(wrapper);
      }
    },

    /** Applies changed settings to the translated page at once. */
    update(options: DisplayOptions) {
      document.documentElement.setAttribute(STYLE_ATTRIBUTE, options.style);
      const next = options.mode;
      if (next === mode) return;
      mode = next;
      document.documentElement.setAttribute(MODE_ATTRIBUTE, mode);
      if (mode === 'translationOnly') translated.forEach(wrapText);
      else unwrapAll();
    },

    clear() {
      unwrapAll();
      for (const paragraph of translated) {
        paragraph.removeAttribute(TRANSLATED_ATTRIBUTE);
        paragraph.removeAttribute(UNIT_ATTRIBUTE);
      }
      translated.clear();
      stylesheet?.remove();
      stylesheet = undefined;
      document.documentElement.removeAttribute(MODE_ATTRIBUTE);
      document.documentElement.removeAttribute(STYLE_ATTRIBUTE);
    },
  };
}
