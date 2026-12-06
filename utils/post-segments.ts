import { comparableText } from './inline-translation';
import { EMOJI } from './paragraph-collector';

export interface PostSegment {
  text: string;
  hasOwnText: boolean;
}

/** Splits collected post text without breaking the numbered link markers it contains. */
export function segmentPostText(text: string): PostSegment[] {
  const segments: PostSegment[] = [];
  const openLinks = new Set<string>();
  let start = 0;
  function append(end: number) {
    const segment = text.slice(start, end).trim();
    if (!segment) return;
    const plain = comparableText(segment);
    const hasOwnText = plain.length > 0 && !EMOJI.test(plain.replaceAll(' ', ''));
    segments.push({ text: segment, hasOwnText });
  }

  for (const token of text.matchAll(/<(\/?)(a\d+)>|\n(?:[^\S\n]*\n)+/g)) {
    const [value, closing, link] = token;
    if (link) {
      if (closing) openLinks.delete(link);
      else openLinks.add(link);
    } else if (!openLinks.size) {
      append(token.index);
      start = token.index + value.length;
    }
  }
  append(text.length);
  return segments;
}
