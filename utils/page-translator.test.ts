import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';
import { browser } from 'wxt/browser';
import type { LanguageDetector } from './language-check';
import { requestPageSettings } from './messaging';
import { createPageTranslator } from './page-translator';
import {
  ERROR_ATTRIBUTE,
  PENDING_ATTRIBUTE,
  POST_COPY_ATTRIBUTE,
  TRANSLATION_ATTRIBUTE,
} from './paragraph-collector';
import { SEGMENTED_POST_ATTRIBUTE } from './post-copy';
import {
  type PageSettings,
  DEFAULT_SETTINGS as STORED_DEFAULTS,
  toPageSettings,
} from './settings-values';
import {
  currentObserver,
  installFakeIntersectionObserver,
  intersect,
} from './testing/fake-intersection-observer';
import { articlePage, articleReadView } from './testing/x-article';
import { loadNewXParagraphs, newXArticlePage, newXStatus, newXTimeline } from './testing/x-new';
import { anushPost, asusPost } from './testing/x-posts';
import { createIndexedDbTranslationCache } from './translation-cache';
import { TranslationFailure } from './translation-failure';
import {
  createTranslationService,
  type TranslateRequest,
  type TranslateResponse,
} from './translation-service';

const DEFAULT_SETTINGS = toPageSettings(STORED_DEFAULTS);
const withKey: PageSettings = { ...DEFAULT_SETTINGS, hasApiKey: true };

/** A stub translation service that "translates" each paragraph to `[zh] <text>`. */
function echoService() {
  return vi.fn(async (request: TranslateRequest) =>
    Object.fromEntries(request.paragraphs.map((p) => [p.id, `[zh] ${p.text}`])),
  );
}

/** A fake detector that reports Chinese (Traditional) for any text containing CJK characters. */
const fakeDetector: LanguageDetector = {
  detect: async (text) =>
    /\p{Script=Han}/u.test(text)
      ? { language: 'zh-Hant', reliable: true }
      : { language: 'en', reliable: true },
};

// Every translator listens on the shared test document; each test detaches the ones it made.
const translatorsToDetach = new Set<AbortController>();

afterEach(() => {
  for (const controller of translatorsToDetach) controller.abort();
  translatorsToDetach.clear();
});

function setup(
  options: {
    settings?: PageSettings;
    getSettings?: () => Promise<PageSettings>;
    translate?: Mock<(request: TranslateRequest) => Promise<TranslateResponse>>;
    detector?: LanguageDetector;
    hostname?: string;
  } = {},
) {
  const translate = options.translate ?? echoService();
  let current = options.settings ?? withKey;
  const listeners = new Set<(settings: PageSettings) => void>();
  const controller = new AbortController();
  translatorsToDetach.add(controller);
  const translator = createPageTranslator({
    document,
    getSettings: options.getSettings ?? (async () => current),
    watchSettings: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    translate,
    detector: options.detector ?? fakeDetector,
    signal: controller.signal,
    hostname: options.hostname ?? 'example.com',
  });
  /** Saves `changes` and notifies watchers, like a change made in the popup. */
  function changeSettings(changes: Partial<PageSettings>) {
    current = { ...current, ...changes };
    for (const listener of listeners) listener(current);
  }
  return { translator, translate, changeSettings, controller };
}

/** Reports every paragraph the translator is observing as intersecting the viewport. */
function scrollAllIntoView() {
  const observer = currentObserver();
  if (observer) observer.report([...observer.observed]);
}

function translations(): Element[] {
  return [...document.querySelectorAll(`[${TRANSLATION_ATTRIBUTE}]`)];
}

function errors(): Element[] {
  return [...document.querySelectorAll(`[${ERROR_ATTRIBUTE}]`)];
}

/**
 * The real Translation service with an empty in-memory cache, so tests can stub `fetch` and see
 * the typed failure the page translator receives.
 */
function realService() {
  const service = createTranslationService({
    getSettings: async () => ({ ...STORED_DEFAULTS, apiKey: 'sk-or-123' }),
    cache: { getMany: async (keys) => keys.map(() => undefined), setMany: async () => {} },
  });
  return vi.fn((request: TranslateRequest) => service.translate(request));
}

beforeEach(() => {
  // Earlier tests may leave a page translated; start each from a clean root.
  for (const root of [document.documentElement, document.body]) {
    for (const { name } of [...root.attributes]) root.removeAttribute(name);
  }
  document.head.innerHTML = '<title>Page title</title>';
  document.body.innerHTML = '';
  installFakeIntersectionObserver();
});

describe('translated link colors', () => {
  it.each(['bilingual', 'translationOnly'] as const)(
    'matches stylesheet-colored ordinary and URL links in %s mode',
    async (displayMode) => {
      document.head.insertAdjacentHTML(
        'beforeend',
        '<style>p > a { color: rgb(40, 110, 90); } [data-bilingual-web-translation] a { color: rgb(160, 60, 40) !important; }</style>',
      );
      document.body.innerHTML =
        '<p>Read <a href="/report">the report</a> at <a href="https://example.com">https://example.com</a>.</p>';
      const original = document.body.innerHTML;
      const originals = [...document.querySelectorAll('a')];
      const colors = originals.map((link) => getComputedStyle(link).color);
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: '閱讀<a1>報告</a1>：<a2>https://example.com</a2>。',
      }));
      const { translator } = setup({ translate, settings: { ...withKey, displayMode } });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      const links = [...translations()[0]!.querySelectorAll('a')];
      expect(links.map((link) => link.textContent)).toEqual(['報告', 'https://example.com']);
      expect(links.map((link) => getComputedStyle(link).color)).toEqual(colors);
      if (displayMode === 'translationOnly') {
        expect(getComputedStyle(originals[0]!).display).toBe('none');
        expect(getComputedStyle(originals[0]!).color).toBe(colors[0]);
      }
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it.each(['viewport', 'pending', 'Retry'] as const)(
    'keeps the first live color snapshot despite mutation during %s',
    async (path) => {
      document.body.innerHTML =
        '<p>Read <a href="/report" style="color: rgb(80, 120, 160); font-weight: 900; text-decoration: overline">the report</a>.</p>';
      const source = document.querySelector('a')!;
      const color = getComputedStyle(source).color;
      let resolve!: (reply: TranslateResponse) => void;
      const translate = echoService();
      if (path === 'pending')
        translate.mockImplementationOnce(
          () =>
            new Promise((done) => {
              resolve = done;
            }),
        );
      if (path === 'Retry')
        translate.mockRejectedValueOnce(new TranslationFailure({ type: 'network' }));
      const { translator } = setup({ translate });
      await translator.toggle();
      if (path !== 'viewport') {
        scrollAllIntoView();
        await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
        if (path === 'Retry') await vi.waitFor(() => expect(errors()).toHaveLength(1));
      }
      source.style.color = 'rgb(160, 120, 80)';
      const original = document.body.cloneNode(true) as HTMLElement;
      for (const error of original.querySelectorAll(`[${ERROR_ATTRIBUTE}]`)) error.remove();
      if (path === 'viewport') scrollAllIntoView();
      if (path === 'pending')
        resolve({ [translate.mock.calls[0]![0].paragraphs[0]!.id]: '閱讀<a1>報告</a1>。' });
      if (path === 'Retry') errors()[0]!.querySelector('button')!.click();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      const link = translations()[0]!.querySelector('a')!;
      expect(getComputedStyle(link).color).toBe(color);
      expect(link.style.getPropertyPriority('color')).toBe('important');
      expect([...link.style]).toEqual(['color']);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original.innerHTML);
    },
  );

  it('matches live X inline mention and URL colors through page snapshots and restores exactly', async () => {
    document.body.innerHTML = `<article>${asusPost}</article>`;
    const original = document.body.innerHTML;
    const originals = [...document.querySelectorAll('a')];
    const colors = originals.map((link) => getComputedStyle(link).color);
    const { translator } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const links = [...translations()[0]!.querySelectorAll('a')];
    expect(links.map((link) => link.textContent)).toEqual(['@ASUS', 'https://arewearmyet.com']);
    expect(links.map((link) => getComputedStyle(link).color)).toEqual(colors);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });
});

const articleTexts = [
  'Why Software Factories Fail',
  'or: the harness is not enough',
  'Update - the talk version of this post is live on youtube: <a1>https://www.youtube.com/watch?v=Ib5GBkD555M</a1>',
  'Part 1 in a series.',
  'Part 2 is here: <a1>https://x.com/dexhorthy/status/2081058573556306030</a1>',
  'Part 3 is here: <a1>https://x.com/dexhorthy/status/2081797628552270027</a1>',
  'i guess we doin loops now',
  "We're all racing to put AI coding into production. A lot has been said about loop engineering, and the prevailing wisdom is that we should probably write more loops.",
  '<a1>StrongDM wrote about their lights-off software factory</a1> where no human reads code and no human writes code.',
  'The narrative goes something like this:',
  'You are the bottleneck.',
  'The models are good enough.',
  'Code is free.',
  'Just ship more stuff.',
  'More comments, longer comments, and tons of PRs getting merged with no review at all.',
  'Incidents are way up.',
  'Bugs per developer are way up.',
  'Thanks to <a1>@addyosmani</a1>, <a2>@CyrusNewDay</a2>, <a3>@HamelHusain</a3>, <a4>@zeeg</a4>, <a5>@dillon_mulroy</a5>, <a6>@nayshins</a6>, and <a7>@jeffreyhuber</a7> for feedback on this post.',
  'A developer vibe-coding a side project a dozen people will ever run, and a team keeping a ten-year-old enterprise system alive for another quarter, share almost no constraints worth naming, and most of the advice in circulation is really one of those two people telling the other how to live.',
];

