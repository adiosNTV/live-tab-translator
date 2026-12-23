// Forwards raw mono Float32 frames to the main thread; chunking/encoding happens there (unit-tested).
class PcmRecorder extends AudioWorkletProcessor {
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (channel) this.port.postMessage(channel.slice(0));
    return true;
  }
}
registerProcessor('pcm-recorder', PcmRecorder);
