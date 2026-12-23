/**
 * Live latency benchmark: streams real audio at real-time speed through the extension's own
 * TranslationController + GeminiLiveSession and records when source/translated text arrives.
 * Run: npm run bench   (needs GEMINI_API_KEY in .env.local or the environment)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { it } from 'vitest';
import { GeminiLiveSession } from '@/features/translation/engine/gemini-live-session';
import { TranslationController } from '@/features/translation/translation-controller';
import { arrayBufferToBase64 } from '@/shared/lib/base64';
import { DEFAULT_SETTINGS, type EngineMode } from '@/shared/settings';
import { SAMPLE_RATE, decodePcm16, joinSentences } from './lib/audio';
import { longestCaptionGap, percentile, proxyLags, sentenceLags, type Delta, type Sentence } from './lib/metrics';

const ROOT = join(__dirname, '..');
const CLIPS = join(__dirname, 'clips');
const CHUNK = SAMPLE_RATE / 10; // 100 ms, same as the extension
const FLUSH_MS = 8000; // keep streaming silence after the clip so trailing translations arrive
const MAX_SEC = Number(process.env.BENCH_MAX_SEC ?? 90);

interface Clip {
  name: string;
  targetLang: string;
  load(): { pcm: Int16Array; sentences?: Sentence[] };
  /** Gapped clips have reliable per-sentence ground truth. */
  gapped?: boolean;
}

const ttsTexts = (lang: string) =>
  readFileSync(join(CLIPS, 'tts', `${lang}.txt`), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);

const CLIP_SET: Clip[] = [
  { name: 'en-tts-gapped', targetLang: 'vi', gapped: true, load: () => joinSentences(join(CLIPS, 'tts'), 'en', 3500, ttsTexts('en')) },
  { name: 'en-tts-continuous', targetLang: 'vi', load: () => joinSentences(join(CLIPS, 'tts'), 'en', 150, ttsTexts('en')) },
  { name: 'ja-tts-gapped', targetLang: 'vi', gapped: true, load: () => joinSentences(join(CLIPS, 'tts'), 'ja', 3500, ttsTexts('ja')) },
  { name: 'ja-tts-continuous', targetLang: 'vi', load: () => joinSentences(join(CLIPS, 'tts'), 'ja', 150, ttsTexts('ja')) },
  { name: 'ja-speech (LibriVox)', targetLang: 'vi', load: () => ({ pcm: decodePcm16(join(CLIPS, 'ja-speech.mp3'), { startSec: 20, maxSec: MAX_SEC }) }) },
  { name: 'vi-speech (lecture)', targetLang: 'en', load: () => ({ pcm: decodePcm16(join(CLIPS, 'vi-speech.mp3'), { startSec: 30, maxSec: MAX_SEC }) }) },
  { name: 'ja-song (Tsutome)', targetLang: 'vi', load: () => ({ pcm: decodePcm16(join(CLIPS, 'ja-song.ogg'), { maxSec: MAX_SEC }) }) },
];

