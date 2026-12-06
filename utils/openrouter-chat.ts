import { failureForStatus, TranslationFailure } from './translation-failure';

export const CHAT_COMPLETIONS_URL = 'https://openrouter.ai/api/v1/chat/completions';

/** A request still pending after this long is aborted and fails as `network`. */
export const CHAT_TIMEOUT_MS = 60_000;

export interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

/**
 * Sends one chat completion request and returns the first choice's message content.
 * Rejects with a `TranslationFailure`.
 */
export async function chatCompletion(options: {
  apiKey: string;
  model: string;
  messages: ChatMessage[];
}): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  try {
    let response: Response;
    try {
      response = await fetch(CHAT_COMPLETIONS_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${options.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model: options.model, messages: options.messages }),
        signal: controller.signal,
      });
    } catch {
      throw new TranslationFailure({ type: 'network' });
    }
    if (!response.ok) throw new TranslationFailure(failureForStatus(response.status));
    let body: { choices?: { message?: { content?: unknown } }[] };
    try {
      body = (await response.json()) as typeof body;
    } catch {
      // An aborted body read is a timeout; anything else is a body that is not JSON.
      throw new TranslationFailure({ type: controller.signal.aborted ? 'network' : 'badResponse' });
    }
    const content = body.choices?.[0]?.message?.content;
    if (typeof content !== 'string') throw new TranslationFailure({ type: 'badResponse' });
    return content;
  } finally {
    clearTimeout(timer);
  }
}
