import { createConcurrencyLimiter } from './concurrency-limiter';
import { chatCompletion } from './openrouter-chat';
import { hasApiKey, type Settings } from './settings';
import { type TranslationCache, translationCacheKey } from './translation-cache';
import { TranslationFailure } from './translation-failure';
import { buildTranslationPrompt, parseTranslations } from './translation-prompt';

export interface SourceParagraph {
  id: string;
  text: string;
}

/** One batch sent from a content script to the background Translation service. */
export interface TranslateRequest {
  title: string;
  paragraphs: SourceParagraph[];
}

/** Translations keyed by paragraph id. */
export type TranslateResponse = Record<string, string>;

export interface TranslationService {
  /**
   * Translates one batch. Rejects with a `TranslationFailure` when the batch fails; no partial
   * result is returned.
   */
  translate(request: TranslateRequest): Promise<TranslateResponse>;
}

/** At most this many OpenRouter requests run at once. */
export const MAX_CONCURRENT_REQUESTS = 4;

/**
 * The background creates one service for all tabs, so its limiter caps requests across tabs.
 * Paragraphs found in `cache` are answered from it; only the misses go to OpenRouter.
 */
export function createTranslationService(deps: {
  getSettings: () => Promise<Settings>;
  cache: TranslationCache;
}): TranslationService {
  const limiter = createConcurrencyLimiter(MAX_CONCURRENT_REQUESTS);
  return {
    async translate(request) {
      const settings = await deps.getSettings();
      if (!hasApiKey(settings)) throw new TranslationFailure({ type: 'invalidKey' });
      const keys = await Promise.all(
        request.paragraphs.map((p) =>
          translationCacheKey(p.text, settings.model, settings.targetLanguage),
        ),
      );
      // A cache that cannot be read counts as all misses; translation still works without it.
      const cached = await deps.cache.getMany(keys).catch(() => keys.map(() => undefined));
      const misses = request.paragraphs.flatMap((p, i) =>
        cached[i] === undefined ? [{ index: i, text: p.text }] : [],
      );
      const result = [...cached];
      if (misses.length > 0) {
        const texts = misses.map((m) => m.text);
        const content = await limiter.run(() =>
          chatCompletion({
            apiKey: settings.apiKey,
            model: settings.model,
            messages: buildTranslationPrompt({
              targetLanguage: settings.targetLanguage,
              title: request.title,
              texts,
            }),
          }),
        );
        const translations = parseOrFail(content, texts.length);
        misses.forEach((m, j) => {
          result[m.index] = translations[j];
        });
        await deps.cache
          .setMany(misses.map((m, j) => [keys[m.index] as string, translations[j] as string]))
          .catch(() => {
            // A failed write only means the next request for these paragraphs is not cached.
          });
      }
      return Object.fromEntries(request.paragraphs.map((p, i) => [p.id, result[i] as string]));
    },
  };
}

function parseOrFail(content: string, expectedLength: number): string[] {
  try {
    return parseTranslations(content, expectedLength);
  } catch {
    throw new TranslationFailure({ type: 'badResponse' });
  }
}
