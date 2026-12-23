import { browser } from '#imports';
import { startTabAudioCapture, type TabAudioCapture } from '@/features/audio/tab-audio-capture';
import { TranslationController } from '@/features/translation/translation-controller';
import { arrayBufferToBase64 } from '@/shared/lib/base64';
import { sendRuntime, type OffscreenCommand, type OffscreenEvent, type RuntimeMessage } from '@/shared/messaging';

type EventBody = OffscreenEvent extends infer E ? (E extends OffscreenEvent ? Omit<E, 'target'> : never) : never;

let controller: TranslationController | null = null;
let capture: TabAudioCapture | null = null;

const emit = (event: EventBody) =>
  sendRuntime({ target: 'background', ...event } as OffscreenEvent).catch(() => undefined);

async function start(cmd: Extract<OffscreenCommand, { type: 'offscreen/start' }>): Promise<void> {
  controller = new TranslationController({
    apiKey: cmd.apiKey,
    settings: cmd.settings,
    pageContext: cmd.pageContext,
    onCaption: (text) => void emit({ type: 'caption', text }),
    onStatus: (status, extra) => void emit({ type: 'status', status, ...extra }),
  });
  controller.start();
  try {
    capture = await startTabAudioCapture(cmd.streamId, (pcm) => controller?.pushAudio(arrayBufferToBase64(pcm.buffer as ArrayBuffer)));
  } catch (e) {
    controller.stop();
    void emit({ type: 'status', status: 'error', message: `Could not capture tab audio: ${e instanceof Error ? e.message : e}` });
  }
}

browser.runtime.onMessage.addListener((raw) => {
  const msg = raw as RuntimeMessage;
  if (!('target' in msg) || msg.target !== 'offscreen') return;
  if (msg.type === 'offscreen/start') void start(msg);
  if (msg.type === 'offscreen/retarget') controller?.retarget(msg.targetLang);
});

// The background closes this document to stop; release audio promptly anyway.
addEventListener('pagehide', () => {
  controller?.stop();
  void capture?.stop();
});
