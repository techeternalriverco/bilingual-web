import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPageTranslator } from './page-translator';
import { TRANSLATION_ATTRIBUTE } from './paragraph-collector';
import type { TranslateRequest } from './translation-service';
import type { LanguageDetector } from './language-check';
import { DEFAULT_SETTINGS, type Settings } from './settings';

const withKey: Settings = { ...DEFAULT_SETTINGS, apiKey: 'sk-or-123' };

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

function setup(
  options: {
    settings?: Settings;
    translate?: ReturnType<typeof echoService>;
    detector?: LanguageDetector;
  } = {},
) {
  const translate = options.translate ?? echoService();
  const translator = createPageTranslator({
    document,
    getSettings: async () => options.settings ?? withKey,
    translate,
    detector: options.detector ?? fakeDetector,
  });
  return { translator, translate };
}

function translations(): Element[] {
  return [...document.querySelectorAll(`[${TRANSLATION_ATTRIBUTE}]`)];
}

beforeEach(() => {
  document.head.innerHTML = '<title>Page title</title>';
  document.body.innerHTML = '';
});

describe('page translator', () => {
  it('inserts one translation as the last child of each paragraph', async () => {
    document.body.innerHTML = '<p>Hello <em>world</em>.</p><p>Second.</p>';
    const { translator } = setup();

    expect(await translator.toggle()).toBe('translated');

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
    await vi.waitFor(() => expect(translations()).toHaveLength(8));

    const sent = translate.mock.calls.flatMap(([request]) => request.paragraphs.map((p) => p.text));
    expect(sent).toEqual([
      'Heading',
      'Lead text bold.',
      'Nested link.',
      'Item one',
      'Item two',
      'Sub item',
      'Head cell',
      'Data cell',
    ]);
    expect(document.querySelector('li li')?.lastElementChild).toHaveTextContent('[zh] Sub item');

    await translator.toggle();
    expect(document.body.innerHTML).toBe(snapshot);
  });

  it('never translates its own translations across toggles', async () => {
    document.body.innerHTML = '<p>Hello.</p><div>World.</div>';
    const { translator, translate } = setup();

    await translator.toggle();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));
    await translator.toggle();
    await translator.toggle();
    await vi.waitFor(() => expect(translations()).toHaveLength(2));

    const sent = translate.mock.calls.flatMap(([request]) => request.paragraphs.map((p) => p.text));
    expect(sent).toEqual(['Hello.', 'World.', 'Hello.', 'World.']);
  });

  describe('target-language skip', () => {
    it('sends only the paragraphs not already in the target language', async () => {
      document.body.innerHTML = '<p>English one.</p><p>已經是中文。</p><p>English two.</p>';
      const { translator, translate } = setup();

      await translator.toggle();
      await vi.waitFor(() => expect(translations()).toHaveLength(2));

      const sent = translate.mock.calls.flatMap(([r]) => r.paragraphs.map((p) => p.text));
      expect(sent).toEqual(['English one.', 'English two.']);
      expect(document.querySelectorAll('p')[1]?.querySelector(`[${TRANSLATION_ATTRIBUTE}]`)).toBeNull();
    });

    it('sends nothing when every paragraph is in the target language', async () => {
      document.body.innerHTML = '<p>中文。</p>';
      const { translator, translate } = setup();

      expect(await translator.toggle()).toBe('translated');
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
      await vi.waitFor(() => expect(translations()).toHaveLength(1));

      expect(translate.mock.calls[0]?.[0].paragraphs.map((p) => p.text)).toEqual(['中文。']);
    });

    it('compares against the saved target language', async () => {
      document.body.innerHTML = '<p>English.</p><p>中文。</p>';
      const { translator, translate } = setup({ settings: { ...withKey, targetLanguage: 'en' } });

      await translator.toggle();
      await vi.waitFor(() => expect(translations()).toHaveLength(1));

      expect(translate.mock.calls[0]?.[0].paragraphs.map((p) => p.text)).toEqual(['中文。']);
    });
  });

  describe('batches', () => {
    it('sends a long page as batches of at most 20 paragraphs', async () => {
      document.body.innerHTML = Array.from({ length: 45 }, (_, i) => `<p>Line ${i}.</p>`).join('');
      const { translator, translate } = setup();

      await translator.toggle();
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
      await vi.waitFor(() => expect(translations()).toHaveLength(5));
      await new Promise((resolve) => setTimeout(resolve, 0));

      const translated = [...document.querySelectorAll('p')].map(
        (p) => p.querySelector(`[${TRANSLATION_ATTRIBUTE}]`) !== null,
      );
      expect(translated).toEqual([...Array(20).fill(false), ...Array(5).fill(true)]);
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
    await vi.waitFor(() => expect(translate).toHaveBeenCalled());
    await translator.toggle();
    respond({ '0': '[zh] Hello.' });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(document.body.innerHTML).toBe(snapshot);
  });

  it.each([
    ['empty', ''],
    ['whitespace-only', '   '],
  ])('does nothing and sends nothing with an %s key', async (_, apiKey) => {
    document.body.innerHTML = '<p>Hello.</p>';
    const snapshot = document.body.innerHTML;
    const { translator, translate } = setup({ settings: { ...withKey, apiKey } });

    expect(await translator.toggle()).toBe('original');
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(translate).not.toHaveBeenCalled();
    expect(document.body.innerHTML).toBe(snapshot);
  });

  it('leaves the page untranslated when the batch fails', async () => {
    document.body.innerHTML = '<p>Hello.</p>';
    const snapshot = document.body.innerHTML;
    const translate = vi.fn(() => Promise.reject(new Error('batch failed')));
    const { translator } = setup({ translate });

    await translator.toggle();
    await vi.waitFor(() => expect(translate).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(document.body.innerHTML).toBe(snapshot);
  });

  it('never sends the page head or title as a paragraph', async () => {
    document.head.innerHTML = '<title>Page title</title><meta name="x" content="y">';
    document.body.innerHTML = '<p>Body text.</p>';
    const { translator, translate } = setup();

    await translator.toggle();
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
    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    await translator.toggle();
    expect(await translator.toggle()).toBe('translated');

    await vi.waitFor(() => expect(translations()).toHaveLength(1));
    expect(document.querySelector('p')).toHaveTextContent('Hello.[zh] Hello.');
  });
});
