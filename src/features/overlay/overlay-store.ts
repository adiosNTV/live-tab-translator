import type { SessionStatus } from '@/shared/session';

export interface OverlayState {
  text: string;
  status: SessionStatus;
  message?: string;
}

type Listener = () => void;

export const CLEAR_AFTER_MS = 4000;

/** Tiny external store the content script writes into and React reads with useSyncExternalStore. */
export function createOverlayStore(clearAfterMs = CLEAR_AFTER_MS) {
  let state: OverlayState = { text: '', status: 'listening' };
  let clearTimer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<Listener>();

  const set = (patch: Partial<OverlayState>) => {
    state = { ...state, ...patch };
    listeners.forEach((l) => l());
  };

  return {
    getState: () => state,
    subscribe(listener: Listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setText(text: string) {
      clearTimeout(clearTimer);
      set({ text });
      // Clear captions after a stretch of silence.
      clearTimer = setTimeout(() => set({ text: '' }), clearAfterMs);
    },
    setStatus(status: SessionStatus, message?: string) {
      set({ status, message });
    },
  };
}

export type OverlayStore = ReturnType<typeof createOverlayStore>;
