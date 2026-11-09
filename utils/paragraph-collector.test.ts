import { isInSkippedPageRegion } from './page-regions';
import { DEFAULT_SETTINGS } from './settings-values';
import { beforeEach, describe, expect, it } from 'vitest';
import { collectParagraphs, collectParagraphsIncludingRoot, paragraphAt } from './paragraph-collector';

function collectedTexts(): string[] {
  return collectParagraphs(document.body).map((p) => p.text);
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('paragraph collector', () => {
  it('excludes the floating button and its descendants from collection and hover', () => {
    document.body.innerHTML = '<div>Page <bilingual-web-floating-button>Translate<p>Button text</p></bilingual-web-floating-button> text</div>';
    expect(collectedTexts()).toEqual(['Page text']);
    expect(paragraphAt(document.querySelector('bilingual-web-floating-button')!)).toBeUndefined();
    expect(paragraphAt(document.querySelector('p')!)).toBeUndefined();
  });
  it('applies page-only region skips to own text and added roots without changing hover', () => {
    document.body.innerHTML = '<div>Outer <header>Header <em>inline</em></header> tail <span role="navigation">Menu.</span><div role="navigation">Block menu.</div></div>';
    const skip = (element: Element) => isInSkippedPageRegion(element, DEFAULT_SETTINGS.translateRegions);
    expect(collectParagraphs(document.body, skip).map((p) => p.text)).toEqual(['Outer tail']);
    const menu = document.querySelector('div[role="navigation"]')!;
    expect(collectParagraphsIncludingRoot(menu, skip)).toEqual([]);
    expect(collectParagraphsIncludingRoot(menu).map((p) => p.text)).toEqual(['Block menu.']);
    expect(paragraphAt(menu)?.text).toBe('Block menu.');
    expect(paragraphAt(document.querySelector('em')!)?.text).toBe('Outer Header inline tail Menu.');
  });
  it.each([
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
  ])('collects a %s with own text', (tag) => {
    const html = `<${tag}>Some text.</${tag}>`;
    document.body.innerHTML = ['li'].includes(tag)
      ? `<ul>${html}</ul>`
      : ['td', 'th'].includes(tag)
        ? `<table><tbody><tr>${html}</tr></tbody></table>`
        : ['dd', 'dt'].includes(tag)
          ? `<dl>${html}</dl>`
          : html;

    const [paragraph] = collectParagraphs(document.body);

    expect(paragraph?.element.tagName.toLowerCase()).toBe(tag);
    expect(paragraph?.text).toBe('Some text.');
  });

  it('skips an element whose own text is only whitespace', () => {
    document.body.innerHTML = '<p>  \n\t </p><div> <p>Inner.</p> </div>';

    expect(collectedTexts()).toEqual(['Inner.']);
  });

  it('splits nested blocks so the outer element keeps only its own text', () => {
    document.body.innerHTML =
      '<div>Intro with <a href="#">a link</a>, <em>emphasis</em> and <span>a span</span>.<p>Nested paragraph.</p>Tail.</div>';

    const paragraphs = collectParagraphs(document.body);

    expect(paragraphs.map((p) => [p.element.tagName, p.text])).toEqual([
      ['DIV', 'Intro with a link, emphasis and a span. Tail.'],
      ['P', 'Nested paragraph.'],
    ]);
  });

  it.each([
    ['code', '<code><div>Excluded.</div></code>'],
    ['pre', '<pre><p>Excluded.</p></pre>'],
    ['script', '<script>var excluded = "<p>Excluded.</p>";</script>'],
    ['style', '<style>p::after { content: "Excluded."; }</style>'],
    ['.notranslate', '<div class="notranslate"><p>Excluded.</p></div>'],
    ['[translate="no"]', '<div translate="no"><p>Excluded.</p></div>'],
    ['input', '<p><input value="Excluded."></p>'],
    ['textarea', '<div><textarea>Excluded.</textarea></div>'],
    ['select', '<div><select><option>Excluded.</option></select></div>'],
    ['[contenteditable]', '<div contenteditable><p>Excluded.</p></div>'],
    ['[contenteditable="true"]', '<div contenteditable="true"><p>Excluded.</p></div>'],
    ['[contenteditable=""]', '<div contenteditable=""><p>Excluded.</p></div>'],
    ['[contenteditable="plaintext-only"]', '<div contenteditable="plaintext-only">Excluded.</div>'],
  ])('never collects text inside %s', (_, html) => {
    document.body.innerHTML = `<p>Kept.</p>${html}`;

    expect(collectedTexts()).toEqual(['Kept.']);
  });

  it('never collects an element that itself matches an exclusion', () => {
    document.body.innerHTML = '<p class="notranslate">Excluded.</p><p translate="no">Excluded.</p>';

    expect(collectedTexts()).toEqual([]);
  });

  it('leaves inline excluded text out of the surrounding paragraph', () => {
    document.body.innerHTML = '<p>Call <code>main()</code> to start.</p>';

    expect(collectedTexts()).toEqual(['Call to start.']);
  });

  it('collects content inside contenteditable="false"', () => {
    document.body.innerHTML = '<div contenteditable="false"><p>Kept.</p></div>';

    expect(collectedTexts()).toEqual(['Kept.']);
  });

  it('excludes pending marks from initial collection, added subtrees, and hover', () => {
    document.body.innerHTML =
      '<p>Original.<span data-bilingual-web-pending><span>Ignored.</span></span></p>' +
      '<div data-bilingual-web-pending><p>Ignored too.</p></div>';

    expect(collectedTexts()).toEqual(['Original.']);
    for (const mark of document.querySelectorAll('[data-bilingual-web-pending]')) {
      expect(collectParagraphsIncludingRoot(mark)).toEqual([]);
      expect(paragraphAt(mark)).toBeUndefined();
    }
  });

  it("never collects the extension's own translation elements", () => {
    document.body.innerHTML =
      '<p>Original.<span data-bilingual-web-translation="" style="display: block;">譯文。</span></p>' +
      '<div data-bilingual-web-translation=""><p>譯文。</p></div>';

    expect(collectedTexts()).toEqual(['Original.']);
  });
});
