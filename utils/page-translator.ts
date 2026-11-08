import { createDebouncedBatcher } from './batcher';
import { isInTargetLanguage, type LanguageDetector } from './language-check';
import {
  collectParagraphs,
  collectParagraphsIncludingRoot,
  ERROR_ATTRIBUTE,
  TRANSLATION_ATTRIBUTE,
  type Paragraph,
} from './paragraph-collector';
import { failureMessage, messages } from './messages';
import { createPageDisplay, type DisplayOptions } from './page-display';
import { hasApiKey, type Settings } from './settings';
import { toFailure, type Failure } from './translation-failure';
import type { SourceParagraph, TranslateRequest, TranslateResponse } from './translation-service';

export type PageState = 'original' | 'translated';

export interface PageTranslatorDeps {
  document: Document;
  getSettings: () => Promise<Settings>;
  /** Calls the listener with the full settings on every change; returns an unsubscribe function. */
  watchSettings: (listener: (settings: Settings) => void) => () => void;
  translate: (request: TranslateRequest) => Promise<TranslateResponse>;
  detector: LanguageDetector;
}

export interface PageTranslator {
  /** Translates the page, or restores the original when it is translated. Returns the new state. */
  toggle(): Promise<PageState>;
  getState(): PageState;
}

/** Text just below the fold is requested before it scrolls into view. */
export const VIEWPORT_ROOT_MARGIN = '200px 0px';

interface ActiveRun {
  stop(): void;
}

export function createPageTranslator(deps: PageTranslatorDeps): PageTranslator {
  const { document } = deps;
  let state: PageState = 'original';
  // Bumped on every toggle, so a response for an earlier translation run inserts nothing.
  let run = 0;
  // Every element this translator inserted; restore removes exactly these.
  const inserted = new Set<Element>();
  let activeRun: ActiveRun | undefined;
  const display = createPageDisplay(document);

  const displayOptions = (settings: Settings): DisplayOptions => ({
    mode: settings.displayMode,
    style: settings.translationStyle,
  });

  // Mode and style changes apply live to a translated page; while it shows the original they are
  // only saved.
  deps.watchSettings((settings) => {
    if (state === 'translated') display.update(displayOptions(settings));
  });

  function insertTranslation(paragraph: Element, text: string) {
    const element = document.createElement('span');
    element.setAttribute(TRANSLATION_ATTRIBUTE, '');
    element.style.display = 'block';
    element.textContent = text;
    paragraph.append(element);
    inserted.add(element);
  }

  /** Appends an inline error with a Retry button that calls `onRetry`. Returns the error element. */
  function insertError(paragraph: Element, failure: Failure, onRetry: () => void): Element {
    const element = document.createElement('span');
    element.setAttribute(ERROR_ATTRIBUTE, '');
    element.style.display = 'block';
    const text = document.createElement('span');
    text.textContent = failureMessage(failure);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = messages.retry;
    button.addEventListener('click', (event) => {
      // The click is the extension's alone: it neither reaches host listeners nor follows a
      // surrounding link.
      event.preventDefault();
      event.stopPropagation();
      if (button.disabled) return;
      button.disabled = true;
      onRetry();
    });
    element.append(text, ' ', button);
    paragraph.append(element);
    inserted.add(element);
    return element;
  }

  function removeInserted(element: Element) {
    element.remove();
    inserted.delete(element);
  }

  /** Starts a translation run: paragraphs are sent only once they enter the viewport. */
  function startRun(targetLanguage: string): ActiveRun {
    const currentRun = run;
    const isCurrent = () => currentRun === run;
    // Ids live only in this Map, never in the DOM, so restore leaves the markup unchanged.
    const elements = new Map<string, Element>();
    const texts = new Map<Element, string>();
    const seen = new Set<Element>();
    let nextId = 0;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || !isCurrent()) continue;
          const element = entry.target;
          observer.unobserve(element);
          if (seen.has(element)) continue;
          seen.add(element);
          void enqueue(element);
        }
      },
      { rootMargin: VIEWPORT_ROOT_MARGIN },
    );

    async function enqueue(element: Element) {
      const text = texts.get(element) ?? '';
      if (await isInTargetLanguage(deps.detector, text, targetLanguage)) return;
      if (!isCurrent()) return;
      send(element, text);
    }

    // The inline error each paragraph currently shows, replaced by its next result.
    const shownErrors = new Map<Element, Element>();

    function send(element: Element, text: string) {
      const id = String(nextId++);
      elements.set(id, element);
      batcher.add({ id, text });
    }

    /** Re-sends one failed paragraph through the batcher; its error stays until the result. */
    function retry(element: Element) {
      if (!isCurrent()) return;
      send(element, texts.get(element) ?? '');
    }

    function clearError(element: Element) {
      const error = shownErrors.get(element);
      if (!error) return;
      removeInserted(error);
      shownErrors.delete(element);
    }

    function showError(element: Element, failure: Failure) {
      clearError(element);
      shownErrors.set(element, insertError(element, failure, () => retry(element)));
    }

    async function translateBatch(batch: SourceParagraph[]) {
      let translations: TranslateResponse;
      try {
        translations = await deps.translate({ title: document.title, paragraphs: batch });
      } catch (error) {
        if (!isCurrent()) return;
        // A failed batch shows an inline error on its own paragraphs only.
        const failure = toFailure(error);
        for (const { id } of batch) {
          const element = elements.get(id);
          if (element) showError(element, failure);
        }
        return;
      }
      if (!isCurrent()) return;
      for (const { id } of batch) {
        const text = translations[id];
        const element = elements.get(id);
        if (!element) continue;
        // A paragraph missing from a successful reply gets an error, so its Retry stays usable.
        if (text === undefined) {
          showError(element, { type: 'badResponse' });
          continue;
        }
        clearError(element);
        insertTranslation(element, text);
        display.markTranslated(element);
      }
    }

    const batcher = createDebouncedBatcher<SourceParagraph>((batch) => {
      void translateBatch(batch);
    });

    function register(paragraphs: Paragraph[]) {
      for (const paragraph of paragraphs) {
        if (texts.has(paragraph.element)) continue;
        texts.set(paragraph.element, paragraph.text);
        observer.observe(paragraph.element);
      }
    }

    register(collectParagraphs(document.body));

    // Content added later (infinite scroll, SPA navigation) is collected by the same rules.
    const mutations = new MutationObserver((records) => {
      if (!isCurrent()) return;
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node instanceof Element) register(collectParagraphsIncludingRoot(node));
        }
      }
    });
    mutations.observe(document.body, { childList: true, subtree: true });

    return {
      stop() {
        mutations.disconnect();
        observer.disconnect();
        batcher.cancel();
      },
    };
  }

  function restore() {
    for (const element of inserted) element.remove();
    inserted.clear();
  }

  async function toggleNow(): Promise<PageState> {
    if (state === 'translated') {
      run += 1;
      activeRun?.stop();
      activeRun = undefined;
      restore();
      display.clear();
      state = 'original';
      return state;
    }
    // Key gate: with no key, nothing is sent.
    const settings = await deps.getSettings();
    if (!hasApiKey(settings)) return state;
    run += 1;
    state = 'translated';
    display.start(displayOptions(settings));
    activeRun = startRun(settings.targetLanguage);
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
