import { createDebouncedBatcher } from './batcher';
import { buildInlineTranslation, comparableText } from './inline-translation';
import { isInTargetLanguage, type LanguageDetector } from './language-check';
import { failureMessage, messages } from './messages';
import { createPageDisplay, type DisplayOptions } from './page-display';
import { isInSkippedPageRegion } from './page-regions';
import {
  collectParagraphs,
  collectParagraphsIncludingRoot,
  ERROR_ATTRIBUTE,
  EXCLUDED_SELECTOR,
  type Paragraph,
  PENDING_ATTRIBUTE,
  POST_COPY_ATTRIBUTE,
  paragraphAt,
  TRANSLATION_ATTRIBUTE,
} from './paragraph-collector';
import { createPostCopy, SEGMENTED_POST_ATTRIBUTE } from './post-copy';
import {
  type HoverModifier,
  type PageSettings,
  type SiteRuleChoice,
  siteRuleFor,
} from './settings-values';
import { siteContentRules } from './site-content';
import { type Failure, toFailure } from './translation-failure';
import type { SourceParagraph, TranslateRequest, TranslateResponse } from './translation-service';

export const PAGE_STATES = ['original', 'translated'] as const;
export type PageState = (typeof PAGE_STATES)[number];

export interface PageTranslatorDeps {
  document: Document;
  getSettings: () => Promise<PageSettings>;
  watchSettings: (listener: (settings: PageSettings) => void) => () => void;
  translate: (request: TranslateRequest) => Promise<TranslateResponse>;
  detector: LanguageDetector;
  hostname: string;
  tabTranslationMark?: {
    read: () => Promise<boolean>;
    set: (marked: boolean) => Promise<void>;
  };
  signal?: AbortSignal;
}

export interface PageTranslator {
  toggle(): Promise<PageState>;
  getState(): PageState;
  onStateChange(listener: (state: PageState) => void): () => void;
  readonly hostname: string;
  getSiteRule(): SiteRuleChoice;
  readonly ready: Promise<void>;
}

export const VIEWPORT_ROOT_MARGIN = '200px 0px 100% 0px';

const SITE_CONTENT_GRACE_MS = 5_000;

const MODIFIERS: Record<HoverModifier, { key: string; isHeld: (event: MouseEvent) => boolean }> = {
  shift: { key: 'Shift', isHeld: (event) => event.shiftKey },
  alt: { key: 'Alt', isHeld: (event) => event.altKey },
  ctrl: { key: 'Control', isHeld: (event) => event.ctrlKey },
};

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

interface Session {
  request(paragraph: Paragraph, targetLanguage: string, source?: 'fallback'): void;
  startDisplay(options: DisplayOptions): void;
  updateDisplay(options: DisplayOptions): void;
  end(): void;
}

interface PageRun {
  stop(): void;
}

type PostCopy = NonNullable<ReturnType<typeof createPostCopy>>;

interface TranslationTarget {
  element: Element;
  text: string;
  items: Paragraph['items'];
  copy?: PostCopy;
}

function isInPostCopy(node: Node): boolean {
  const element = node instanceof Element ? node : node.parentElement;
  return !!element?.closest(`[${POST_COPY_ATTRIBUTE}]`);
}

function mayChangeUnit(record: MutationRecord): boolean {
  if (isInPostCopy(record.target)) return false;
  if (record.type === 'characterData') return true;
  if ([...record.addedNodes, ...record.removedNodes].some((node) => !isInPostCopy(node)))
    return true;
  return (
    record.removedNodes.length > 0 &&
    record.target instanceof Element &&
    record.target.hasAttribute(SEGMENTED_POST_ATTRIBUTE)
  );
}

function snapshotParagraph(paragraph: Paragraph): Paragraph {
  return {
    ...paragraph,
    items: paragraph.items.map((item) =>
      item.kind === 'link'
        ? {
            ...item,
            color: item.color ?? getComputedStyle(item.element).color,
            element: item.element.cloneNode(true) as HTMLAnchorElement,
          }
        : { ...item, element: item.element.cloneNode(false) as HTMLImageElement },
    ),
  };
}

