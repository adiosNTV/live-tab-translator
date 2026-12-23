import { browser, defineBackground } from '#imports';
import type { PageContext } from '@/shared/page-context/collect-page-context';
import { sendRuntime, sendToTab, type CommandResult, type RuntimeMessage } from '@/shared/messaging';
import { IDLE_SESSION, sessionItem, type SessionState } from '@/shared/session';
import { apiKeyItem, loadSettings } from '@/shared/settings';

const OFFSCREEN_PATH = '/offscreen.html';
const CONTENT_SCRIPT_FILE = '/content-scripts/overlay.js';

/**
 * In-memory copy of the captioned tab so each caption (several per second) skips a storage read.
 * Storage stays the source of truth: the service worker can restart and lose this.
 */
let cachedTabId: number | null | undefined;
async function activeTabId(): Promise<number | null> {
  cachedTabId ??= (await sessionItem.getValue()).tabId;
  return cachedTabId;
}

async function saveSession(state: SessionState): Promise<void> {
  cachedTabId = state.tabId;
  await sessionItem.setValue(state);
}

async function closeOffscreen(): Promise<void> {
  // Closing the document stops the capture and the Gemini socket with it.
  if (await browser.offscreen.hasDocument()) await browser.offscreen.closeDocument();
}

async function setBadge(on: boolean): Promise<void> {
  await browser.action.setBadgeText({ text: on ? 'ON' : '' });
  if (on) await browser.action.setBadgeBackgroundColor({ color: '#d93025' });
}

/** Asks the tab for its metadata; injects the overlay script first if the tab predates the extension. */
async function getPageContext(tabId: number): Promise<PageContext | null> {
  const ask = () => sendToTab<PageContext>(tabId, { type: 'page/getContext' });
  let context = await ask();
  if (!context) {
    try {
      await browser.scripting.executeScript({ target: { tabId }, files: [CONTENT_SCRIPT_FILE] });
      context = await ask();
    } catch {
      /* restricted page (chrome://, Web Store): captions can't be shown there */
    }
  }
  return context ?? null;
}

async function stopSession(): Promise<void> {
  const tabId = await activeTabId();
  if (tabId != null) await sendToTab(tabId, { type: 'overlay/hide' });
  await closeOffscreen();
  await saveSession(IDLE_SESSION);
  await setBadge(false);
}

async function startSession(tabId: number, streamId: string): Promise<void> {
  const apiKey = await apiKeyItem.getValue();
  if (!apiKey) throw new Error('Add your Gemini API key in Settings first.');
  await stopSession(); // one session at a time

  const [settings, pageContext] = await Promise.all([loadSettings(), getPageContext(tabId)]);
  await browser.offscreen.createDocument({
    url: OFFSCREEN_PATH,
    reasons: [browser.offscreen.Reason.USER_MEDIA],
    justification: 'Capture the current tab audio for live translated captions.',
  });
  await saveSession({ tabId, status: 'connecting' });
  await setBadge(true);
  void sendRuntime({ target: 'offscreen', type: 'offscreen/start', streamId, apiKey, settings, pageContext });
}

async function handleStatus(msg: Extract<RuntimeMessage, { type: 'status' }>): Promise<void> {
  const current = await sessionItem.getValue();
  if (current.tabId == null) return;
  await sendToTab(current.tabId, { type: 'overlay/status', status: msg.status, message: msg.message });
  if (msg.status === 'error') {
    // Fatal: release the capture so the tab plays normally again.
    await closeOffscreen();
    await setBadge(false);
    await saveSession({ tabId: null, status: 'error', message: msg.message });
    return;
  }
  await saveSession({
    ...current,
    status: msg.status,
    message: msg.message,
    detectedLang: msg.detectedLang ?? current.detectedLang,
    lagMs: msg.lagMs ?? current.lagMs,
  });
}

function reply(work: Promise<void>, sendResponse: (r: CommandResult) => void): true {
  work
    .then(() => sendResponse({ ok: true }))
    .catch((e: unknown) => sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) }));
  return true; // keep the channel open for the async response
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((raw, sender, sendResponse) => {
    const msg = raw as RuntimeMessage;
    switch (msg.type) {
      case 'session/start':
        return reply(startSession(msg.tabId, msg.streamId), sendResponse);
      case 'session/stop':
        return reply(stopSession(), sendResponse);
      case 'session/retarget':
        return reply(
          sendRuntime({ target: 'offscreen', type: 'offscreen/retarget', targetLang: msg.targetLang }).then(() => {}),
          sendResponse,
        );
      case 'session/isActiveForMe':
        sessionItem.getValue().then((s) => sendResponse(s.tabId != null && s.tabId === sender.tab?.id));
        return true;
      case 'caption':
        activeTabId().then((tabId) => tabId != null && sendToTab(tabId, { type: 'overlay/caption', text: msg.text }));
        return;
      case 'status':
        void handleStatus(msg);
        return;
    }
  });

  browser.tabs.onRemoved.addListener(async (tabId) => {
    if ((await activeTabId()) === tabId) await stopSession();
  });
});
