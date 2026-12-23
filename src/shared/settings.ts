import { storage } from '#imports';

export type EngineMode = 'context' | 'translate';

export interface CaptionStyle {
  fontSizePx: number;
  textColor: string;
  bgColor: string;
  /** 0..1 */
  bgOpacity: number;
  fontFamily: string;
}

export interface Settings {
  engine: EngineMode;
  targetLang: string;
  /** Optional names/terms, one per line ("source = translation"). Never required. */
  glossary: string;
  models: Record<EngineMode, string>;
  style: CaptionStyle;
}

/** Caption box centre as a fraction of the viewport, plus scale. Fractions survive resolution changes. */
export interface OverlayLayout {
  x: number;
  y: number;
  scale: number;
}

export const DEFAULT_STYLE: CaptionStyle = {
  fontSizePx: 22,
  textColor: '#ffffff',
  bgColor: '#000000',
  bgOpacity: 0.6,
  fontFamily: 'system-ui, sans-serif',
};

export const DEFAULT_SETTINGS: Settings = {
  // Live Translate is the default: it translates while people talk instead of waiting for pauses (lowest lag).
  engine: 'translate',
  targetLang: 'vi',
  glossary: '',
  // Model ids change often; editable under Options → Advanced.
  models: { context: 'gemini-4-live', translate: 'gemini-4-live-translate' },
  style: DEFAULT_STYLE,
};

export const DEFAULT_LAYOUT: OverlayLayout = { x: 0.5, y: 0.85, scale: 1 };

export const settingsItem = storage.defineItem<Settings>('sync:settings', {
  fallback: DEFAULT_SETTINGS,
});

export const layoutItem = storage.defineItem<OverlayLayout>('sync:overlayLayout', {
  fallback: DEFAULT_LAYOUT,
});

/** Kept in local (not sync) storage so the key never leaves this machine except in requests to Google. */
export const apiKeyItem = storage.defineItem<string>('local:geminiApiKey', { fallback: '' });

/** Merges stored settings over defaults so settings saved by older versions gain new fields. */
export async function loadSettings(): Promise<Settings> {
  const stored = await settingsItem.getValue();
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    models: { ...DEFAULT_SETTINGS.models, ...stored.models },
    style: { ...DEFAULT_STYLE, ...stored.style },
  };
}