export function createPageTranslator(deps: PageTranslatorDeps): PageTranslator {
  const { document } = deps;
  const contentRules = siteContentRules(deps.hostname);
  const isSiteExcluded = (element: Element) =>
    !!contentRules && !!element.closest(contentRules.excludedSelector);
  let state: PageState = 'original';
  const stateListeners = new Set<(state: PageState) => void>();
  function setState(next: PageState) {
    if (state === next) return;
    state = next;
    for (const listener of stateListeners) listener(state);
  }
  let settings: PageSettings | undefined;
  let session: Session | undefined;
  let pageRun: PageRun | undefined;
  const display = createPageDisplay(document, contentRules);

  const displayOptions = (current: PageSettings): DisplayOptions => ({
    mode: current.displayMode,
    style: current.translationStyle,
  });

  const unwatch = deps.watchSettings((next) => {
    settings = next;
    session?.updateDisplay(displayOptions(next));
  });
  deps.signal?.addEventListener(
    'abort',
    () => {
      unwatch();
      restore();
      setState('original');
      stateListeners.clear();
    },
    { once: true },
  );

  let siteRule: SiteRuleChoice | undefined;
  const loaded = deps.getSettings().then(
    (read) => {
      settings ??= read;
      siteRule = siteRuleFor(settings, deps.hostname);
    },
    () => {
      siteRule = 'default';
    },
  );

  function createSession(): Session {
    let ended = false;
    const inserted = new Set<Element>();
    const requests = new Map<string, TranslationTarget>();
    const postCopies = new Map<Element, PostCopy>();
    const paragraphsByElement = new Map<Element, Paragraph>();
    const unitTextBaselines = new Map<Element, string>();
    const targetLanguages = new Map<Element, string>();
    const generations = new Map<Element, number>();
    const shownTranslations = new Map<Element, Element>();
    const shownErrors = new Map<Element, Element>();
    const pendingTimers = new Map<Element, ReturnType<typeof setTimeout>>();
    const shownPending = new Map<Element, Element>();
    let nextId = 0;
    let displayStarted = false;

    function insertTranslation(
      { element: paragraph, items, copy }: TranslationTarget,
      text: string,
    ) {
      clearPending(paragraph);
      const element = document.createElement('span');
      element.setAttribute(TRANSLATION_ATTRIBUTE, '');
      element.style.display = 'block';
      element.append(buildInlineTranslation(document, text, items));
      paragraph.append(element);
      inserted.add(element);
      shownTranslations.set(paragraph, element);
      if (copy) copy.show();
      else display.markTranslated(paragraph);
    }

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

    function clearError(element: Element) {
      const error = shownErrors.get(element);
      if (!error) return;
      error.remove();
      inserted.delete(error);
      shownErrors.delete(element);
    }

    function clearPending(paragraph: Element) {
      clearTimeout(pendingTimers.get(paragraph));
      pendingTimers.delete(paragraph);
      const spinner = shownPending.get(paragraph);
      if (spinner) {
        spinner.remove();
        inserted.delete(spinner);
        shownPending.delete(paragraph);
      }
    }

    function startPending({ element: paragraph, copy }: TranslationTarget) {
      pendingTimers.set(
        paragraph,
        setTimeout(() => {
          pendingTimers.delete(paragraph);
          clearError(paragraph);
          const spinner = document.createElement('span');
          spinner.setAttribute(PENDING_ATTRIBUTE, '');
          spinner.setAttribute('aria-hidden', 'true');
          spinner.style.display = 'block';
          paragraph.append(spinner);
          inserted.add(spinner);
          shownPending.set(paragraph, spinner);
          copy?.show();
        }, 300),
      );
    }

    function showError(target: TranslationTarget, failure: Failure) {
      const { element, copy } = target;
      clearPending(element);
      clearError(element);
      const error = insertError(element, failure, () => {
        if (!ended && shownErrors.get(element) === error) send(target);
      });
      shownErrors.set(element, error);
      copy?.show();
    }

    function send(target: TranslationTarget) {
      const id = String(nextId++);
      requests.set(id, target);
      startPending(target);
      batcher.add({ id, text: target.text });
    }

    async function translateBatch(batch: SourceParagraph[]) {
      batch = batch.filter(({ id }) => requests.has(id));
      if (ended || batch.length === 0) return;
      let translations: TranslateResponse;
      try {
        translations = await deps.translate({ title: document.title, paragraphs: batch });
      } catch (error) {
        if (ended) return;
        const failure = toFailure(error);
        for (const { id } of batch) {
          const target = requests.get(id);
          requests.delete(id);
          if (target) showError(target, failure);
        }
        return;
      }
      if (ended) return;
      for (const { id } of batch) {
        const text = translations[id];
        const target = requests.get(id);
        requests.delete(id);
        if (!target) continue;
        if (text === undefined) {
          showError(target, { type: 'badResponse' });
          continue;
        }
        const { element } = target;
        clearError(element);
        if (comparableText(text) === comparableText(target.text)) {
          clearPending(element);
          target.copy?.removeIfNoFeedback();
          continue;
        }
        insertTranslation(target, text);
      }
    }

    const batcher = createDebouncedBatcher<SourceParagraph>((batch) => {
      void translateBatch(batch);
    });

    function startDisplay(options: DisplayOptions) {
      if (displayStarted) return;
      displayStarted = true;
      display.start(options);
    }

    async function request(paragraph: Paragraph, targetLanguage: string, source?: 'fallback') {
      const { element, plainText } = paragraph;
      if (paragraphsByElement.has(element)) return;
      if (source === 'fallback' && contentRules?.retranslateChangedText) {
        const unit = element.closest(contentRules.unitSelector);
        if (unit) {
          if (unit !== element && paragraphsByElement.has(unit) && !unitTextBaselines.has(unit))
            return;
          unitTextBaselines.set(
            element,
            paragraphAt(element, isSiteExcluded, contentRules.unitSelector)?.text ?? '',
          );
        }
      }
      const snapshot = snapshotParagraph(paragraph);
      paragraphsByElement.set(element, snapshot);
      targetLanguages.set(element, targetLanguage);
      const generation = (generations.get(element) ?? 0) + 1;
      generations.set(element, generation);
      if (await isInTargetLanguage(deps.detector, plainText, targetLanguage)) return;
      if (ended || generations.get(element) !== generation) return;
      if (settings) startDisplay(displayOptions(settings));
      const copy =
        source !== 'fallback' && contentRules && element.matches(contentRules.postSelector)
          ? createPostCopy(
              snapshot,
              (child) => child.matches(EXCLUDED_SELECTOR) || isSiteExcluded(child),
            )
          : undefined;
      if (copy) {
        postCopies.set(element, copy);
        for (const group of copy.groups) {
          if (group.hasOwnText) send({ ...group, copy });
        }
      } else {
        send(snapshot);
      }
    }

    function clearTarget(element: Element) {
      clearPending(element);
      clearError(element);
      const translation = shownTranslations.get(element);
      if (translation) {
        translation.remove();
        inserted.delete(translation);
        shownTranslations.delete(element);
      }
      for (const [id, target] of requests) {
        if (target.element === element) requests.delete(id);
      }
    }

    function discardParagraph(element: Element) {
      const copy = postCopies.get(element);
      if (copy) {
        for (const group of copy.groups) clearTarget(group.element);
        copy.remove();
        postCopies.delete(element);
      } else {
        clearTarget(element);
        display.unmarkTranslated(element);
      }
      paragraphsByElement.delete(element);
      unitTextBaselines.delete(element);
      targetLanguages.delete(element);
      generations.set(element, (generations.get(element) ?? 0) + 1);
    }

    const changes = contentRules?.retranslateChangedText
      ? new MutationObserver((records) => {
          if (ended) return;
          const relevantChanges = records.filter(mayChangeUnit);
          if (!relevantChanges.length) return;
          for (const [element, previous] of paragraphsByElement) {
            if (
              !element.closest(contentRules.selector) ||
              !relevantChanges.some((record) => element.contains(record.target))
            )
              continue;
            const paragraph = paragraphAt(element, isSiteExcluded, contentRules.unitSelector);
            if ((paragraph?.text ?? '') === (unitTextBaselines.get(element) ?? previous.text)) {
              const copy = postCopies.get(element);
              if (copy?.hasFeedback()) copy.show();
              continue;
            }
            if (!paragraph) {
              discardParagraph(element);
              continue;
            }
            const unit = paragraph.element;
            // biome-ignore lint/style/noNonNullAssertion: Each tracked paragraph has a saved target language until it is discarded.
            const targetLanguage = targetLanguages.get(unit) ?? targetLanguages.get(element)!;
            for (const tracked of paragraphsByElement.keys()) {
              if (unit.contains(tracked)) discardParagraph(tracked);
            }
            void request(paragraph, targetLanguage);
          }
        })
      : undefined;
    changes?.observe(document.body, { childList: true, characterData: true, subtree: true });

    return {
      request,
      startDisplay,
      updateDisplay(options) {
        if (displayStarted) display.update(options);
      },
      end() {
        ended = true;
        changes?.disconnect();
        batcher.cancel();
        for (const timer of pendingTimers.values()) clearTimeout(timer);
        pendingTimers.clear();
        shownPending.clear();
        for (const element of inserted) element.remove();
        inserted.clear();
        for (const copy of postCopies.values()) copy.remove();
        postCopies.clear();
        if (displayStarted) display.clear();
      },
    };
  }

  function startPageRun(
    current: Session,
    targetLanguage: string,
    regions: PageSettings['translateRegions'],
  ): PageRun {
    let stopped = false;
    const paragraphsByElement = new Map<Element, Paragraph>();
    let collectionRule = contentRules;
    let fallbackTimer: ReturnType<typeof setTimeout> | undefined;
    const skip = (element: Element) =>
      collectionRule
        ? !element.closest(collectionRule.selector) || isSiteExcluded(element)
        : isInSkippedPageRegion(element, regions);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || stopped) continue;
          const element = entry.target;
          observer.unobserve(element);
          const registered = paragraphsByElement.get(element);
          if (!registered) continue;
          let paragraph = registered;
          if (collectionRule && element.matches(collectionRule.postSelector)) {
            const latest = paragraphAt(element, skip, collectionRule.unitSelector);
            if (!latest) {
              paragraphsByElement.delete(element);
              continue;
            }
            if (latest.text !== registered.text) paragraph = latest;
          }
          current.request(
            paragraph,
            targetLanguage,
            contentRules && !collectionRule ? 'fallback' : undefined,
          );
        }
      },
      { rootMargin: VIEWPORT_ROOT_MARGIN },
    );

    function register(paragraphs: Paragraph[]) {
      for (const paragraph of paragraphs) {
        if (paragraphsByElement.has(paragraph.element)) continue;
        paragraphsByElement.set(paragraph.element, snapshotParagraph(paragraph));
        observer.observe(paragraph.element);
      }
    }

    function registerPage() {
      register(collectParagraphs(document.body, skip, collectionRule?.unitSelector));
    }

    const hasSiteMatch = () =>
      !!collectionRule && !!document.body.querySelector(collectionRule.selector);
    const addedContent = { childList: true, subtree: true };
    const mutations = new MutationObserver((records) => {
      if (stopped) return;
      if (fallbackTimer !== undefined) {
        if (!hasSiteMatch()) return;
        finishWaiting();
        registerPage();
        return;
      }
      const unitSelector = collectionRule?.unitSelector;
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (isInPostCopy(node)) continue;
          const root = node instanceof Element ? node : unitSelector ? node.parentElement : null;
          if (root) register(collectParagraphsIncludingRoot(root, skip, unitSelector));
        }
      }
    });
    function finishWaiting() {
      clearTimeout(fallbackTimer);
      fallbackTimer = undefined;
      mutations.observe(document.body, addedContent);
    }

    if (collectionRule && !hasSiteMatch()) {
      mutations.observe(document.body, { ...addedContent, attributes: true });
      fallbackTimer = setTimeout(() => {
        finishWaiting();
        if (!hasSiteMatch()) collectionRule = undefined;
        registerPage();
      }, SITE_CONTENT_GRACE_MS);
    } else {
      registerPage();
      mutations.observe(document.body, addedContent);
    }

    return {
      stop() {
        stopped = true;
        clearTimeout(fallbackTimer);
        mutations.disconnect();
        observer.disconnect();
      },
    };
  }

  function restore() {
    pageRun?.stop();
    pageRun = undefined;
    session?.end();
    session = undefined;
  }

  async function toggleNow(): Promise<PageState> {
    if (deps.signal?.aborted) return state;
    if (state === 'translated') {
      restore();
      setState('original');
      return state;
    }
    if (siteRule === 'never') return state;
    const current = await deps.getSettings().catch(() => undefined);
    if (deps.signal?.aborted) return state;
    if (!current?.hasApiKey) {
      restore();
      return state;
    }
    session ??= createSession();
    session.startDisplay(displayOptions(current));
    pageRun = startPageRun(session, current.targetLanguage, { ...current.translateRegions });
    setState('translated');
    return state;
  }

  function hoverAt(target: EventTarget | null) {
    if (siteRule === undefined || siteRule === 'never') return;
    if (!settings?.hoverEnabled || !settings.hasApiKey) return;
    if (!(target instanceof Element)) return;
    const paragraph = paragraphAt(target, isSiteExcluded, contentRules?.unitSelector);
    if (!paragraph) return;
    session ??= createSession();
    session.request(paragraph, settings.targetLanguage);
  }

  let pointerTarget: EventTarget | null = null;
  const listen = <K extends keyof DocumentEventMap>(
    type: K,
    listener: (event: DocumentEventMap[K]) => void,
  ) =>
    document.addEventListener(type, listener, {
      capture: true,
      passive: true,
      signal: deps.signal,
    });
  listen('mousemove', (event) => {
    pointerTarget = event.target;
    if (settings && MODIFIERS[settings.hoverModifier].isHeld(event)) hoverAt(event.target);
  });
  listen('mouseout', (event) => {
    if (event.relatedTarget === null) pointerTarget = null;
  });
  listen('scroll', () => {
    pointerTarget = null;
  });
  listen('keydown', (event) => {
    if (!settings || event.key !== MODIFIERS[settings.hoverModifier].key) return;
    if (event.target instanceof Element && event.target.closest(EDITABLE_SELECTOR)) return;
    hoverAt(pointerTarget);
  });

  let pendingToggle: Promise<PageState> = loaded
    .then(async () => {
      if (deps.signal?.aborted) return state;
      const mark = deps.tabTranslationMark?.read();
      if (siteRule === 'always') {
        await Promise.all([toggleNow(), mark]);
        return state;
      }
      return (await mark) ? toggleNow() : state;
    })
    .catch(() => state);
  const ready = pendingToggle.then(() => {});

  return {
    toggle() {
      const next = pendingToggle.then(async (before) => {
        const after = await toggleNow();
        if (!deps.signal?.aborted && before !== after) {
          await deps.tabTranslationMark?.set(after === 'translated');
        }
        return after;
      });
      pendingToggle = next.catch(() => state);
      return next;
    },
    getState() {
      return state;
    },
    onStateChange(listener) {
      if (!deps.signal?.aborted) stateListeners.add(listener);
      return () => {
        stateListeners.delete(listener);
      };
    },
    hostname: deps.hostname,
    getSiteRule() {
      return siteRule ?? 'default';
    },
    ready,
  };
}
