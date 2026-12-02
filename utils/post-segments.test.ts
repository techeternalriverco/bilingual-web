import { describe, expect, it } from 'vitest';
import { segmentPostText } from './post-segments';

describe('segmentPostText', () => {
  it('keeps a one-paragraph post and distinguishes marker-only segments', () => {
    expect(segmentPostText('Only one')).toEqual([{ text: 'Only one', hasOwnText: true }]);
    expect(segmentPostText('<a1></a1>\n\n<e1/>\n \n👋 🕳️\n\nText <e2/>')).toEqual([
      { text: '<a1></a1>', hasOwnText: false },
      { text: '<e1/>', hasOwnText: false },
      { text: '👋 🕳️', hasOwnText: false },
      { text: 'Text <e2/>', hasOwnText: true },
    ]);
  });

  it('splits blank-line runs without splitting single line breaks or links', () => {
    expect(segmentPostText('One\nstill one\n\n\nA <a1>long\n\nlabel</a1>\n\nThree')).toEqual([
      { text: 'One\nstill one', hasOwnText: true },
      { text: 'A <a1>long\n\nlabel</a1>', hasOwnText: true },
      { text: 'Three', hasOwnText: true },
    ]);
  });
});
