import { chatCompletion } from './openrouter-translate';
import type { TranslateRequest, TranslateResponse } from './page-translator';
import { hasApiKey, type Settings } from './settings';
import { buildTranslationPrompt, parseTranslations } from './translation-prompt';

export interface TranslationService {
  /** Translates one batch. Rejects when the batch fails; no partial result is returned. */
  translate(request: TranslateRequest): Promise<TranslateResponse>;
}

export function createTranslationService(deps: {
  getSettings: () => Promise<Settings>;
}): TranslationService {
  return {
    async translate(request) {
      const settings = await deps.getSettings();
      if (!hasApiKey(settings)) throw new Error('No OpenRouter API key is set');
      const texts = request.paragraphs.map((p) => p.text);
      const content = await chatCompletion({
        apiKey: settings.apiKey,
        model: settings.model,
        messages: buildTranslationPrompt({
          targetLanguage: settings.targetLanguage,
          title: request.title,
          texts,
        }),
      });
      const translations = parseTranslations(content, texts.length);
      return Object.fromEntries(
        request.paragraphs.map((p, i) => [p.id, translations[i] as string]),
      );
    },
  };
}
