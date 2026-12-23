import { browser } from '#imports';
import { PcmChunker, TARGET_SAMPLE_RATE } from './pcm';

export interface TabAudioCapture {
  stop(): Promise<void>;
}

/**
 * Opens the tab stream, keeps it audible, and emits 16 kHz PCM16 chunks.
 * Two AudioContexts: playback runs at the device rate (no quality loss for the listener),
 * while the capture context runs at 16 kHz so the browser does the resampling for us.
 */
export async function startTabAudioCapture(
  streamId: string,
  onChunk: (pcm: Int16Array) => void,
): Promise<TabAudioCapture> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      // Chrome-specific constraints for tab capture streams.
      mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId },
    } as MediaTrackConstraints,
    video: false,
  });

  // Capturing a tab mutes it; route the stream back to the speakers.
  const playback = new AudioContext();
  playback.createMediaStreamSource(stream).connect(playback.destination);

  const capture = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE });
  await capture.audioWorklet.addModule(browser.runtime.getURL('/pcm-recorder.worklet.js'));
  const recorder = new AudioWorkletNode(capture, 'pcm-recorder', { channelCount: 1, channelCountMode: 'explicit' });
  const chunker = new PcmChunker(onChunk);
  recorder.port.onmessage = (e: MessageEvent<Float32Array>) => chunker.push(e.data);
  capture.createMediaStreamSource(stream).connect(recorder);

  return {
    async stop() {
      recorder.port.onmessage = null;
      stream.getTracks().forEach((t) => t.stop());
      await Promise.all([playback.close(), capture.close()]);
    },
  };
}
