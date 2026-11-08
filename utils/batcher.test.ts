import { describe, expect, it } from 'vitest';
import { toBatches } from './batcher';

function paragraphs(count: number, length = 10) {
  return Array.from({ length: count }, (_, i) => ({ id: String(i), text: 'x'.repeat(length) }));
}

describe('batcher', () => {
  it('splits 45 short paragraphs into batches of 20, 20, and 5 in order', () => {
    const batches = toBatches(paragraphs(45));

    expect(batches.map((b) => b.length)).toEqual([20, 20, 5]);
    expect(batches.flat().map((p) => p.id)).toEqual(paragraphs(45).map((p) => p.id));
  });

  it('never puts more than 2,000 characters of source text in a batch', () => {
    const batches = toBatches(paragraphs(10, 600));

    expect(batches.map((b) => b.length)).toEqual([3, 3, 3, 1]);
  });

  it('fills a batch up to exactly 2,000 characters', () => {
    const batches = toBatches(paragraphs(5, 1000));

    expect(batches.map((b) => b.length)).toEqual([2, 2, 1]);
  });

  it('sends a paragraph over 2,000 characters alone', () => {
    const input = [
      { id: 'a', text: 'short' },
      { id: 'big', text: 'x'.repeat(2001) },
      { id: 'b', text: 'short' },
    ];

    expect(toBatches(input).map((b) => b.map((p) => p.id))).toEqual([['a'], ['big'], ['b']]);
  });

  it('returns no batches for no paragraphs', () => {
    expect(toBatches([])).toEqual([]);
  });
});
