import type { OverlayLayout } from '@/shared/settings';

export const MIN_SCALE = 0.5;
export const MAX_SCALE = 3;

export interface Size {
  width: number;
  height: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function clampScale(scale: number): number {
  return clamp(scale, MIN_SCALE, MAX_SCALE);
}

/** Keeps a box (rendered size, px) centred at fractional (x, y) fully inside the viewport. */
export function clampCenter(pos: { x: number; y: number }, box: Size, viewport: Size): { x: number; y: number } {
  const axis = (v: number, boxLen: number, viewLen: number) => {
    const half = viewLen > 0 ? boxLen / 2 / viewLen : 0;
    return half >= 0.5 ? 0.5 : clamp(v, half, 1 - half);
  };
  return { x: axis(pos.x, box.width, viewport.width), y: axis(pos.y, box.height, viewport.height) };
}

/** Moves a fractional position by a pointer delta in px. */
export function moveBy(layout: OverlayLayout, dx: number, dy: number, viewport: Size): OverlayLayout {
  return {
    ...layout,
    x: viewport.width ? layout.x + dx / viewport.width : layout.x,
    y: viewport.height ? layout.y + dy / viewport.height : layout.y,
  };
}

/**
 * Scale after dragging the bottom-right handle by dx px. The box is centred,
 * so its width grows by 2·dx.
 */
export function scaleFromHandleDrag(startScale: number, startWidth: number, dx: number): number {
  if (startWidth <= 0) return startScale;
  return clampScale((startScale * (startWidth + 2 * dx)) / startWidth);
}