describe('live X article units', () => {
  it.each([
    ['[data-testid="twitter-article-title"]', 'Why Software Factories Fail'],
    ['h2', 'i guess we doin loops now'],
  ])(
    'retranslates changed article unit text for %s without another viewport entry',
    async (selector, text) => {
      document.body.innerHTML = articlePage('article');
      const expected = document.body.cloneNode(true) as HTMLElement;
      const replacement = 'Updated article text after a live edit';
      expected.querySelector(selector)!.textContent = replacement;
      const source = document.querySelector(selector)!;
      const { translator, translate } = setup({ hostname: 'x.com' });
      await translator.toggle();
      intersect(source);
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      source.textContent = replacement;
      await vi.waitFor(() => expect(sentTexts(translate)).toEqual([text, replacement]));
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(translations()[0]!.parentElement).toBe(source);
      expect(translations()[0]!.textContent).toBe(`[zh] ${replacement}`);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(expected.innerHTML);
    },
  );

  it('retries only a failed article block and retains its mention links', async () => {
    document.body.innerHTML = articlePage('article');
    const original = document.body.innerHTML;
    const source = document.querySelector('a[href="https://x.com/addyosmani"]')!;
    const block = source.closest('[data-block="true"]')!;
    const translate = echoService();
    translate.mockRejectedValueOnce(new TranslationFailure({ type: 'network' }));
    const { translator } = setup({
      hostname: 'x.com',
      translate,
      settings: { ...withKey, displayMode: 'translationOnly' },
    });
    await translator.toggle();
    intersect(block);
    await vi.waitFor(() => expect(errors()).toHaveLength(1));
    expect(errors()[0]!.parentElement).toBe(block);
    expect(errors()[0]).toHaveTextContent('Network error.');
    expect(source).toBeVisible();
    errors()[0]!.querySelector('button')!.click();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(errors()).toHaveLength(0);
    expect(sentTexts(translate)).toEqual([articleTexts[17], articleTexts[17]]);
    const copy = translations()[0]!.querySelector('a')!;
    expect(copy.getAttribute('href')).toBe('https://x.com/addyosmani');
    expect(copy.textContent).toBe('@addyosmani');
    expect(getComputedStyle(copy).color).toBe(getComputedStyle(source).color);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it('uses parent-tag spacing and live translation styles without resending article blocks', async () => {
    document.head.insertAdjacentHTML('beforeend', '<style>body { line-height: 24px; }</style>');
    document.body.innerHTML = articlePage('article');
    const original = document.body.innerHTML;
    const { translator, translate, changeSettings } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(19));
    for (const translation of translations()) {
      expect(getComputedStyle(translation).marginTop).toBe(
        ['DIV', 'BLOCKQUOTE'].includes(translation.parentElement!.tagName) ? '24px' : '0px',
      );
    }
    const source = document.querySelector('a[href="https://x.com/addyosmani"]')!;
    const color = getComputedStyle(source).color;
    const copy = source.closest('[data-block="true"]')!.lastElementChild!.querySelector('a')!;
    changeSettings({ translationStyle: 'grey' });
    for (const translation of translations())
      expect(getComputedStyle(translation).color).toBe('rgb(128, 128, 128)');
    expect(getComputedStyle(copy).color).toBe(color);
    changeSettings({ translationStyle: 'dashedUnderline', displayMode: 'translationOnly' });
    for (const translation of translations()) {
      expect(getComputedStyle(translation).textDecoration).toBe('underline dashed');
      expect(getComputedStyle(translation).marginTop).toBe('0px');
    }
    expect(getComputedStyle(copy).color).toBe(color);
    await settle();
    expect(sentTexts(translate)).toEqual(articleTexts);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it('hides whole article originals in translation-only mode while keeping translations and all media visible', async () => {
    document.body.innerHTML = articlePage('status');
    const original = document.body.innerHTML;
    const { translator, changeSettings } = setup({
      hostname: 'x.com',
      settings: { ...withKey, displayMode: 'translationOnly' },
    });
    const units = [
      ...document.querySelectorAll(
        '[data-testid="twitter-article-title"], [data-block="true"]:not(section)',
      ),
    ];
    const originals = units.flatMap((unit) => [...unit.children]);
    const media = [...document.querySelectorAll('section, img, video')];
    expect(media).toHaveLength(6);
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(19));
    for (const unit of units) expect(unit).toHaveAttribute('data-bilingual-web-unit');
    for (const child of originals) expect(getComputedStyle(child).display).toBe('none');
    for (const translation of translations()) expect(translation).toBeVisible();
    for (const item of media) {
      expect(getComputedStyle(item).display).not.toBe('none');
      expect(item).toBeVisible();
    }
    changeSettings({ displayMode: 'bilingual' });
    for (const child of originals) expect(getComputedStyle(child).display).not.toBe('none');
    changeSettings({ displayMode: 'translationOnly' });
    for (const child of originals) expect(getComputedStyle(child).display).toBe('none');
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it.each([
    ['mention', 'a[href="https://x.com/addyosmani"]', articleTexts[17]],
    ['title', '[data-testid="twitter-article-title"] span', articleTexts[0]],
    ['image section', 'section img', undefined],
    ['video section', 'section video', undefined],
  ] as const)(
    'hovering the %s targets only its article unit, never media',
    async (_name, selector, text) => {
      document.body.innerHTML = articlePage('status');
      const original = document.body.innerHTML;
      const { translator, translate, controller } = setup({ hostname: 'x.com' });
      await translator.ready;
      const target = document.querySelector(selector)!;
      movePointer(target);
      pressModifier('shift');
      movePointer(target, 'shift');
      if (text) await vi.waitFor(() => expect(translations()).toHaveLength(1));
      await settle();
      expect(sentTexts(translate)).toEqual(text ? [text] : []);
      if (text)
        expect(translations()[0]!.parentElement).toBe(
          target.closest('[data-block="true"], [data-testid="twitter-article-title"]'),
        );
      expect(translator.getState()).toBe('original');
      controller.abort();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it.each(['bilingual', 'translationOnly'] as const)(
    'keeps article mentions and URLs verbatim, linked, and in their original color in %s mode',
    async (displayMode) => {
      document.body.innerHTML = articlePage('article');
      const original = document.body.innerHTML;
      const mention = document.querySelector('a[href="https://x.com/addyosmani"]')!;
      const url = document.querySelector(
        'a[href="https://x.com/dexhorthy/status/2081058573556306030"]',
      )!;
      const originals = [mention, url];
      const colors = originals.map((link) => getComputedStyle(link).color);
      const blocks = originals.map((link) => link.closest('[data-block="true"]')!);
      const { translator, translate } = setup({
        hostname: 'x.com',
        settings: { ...withKey, displayMode },
      });
      await translator.toggle();
      intersect(...blocks);
      await vi.waitFor(() => expect(translations()).toHaveLength(2));
      expect(sentTexts(translate)).toEqual([articleTexts[17], articleTexts[4]]);
      originals.forEach((source, index) => {
        const copy = blocks[index]!.lastElementChild!.querySelector(
          `a[href="${source.getAttribute('href')}"]`,
        )!;
        expect(copy.textContent).toBe(source.textContent);
        expect(getComputedStyle(copy).color).toBe(colors[index]);
        expect(getComputedStyle(copy).display).not.toBe('none');
        expect(copy.getAttribute('target')).toBe('_blank');
        const click = new MouseEvent('click', { bubbles: true, cancelable: true });
        // Cancel at the host boundary to avoid navigating jsdom; extension listeners must not cancel it.
        const hostClick = vi.fn((event: Event) => {
          expect(event.defaultPrevented).toBe(false);
          event.preventDefault();
        });
        document.body.addEventListener('click', hostClick, { once: true });
        copy.dispatchEvent(click);
        expect(hostClick).toHaveBeenCalledOnce();
      });
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it.each(['added later', 'always'] as const)(
    'collects the article through the %s path',
    async (path) => {
      document.body.innerHTML = path === 'always' ? articlePage('article') : '';
      const { translator, translate } = setup({
        hostname: 'x.com',
        settings: path === 'always' ? { ...withKey, siteRules: { 'x.com': 'always' } } : withKey,
      });
      await translator.ready;
      if (path === 'added later') {
        await translator.toggle();
        document.body.insertAdjacentHTML('beforeend', articleReadView);
      }
      const original = document.body.innerHTML;
      await vi.waitFor(() => expect(currentObserver()!.observed.size).toBe(19));
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(19));
      expect(sentTexts(translate)).toEqual(articleTexts);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it('keeps normal posts unchanged beside an article and ignores timeline preview titles', async () => {
    document.body.innerHTML = `<div data-testid="twitter-article-title">Preview title</div><article>${anushPost}</article>${articlePage('status')}`;
    const original = document.body.innerHTML;
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(20));
    expect(sentTexts(translate)).toEqual([
      expect.stringContaining('AMD 495 that <a1>@AnushElangovan</a1> gave me'),
      ...articleTexts,
    ]);
    expect(
      document
        .querySelector('[data-testid="tweetText"]')!
        .querySelectorAll(`[${TRANSLATION_ATTRIBUTE}]`),
    ).toHaveLength(1);
    expect(document.querySelector('[data-testid="twitter-article-title"]')!.textContent).toBe(
      'Preview title',
    );
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it('sends only article blocks that reach the viewport', async () => {
    document.body.innerHTML = articlePage('article');
    const original = document.body.innerHTML;
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    expect(translate).not.toHaveBeenCalled();
    intersect(document.querySelector('[data-testid="twitter-article-title"]')!);
    await vi.waitFor(() => expect(sentTexts(translate)).toEqual(['Why Software Factories Fail']));
    intersect(document.querySelector('h2')!);
    await vi.waitFor(() =>
      expect(sentTexts(translate)).toEqual([
        'Why Software Factories Fail',
        'i guess we doin loops now',
      ]),
    );
    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it.each(['status', 'article'] as const)(
    'translates the title and each text block separately on the %s page, then restores exactly',
    async (form) => {
      document.body.innerHTML = articlePage(form);
      const original = document.body.innerHTML;
      const { translator, translate } = setup({ hostname: 'x.com' });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(19));
      expect(sentTexts(translate)).toEqual(articleTexts);
      const units = [
        ...document.querySelectorAll(
          '[data-testid="twitter-article-title"], [data-block="true"]:not(section)',
        ),
      ];
      expect(translations().map((translation) => translation.parentElement)).toEqual(units);
      for (const unit of units)
        expect(unit.lastElementChild!.hasAttribute(TRANSLATION_ATTRIBUTE)).toBe(true);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );
});

describe('new X article units', () => {
  it.each(['status', 'article'] as const)(
    'translates the title and body progressively on the live %s layout',
    async (form) => {
      document.body.innerHTML = `${newXArticlePage(form)}<article><div><h1 data-article-part="title">Preview card title</h1></div></article>`;
      const body = document.querySelector('[data-article-body-html]')!;
      body.insertAdjacentHTML('beforeend', '<pre><code>Excluded code block</code></pre>');
      const original = document.body.innerHTML;
      const title = document.querySelector('h1')!;
      const { translator, translate } = setup({ hostname: 'x.com' });

      await translator.toggle();
      intersect(title);
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(sentTexts(translate)).toEqual([
        'How to Build a Multi-Agent Orchestrator from Scratch',
      ]);
      expect(title.lastElementChild).toBe(translations()[0]);

      scrollAllIntoView();
      const bodyTexts = [
        "I've been tearing apart the architectures of multi-agent orchestration tools like T3 Code and Orca lately.",
        'Running models from different providers side by side feels great as a user. Once you put Claude Code and Codex at the same table, though, the hard parts have almost nothing to do with prompting. They are concrete systems engineering problems.',
        'So I worked backward from a simple question:',
        'If I were to build a multi-agent orchestration tool from scratch, what modules would I need from bottom to top, and what are the real engineering trade-offs in each layer?',
        'Skip the boilerplate code. Here is the architecture from first principles, built around goals and trade-offs.',
        'Orchestration Tools vs. Agent Harnesses',
        'Before talking about architecture, we need to separate two concepts that get conflated constantly: Agent Harnesses & Orchestration Tools.',
        'Capability injection: How does an underlying model know it is running inside an orchestrator and can summon other agents?',
        'Inter-agent communication: Two agents have no direct pipe between them, how do messages and tasks move?',
        'State & fault tolerance: When unpredictable crashes happen, how do you keep global state intact?',
        'Context handoff: Each harness owns its own isolated session, how do you switch models without losing conversation history and prompt cache?',
        'You are running inside my host environment,',
        'You have the ability to summon other agents.',
        'Dimension',
        'MCP (e.g., T3 Code)',
        'CLI + Skill (e.g., Orca)',
        'Call Reliability',
        'High',
        'Medium',
        'Workflow Composition',
        'Weak',
        'Strong',
        'Integration Cost',
        'Medium',
        'Very low',
        'Context Overhead',
        'Higher',
        'Low',
        'State Persistence & Fault Tolerance',
        'Note: keep prompt cache TTL in mind (typically a few minutes to an hour depending on the provider).',
      ];
      const accompanyingPost =
        form === 'status'
          ? [
              "Maybe you find T3, Orca, and Paseo useful, but have you ever think about how they actually work? Most people don't even understand the difference between a harness and orchestration tools, but I plan to teach you build your own productivity from scratch.",
            ]
          : [];
      const total = 1 + accompanyingPost.length + bodyTexts.length;
      await vi.waitFor(() => expect(translations()).toHaveLength(total));
      expect(sentTexts(translate).slice(1)).toEqual([...accompanyingPost, ...bodyTexts]);
      const parents = translations().map((translation) => translation.parentElement!);
      expect(new Set(parents).size).toBe(total);
      expect(
        parents.filter((parent) => body.contains(parent)).map((parent) => parent.tagName),
      ).toEqual([
        'P',
        'P',
        'P',
        'P',
        'P',
        'H2',
        'P',
        'LI',
        'LI',
        'LI',
        'LI',
        'LI',
        'LI',
        ...Array(15).fill('P'),
        'H3',
        'BLOCKQUOTE',
      ]);
      expect(
        translations().every((translation) => translation === translation.parentElement?.lastChild),
      ).toBe(true);

      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it.each(['toggle', 'added later', 'hover'] as const)(
    'translates nested blocks only at their enclosing unit via %s',
    async (path) => {
      document.body.innerHTML =
        '<div data-article-part="body"><div data-article-body-html></div></div>';
      const body = document.querySelector('[data-article-body-html]')!;
      const blocks =
        '<ul><li>Outer item <p>inner paragraph</p></li></ul><blockquote><p>Quoted paragraph</p></blockquote>';
      if (path !== 'added later') body.innerHTML = blocks;
      const { translator, translate } = setup({ hostname: 'x.com' });

      if (path === 'hover') {
        await translator.ready;
        for (const child of body.querySelectorAll('p')) movePointer(child, 'shift');
      } else {
        await translator.toggle();
        if (path === 'added later') {
          body.innerHTML = blocks;
          await vi.waitFor(() =>
            expect(currentObserver()?.observed.has(body.querySelector('li')!)).toBe(true),
          );
        }
        scrollAllIntoView();
      }
      await vi.waitFor(() => expect(translations()).toHaveLength(2));
      expect(sentTexts(translate)).toEqual(['Outer item inner paragraph', 'Quoted paragraph']);
      expect(translations().map((translation) => translation.parentElement?.tagName)).toEqual([
        'LI',
        'BLOCKQUOTE',
      ]);
    },
  );
});

describe('segmented X posts', () => {
  it('sends 11 separate paragraphs and interleaves the captured originals with their replies', async () => {
    const post = loadNewXParagraphs();
    const { translator, translate } = setup({ hostname: 'x.com' });
    let nextReply = 0;
    translate.mockImplementation(async ({ paragraphs }) =>
      Object.fromEntries(
        paragraphs.map(({ id }) => {
          nextReply++;
          return [id, nextReply === 2 ? 'Second\n\nwith a blank line' : `Translation ${nextReply}`];
        }),
      ),
    );

    await translator.toggle();
    expect(translate).not.toHaveBeenCalled();
    expect([...currentObserver()!.observed]).toEqual([post]);
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(11));

    const sent = sentTexts(translate);
    expect(sent).toHaveLength(11);
    expect(sent[0]).toContain('<a1>@btaylor</a1> with Truss');
    expect(sent[1]).toContain('<a3>@ppressdev</a3>');
    expect(sent[7]).toContain('<a6>@btaylor</a6>');
    expect(sent[10]).toContain('I cannot wait to try this again');
    const replies = translations();
    expect(replies.map((reply) => reply.firstChild?.textContent?.trim())).toEqual([
      'Translation 1',
      'Second\n\nwith a blank line',
      'Translation 3',
      'Translation 4',
      'Translation 5',
      'Translation 6',
      'Translation 7',
      'Translation 8',
      'Translation 9',
      'Translation 10',
      'Translation 11',
    ]);
    expect(replies.map((reply) => reply.previousElementSibling?.textContent)).toEqual(
      [
        'TL;DR of my new article:',
        'Every 6 months I run this test',
        '🦀 Rust is not hard',
        '🪙 The zero-pretraining tax',
        '🕳️ Type-system soundness',
        '🔌 Real bugs live',
        '⚡ Synthetic speed wins',
        '🏗️ Meanwhile,',
        '✅ The one thing Vow got right',
        'The honest inventory',
        'I cannot wait to try this again',
      ].map((start) => expect.stringContaining(start)),
    );
  });

  it('keeps paragraph alignment when a reply drops a blank line inside a link label', async () => {
    document.body.innerHTML =
      '<div data-testid="tweetText" style="white-space: pre-wrap"><span>Read <a href="/article">this\n\narticle</a> first.\n\nRead the notes next.</span></div>';
    const translate = echoService().mockImplementation(({ paragraphs }) =>
      Promise.resolve(
        Object.fromEntries(
          paragraphs.map(({ id, text }) => [
            id,
            text.replaceAll('\n\n', ' ').replace('Read', 'Open'),
          ]),
        ),
      ),
    );
    const { translator } = setup({ hostname: 'x.com', translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    expect(sentTexts(translate)).toEqual([
      'Read <a1>this\n\narticle</a1> first.',
      'Read the notes next.',
    ]);
    expect(
      translations().map((reply) => [reply.previousElementSibling?.textContent, reply.textContent]),
    ).toEqual([
      ['Read this\n\narticle first.', 'Open this article first.'],
      ['Read the notes next.', 'Open the notes next.'],
    ]);
  });

  it('keeps original nodes untouched and shows usable links, emoji, and Show more', async () => {
    document.body.innerHTML = `<article><div dir="auto" lang="en" style="white-space: pre-wrap"><span>Look at <a href="/friend" style="color: rgb(25, 100, 200)">@friend</a>
then say hello <img src="/smile.png" alt="😀">

Another paragraph with <a href="/tag">#tag</a>.</span> <button>Show more</button></div></article>`;
    const before = document.body.innerHTML;
    const post = document.querySelector('[lang]')!;
    const original = post.firstElementChild!;
    const button = post.querySelector('button')!;
    const onExpand = vi.fn();
    button.addEventListener('click', onExpand);
    const originalNodes = [
      ...original.childNodes,
      ...[...original.querySelectorAll('a')].flatMap((a) => [...a.childNodes]),
      original.nextSibling!,
    ];
    const values = originalNodes.map((node) => node.nodeValue);
    const { translator, translate } = setup({ hostname: 'x.com' });
    translate.mockImplementation(async ({ paragraphs }) =>
      Object.fromEntries(
        paragraphs.map(({ id, text }) => [
          id,
          text.startsWith('Look')
            ? 'Look translated <a1>@friend</a1> <e1/>'
            : 'Tag translated <a2>#tag</a2>',
        ]),
      ),
    );

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    const copy = post.querySelector(`[${POST_COPY_ATTRIBUTE}]`)!;
    expect(post.hasAttribute(SEGMENTED_POST_ATTRIBUTE)).toBe(true);
    expect(copy.nextElementSibling).toBe(button);
    expect(getComputedStyle(original).display).toBe('none');
    expect(getComputedStyle(copy).display).not.toBe('none');
    expect(getComputedStyle(button).display).not.toBe('none');
    button.click();
    expect(onExpand).toHaveBeenCalledOnce();
    expect([...copy.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
      '/friend',
      '/friend',
      '/tag',
      '/tag',
    ]);
    expect(
      [...copy.querySelectorAll('a[href="/friend"]')].map((a) => getComputedStyle(a).color),
    ).toEqual(['rgb(25, 100, 200)', 'rgb(25, 100, 200)']);
    expect([...copy.querySelectorAll('img')].map((img) => img.alt)).toEqual(['😀', '😀']);
    expect(translations()[0]!.textContent).not.toContain('\n');
    expect(translations()[0]!.previousElementSibling!.textContent).toContain('@friend\nthen');

    function expectUntouchedOriginal() {
      const liveNodes = [
        ...post.firstElementChild!.childNodes,
        ...[...original.querySelectorAll('a')].flatMap((a) => [...a.childNodes]),
        original.nextSibling!,
      ];
      expect(liveNodes).toHaveLength(originalNodes.length);
      liveNodes.forEach((node, index) => {
        expect(node).toBe(originalNodes[index]);
      });
      expect(liveNodes.map((node) => node.nodeValue)).toEqual(values);
    }
    expectUntouchedOriginal();
    await translator.toggle();
    expect(document.body.innerHTML).toBe(before);
    expectUntouchedOriginal();
  });

  it('switches to translation-only live and preserves segments without a translation', async () => {
    document.body.innerHTML = `<div data-testid="tweetText" style="white-space: pre-wrap"><span>First line

<a href="https://example.com">example.com</a>

<img src="/smile.png" alt="😀">

Last line</span> <a data-testid="tweet-text-show-more-link">Show more</a></div>`;
    const before = document.body.innerHTML;
    const post = document.body.firstElementChild!;
    const { translator, translate, changeSettings } = setup({ hostname: 'x.com' });
    translate.mockImplementation(async ({ paragraphs }) =>
      Object.fromEntries(
        paragraphs.map(({ id, text }) => [id, text.startsWith('<a') ? text : `[zh] ${text}`]),
      ),
    );
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));

    const copy = post.querySelector(`[${POST_COPY_ATTRIBUTE}]`)!;
    const originals = [...copy.children].map((group) => group.firstElementChild!);
    const visibleOriginals = () =>
      originals.filter((element) => getComputedStyle(element).display !== 'none');
    expect(visibleOriginals()).toEqual(originals);

    changeSettings({ displayMode: 'translationOnly' });
    expect(visibleOriginals()).toEqual([originals[1], originals[2]]);
    expect(visibleOriginals()[0]!.querySelector('a')?.href).toBe('https://example.com/');
    expect(visibleOriginals()[1]!.querySelector('img')?.alt).toBe('😀');
    expect(sentTexts(translate)).toEqual(['First line', '<a1>example.com</a1>', 'Last line']);
    expect(translations().map((element) => element.textContent)).toEqual([
      '[zh] First line',
      '[zh] Last line',
    ]);
    expect(translations().every((element) => getComputedStyle(element).display !== 'none')).toBe(
      true,
    );
    expect(getComputedStyle(post.firstElementChild!).display).toBe('none');
    expect(getComputedStyle(post.lastElementChild!).display).not.toBe('none');

    changeSettings({ displayMode: 'bilingual' });
    expect(visibleOriginals()).toEqual(originals);
    changeSettings({ displayMode: 'translationOnly' });
    await translator.toggle();
    expect(document.body.innerHTML).toBe(before);
  });

  it('applies one line of spacing in the right places and updates every translation style live', async () => {
    document.body.innerHTML = `<article><div dir="auto" lang="en" style="white-space: pre-wrap; line-height: 24px"><span>First part

Second part</span></div></article>`;
    const { translator, changeSettings } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));

    const replies = translations();
    const secondGroup = replies[1]!.parentElement!;
    const spacing = () => replies.map((element) => getComputedStyle(element).marginTop);
    expect(getComputedStyle(secondGroup).marginTop).toBe('24px');
    expect(spacing()).toEqual(['24px', '24px']);

    changeSettings({ displayMode: 'translationOnly', translationStyle: 'grey' });
    expect(getComputedStyle(secondGroup).marginTop).toBe('24px');
    expect(spacing()).toEqual(['0px', '0px']);
    expect(replies.map((element) => getComputedStyle(element).color)).toEqual([
      'rgb(128, 128, 128)',
      'rgb(128, 128, 128)',
    ]);

    changeSettings({ displayMode: 'bilingual', translationStyle: 'dashedUnderline' });
    expect(spacing()).toEqual(['24px', '24px']);
    expect(replies.map((element) => getComputedStyle(element).textDecoration)).toEqual([
      'underline dashed',
      'underline dashed',
    ]);
    changeSettings({ translationStyle: 'none' });
    expect(
      replies.every((element) => getComputedStyle(element).textDecoration !== 'underline dashed'),
    ).toBe(true);
  });

  it.each([
    ['single paragraph', '<span>One paragraph</span>', ['One paragraph'], true],
    [
      'bare original text',
      'Bare first line\n\n<span>Another line</span>',
      ['Bare first line\n\nAnother line'],
      true,
    ],
    ['target language', '<span>第一段\n\n第二段</span>', [], false],
    [
      'unchanged replies',
      '<span>Unchanged first\n\nUnchanged second</span>',
      ['Unchanged first', 'Unchanged second'],
      false,
    ],
  ] as const)(
    'keeps the existing DOM behavior for %s',
    async (kind, body, expected, translated) => {
      document.body.innerHTML = `<article><div dir="auto" lang="en" style="white-space: pre-wrap">${body}</div></article>`;
      const before = document.body.innerHTML;
      const post = document.querySelector('[lang]')!;
      const { translator, translate } = setup({ hostname: 'x.com' });
      if (kind === 'unchanged replies') {
        translate.mockImplementation(async ({ paragraphs }) =>
          Object.fromEntries(paragraphs.map(({ id, text }) => [id, text])),
        );
      }
      await translator.toggle();
      scrollAllIntoView();
      if (expected.length) {
        await vi.waitFor(() => expect(sentTexts(translate)).toEqual(expected));
      } else {
        await new Promise((resolve) => setTimeout(resolve, 150));
        expect(translate).not.toHaveBeenCalled();
      }
      expect(post.querySelector(`[${POST_COPY_ATTRIBUTE}]`)).toBeNull();
      expect(post.hasAttribute(SEGMENTED_POST_ATTRIBUTE)).toBe(false);
      if (translated) {
        expect(translations()).toEqual([post.lastElementChild]);
      } else {
        expect(document.body.innerHTML).toBe(before);
      }
    },
  );
});

describe('segmented X post feedback', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('shows a spinner under each waiting segment after 300 ms and replaces them with replies', async () => {
    document.body.innerHTML = `<div data-testid="tweetText" style="white-space: pre-wrap"><span>First post line

Second post line</span> <a data-testid="tweet-text-show-more-link">Show more</a></div>`;
    const before = document.body.innerHTML;
    const translate = vi.fn(
      (request: TranslateRequest) =>
        new Promise<TranslateResponse>((resolve) => {
          setTimeout(
            () =>
              resolve(
                Object.fromEntries(request.paragraphs.map(({ id, text }) => [id, `[zh] ${text}`])),
              ),
            300,
          );
        }),
    );
    const { translator, changeSettings } = setup({ hostname: 'x.com', translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(299);
    expect(document.body.innerHTML).toBe(before);
    await vi.advanceTimersByTimeAsync(1);

    const spinners = [...document.querySelectorAll(`[${PENDING_ATTRIBUTE}]`)];
    const originals = spinners.map((spinner) => spinner.previousElementSibling!);
    expect(originals.map((original) => original.textContent)).toEqual([
      'First post line',
      'Second post line',
    ]);
    expect(originals.every((original) => getComputedStyle(original).display !== 'none')).toBe(true);
    changeSettings({ displayMode: 'translationOnly' });
    expect(originals.every((original) => getComputedStyle(original).display === 'none')).toBe(true);

    await vi.advanceTimersByTimeAsync(100);
    expect(document.querySelector(`[${PENDING_ATTRIBUTE}]`)).toBeNull();
    expect(translations().map((reply) => reply.textContent)).toEqual([
      '[zh] First post line',
      '[zh] Second post line',
    ]);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(before);
  });

  it.each(['missing reply', 'failed batch'] as const)(
    'shows local errors and retries only the clicked segment after a %s',
    async (kind) => {
      document.body.innerHTML =
        '<article><div dir="auto" lang="en" style="white-space: pre-wrap"><span>First line\n\nSecond line</span></div></article>';
      const before = document.body.innerHTML;
      const translate = echoService();
      if (kind === 'failed batch') {
        translate.mockRejectedValueOnce(new TranslationFailure({ type: 'network' }));
      } else {
        translate.mockImplementationOnce(async ({ paragraphs }) => ({
          [paragraphs[0]!.id]: '[zh] First line',
        }));
      }
      const { translator } = setup({
        hostname: 'x.com',
        translate,
        settings: { ...withKey, displayMode: 'translationOnly' },
      });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      expect(translations().map((reply) => reply.textContent)).toEqual(
        kind === 'failed batch' ? [] : ['[zh] First line'],
      );
      expect(errors().map((error) => error.previousElementSibling?.textContent)).toEqual(
        kind === 'failed batch' ? ['First line', 'Second line'] : ['Second line'],
      );
      const error = errors().at(-1)!;
      expect(getComputedStyle(error.previousElementSibling!).display).toBe('none');
      const retry = error.querySelector('button')!;
      retry.click();
      await vi.advanceTimersByTimeAsync(100);
      expect(sentTexts(translate)).toEqual(['First line', 'Second line', 'Second line']);
      expect(translations().map((reply) => reply.textContent)).toEqual(
        kind === 'failed batch' ? ['[zh] Second line'] : ['[zh] First line', '[zh] Second line'],
      );
      expect(errors()).toHaveLength(kind === 'failed batch' ? 1 : 0);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(before);
    },
  );

  it.each(['initial request', 'Retry'] as const)(
    'removes a copy when all results are unchanged after a slow %s',
    async (path) => {
      document.body.innerHTML =
        '<article><div dir="auto" lang="en" style="white-space: pre-wrap"><span>First line\n\nSecond line</span></div></article>';
      const before = document.body.innerHTML;
      const post = document.querySelector('[lang]')!;
      const translate = vi.fn(
        (request: TranslateRequest) =>
          new Promise<TranslateResponse>((resolve) => {
            setTimeout(
              () =>
                resolve(Object.fromEntries(request.paragraphs.map(({ id, text }) => [id, text]))),
              300,
            );
          }),
      );
      if (path === 'Retry')
        translate.mockRejectedValueOnce(new TranslationFailure({ type: 'network' }));
      const { translator } = setup({ hostname: 'x.com', translate });
      await translator.toggle();
      scrollAllIntoView();
      if (path === 'Retry') {
        await vi.advanceTimersByTimeAsync(100);
        for (const error of errors()) error.querySelector('button')!.click();
      }

      await vi.advanceTimersByTimeAsync(300);
      expect(document.querySelectorAll(`[${PENDING_ATTRIBUTE}]`)).toHaveLength(2);
      await vi.advanceTimersByTimeAsync(100);
      expect(document.body.innerHTML).toBe(before);

      movePointer(post.firstElementChild!, 'shift');
      await vi.advanceTimersByTimeAsync(500);
      expect(translate).toHaveBeenCalledTimes(path === 'Retry' ? 2 : 1);
      expect(document.body.innerHTML).toBe(before);
    },
  );

  it('restores the original while segment spinners are visible and ignores late results', async () => {
    document.body.innerHTML =
      '<div data-testid="tweetText" style="white-space: pre-wrap"><span>First line\n\nSecond line</span></div>';
    const before = document.body.innerHTML;
    const translate = vi.fn(
      (request: TranslateRequest) =>
        new Promise<TranslateResponse>((resolve) => {
          setTimeout(
            () =>
              resolve(
                Object.fromEntries(request.paragraphs.map(({ id, text }) => [id, `[zh] ${text}`])),
              ),
            300,
          );
        }),
    );
    const { translator } = setup({ hostname: 'x.com', translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(300);
    expect(document.querySelectorAll(`[${PENDING_ATTRIBUTE}]`)).toHaveLength(2);
    await translator.toggle();
    await vi.advanceTimersByTimeAsync(100);
    expect(document.body.innerHTML).toBe(before);
  });
});

describe('segmented X post updates', () => {
  it('uses the segmented path on hover and keeps the copy selectable without hover requests', async () => {
    document.body.innerHTML =
      '<article style="user-select: none"><div dir="auto" lang="en" style="white-space: pre-wrap"><span>Hover first\n\nHover second</span></div></article>';
    const post = document.querySelector('[lang]')!;
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.ready;
    movePointer(post.firstElementChild!, 'shift');
    await vi.waitFor(() =>
      expect(translations().map((reply) => reply.textContent)).toEqual([
        '[zh] Hover first',
        '[zh] Hover second',
      ]),
    );
    expect(translator.getState()).toBe('original');

    const copy = post.querySelector(`[${POST_COPY_ATTRIBUTE}]`)!;
    expect(getComputedStyle(copy).userSelect).toBe('text');
    movePointer(copy.firstElementChild!, 'shift');
    await translator.toggle();
    scrollAllIntoView();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(sentTexts(translate)).toEqual(['Hover first', 'Hover second']);
    expect(post.querySelector(`[${POST_COPY_ATTRIBUTE}]`)).toBe(copy);
  });

  it.each([false, true])(
    'rebuilds the copy after Show more, reuses cached segments, and handles a later single paragraph (body opts out: %s)',
    async (rootOptsOut) => {
      if (rootOptsOut) document.body.setAttribute('translate', 'no');
      document.body.innerHTML =
        '<article><div dir="auto" lang="en" style="white-space: pre-wrap"><span>First line\n\nShort excerpt</span> <button>Show more</button></div></article>';
      const post = document.querySelector('[lang]')!;
      const button = post.querySelector('button')!;
      const lastMarkup = '<span>A single paragraph now</span>';
      button.addEventListener('click', () => {
        post.innerHTML = '<span>First line\n\nExpanded excerpt\n\nLast line</span>';
      });
      const service = createTranslationService({
        getSettings: async () => ({ ...STORED_DEFAULTS, apiKey: 'sk-or-123' }),
        cache: createIndexedDbTranslationCache({ indexedDB: new IDBFactory() }),
      });
      const completion = (texts: string[]) =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify(texts) } }],
          }),
          { status: 200 },
        );
      const fetchMock = vi
        .fn<(url: string, init?: RequestInit) => Promise<Response>>()
        .mockResolvedValueOnce(completion(['第一段', '摘要']))
        .mockResolvedValueOnce(completion(['展開', '最後一段']))
        .mockResolvedValueOnce(completion(['單一段落']));
      vi.stubGlobal('fetch', fetchMock);
      const translate = vi.fn((request: TranslateRequest) => service.translate(request));
      const { translator, changeSettings } = setup({ hostname: 'x.com', translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() =>
        expect(translations().map((reply) => reply.textContent)).toEqual(['第一段', '摘要']),
      );
      const originalCopy = post.querySelector(`[${POST_COPY_ATTRIBUTE}]`)!;

      button.click();
      await vi.waitFor(() =>
        expect(translations().map((reply) => reply.textContent)).toEqual([
          '第一段',
          '展開',
          '最後一段',
        ]),
      );
      const copies = post.querySelectorAll(`[${POST_COPY_ATTRIBUTE}]`);
      expect(originalCopy.isConnected).toBe(false);
      expect(copies).toHaveLength(1);
      expect(translations().map((reply) => reply.previousElementSibling?.textContent)).toEqual([
        'First line',
        'Expanded excerpt',
        'Last line',
      ]);
      const prompt = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)).messages.at(-1)
        .content as string;
      expect(prompt).toContain('"Expanded excerpt"');
      expect(prompt).toContain('"Last line"');
      expect(prompt).not.toContain('"First line"');

      changeSettings({ displayMode: 'translationOnly' });
      movePointer(copies[0]!, 'shift');
      expect(sentTexts(translate)).toEqual([
        'First line',
        'Short excerpt',
        'First line',
        'Expanded excerpt',
        'Last line',
      ]);
      post.innerHTML = lastMarkup;
      await vi.waitFor(() =>
        expect(translations().map((reply) => reply.textContent)).toEqual(['單一段落']),
      );
      expect(post.querySelector(`[${POST_COPY_ATTRIBUTE}]`)).toBeNull();
      expect(post.hasAttribute(SEGMENTED_POST_ATTRIBUTE)).toBe(false);
      expect(translations()[0]!.parentElement).toBe(post);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(
        `<article><div dir="auto" lang="en" style="white-space: pre-wrap">${lastMarkup}</div></article>`,
      );
      expect(fetchMock).toHaveBeenCalledTimes(3);
    },
  );

  it('discards each pending spinner and late reply when X expands the post', async () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML =
        '<div data-testid="tweetText" style="white-space: pre-wrap"><span>Old first\n\nOld second</span></div>';
      const post = document.body.firstElementChild!;
      const translate = echoService().mockImplementationOnce(
        ({ paragraphs }) =>
          new Promise((resolve) =>
            setTimeout(
              () => resolve(Object.fromEntries(paragraphs.map(({ id }) => [id, 'Stale reply']))),
              700,
            ),
          ),
      );
      const { translator } = setup({ hostname: 'x.com', translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(300);
      expect(post.querySelectorAll(`[${PENDING_ATTRIBUTE}]`)).toHaveLength(2);

      post.firstElementChild!.textContent = 'New first\n\nNew second';
      await vi.advanceTimersByTimeAsync(100);
      expect(post.querySelector(`[${PENDING_ATTRIBUTE}]`)).toBeNull();
      expect(translations().map((reply) => reply.textContent)).toEqual([
        '[zh] New first',
        '[zh] New second',
      ]);
      await vi.advanceTimersByTimeAsync(700);
      expect(translations().map((reply) => reply.textContent)).toEqual([
        '[zh] New first',
        '[zh] New second',
      ]);
      expect(post.querySelectorAll(`[${POST_COPY_ATTRIBUTE}]`)).toHaveLength(1);
      expect(translate).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the copy visible without a new request when X re-renders the same text', async () => {
    const original = '<span>First line\n\nSecond line</span>';
    document.body.innerHTML = `<div data-testid="tweetText" style="white-space: pre-wrap">${original}</div>`;
    const post = document.body.firstElementChild!;
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    post.innerHTML = original;
    await vi.waitFor(() =>
      expect(translations().map((reply) => reply.textContent)).toEqual([
        '[zh] First line',
        '[zh] Second line',
      ]),
    );
    expect(translate).toHaveBeenCalledOnce();
    await translator.toggle();
    expect(post.innerHTML).toBe(original);
  });

  it.each(['before viewport entry', 'after its first translation'] as const)(
    'segments a single-paragraph post expanded %s',
    async (timing) => {
      document.body.innerHTML =
        '<article><div dir="auto" lang="en" style="white-space: pre-wrap"><span>Old excerpt</span> <button>Show more</button></div></article>';
      const post = document.querySelector('[lang]')!;
      const { translator, translate } = setup({ hostname: 'x.com' });
      await translator.toggle();
      const alreadyTranslated = timing === 'after its first translation';
      if (alreadyTranslated) {
        scrollAllIntoView();
        await vi.waitFor(() =>
          expect(translations().map((reply) => reply.textContent)).toEqual(['[zh] Old excerpt']),
        );
      }

      post.innerHTML = '<span>Full first paragraph\n\nFull second paragraph</span>';
      if (!alreadyTranslated) {
        await new Promise((resolve) => setTimeout(resolve, 0)); // Let X's mutation settle while offscreen.
        expect(translate).not.toHaveBeenCalled();
        scrollAllIntoView();
      }
      await vi.waitFor(() => expect(translations()).toHaveLength(2));
      expect(sentTexts(translate)).toEqual([
        ...(alreadyTranslated ? ['Old excerpt'] : []),
        'Full first paragraph',
        'Full second paragraph',
      ]);
      expect(translations().map((reply) => reply.textContent)).toEqual([
        '[zh] Full first paragraph',
        '[zh] Full second paragraph',
      ]);
    },
  );
});

describe('new X post units', () => {
  it('translates only the six post bodies on a live timeline, including each quote', async () => {
    document.body.innerHTML = `<nav><div>Home navigation</div><input type="search" aria-label="Search X"></nav>${newXTimeline}`;
    const original = document.body.innerHTML;
    // Translate the first, Chinese post too so its Show more control and restore are exercised.
    const detector: LanguageDetector = { detect: async () => ({ language: 'en', reliable: true }) };
    const { translator, translate } = setup({
      hostname: 'x.com',
      detector,
      settings: { ...withKey, displayMode: 'translationOnly' },
    });
    const showMore = [...document.querySelectorAll('button')].find(
      (button) => button.textContent === 'Show more',
    )!;

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(6));

    expect(sentTexts(translate)).toEqual([
      '世界模型（World Model）这个词，已经被严重污染了。 过去一两年，它几乎成了带点物理一致性的视频生成器 或者 可交互 3DGS 场景渲染器 的代名词。但从第一性原理看，预测像素（2D）和预测 3D 点云/高斯球（3D），本质上犯的是同一个范畴错误',
      'Bro just roasted the entire AI industry.',
      'Funny 😂',
      'Bro just roasted the entire AI industry.',
      "I think a similar dynamic applies to building/coding. You can have an idea, but until you sit down to actually tease it apart and understand the tensions in that idea and how different audiences want different things, you don't really understand what you're making.",
      'I’ve been thinking about why writing is so painfully slow. If I have some high-level understanding of a topic, I can talk effortlessly about it extemporaneously. But the moment I sit down to write something about it, it can take an agonizing hour to simply get a single paragraph',
    ]);
    const units = translations().map((translation) => translation.parentElement!);
    expect(new Set(units).size).toBe(6);
    expect(units.every((unit) => unit.matches('article [dir="auto"][lang]'))).toBe(true);
    expect(getComputedStyle(showMore).display).not.toBe('none');

    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });
});

describe('new X single-post pages', () => {
  it('translates the live main post and reply once each and restores them exactly', async () => {
    document.body.innerHTML = newXStatus;
    const original = document.body.innerHTML;
    const { translator, translate } = setup({ hostname: 'x.com' });

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    expect(sentTexts(translate)).toEqual([
      'Official X API v2 SDKs (XDKs) are now available for Java and C# (.NET), joining Python and TypeScript. Generated directly from our OpenAPI spec with built-in OAuth, pagination, and streaming. Docs & packages:',
      'Official Java and C# SDKs will make the X API far more accessible.',
    ]);

    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it('collects a post added after toggle and keeps its mention and URL links', async () => {
    const { translator, translate } = setup({ hostname: 'twitter.com' });
    await translator.toggle();
    document.body.innerHTML =
      '<article><div dir="auto" lang="en">Via <a href="/One">@One</a>: <a href="https://example.com">https://example.com</a></div></article>';
    await vi.waitFor(() => expect(currentObserver()?.observed.size).toBe(1));
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));

    expect(sentTexts(translate)).toEqual(['Via <a1>@One</a1>: <a2>https://example.com</a2>']);
    expect(
      [...translations()[0]!.querySelectorAll('a')].map((link) => link.getAttribute('href')),
    ).toEqual(['/One', 'https://example.com']);
  });
});

describe('live X post units', () => {
  it('hides a whole translated X unit including the mention wrapper and restores it exactly', async () => {
    document.body.innerHTML = `<article>${asusPost}</article>`;
    const original = document.body.innerHTML;
    const { translator, changeSettings } = setup({
      hostname: 'x.com',
      settings: { ...withKey, displayMode: 'translationOnly' },
    });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const unit = document.querySelector('[data-testid="tweetText"]')!;
    const mention = unit.querySelector('div')!;
    expect(getComputedStyle(mention).display).toBe('none');
    expect(unit.hasAttribute('data-bilingual-web-unit')).toBe(true);
    expect(getComputedStyle(translations()[0]!).display).not.toBe('none');
    for (const link of translations()[0]!.querySelectorAll('a'))
      expect(getComputedStyle(link).display).not.toBe('none');
    changeSettings({ displayMode: 'bilingual' });
    expect(getComputedStyle(mention).display).not.toBe('none');
    changeSettings({ displayMode: 'translationOnly' });
    expect(getComputedStyle(mention).display).toBe('none');
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
    expect(unit.hasAttribute('data-bilingual-web-unit')).toBe(false);
  });
  it.each(['element', 'text'] as const)(
    'registers a late-filled empty post once when adding %s nodes',
    async (kind) => {
      document.body.innerHTML = '<div data-testid="tweetText"></div>';
      const { translator, translate } = setup({ hostname: 'x.com' });
      await translator.toggle();
      expect(currentObserver()!.observed.size).toBe(0);
      const post = document.querySelector('div')!;
      if (kind === 'element')
        post.innerHTML = '<span>Late post </span><div><a href="/One">@One</a></div>';
      else post.append('Late post', ' text');
      await vi.waitFor(() => expect(currentObserver()!.observed.size).toBe(1));
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(sentTexts(translate)).toEqual([
        kind === 'element' ? 'Late post <a1>@One</a1>' : 'Late post text',
      ]);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(
        kind === 'element'
          ? '<div data-testid="tweetText"><span>Late post </span><div><a href="/One">@One</a></div></div>'
          : '<div data-testid="tweetText">Late post text</div>',
      );
    },
  );
  it.each(['toggle', 'hover', 'expanded', 'unchanged'] as const)(
    'keeps live mentions and URL links through %s',
    async (path) => {
      document.body.innerHTML = `<article>${path === 'expanded' ? anushPost : asusPost}</article>`;
      let original = document.body.innerHTML;
      let originalLinks = [...document.querySelectorAll('a')];
      const translate =
        path === 'unchanged'
          ? vi.fn(async (request: TranslateRequest) =>
              Object.fromEntries(request.paragraphs.map(({ id, text }) => [id, text])),
            )
          : echoService();
      const { translator, controller } = setup({ hostname: 'x.com', translate });
      await translator.ready;
      if (path === 'hover') {
        const mention = document.querySelector('a')!;
        mention.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Shift', bubbles: true }));
        mention.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: true }));
      } else {
        await translator.toggle();
        scrollAllIntoView();
      }
      await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
      if (path === 'expanded') {
        await vi.waitFor(() => expect(translations()).toHaveLength(1));
        const template = document.createElement('template');
        template.innerHTML = asusPost.replace(
          'Please help!',
          'Please help! <div><a href="/Extra">@Extra</a></div>',
        );
        document.querySelector('[data-testid="tweetText"]')!.innerHTML =
          template.content.firstElementChild!.innerHTML;
        original = `<article>${template.innerHTML}</article>`;
        originalLinks = [...document.querySelectorAll('a')];
        await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(2));
        await vi.waitFor(() => expect(translations()).toHaveLength(1));
        expect(sentTexts(translate)[1]).toContain('<a1>@ASUS</a1>');
        expect(sentTexts(translate)[1]).toContain('<a2>@Extra</a2>');
        expect(sentTexts(translate)[1]).toContain('<a3>https://arewearmyet.com</a3>');
        expect(
          [...translations()[0]!.querySelectorAll('a')].map((link) => link.textContent),
        ).toEqual(['@ASUS', '@Extra', 'https://arewearmyet.com']);
        controller.abort();
        expect(document.body.innerHTML).toBe(original);
      } else {
        expect(sentTexts(translate)).toEqual([
          expect.stringContaining('have a <a1>@ASUS</a1> Zenbook'),
        ]);
        expect(sentTexts(translate)[0]).toContain('<a2>https://arewearmyet.com</a2>');
        await vi.waitFor(() => expect(translations()).toHaveLength(path === 'unchanged' ? 0 : 1));
        if (path !== 'unchanged') {
          const links = [...translations()[0]!.querySelectorAll('a')];
          expect(links).toHaveLength(2);
          links.forEach((link, index) => {
            for (const attribute of ['href', 'target', 'rel', 'class'])
              expect(link.getAttribute(attribute)).toBe(
                originalLinks[index]!.getAttribute(attribute),
              );
            expect(link.innerHTML).toBe(originalLinks[index]!.innerHTML);
          });
        }
        controller.abort();
        expect(document.body.innerHTML).toBe(original);
      }
    },
  );

  it('sends the mention in the whole post and restores its link in place', async () => {
    document.body.innerHTML = `<article>${anushPost}</article>`;
    const original = document.body.innerHTML;
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(sentTexts(translate)).toEqual([
      expect.stringContaining('AMD 495 that <a1>@AnushElangovan</a1> gave me'),
    ]);
    expect(translations()[0]!.querySelector('a')?.getAttribute('href')).toBe('/AnushElangovan');
    expect(translations()[0]!.querySelector('a')?.textContent).toBe('@AnushElangovan');
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });
});

describe('inline items across translation paths', () => {
  it.each(['toggle', 'always', 'added content', 'hover', 'Retry', 'X expansion'] as const)(
    'preserves links and emoji via %s',
    async (path) => {
      document.head.insertAdjacentHTML(
        'beforeend',
        '<style>a { color: rgb(70, 100, 150); } [data-bilingual-web-translation] a { color: rgb(140, 60, 30) !important; }</style>',
      );
      const html =
        '<div data-testid="tweetText">Visit <a href="/report">report</a> <img src="/smile.png" alt="😀">.</div>';
      document.body.innerHTML = path === 'added content' ? '' : html;
      const translate = vi.fn(async (request: TranslateRequest) =>
        Object.fromEntries(request.paragraphs.map(({ id }) => [id, '查看<a1>報告</a1><e1/>。'])),
      );
      if (path === 'Retry')
        translate.mockRejectedValueOnce(new TranslationFailure({ type: 'network' }));
      const { translator, controller } = setup({
        translate,
        hostname: path === 'X expansion' ? 'x.com' : 'example.com',
        settings:
          path === 'always' ? { ...withKey, siteRules: { 'example.com': 'always' } } : withKey,
      });
      await translator.ready;
      if (path === 'hover') {
        document
          .querySelector('div')!
          .dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: true }));
      } else {
        if (path !== 'always') await translator.toggle();
        if (path === 'added content') {
          document.body.innerHTML = html;
          await vi.waitFor(() => expect(currentObserver()!.observed.size).toBe(1));
        }
        scrollAllIntoView();
      }
      if (path === 'Retry') {
        await vi.waitFor(() => expect(errors()).toHaveLength(1));
        (errors()[0]!.querySelector('button') as HTMLButtonElement).click();
      }
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      let original = html;
      let originalLink = document.querySelector('a')!;
      let href = '/report';
      let src = '/smile.png';
      if (path === 'X expansion') {
        document.querySelector('div')!.innerHTML =
          'Visit expanded <a href="/expanded" style="color: rgb(100, 70, 150)">report</a> <img src="/heart.png" alt="❤">.';
        original = `<div data-testid="tweetText">${document.querySelector('div')!.innerHTML}</div>`;
        originalLink = document.querySelector('a')!;
        href = '/expanded';
        src = '/heart.png';
        await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(2));
        await vi.waitFor(() => expect(translations()).toHaveLength(1));
        expect(translate.mock.calls[1]![0].paragraphs[0]!.text).toBe(
          'Visit expanded <a1>report</a1> <e1/>.',
        );
      }
      const inserted = translations()[0]!;
      expect(inserted.querySelector('a')?.getAttribute('href')).toBe(href);
      expect(inserted.querySelector('a')?.textContent).toBe('報告');
      expect(getComputedStyle(inserted.querySelector('a')!).color).toBe(
        getComputedStyle(originalLink).color,
      );
      expect(inserted.querySelector('a')!.style.getPropertyPriority('color')).toBe('important');
      expect(inserted.querySelector('img')?.getAttribute('src')).toBe(src);
      expect(inserted.querySelector('img')?.getAttribute('alt')).toBe(
        path === 'X expansion' ? '❤' : '😀',
      );
      expect(errors()).toHaveLength(0);
      expect(translate).toHaveBeenCalledTimes(path === 'Retry' || path === 'X expansion' ? 2 : 1);
      controller.abort();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it.each(['bilingual', 'translationOnly'] as const)(
    'restores copied items byte-for-byte in %s mode; translated links stay ordinarily clickable',
    async (displayMode) => {
      document.body.innerHTML =
        '<p id="original">Visit <a class="blue" href="#profile">@One</a> <img id="emoji" src="/smile.png" alt="😀">.</p>';
      const original = document.body.innerHTML;
      const originalLink = document.querySelector('a')!;
      const hostClick = vi.fn((event: Event) => event.preventDefault());
      originalLink.addEventListener('click', hostClick);
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: '查看<a1>改寫</a1><e1/>。',
      }));
      const { translator } = setup({ translate, settings: { ...withKey, displayMode } });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      const inserted = translations()[0]!;
      expect(getComputedStyle(originalLink).display === 'none').toBe(
        displayMode === 'translationOnly',
      );
      expect(getComputedStyle(inserted).display).not.toBe('none');
      expect(getComputedStyle(inserted.querySelector('a')!).display).not.toBe('none');
      expect(getComputedStyle(inserted.querySelector('img')!).display).not.toBe('none');
      const click = new MouseEvent('click', { bubbles: true, cancelable: true });
      inserted.querySelector('a')!.dispatchEvent(click);
      expect(click.defaultPrevented).toBe(false);
      expect(hostClick).not.toHaveBeenCalled();
      scrollAllIntoView();
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
      expect(translations()).toHaveLength(0);
      expect(translate).toHaveBeenCalledTimes(1);
    },
  );

  it('keeps registered inline items aligned with marked text while waiting for the viewport', async () => {
    document.body.innerHTML = '<p>Hello <a href="/one">@One</a><img src="/one.png" alt="😀">.</p>';
    const { translator, translate } = setup();
    await translator.toggle();
    document.querySelector('a')!.href = '/two';
    document.querySelector('a')!.textContent = '@Two';
    document.querySelector('img')!.src = '/two.png';
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translate.mock.calls[0]![0].paragraphs[0]!.text).toBe('Hello <a1>@One</a1><e1/>.');
    expect(translations()[0]!.querySelector('a')?.getAttribute('href')).toBe('/one');
    expect(translations()[0]!.querySelector('a')?.textContent).toBe('@One');
    expect(translations()[0]!.querySelector('img')?.getAttribute('src')).toBe('/one.png');
  });

  it.each(['pending result', 'Retry'] as const)(
    'uses the sent inline items despite host mutations during %s',
    async (path) => {
      document.body.innerHTML =
        '<p>Hello <a href="/one">@One</a> <img src="/one.png" alt="😀">.</p>';
      let resolve!: (reply: TranslateResponse) => void;
      const translate = vi.fn(
        (_request: TranslateRequest) =>
          new Promise<TranslateResponse>((done) => {
            resolve = done;
          }),
      );
      if (path === 'Retry')
        translate.mockRejectedValueOnce(new TranslationFailure({ type: 'network' }));
      const { translator } = setup({ translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
      const sourceLink = document.querySelector('a')!;
      sourceLink.href = '/two';
      sourceLink.textContent = '@Two';
      document.querySelector('img')!.src = '/two.png';
      document.querySelector('img')!.alt = '❤';
      if (path === 'Retry') {
        await vi.waitFor(() => expect(errors()).toHaveLength(1));
        (errors()[0]!.querySelector('button') as HTMLButtonElement).click();
        await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(2));
        expect(translate.mock.calls[1]![0].paragraphs[0]!.text).toBe('Hello <a1>@One</a1> <e1/>.');
      }
      const id = translate.mock.calls.at(-1)![0].paragraphs[0]!.id;
      resolve({ [id]: '你好<a1>改寫</a1><e1/>。' });
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(translations()[0]!.querySelector('a')?.getAttribute('href')).toBe('/one');
      expect(translations()[0]!.querySelector('a')?.textContent).toBe('@One');
      expect(translations()[0]!.querySelector('img')?.getAttribute('src')).toBe('/one.png');
      expect(translations()[0]!.querySelector('img')?.getAttribute('alt')).toBe('😀');
    },
  );
});

