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
  /** Calls the listener with page settings on every change; returns an unsubscribe function. */
  watchSettings: (listener: (settings: PageSettings) => void) => () => void;
  translate: (request: TranslateRequest) => Promise<TranslateResponse>;
  detector: LanguageDetector;
  /** The page's `location.hostname`, which keys its site rule. */
  hostname: string;
  /** Only supplied in the top frame. */
  tabTranslationMark?: {
    read: () => Promise<boolean>;
    set: (marked: boolean) => Promise<void>;
  };
  /** Aborting it restores the page, detaches listeners, and makes pending work inert. */
  signal?: AbortSignal;
}

export interface PageTranslator {
  /** Translates the page, or restores the original when it is translated. Returns the new state. */
  toggle(): Promise<PageState>;
  /** `translated` after a whole-page start; hover translations leave the page `original`. */
  getState(): PageState;
  /** Observes page-state changes only; returns an unsubscribe function. */
  onStateChange(listener: (state: PageState) => void): () => void;
  /** The page's `location.hostname`. */
  readonly hostname: string;
  /** The site rule read when the page loaded; it governs the page for its lifetime. */
  getSiteRule(): SiteRuleChoice;
  /** Settles once settings are first read and any automatic translation has started. */
  readonly ready: Promise<void>;
}

/** Read ahead one viewport height below and 200 px above the visible area. */
export const VIEWPORT_ROOT_MARGIN = '200px 0px 100% 0px';

/** Give X's client-rendered content time to appear before trying generic collection. */
const SITE_CONTENT_GRACE_MS = 5_000;

/** Each hover modifier's `KeyboardEvent.key`, and whether a pointer event has it held. */
const MODIFIERS: Record<HoverModifier, { key: string; isHeld: (event: MouseEvent) => boolean }> = {
  shift: { key: 'Shift', isHeld: (event) => event.shiftKey },
  alt: { key: 'Alt', isHeld: (event) => event.altKey },
  ctrl: { key: 'Control', isHeld: (event) => event.ctrlKey },
};

/** A modifier pressed while typing in one of these is typing, not a hover request. */
const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable]:not([contenteditable="false"])';

/**
 * The translations on the page, from the page toggle and hover alike, from the first request until
 * restore. Every paragraph goes through it at most once, except changed post text on X, so hover
 * and the page run share handled paragraphs rather than sending them twice.
 */
interface Session {
  /** Sends `paragraph` unless it was already requested or is in the target language. */
  request(paragraph: Paragraph, targetLanguage: string, source?: 'fallback'): void;
  /** Starts the display mode and style; later calls keep the first start. */
  startDisplay(options: DisplayOptions): void;
  /** Applies changed display settings to the translations shown, if any. */
  updateDisplay(options: DisplayOptions): void;
  /** Removes everything inserted; results that arrive later insert nothing. */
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
  // A copy removed by X can leave its originals hidden. Our own removals clear the mark.
  return (
    record.removedNodes.length > 0 &&
    record.target instanceof Element &&
    record.target.hasAttribute(SEGMENTED_POST_ATTRIBUTE)
  );
}

/** Keep source metadata aligned with text across viewport waits, replies, and Retry. */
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
  // The latest settings, for hover, which reacts to events synchronously.
  let settings: PageSettings | undefined;
  let session: Session | undefined;
  let pageRun: PageRun | undefined;
  const display = createPageDisplay(document, contentRules);

  const displayOptions = (current: PageSettings): DisplayOptions => ({
    mode: current.displayMode,
    style: current.translationStyle,
  });

  // Mode and style changes apply live to the translations shown; with none they are only saved.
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

  // Undefined until the settings are first read; a later rule change waits for the next page load.
  let siteRule: SiteRuleChoice | undefined;
  const loaded = deps.getSettings().then(
    (read) => {
      // A change seen by the watcher meanwhile is newer than this read.
      settings ??= read;
      siteRule = siteRuleFor(settings, deps.hostname);
    },
    () => {
      siteRule = 'default';
    },
  );

  function createSession(): Session {
    let ended = false;
    // Every element this session inserted; end removes exactly these.
    const inserted = new Set<Element>();
    // Ids live only in this Map, never in the DOM, so restore leaves the markup unchanged.
    const requests = new Map<string, TranslationTarget>();
    const postCopies = new Map<Element, PostCopy>();
    const paragraphsByElement = new Map<Element, Paragraph>();
    const unitTextBaselines = new Map<Element, string>();
    const targetLanguages = new Map<Element, string>();
    const generations = new Map<Element, number>();
    const shownTranslations = new Map<Element, Element>();
    // The inline error each paragraph currently shows, replaced by its next result.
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
      // A post may expand while its old text is still waiting in the debounce queue.
      batch = batch.filter(({ id }) => requests.has(id));
      if (ended || batch.length === 0) return;
      let translations: TranslateResponse;
      try {
        translations = await deps.translate({ title: document.title, paragraphs: batch });
      } catch (error) {
        if (ended) return;
        // A failed batch shows an inline error on its own paragraphs only.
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
        // A paragraph missing from a successful reply gets an error, so its Retry stays usable.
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
          // Do not send a nested generic paragraph after the whole unit has been handled as one.
          if (unit !== element && paragraphsByElement.has(unit) && !unitTextBaselines.has(unit))
            return;
          // Our own insertions must not count as changes just because the two rules read text differently.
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
      // A hover translation follows the mode and style current when it is first sent.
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
      // A nested paragraph's language check may still be running even after its unit replaces it.
      generations.set(element, (generations.get(element) ?? 0) + 1);
    }

    // Session-scoped so hover-only translations follow expanded X posts too.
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
            // A generic run may have sent the enclosing unit and its children separately.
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

  /** Starts watching the page: paragraphs are requested only once they enter the viewport. */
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
            // X can expand a watched post before it enters the viewport for the first time.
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

    // Check for a selector match, not a collected paragraph: even an empty unit keeps the X rule.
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
      // Infinite scroll and SPA content use whichever collection rule this run settled on.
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
      // A client-rendered element can gain the matching attributes without being inserted again.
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
    // Key gate: with no key, nothing is sent. Hover translations already on the page are still
    // removed, so restore stays reachable through the toggle.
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

  /** Translates just the paragraph containing `target`, if hover translation applies to it. */
  function hoverAt(target: EventTarget | null) {
    if (siteRule === undefined || siteRule === 'never') return;
    if (!settings?.hoverEnabled || !settings.hasApiKey) return;
    if (!(target instanceof Element)) return;
    const paragraph = paragraphAt(target, isSiteExcluded, contentRules?.unitSelector);
    if (!paragraph) return;
    session ??= createSession();
    session.request(paragraph, settings.targetLanguage);
  }

  // Capture-phase listeners, so a host page stopping propagation does not hide the pointer.
  // The paragraph under the pointer is forgotten when the pointer leaves the page or the page
  // scrolls, so a modifier press never translates text that is no longer under the pointer.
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

  // Toggles run one at a time, so a second press during the key check sees the first one's state.
  // The first waits for settings and any automatic start, without updating the tab mark.
  let pendingToggle: Promise<PageState> = loaded
    .then(async () => {
      if (deps.signal?.aborted) return state;
      const mark = deps.tabTranslationMark?.read();
      if (siteRule === 'always') {
        // Start as usual even if the mark check is delayed; the check still clears a stale host.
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
