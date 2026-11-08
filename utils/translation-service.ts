import { createConcurrencyLimiter } from './concurrency-limiter';
import { chatCompletion } from './openrouter-chat';
import { hasApiKey, type Settings } from './settings';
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
  /** Translates one batch. Rejects when the batch fails; no partial result is returned. */
  translate(request: TranslateRequest): Promise<TranslateResponse>;
}

/** At most this many OpenRouter requests run at once. */
export const MAX_CONCURRENT_REQUESTS = 4;

/**
 * The background creates one service for all tabs, so its limiter caps requests across tabs.
 */
export function createTranslationService(deps: {
  getSettings: () => Promise<Settings>;
}): TranslationService {
  const limiter = createConcurrencyLimiter(MAX_CONCURRENT_REQUESTS);
  return {
    async translate(request) {
      const settings = await deps.getSettings();
      if (!hasApiKey(settings)) throw new Error('No OpenRouter API key is set');
      const texts = request.paragraphs.map((p) => p.text);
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
      const translations = parseTranslations(content, texts.length);
      return Object.fromEntries(
        request.paragraphs.map((p, i) => [p.id, translations[i] as string]),
      );
    },
  };
}