describe('inline emoji images', () => {
  it('drops repeated, unknown, missing and malformed emoji markers but preserves intact emoji', async () => {
    document.body.innerHTML =
      '<p>Hello <img src="/smile.png" alt="😀"><img src="/heart.png" alt="❤"><img src="/wave.png" alt="👋">.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '你好<e2/> <e1/> <e2/> <e99/> <e 1/> <E1/>！',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translations()[0]!.textContent).toBe('你好     ！');
    expect([...translations()[0]!.querySelectorAll('img')].map((image) => image.alt)).toEqual([
      '❤',
      '😀',
    ]);
    expect(errors()).toHaveLength(0);
    expect(translate).toHaveBeenCalledTimes(1);
  });

  it('does not send emoji-only paragraphs or image-only links', async () => {
    document.body.innerHTML = '<p><img alt="😀"></p><p><a href="/emoji"><img alt="❤"></a></p>';
    const { translator, translate } = setup();
    await translator.toggle();
    scrollAllIntoView();
    expect(currentObserver()!.observed.size).toBe(0);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(translate).not.toHaveBeenCalled();
  });

  it('copies emoji at the reply position, including inside a link, without copying ordinary images', async () => {
    document.body.innerHTML =
      '<p>Hello <img id="smile" class="emoji" src="/smile.png" alt="😀"> <a href="/hi">hi <img id="heart" src="/heart.png" alt="❤"></a><img src="/avatar.png" alt="Avatar">.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '<a1>嗨<e2/></a1>，你好<e1/>！',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translate.mock.calls[0]![0].paragraphs[0]!.text).toBe('Hello <e1/> <a1>hi <e2/></a1>.');
    const inserted = translations()[0]!;
    expect(inserted.querySelector('a')?.getAttribute('href')).toBe('/hi');
    expect(inserted.querySelector('a img')?.getAttribute('alt')).toBe('❤');
    expect(
      [...inserted.querySelectorAll('img')].map((image) => [
        image.getAttribute('src'),
        image.getAttribute('alt'),
      ]),
    ).toEqual([
      ['/heart.png', '❤'],
      ['/smile.png', '😀'],
    ]);
    expect(inserted.querySelector('[id]')).toBeNull();
    expect(inserted.lastElementChild?.className).toBe('emoji');
  });
});

describe('lost verbatim links', () => {
  it.each(['<a1>@One</a1> <a1 >報告</a2>', '< a1 >報告</a2> <a1>@One</a1>'])(
    'preserves ordinary text behind a mismatched garbled pair: %s',
    async (reply) => {
      document.body.innerHTML =
        '<p>By <a href="/One">@One</a>: <a href="/report">the report</a>.</p>';
      const original = document.body.innerHTML;
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: reply,
      }));
      const { translator } = setup({ translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(translations()[0]!.textContent).toBe(
        reply.startsWith('<a1>') ? '@One 報告' : '報告 @One',
      );
      expect(translations()[0]!.querySelectorAll('a')).toHaveLength(1);
      expect(translations()[0]!.querySelector('a')?.getAttribute('href')).toBe('/One');
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );
  it.each([
    ['這是 <a1>@AnushElangovan</a1> 和 <a1>@AnushElangovan 給我', '這是 @AnushElangovan 和  給我'],
    ['這是 < A1>@AnushElangovan 給我 <a1>@AnushElangovan</a1>', '這是  給我 @AnushElangovan'],
  ])(
    'removes only the exact duplicate label from an unclosed verbatim repeat: %s',
    async (reply, visible) => {
      document.body.innerHTML = `<article>${anushPost}</article>`;
      const original = document.body.innerHTML;
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: reply,
      }));
      const { translator } = setup({ hostname: 'x.com', translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(translations()[0]!.textContent).toBe(visible);
      expect(translations()[0]!.querySelectorAll('a')).toHaveLength(1);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );
  it.each(['viewport', 'pending', 'Retry'] as const)(
    'uses the original link text and attributes despite mutation during %s',
    async (path) => {
      document.body.innerHTML = '<p>Read <a href="/Old">@Old</a>.</p>';
      let resolve!: (response: TranslateResponse) => void;
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: '譯文 @Old',
      }));
      if (path === 'pending')
        translate.mockImplementationOnce(
          () =>
            new Promise((done) => {
              resolve = done;
            }),
        );
      if (path === 'Retry')
        translate.mockRejectedValueOnce(new TranslationFailure({ type: 'network' }));
      const { translator } = setup({ translate });
      await translator.toggle();
      if (path !== 'viewport') {
        scrollAllIntoView();
        await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
        if (path === 'Retry') await vi.waitFor(() => expect(errors()).toHaveLength(1));
      }
      const originalLink = document.querySelector('a')!;
      originalLink.textContent = '@New';
      originalLink.setAttribute('href', '/New');
      if (path === 'viewport') scrollAllIntoView();
      if (path === 'pending')
        resolve({ [translate.mock.calls[0]![0].paragraphs[0]!.id]: '譯文 @Old' });
      if (path === 'Retry') errors()[0]!.querySelector('button')!.click();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(translations()[0]!.innerHTML).toBe(
        `譯文 <a href="/Old" style="color: ${getComputedStyle(originalLink).color} !important;">@Old</a>`,
      );
      await translator.toggle();
      expect(document.body.innerHTML).toBe('<p>Read <a href="/New">@New</a>.</p>');
    },
  );

  it.each(['toggle', 'always', 'added content', 'hover', 'Retry', 'X expansion'] as const)(
    'recovers live mentions and URLs via %s',
    async (path) => {
      document.body.innerHTML = path === 'added content' ? '' : `<article>${asusPost}</article>`;
      let original = document.body.innerHTML;
      const translate = vi.fn(async (request: TranslateRequest) =>
        Object.fromEntries(request.paragraphs.map(({ id }) => [id, '譯文 @ASUS'])),
      );
      if (path === 'Retry')
        translate.mockRejectedValueOnce(new TranslationFailure({ type: 'network' }));
      const { translator, controller } = setup({
        hostname: 'x.com',
        translate,
        settings: path === 'always' ? { ...withKey, siteRules: { 'x.com': 'always' } } : withKey,
      });
      await translator.ready;
      if (path === 'hover')
        document
          .querySelector('a')!
          .dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: true }));
      else {
        if (path !== 'always') await translator.toggle();
        if (path === 'added content') {
          document.body.innerHTML = `<article>${asusPost}</article>`;
          original = document.body.innerHTML;
          await vi.waitFor(() => expect(currentObserver()!.observed.size).toBe(1));
        }
        scrollAllIntoView();
      }
      if (path === 'Retry') {
        await vi.waitFor(() => expect(errors()).toHaveLength(1));
        errors()[0]!.querySelector('button')!.click();
      }
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      let labels = ['@ASUS', 'https://arewearmyet.com'];
      if (path === 'X expansion') {
        const template = document.createElement('template');
        template.innerHTML = asusPost.replace(
          'Please help!',
          'Please help! <div><a href="/Extra">@Extra</a></div>',
        );
        document.querySelector('[data-testid="tweetText"]')!.innerHTML =
          template.content.firstElementChild!.innerHTML;
        original = `<article>${template.innerHTML}</article>`;
        await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(2));
        await vi.waitFor(() => expect(translations()).toHaveLength(1));
        labels = ['@ASUS', '@Extra', 'https://arewearmyet.com'];
      }
      const inserted = translations()[0]!;
      expect([...inserted.querySelectorAll('a')].map((link) => link.textContent)).toEqual(labels);
      expect(inserted.textContent).toBe(`譯文 ${labels.join(' ')}`);
      const originalLinks = [...document.querySelectorAll('[data-testid="tweetText"] a')].filter(
        (link) => !inserted.contains(link),
      );
      expect(
        [...inserted.querySelectorAll('a')].map((link) => getComputedStyle(link).color),
      ).toEqual(originalLinks.map((link) => getComputedStyle(link).color));
      expect(
        inserted.querySelector('a[href="https://t.co/YQV5XbUj1f"]')?.getAttribute('target'),
      ).toBe('_blank');
      expect(translate).toHaveBeenCalledTimes(path === 'Retry' || path === 'X expansion' ? 2 : 1);
      controller.abort();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it.each([
    '#AI',
    '＃台灣',
    '$AMD',
    'https://example.com/path',
    'www.example.com',
    'github.com/foo…',
    'example.com…',
    '/profile',
  ])('recovers dropped %s links on non-X pages', async (label) => {
    document.body.innerHTML = `<p>Read <a href="/profile" target="_blank" rel="noopener" class="blue"><span id="label">${label}</span></a> today.</p>`;
    const original = document.body.innerHTML;
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '譯文',
    }));
    const { translator } = setup({
      translate,
      detector: { detect: async () => ({ language: 'en', reliable: true }) },
    });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const inserted = translations()[0]!;
    expect(inserted.textContent).toBe(`譯文 ${label}`);
    expect(inserted.querySelector('a')?.outerHTML).toBe(
      `<a href="/profile" target="_blank" rel="noopener" class="blue" style="color: ${getComputedStyle(document.querySelector('p > a')!).color} !important;"><span>${label}</span></a>`,
    );
    expect(inserted.querySelector('[id]')).toBeNull();
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it.each(['javascript:alert(1)', 'data:text/plain,hello', 'file:///tmp/test'])(
    'never recovers a dropped unsafe verbatim link: %s',
    async (href) => {
      document.body.innerHTML = `<p>Read <a href="${href}">@One</a>.</p>`;
      const original = document.body.innerHTML;
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: '譯文',
      }));
      const { translator } = setup({ translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(translations()[0]!.innerHTML).toBe('譯文');
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it.each(['閱讀完整報告', '閱讀。', '< A1>完整報告< / a1 >'])(
    'does not append a missing ordinary link or emoji: %s',
    async (reply) => {
      document.body.innerHTML =
        '<p>Read <a href="/report">the full report</a> <img alt="😀" src="/smile.png">.</p>';
      const original = document.body.innerHTML;
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: reply,
      }));
      const { translator } = setup({ translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(translations()[0]!.querySelector('a, img')).toBeNull();
      expect(translations()[0]!.textContent).toBe(
        reply === '< A1>完整報告< / a1 >' ? '完整報告' : reply,
      );
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it('never recovers a mention inside another restored link', async () => {
    document.body.innerHTML =
      '<p>Read <a href="/report">report</a> by <a href="/One">@One</a>.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '<a1>報告 @One</a1>。',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const color = getComputedStyle(document.querySelector('p > a')!).color;
    expect(translations()[0]!.innerHTML).toBe(
      `<a href="/report" style="color: ${color} !important;">報告 @One</a>。 <a href="/One" style="color: ${color} !important;">@One</a>`,
    );
  });

  it('lets earlier items claim earlier exact text and leaves later plain occurrences alone', async () => {
    document.body.innerHTML = '<p>By <a href="/first">@One</a> and <a href="/second">@One</a>.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '譯文 @One @One @One',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const color = getComputedStyle(document.querySelector('p > a')!).color;
    expect(translations()[0]!.innerHTML).toBe(
      `譯文 <a href="/first" style="color: ${color} !important;">@One</a> <a href="/second" style="color: ${color} !important;">@One</a> @One`,
    );
  });

  it.each([
    '< A1>@AnushElangovan< / a1 ><a1>@AnushElangovan</a1>',
    '<a1>@AnushElangovan</a1><a 1>@AnushElangovan</a 1>',
    '<a1>@AnushElangovan</a2><a1>@AnushElangovan</a1>',
    '<a1>@AnushElangovan</a1><A1>@AnushElangovan</A1>',
  ])('drops garbled duplicate content next to an intact marker: %s', async (markers) => {
    document.body.innerHTML = `<article>${anushPost}</article>`;
    const original = document.body.innerHTML;
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: `這是 ${markers} 給我的。`,
    }));
    const { translator } = setup({ hostname: 'x.com', translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translations()[0]!.textContent).toBe('這是 @AnushElangovan 給我的。');
    expect(translations()[0]!.querySelectorAll('a')).toHaveLength(1);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });
  it.each([
    ['garbled', '這是 < A1>@AnushElangovan< / a1 > 給我的。'],
    ['repeated', '這是 <a1>@AnushElangovan</a1><a1>@AnushElangovan</a1> 給我的。'],
  ])('shows the mention exactly once as a link for a %s marker', async (_kind, reply) => {
    document.body.innerHTML = `<article>${anushPost}</article>`;
    const original = document.body.innerHTML;
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: reply,
    }));
    const { translator } = setup({ hostname: 'x.com', translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translations()[0]!.textContent).toBe('這是 @AnushElangovan 給我的。');
    expect(translations()[0]!.querySelectorAll('a')).toHaveLength(1);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });
  it.each(['一起幫忙。', '一起幫忙 arewearmyet.com'])(
    'appends a missing URL after a space using its exact original children: %s',
    async (reply) => {
      document.body.innerHTML = `<article>${asusPost}</article>`;
      const original = document.body.innerHTML;
      const originalUrl = document.querySelector('a[href^="https:"]')!;
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: `<a1>@ASUS</a1> ${reply}`,
      }));
      const { translator } = setup({ hostname: 'x.com', translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      const inserted = translations()[0]!;
      const links = inserted.querySelectorAll('a');
      expect(links).toHaveLength(2);
      expect(inserted.textContent).toBe(`@ASUS ${reply} https://arewearmyet.com`);
      expect(inserted.lastChild).toBe(links[1]);
      expect(links[1]!.innerHTML).toBe(originalUrl.innerHTML);
      for (const attribute of ['href', 'target', 'rel', 'class'])
        expect(links[1]!.getAttribute(attribute)).toBe(originalUrl.getAttribute(attribute));
      expect(links[1]!.querySelector('span')?.getAttribute('aria-hidden')).toBe('true');
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );
  it('recovers the first exact mention text in place when its marker is dropped', async () => {
    document.body.innerHTML = `<article>${anushPost}</article>`;
    const original = document.body.innerHTML;
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '這台由 @AnushElangovan 給我。',
    }));
    const { translator } = setup({ hostname: 'x.com', translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const inserted = translations()[0]!;
    expect(inserted.innerHTML).toBe(
      `這台由 <a href="/AnushElangovan" style="color: ${getComputedStyle(document.querySelector('a')!).color} !important;">@AnushElangovan</a> 給我。`,
    );
    expect(inserted.querySelectorAll('a')).toHaveLength(1);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });
});

