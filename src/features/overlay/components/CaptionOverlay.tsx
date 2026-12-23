import type { CaptionStyle, OverlayLayout } from '@/shared/settings';
import { useDragScale } from '../hooks/useDragScale';
import { hexToRgba } from '@/shared/lib/color';

export interface CaptionOverlayProps {
  text: string;
  /** Shown in smaller type when there is no caption, e.g. an error. */
  statusText?: string;
  style: CaptionStyle;
  layout: OverlayLayout;
  onLayoutChange(layout: OverlayLayout): void;
  onDismiss?(): void;
}

export function CaptionOverlay({ text, statusText, style, layout, onLayoutChange, onDismiss }: CaptionOverlayProps) {
  const { live, boxRef, onMovePointerDown, onResizePointerDown } = useDragScale(layout, onLayoutChange);

  return (
    <div
      ref={boxRef}
      className="ltt-box"
      role="status"
      aria-live="polite"
      aria-label="Translated captions"
      style={{
        left: `${live.x * 100}%`,
        top: `${live.y * 100}%`,
        transform: `translate(-50%, -50%) scale(${live.scale})`,
        background: hexToRgba(style.bgColor, style.bgOpacity),
        color: style.textColor,
        fontSize: style.fontSizePx,
        fontFamily: style.fontFamily,
      }}
      onPointerDown={onMovePointerDown}
    >
      <div className="ltt-lines">
        {text ? <span>{text}</span> : <span className="ltt-status">{statusText}</span>}
      </div>
      {onDismiss && (
        <button
          type="button"
          className="ltt-close"
          aria-label="Hide captions"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onDismiss}
        >
          ×
        </button>
      )}
      <div className="ltt-resize" aria-hidden="true" onPointerDown={onResizePointerDown} />
    </div>
  );
}