function loadApiKey(): string {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  const envFile = join(ROOT, '.env.local');
  const match = existsSync(envFile) && /^GEMINI_API_KEY=(.+)$/m.exec(readFileSync(envFile, 'utf8'));
  if (!match) throw new Error('Set GEMINI_API_KEY in .env.local (project root) or the environment.');
  return match[1]!.trim();
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface RunResult {
  clip: string;
  mode: EngineMode;
  audioMs: number;
  connectMs: number | null;
  error?: string;
  sources: Delta[];
  translations: Delta[];
  sentences?: Sentence[];
}

async function runClip(apiKey: string, clip: Clip, mode: EngineMode): Promise<RunResult> {
  const { pcm, sentences } = clip.load();
  const audioMs = (pcm.length / SAMPLE_RATE) * 1000;
  const sources: Delta[] = [];
  const translations: Delta[] = [];
  let t0 = 0; // audio start, performance.now()
  const rel = () => performance.now() - t0;

  let markReady!: () => void;
  let fail!: (e: Error) => void;
  const ready = new Promise<void>((res, rej) => ((markReady = res), (fail = rej)));
  let error: string | undefined;

  const controller = new TranslationController({
    apiKey,
    settings: { ...DEFAULT_SETTINGS, engine: mode, targetLang: clip.targetLang },
    pageContext: null,
    onCaption: () => {},
    onStatus: (status, extra) => {
      if (status === 'listening') markReady();
      if (status === 'error' || status === 'reconnecting') {
        error = `${status}: ${extra?.message ?? ''}`;
        fail(new Error(error));
      }
    },
    // Tap the session events to timestamp every fragment, then forward them unchanged.
    createSession: (setup, events) =>
      new GeminiLiveSession(apiKey, setup, {
        ...events,
        onSourceDelta: (text, lang) => {
          if (t0) sources.push({ t: rel(), text });
          events.onSourceDelta(text, lang);
        },
        onTranslationDelta: (text) => {
          if (t0) translations.push({ t: rel(), text });
          events.onTranslationDelta(text);
        },
      }),
  });

  const connectStart = performance.now();
  controller.start();
  try {
    await Promise.race([ready, sleep(20_000).then(() => Promise.reject(new Error('timeout waiting for setupComplete')))]);
  } catch (e) {
    controller.stop();
    return { clip: clip.name, mode, audioMs, connectMs: null, error: String(e), sources, translations, sentences };
  }
  const connectMs = Math.round(performance.now() - connectStart);

  // Stream in real time on a drift-free schedule, then silence to flush.
  const silence = new Int16Array(CHUNK);
  const totalChunks = Math.ceil(pcm.length / CHUNK) + FLUSH_MS / 100;
  t0 = performance.now();
  for (let i = 0; i < totalChunks; i++) {
    const wait = t0 + i * 100 - performance.now();
    if (wait > 0) await sleep(wait);
    const start = i * CHUNK;
    const chunk = start < pcm.length ? pcm.slice(start, start + CHUNK) : silence;
    const padded = chunk.length === CHUNK ? chunk : Int16Array.from({ length: CHUNK }, (_, j) => chunk[j] ?? 0);
    controller.pushAudio(arrayBufferToBase64(padded.buffer as ArrayBuffer));
  }
  controller.stop();
  return { clip: clip.name, mode, audioMs, connectMs, error, sources, translations, sentences };
}

const fmt = (ms: number | null | undefined) => (ms == null ? '–' : `${(ms / 1000).toFixed(2)} s`);

function summarize(r: RunResult) {
  const lags = r.sentences ? sentenceLags(r.sentences, r.translations) : [];
  const first = lags.map((l) => l.first).filter((v): v is number => v !== null);
  const end = lags.map((l) => l.end).filter((v): v is number => v !== null);
  const proxy = proxyLags(r.sources, r.translations);
  const text = r.translations.map((d) => d.text).join('');
  return {
    clip: r.clip,
    mode: r.mode,
    connect: fmt(r.connectMs),
    sentenceFirstP50: fmt(percentile(first, 50)),
    sentenceFirstP90: fmt(percentile(first, 90)),
    sentenceEndP50: fmt(percentile(end, 50)),
    sentencesTranslated: r.sentences ? `${first.length}/${r.sentences.length}` : '–',
    proxyP50: fmt(percentile(proxy, 50)),
    proxyP90: fmt(percentile(proxy, 90)),
    longestCaptionGap: fmt(longestCaptionGap(r.translations, r.audioMs)),
    translatedChars: text.length,
    sample: text.slice(0, 160).replace(/\s+/g, ' '),
    error: r.error ?? '',
  };
}

it(
  'live latency benchmark',
  async () => {
    const apiKey = loadApiKey();
    const modes: EngineMode[] = (process.env.BENCH_MODES?.split(',') as EngineMode[]) ?? ['translate', 'context'];
    // Modes use different models (separate free-tier quotas), so run them in parallel; clips run in sequence.
    const perMode = await Promise.all(
      modes.map(async (mode) => {
        const results: RunResult[] = [];
        for (const clip of CLIP_SET) {
          console.log(`[${mode}] ${clip.name}…`);
          results.push(await runClip(apiKey, clip, mode));
          await sleep(2000);
        }
        return results;
      }),
    );
    const results = perMode.flat();
    const rows = results.map(summarize);

    mkdirSync(join(__dirname, 'results'), { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    writeFileSync(join(__dirname, 'results', `${stamp}.json`), JSON.stringify({ results, rows }, null, 2));

    const header =
      '| Clip | Mode | Connect | Sentence first-word p50 / p90 | Sentence end p50 | Sentences hit | Proxy lag p50 / p90 | Longest caption gap | Chars | Error |\n|---|---|---|---|---|---|---|---|---|---|';
    const table = rows
      .map(
        (r) =>
          `| ${r.clip} | ${r.mode} | ${r.connect} | ${r.sentenceFirstP50} / ${r.sentenceFirstP90} | ${r.sentenceEndP50} | ${r.sentencesTranslated} | ${r.proxyP50} / ${r.proxyP90} | ${r.longestCaptionGap} | ${r.translatedChars} | ${r.error} |`,
      )
      .join('\n');
    const samples = rows.map((r) => `- **${r.clip} / ${r.mode}:** ${r.sample || '(no output)'}`).join('\n');
    const md = `# Latency benchmark ${new Date().toISOString()}\n\n${header}\n${table}\n\n## Output samples\n\n${samples}\n`;
    writeFileSync(join(__dirname, 'results', 'latest.md'), md);
    console.log(`\n${md}`);
  },
  60 * 60 * 1000,
);
