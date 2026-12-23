import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { OverlayLayout } from '@/shared/settings';
import { clampCenter, clampScale, moveBy, scaleFromHandleDrag } from '../lib/geometry';

const WHEEL_COMMIT_DELAY_MS = 300;

const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });

/**
 * Drag-to-move, corner-handle and Ctrl+wheel scaling. Updates are local while gesturing and committed
 * once at the end, which keeps chrome.storage.sync under its write quota.
 */
export function useDragScale(layout: OverlayLayout, onCommit: (layout: OverlayLayout) => void) {
  const [live, setLive] = useState(layout);
  const boxRef = useRef<HTMLDivElement>(null);
  const liveRef = useRef(live);
  liveRef.current = live;

  // Follow external changes (e.g. the layout was moved in another tab).
  useEffect(() => setLive(layout), [layout]);

  const boxSize = () => {
    const rect = boxRef.current?.getBoundingClientRect();
    return { width: rect?.width ?? 0, height: rect?.height ?? 0 };
  };

  const clamped = (next: OverlayLayout): OverlayLayout => ({ ...next, ...clampCenter(next, boxSize(), viewport()) });

  const startGesture = useCallback(
    (kind: 'move' | 'resize') => (e: ReactPointerEvent<HTMLElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const target = e.currentTarget;
      target.setPointerCapture?.(e.pointerId);
      const start = { x: e.clientX, y: e.clientY, layout: liveRef.current, width: boxSize().width };
      let latest = start.layout;

      const onMove = (ev: PointerEvent) => {
        const dx = ev.clientX - start.x;
        const dy = ev.clientY - start.y;
        const next =
          kind === 'move'
            ? moveBy(start.layout, dx, dy, viewport())
            : { ...start.layout, scale: scaleFromHandleDrag(start.layout.scale, start.width, dx) };
        latest = clamped(next);
        setLive(latest);
      };
      const onEnd = () => {
        target.removeEventListener('pointermove', onMove);
        target.removeEventListener('pointerup', onEnd);
        target.removeEventListener('pointercancel', onEnd);
        onCommit(latest);
      };
      target.addEventListener('pointermove', onMove);
      target.addEventListener('pointerup', onEnd);
      target.addEventListener('pointercancel', onEnd);
    },
    [onCommit],
  );

  // Ctrl+wheel scaling needs a non-passive listener to stop the page from zooming.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let commitTimer: ReturnType<typeof setTimeout> | undefined;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const next = clamped({ ...liveRef.current, scale: clampScale(liveRef.current.scale * (1 - e.deltaY * 0.001)) });
      setLive(next);
      clearTimeout(commitTimer);
      commitTimer = setTimeout(() => onCommit(next), WHEEL_COMMIT_DELAY_MS);
    };
    box.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      box.removeEventListener('wheel', onWheel);
      clearTimeout(commitTimer);
    };
  }, [onCommit]);

  // Keep the box on screen when the window shrinks (not persisted; the stored fraction still applies).
  useEffect(() => {
    const onResize = () => setLive((l) => clamped(l));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return { live, boxRef, onMovePointerDown: startGesture('move'), onResizePointerDown: startGesture('resize') };
}