describe('imperfect inline replies', () => {
  it('keeps unsafe verbatim children hidden and strips their ids without creating a link', async () => {
    document.body.innerHTML =
      '<p>See <a href="javascript:alert(1)"><span id="scheme" style="display:none">javascript:</span><span id="label"><b id="nested">alert(1)</b></span></a>.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '查看<a1>改寫</a1>。',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const inserted = translations()[0]!;
    expect(inserted.querySelector('a')).toBeNull();
    expect(inserted.querySelector('[id]')).toBeNull();
    expect(inserted.querySelector('span')?.textContent).toBe('javascript:');
    expect(getComputedStyle(inserted.querySelector('span')!).display).toBe('none');
    expect(inserted.querySelector('b')?.textContent).toBe('alert(1)');
  });

  it('preserves emoji content inside an unsafe link without creating a live anchor', async () => {
    document.body.innerHTML =
      '<p>Read <a href="javascript:alert(1)">the report <img id="emoji" src="/smile.png" alt="😀"></a>.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '閱讀<a1>報告<e1/></a1>。',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const inserted = translations()[0]!;
    expect(inserted.textContent).toBe('閱讀報告。');
    expect(inserted.querySelector('a')).toBeNull();
    expect(inserted.querySelector('img')?.getAttribute('src')).toBe('/smile.png');
    expect(inserted.querySelector('img')?.getAttribute('alt')).toBe('😀');
    expect(inserted.querySelector('[id]')).toBeNull();
  });

  it.each([
    ['if x <a 3 then more text here', 'if x  then more text here'],
    ['<a1 hello world', ' hello world'],
    ['譯文 <e1/ followed by words', '譯文  followed by words'],
    ['譯文 </a1 followed by words', '譯文  followed by words'],
  ])('keeps words after a truncated marker: %s', async (reply, visible) => {
    document.body.innerHTML = '<p>Read <a href="/report">the report</a>.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: reply,
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translations()[0]!.textContent).toBe(visible);
    expect(errors()).toHaveLength(0);
    expect(translate).toHaveBeenCalledTimes(1);
  });

  it.each([
    'javascript:alert(1)',
    'data:text/html,hello',
    'file:///etc/passwd',
    'tel:123',
    'javascript&#58;alert(1)',
  ])('never copies unsafe %s links', async (href) => {
    document.body.innerHTML = `<p>Read <a href="${href}">the report</a> now.</p>`;
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '閱讀<a1>報告</a1>，<b>x</b>。',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translations()[0]!.textContent).toBe('閱讀報告，<b>x</b>。');
    expect(translations()[0]!.querySelector('a, b')).toBeNull();
  });

  it.each([
    ['dropped', '譯文 <a2>完整</a2>', '譯文 完整', ['/two']],
    ['repeated', '<a1>首次</a1> <a1>重複</a1> <a2>完整</a2>', '首次 重複 完整', ['/one', '/two']],
    ['unknown', '<a99>未知</a99> <e99/> <a2>完整</a2>', '未知  完整', ['/two']],
    ['unpaired opening', '<a1>未閉合 <a2>完整</a2> 尾端', '未閉合 完整 尾端', ['/two']],
    ['unpaired closing', '文字</a1> <a2>完整</a2>', '文字 完整', ['/two']],
    ['spaced and case-mangled', '< A1>破損< / a1 > <e 1 / > <a2>完整</a2>', '破損  完整', ['/two']],
    ['nested', '<a1>外層 <a2>完整</a2> 尾端</a1>', '外層 完整 尾端', ['/two']],
    ['malformed', '<a 1>破損</a 1> <a2>完整</a2> <aX>文字</aX> <a3', '破損 完整 文字 ', ['/two']],
  ])(
    'shows %s markers as plain text while restoring intact ones, without retry or error',
    async (_name, reply, visible, hrefs) => {
      document.body.innerHTML =
        '<p>Read <a href="/one">first</a> then <a href="/two">second</a>.</p>';
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: reply,
      }));
      const { translator } = setup({ translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(translations()[0]!.textContent).toBe(visible);
      expect(
        [...translations()[0]!.querySelectorAll('a')].map((link) => link.getAttribute('href')),
      ).toEqual(hrefs);
      expect(errors()).toHaveLength(0);
      await new Promise((resolve) => setTimeout(resolve, 150));
      expect(translate).toHaveBeenCalledTimes(1);
    },
  );
});

describe('inline links', () => {
  it('translates ordinary link labels and follows the reply order without mixing destinations', async () => {
    document.body.innerHTML =
      '<p>Please <a href="https://example.com/report">read the full report</a> and <a href="https://example.com/appendix">see appendix</a>.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '先<a2>看附錄</a2>，再<a1>閱讀完整報告</a1>。',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(
      [...translations()[0]!.querySelectorAll('a')].map((link) => [
        link.getAttribute('href'),
        link.textContent,
      ]),
    ).toEqual([
      ['https://example.com/appendix', '看附錄'],
      ['https://example.com/report', '閱讀完整報告'],
    ]);
  });

  it.each([
    '#AI',
    '＃台灣',
    '$AMD',
    'https://example.com/path',
    'www.example.com',
    'github.com/foo…',
    'example.com…',
    '/profile',
  ])('keeps %s verbatim even if rewritten', async (label) => {
    document.body.innerHTML = `<p>Read <a href="/profile">${label}</a> today.</p>`;
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '今天讀<a1>改寫</a1>。',
    }));
    const { translator } = setup({
      translate,
      detector: { detect: async () => ({ language: 'en', reliable: true }) },
    });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translations()[0]!.querySelector('a')?.textContent).toBe(label);
  });

  it('clones hidden URL children without any ids and leaves the source untouched', async () => {
    document.body.innerHTML =
      '<p>See <a href="https://github.com/foo"><span id="scheme" style="display:none">https://</span><span id="label"><b id="nested">github.com/foo…</b></span></a> today.</p>';
    const original = document.body.innerHTML;
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '查看<a1>改寫</a1>。',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const link = translations()[0]!.querySelector('a')!;
    expect(link.textContent).toBe('https://github.com/foo…');
    expect(link.querySelector('[id]')).toBeNull();
    expect(getComputedStyle(link.querySelector('span')!).display).toBe('none');
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it('does not parse marker-like reply text for paragraphs sent without items', async () => {
    document.body.innerHTML = '<p>Plain paragraph.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '<a1>x</a1>',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translations()[0]!.textContent).toBe('<a1>x</a1>');
    expect(translations()[0]!.querySelector('a')).toBeNull();
  });

  it.each(['Hello <a1>world</a1>.', '  Hello   world.  '])(
    'inserts nothing when the reply is unchanged ignoring markers: %s',
    async (reply) => {
      document.body.innerHTML = '<p>Hello <a href="/world">world</a>.</p>';
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: reply,
      }));
      const { translator } = setup({
        translate,
        settings: { ...withKey, displayMode: 'translationOnly' },
      });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
      expect(translations()).toHaveLength(0);
      expect(document.querySelector('[data-bilingual-web-translated]')).toBeNull();
    },
  );

  it('keeps a mention exact and copies only its navigation and appearance attributes', async () => {
    document.body.innerHTML =
      '<p>The AMD 495 that <a id="person" href="https://x.com/AnushElangovan" target="_blank" rel="noopener" class="blue" title="omit" onclick="throw 1">@AnushElangovan</a> gave me.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '這台由 <a1>AMD</a1> 給我。',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));

    expect(translate.mock.calls[0]![0].paragraphs[0]!.text).toBe(
      'The AMD 495 that <a1>@AnushElangovan</a1> gave me.',
    );
    const link = translations()[0]!.querySelector('a')!;
    expect(link?.textContent).toBe('@AnushElangovan');
    expect([...link.attributes].map(({ name, value }) => [name, value])).toEqual([
      ['href', 'https://x.com/AnushElangovan'],
      ['target', '_blank'],
      ['rel', 'noopener'],
      ['class', 'blue'],
      ['style', `color: ${getComputedStyle(document.querySelector('#person')!).color} !important;`],
    ]);
  });
});

describe('state changes', () => {
  it('announces always startup before ready and stops after unsubscribe', async () => {
    const { translator, controller } = setup({
      settings: { ...withKey, siteRules: { 'example.com': 'always' } },
    });
    const listener = vi.fn();
    const unsubscribe = translator.onStateChange(listener);
    await translator.ready;
    expect(listener).toHaveBeenCalledExactlyOnceWith('translated');
    unsubscribe();
    await translator.toggle();
    controller.abort();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('does not announce hover translations or a key-gated toggle', async () => {
    document.body.innerHTML = '<p>English paragraph.</p>';
    const { translator, translate, changeSettings } = setup();
    const listener = vi.fn();
    translator.onStateChange(listener);
    await translator.ready;
    document
      .querySelector('p')!
      .dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: true }));
    await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
    expect(translator.getState()).toBe('original');
    expect(listener).not.toHaveBeenCalled();
    changeSettings({ hasApiKey: false });
    await translator.toggle();
    expect(listener).not.toHaveBeenCalled();
  });
  it('announces toggles and abort only when the page state changes, until unsubscribed', async () => {
    const { translator, controller } = setup();
    const listener = vi.fn();
    const unsubscribe = translator.onStateChange(listener);
    await translator.ready;
    expect(listener).not.toHaveBeenCalled();
    await translator.toggle();
    await translator.toggle();
    await translator.toggle();
    controller.abort();
    expect(listener.mock.calls.map(([state]) => state)).toEqual([
      'translated',
      'original',
      'translated',
      'original',
    ]);
    unsubscribe();
    expect(listener).toHaveBeenCalledTimes(4);
  });
});

describe('invalidation', () => {
  it('cannot start an always rule after invalidation during the initial settings read', async () => {
    document.body.innerHTML = '<p>Original.</p>';
    const original = document.body.innerHTML;
    let resolve!: (settings: PageSettings) => void;
    const delayed = new Promise<PageSettings>((done) => {
      resolve = done;
    });
    const getSettings = vi.fn(() => delayed);
    const { translator, translate, controller } = setup({ getSettings });
    controller.abort();
    resolve({ ...withKey, siteRules: { 'example.com': 'always' } });
    await translator.ready;
    expect(await translator.toggle()).toBe('original');
    expect(getSettings).toHaveBeenCalledTimes(1);
    expect(currentObserver()).toBeUndefined();
    expect(document.body.innerHTML).toBe(original);
    expect(translate).not.toHaveBeenCalled();
  });

  it.each(['success', 'failure'] as const)(
    'restores a pending batch and ignores its late %s',
    async (result) => {
      document.body.innerHTML = '<p>Original <em>inline</em> text.</p>';
      const original = document.body.innerHTML;
      let resolve!: (reply: TranslateResponse) => void;
      let reject!: (error: Error) => void;
      const delayed = new Promise<TranslateResponse>((done, fail) => {
        resolve = done;
        reject = fail;
      });
      const translate = vi.fn(() => delayed);
      const { translator, controller } = setup({ translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
      await vi.waitFor(() =>
        expect(document.querySelector('[data-bilingual-web-pending]')).not.toBeNull(),
      );
      controller.abort();
      expect(document.body.innerHTML).toBe(original);
      expect(currentObserver()).toBeUndefined();
      if (result === 'success') resolve({ '0': 'Late translation' });
      else reject(new Error('Late failure'));
      await settle();
      expect(document.body.innerHTML).toBe(original);
      expect(document.querySelector('[data-bilingual-web-stylesheet]')).toBeNull();
    },
  );

  it('cannot start a toggle after invalidation while settings are pending', async () => {
    document.body.innerHTML = '<p>Original.</p>';
    const original = document.body.innerHTML;
    let resolve!: (settings: PageSettings) => void;
    const delayed = new Promise<PageSettings>((done) => {
      resolve = done;
    });
    const getSettings = vi.fn().mockResolvedValueOnce(withKey).mockReturnValue(delayed);
    const { translator, translate, controller } = setup({ getSettings });
    await translator.ready;
    const pending = translator.toggle();
    await vi.waitFor(() => expect(getSettings).toHaveBeenCalledTimes(2));

    controller.abort();
    resolve(withKey);

    expect(await pending).toBe('original');
    expect(document.body.innerHTML).toBe(original);
    expect(currentObserver()).toBeUndefined();
    expect(translate).not.toHaveBeenCalled();
  });
});

/** X-like post chrome surrounds text made of inline spans, a link, and a hashtag. */
function xPost(kind: string): string {
  return `<article>
    <div>Display Name</div><div>@reader</div>
    <div><a href="/status/1"><time>November 6, 2026</time></a></div>
    <div data-testid="tweetText"><span>${kind}</span> post <a href="/link">link</a> <span>#topic</span></div>
    <div>6.2K views</div>
    <div role="group"><button><div>Reply</div><div>255</div></button>
      <button><div>Repost</div><div>782</div></button>
      <button><div>Like</div><div>2K</div></button></div>
    <div>Show quoted post</div><div>Post your reply</div>
  </article>`;
}

function xThread(): string {
  return xPost('Main').replace('</article>', `${xPost('Quoted')}</article>`) + xPost('Reply');
}

describe('site content', () => {
  it.each(['x.com', 'example.com'])(
    'applies the Show more hover exclusion only on X (%s)',
    async (hostname) => {
      document.body.innerHTML =
        '<div data-testid="tweetText">Post text <span data-testid="tweet-text-show-more-link">Show more</span></div>';
      const { translator, translate } = setup({ hostname });
      await translator.ready;
      movePointer(document.querySelector('span')!, 'shift');
      await settle();
      expect(sentTexts(translate)).toEqual(hostname === 'x.com' ? [] : ['Post text Show more']);
      movePointer(document.querySelector('div')!, 'shift');
      await settle();
      expect(sentTexts(translate)).toEqual([
        hostname === 'x.com' ? 'Post text' : 'Post text Show more',
      ]);
    },
  );

  it('keeps Show more markup eligible on non-X pages', async () => {
    document.body.innerHTML =
      '<div data-testid="tweetText">Post <span data-testid="tweet-text-show-more-link">Show more</span></div><div data-testid="tweet-text-show-more-link">Show more</div>';
    const { translator, translate } = setup();
    await translator.toggle();
    scrollAllIntoView();
    await settle();
    expect(sentTexts(translate)).toEqual(['Post Show more', 'Show more']);
  });
  it('excludes Show more inside and next to X post text, initially and when added later', async () => {
    const post =
      '<div data-testid="tweetText">Post text <span data-testid="tweet-text-show-more-link"><div>Show more</div></span></div><div data-testid="tweet-text-show-more-link">Show more</div>';
    document.body.innerHTML = post;
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await settle();
    expect(sentTexts(translate)).toEqual(['Post text']);

    const added = document.createElement('article');
    added.innerHTML = post;
    document.body.append(added);
    await settle();
    scrollAllIntoView();
    await settle();
    expect(sentTexts(translate)).toEqual(['Post text', 'Post text']);
  });
  it('hover-translates an X display name and keeps it without resending on toggle', async () => {
    document.body.innerHTML = xPost('Main');
    const original = document.body.innerHTML;
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.ready;
    movePointer(document.querySelector('article > div')!);
    pressModifier('shift');
    await vi.waitFor(() => expect(sentTexts(translate)).toEqual(['Display Name']));
    const hovered = translations()[0];
    expect(translator.getState()).toBe('original');

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() =>
      expect(sentTexts(translate)).toEqual(['Display Name', 'Main post <a1>link</a1> #topic']),
    );
    expect(translations()[0]).toBe(hovered);
    await settle();
    scrollAllIntoView();
    expect(sentTexts(translate)).toEqual(['Display Name', 'Main post <a1>link</a1> #topic']);

    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it('auto-starts an always rule on X with only post text', async () => {
    document.body.innerHTML = xThread();
    const { translator, translate } = setup({
      hostname: 'x.com',
      settings: { ...withKey, siteRules: { 'x.com': 'always' } },
    });
    await translator.ready;
    expect(translator.getState()).toBe('translated');
    expect(translator.getSiteRule()).toBe('always');
    expect([...currentObserver()!.observed]).toEqual([
      ...document.querySelectorAll('[data-testid="tweetText"]'),
    ]);
    scrollAllIntoView();
    await vi.waitFor(() =>
      expect(sentTexts(translate)).toEqual([
        'Main post <a1>link</a1> #topic',
        'Quoted post <a1>link</a1> #topic',
        'Reply post <a1>link</a1> #topic',
      ]),
    );
  });

  it('collects only post text in articles appended after the X toggle', async () => {
    document.body.innerHTML = xPost('Main');
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() =>
      expect(sentTexts(translate)).toEqual(['Main post <a1>link</a1> #topic']),
    );

    document.body.insertAdjacentHTML('beforeend', xPost('Later reply'));
    await settle();
    expect([...currentObserver()!.observed]).toEqual([
      document.querySelectorAll('[data-testid="tweetText"]')[1],
    ]);
    scrollAllIntoView();
    await vi.waitFor(() =>
      expect(sentTexts(translate)).toEqual([
        'Main post <a1>link</a1> #topic',
        'Later reply post <a1>link</a1> #topic',
      ]),
    );
  });

  it.each(['x.com', 'twitter.com', 'mobile.x.com', 'www.twitter.com'])(
    'collects and translates only main, quoted, and reply post text on %s',
    async (hostname) => {
      document.body.innerHTML = xThread();
      const { translator, translate } = setup({ hostname });
      await translator.toggle();
      expect([...currentObserver()!.observed]).toEqual([
        ...document.querySelectorAll('[data-testid="tweetText"]'),
      ]);
      scrollAllIntoView();
      await vi.waitFor(() =>
        expect(sentTexts(translate)).toEqual([
          'Main post <a1>link</a1> #topic',
          'Quoted post <a1>link</a1> #topic',
          'Reply post <a1>link</a1> #topic',
        ]),
      );
      expect(translations()).toHaveLength(3);
    },
  );

  it('lets post text alone decide, ignoring disabled and enabled page regions', async () => {
    document.body.innerHTML = `
      <aside><div data-testid="tweetText">Sidebar post.</div></aside>
      <header><p>Enabled header noise.</p></header>`;
    const { translator, translate } = setup({
      hostname: 'x.com',
      settings: { ...withKey, translateRegions: { ...withKey.translateRegions, header: true } },
    });
    await translator.toggle();
    expect([...currentObserver()!.observed]).toEqual([
      document.querySelector('[data-testid="tweetText"]'),
    ]);
    scrollAllIntoView();
    await vi.waitFor(() => expect(sentTexts(translate)).toEqual(['Sidebar post.']));
  });

  it('collects nested post wrappers as inline content with unchanged exclusions', async () => {
    document.body.innerHTML = `<div data-testid="tweetText">
      Outer <span>inline</span> <code>secret code</code>
      <p>Nested <a href="/link">post</a>.</p>
      <span translate="no">Excluded.</span>
      <div class="notranslate">Excluded block.</div>
      <aside>Inline landmark text.</aside>
    </div>`;
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() =>
      expect(sentTexts(translate)).toEqual([
        'Outer inline Nested <a1>post</a1>. Inline landmark text.',
      ]),
    );
  });

  it.each(['notx.com', 'x.com.example.org'])(
    'keeps names, counts, and other paragraphs on unlisted %s',
    async (hostname) => {
      document.body.innerHTML = xThread();
      const { translator, translate } = setup({ hostname });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() =>
        expect(sentTexts(translate)).toEqual([
          'Display Name',
          '@reader',
          '<a1>November 6, 2026</a1>',
          'Main post <a1>link</a1> #topic',
          '6.2K views',
          'Reply',
          '255',
          'Repost',
          '782',
          'Like',
          '2K',
          'Show quoted post',
          'Post your reply',
          'Display Name',
          '@reader',
          '<a1>November 6, 2026</a1>',
          'Quoted post <a1>link</a1> #topic',
          '6.2K views',
          'Reply',
          '255',
          'Repost',
          '782',
          'Like',
          '2K',
          'Show quoted post',
          'Post your reply',
          'Display Name',
          '@reader',
          '<a1>November 6, 2026</a1>',
          'Reply post <a1>link</a1> #topic',
          '6.2K views',
          'Reply',
          '255',
          'Repost',
          '782',
          'Like',
          '2K',
          'Show quoted post',
          'Post your reply',
        ]),
      );
    },
  );
});

describe('X page collection fallback', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each(['toggle', 'always'] as const)(
    'waits five seconds, then translates generic paragraphs using the original regions (%s)',
    async (start) => {
      document.body.innerHTML =
        '<header><p>Header links</p></header><main><p>Readable article text</p></main>';
      const original = document.body.innerHTML;
      const { translator, translate, changeSettings } = setup({
        hostname: 'x.com',
        settings: start === 'always' ? { ...withKey, siteRules: { 'x.com': 'always' } } : withKey,
      });

      if (start === 'always') await translator.ready;
      else await translator.toggle();
      await vi.advanceTimersByTimeAsync(4_999);
      expect(currentObserver()?.observed.size).toBe(0);
      expect(translate).not.toHaveBeenCalled();
      changeSettings({ translateRegions: { ...withKey.translateRegions, header: true } });

      await vi.advanceTimersByTimeAsync(1);
      expect(translate).not.toHaveBeenCalled();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      expect(sentTexts(translate)).toEqual(['Readable article text']);
      expect(translations()).toHaveLength(1);

      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it('does not switch if an X unit was present at toggle, even without text', async () => {
    document.body.innerHTML =
      '<article><div dir="auto" lang="en"></div><p>Generic text</p></article>';
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(translate).not.toHaveBeenCalled();

    document.querySelector('article > div')!.append('Late post text');
    await vi.advanceTimersByTimeAsync(0);
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);
    expect(sentTexts(translate)).toEqual(['Late post text']);
  });

  it.each(['insertion', 'attribute change'] as const)(
    'remembers an X match before the deadline even after its removal (%s)',
    async (appearance) => {
      const { translator, translate } = setup({ hostname: 'x.com' });
      await translator.toggle();
      await vi.advanceTimersByTimeAsync(4_000);
      const language = appearance === 'insertion' ? ' lang="en"' : '';
      document.body.innerHTML = `<article><div dir="auto"${language}>Transient post</div><p>Generic text</p></article>`;
      const post = document.querySelector('article > div')!;
      if (appearance === 'attribute change') {
        await vi.advanceTimersByTimeAsync(0);
        post.setAttribute('lang', 'en');
      }
      await vi.advanceTimersByTimeAsync(0);
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      expect(sentTexts(translate)).toEqual(['Transient post']);

      post.remove();
      await vi.advanceTimersByTimeAsync(1_000);
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      expect(sentTexts(translate)).toEqual(['Transient post']);
    },
  );

  it('keeps using generic own-text collection when X units appear after the switch', async () => {
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    await vi.advanceTimersByTimeAsync(5_000);
    document.body.innerHTML =
      '<article><div dir="auto" lang="en">Post body <div>Nested paragraph</div></div><p>Other article text</p></article><nav><p>Navigation label</p></nav>';
    const original = document.body.innerHTML;
    await vi.advanceTimersByTimeAsync(0);
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(500);

    expect(sentTexts(translate)).toEqual(['Post body', 'Nested paragraph', 'Other article text']);
    expect(translations()).toHaveLength(3);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it.each(['bilingual', 'translationOnly'] as const)(
    'replaces nested generic translations with one edited X unit (%s)',
    async (displayMode) => {
      const { translator, translate } = setup({
        hostname: 'x.com',
        settings: { ...withKey, displayMode },
      });
      await translator.toggle();
      await vi.advanceTimersByTimeAsync(5_000);
      const markup =
        '<article><div dir="auto" lang="en">Short post <div>Nested details</div></div></article>';
      document.body.innerHTML = markup;
      const post = document.querySelector('article > div')!;
      const originalText = post.firstChild!;
      await vi.advanceTimersByTimeAsync(0);
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      expect(sentTexts(translate)).toEqual(['Short post', 'Nested details']);
      expect(translations().map((translation) => translation.textContent)).toEqual([
        '[zh] Nested details',
        '[zh] Short post',
      ]);

      originalText.nodeValue = 'Edited post ';
      await vi.advanceTimersByTimeAsync(500);
      expect(sentTexts(translate)).toEqual([
        'Short post',
        'Nested details',
        'Edited post Nested details',
      ]);
      expect(translations().map((translation) => translation.textContent)).toEqual([
        '[zh] Edited post Nested details',
      ]);
      expect(translations()[0]?.parentElement).toBe(post);

      await translator.toggle();
      expect(document.body.innerHTML).toBe(markup.replace('Short post', 'Edited post'));
    },
  );

  it.each(['waiting for viewport', 'in flight'] as const)(
    'does not show a nested generic result after its unit is refreshed (%s)',
    async (state) => {
      const { translator, translate } = setup({ hostname: 'x.com' });
      await translator.toggle();
      await vi.advanceTimersByTimeAsync(5_000);
      document.body.innerHTML =
        '<article><div dir="auto" lang="en">Short post <div>Nested details</div></div></article>';
      const post = document.querySelector('article > div')!;
      const nested = post.querySelector('div')!;
      await vi.advanceTimersByTimeAsync(0);
      intersect(post);
      await vi.advanceTimersByTimeAsync(100);

      let finishNested: (() => void) | undefined;
      if (state === 'in flight') {
        translate.mockImplementationOnce(
          ({ paragraphs }) =>
            new Promise((resolve) => {
              finishNested = () => resolve({ [paragraphs[0]!.id]: '[zh] Nested details' });
            }),
        );
        intersect(nested);
        await vi.advanceTimersByTimeAsync(300);
        expect(nested.querySelector('[data-bilingual-web-pending]')).not.toBeNull();
      }

      post.firstChild!.nodeValue = 'Edited post ';
      await vi.advanceTimersByTimeAsync(100);
      intersect(nested);
      finishNested?.();
      await vi.advanceTimersByTimeAsync(500);

      const initialRequests =
        state === 'in flight' ? ['Short post', 'Nested details'] : ['Short post'];
      expect(sentTexts(translate)).toEqual([...initialRequests, 'Edited post Nested details']);
      expect(translations().map((translation) => translation.textContent)).toEqual([
        '[zh] Edited post Nested details',
      ]);
      expect(nested.querySelector('[data-bilingual-web-pending]')).toBeNull();
    },
  );

  it('cancels a pending switch on restore and starts the next run with the X rule', async () => {
    document.body.innerHTML = '<main><p>Generic text</p></main>';
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    await vi.advanceTimersByTimeAsync(1_000);
    await translator.toggle();
    await vi.advanceTimersByTimeAsync(5_000);
    scrollAllIntoView();
    expect(translate).not.toHaveBeenCalled();
    expect(translations()).toHaveLength(0);

    document.body.insertAdjacentHTML(
      'beforeend',
      '<article><div dir="auto" lang="en">New post</div></article>',
    );
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(4_800);
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);
    expect(sentTexts(translate)).toEqual(['New post']);
    await vi.advanceTimersByTimeAsync(200);
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);
    expect(sentTexts(translate)).toEqual(['New post']);
  });
});

