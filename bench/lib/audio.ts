import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import type { Sentence } from './metrics';

const RATE = 16_000;

/** Decodes any audio file to 16 kHz mono PCM16, optionally from an offset and limited in length. */
export function decodePcm16(file: string, opts: { startSec?: number; maxSec?: number } = {}): Int16Array {
  const args = [
    ...(opts.startSec ? ['-ss', String(opts.startSec)] : []),
    '-i', file,
    ...(opts.maxSec ? ['-t', String(opts.maxSec)] : []),
    '-f', 's16le', '-ac', '1', '-ar', String(RATE), '-loglevel', 'error', '-',
  ];
  const result = spawnSync(ffmpegPath as unknown as string, args, { maxBuffer: 512 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`ffmpeg failed for ${file}: ${result.stderr}`);
  const bytes = new Uint8Array(result.stdout); // copy keeps the buffer 2-byte aligned
  return new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
}

/** Joins per-sentence clips with fixed gaps and returns the audio plus each sentence's timing. */
export function joinSentences(dir: string, lang: string, gapMs: number, texts: string[]) {
  const files = readdirSync(dir).filter((f) => f.startsWith(`${lang}-`) && f.endsWith('.wav')).sort();
  const gap = new Int16Array(Math.round((gapMs / 1000) * RATE));
  const parts: Int16Array[] = [new Int16Array(RATE / 2)]; // 0.5 s lead-in
  const sentences: Sentence[] = [];
  let pos = RATE / 2;
  files.forEach((f, i) => {
    const pcm = decodePcm16(join(dir, f));
    sentences.push({ start: (pos / RATE) * 1000, end: ((pos + pcm.length) / RATE) * 1000, text: texts[i] ?? f });
    parts.push(pcm, gap);
    pos += pcm.length + gap.length;
  });
  const out = new Int16Array(pos);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return { pcm: out, sentences };
}

export const SAMPLE_RATE = RATE;
