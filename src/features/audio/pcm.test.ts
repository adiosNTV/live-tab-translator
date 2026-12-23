import { describe, expect, it } from 'vitest';
import { CHUNK_SAMPLES, PcmChunker, floatToPcm16 } from './pcm';

describe('floatToPcm16', () => {
  it('maps the float range to int16 and clips out-of-range samples', () => {
    expect(Array.from(floatToPcm16(new Float32Array([0, 1, -1, 2, -2, 0.5])))).toEqual([
      0, 32767, -32768, 32767, -32768, 16383,
    ]);
  });
});

describe('PcmChunker', () => {
  it('emits 100 ms (1600-sample, 3200-byte) chunks regardless of frame size', () => {
    const chunks: Int16Array[] = [];
    const chunker = new PcmChunker((c) => chunks.push(c));
    // AudioWorklet frames are 128 samples; 13 frames = 1664 samples -> one chunk + 64 left over.
    for (let i = 0; i < 13; i++) chunker.push(new Float32Array(128).fill(0.25));
    expect(chunks).toHaveLength(1);
    expect(chunks[0]!.length).toBe(CHUNK_SAMPLES);
    expect(chunks[0]!.byteLength).toBe(3200);
  });

  it('keeps sample order across frame boundaries', () => {
    const chunks: Int16Array[] = [];
    const chunker = new PcmChunker((c) => chunks.push(Int16Array.from(c)), 4);
    chunker.push(new Float32Array([0.1, 0.2, 0.3]));
    chunker.push(new Float32Array([0.4, 0.5, 0.6, 0.7, 0.8]));
    expect(chunks).toHaveLength(2);
    expect(chunks[1]![0]).toBe(Math.trunc(0.5 * 0x7fff));
  });
});
