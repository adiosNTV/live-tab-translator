import { browser } from '#imports';
import type { SessionState } from './session';
import type { Settings } from './settings';
import type { PageContext } from '@/shared/page-context/collect-page-context';

/** Popup → background */
export type PopupMessage =
  | { type: 'session/start'; tabId: number; streamId: string }
  | { type: 'session/stop' }
  | { type: 'session/retarget'; targetLang: string };

/** Background → offscreen. `target` lets the offscreen doc ignore broadcasts meant for others. */
export type OffscreenCommand =
  | {
      target: 'offscreen';
      type: 'offscreen/start';
      streamId: string;
      apiKey: string;
      settings: Settings;
      pageContext: PageContext | null;
    }
  | { target: 'offscreen'; type: 'offscreen/retarget'; targetLang: string };

/** Offscreen → background */
export type OffscreenEvent =
  | { target: 'background'; type: 'caption'; text: string }
  | {
      target: 'background';
      type: 'status';
      status: SessionState['status'];
      message?: string;
      detectedLang?: string;
      lagMs?: number;
    };

/** Background → content script */
export type ContentMessage =
  | { type: 'overlay/caption'; text: string }
  | { type: 'overlay/status'; status: SessionState['status']; message?: string }
  | { type: 'overlay/hide' }
  | { type: 'page/getContext' };

/** Content script → background */
export type ContentRequest = { type: 'session/isActiveForMe' };

/** Background's reply to popup commands. */
export type CommandResult = { ok: true } | { ok: false; error: string };

export type RuntimeMessage = PopupMessage | OffscreenCommand | OffscreenEvent | ContentRequest;

export function sendRuntime<T = unknown>(message: RuntimeMessage): Promise<T> {
  return browser.runtime.sendMessage(message);
}

export function sendToTab<T = unknown>(tabId: number, message: ContentMessage): Promise<T | undefined> {
  // The tab may have no content script (chrome:// pages, still loading); captions are best-effort.
  return browser.tabs.sendMessage(tabId, message).catch(() => undefined);
}
