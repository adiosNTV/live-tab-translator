import { storage } from '#imports';

export type SessionStatus = 'idle' | 'connecting' | 'listening' | 'reconnecting' | 'error';

export interface SessionState {
  tabId: number | null;
  status: SessionStatus;
  message?: string;
  detectedLang?: string;
  /** Smoothed transcription-to-translation lag, for display. */
  lagMs?: number;
}

export const IDLE_SESSION: SessionState = { tabId: null, status: 'idle' };

/** session: storage survives service-worker restarts but not browser restarts, which matches a capture's lifetime. */
export const sessionItem = storage.defineItem<SessionState>('session:state', {
  fallback: IDLE_SESSION,
});
