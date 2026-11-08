export const CHAT_COMPLETIONS_URL = 'https://openrouter.ai/api/v1/chat/completions';

export interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

/** Sends one chat completion request and returns the first choice's message content. */
export async function chatCompletion(options: {
  apiKey: string;
  model: string;
  messages: ChatMessage[];
}): Promise<string> {
  const response = await fetch(CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ model: options.model, messages: options.messages }),
  });
  if (!response.ok) throw new Error(`Chat completion request failed: ${response.status}`);
  const body = (await response.json()) as {
    choices?: { message?: { content?: unknown } }[];
  };
  const content = body.choices?.[0]?.message?.content;
  if (typeof content !== 'string') throw new Error('Chat completion response has no content');
  return content;
}
