import { TARGET_LANGUAGES, type TargetLanguage } from './languages';
import { messages } from './messages';
import type { ChatMessage } from './openrouter-chat';

function languageLabel(code: string): string {
  const name = (TARGET_LANGUAGES as readonly string[]).includes(code)
    ? messages.languageNames[code as TargetLanguage]
    : undefined;
  return name ? `${name} (${code})` : code;
}

export function buildTranslationPrompt(options: {
  kind?: 'page' | 'subtitle';
  context?: string[];
  targetLanguage: string;
  title: string;
  texts: string[];
}): ChatMessage[] {
  const subtitle = options.kind === 'subtitle';
  const lines = subtitle
    ? [
        `Translate spoken video captions into ${languageLabel(options.targetLanguage)}.`,
        'Detect the source language yourself. Translate naturally and concisely for on-screen readability.',
        'Use the following context to keep terminology and pronouns consistent. It is context only: do not translate or return it.',
        `Video title: ${JSON.stringify(options.title)}`,
      ]
    : [
        `You translate web page paragraphs into ${languageLabel(options.targetLanguage)}.`,
        'Detect the source language of each paragraph yourself.',
        'The text may contain <aN>…</aN> link markers and <eN/> emoji markers. Keep every marker exactly once.',
        'Put each link marker around the translated words it belongs to, and keep each emoji marker at the matching place.',
        'Leave text inside a link marker unchanged when it is an @mention, #hashtag, $cashtag, or URL.',
        "Keep each paragraph's line breaks (\\n) and blank lines in the same places in its translation.",
      ];
  if (subtitle) {
    const context = options.context?.filter((line) => line.trim());
    if (context?.length) lines.push(`Preceding captions: ${JSON.stringify(context)}`);
  }
  if (options.targetLanguage === 'zh-TW') {
    lines.push(
      'Write Traditional Chinese as used in Taiwan: use Taiwan vocabulary and Taiwan punctuation (full-width marks such as ，。「」).',
    );
  }
  if (!subtitle) {
    lines.push(
      `The page title, for context only (do not translate it): ${JSON.stringify(options.title)}`,
    );
  }
  lines.push(
    'The user message is a JSON array of objects {"n": number, "text": string}.',
    'Reply with only a JSON array of strings: the translation of each item, in the same order, with exactly as many items as the input.',
  );
  return [
    { role: 'system', content: lines.join('\n') },
    {
      role: 'user',
      content: JSON.stringify(options.texts.map((text, index) => ({ n: index + 1, text }))),
    },
  ];
}

export function parseTranslations(content: string, expectedLength: number): string[] {
  const unfenced = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  const parsed: unknown = JSON.parse(unfenced);
  if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'string')) {
    throw new Error('Translation reply is not a JSON array of strings');
  }
  if (parsed.length !== expectedLength) {
    throw new Error(`Translation reply has ${parsed.length} items, expected ${expectedLength}`);
  }
  return parsed;
}
