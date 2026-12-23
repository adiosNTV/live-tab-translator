import { describe, expect, it } from 'vitest';
import { clampCenter, clampScale, moveBy, scaleFromHandleDrag } from './geometry';

const viewport = { width: 1000, height: 500 };

describe('geometry', () => {
  it('clamps scale to 50%–300%', () => {
    expect(clampScale(0.1)).toBe(0.5);
    expect(clampScale(5)).toBe(3);
    expect(clampScale(1.2)).toBe(1.2);
  });

  it('keeps the box inside the viewport', () => {
    const box = { width: 200, height: 100 };
    expect(clampCenter({ x: 0, y: 1 }, box, viewport)).toEqual({ x: 0.1, y: 0.9 });
    expect(clampCenter({ x: 0.5, y: 0.5 }, box, viewport)).toEqual({ x: 0.5, y: 0.5 });
  });

  it('centres a box larger than the viewport', () => {
    expect(clampCenter({ x: 0.9, y: 0.9 }, { width: 2000, height: 50 }, viewport).x).toBe(0.5);
  });

  it('converts pointer deltas to fractions', () => {
    expect(moveBy({ x: 0.5, y: 0.5, scale: 1 }, 100, -50, viewport)).toEqual({ x: 0.6, y: 0.4, scale: 1 });
  });

  it('scales from the corner handle relative to the centred width', () => {
    expect(scaleFromHandleDrag(1, 200, 50)).toBe(1.5);
    expect(scaleFromHandleDrag(1, 200, -100)).toBe(0.5);
    expect(scaleFromHandleDrag(1, 0, 50)).toBe(1);
  });
});