describe('changed X post text', () => {
  it.each(['bilingual', 'translationOnly'] as const)(
    'restores expanded host markup exactly and stops observing (%s)',
    async (displayMode) => {
      document.body.innerHTML = '<div data-testid="tweetText">Short <em>post</em></div>';
      const { translator, translate } = setup({
        hostname: 'x.com',
        settings: { ...withKey, displayMode },
      });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      const post = document.querySelector('div')!;
      post.append(' expanded');
      await vi.advanceTimersByTimeAsync(100);
      expect(translations()).toHaveLength(1);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(
        '<div data-testid="tweetText">Short <em>post</em> expanded</div>',
      );
      expect(document.documentElement.hasAttribute('data-bilingual-web-mode')).toBe(false);
      post.append(' later');
      await vi.advanceTimersByTimeAsync(500);
      expect(sentTexts(translate)).toEqual(['Short post', 'Short post expanded']);
      expect(translations()).toHaveLength(0);
      expect(errors()).toHaveLength(0);
      expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();
    },
  );

  it.each(['example.com', 'notx.com', 'x.com.example.org'])(
    'never re-sends changed paragraphs on %s',
    async (hostname) => {
      document.body.innerHTML = '<div data-testid="tweetText">Short post</div>';
      const { translator, translate } = setup({ hostname });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      document.querySelector('div')!.append(' expanded');
      await vi.advanceTimersByTimeAsync(500);
      expect(sentTexts(translate)).toEqual(['Short post']);
      expect(translations()[0]?.textContent).toBe('[zh] Short post');
    },
  );
  it('replaces an initial error when the post changes and ignores its own errors and mode wrappers', async () => {
    document.body.innerHTML = '<div data-testid="tweetText">Short post</div>';
    const translate = echoService().mockRejectedValueOnce(new Error('offline'));
    const { translator, changeSettings } = setup({ hostname: 'x.com', translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(500);
    expect(errors()).toHaveLength(1);
    expect(sentTexts(translate)).toEqual(['Short post']);
    document.querySelector('div')!.firstChild!.nodeValue = 'Full expanded post';
    await Promise.resolve();
    expect(errors()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(translations()[0]?.textContent).toBe('[zh] Full expanded post');
    changeSettings({ displayMode: 'translationOnly' });
    await vi.advanceTimersByTimeAsync(500);
    changeSettings({ displayMode: 'bilingual', translationStyle: 'grey' });
    await vi.advanceTimersByTimeAsync(500);
    expect(sentTexts(translate)).toEqual(['Short post', 'Full expanded post']);
  });
  it('uses the normal 300 ms spinner, inline error, and Retry for expanded text', async () => {
    document.body.innerHTML = '<div data-testid="tweetText">Short post</div>';
    let reject!: (error: Error) => void;
    const translate = echoService()
      .mockImplementationOnce(async (request) =>
        Object.fromEntries(request.paragraphs.map((p) => [p.id, '[zh] Short post'])),
      )
      .mockImplementationOnce(
        () =>
          new Promise((_, fail) => {
            reject = fail;
          }),
      );
    const { translator } = setup({ hostname: 'x.com', translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);
    document.querySelector('div')!.append(' expanded');
    await vi.advanceTimersByTimeAsync(299);
    expect(translations()).toHaveLength(0);
    expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(document.querySelectorAll('[data-bilingual-web-pending]')).toHaveLength(1);
    expect(sentTexts(translate)).toEqual(['Short post', 'Short post expanded']);
    reject(new Error('offline'));
    await vi.advanceTimersByTimeAsync(0);
    expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();
    expect(errors()).toHaveLength(1);
    errors()[0]!.querySelector('button')!.click();
    await vi.advanceTimersByTimeAsync(100);
    expect(sentTexts(translate)).toEqual([
      'Short post',
      'Short post expanded',
      'Short post expanded',
    ]);
    expect(errors()).toHaveLength(0);
    expect(translations()[0]?.textContent).toBe('[zh] Short post expanded');
  });
  it('reveals only the changed original in translation-only mode while the new result is pending', async () => {
    document.body.innerHTML =
      '<div data-testid="tweetText">Short <em>post</em><p>Nested paragraph</p></div><div data-testid="tweetText">Other post</div>';
    const { translator, translate } = setup({
      hostname: 'x.com',
      settings: { ...withKey, displayMode: 'translationOnly' },
    });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);
    const post = document.body.firstElementChild!;
    const other = document.body.lastElementChild!;
    const nested = document.querySelector('p')!;
    const originalText = post.querySelector('[data-bilingual-web-original]')!.firstChild;
    expect(getComputedStyle(nested).display).toBe('none');
    expect(post.hasAttribute('data-bilingual-web-unit')).toBe(true);
    post.append(' expanded');
    await Promise.resolve();
    expect(post.hasAttribute('data-bilingual-web-translated')).toBe(false);
    expect(post.querySelector(':scope > [data-bilingual-web-original]')).toBeNull();
    expect(post.firstChild).toBe(originalText);
    expect(getComputedStyle(post.querySelector('em')!).display).not.toBe('none');
    expect(other.hasAttribute('data-bilingual-web-translated')).toBe(true);
    expect(nested.hasAttribute('data-bilingual-web-translated')).toBe(false);
    expect(getComputedStyle(nested).display).not.toBe('none');
    expect(post.hasAttribute('data-bilingual-web-unit')).toBe(false);
    await vi.advanceTimersByTimeAsync(100);
    expect(post.hasAttribute('data-bilingual-web-translated')).toBe(true);
    expect(getComputedStyle(post.querySelector('em')!).display).toBe('none');
    expect(getComputedStyle(nested).display).toBe('none');
    expect(post.hasAttribute('data-bilingual-web-unit')).toBe(true);
    expect(sentTexts(translate)).toEqual([
      'Short postNested paragraph',
      'Other post',
      'Short postNested paragraph expanded',
    ]);
  });

  it('updates a hover-only X translation and ignores Show more control changes', async () => {
    document.body.innerHTML = '<div data-testid="tweetText">Short <em>post</em></div>';
    const { translator, translate } = setup({ hostname: 'twitter.com' });
    await translator.ready;
    const post = document.querySelector('div')!;
    movePointer(post, 'shift');
    await vi.advanceTimersByTimeAsync(100);
    expect(translations()[0]?.textContent).toBe('[zh] Short post');
    const link = document.createElement('span');
    link.setAttribute('data-testid', 'tweet-text-show-more-link');
    link.textContent = 'Show more';
    post.append(link);
    await vi.advanceTimersByTimeAsync(150);
    link.remove();
    await vi.advanceTimersByTimeAsync(150);
    expect(sentTexts(translate)).toEqual(['Short post']);

    document.querySelector('em')!.firstChild!.nodeValue = 'post expanded in full';
    await Promise.resolve();
    expect(translations()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(100);
    expect(translator.getState()).toBe('original');
    expect(sentTexts(translate)).toEqual(['Short post', 'Short post expanded in full']);
    expect(translations()[0]?.textContent).toBe('[zh] Short post expanded in full');
  });

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each(['append', 'replace'] as const)(
    'replaces a page translation with the full expanded text (%s)',
    async (change) => {
      document.body.innerHTML = '<div data-testid="tweetText">Short post</div>';
      const { translator, translate } = setup({ hostname: 'x.com' });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      expect(translations()[0]?.textContent).toBe('[zh] Short post');

      const post = document.querySelector('div')!;
      if (change === 'append') post.append(' expanded in full');
      else post.replaceChildren('Short post expanded in full');
      await Promise.resolve();
      expect(translations()).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(100);
      expect(sentTexts(translate)).toEqual(['Short post', 'Short post expanded in full']);
      expect(translations().map((node) => node.textContent)).toEqual([
        '[zh] Short post expanded in full',
      ]);
    },
  );
});

describe('X expansion races and handled results', () => {
  it('keeps the expanded translation when the old result arrives last', async () => {
    document.body.innerHTML = '<div data-testid="tweetText">Short post</div>';
    let finish!: () => void;
    const translate = echoService().mockImplementationOnce(
      (request) =>
        new Promise((resolve) => {
          finish = () =>
            resolve(Object.fromEntries(request.paragraphs.map((p) => [p.id, 'Stale translation'])));
        }),
    );
    const { translator } = setup({ hostname: 'x.com', translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);
    document.querySelector('div')!.append(' expanded');
    await vi.advanceTimersByTimeAsync(100);
    expect(translations().map((node) => node.textContent)).toEqual(['[zh] Short post expanded']);
    finish();
    await vi.advanceTimersByTimeAsync(500);
    expect(translations().map((node) => node.textContent)).toEqual(['[zh] Short post expanded']);
    expect(sentTexts(translate)).toEqual(['Short post', 'Short post expanded']);
  });
  it.each(['language-check', 'pending', 'unchanged', 'target-language'] as const)(
    'restores during expansion from %s and ignores late work',
    async (initial) => {
      const source = initial === 'target-language' ? '短文' : 'Short post';
      document.body.innerHTML = `<div data-testid="tweetText">${source}</div>`;
      const finishChecks: (() => void)[] = [];
      const detector: LanguageDetector =
        initial === 'language-check'
          ? {
              detect: () =>
                new Promise((resolve) => {
                  finishChecks.push(() => resolve({ language: 'en', reliable: true }));
                }),
            }
          : fakeDetector;
      const finishBatches: (() => void)[] = [];
      const translate = vi.fn(
        (request: TranslateRequest): Promise<TranslateResponse> =>
          new Promise((resolve) => {
            finishBatches.push(() =>
              resolve(
                Object.fromEntries(request.paragraphs.map((p) => [p.id, '[zh] late result'])),
              ),
            );
          }),
      );
      if (initial === 'unchanged')
        translate.mockImplementationOnce(async (request) =>
          Object.fromEntries(request.paragraphs.map((p) => [p.id, p.text])),
        );
      const { translator } = setup({
        hostname: 'x.com',
        translate,
        detector,
        settings: { ...withKey, displayMode: 'translationOnly' },
      });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      document.querySelector('div')!.replaceChildren('Full expanded post');
      await vi.advanceTimersByTimeAsync(300);
      await translator.toggle();
      const restored = '<div data-testid="tweetText">Full expanded post</div>';
      expect(document.body.innerHTML).toBe(restored);
      for (const finish of finishChecks) finish();
      for (const finish of finishBatches) finish();
      await vi.advanceTimersByTimeAsync(500);
      expect(document.body.innerHTML).toBe(restored);
      expect(document.querySelector('[data-bilingual-web-stylesheet]')).toBeNull();
      expect(document.documentElement.hasAttribute('data-bilingual-web-mode')).toBe(false);
      const calls = translate.mock.calls.length;
      document.querySelector('div')!.append(' changed after restore');
      await vi.advanceTimersByTimeAsync(500);
      expect(translate).toHaveBeenCalledTimes(calls);
    },
  );
  it.each(['unchanged', 'target-language'] as const)(
    'translates expanded text after the first text was %s',
    async (initial) => {
      const source = initial === 'unchanged' ? 'Short post' : '短文';
      document.body.innerHTML = `<div data-testid="tweetText">${source}</div>`;
      const translate = echoService();
      if (initial === 'unchanged')
        translate.mockImplementationOnce(async (request) =>
          Object.fromEntries(request.paragraphs.map((p) => [p.id, p.text])),
        );
      const { translator } = setup({ hostname: 'x.com', translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      expect(translations()).toHaveLength(0);
      expect(sentTexts(translate)).toEqual(initial === 'unchanged' ? ['Short post'] : []);
      document.querySelector('div')!.replaceChildren('Full English post expanded');
      await vi.advanceTimersByTimeAsync(100);
      expect(sentTexts(translate)).toEqual(
        initial === 'unchanged'
          ? ['Short post', 'Full English post expanded']
          : ['Full English post expanded'],
      );
      expect(translations().map((node) => node.textContent)).toEqual([
        '[zh] Full English post expanded',
      ]);
    },
  );
  it.each(['success', 'failure'] as const)(
    'ignores a stale pending %s and shows only the full translation',
    async (stale) => {
      document.body.innerHTML = '<div data-testid="tweetText">Short post</div>';
      let finish!: () => void;
      const translate = echoService().mockImplementationOnce(
        (request) =>
          new Promise((resolve, reject) => {
            finish = () =>
              stale === 'failure'
                ? reject(new Error('offline'))
                : resolve(
                    Object.fromEntries(request.paragraphs.map((p) => [p.id, 'Stale translation'])),
                  );
          }),
      );
      const { translator } = setup({ hostname: 'x.com', translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      const post = document.querySelector('div')!;
      post.append(' expanded');
      await vi.advanceTimersByTimeAsync(0);
      finish();
      await vi.advanceTimersByTimeAsync(0);
      expect(translations()).toHaveLength(0);
      expect(errors()).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(100);
      expect(sentTexts(translate)).toEqual(['Short post', 'Short post expanded']);
      expect(translations().map((node) => node.textContent)).toEqual(['[zh] Short post expanded']);
      await vi.advanceTimersByTimeAsync(500);
      expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();
    },
  );
  it('drops superseded text still queued in the debounce before sending the full post once', async () => {
    document.body.innerHTML = '<div data-testid="tweetText">Short post</div>';
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(50);
    document.querySelector('div')!.append(' expanded');
    await vi.advanceTimersByTimeAsync(100);
    expect(translate).toHaveBeenCalledTimes(1);
    expect(sentTexts(translate)).toEqual(['Short post expanded']);
    expect(translations().map((node) => node.textContent)).toEqual(['[zh] Short post expanded']);
  });
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('sends only the full text when expansion happens during the first language check', async () => {
    document.body.innerHTML = '<div data-testid="tweetText">Short post</div>';
    let finishCheck!: () => void;
    const detector: LanguageDetector = {
      detect: vi
        .fn()
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              finishCheck = () => resolve({ language: 'en', reliable: true });
            }),
        )
        .mockResolvedValue({ language: 'en', reliable: true }),
    };
    const { translator, translate } = setup({ hostname: 'x.com', detector });
    await translator.toggle();
    scrollAllIntoView();
    document.querySelector('div')!.append(' expanded in full');
    await vi.advanceTimersByTimeAsync(0);
    finishCheck();
    await vi.advanceTimersByTimeAsync(100);
    expect(translate).toHaveBeenCalledTimes(1);
    expect(sentTexts(translate)).toEqual(['Short post expanded in full']);
    expect(translations().map((node) => node.textContent)).toEqual([
      '[zh] Short post expanded in full',
    ]);
  });
});

describe('page regions', () => {
  it.each(['main', 'div role="main"', 'article'])(
    'translates regions inside %s',
    async (container) => {
      const tag = container.split(' ')[0];
      document.body.innerHTML = `<${container}>
      <header><p>Article header.</p></header><footer><p>Article footer.</p></footer>
      <nav><p>Contents.</p></nav><aside><p>Note.</p></aside>
      <div role="banner">Content banner.</div><div role="contentinfo">Content footer.</div>
      <div role="navigation">Content nav.</div><div role="complementary">Content note.</div>
    </${tag}>`;
      const { translator, translate } = setup();
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() =>
        expect(sentTexts(translate)).toEqual([
          'Article header.',
          'Article footer.',
          'Contents.',
          'Note.',
          'Content banner.',
          'Content footer.',
          'Content nav.',
          'Content note.',
        ]),
      );
    },
  );

  it.each(['header', 'footer', 'navigation', 'sidebar'] as const)(
    'includes only the enabled %s region',
    async (region) => {
      document.body.innerHTML = `
        <header><p>Header.</p></header><footer><p>Footer.</p></footer>
        <nav><p>Navigation.</p></nav><aside><p>Sidebar.</p></aside>
        <div role="banner">Banner.</div><div role="contentinfo">Contentinfo.</div>
        <div role="navigation">Role navigation.</div><div role="complementary">Complementary.</div>`;
      const { translator, translate } = setup({
        settings: { ...withKey, translateRegions: { ...withKey.translateRegions, [region]: true } },
      });
      await translator.toggle();
      scrollAllIntoView();
      const expected = {
        header: ['Header.', 'Banner.'],
        footer: ['Footer.', 'Contentinfo.'],
        navigation: ['Navigation.', 'Role navigation.'],
        sidebar: ['Sidebar.', 'Complementary.'],
      };
      await vi.waitFor(() => expect(sentTexts(translate)).toEqual(expected[region]));
    },
  );

  it.each([false, true])(
    'requires every enclosing region on (header enabled: %s)',
    async (header) => {
      document.body.innerHTML = '<header><nav><p>Nested menu.</p></nav></header><p>Body.</p>';
      const { translator, translate } = setup({
        settings: {
          ...withKey,
          translateRegions: { ...withKey.translateRegions, header, navigation: true },
        },
      });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() =>
        expect(sentTexts(translate)).toEqual(header ? ['Nested menu.', 'Body.'] : ['Body.']),
      );
    },
  );

  it('keeps the run snapshot for existing and added content until the next toggle', async () => {
    document.body.innerHTML = '<nav><p>Menu.</p></nav><main><p>Article.</p></main>';
    const { translator, translate, changeSettings } = setup();
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const shown = translations()[0];

    changeSettings({ translateRegions: { ...withKey.translateRegions, navigation: true } });
    document.querySelector('nav')!.insertAdjacentHTML('beforeend', '<p>Later menu.</p>');
    document.querySelector('main')!.insertAdjacentHTML('beforeend', '<p>Later article.</p>');
    await settle();
    expect(translations()[0]).toBe(shown);
    expect([...currentObserver()!.observed].map((element) => element.textContent)).toEqual([
      'Later article.',
    ]);
    scrollAllIntoView();
    await vi.waitFor(() => expect(sentTexts(translate)).toEqual(['Article.', 'Later article.']));

    await translator.toggle();
    expect(translations()).toHaveLength(0);
    translate.mockClear();
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() =>
      expect(sentTexts(translate)).toEqual(['Menu.', 'Later menu.', 'Article.', 'Later article.']),
    );
  });

  it('skips page regions on an always site at load, including later subtrees', async () => {
    document.body.innerHTML = '<header><p>Header.</p></header><p>Article.</p>';
    const { translator, translate } = setup({
      settings: { ...withKey, siteRules: { 'example.com': 'always' } },
    });
    await translator.ready;
    expect(translator.getState()).toBe('translated');
    document
      .querySelector('header')!
      .insertAdjacentHTML('beforeend', '<div><p>Later header.</p></div>');
    await settle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(sentTexts(translate)).toEqual(['Article.']));
  });

  it.each([
    'header',
    'footer',
    'nav',
    'aside',
    'div role="banner"',
    'div role="contentinfo"',
    'div role="navigation"',
    'div role="complementary"',
  ])('hover ignores skipped %s and survives the toggle until restore', async (region) => {
    const tag = region.split(' ')[0];
    document.body.innerHTML = `<${region}><p>Hovered region.</p></${tag}><p>Body.</p>`;
    const snapshot = document.body.innerHTML;
    const { translator, translate } = setup();
    await translator.ready;
    movePointer(document.querySelector('p')!);
    pressModifier('shift');
    await vi.waitFor(() => expect(sentTexts(translate)).toEqual(['Hovered region.']));
    const hovered = translations()[0];
    expect(translator.getState()).toBe('original');
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(sentTexts(translate)).toEqual(['Hovered region.', 'Body.']));
    expect(translations()[0]).toBe(hovered);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(snapshot);
  });

  it('keeps the plain-div page paragraph rules unchanged', async () => {
    document.body.innerHTML = '<div>Outer <em>inline</em><div>Inner.</div> tail.</div>';
    const { translator, translate } = setup();
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(sentTexts(translate)).toEqual(['Outer inline tail.', 'Inner.']));
  });

  it('leaves skipped non-block region text out of an outer paragraph', async () => {
    document.body.innerHTML =
      '<div>Outer <header>Header text.</header> tail <span role="navigation">Menu.</span><div role="navigation">Block menu.</div></div>';
    const { translator, translate } = setup();
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(sentTexts(translate)).toEqual(['Outer tail']));
  });
  it('skips page-level HTML and ARIA regions before viewport registration', async () => {
    document.body.innerHTML = `
      <header><p>Header.</p></header><footer><p>Footer.</p></footer>
      <nav><p>Navigation.</p></nav><aside><p>Sidebar.</p></aside>
      <div role="banner"><p>Banner.</p></div><div role="contentinfo"><p>Contentinfo.</p></div>
      <div role="navigation"><p>Role navigation.</p></div><div role="complementary"><p>Complementary.</p></div>
      <main><article><p>Article.</p></article></main>`;
    const { translator, translate } = setup();
    await translator.toggle();
    expect([...currentObserver()!.observed].map((element) => element.textContent)).toEqual([
      'Article.',
    ]);
    scrollAllIntoView();
    await vi.waitFor(() => expect(sentTexts(translate)).toEqual(['Article.']));
  });
});

describe('unavailable page settings', () => {
  it.each(['rejected', 'invalid'] as const)(
    'uses the default site rule and sends nothing after two %s replies',
    async (kind) => {
      const send = vi.spyOn(browser.runtime, 'sendMessage');
      if (kind === 'rejected') send.mockRejectedValue(new Error('No receiver'));
      else send.mockImplementation(async () => ({ hasApiKey: true }));
      document.body.innerHTML = '<p>Hello.</p>';
      const translate = echoService();
      const controller = new AbortController();
      translatorsToDetach.add(controller);
      const translator = createPageTranslator({
        document,
        getSettings: requestPageSettings,
        watchSettings: () => () => {},
        translate,
        detector: fakeDetector,
        hostname: 'example.com',
        signal: controller.signal,
      });

      await translator.ready;
      expect(send).toHaveBeenCalledTimes(2);
      expect(translator.getSiteRule()).toBe('default');
      expect(await translator.toggle()).toBe('original');
      document
        .querySelector('p')!
        .dispatchEvent(new MouseEvent('mousemove', { bubbles: true, shiftKey: true }));
      expect(translate).not.toHaveBeenCalled();
    },
  );
});

describe('viewport gating', () => {
  it('never sends a paragraph that is not reported intersecting', async () => {
    document.body.innerHTML = '<p>Visible.</p><p>Below the fold.</p>';
    const { translator, translate } = setup();

    await translator.toggle();
    await vi.waitFor(() => expect(currentObserver()?.observed.size).toBe(2));
    intersect(document.querySelectorAll('p')[0]!);
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 150));

    const sent = translate.mock.calls.flatMap(([r]) => r.paragraphs.map((p) => p.text));
    expect(sent).toEqual(['Visible.']);
  });

  it('reads ahead one viewport height below and 200px above', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator } = setup();

    await translator.toggle();

    expect(currentObserver()?.rootMargin).toBe('200px 0px 100% 0px');
  });

  it('sends paragraphs that become visible together in one batch after 100 ms', async () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = '<p>One.</p><p>Two.</p><p>Three.</p>';
      const { translator, translate } = setup();

      await translator.toggle();
      const [one, two] = [...document.querySelectorAll('p')];
      intersect(one!);
      await vi.advanceTimersByTimeAsync(50);
      intersect(two!);
      await vi.advanceTimersByTimeAsync(99);
      expect(translate).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);

      expect(translate.mock.calls.map(([r]) => r.paragraphs.map((p) => p.text))).toEqual([
        ['One.', 'Two.'],
      ]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends a full batch at once without waiting for the debounce', async () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = Array.from({ length: 23 }, (_, i) => `<p>Line ${i}.</p>`).join('');
      const { translator, translate } = setup();

      await translator.toggle();
      intersect(...document.querySelectorAll('p'));
      await vi.advanceTimersByTimeAsync(0);
      expect(translate.mock.calls.map(([r]) => r.paragraphs.length)).toEqual([20]);

      await vi.advanceTimersByTimeAsync(100);
      expect(translate.mock.calls.map(([r]) => r.paragraphs.length)).toEqual([20, 3]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends a batch at once when it reaches the character limit', async () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = `<p>${'Long. '.repeat(400).trim()}</p><p>Short.</p>`;
      const { translator, translate } = setup();

      await translator.toggle();
      intersect(document.querySelector('p')!);
      await vi.advanceTimersByTimeAsync(0);

      expect(translate).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('sends a paragraph only once when it scrolls out and back in', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate } = setup();

    await translator.toggle();
    const paragraph = document.querySelector('p')!;
    intersect(paragraph);
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    currentObserver()?.report([paragraph], false);
    intersect(paragraph);
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(translate).toHaveBeenCalledTimes(1);
    expect(translations()).toHaveLength(1);
  });

  it('stops watching on restore and drops paragraphs still waiting to be sent', async () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = '<p>Waiting.</p><p>Later.</p>';
      const snapshot = document.body.innerHTML;
      const { translator, translate } = setup();

      await translator.toggle();
      const observer = currentObserver()!;
      const [waiting, later] = [...document.querySelectorAll('p')];
      intersect(waiting!);
      await vi.advanceTimersByTimeAsync(50);
      await translator.toggle();
      observer.report([later!]);
      await vi.advanceTimersByTimeAsync(500);

      expect(observer.disconnected).toBe(true);
      expect(translate).not.toHaveBeenCalled();
      expect(document.body.innerHTML).toBe(snapshot);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('dynamic content', () => {
  it('translates structural paragraphs separately in a section added after toggle', async () => {
    const { translator, translate } = setup();
    await translator.toggle();

    document.body.insertAdjacentHTML(
      'beforeend',
      '<section>New cards<details><summary>New step</summary><div>New body</div></details></section>',
    );
    await vi.waitFor(() =>
      expect(currentObserver()?.observed.has(document.querySelector('summary')!)).toBe(true),
    );
    scrollAllIntoView();

    await vi.waitFor(() => expect(translations()).toHaveLength(3));
    expect(sentTexts(translate)).toEqual(['New cards', 'New step', 'New body']);
  });

  /** Waits until MutationObserver callbacks for earlier DOM changes have run. */
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  function append(html: string): Element {
    const wrapper = document.createElement('section');
    wrapper.innerHTML = html;
    document.body.append(wrapper);
    return wrapper;
  }

  it('registers paragraphs appended after translation starts and sends them once visible', async () => {
    document.body.innerHTML = '<p>Initial.</p>';
    const { translator, translate } = setup();

    await translator.toggle();
    const added = append('<p>Loaded later.</p>').querySelector('p')!;
    await settle();
    expect(currentObserver()?.observed.has(added)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(translate).not.toHaveBeenCalled();

    intersect(added);
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translate.mock.calls[0]?.[0].paragraphs.map((p) => p.text)).toEqual(['Loaded later.']);
  });

  it('registers an appended element that is itself a paragraph', async () => {
    document.body.innerHTML = '<ul><li>First item.</li></ul>';
    const { translator, translate } = setup();

    await translator.toggle();
    const item = document.createElement('li');
    item.textContent = 'Next item.';
    document.querySelector('ul')!.append(item);
    await settle();
    intersect(item);

    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(translate.mock.calls[0]?.[0].paragraphs.map((p) => p.text)).toEqual(['Next item.']);
  });

  it.each([false, true])(
    'applies exclusions and target-language skip to appended content (html opts out: %s)',
    async (rootOptsOut) => {
      if (rootOptsOut) document.documentElement.setAttribute('translate', 'no');
      document.body.innerHTML = '';
      const { translator, translate } = setup();

      await translator.toggle();
      const section = append(
        [
          '<p>Translate me.</p>',
          '<pre><code>const x = 1;</code></pre>',
          '<div class="notranslate"><p>Brand name.</p></div>',
          '<div translate="no"><p>Keep.</p></div>',
          '<div contenteditable><p>Draft.</p></div>',
          '<textarea>Typed.</textarea>',
          '<input value="Typed.">',
          '<p>已經是中文。</p>',
        ].join(''),
      );
      await settle();
      intersect(...section.querySelectorAll('*'));
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      await new Promise((resolve) => setTimeout(resolve, 150));

      const sent = translate.mock.calls.flatMap(([r]) => r.paragraphs.map((p) => p.text));
      expect(sent).toEqual(['Translate me.']);
    },
  );

  it('ignores content appended after restore', async () => {
    document.body.innerHTML = '<p>Initial.</p>';
    const { translator, translate } = setup();

    await translator.toggle();
    const observer = currentObserver()!;
    await translator.toggle();
    const added = append('<p>After restore.</p>').querySelector('p')!;
    await settle();
    observer.report([added]);
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(observer.observed.has(added)).toBe(false);
    expect(translate).not.toHaveBeenCalled();
  });

  it('does not collect its own inserted translations', async () => {
    document.body.innerHTML = '<p>One.</p><p>Two.</p>';
    const { translator, translate } = setup();

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    await settle();
    scrollAllIntoView();
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(currentObserver()?.observed.size).toBe(0);
    expect(translate).toHaveBeenCalledTimes(1);
    expect(translations()).toHaveLength(2);
  });

  it('restores appended content byte-for-byte minus the translations', async () => {
    document.body.innerHTML = '<p>Initial.</p>';
    const { translator } = setup();

    await translator.toggle();
    append('<p>Loaded <em>later</em>.</p>');
    const snapshot = document.body.innerHTML;
    await settle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));

    await translator.toggle();
    expect(document.body.innerHTML).toBe(snapshot);
  });
});

