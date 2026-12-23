import { browser } from '#imports';
import { sendRuntime, type CommandResult, type PopupMessage } from '@/shared/messaging';

async function command(message: PopupMessage): Promise<void> {
  const result = await sendRuntime<CommandResult>(message);
  if (result && !result.ok) throw new Error(result.error);
}

export interface PopupActions {
  start(): Promise<void>;
  stop(): Promise<void>;
  retarget(targetLang: string): Promise<void>;
  openOptions(): void;
}

export const popupActions: PopupActions = {
  async start() {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    if (tab?.id == null) throw new Error('No active tab');
    // Must run here, inside the popup's user gesture; the offscreen document consumes the stream id.
    const streamId = await browser.tabCapture.getMediaStreamId({ targetTabId: tab.id });
    await command({ type: 'session/start', tabId: tab.id, streamId });
  },
  async stop() {
    await command({ type: 'session/stop' });
  },
  async retarget(targetLang) {
    await command({ type: 'session/retarget', targetLang });
  },
  openOptions() {
    void browser.runtime.openOptionsPage();
  },
};
