import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  DEFAULT_LAYOUT,
  DEFAULT_STYLE,
  layoutItem,
  loadSettings,
  settingsItem,
  type CaptionStyle,
  type OverlayLayout,
} from '@/shared/settings';
import type { OverlayStore } from '../overlay-store';
import { CaptionOverlay } from './CaptionOverlay';

const STATUS_TEXT: Partial<Record<string, string>> = {
  connecting: 'Connecting…',
  reconnecting: 'Reconnecting…',
};

/** Content-script root: wires the overlay to stored style/layout and the live caption store. */
export function OverlayApp({ store }: { store: OverlayStore }) {
  const { text, status, message } = useSyncExternalStore(store.subscribe, store.getState);
  const [style, setStyle] = useState<CaptionStyle>(DEFAULT_STYLE);
  const [layout, setLayout] = useState<OverlayLayout>(DEFAULT_LAYOUT);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    loadSettings().then((s) => setStyle(s.style));
    layoutItem.getValue().then(setLayout);
    const unwatchSettings = settingsItem.watch(() => loadSettings().then((s) => setStyle(s.style)));
    const unwatchLayout = layoutItem.watch((l) => l && setLayout(l));
    return () => {
      unwatchSettings();
      unwatchLayout();
    };
  }, []);

  const saveLayout = useCallback((l: OverlayLayout) => {
    setLayout(l);
    void layoutItem.setValue(l);
  }, []);

  const statusText = status === 'error' ? message : STATUS_TEXT[status];
  if (dismissed || (!text && !statusText)) return null;

  return (
    <CaptionOverlay
      text={text}
      statusText={statusText}
      style={style}
      layout={layout}
      onLayoutChange={saveLayout}
      onDismiss={() => setDismissed(true)}
    />
  );
}
