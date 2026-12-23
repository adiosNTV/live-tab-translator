import { DEFAULT_LAYOUT, DEFAULT_STYLE, type CaptionStyle } from '@/shared/settings';
import { CaptionPreview } from './CaptionPreview';

const FONTS = [
  { label: 'System', value: 'system-ui, sans-serif' },
  { label: 'Sans-serif', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Serif', value: 'Georgia, "Times New Roman", serif' },
  { label: 'Monospace', value: 'ui-monospace, Consolas, monospace' },
];

interface Props {
  style: CaptionStyle;
  onChange(style: CaptionStyle): void;
}

export function StyleSection({ style, onChange }: Props) {
  const set = <K extends keyof CaptionStyle>(key: K, value: CaptionStyle[K]) => onChange({ ...style, [key]: value });

  return (
    <section>
      <h2>Caption style</h2>
      <div className="grid">
        <label>
          Font size ({style.fontSizePx}px)
          <input type="range" min={12} max={48} value={style.fontSizePx} onChange={(e) => set('fontSizePx', Number(e.target.value))} />
        </label>
        <label>
          Font
          <select value={style.fontFamily} onChange={(e) => set('fontFamily', e.target.value)}>
            {FONTS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Text colour
          <input type="color" value={style.textColor} onChange={(e) => set('textColor', e.target.value)} />
        </label>
        <label>
          Background colour
          <input type="color" value={style.bgColor} onChange={(e) => set('bgColor', e.target.value)} />
        </label>
        <label>
          Background opacity ({Math.round(style.bgOpacity * 100)}%)
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(style.bgOpacity * 100)}
            onChange={(e) => set('bgOpacity', Number(e.target.value) / 100)}
          />
        </label>
      </div>
      <CaptionPreview style={style} layout={DEFAULT_LAYOUT} />
      <button type="button" onClick={() => onChange(DEFAULT_STYLE)}>
        Reset to default
      </button>
    </section>
  );
}
