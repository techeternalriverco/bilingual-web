export const MAX_BATCH_PARAGRAPHS = 20;
export const MAX_BATCH_CHARACTERS = 2000;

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

export const BATCH_DEBOUNCE_MS = 100;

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
