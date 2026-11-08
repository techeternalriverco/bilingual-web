import { hasApiKey, type Settings } from './settings';

/** Marks every element the extension inserts into a page. */
export const TRANSLATION_ATTRIBUTE = 'data-bilingual-web-translation';

export type PageState = 'original' | 'translated';

export interface SourceParagraph {
  id: string;
  text: string;
}

/** One batch sent to the background Translation service. */
export interface TranslateRequest {
  title: string;
  paragraphs: SourceParagraph[];
}

/** Translations keyed by paragraph id. */
export type TranslateResponse = Record<string, string>;

export interface PageTranslatorDeps {
  document: Document;
  getSettings: () => Promise<Settings>;
  translate: (request: TranslateRequest) => Promise<TranslateResponse>;
}

export interface PageTranslator {
  /** Translates the page, or restores the original when it is translated. Returns the new state. */
  toggle(): Promise<PageState>;
  getState(): PageState;
}

export function createPageTranslator(deps: PageTranslatorDeps): PageTranslator {
  const { document } = deps;
  let state: PageState = 'original';
  // Bumped on every toggle, so a response for an earlier translation run inserts nothing.
  let run = 0;
  // Every element this translator inserted; restore removes exactly these.
  const inserted = new Set<Element>();

  function insertTranslation(paragraph: Element, text: string) {
    const element = document.createElement('span');
    element.setAttribute(TRANSLATION_ATTRIBUTE, '');
    element.style.display = 'block';
    element.textContent = text;
    paragraph.append(element);
    inserted.add(element);
  }

  async function translate(currentRun: number) {
    const elements = [...document.body.querySelectorAll('p')];
    // Ids live only in this Map, never in the DOM, so restore leaves the markup unchanged.
    const byId = new Map(elements.map((element, index) => [String(index), element]));
    const translations = await deps.translate({
      title: document.title,
      paragraphs: [...byId].map(([id, element]) => ({ id, text: element.textContent ?? '' })),
    });
    if (currentRun !== run) return;
    for (const [id, element] of byId) {
      const text = translations[id];
      if (text !== undefined) insertTranslation(element, text);
    }
  }

  function restore() {
    for (const element of inserted) element.remove();
    inserted.clear();
  }

  async function toggleNow(): Promise<PageState> {
    if (state === 'translated') {
      run += 1;
      restore();
      state = 'original';
      return state;
    }
    // Key gate: with no key, nothing is sent.
    if (!hasApiKey(await deps.getSettings())) return state;
    run += 1;
    state = 'translated';
    // A failed batch leaves its paragraphs untranslated.
    translate(run).catch(() => {});
    return state;
  }

  // Toggles run one at a time, so a second press during the key check sees the first one's state.
  let pendingToggle: Promise<PageState> = Promise.resolve(state);

  return {
    toggle() {
      const next = pendingToggle.then(toggleNow);
      pendingToggle = next.catch(() => state);
      return next;
    },
    getState() {
      return state;
    },
  };
}
