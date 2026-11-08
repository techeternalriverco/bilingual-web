export const MAX_BATCH_PARAGRAPHS = 20;
export const MAX_BATCH_CHARACTERS = 2000;

/**
 * Groups paragraphs, in order, into batches of at most 20 paragraphs and 2,000 characters of
 * source text. A paragraph longer than 2,000 characters is a batch on its own.
 */
export function toBatches<T extends { text: string }>(paragraphs: T[]): T[][] {
  const batches: T[][] = [];
  let current: T[] = [];
  let characters = 0;
  for (const paragraph of paragraphs) {
    const length = paragraph.text.length;
    const full =
      current.length === MAX_BATCH_PARAGRAPHS || characters + length > MAX_BATCH_CHARACTERS;
    if (current.length > 0 && full) {
      batches.push(current);
      current = [];
      characters = 0;
    }
    current.push(paragraph);
    characters += length;
  }
  if (current.length > 0) batches.push(current);
  return batches;
}
