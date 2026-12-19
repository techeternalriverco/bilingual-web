import { createConcurrencyLimiter } from './concurrency-limiter';
import { chatCompletion } from './openrouter-chat';
import { hasApiKey, type Settings } from './settings';
import { type TranslationCache, translationCacheKey } from './translation-cache';
import { TranslationFailure } from './translation-failure';
import { buildTranslationPrompt, parseSubtitles, parseTranslations } from './translation-prompt';

export interface SourceParagraph {
  id: string;
  text: string;
}

export interface TranslateRequest {
  kind?: 'page' | 'subtitle';
  context?: string[];
  title: string;
  paragraphs: SourceParagraph[];
}

export type TranslateResponse = Record<string, string>;

export interface TranslationService {
  translate(request: TranslateRequest): Promise<TranslateResponse>;
}

export const MAX_CONCURRENT_REQUESTS = 4;

export function createTranslationService(deps: {
  getSettings: () => Promise<Settings>;
  cache: TranslationCache;
}): TranslationService {
  const limiter = createConcurrencyLimiter(MAX_CONCURRENT_REQUESTS);
  return {
    async translate(request) {
      const settings = await deps.getSettings();
      if (!hasApiKey(settings)) throw new TranslationFailure({ type: 'invalidKey' });
      if (request.kind === 'subtitle' && settings.targetLanguage === 'en') return {};
      const keys = await Promise.all(
        request.paragraphs.map((p) =>
          translationCacheKey(p.text, settings.model, settings.targetLanguage, request.kind),
        ),
      );
      const hits = await deps.cache.getMany(keys).catch(() => keys.map(() => undefined));
      const cached =
        request.kind === 'subtitle' ? hits.map((text) => (text?.trim() ? text : undefined)) : hits;
      const misses = request.paragraphs.flatMap((p, i) =>
        cached[i] === undefined ? [{ index: i, text: p.text }] : [],
      );
      const result = [...cached];
      if (misses.length > 0) {
        const texts = misses.map((m) => m.text);
        const content = await limiter.run<string | TranslateResponse>(async () => {
          if (request.kind === 'subtitle') {
            const current = await deps.getSettings();
            if (
              !hasApiKey(current) ||
              current.model !== settings.model ||
              current.targetLanguage !== settings.targetLanguage ||
              current.targetLanguage === 'en'
            )
              return {};
            if (current.apiKey !== settings.apiKey) {
              return Object.fromEntries(
                request.paragraphs.flatMap(({ id }, i) =>
                  cached[i] === undefined ? [] : [[id, cached[i]]],
                ),
              );
            }
          }
          return chatCompletion({
            apiKey: settings.apiKey,
            model: settings.model,
            messages: buildTranslationPrompt({
              targetLanguage: settings.targetLanguage,
              kind: request.kind,
              context: request.context,
              title: request.title,
              texts,
            }),
          });
        });
        if (typeof content !== 'string') return content;
        const translations = parseOrFail(content, texts.length, request.kind);
        const entries: [string, string][] = [];
        misses.forEach(({ index }, j) => {
          const translation = translations[j];
          const key = keys[index];
          if (translation === undefined || key === undefined) return;
          result[index] = translation;
          entries.push([key, translation]);
        });
        await deps.cache.setMany(entries).catch(() => {});
      }
      return Object.fromEntries(
        request.paragraphs.flatMap(({ id }, i) =>
          result[i] === undefined ? [] : [[id, result[i]]],
        ),
      );
    },
  };
}

function parseOrFail(
  content: string,
  expectedLength: number,
  kind: TranslateRequest['kind'],
): (string | undefined)[] {
  try {
    if (kind === 'subtitle') return parseSubtitles(content, expectedLength);
    return parseTranslations(content, expectedLength);
  } catch {
    throw new TranslationFailure({ type: 'badResponse' });
  }
}