describe('page translator', () => {
  it('inserts one translation as the last child of each paragraph', async () => {
    document.body.innerHTML = '<p>Hello <em>world</em>.</p><p>Second.</p>';
    const { translator } = setup();

    expect(await translator.toggle()).toBe('translated');
    scrollAllIntoView();

    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    const [first, second] = [...document.querySelectorAll('p')];
    expect(first?.lastElementChild).toHaveAttribute(TRANSLATION_ATTRIBUTE);
    expect(first?.lastElementChild).toHaveTextContent('[zh] Hello world.');
    expect(first?.lastElementChild).toHaveStyle({ display: 'block' });
    expect(second?.lastElementChild).toHaveTextContent('[zh] Second.');
  });

  it('restores the original body byte-for-byte when toggled again', async () => {
    document.body.innerHTML =
      '<article class="post">\n  <p id="a" data-x="1">Hello <a href="/x">link</a>.</p>\n  <p>  Spaced   text </p>\n</article>';
    const snapshot = document.body.innerHTML;
    const { translator } = setup();

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));

    expect(await translator.toggle()).toBe('original');
    expect(translations()).toHaveLength(0);
    expect(document.body.innerHTML).toBe(snapshot);
  });

  it('translates every block and restores a nested page byte-for-byte', async () => {
    document.body.innerHTML = [
      '<h1>Heading</h1>',
      '<div class="wrap">Lead text <b>bold</b>.<p>Nested <a href="#">link</a>.</p></div>',
      '<ul><li>Item one</li><li>Item <em>two</em><ul><li>Sub item</li></ul></li></ul>',
      '<table><tbody><tr><th>Head cell</th><td>Data cell</td></tr></tbody></table>',
      '<pre><code>const x = 1;</code></pre>',
    ].join('\n');
    const snapshot = document.body.innerHTML;
    const { translator, translate } = setup();

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(8));

    const sent = translate.mock.calls.flatMap(([request]) => request.paragraphs.map((p) => p.text));
    expect(sent).toEqual([
      'Heading',
      'Lead text bold.',
      'Nested <a1>link</a1>.',
      'Item one',
      'Item two',
      'Sub item',
      'Head cell',
      'Data cell',
    ]);
    expect(document.querySelector('li li')?.lastElementChild).toHaveTextContent('[zh] Sub item');

    await translator.toggle();
    scrollAllIntoView();
    expect(document.body.innerHTML).toBe(snapshot);
  });

  it('never translates its own translations across toggles', async () => {
    document.body.innerHTML = '<p>Hello.</p><div>World.</div>';
    const { translator, translate } = setup();

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    await translator.toggle();
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));

    const sent = translate.mock.calls.flatMap(([request]) => request.paragraphs.map((p) => p.text));
    expect(sent).toEqual(['Hello.', 'World.', 'Hello.', 'World.']);
  });

  it('translates Simplified Chinese to Traditional Chinese when html opts out', async () => {
    document.documentElement.setAttribute('translate', 'no');
    document.body.innerHTML = '<p>这是管理员设置。</p>';
    const translate = vi.fn(async (request: TranslateRequest) =>
      Object.fromEntries(request.paragraphs.map(({ id }) => [id, '這是管理員設定。'])),
    );
    const { translator } = setup({
      settings: { ...withKey, targetLanguage: 'zh-TW' },
      detector: { detect: async () => ({ language: 'zh-Hans', reliable: true }) },
      translate,
    });

    await translator.toggle();
    scrollAllIntoView();

    const paragraph = document.querySelector('p')!;
    await vi.waitFor(() =>
      expect(paragraph.lastElementChild).toHaveTextContent('這是管理員設定。'),
    );
    expect(sentTexts(translate)).toEqual(['这是管理员设置。']);
  });

  describe('target-language skip', () => {
    it('sends only the paragraphs not already in the target language', async () => {
      document.body.innerHTML = '<p>English one.</p><p>已經是中文。</p><p>English two.</p>';
      const { translator, translate } = setup();

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(2));

      const sent = translate.mock.calls.flatMap(([r]) => r.paragraphs.map((p) => p.text));
      expect(sent).toEqual(['English one.', 'English two.']);
      expect(
        document.querySelectorAll('p')[1]?.querySelector(`[${TRANSLATION_ATTRIBUTE}]`),
      ).toBeNull();
    });

    it('sends nothing when every paragraph is in the target language', async () => {
      document.body.innerHTML = '<p>中文。</p>';
      const { translator, translate } = setup();

      expect(await translator.toggle()).toBe('translated');
      scrollAllIntoView();
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(translate).not.toHaveBeenCalled();
    });

    it('translates a paragraph whose detection is unreliable', async () => {
      document.body.innerHTML = '<p>中文。</p>';
      const detector: LanguageDetector = {
        detect: async () => ({ language: 'zh-Hant', reliable: false }),
      };
      const { translator, translate } = setup({ detector });

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));

      expect(translate.mock.calls[0]?.[0].paragraphs.map((p) => p.text)).toEqual(['中文。']);
    });

    it('compares against the saved target language', async () => {
      document.body.innerHTML = '<p>English.</p><p>中文。</p>';
      const { translator, translate } = setup({ settings: { ...withKey, targetLanguage: 'en' } });

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));

      expect(translate.mock.calls[0]?.[0].paragraphs.map((p) => p.text)).toEqual(['中文。']);
    });
  });

  describe('batches', () => {
    it('sends a long page as batches of at most 20 paragraphs', async () => {
      document.body.innerHTML = Array.from({ length: 45 }, (_, i) => `<p>Line ${i}.</p>`).join('');
      const { translator, translate } = setup();

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(45));

      expect(translate.mock.calls.map(([r]) => r.paragraphs.length)).toEqual([20, 20, 5]);
    });

    it('keeps the other batches when one batch fails', async () => {
      document.body.innerHTML = Array.from({ length: 25 }, (_, i) => `<p>Line ${i}.</p>`).join('');
      const echo = echoService();
      const translate = vi.fn(async (request: TranslateRequest) =>
        request.paragraphs.some((p) => p.text === 'Line 0.')
          ? Promise.reject(new Error('batch failed'))
          : echo(request),
      );
      const { translator } = setup({ translate });

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(5));
      await new Promise((resolve) => setTimeout(resolve, 0));

      const translated = [...document.querySelectorAll('p')].map(
        (p) => p.querySelector(`[${TRANSLATION_ATTRIBUTE}]`) !== null,
      );
      expect(translated).toEqual([...Array(20).fill(false), ...Array(5).fill(true)]);
      const errored = [...document.querySelectorAll('p')].map(
        (p) => p.querySelector(`[${ERROR_ATTRIBUTE}]`) !== null,
      );
      expect(errored).toEqual([...Array(20).fill(true), ...Array(5).fill(false)]);
    });
  });

  it('inserts nothing when a translation arrives after restore', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const snapshot = document.body.innerHTML;
    let respond: (value: Record<string, string>) => void = () => {};
    const translate = vi.fn(
      () => new Promise<Record<string, string>>((resolve) => (respond = resolve)),
    );
    const { translator } = setup({ translate });

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translate).toHaveBeenCalled());
    await translator.toggle();
    respond({ '0': '[zh] Hello.' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(document.body.innerHTML).toBe(snapshot);
  });

  it('does nothing and sends nothing when hasApiKey is false', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const snapshot = document.body.innerHTML;
    const { translator, translate } = setup({ settings: { ...withKey, hasApiKey: false } });

    expect(await translator.toggle()).toBe('original');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(translate).not.toHaveBeenCalled();
    expect(document.body.innerHTML).toBe(snapshot);
  });

  describe('retry', () => {
    /** An OpenRouter reply that "translates" every sent paragraph to `[zh] <text>`. */
    function echoCompletion(_url: string, init?: RequestInit): Promise<Response> {
      const body = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
      const user = body.messages.at(-1)?.content ?? '';
      const items = JSON.parse(user.slice(user.indexOf('['))) as { text: string }[];
      const content = JSON.stringify(items.map((item) => `[zh] ${item.text}`));
      return Promise.resolve(
        new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 }),
      );
    }

    /** Translates `html` with every request failing as 401, then fixes `fetch` to echo. */
    async function failThenFix(html: string) {
      const fetchMock = vi.fn(
        async (_url: string, _init?: RequestInit) => new Response('', { status: 401 }),
      );
      vi.stubGlobal('fetch', fetchMock);
      document.body.innerHTML = html;
      const { translator } = setup({ translate: realService() });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(errors()).toHaveLength(document.querySelectorAll('p').length));
      fetchMock.mockReset();
      fetchMock.mockImplementation(echoCompletion);
      return { translator, fetchMock };
    }

    function sentTexts(fetchMock: Mock<(url: string, init?: RequestInit) => Promise<Response>>) {
      return fetchMock.mock.calls.map(([, init]) => {
        const body = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
        const user = body.messages.at(-1)?.content ?? '';
        return (JSON.parse(user.slice(user.indexOf('['))) as { text: string }[]).map((i) => i.text);
      });
    }

    function retryButton(paragraph: Element): HTMLButtonElement {
      return paragraph.querySelector(`[${ERROR_ATTRIBUTE}] button`) as HTMLButtonElement;
    }

    it('re-sends only the paragraph whose Retry was pressed and shows its translation', async () => {
      const { fetchMock } = await failThenFix('<p>One.</p><p>Two.</p><p>Three.</p>');
      const [, two] = [...document.querySelectorAll('p')];

      retryButton(two!).click();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));

      expect(sentTexts(fetchMock)).toEqual([['Two.']]);
      expect(two!.querySelectorAll(`[${TRANSLATION_ATTRIBUTE}]`)).toHaveLength(1);
      expect(two!.querySelector(`[${ERROR_ATTRIBUTE}]`)).toBeNull();
      expect(two!.lastElementChild).toHaveTextContent('[zh] Two.');
      expect(errors()).toHaveLength(2);
    });

    it('replaces the error with a fresh one on a second failure, and Retry works again', async () => {
      const { fetchMock } = await failThenFix('<p>One.</p>');
      const paragraph = document.querySelector('p')!;
      fetchMock.mockImplementationOnce(async () => new Response('', { status: 429 }));

      retryButton(paragraph).click();
      await vi.waitFor(() => expect(errors()[0]).toHaveTextContent('Rate limited by OpenRouter.'));
      expect(errors()).toHaveLength(1);
      expect(retryButton(paragraph).disabled).toBe(false);

      retryButton(paragraph).click();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(errors()).toHaveLength(0);
      expect(sentTexts(fetchMock)).toEqual([['One.'], ['One.']]);
    });

    it('sends paragraphs retried within 100 ms in one request', async () => {
      const { fetchMock } = await failThenFix('<p>One.</p><p>Two.</p><p>Three.</p>');
      const [one, , three] = [...document.querySelectorAll('p')];

      retryButton(one!).click();
      await new Promise((resolve) => setTimeout(resolve, 50));
      retryButton(three!).click();
      await vi.waitFor(() => expect(translations()).toHaveLength(2));

      expect(sentTexts(fetchMock)).toEqual([['One.', 'Three.']]);
    });

    it('ignores a second press while the retry is pending', async () => {
      const { fetchMock } = await failThenFix('<p>One.</p>');
      const paragraph = document.querySelector('p')!;

      retryButton(paragraph).click();
      retryButton(paragraph).click();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      await new Promise((resolve) => setTimeout(resolve, 150));

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('inserts nothing when a retry answers after restore', async () => {
      const snapshot = '<p>One.</p>';
      const { translator, fetchMock } = await failThenFix(snapshot);
      let respond: () => void = () => {};
      fetchMock.mockImplementation(
        (url, init) =>
          new Promise<Response>((resolve) => (respond = () => resolve(echoCompletion(url, init)))),
      );

      retryButton(document.querySelector('p')!).click();
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
      await translator.toggle();
      respond();
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(document.body.innerHTML).toBe(snapshot);
    });

    it('keeps the Retry click from host listeners and from a surrounding link', async () => {
      await failThenFix('<a href="#navigated"><p>Linked.</p></a>');
      const hostListener = vi.fn();
      document.body.addEventListener('click', hostListener);

      const event = new MouseEvent('click', { bubbles: true, cancelable: true });
      retryButton(document.querySelector('p')!).dispatchEvent(event);
      await vi.waitFor(() => expect(translations()).toHaveLength(1));

      expect(hostListener).not.toHaveBeenCalled();
      expect(event.defaultPrevented).toBe(true);
      expect(location.hash).not.toBe('#navigated');
      document.body.removeEventListener('click', hostListener);
    });
  });

  describe('inline errors', () => {
    it.each([
      [
        'HTTP 401',
        () => Promise.resolve(new Response('', { status: 401 })),
        'Invalid OpenRouter API key.',
      ],
      [
        'a rejected fetch',
        () => Promise.reject(new TypeError('Failed to fetch')),
        'Network error.',
      ],
    ])(
      'shows an inline error with Retry on each paragraph after %s',
      async (_, fetchImpl, message) => {
        vi.stubGlobal('fetch', vi.fn(fetchImpl));
        document.body.innerHTML = '<p>Hello.</p><p>World.</p>';
        const { translator } = setup({ translate: realService() });

        await translator.toggle();
        scrollAllIntoView();
        await vi.waitFor(() => expect(errors()).toHaveLength(2));

        for (const paragraph of document.querySelectorAll('p')) {
          const error = paragraph.lastElementChild;
          expect(error).toHaveAttribute(ERROR_ATTRIBUTE);
          expect(error).toHaveTextContent(message);
          expect(error?.querySelector('button')).toHaveTextContent('Retry');
        }
        expect(translations()).toHaveLength(0);
      },
    );

    it('shows an error on a paragraph missing from a successful reply', async () => {
      document.body.innerHTML = '<p>One.</p><p>Two.</p>';
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: '[zh] One.',
      }));
      const { translator } = setup({ translate });

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(errors()).toHaveLength(1));

      expect(translations()).toHaveLength(1);
      const two = document.querySelectorAll('p')[1]!;
      expect(two.lastElementChild).toHaveTextContent('Unexpected response from the model.');
      expect(two.querySelector('button')).toBeEnabled();
    });

    it('never collects or sends its own error elements', async () => {
      document.body.innerHTML = '<p>Hello.</p>';
      const translate = vi.fn(() =>
        Promise.reject(new TranslationFailure({ type: 'rateLimited' })),
      );
      const { translator } = setup({ translate });

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(errors()).toHaveLength(1));
      await new Promise((resolve) => setTimeout(resolve, 0));
      scrollAllIntoView();
      await new Promise((resolve) => setTimeout(resolve, 150));

      expect(currentObserver()?.observed.size).toBe(0);
      expect(translate).toHaveBeenCalledTimes(1);
      expect(errors()[0]).toHaveTextContent('Rate limited by OpenRouter.');
    });

    it('removes every error on restore, leaving the body byte-for-byte', async () => {
      document.body.innerHTML = '<p class="a">Hello <b>bold</b>.</p>\n<li>Item</li>';
      const snapshot = document.body.innerHTML;
      const translate = vi.fn(() =>
        Promise.reject(new TranslationFailure({ type: 'http', status: 503 })),
      );
      const { translator } = setup({ translate });

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(errors()).toHaveLength(2));
      expect(errors()[0]).toHaveTextContent('OpenRouter error (HTTP 503).');

      await translator.toggle();
      expect(document.body.innerHTML).toBe(snapshot);
    });

    it('drops an error that arrives after restore', async () => {
      document.body.innerHTML = '<p>Hello.</p>';
      const snapshot = document.body.innerHTML;
      let fail: (error: unknown) => void = () => {};
      const translate = vi.fn(
        () => new Promise<TranslateResponse>((_resolve, reject) => (fail = reject)),
      );
      const { translator } = setup({ translate });

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translate).toHaveBeenCalled());
      await translator.toggle();
      fail(new TranslationFailure({ type: 'network' }));
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(document.body.innerHTML).toBe(snapshot);
    });
  });

  it('never sends the page head or title as a paragraph', async () => {
    document.head.innerHTML = '<title>Page title</title><meta name="x" content="y">';
    document.body.innerHTML = '<p>Body text.</p>';
    const { translator, translate } = setup();

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translate).toHaveBeenCalled());

    const request = translate.mock.calls[0]?.[0];
    expect(request?.title).toBe('Page title');
    expect(request?.paragraphs.map((p) => p.text)).toEqual(['Body text.']);
    expect(document.title).toBe('Page title');
  });

  it('handles two rapid toggles as translate then restore', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const snapshot = document.body.innerHTML;
    const { translator } = setup();

    const states = await Promise.all([translator.toggle(), translator.toggle()]);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(states).toEqual(['translated', 'original']);
    expect(document.body.innerHTML).toBe(snapshot);
  });

  it('translates again after a restore', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator } = setup();

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    await translator.toggle();
    expect(await translator.toggle()).toBe('translated');
    scrollAllIntoView();

    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(document.querySelector('p')).toHaveTextContent('Hello.[zh] Hello.');
  });
});

describe('translation line breaks', () => {
  it.each(['bilingual', 'translationOnly'] as const)(
    'sends displayed breaks and shows returned breaks unchanged in %s mode, then restores',
    async (displayMode) => {
      document.body.innerHTML = '<p>Title<br><br>Quote.</p>';
      const snapshot = document.body.innerHTML;
      const returned = '標題\n\n第一行\n第二行';
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: returned,
      }));
      const { translator } = setup({ translate, settings: { ...withKey, displayMode } });

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));

      expect(sentTexts(translate)).toEqual(['Title\n\nQuote.']);
      const translation = translations()[0]!;
      expect(translation.textContent).toBe(returned);
      expect(getComputedStyle(translation).whiteSpace).toBe('pre-line');
      expect(translation.children).toHaveLength(0);
      expect(translation).toBe(document.querySelector('p')!.lastChild);
      expect(errors()).toHaveLength(0);
      await settle();
      expect(translate).toHaveBeenCalledTimes(1);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(snapshot);
    },
  );
});

describe('translation layout on every path', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each(['toggle', 'always', 'dynamic', 'hover', 'retry'] as const)(
    'keeps line breaks and applies bilingual spacing live through %s',
    async (path) => {
      const markup =
        '<div data-testid="tweetText" style="white-space: pre-wrap; line-height: 24px">Headline<br>\nQuote.</div>';
      document.body.innerHTML = path === 'dynamic' ? '' : markup;
      const translate = echoService();
      if (path === 'retry') {
        translate.mockRejectedValueOnce(new TranslationFailure({ type: 'network' }));
      }
      const { translator, changeSettings } = setup({
        translate,
        hostname: 'x.com',
        settings: {
          ...withKey,
          siteRules: path === 'always' ? { 'x.com': 'always' } : {},
        },
      });
      await translator.ready;
      if (path === 'hover') {
        movePointer(document.querySelector('div')!, 'shift');
      } else {
        if (path !== 'always') await translator.toggle();
        if (path === 'dynamic') {
          document.body.innerHTML = markup;
          await vi.advanceTimersByTimeAsync(0);
        }
        scrollAllIntoView();
      }
      await vi.advanceTimersByTimeAsync(1000);
      if (path === 'retry') {
        expect(errors()).toHaveLength(1);
        expect(getComputedStyle(errors()[0]!).marginTop).toBe('0px');
        errors()[0]!.querySelector('button')!.click();
        await vi.advanceTimersByTimeAsync(1000);
      }

      expect(sentTexts(translate)).toEqual(
        path === 'retry' ? ['Headline\n\nQuote.', 'Headline\n\nQuote.'] : ['Headline\n\nQuote.'],
      );
      const translation = translations()[0]!;
      expect(translations()).toHaveLength(1);
      expect(translation.textContent).toBe('[zh] Headline\n\nQuote.');
      expect(getComputedStyle(translation).whiteSpace).toBe('pre-line');
      expect(getComputedStyle(translation).marginTop).toBe('24px');

      changeSettings({ displayMode: 'translationOnly' });
      expect(getComputedStyle(translation).marginTop).toBe('0px');
      changeSettings({ displayMode: 'bilingual' });
      expect(getComputedStyle(translation).marginTop).toBe('24px');
      await vi.advanceTimersByTimeAsync(1000);
      expect(translate).toHaveBeenCalledTimes(path === 'retry' ? 2 : 1);
      if (path === 'hover') await translator.toggle();
      await translator.toggle();
      expect(document.body.innerHTML).toBe(markup);
      expect(document.querySelector('[data-bilingual-web-stylesheet]')).toBeNull();
    },
  );
});

