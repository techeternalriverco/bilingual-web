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

/** On the inline span that wraps bare original text in translation-only mode. */
export const ORIGINAL_TEXT_ATTRIBUTE = 'data-bilingual-web-original';

/** On an inline ancestor kept visible to reach a nested paragraph boundary. */
const ORIGINAL_SCOPE_ATTRIBUTE = 'data-bilingual-web-original-scope';

/** On the injected stylesheet. */
export const STYLESHEET_ATTRIBUTE = 'data-bilingual-web-stylesheet';

/**
 * In translation-only mode, hide original children of a translated paragraph and of inline
 * ancestors of nested blocks. Preserve the path to each block without hiding any of its content.
 * Site units still hide their nested blocks as part of the original.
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
html[${MODE_ATTRIBUTE}="bilingual"] :is(p, div, blockquote, figcaption, details, figure, section, article) > [${TRANSLATION_ATTRIBUTE}],
html[${MODE_ATTRIBUTE}="bilingual"] [${POST_COPY_ATTRIBUTE}] > span > [${TRANSLATION_ATTRIBUTE}] {
  margin-top: 1lh !important;
}
html[${MODE_ATTRIBUTE}="translationOnly"] :is([${TRANSLATED_ATTRIBUTE}], [${ORIGINAL_SCOPE_ATTRIBUTE}]) > :not([${TRANSLATION_ATTRIBUTE}], [${ERROR_ATTRIBUTE}], [${ORIGINAL_SCOPE_ATTRIBUTE}], ${BLOCK_SELECTOR}, ${excludedSelector}) {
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
export function createPageDisplay(
  document: Document,
  rules?: { unitSelector?: string; excludedSelector?: string },
) {
  let mode: DisplayMode = 'bilingual';
  let stylesheet: HTMLStyleElement | undefined;
  const translated = new Set<Element>();
  const originals = new Map<Element, { wrappers: Element[]; scopes: Element[] }>();
  const excludedSelector = [EXCLUDED_SELECTOR, rules?.excludedSelector].filter(Boolean).join(',');
  const boundarySelector = `${BLOCK_SELECTOR},[${TRANSLATED_ATTRIBUTE}]`;
  const inlineBoundarySelector = `${BLOCK_SELECTOR},${excludedSelector}`;
  const structuralSelector = `${BLOCK_SELECTOR},[${ORIGINAL_SCOPE_ATTRIBUTE}]`;
  const resultSelector = `[${TRANSLATION_ATTRIBUTE}],[${ERROR_ATTRIBUTE}],[${PENDING_ATTRIBUTE}],[${POST_COPY_ATTRIBUTE}]`;

  // A new block can make an already-hidden inline branch part of the path to a visible block.
  // Recompute those paths without re-collecting or requesting the surrounding paragraph's text.
  const scopeChanges = new MutationObserver((records) => {
    const affected = new Set<Element>();
    for (const { target, addedNodes, removedNodes } of records) {
      if (!(target instanceof Element) || target.closest(resultSelector)) continue;
      const paragraph = target.closest(boundarySelector);
      if (!paragraph || !translated.has(paragraph) || paragraph.hasAttribute(UNIT_ATTRIBUTE))
        continue;
      if (
        [...addedNodes, ...removedNodes].some(
          (node) =>
            node instanceof Element &&
            !node.matches(resultSelector) &&
            (node.matches(structuralSelector) || node.querySelector(structuralSelector)),
        )
      ) {
        affected.add(paragraph);
      }
    }
    // Clear both owners before rebuilding when a host moves a branch between paragraphs.
    affected.forEach(showOriginal);
    affected.forEach(hideOriginal);
  });

  function hideOriginal(paragraph: Element) {
    const wrappers: Element[] = [];
    const scopes: Element[] = [];
    const isUnit = paragraph.hasAttribute(UNIT_ATTRIBUTE);
    function visit(container: Element) {
      for (const child of [...container.childNodes]) {
        if (child.nodeType === Node.TEXT_NODE && child.nodeValue?.trim()) {
          const wrapper = document.createElement('span');
          wrapper.setAttribute(ORIGINAL_TEXT_ATTRIBUTE, '');
          child.replaceWith(wrapper);
          wrapper.append(child);
          wrappers.push(wrapper);
        } else if (
          !isUnit &&
          child instanceof Element &&
          !child.matches(inlineBoundarySelector) &&
          child.querySelector(BLOCK_SELECTOR)
        ) {
          child.setAttribute(ORIGINAL_SCOPE_ATTRIBUTE, '');
          scopes.push(child);
          visit(child);
        }
      }
    }
    visit(paragraph);
    originals.set(paragraph, { wrappers, scopes });
    if (!isUnit) scopeChanges.observe(paragraph, { childList: true, subtree: true });
  }

  function showOriginal(paragraph: Element) {
    const original = originals.get(paragraph);
    if (!original) return;
    // Move the same Text nodes back so host references stay valid.
    for (const wrapper of original.wrappers) wrapper.replaceWith(...wrapper.childNodes);
    for (const scope of original.scopes) scope.removeAttribute(ORIGINAL_SCOPE_ATTRIBUTE);
    originals.delete(paragraph);
  }

  function showAllOriginals() {
    scopeChanges.disconnect();
    for (const paragraph of originals.keys()) showOriginal(paragraph);
  }

  return {
    /** Starts showing the page with `options`. */
    start(options: DisplayOptions) {
      mode = options.mode;
      stylesheet = document.createElement('style');
      stylesheet.setAttribute(STYLESHEET_ATTRIBUTE, '');
      stylesheet.textContent = stylesheetText(excludedSelector);
      (document.head ?? document.documentElement).append(stylesheet);
      document.documentElement.setAttribute(MODE_ATTRIBUTE, mode);
      document.documentElement.setAttribute(STYLE_ATTRIBUTE, options.style);
    },

    /** Marks `paragraph` as showing its translation. */
    markTranslated(paragraph: Element) {
      if (translated.has(paragraph)) return;
      translated.add(paragraph);
      paragraph.setAttribute(TRANSLATED_ATTRIBUTE, '');
      if (rules?.unitSelector && paragraph.matches(rules.unitSelector))
        paragraph.setAttribute(UNIT_ATTRIBUTE, '');
      if (mode === 'translationOnly') hideOriginal(paragraph);
    },

    /** Reveals just this paragraph while a replacement translation is pending. */
    unmarkTranslated(paragraph: Element) {
      translated.delete(paragraph);
      paragraph.removeAttribute(TRANSLATED_ATTRIBUTE);
      paragraph.removeAttribute(UNIT_ATTRIBUTE);
      showOriginal(paragraph);
    },

    /** Applies changed settings to the translated page at once. */
    update(options: DisplayOptions) {
      document.documentElement.setAttribute(STYLE_ATTRIBUTE, options.style);
      const next = options.mode;
      if (next === mode) return;
      mode = next;
      document.documentElement.setAttribute(MODE_ATTRIBUTE, mode);
      if (mode === 'translationOnly') translated.forEach(hideOriginal);
      else showAllOriginals();
    },

    clear() {
      showAllOriginals();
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
