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
  let fence = '';
  let offset = 0;
  for (const match of content.matchAll(/^[ \t]*(`{3,}|~{3,})[ \t]*([\w+-]*)[ \t]*\r?$/gm)) {
    const marker = match[1] as string;
    if (fence && (!marker.startsWith(fence) || match[2]?.trim())) continue;
    yield* scanArrays(content.slice(offset, match.index), Boolean(fence));
    fence = fence ? '' : marker;
    offset = match.index + match[0].length;
  }
  yield* scanArrays(content.slice(offset), Boolean(fence));
}

function* scanArrays(content: string, fenced: boolean) {
  const scalar = /"(?:[^"\\\r\n]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[\s,:]+/y;
  let depth = 0;
  let start = 0;
  let lastString = -1;
  for (let i = 0; i < content.length; i++) {
    const token = content[i];
    if (token === '[' || token === '{') {
      if (depth === 0) start = i;
      depth++;
      continue;
    }
    if (!depth) continue;
    if (token !== ']' && token !== '}') {
      scalar.lastIndex = i;
      if (scalar.test(content)) {
        if (token === '"') lastString = i;
        i = scalar.lastIndex - 1;
      } else {
        if (lastString > start) i = lastString;
        depth = 0;
      }
      continue;
    }
    depth--;
    if (depth || token !== ']') continue;
    let value: unknown;
    try {
      value = JSON.parse(content.slice(start, i + 1));
    } catch {
      continue;
    }
    if (Array.isArray(value))
      yield {
        items: value,
        fenced: fenced || /(?:`{3,}|~{3,})[ \t]*(?:json)?[ \t]*$/i.test(content.slice(0, start)),
      };
  }
}

export function parseSubtitles(content: string, texts: string[]): (string | undefined)[] {
  let best: { priority: number; translations: (string | undefined)[] } | undefined;
  for (const { items, fenced } of subtitleArrays(content)) {
    const translations = alignSubtitles(items, texts.length);
    if (!translations.length) continue;
    const numbered = !items.every((item) => typeof item === 'string');
    const echo = texts.every((text, i) => translations[i] === text);
    const priority = (fenced ? 4 : 0) + (numbered ? 2 : 0) + (echo ? 0 : 1);
    if (!best || priority > best.priority) best = { priority, translations };
  }
  if (best) return best.translations;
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
