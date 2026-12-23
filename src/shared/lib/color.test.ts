import { describe, expect, it } from 'vitest';
import { hexToRgba } from './color';

describe('hexToRgba', () => {
  it('builds rgba colours with a safe fallback', () => {
    expect(hexToRgba('#ff8000', 0.5)).toBe('rgba(255, 128, 0, 0.5)');
    expect(hexToRgba('nope', 0.6)).toBe('rgba(0, 0, 0, 0.6)');
  });
});
