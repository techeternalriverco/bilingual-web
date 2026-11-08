import { afterEach, describe, expect, it } from 'vitest';
import { createPageDisplay, STYLESHEET_ATTRIBUTE } from './page-display';

// jsdom does not render pseudo-elements or evaluate motion media queries.
afterEach(() => {
  document.head.innerHTML = '';
  document.documentElement.removeAttribute('data-bilingual-web-mode');
  document.documentElement.removeAttribute('data-bilingual-web-translation-style');
});

describe('pending spinner stylesheet', () => {
  it('draws a currentColor ring and replaces it with static CSS ellipsis for reduced motion', () => {
    const display = createPageDisplay(document);
    display.start({ mode: 'bilingual', style: 'none' });
    const css = document.querySelector(`[${STYLESHEET_ATTRIBUTE}]`)!.textContent!;

    expect(css).toMatch(/\[data-bilingual-web-pending\]\s*\{[^}]*opacity:\s*0\.4\s*!important/s);
    expect(css).toMatch(/\[data-bilingual-web-pending\]::before\s*\{[^}]*width:\s*1em\s*!important/s);
    expect(css).toMatch(/height:\s*1em\s*!important/);
    expect(css).toMatch(/border:\s*[^;]*currentColor\s*!important/);
    expect(css).toMatch(/border-top-color:\s*transparent\s*!important/);
    expect(css).toMatch(/animation:\s*bilingual-web-spin\s+[^;]*infinite\s*!important/);
    expect(css).toMatch(/@keyframes bilingual-web-spin\s*\{[^]*rotate\(360deg\)/);
    expect(css).toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{\s*\[data-bilingual-web-pending\]::before\s*\{[^}]*animation:\s*none\s*!important;[^}]*display:\s*none\s*!important;\s*\}\s*\[data-bilingual-web-pending\]::after\s*\{[^}]*content:\s*"…"\s*!important/s);
    display.clear();
  });
});
