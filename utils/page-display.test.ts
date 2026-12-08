import { afterEach, describe, expect, it } from 'vitest';
import { createPageDisplay, STYLESHEET_ATTRIBUTE } from './page-display';

// jsdom does not render pseudo-elements or evaluate motion media queries.
afterEach(() => {
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('data-bilingual-web-mode');
  document.documentElement.removeAttribute('data-bilingual-web-translation-style');
});

describe('site unit display', () => {
  it('keeps excluded content, translations, errors, and spinners visible and removes unit marks on unmark and clear', () => {
    document.body.innerHTML =
      '<div data-testid="tweetText">Original<div>Mention</div><code>code</code><span class="notranslate">excluded</span><span data-testid="tweet-text-show-more-link">Show more</span><span data-bilingual-web-translation><a href="/One">@One</a></span><span data-bilingual-web-error>Error</span><span data-bilingual-web-pending></span></div>';
    const original = document.body.innerHTML;
    const unit = document.body.firstElementChild!;
    const display = createPageDisplay(document, {
      unitSelector: '[data-testid="tweetText"]',
      excludedSelector: '[data-testid="tweet-text-show-more-link"]',
    });
    display.start({ mode: 'translationOnly', style: 'none' });
    display.markTranslated(unit);
    expect(getComputedStyle(unit.querySelector('div')!).display).toBe('none');
    for (const selector of [
      'code',
      '.notranslate',
      '[data-testid="tweet-text-show-more-link"]',
      '[data-bilingual-web-translation]',
      'a',
      '[data-bilingual-web-error]',
      '[data-bilingual-web-pending]',
    ]) {
      expect(getComputedStyle(unit.querySelector(selector)!).display).not.toBe('none');
    }
    expect(unit.hasAttribute('data-bilingual-web-unit')).toBe(true);
    display.unmarkTranslated(unit);
    expect(document.body.innerHTML).toBe(original);
    display.markTranslated(unit);
    display.clear();
    expect(document.body.innerHTML).toBe(original);
  });
});

describe('bilingual paragraph spacing', () => {
  it.each([
    'li',
    'td',
    'th',
    'dt',
    'dd',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'summary',
    'ul',
    'ol',
    'dl',
    'table',
    'caption',
  ])('keeps tight spacing under %s in either mode', (tag) => {
    const paragraph = document.createElement(tag);
    paragraph.innerHTML = 'Original.<span data-bilingual-web-translation>譯文。</span>';
    document.body.replaceChildren(paragraph);
    const translation = paragraph.lastElementChild!;
    const display = createPageDisplay(document);
    display.start({ mode: 'bilingual', style: 'none' });
    display.markTranslated(paragraph);

    expect(getComputedStyle(translation).marginTop).toBe('0px');
    display.update({ mode: 'translationOnly', style: 'none' });
    expect(getComputedStyle(translation).marginTop).toBe('0px');
    display.clear();
  });

  it('does not add spacing to pending spinners or inline errors in body paragraphs', () => {
    document.body.innerHTML =
      '<p>Original.<span data-bilingual-web-pending></span><span data-bilingual-web-error>Network error.</span></p>';
    const display = createPageDisplay(document);
    display.start({ mode: 'bilingual', style: 'none' });

    for (const element of document.querySelectorAll('p > span')) {
      expect(getComputedStyle(element).marginTop).toBe('0px');
    }
    display.clear();
  });

  it.each(['p', 'div', 'blockquote', 'figcaption', 'details', 'figure', 'section', 'article'])(
    'adds one line-height before a %s translation only in bilingual mode',
    (tag) => {
      document.body.innerHTML = `<${tag} style="line-height: 24px">Original.<span data-bilingual-web-translation>譯文。</span></${tag}>`;
      const paragraph = document.body.firstElementChild!;
      const translation = paragraph.lastElementChild!;
      const display = createPageDisplay(document);
      display.start({ mode: 'bilingual', style: 'none' });
      display.markTranslated(paragraph);

      expect(getComputedStyle(translation).marginTop).toBe('24px');
      display.update({ mode: 'translationOnly', style: 'none' });
      expect(getComputedStyle(translation).marginTop).toBe('0px');
      display.update({ mode: 'bilingual', style: 'grey' });
      expect(getComputedStyle(translation).marginTop).toBe('24px');
      display.clear();
    },
  );
});

describe('pending spinner stylesheet', () => {
  it('draws a currentColor ring and replaces it with static CSS ellipsis for reduced motion', () => {
    const display = createPageDisplay(document);
    display.start({ mode: 'bilingual', style: 'none' });
    const css = document.querySelector(`[${STYLESHEET_ATTRIBUTE}]`)!.textContent!;

    expect(css).toMatch(/\[data-bilingual-web-pending\]\s*\{[^}]*opacity:\s*0\.4\s*!important/s);
    expect(css).toMatch(
      /\[data-bilingual-web-pending\]::before\s*\{[^}]*width:\s*1em\s*!important/s,
    );
    expect(css).toMatch(/height:\s*1em\s*!important/);
    expect(css).toMatch(/border:\s*[^;]*currentColor\s*!important/);
    expect(css).toMatch(/border-top-color:\s*transparent\s*!important/);
    expect(css).toMatch(/animation:\s*bilingual-web-spin\s+[^;]*infinite\s*!important/);
    expect(css).toMatch(/@keyframes bilingual-web-spin\s*\{[\s\S]*rotate\(360deg\)/);
    expect(css).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\[data-bilingual-web-pending\]::before\s*\{[^}]*animation:\s*none\s*!important;[^}]*display:\s*none\s*!important;\s*\}\s*\[data-bilingual-web-pending\]::after\s*\{[^}]*content:\s*"…"\s*!important/s,
    );
    display.clear();
  });
});
