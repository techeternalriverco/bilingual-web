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

/** Pending paragraphs are flushed this long after the last one arrives. */
export const BATCH_DEBOUNCE_MS = 100;

/**
 * Collects paragraphs as they arrive and hands them to `send` as batches: full batches go out
 * at once, the remainder after a 100 ms debounce. `cancel` drops everything still pending.
 */
export function createDebouncedBatcher<T extends { text: string }>(send: (batch: T[]) => void) {
  let pending: T[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;

  function flush() {
    timer = undefined;
    const batches = toBatches(pending);
    pending = [];
    batches.forEach(send);
  }

  return {
    add(paragraph: T) {
      pending.push(paragraph);
      const batches = toBatches(pending);
      const last = batches.at(-1) ?? [];
      // Every batch but the last is full; the last is full once it reaches either limit.
      const lastCharacters = last.reduce((sum, p) => sum + p.text.length, 0);
      const lastFull =
        last.length === MAX_BATCH_PARAGRAPHS || lastCharacters >= MAX_BATCH_CHARACTERS;
      const full = lastFull ? batches : batches.slice(0, -1);
      if (full.length > 0) {
        pending = full.length === batches.length ? [] : last;
        full.forEach(send);
      }
      clearTimeout(timer);
      timer = pending.length > 0 ? setTimeout(flush, BATCH_DEBOUNCE_MS) : undefined;
    },
    cancel() {
      clearTimeout(timer);
      timer = undefined;
      pending = [];
    },
  };
}
