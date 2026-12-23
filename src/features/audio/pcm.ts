/** Gemini Live expects 16 kHz mono PCM16 in ~100 ms chunks. */
export const TARGET_SAMPLE_RATE = 16_000;
export const CHUNK_SAMPLES = TARGET_SAMPLE_RATE / 10;

export function floatToPcm16(samples: Float32Array): Int16Array {
  const out = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

/** Accumulates arbitrary-size Float32 frames and emits fixed-size PCM16 chunks. */
export class PcmChunker {
  private buffer: Float32Array;
  private filled = 0;

  constructor(
    private readonly onChunk: (pcm: Int16Array) => void,
    private readonly chunkSamples = CHUNK_SAMPLES,
  ) {
    this.buffer = new Float32Array(chunkSamples);
  }

  push(frame: Float32Array): void {
    let offset = 0;
    while (offset < frame.length) {
      const take = Math.min(this.chunkSamples - this.filled, frame.length - offset);
      this.buffer.set(frame.subarray(offset, offset + take), this.filled);
      this.filled += take;
      offset += take;
      if (this.filled === this.chunkSamples) {
        this.onChunk(floatToPcm16(this.buffer));
        this.filled = 0;
      }
    }
  }
}