describe('display mode', () => {
  const translationOnly: PageSettings = { ...withKey, displayMode: 'translationOnly' };

  it('hides translated originals in translation-only mode and keeps translations visible', async () => {
    document.body.innerHTML = '<p>Hello <em>world</em>.</p><li>Item.</li>';
    const { translator } = setup({ settings: translationOnly });

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));

    const paragraph = document.querySelector('p')!;
    expect(paragraph).toBeVisible();
    expect(paragraph.querySelector('em')).not.toBeVisible();
    for (const child of paragraph.childNodes) {
      if (child instanceof Element && child.hasAttribute(TRANSLATION_ATTRIBUTE)) {
        expect(child).toBeVisible();
      } else if (child instanceof Element) {
        expect(child).not.toBeVisible();
      } else {
        // Bare text is only hidden through a wrapper element.
        expect(child.textContent?.trim()).toBe('');
      }
    }
    expect(paragraph.textContent).toContain('Hello');
    expect(document.querySelector('li')?.firstElementChild).not.toBeVisible();
    for (const translation of translations()) expect(translation).toBeVisible();
  });

  it('translates with body opted out but preserves inner opt-outs in translation-only mode', async () => {
    document.body.setAttribute('translate', 'no');
    document.body.innerHTML = [
      '<p>Open <em>the panel</em>. <span translate="no">GeFeiSites</span></p>',
      '<section translate="no"><p translate="yes">Protected paragraph.</p></section>',
      '<p>Sibling paragraph.</p>',
    ].join('');
    const { translator, translate } = setup({ settings: translationOnly });

    await translator.toggle();
    scrollAllIntoView();

    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    expect(sentTexts(translate)).toEqual(['Open the panel.', 'Sibling paragraph.']);
    expect(document.querySelector('em')).not.toBeVisible();
    expect(document.querySelector('p > span[translate="no"]')).toBeVisible();
    expect(document.querySelector('section p')).toBeVisible();
    for (const translation of translations()) expect(translation).toBeVisible();
  });

  /** Every wrapper the translator added around bare text. */
  const wrappers = () => [...document.querySelectorAll('[data-bilingual-web-original]')];

  /** The root element's attributes as `name=value` strings. */
  const rootAttributes = () =>
    [...document.documentElement.attributes].map((a) => `${a.name}=${a.value}`);

  it('keeps originals visible on paragraphs that are pending, skipped, or failed', async () => {
    document.body.innerHTML = '<p>Pending.</p><p>已經是中文。</p><p>Failed.</p>';
    const translate = vi.fn((request: TranslateRequest) =>
      request.paragraphs.some((p) => p.text === 'Failed.')
        ? Promise.reject(new TranslationFailure({ type: 'network' }))
        : Promise.resolve({}),
    );
    const { translator } = setup({ settings: translationOnly, translate });

    await translator.toggle();
    const [pending, skipped, failed] = [...document.querySelectorAll('p')];
    intersect(skipped!, failed!);
    await vi.waitFor(() => expect(errors()).toHaveLength(1));

    expect(wrappers()).toHaveLength(0);
    for (const paragraph of [pending, skipped, failed]) {
      expect(paragraph!.firstChild?.nodeType).toBe(Node.TEXT_NODE);
    }
    expect(errors()[0]).toBeVisible();
  });

  it('switches live between modes without sending a request', async () => {
    document.body.innerHTML = '<p>Hello <em>world</em>.</p>';
    const { translator, translate, changeSettings } = setup();

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    const em = document.querySelector('em')!;
    expect(em).toBeVisible();

    changeSettings({ displayMode: 'translationOnly' });
    expect(em).not.toBeVisible();
    expect(wrappers()).toHaveLength(2);
    expect(wrappers()[0]).not.toBeVisible();
    expect(translations()[0]).toBeVisible();

    changeSettings({ displayMode: 'bilingual' });
    expect(em).toBeVisible();
    expect(wrappers()).toHaveLength(0);
    expect(translations()[0]).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(translate).toHaveBeenCalledTimes(1);
  });

  it('hides a paragraph translated after switching to translation-only', async () => {
    document.body.innerHTML = '<p>First.</p><p>Later.</p>';
    const { translator, changeSettings } = setup();

    await translator.toggle();
    const [first, later] = [...document.querySelectorAll('p')];
    intersect(first!);
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    changeSettings({ displayMode: 'translationOnly' });
    intersect(later!);
    await vi.waitFor(() => expect(translations()).toHaveLength(2));

    expect(later!.firstElementChild).toHaveAttribute('data-bilingual-web-original');
    expect(later!.firstElementChild).not.toBeVisible();
  });

  it('restores from translation-only byte-for-byte, root attributes included', async () => {
    document.documentElement.setAttribute('lang', 'en');
    document.body.innerHTML =
      '<div>Outer text <p>Inner <a href="/x">link</a> text.</p> tail</div>\n<p>Plain.</p><td>Cell</td>';
    const snapshot = document.body.innerHTML;
    const rootSnapshot = rootAttributes();
    const { translator } = setup({ settings: translationOnly });

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(3));
    expect(wrappers().length).toBeGreaterThan(0);

    await translator.toggle();
    expect(document.body.innerHTML).toBe(snapshot);
    expect(rootAttributes()).toEqual(rootSnapshot);
    expect(document.querySelector('style')).toBeNull();
  });

  it('keeps nested paragraphs visible inside a translated paragraph', async () => {
    document.body.innerHTML = '<div>Outer <p>Inner.</p></div>';
    const { translator } = setup({ settings: translationOnly });

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));

    const inner = document.querySelector('p')!;
    expect(inner).toBeVisible();
    expect(inner.lastElementChild).toBeVisible();
  });

  it('keeps the path to a nested figure visible but hides the enclosing paragraph’s own content', async () => {
    document.body.innerHTML =
      '<li><span>Click:<em>now</em><span><figure><span>dash.example.com</span><div>Mock</div></figure>Tail</span><code>Keep code</code></span></li>';
    const original = document.body.innerHTML;
    const outer = document.querySelector('li > span')!;
    const inner = outer.querySelector('span')!;
    const click = outer.firstChild!;
    const tail = inner.lastChild!;
    const { translator, changeSettings } = setup({ settings: translationOnly });

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(3));

    for (const element of [
      outer,
      inner,
      inner.querySelector('figure'),
      outer.querySelector('code'),
      ...translations(),
    ]) {
      expect(element).toBeVisible();
    }
    for (const element of [click.parentElement, tail.parentElement, outer.querySelector('em')]) {
      expect(element).not.toBeVisible();
    }

    changeSettings({ displayMode: 'bilingual' });
    expect(click.parentElement).toBe(outer);
    expect(tail.parentElement).toBe(inner);
    expect(outer.querySelector('em')).toBeVisible();
    changeSettings({ displayMode: 'translationOnly' });
    expect(click.parentElement).not.toBeVisible();
    expect(tail.parentElement).not.toBeVisible();

    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it('reveals an inline path when a structural paragraph is inserted there after translation', async () => {
    document.body.innerHTML = '<li><span>Click:</span></li>';
    const inline = document.querySelector('li > span')!;
    const click = inline.firstChild!;
    const { translator } = setup({ settings: translationOnly });
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(inline).not.toBeVisible();

    inline.insertAdjacentHTML('beforeend', '<figure>New figure</figure>');
    const figure = inline.querySelector('figure')!;
    await vi.waitFor(() => expect(figure).toBeVisible());
    expect(click.parentElement).not.toBeVisible();

    scrollAllIntoView();
    await vi.waitFor(() => expect(figure.lastElementChild).toHaveTextContent('[zh] New figure'));
    expect(figure.lastElementChild).toBeVisible();
    inline.after(figure);
    await vi.waitFor(() => expect(inline).not.toBeVisible());
    expect(figure.lastElementChild).toBeVisible();

    await translator.toggle();
    expect(document.body.innerHTML).toBe('<li><span>Click:</span><figure>New figure</figure></li>');
  });

  it('preserves a nested list even when its contents do not need a translation', async () => {
    document.body.innerHTML =
      '<ul><li>Open:<ul><li><img alt="Settings shortcut" src="settings.png"></li></ul></li></ul>';
    const nestedList = document.querySelector('li > ul')!;
    const image = nestedList.querySelector('img')!;
    const open = nestedList.previousSibling!;
    const { translator } = setup({ settings: translationOnly });

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));

    expect(nestedList).toBeVisible();
    expect(image).toBeVisible();
    expect(open.parentElement).not.toBeVisible();
  });

  it('still hides an X unit’s entire original despite structural containers in its markup', async () => {
    document.body.innerHTML =
      '<article><div data-testid="tweetText">Click: <span><figure>Mock</figure></span></div></article>';
    const original = document.body.innerHTML;
    const { translator, translate } = setup({ hostname: 'x.com', settings: translationOnly });

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));

    expect(sentTexts(translate)).toEqual(['Click: Mock']);
    expect(document.querySelector('figure')).not.toBeVisible();
    expect(translations()[0]).toBeVisible();
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it.each([
    ['bilingual', false],
    ['translationOnly', false],
    ['bilingual', true],
    ['translationOnly', true],
  ] as const)(
    'shows and exactly restores the step and figure examples from %s (switch mode: %s)',
    async (displayMode, switchMode) => {
      document.body.innerHTML =
        '<div>Progress<details><summary>Step 1</summary><div>Body</div></details></div>' +
        '<li>Click:<figure><span>dash.example.com</span><div>Mock</div></figure></li>';
      const original = document.body.innerHTML;
      const progress = document.body.firstElementChild!.firstChild!;
      const click = document.querySelector('li')!.firstChild!;
      const details = document.querySelector('details')!;
      const figure = document.querySelector('figure')!;
      const { translator, changeSettings } = setup({ settings: { ...withKey, displayMode } });

      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(6));
      if (switchMode)
        changeSettings({
          displayMode: displayMode === 'bilingual' ? 'translationOnly' : 'bilingual',
        });

      expect(details.querySelector('summary')!.lastElementChild).toBeVisible();
      details.open = true;
      expect(details).toBeVisible();
      expect(figure).toBeVisible();
      const expected = [
        ['body > div', '[zh] Progress'],
        ['summary', '[zh] Step 1'],
        ['details > div', '[zh] Body'],
        ['li', '[zh] Click:'],
        ['figure', '[zh] dash.example.com'],
        ['figure > div', '[zh] Mock'],
      ] as const;
      for (const [selector, text] of expected) {
        const translation = document.querySelector(selector)!.lastElementChild;
        expect(translation).toHaveTextContent(text);
        expect(translation).toBeVisible();
      }
      details.open = false;

      const originalsVisible = (displayMode === 'bilingual') !== switchMode;
      for (const text of [progress, click]) {
        if (originalsVisible) expect(text.parentElement).toBeVisible();
        else expect(text.parentElement).not.toBeVisible();
      }
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it('only saves a mode change while the page shows the original', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const snapshot = document.body.innerHTML;
    const rootSnapshot = rootAttributes();
    const { changeSettings } = setup();

    changeSettings({ displayMode: 'translationOnly' });

    expect(document.body.innerHTML).toBe(snapshot);
    expect(rootAttributes()).toEqual(rootSnapshot);
  });

  it('does not collect its own wrappers as new paragraphs', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate, changeSettings } = setup();

    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    changeSettings({ displayMode: 'translationOnly' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    changeSettings({ displayMode: 'bilingual' });
    await new Promise((resolve) => setTimeout(resolve, 0));
    scrollAllIntoView();
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(currentObserver()?.observed.size).toBe(0);
    expect(translate).toHaveBeenCalledTimes(1);
  });
});

