import { beforeEach, describe, expect, it } from 'vitest';
import { isInSkippedPageRegion } from './page-regions';
import {
  collectParagraphs,
  collectParagraphsIncludingRoot,
  paragraphAt,
} from './paragraph-collector';
import { segmentPostText } from './post-segments';
import { DEFAULT_SETTINGS } from './settings-values';
import { siteContentRules } from './site-content';
import { loadNewXParagraphs } from './testing/x-new';

function collectedTexts(): string[] {
  return collectParagraphs(document.body).map((p) => p.text);
}

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('paragraph collector', () => {
  it('collects all 11 paragraphs in the captured X post in order with their link markers', () => {
    const post = loadNewXParagraphs();
    const { unitSelector, excludedSelector } = siteContentRules('x.com')!;
    const paragraphs = collectParagraphs(
      document.body,
      (element) => element.matches(excludedSelector),
      unitSelector,
    );
    expect(paragraphs.map(({ element }) => element)).toEqual([post]);
    expect(segmentPostText(paragraphs[0]!.text).map(({ text }) => text)).toEqual([
      expect.stringContaining(
        'TL;DR of my new article: like <a1>@btaylor</a1> with Truss, I spent Thanksgiving asking my agents in <a2>@t3dotcodes</a2>',
      ),
      expect.stringContaining(
        'Every 6 months I run this test (last time it sparked <a3>@ppressdev</a3>',
      ),
      expect.stringContaining('🦀 Rust is not hard'),
      expect.stringContaining('🪙 The zero-pretraining tax'),
      expect.stringContaining('🕳️ Type-system soundness'),
      expect.stringContaining('🔌 Real bugs live'),
      expect.stringContaining('⚡ Synthetic speed wins'),
      expect.stringContaining('🏗️ Meanwhile, <a6>@btaylor</a6>'),
      expect.stringContaining('✅ The one thing Vow got right'),
      expect.stringContaining('The honest inventory'),
      expect.stringContaining('I cannot wait to try'),
    ]);
    expect(paragraphs[0]!.items.map(({ id }) => id)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('stores normalised unmarked link text including hidden URL spans and emoji', () => {
    document.body.innerHTML =
      '<p>See <a href="/url"><span aria-hidden="true">https://</span>example.com</a> or <a href="/report"> the   report <img alt="😀" src="/smile.png"> </a>.</p>';
    const [paragraph] = collectParagraphs(document.body);
    expect(
      paragraph!.items
        .filter((item) => item.kind === 'link')
        .map(({ text, verbatim }) => ({ text, verbatim })),
    ).toEqual([
      { text: 'https://example.com', verbatim: true },
      { text: 'the report 😀', verbatim: false },
    ]);
  });
  it('keeps nested divs as separate paragraphs without a site unit', () => {
    const outer = document.createElement('p');
    outer.append('Outer ');
    const inner = document.createElement('div');
    inner.textContent = 'Inner';
    outer.append(inner, ' tail');
    document.body.append(outer);
    expect(collectedTexts()).toEqual(['Outer tail', 'Inner']);
  });
  it('marks emoji images separately from links, including a bare heart and nested emoji', () => {
    document.body.innerHTML =
      '<p>Hello <img src="/smile.png" alt="😀"> <a href="/hi">hi <img src="/heart.png" alt="❤"></a> <img alt="Avatar"><img alt="1"><img alt="#"><img alt="hello 😀"> end.</p><p><img alt="😀"></p><p><a href="/emoji"><img alt="😀"></a></p>';
    const paragraphs = collectParagraphs(document.body);
    expect(paragraphs).toHaveLength(1);
    expect(paragraphs[0]!.text).toBe('Hello <e1/> <a1>hi <e2/></a1> end.');
    expect(paragraphs[0]!.plainText).toBe('Hello 😀 hi ❤ end.');
    expect(paragraphs[0]!.items.map(({ kind, id }) => [kind, id])).toEqual([
      ['emoji', 1],
      ['link', 1],
      ['emoji', 2],
    ]);
  });

  it('marks links in own-text order while omitting excluded and skipped links', () => {
    document.body.innerHTML =
      '<p>Read <a href="/report">the report</a> by <a href="https://x.com/AnushElangovan">@AnushElangovan</a><code><a href="/code">ignored</a></code><span class="skip"><a href="/skip">ignored</a></span>.</p><p>Plain text.</p>';
    const paragraphs = collectParagraphs(document.body, (element) => !!element.closest('.skip'));

    expect(paragraphs.map(({ text, plainText }) => ({ text, plainText }))).toEqual([
      {
        text: 'Read <a1>the report</a1> by <a2>@AnushElangovan</a2> .',
        plainText: 'Read the report by @AnushElangovan .',
      },
      { text: 'Plain text.', plainText: 'Plain text.' },
    ]);
    expect(paragraphs[0]!.items).toEqual([
      {
        kind: 'link',
        id: 1,
        element: document.querySelector('a'),
        text: 'the report',
        verbatim: false,
      },
      {
        kind: 'link',
        id: 2,
        element: document.querySelectorAll('a')[1],
        text: '@AnushElangovan',
        verbatim: true,
      },
    ]);
  });

  it('keeps br line breaks and blank lines within the paragraph own text', () => {
    document.body.innerHTML = '<p><br>  Title <br><br> A <em>quote</em>.  <br></p>';

    expect(collectedTexts()).toEqual(['Title\n\nA quote.']);
  });

  it.each(['pre', 'pre-wrap', 'pre-line', 'break-spaces'])(
    'keeps displayed newlines in %s text and trims whitespace within each line',
    (whiteSpace) => {
      document.body.innerHTML = `<p style="white-space: ${whiteSpace}">\n  Headline  \n  \n A <em>quote\n  continues</em>. \n\n</p>`;

      expect(collectedTexts()).toEqual(['Headline\n\nA quote\ncontinues.']);
      expect(paragraphAt(document.querySelector('em')!)?.text).toBe(
        'Headline\n\nA quote\ncontinues.',
      );
    },
  );

  it('collapses source-formatting newlines and separates nested blocks and excluded text', () => {
    document.body.innerHTML =
      '<div> Intro\n text<span>\n continues.</span><p>Nested.</p>Tail<code>omitted</code>end.</div>';

    expect(collectedTexts()).toEqual(['Intro text continues. Tail end.', 'Nested.']);
  });

  it('uses each text node parent white-space rather than the paragraph alone', () => {
    document.body.innerHTML =
      '<p style="white-space: pre-wrap">Title\n<span style="white-space: normal">wrapped\n source</span><span style="white-space: pre-line">\nLast\nline</span></p>';

    expect(collectedTexts()).toEqual(['Title\nwrapped source\nLast\nline']);
  });

  it('excludes the floating button and its descendants from collection and hover', () => {
    document.body.innerHTML =
      '<div>Page <bilingual-web-floating-button>Translate<p>Button text</p></bilingual-web-floating-button> text</div>';
    expect(collectedTexts()).toEqual(['Page text']);
    expect(paragraphAt(document.querySelector('bilingual-web-floating-button')!)).toBeUndefined();
    expect(paragraphAt(document.querySelector('p')!)).toBeUndefined();
  });
  it('applies page-only region skips to own text and added roots without changing hover', () => {
    document.body.innerHTML =
      '<div>Outer <header>Header <em>inline</em></header> tail <span role="navigation">Menu.</span><div role="navigation">Block menu.</div></div>';
    const skip = (element: Element) =>
      isInSkippedPageRegion(element, DEFAULT_SETTINGS.translateRegions);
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
    'article',
    'ul',
    'ol',
    'dl',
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

  it('collects progress, the step summary, and the card body as separate paragraphs', () => {
    document.body.innerHTML =
      '<div>Progress<details><summary>Step 1</summary><div>Body</div></details></div>';

    expect(
      collectParagraphs(document.body).map(({ element, text }) => [element.localName, text]),
    ).toEqual([
      ['div', 'Progress'],
      ['summary', 'Step 1'],
      ['div', 'Body'],
    ]);
  });

  it('keeps a list item, nested figure, and figure body as separate paragraphs', () => {
    document.body.innerHTML =
      '<li>Click:<figure><span>dash.example.com</span><div>Mock</div></figure></li>';

    expect(
      collectParagraphs(document.body).map(({ element, text }) => [element.localName, text]),
    ).toEqual([
      ['li', 'Click:'],
      ['figure', 'dash.example.com'],
      ['div', 'Mock'],
    ]);
  });

  it('keeps a table caption out of the enclosing paragraph and translates it on its own', () => {
    document.body.innerHTML =
      '<div>Report<table><caption>Results</caption><tr><td>Passed</td></tr></table></div>';

    expect(
      collectParagraphs(document.body).map(({ element, text }) => [element.localName, text]),
    ).toEqual([
      ['div', 'Report'],
      ['caption', 'Results'],
      ['td', 'Passed'],
    ]);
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
      ['DIV', 'Intro with <a1>a link</a1>, emphasis and a span. Tail.'],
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
