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
        'Use the following context to keep terminology and pronouns consistent. It is context only: do not translate, number or return it.',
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
    subtitle
      ? 'Reply with only a JSON array of numbered objects [{"n": number, "text": string}]. Use only the input numbers n, each exactly once, with its translated text. Do not merge captions.'
      : 'Reply with only a JSON array of strings: the translation of each item, in the same order, with exactly as many items as the input.',
  );
  return [
    { role: 'system', content: lines.join('\n') },
    {
      role: 'user',
      content: JSON.stringify(options.texts.map((text, index) => ({ n: index + 1, text }))),
    },
  ];
}

function* subtitleArrays(content: string) {
  const stack: number[] = [];
  const ends = new Map<number, number>();
  for (const match of content.matchAll(/"(?:[^"\\\r\n]|\\.)*"|[[\]{}]/g)) {
    const token = match[0];
    if (token === '[' || token === '{') stack.push(match.index);
    else if (token === ']' || token === '}') {
      const start = stack.pop();
      if (start !== undefined) ends.set(start, match.index + 1);
    }
  }
  for (let start = 0; start < content.length; start++) {
    const end = ends.get(start);
    if (end === undefined) continue;
    let value: unknown;
    try {
      value = JSON.parse(content.slice(start, end));
    } catch {
      continue;
    }
    if (Array.isArray(value))
      yield { items: value, fenced: /```(?:json)?\s*$/i.test(content.slice(0, start)) };
    start = end - 1;
  }
}

export function parseSubtitles(content: string, count: number): (string | undefined)[] {
  let fallback: (string | undefined)[] | undefined;
  for (const { items, fenced } of subtitleArrays(content)) {
    const translations = alignSubtitles(items, count);
    if (!translations.length) continue;
    if (fenced) return translations;
    fallback ??= translations;
  }
  if (fallback) return fallback;
  throw new Error('Missing subtitle translations');
}

function alignSubtitles(items: unknown[], count: number) {
  if (
    items.length === count &&
    items.every((item) => typeof item === 'string') &&
    items.some((text) => text.trim())
  )
    return items.map((text) => (text.trim() ? text : undefined));
  const translations: string[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object' || !('n' in item) || !('text' in item)) continue;
    const { n, text } = item;
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > count) continue;
    if (typeof text === 'string' && text.trim()) translations[n - 1] ??= text;
  }
  return translations;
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