describe('translation style', () => {
  const STYLE_ATTRIBUTE = 'data-bilingual-web-translation-style';

  async function translateOne(settings: PageSettings = withKey) {
    document.body.innerHTML = '<p>Hello.</p>';
    const result = setup({ settings });
    await result.translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    return result;
  }

  const GREY = 'rgb(128, 128, 128)';

  it.each(['bilingual', 'translationOnly'] as const)(
    'keeps link colors while only non-link text turns grey in %s mode',
    async (displayMode) => {
      document.body.innerHTML = `<article>${asusPost}</article>`;
      const original = document.body.innerHTML;
      const colors = [...document.querySelectorAll('a')].map(
        (link) => getComputedStyle(link).color,
      );
      const { translator } = setup({
        hostname: 'x.com',
        settings: { ...withKey, displayMode, translationStyle: 'grey' },
      });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      const translation = translations()[0]!;
      expect(getComputedStyle(translation).color).toBe(GREY);
      expect(
        [...translation.querySelectorAll('a')].map((link) => getComputedStyle(link).color),
      ).toEqual(colors);
      for (const link of translation.querySelectorAll('a'))
        expect(getComputedStyle(link).color).not.toBe(GREY);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it.each(['bilingual', 'translationOnly'] as const)(
    'keeps original link colors with dashed underline in %s mode',
    async (displayMode) => {
      document.head.insertAdjacentHTML(
        'beforeend',
        '<style>p > a { color: rgb(60, 100, 140); }</style>',
      );
      document.body.innerHTML =
        '<p>Read <a href="/report">the report</a> at <a href="https://example.com">https://example.com</a>.</p>';
      const original = document.body.innerHTML;
      const colors = [...document.querySelectorAll('a')].map(
        (link) => getComputedStyle(link).color,
      );
      const { translator, changeSettings } = setup({
        settings: { ...withKey, displayMode, translationStyle: 'dashedUnderline' },
      });
      await translator.toggle();
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      const translation = translations()[0]!;
      expect(getComputedStyle(translation).textDecorationLine).toBe('underline');
      expect(getComputedStyle(translation).textDecorationStyle).toBe('dashed');
      expect(
        [...translation.querySelectorAll('a')].map((link) => getComputedStyle(link).color),
      ).toEqual(colors);
      changeSettings({ translationStyle: 'grey' });
      expect(getComputedStyle(translation).color).toBe(GREY);
      expect(
        [...translation.querySelectorAll('a')].map((link) => getComputedStyle(link).color),
      ).toEqual(colors);
      changeSettings({ translationStyle: 'dashedUnderline' });
      expect(getComputedStyle(translation).textDecorationStyle).toBe('dashed');
      expect(
        [...translation.querySelectorAll('a')].map((link) => getComputedStyle(link).color),
      ).toEqual(colors);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it.each([
    ['none', { grey: false, dashed: false }],
    ['grey', { grey: true, dashed: false }],
    ['dashedUnderline', { grey: false, dashed: true }],
  ] as const)('gives translations the %s look', async (style, expected) => {
    await translateOne({ ...withKey, translationStyle: style });

    expect(document.documentElement.getAttribute(STYLE_ATTRIBUTE)).toBe(style);
    const computed = getComputedStyle(translations()[0]!);
    expect(computed.color === GREY).toBe(expected.grey);
    expect(computed.textDecorationStyle === 'dashed').toBe(expected.dashed);
    expect(computed.textDecorationLine === 'underline').toBe(expected.dashed);
  });

  it('restyles live without a request, in translation-only mode too', async () => {
    const { translate, changeSettings } = await translateOne({
      ...withKey,
      displayMode: 'translationOnly',
    });

    changeSettings({ translationStyle: 'grey' });
    expect(document.documentElement.getAttribute(STYLE_ATTRIBUTE)).toBe('grey');
    expect(getComputedStyle(translations()[0]!).color).toBe(GREY);
    expect(translations()[0]).toBeVisible();

    changeSettings({ translationStyle: 'dashedUnderline' });
    expect(getComputedStyle(translations()[0]!).textDecorationStyle).toBe('dashed');
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(translate).toHaveBeenCalledTimes(1);
  });

  it('removes the style attribute and stylesheet on restore', async () => {
    const { translator } = await translateOne({ ...withKey, translationStyle: 'grey' });

    await translator.toggle();

    expect(document.documentElement.attributes).toHaveLength(0);
    expect(document.body.innerHTML).toBe('<p>Hello.</p>');
    expect(document.querySelector('style')).toBeNull();
  });
});

type Modifier = 'shift' | 'alt' | 'ctrl';

const MODIFIER_KEYS: Record<Modifier, string> = { shift: 'Shift', alt: 'Alt', ctrl: 'Control' };

/** Moves the pointer over `element` with `modifier` held (or none). */
function movePointer(element: Element, modifier?: Modifier) {
  element.dispatchEvent(
    new MouseEvent('mousemove', {
      bubbles: true,
      shiftKey: modifier === 'shift',
      altKey: modifier === 'alt',
      ctrlKey: modifier === 'ctrl',
    }),
  );
}

/** Presses `modifier` down while the pointer stays where it is. */
function pressModifier(modifier: Modifier) {
  document.dispatchEvent(
    new KeyboardEvent('keydown', {
      bubbles: true,
      key: MODIFIER_KEYS[modifier],
      shiftKey: modifier === 'shift',
      altKey: modifier === 'alt',
      ctrlKey: modifier === 'ctrl',
    }),
  );
}

function sentTexts(translate: Mock<(request: TranslateRequest) => Promise<TranslateResponse>>) {
  return translate.mock.calls.flatMap(([r]) => r.paragraphs.map((p) => p.text));
}

/** Long enough for the 100 ms debounce to flush and the stub service to answer. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 150));

describe('hover translation', () => {
  it('translates only the step summary when hovering its inline text', async () => {
    document.body.innerHTML =
      '<div>Progress<details><summary><em>Step 1</em></summary><div>Body</div></details></div>';
    const { translator, translate } = setup();
    await translator.ready;

    movePointer(document.querySelector('summary em')!, 'shift');

    await vi.waitFor(() =>
      expect(document.querySelector('summary')!.lastElementChild).toHaveTextContent('[zh] Step 1'),
    );
    expect(sentTexts(translate)).toEqual(['Step 1']);
  });

  it('sends displayed newlines from a hovered pre-wrap paragraph', async () => {
    document.body.innerHTML =
      '<div style="white-space: pre-wrap">Headline\n\nA <em>quote.</em></div>';
    const snapshot = document.body.innerHTML;
    const { translator, translate } = setup({ hostname: 'x.com' });
    await translator.ready;

    movePointer(document.querySelector('em')!, 'shift');
    await vi.waitFor(() => expect(translations()).toHaveLength(1));

    expect(sentTexts(translate)).toEqual(['Headline\n\nA quote.']);
    expect(translations()[0]!.textContent).toBe('[zh] Headline\n\nA quote.');
    expect(getComputedStyle(translations()[0]!).whiteSpace).toBe('pre-line');
    await translator.toggle();
    await translator.toggle();
    expect(document.body.innerHTML).toBe(snapshot);
  });

  it('translates only the paragraph under the pointer while Shift is held', async () => {
    document.body.innerHTML = '<p>First.</p><p>Second.</p><p>Third.</p>';
    const { translator, translate } = setup();
    await translator.ready;

    const second = document.querySelectorAll('p')[1]!;
    movePointer(second);
    pressModifier('shift');
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    await settle();

    expect(sentTexts(translate)).toEqual(['Second.']);
    expect(second.lastElementChild).toHaveAttribute(TRANSLATION_ATTRIBUTE);
    expect(second.lastElementChild).toHaveTextContent('[zh] Second.');
  });

  it.each(['html', 'body'])('translates the hovered paragraph when %s opts out', async (tag) => {
    document.querySelector(tag)!.setAttribute('translate', 'no');
    document.body.innerHTML = '<p>First.</p><p>Hovered.</p>';
    const { translator, translate } = setup();
    await translator.ready;

    const hovered = document.querySelector('p:last-child')!;
    movePointer(hovered, 'shift');

    await vi.waitFor(() => expect(hovered.lastElementChild).toHaveTextContent('[zh] Hovered.'));
    expect(sentTexts(translate)).toEqual(['Hovered.']);
  });

  it.each(['html', 'body'])(
    'blocks page and hover translation when %s has .notranslate',
    async (tag) => {
      const root = document.querySelector(tag)!;
      root.setAttribute('translate', 'no');
      root.classList.add('notranslate');
      document.body.innerHTML = '<p>Protected paragraph.</p>';
      const { translator, translate } = setup();
      await translator.ready;

      movePointer(document.querySelector('p')!, 'shift');
      await settle();
      await translator.toggle();
      scrollAllIntoView();
      await settle();

      expect(translate).not.toHaveBeenCalled();
      expect(translations()).toHaveLength(0);
    },
  );

  it.each(['alt', 'ctrl'] as const)(
    'follows a modifier changed to %s: Shift stops and the new key starts',
    async (modifier) => {
      document.body.innerHTML = '<p>Hello.</p>';
      const { translator, translate, changeSettings } = setup();
      await translator.ready;
      changeSettings({ hoverModifier: modifier });

      const paragraph = document.querySelector('p')!;
      movePointer(paragraph, 'shift');
      pressModifier('shift');
      await settle();
      expect(translate).not.toHaveBeenCalled();

      movePointer(paragraph, modifier);
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(sentTexts(translate)).toEqual(['Hello.']);
    },
  );

  it('reads the saved modifier when the content script starts', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate } = setup({ settings: { ...withKey, hoverModifier: 'alt' } });
    await translator.ready;

    const paragraph = document.querySelector('p')!;
    movePointer(paragraph, 'shift');
    await settle();
    expect(translate).not.toHaveBeenCalled();
    movePointer(paragraph);
    pressModifier('alt');
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
  });

  it('sends nothing while hover translation is off, and starts when it is turned on', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate, changeSettings } = setup({
      settings: { ...withKey, hoverEnabled: false },
    });
    await translator.ready;

    const paragraph = document.querySelector('p')!;
    movePointer(paragraph, 'shift');
    pressModifier('shift');
    await settle();
    expect(translate).not.toHaveBeenCalled();

    changeSettings({ hoverEnabled: true });
    movePointer(paragraph, 'shift');
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
  });

  it('sends a paragraph once however often the modifier fires over it', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate } = setup();
    await translator.ready;

    const paragraph = document.querySelector('p')!;
    movePointer(paragraph, 'shift');
    movePointer(paragraph, 'shift');
    pressModifier('shift');
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    movePointer(paragraph, 'shift');
    pressModifier('shift');
    await settle();

    expect(translate).toHaveBeenCalledTimes(1);
    expect(translations()).toHaveLength(1);
  });

  it('does not re-send a paragraph the page toggle already translated', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate } = setup();
    await translator.toggle();
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(1));

    movePointer(document.querySelector('p')!, 'shift');
    await settle();

    expect(translate).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['inline code', '<p>Text <code id="t">x = 1</code></p>'],
    ['a pre block', '<pre id="t">Some code.</pre>'],
    ['an input', '<p>Name <input id="t"></p>'],
    ['contenteditable', '<div contenteditable id="t">Editable text.</div>'],
    ['.notranslate', '<p class="notranslate" id="t">Brand.</p>'],
  ])('sends nothing over %s', async (_name, html) => {
    document.body.innerHTML = html;
    const { translator, translate } = setup();
    await translator.ready;

    movePointer(document.getElementById('t')!, 'shift');
    await settle();

    expect(translate).not.toHaveBeenCalled();
  });

  it("sends nothing over the extension's own translation or error", async () => {
    document.body.innerHTML = '<p>Hello.</p><p>World.</p>';
    const translate = vi.fn(async (request: TranslateRequest) => {
      if (request.paragraphs.some((p) => p.text === 'World.')) {
        throw new TranslationFailure({ type: 'network' });
      }
      return Object.fromEntries(request.paragraphs.map((p) => [p.id, `[zh] ${p.text}`]));
    });
    const { translator } = setup({ translate });
    await translator.ready;
    const [hello, world] = [...document.querySelectorAll('p')];
    movePointer(hello!, 'shift');
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    movePointer(world!, 'shift');
    await vi.waitFor(() => expect(errors()).toHaveLength(1));
    translate.mockClear();

    movePointer(translations()[0]!, 'shift');
    movePointer(errors()[0]!.firstElementChild!, 'shift');
    await settle();

    expect(translate).not.toHaveBeenCalled();
  });

  it('sends nothing over a paragraph already in the target language', async () => {
    document.body.innerHTML = '<p>這是中文段落。</p>';
    const { translator, translate } = setup();
    await translator.ready;

    movePointer(document.querySelector('p')!, 'shift');
    await settle();

    expect(translate).not.toHaveBeenCalled();
  });

  it('sends nothing without an API key', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate } = setup({ settings: DEFAULT_SETTINGS });
    await translator.ready;

    movePointer(document.querySelector('p')!, 'shift');
    await settle();

    expect(translate).not.toHaveBeenCalled();
    expect(document.body.innerHTML).toBe('<p>Hello.</p>');
  });

  it.each([
    ['an input', '<input id="field">'],
    ['a textarea', '<textarea id="field"></textarea>'],
    ['a contenteditable element', '<div contenteditable id="field">Draft</div>'],
  ])('ignores the modifier pressed while typing in %s', async (_name, field) => {
    document.body.innerHTML = `<p>Hello.</p>${field}`;
    const { translator, translate } = setup();
    await translator.ready;

    movePointer(document.querySelector('p')!);
    document
      .getElementById('field')!
      .dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Shift', shiftKey: true }));
    await settle();

    expect(translate).not.toHaveBeenCalled();
  });

  it('forgets the paragraph under the pointer once the pointer leaves the page', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate } = setup();
    await translator.ready;

    const paragraph = document.querySelector('p')!;
    movePointer(paragraph);
    paragraph.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: null }));
    pressModifier('shift');
    await settle();

    expect(translate).not.toHaveBeenCalled();
  });

  it('forgets the paragraph under the pointer when the page scrolls', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate } = setup();
    await translator.ready;

    movePointer(document.querySelector('p')!);
    document.dispatchEvent(new Event('scroll'));
    pressModifier('shift');
    await settle();

    expect(translate).not.toHaveBeenCalled();
  });

  it('translates the paragraph containing an inline element under the pointer', async () => {
    document.body.innerHTML = '<ul><li>Item <em>one</em>.</li><li>Item two.</li></ul>';
    const { translator, translate } = setup();
    await translator.ready;

    movePointer(document.querySelector('em')!, 'shift');
    await vi.waitFor(() => expect(translations()).toHaveLength(1));

    expect(sentTexts(translate)).toEqual(['Item one.']);
  });

  describe('with the page display', () => {
    const MODE = 'data-bilingual-web-mode';
    const STYLE = 'data-bilingual-web-translation-style';
    const rootAttributes = () =>
      [...document.documentElement.attributes].map((a) => `${a.name}=${a.value}`);

    it('renders a hover translation in the current mode and style', async () => {
      document.body.innerHTML = '<p>Hello <em>there</em>.</p>';
      const { translator } = setup({
        settings: { ...withKey, displayMode: 'translationOnly', translationStyle: 'grey' },
      });
      await translator.ready;

      const paragraph = document.querySelector('p')!;
      movePointer(paragraph, 'shift');
      await vi.waitFor(() => expect(translations()).toHaveLength(1));

      expect(document.documentElement.getAttribute(MODE)).toBe('translationOnly');
      expect(document.documentElement.getAttribute(STYLE)).toBe('grey');
      expect(paragraph.querySelector('em')).not.toBeVisible();
      expect(translations()[0]).toBeVisible();
      expect(getComputedStyle(translations()[0]!).color).toBe('rgb(128, 128, 128)');
    });

    it('applies a mode or style change live to hover translations while the page is original', async () => {
      document.body.innerHTML = '<p>Hello <em>there</em>.</p>';
      const { translator, translate, changeSettings } = setup();
      await translator.ready;
      const paragraph = document.querySelector('p')!;
      movePointer(paragraph, 'shift');
      await vi.waitFor(() => expect(translations()).toHaveLength(1));

      changeSettings({ displayMode: 'translationOnly', translationStyle: 'dashedUnderline' });

      expect(translator.getState()).toBe('original');
      expect(document.documentElement.getAttribute(MODE)).toBe('translationOnly');
      expect(document.documentElement.getAttribute(STYLE)).toBe('dashedUnderline');
      expect(paragraph.querySelector('em')).not.toBeVisible();
      expect(translate).toHaveBeenCalledTimes(1);
    });

    it('shows an inline error on a failed hover request, with a working Retry', async () => {
      document.body.innerHTML = '<p>Hello.</p>';
      const translate = vi
        .fn<(request: TranslateRequest) => Promise<TranslateResponse>>()
        .mockRejectedValueOnce(new TranslationFailure({ type: 'rateLimited' }))
        .mockImplementation(async (request) =>
          Object.fromEntries(request.paragraphs.map((p) => [p.id, `[zh] ${p.text}`])),
        );
      const { translator } = setup({ translate });
      await translator.ready;

      movePointer(document.querySelector('p')!, 'shift');
      await vi.waitFor(() => expect(errors()).toHaveLength(1));
      expect(errors()[0]).toHaveTextContent('Rate limited by OpenRouter.');

      errors()[0]!.querySelector('button')!.click();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(errors()).toHaveLength(0);
      expect(translate).toHaveBeenCalledTimes(2);
    });

    it('leaves the page original, and the toggle translates the rest then restores everything', async () => {
      document.body.innerHTML = '<h1>Title.</h1><p>Hovered.</p><p>Other.</p>';
      document.documentElement.setAttribute('lang', 'en');
      const body = document.body.innerHTML;
      const root = rootAttributes();
      const { translator, translate } = setup({
        settings: { ...withKey, displayMode: 'translationOnly' },
      });
      await translator.ready;

      movePointer(document.querySelectorAll('p')[0]!, 'shift');
      await vi.waitFor(() => expect(translations()).toHaveLength(1));
      expect(translator.getState()).toBe('original');

      expect(await translator.toggle()).toBe('translated');
      scrollAllIntoView();
      await vi.waitFor(() => expect(translations()).toHaveLength(3));
      expect(sentTexts(translate).sort()).toEqual(['Hovered.', 'Other.', 'Title.']);

      expect(await translator.toggle()).toBe('original');
      expect(document.body.innerHTML).toBe(body);
      expect(rootAttributes()).toEqual(root);
      expect(document.querySelector('[data-bilingual-web-stylesheet]')).toBeNull();
    });

    it('restores hover translations with the toggle once the API key is removed', async () => {
      document.body.innerHTML = '<p>Hello.</p><p>Other.</p>';
      const body = document.body.innerHTML;
      const root = rootAttributes();
      const { translator, translate, changeSettings } = setup();
      await translator.ready;
      movePointer(document.querySelector('p')!, 'shift');
      await vi.waitFor(() => expect(translations()).toHaveLength(1));

      changeSettings({ hasApiKey: false });
      expect(await translator.toggle()).toBe('original');
      scrollAllIntoView();
      await settle();

      expect(document.body.innerHTML).toBe(body);
      expect(rootAttributes()).toEqual(root);
      expect(translate).toHaveBeenCalledTimes(1);
    });

    it('inserts nothing when a hover result arrives after restore', async () => {
      document.body.innerHTML = '<p>Slow.</p><p>Other.</p>';
      const body = document.body.innerHTML;
      let answer: (response: TranslateResponse) => void = () => {};
      const translate = vi
        .fn<(request: TranslateRequest) => Promise<TranslateResponse>>()
        .mockImplementation(
          (request) =>
            new Promise((resolve) => {
              answer = () => resolve({ [request.paragraphs[0]!.id]: '[zh] Slow.' });
            }),
        );
      const { translator } = setup({ translate });
      await translator.ready;

      movePointer(document.querySelectorAll('p')[0]!, 'shift');
      await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
      await translator.toggle();
      await translator.toggle();
      answer({});
      await settle();

      expect(translations()).toHaveLength(0);
      expect(document.body.innerHTML).toBe(body);
    });
  });
});

describe('identical translations', () => {
  it.each(['Uncle Bob Martin', 'Uncle\n\nBob Martin'])(
    'hides a translation returned as %j when only line breaks differ',
    async (returned) => {
      document.body.innerHTML = '<p>Uncle<br>Bob Martin</p>';
      const snapshot = document.body.innerHTML;
      const translate = vi.fn(async (request: TranslateRequest) => ({
        [request.paragraphs[0]!.id]: returned,
      }));
      const { translator } = setup({
        translate,
        settings: { ...withKey, displayMode: 'translationOnly' },
      });

      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(1000);

      expect(sentTexts(translate)).toEqual(['Uncle\nBob Martin']);
      expect(translations()).toHaveLength(0);
      expect(errors()).toHaveLength(0);
      expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();
      expect(document.querySelector('[data-bilingual-web-translated]')).toBeNull();
      expect(document.body.innerHTML).toBe(snapshot);
      expect(translate).toHaveBeenCalledTimes(1);
      await translator.toggle();
    },
  );

  it.each(['uncle Bob Martin', 'Uncle Bob Martin.'])('shows a changed result: %s', async (text) => {
    document.body.innerHTML = '<p>Uncle Bob Martin</p>';
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: text,
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(300);

    expect(translations()).toHaveLength(1);
    expect(translations()[0]!.textContent).toBe(text);
    expect(document.querySelector('p')).toHaveAttribute('data-bilingual-web-translated');
    expect(errors()).toHaveLength(0);
    await translator.toggle();
  });

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('does not resend an unchanged paragraph on viewport or hover until restore', async () => {
    document.body.innerHTML = '<p>Uncle Bob Martin</p>';
    const paragraph = document.querySelector('p')!;
    const translate = vi.fn(async (request: TranslateRequest) =>
      Object.fromEntries(request.paragraphs.map(({ id, text }) => [id, text])),
    );
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);
    expect(translate).toHaveBeenCalledTimes(1);
    expect(translations()).toHaveLength(0);

    currentObserver()!.report([paragraph], false);
    currentObserver()!.report([paragraph]);
    movePointer(paragraph, 'shift');
    await vi.advanceTimersByTimeAsync(1000);
    expect(translate).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();

    await translator.toggle();
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);
    expect(translate).toHaveBeenCalledTimes(2);
    expect(translations()).toHaveLength(0);
    await translator.toggle();
  });

  it('removes a visible spinner when a slow result is unchanged', async () => {
    document.body.innerHTML = '<p>Uncle <em>Bob</em> Martin</p>';
    const original = document.body.innerHTML;
    const translate = vi.fn(
      (request: TranslateRequest) =>
        new Promise<TranslateResponse>((resolve) => {
          setTimeout(() => resolve({ [request.paragraphs[0]!.id]: 'Uncle Bob Martin' }), 1000);
        }),
    );
    const { translator } = setup({
      translate,
      settings: { ...withKey, displayMode: 'translationOnly' },
    });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(300);
    expect(document.querySelector('[data-bilingual-web-pending]')).not.toBeNull();

    await vi.advanceTimersByTimeAsync(800);
    expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();
    expect(translations()).toHaveLength(0);
    expect(errors()).toHaveLength(0);
    expect(document.querySelector('p')).not.toHaveAttribute('data-bilingual-web-translated');
    expect(document.querySelector('em')).toBeVisible();
    expect(document.body.innerHTML).toBe(original);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it.each([0, 400])(
    'clears a Retry error or spinner on an unchanged result after %i ms',
    async (delay) => {
      document.body.innerHTML = '<p>Uncle Bob Martin</p>';
      const original = document.body.innerHTML;
      const translate = vi
        .fn<(request: TranslateRequest) => Promise<TranslateResponse>>()
        .mockRejectedValueOnce(new TranslationFailure({ type: 'network' }))
        .mockImplementation(
          (request) =>
            new Promise((resolve) => {
              setTimeout(() => resolve({ [request.paragraphs[0]!.id]: 'Uncle Bob Martin' }), delay);
            }),
        );
      const { translator } = setup({
        translate,
        settings: { ...withKey, displayMode: 'translationOnly' },
      });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      expect(errors()).toHaveLength(1);
      errors()[0]!.querySelector('button')!.click();
      await vi.advanceTimersByTimeAsync(300);
      expect(document.querySelector('[data-bilingual-web-pending]') !== null).toBe(delay === 400);
      await vi.advanceTimersByTimeAsync(300);

      expect(errors()).toHaveLength(0);
      expect(translations()).toHaveLength(0);
      expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();
      expect(document.querySelector('p')).not.toHaveAttribute('data-bilingual-web-translated');
      expect(document.body.innerHTML).toBe(original);
      movePointer(document.querySelector('p')!, 'shift');
      await vi.advanceTimersByTimeAsync(1000);
      expect(translate).toHaveBeenCalledTimes(2);
      await translator.toggle();
      expect(document.body.innerHTML).toBe(original);
    },
  );

  it.each([
    ['example.com', 'hover'],
    ['x.com', 'hover'],
    ['example.com', 'always'],
    ['x.com', 'always'],
    ['example.com', 'dynamic'],
    ['x.com', 'dynamic'],
  ] as const)('handles unchanged results on %s via %s', async (hostname, path) => {
    const markup = '<div data-testid="tweetText">Uncle <em>Bob</em> Martin</div>';
    document.body.innerHTML = path === 'dynamic' ? '' : markup;
    const translate = vi.fn(async (request: TranslateRequest) =>
      Object.fromEntries(request.paragraphs.map(({ id, text }) => [id, text])),
    );
    const { translator } = setup({
      translate,
      hostname,
      settings: {
        ...withKey,
        displayMode: 'translationOnly',
        siteRules: path === 'always' ? { [hostname]: 'always' } : {},
      },
    });
    await translator.ready;
    if (path === 'hover') {
      movePointer(document.querySelector('em')!, 'shift');
    } else {
      if (path === 'dynamic') {
        await translator.toggle();
        document.body.innerHTML = markup;
        await Promise.resolve();
      }
      scrollAllIntoView();
    }
    await vi.advanceTimersByTimeAsync(1000);

    expect(translate).toHaveBeenCalledTimes(1);
    expect(document.body.innerHTML).toBe(markup);
    expect(translations()).toHaveLength(0);
    expect(errors()).toHaveLength(0);
    expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();
    if (path === 'hover') {
      expect(translator.getState()).toBe('original');
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(1000);
      expect(translate).toHaveBeenCalledTimes(1);
    }
    await translator.toggle();
    expect(document.body.innerHTML).toBe(markup);
  });

  it('treats surrounding and repeated whitespace as unchanged', async () => {
    document.body.innerHTML = '<p>  Uncle\n <em>Bob</em>   Martin  </p>';
    const original = document.body.innerHTML;
    const translate = vi.fn(async (request: TranslateRequest) => ({
      [request.paragraphs[0]!.id]: '\t Uncle\u00a0\u00a0Bob\n Martin  \r\n',
    }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(300);

    expect(translate.mock.calls[0]![0].paragraphs[0]!.text).toBe('Uncle Bob Martin');
    expect(translations()).toHaveLength(0);
    expect(errors()).toHaveLength(0);
    expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();
    expect(document.body.innerHTML).toBe(original);
    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });

  it('leaves an unchanged paragraph visible without a translation, error, or later spinner', async () => {
    document.body.innerHTML = '<p>Uncle <em>Bob</em> Martin</p>';
    const original = document.body.innerHTML;
    const translate = vi.fn(async (request: TranslateRequest) =>
      Object.fromEntries(request.paragraphs.map(({ id, text }) => [id, text])),
    );
    const { translator } = setup({
      translate,
      settings: { ...withKey, displayMode: 'translationOnly' },
    });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);

    expect(translate).toHaveBeenCalledTimes(1);
    expect(translations()).toHaveLength(0);
    expect(errors()).toHaveLength(0);
    const paragraph = document.querySelector('p')!;
    expect(paragraph).not.toHaveAttribute('data-bilingual-web-translated');
    expect(paragraph.querySelector('[data-bilingual-web-original]')).toBeNull();
    expect(paragraph.querySelector('em')).toBeVisible();
    expect(document.body.innerHTML).toBe(original);
    await vi.advanceTimersByTimeAsync(1000);
    expect(document.querySelector('[data-bilingual-web-pending]')).toBeNull();

    await translator.toggle();
    expect(document.body.innerHTML).toBe(original);
  });
});

describe('pending spinner', () => {
  const pending = () => [...document.querySelectorAll('[data-bilingual-web-pending]')];

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('keeps the original visible in translation-only mode until the spinner is replaced', async () => {
    document.body.innerHTML = '<p>Hello <em>there</em>.</p>';
    const translate = vi.fn(
      (request: TranslateRequest) =>
        new Promise<TranslateResponse>((resolve) => {
          setTimeout(() => resolve({ [request.paragraphs[0]!.id]: 'Translated.' }), 1000);
        }),
    );
    const { translator } = setup({
      translate,
      settings: { ...withKey, displayMode: 'translationOnly' },
    });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(300);

    const paragraph = document.querySelector('p')!;
    expect(pending()).toHaveLength(1);
    expect(paragraph).not.toHaveAttribute('data-bilingual-web-translated');
    expect(paragraph.querySelector('[data-bilingual-web-original]')).toBeNull();
    expect(paragraph.firstChild!.nodeType).toBe(Node.TEXT_NODE);
    expect(paragraph.querySelector('em')).toBeVisible();
    expect(getComputedStyle(paragraph).display).not.toBe('none');

    await vi.advanceTimersByTimeAsync(800);
    expect(paragraph.querySelector('em')).not.toBeVisible();
    expect(translations()[0]).toBeVisible();
    await translator.toggle();
  });

  it('never queues new paragraphs or requests from inserting a spinner', async () => {
    document.body.innerHTML = '<p>Only source.</p>';
    const translate = vi.fn(() => new Promise<TranslateResponse>(() => {}));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(300);

    expect(pending()).toHaveLength(1);
    expect(currentObserver()!.observed.size).toBe(0);
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(1000);
    expect(translate).toHaveBeenCalledTimes(1);
    expect(sentTexts(translate)).toEqual(['Only source.']);
    await translator.toggle();
  });

  it('restores visible spinners and unexpired timers byte-for-byte and drops late answers', async () => {
    document.documentElement.setAttribute('lang', 'en');
    document.body.innerHTML = '<p>First <em>text</em>.</p>\n<p>Later.</p>';
    const body = document.body.innerHTML;
    const root = document.documentElement.outerHTML.split('>')[0];
    const translate = vi.fn(
      (request: TranslateRequest) =>
        new Promise<TranslateResponse>((resolve) => {
          setTimeout(
            () => resolve(Object.fromEntries(request.paragraphs.map((p) => [p.id, 'Late.']))),
            1000,
          );
        }),
    );
    const { translator } = setup({
      translate,
      settings: { ...withKey, displayMode: 'translationOnly' },
    });
    await translator.toggle();
    const [first, later] = [...document.querySelectorAll('p')];
    intersect(first!);
    await vi.advanceTimersByTimeAsync(150);
    intersect(later!);
    await vi.advanceTimersByTimeAsync(150);
    expect(pending()).toHaveLength(1);

    await translator.toggle();
    expect(document.body.innerHTML).toBe(body);
    expect(document.documentElement.outerHTML.split('>')[0]).toBe(root);
    expect(document.querySelector('[data-bilingual-web-stylesheet]')).toBeNull();
    await vi.advanceTimersByTimeAsync(2000);
    expect(document.body.innerHTML).toBe(body);
    expect(document.documentElement.outerHTML.split('>')[0]).toBe(root);
  });

  it.each(['hover', 'always', 'dynamic'] as const)(
    'shows the same styled spinner for %s translation',
    async (path) => {
      document.body.innerHTML = path === 'dynamic' ? '' : '<p>Slow.</p>';
      const translate = vi.fn(() => new Promise<TranslateResponse>(() => {}));
      const { translator } = setup({
        translate,
        settings:
          path === 'always' ? { ...withKey, siteRules: { 'example.com': 'always' } } : withKey,
      });
      await translator.ready;
      if (path === 'hover') {
        movePointer(document.querySelector('p')!, 'shift');
      } else {
        if (path === 'dynamic') {
          await translator.toggle();
          const paragraph = document.createElement('p');
          paragraph.textContent = 'Slow.';
          document.body.append(paragraph);
          await vi.advanceTimersByTimeAsync(0);
        }
        scrollAllIntoView();
      }

      await vi.advanceTimersByTimeAsync(300);
      expect(document.querySelector('p')!.lastElementChild).toBe(pending()[0]);
      expect(pending()).toHaveLength(1);
      expect(document.querySelector('[data-bilingual-web-stylesheet]')).not.toBeNull();
      if (path === 'hover') {
        expect(translator.getState()).toBe('original');
        await translator.toggle();
      }
      await translator.toggle();
    },
  );

  it.each(['rejected', 'missing'] as const)(
    'replaces the spinner with an inline error for a %s result',
    async (kind) => {
      document.body.innerHTML = '<p>Failing.</p>';
      const translate = vi.fn(
        () =>
          new Promise<TranslateResponse>((resolve, reject) => {
            setTimeout(
              () =>
                kind === 'missing'
                  ? resolve({})
                  : reject(new TranslationFailure({ type: 'network' })),
              1000,
            );
          }),
      );
      const { translator } = setup({ translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(300);
      expect(pending()).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(800);

      expect(pending()).toHaveLength(0);
      expect(document.querySelector('p')!.lastElementChild).toBe(errors()[0]);
      expect(errors()[0]).toHaveTextContent(
        kind === 'missing' ? 'Unexpected response from the model.' : 'Network error.',
      );
      await translator.toggle();
    },
  );

  it('never flashes a spinner when a batch answers before 300 ms', async () => {
    document.body.innerHTML = '<p>Fast.</p>';
    const added: Element[] = [];
    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element && node.hasAttribute('data-bilingual-web-pending'))
            added.push(node);
        }
      }
    });
    mutations.observe(document.body, { childList: true, subtree: true });
    const translate = vi.fn(
      (request: TranslateRequest) =>
        new Promise<TranslateResponse>((resolve) => {
          setTimeout(() => resolve({ [request.paragraphs[0]!.id]: 'Fast translation.' }), 199);
        }),
    );
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(1000);

    expect(translations()[0]).toHaveTextContent('Fast translation.');
    expect(pending()).toHaveLength(0);
    expect(added).toEqual([]);
    mutations.disconnect();
    await translator.toggle();
  });

  it('shows a spinner at 300 ms from queueing and replaces it with the slow result', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const translate = vi.fn(
      (request: TranslateRequest) =>
        new Promise<TranslateResponse>((resolve) => {
          setTimeout(() => resolve({ [request.paragraphs[0]!.id]: 'Translated.' }), 1000);
        }),
    );
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();

    await vi.advanceTimersByTimeAsync(299);
    expect(pending()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    const paragraph = document.querySelector('p')!;
    expect(pending()).toHaveLength(1);
    expect(paragraph.lastElementChild).toBe(pending()[0]);
    expect(pending()[0]!.tagName).toBe('SPAN');
    expect(pending()[0]).toHaveStyle({ display: 'block' });
    expect(pending()[0]).toHaveAttribute('aria-hidden', 'true');
    expect(pending()[0]!.childNodes).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(800);
    expect(pending()).toHaveLength(0);
    expect(paragraph.lastElementChild).toHaveAttribute(TRANSLATION_ATTRIBUTE);
    expect(paragraph.lastElementChild).toHaveTextContent('Translated.');
    await translator.toggle();
  });
});

describe('retry pending spinner', () => {
  const pending = () => [...document.querySelectorAll('[data-bilingual-web-pending]')];

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each(['success', 'failure'] as const)(
    'replaces the error directly on fast retry %s without flashing a spinner',
    async (result) => {
      document.body.innerHTML = '<p>Fast retry.</p>';
      const translate = vi
        .fn<(request: TranslateRequest) => Promise<TranslateResponse>>()
        .mockRejectedValueOnce(new TranslationFailure({ type: 'network' }))
        .mockImplementation(
          (request) =>
            new Promise((resolve, reject) => {
              setTimeout(
                () =>
                  result === 'success'
                    ? resolve({ [request.paragraphs[0]!.id]: 'Fast retry result.' })
                    : reject(new TranslationFailure({ type: 'rateLimited' })),
                100,
              );
            }),
        );
      const { translator } = setup({ translate });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      const oldError = errors()[0]!;
      const added: Element[] = [];
      const mutations = new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node instanceof Element && node.hasAttribute('data-bilingual-web-pending'))
              added.push(node);
          }
        }
      });
      mutations.observe(document.body, { childList: true, subtree: true });
      oldError.querySelector('button')!.click();
      await vi.advanceTimersByTimeAsync(200);

      expect(oldError.isConnected).toBe(false);
      if (result === 'success') expect(translations()[0]).toHaveTextContent('Fast retry result.');
      else {
        expect(errors()[0]).toHaveTextContent('Rate limited by OpenRouter.');
        expect(errors()[0]!.querySelector('button')).toBeEnabled();
      }
      await vi.advanceTimersByTimeAsync(1000);
      expect(pending()).toHaveLength(0);
      expect(added).toEqual([]);
      mutations.disconnect();
      await translator.toggle();
    },
  );

  it('replaces a failed retry spinner with a fresh error whose Retry works', async () => {
    document.body.innerHTML = '<p>Retry again.</p>';
    const translate = vi
      .fn<(request: TranslateRequest) => Promise<TranslateResponse>>()
      .mockRejectedValueOnce(new TranslationFailure({ type: 'network' }))
      .mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            setTimeout(() => reject(new TranslationFailure({ type: 'rateLimited' })), 1000);
          }),
      )
      .mockImplementation(async (request) => ({ [request.paragraphs[0]!.id]: 'Recovered.' }));
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);
    const oldError = errors()[0]!;
    oldError.querySelector('button')!.click();
    await vi.advanceTimersByTimeAsync(300);
    expect(pending()).toHaveLength(1);
    expect(errors()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(800);

    expect(pending()).toHaveLength(0);
    expect(errors()[0]).not.toBe(oldError);
    expect(errors()[0]).toHaveTextContent('Rate limited by OpenRouter.');
    expect(errors()[0]!.querySelector('button')).toBeEnabled();
    errors()[0]!.querySelector('button')!.click();
    await vi.advanceTimersByTimeAsync(1000);
    expect(errors()).toHaveLength(0);
    expect(pending()).toHaveLength(0);
    expect(translations()[0]).toHaveTextContent('Recovered.');
    expect(translate).toHaveBeenCalledTimes(3);
    await translator.toggle();
  });

  it.each([100, 300])(
    'restores a retry at %i ms byte-for-byte and inserts nothing later',
    async (elapsed) => {
      document.documentElement.setAttribute('lang', 'en');
      document.body.innerHTML = '<p>Retry <em>slowly</em>.</p>';
      const body = document.body.innerHTML;
      const root = document.documentElement.outerHTML.split('>')[0];
      const translate = vi
        .fn<(request: TranslateRequest) => Promise<TranslateResponse>>()
        .mockRejectedValueOnce(new TranslationFailure({ type: 'network' }))
        .mockImplementation(
          (request) =>
            new Promise((resolve, reject) => {
              setTimeout(
                () =>
                  elapsed === 100
                    ? resolve({ [request.paragraphs[0]!.id]: 'Late success.' })
                    : reject(new TranslationFailure({ type: 'rateLimited' })),
                1000,
              );
            }),
        );
      const { translator } = setup({
        translate,
        settings: { ...withKey, displayMode: 'translationOnly' },
      });
      await translator.toggle();
      scrollAllIntoView();
      await vi.advanceTimersByTimeAsync(100);
      errors()[0]!.querySelector('button')!.click();
      await vi.advanceTimersByTimeAsync(elapsed);
      expect(pending()).toHaveLength(elapsed === 300 ? 1 : 0);

      await translator.toggle();
      expect(document.body.innerHTML).toBe(body);
      expect(document.documentElement.outerHTML.split('>')[0]).toBe(root);
      await vi.advanceTimersByTimeAsync(2000);
      expect(document.body.innerHTML).toBe(body);
      expect(document.documentElement.outerHTML.split('>')[0]).toBe(root);
      expect(document.querySelector('[data-bilingual-web-stylesheet]')).toBeNull();
    },
  );

  it('keeps the disabled error until 300 ms, then replaces it with a spinner until success', async () => {
    document.body.innerHTML = '<p>Retry me.</p>';
    const translate = vi
      .fn<(request: TranslateRequest) => Promise<TranslateResponse>>()
      .mockRejectedValueOnce(new TranslationFailure({ type: 'network' }))
      .mockImplementation(
        (request) =>
          new Promise((resolve) => {
            setTimeout(() => resolve({ [request.paragraphs[0]!.id]: 'Retried.' }), 1000);
          }),
      );
    const { translator } = setup({ translate });
    await translator.toggle();
    scrollAllIntoView();
    await vi.advanceTimersByTimeAsync(100);
    const error = errors()[0]!;
    const button = error.querySelector('button')!;
    button.click();
    button.click();

    await vi.advanceTimersByTimeAsync(299);
    expect(errors()[0]).toBe(error);
    expect(button).toBeDisabled();
    expect(pending()).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(errors()).toHaveLength(0);
    expect(pending()).toHaveLength(1);
    expect(document.querySelector('p')!.lastElementChild).toBe(pending()[0]);
    await vi.advanceTimersByTimeAsync(800);

    expect(pending()).toHaveLength(0);
    expect(errors()).toHaveLength(0);
    expect(translations()[0]).toHaveTextContent('Retried.');
    expect(translate).toHaveBeenCalledTimes(2);
    await translator.toggle();
  });
});

describe('site rules', () => {
  const withRule = (rule: 'always' | 'never', hostname = 'example.com'): PageSettings => ({
    ...withKey,
    siteRules: { [hostname]: rule },
  });

  it('translates the page on load when the site is set to always', async () => {
    document.body.innerHTML = '<p>Hello.</p><p>World.</p>';
    const { translator, translate } = setup({ settings: withRule('always') });
    await translator.ready;

    expect(translator.getState()).toBe('translated');
    scrollAllIntoView();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    expect(sentTexts(translate)).toEqual(['Hello.', 'World.']);
    expect(translator.getSiteRule()).toBe('always');
  });

  it('sends nothing on load for an always site without an API key', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate } = setup({
      settings: { ...DEFAULT_SETTINGS, siteRules: { 'example.com': 'always' } },
    });
    await translator.ready;
    scrollAllIntoView();
    await settle();

    expect(translator.getState()).toBe('original');
    expect(translate).not.toHaveBeenCalled();
  });

  it('makes the toggle and hover do nothing on a never site', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const body = document.body.innerHTML;
    const { translator, translate } = setup({ settings: withRule('never') });
    await translator.ready;

    expect(await translator.toggle()).toBe('original');
    scrollAllIntoView();
    movePointer(document.querySelector('p')!, 'shift');
    pressModifier('shift');
    await settle();

    expect(translate).not.toHaveBeenCalled();
    expect(document.body.innerHTML).toBe(body);
    expect(translator.getSiteRule()).toBe('never');
  });

  it('ignores a rule for another hostname', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate } = setup({ settings: withRule('never', 'other.example') });
    await translator.ready;

    expect(translator.getState()).toBe('original');
    expect(translator.getSiteRule()).toBe('default');
    expect(await translator.toggle()).toBe('translated');
    scrollAllIntoView();
    await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
  });

  it('keeps the open page on the rule read at load when the rule changes', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, translate, changeSettings } = setup();
    await translator.ready;

    changeSettings({ siteRules: { 'example.com': 'never' } });

    expect(translator.getSiteRule()).toBe('default');
    expect(await translator.toggle()).toBe('translated');
    scrollAllIntoView();
    await vi.waitFor(() => expect(translate).toHaveBeenCalledTimes(1));
  });

  it('keeps hover working on the open page after the rule changes to never', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator, changeSettings } = setup();
    await translator.ready;

    changeSettings({ siteRules: { 'example.com': 'never' } });
    movePointer(document.querySelector('p')!, 'shift');

    await vi.waitFor(() => expect(translations()).toHaveLength(1));
  });

  it('runs a toggle pressed before the settings load after the always start', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const { translator } = setup({ settings: withRule('always') });

    const pressed = translator.toggle();

    expect(await pressed).toBe('original');
    await translator.ready;
    expect(translator.getState()).toBe('original');
  });
});
