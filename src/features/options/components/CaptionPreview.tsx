import type { CaptionStyle, OverlayLayout } from '@/shared/settings';
import { hexToRgba } from '@/shared/lib/color';

/** Static look-alike of the overlay for the settings page. */
export function CaptionPreview({ style, layout }: { style: CaptionStyle; layout: OverlayLayout }) {
  return (
    <div className="preview" aria-label="Caption preview">
      <div
        className="preview-caption"
        style={{
          left: `${layout.x * 100}%`,
          top: `${layout.y * 100}%`,
          background: hexToRgba(style.bgColor, style.bgOpacity),
          color: style.textColor,
          fontSize: style.fontSizePx,
          fontFamily: style.fontFamily,
        }}
      >
        Xin chào, đây là phụ đề được dịch trực tiếp
      </div>
    </div>
  );
}
