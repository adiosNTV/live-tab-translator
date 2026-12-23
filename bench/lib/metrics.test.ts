import { describe, expect, it } from 'vitest';
import { longestCaptionGap, percentile, proxyLags, sentenceLags } from './metrics';

describe('bench metrics', () => {
  it('attributes translations to the sentence window they arrive in', () => {
    const sentences = [
      { start: 0, end: 2000, text: 'a' },
      { start: 5000, end: 7000, text: 'b' },
    ];
    const translations = [
      { t: 1200, text: 'x' },
      { t: 3100, text: 'y' },
      { t: 8000, text: 'z' },
    ];
    expect(sentenceLags(sentences, translations)).toEqual([
      { first: 1200, end: 1100 },
      { first: 3000, end: 1000 },
    ]);
    expect(sentenceLags([{ start: 0, end: 1, text: 'q' }], [])).toEqual([{ first: null, end: null }]);
  });

  it('measures source → next translation, once per burst', () => {
    const sources = [
      { t: 100, text: 'he' },
      { t: 300, text: 'llo' },
      { t: 2000, text: 'next' },
    ];
    const translations = [
      { t: 900, text: 'xin' },
      { t: 950, text: 'chào' },
      { t: 3500, text: 'tiếp' },
    ];
    expect(proxyLags(sources, translations)).toEqual([800, 1500]);
  });

  it('finds the longest caption silence during audio, including the start and end', () => {
    expect(longestCaptionGap([{ t: 1000, text: 'a' }, { t: 5000, text: 'b' }, { t: 9000, text: 'late' }], 6000)).toBe(4000);
    expect(longestCaptionGap([], 3000)).toBe(3000);
  });

  it('computes nearest-rank percentiles', () => {
    expect(percentile([5, 1, 3, 2, 4], 50)).toBe(3);
    expect(percentile([5, 1, 3, 2, 4], 90)).toBe(5);
    expect(percentile([], 50)).toBeNull();
  });
});
