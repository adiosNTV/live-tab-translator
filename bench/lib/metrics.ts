/** A streamed text fragment and when it arrived, in ms since the clip's audio started. */
export interface Delta {
  t: number;
  text: string;
}

/** A sentence with known timing in the clip (synthetic clips only). */
export interface Sentence {
  start: number;
  end: number;
  text: string;
}

export interface SentenceLag {
  /** Sentence start → first translated text. */
  first: number | null;
  /** Sentence end → last translated text. */
  end: number | null;
}

/**
 * Ground-truth lag for clips with gaps between sentences: every translation fragment that arrives
 * between a sentence's start and the next sentence's start is attributed to that sentence.
 */
export function sentenceLags(sentences: Sentence[], translations: Delta[]): SentenceLag[] {
  return sentences.map((s, k) => {
    const until = sentences[k + 1]?.start ?? Number.POSITIVE_INFINITY;
    const mine = translations.filter((d) => d.t >= s.start && d.t < until && d.text.trim());
    if (!mine.length) return { first: null, end: null };
    return { first: mine[0]!.t - s.start, end: mine[mine.length - 1]!.t - s.end };
  });
}

/**
 * Same estimate the extension shows: first source transcript with no translation since → next translation.
 * Excludes the transcription delay itself, so it under-reads true lag; good for comparing modes.
 */
export function proxyLags(sources: Delta[], translations: Delta[]): number[] {
  const events = [
    ...sources.map((d) => ({ ...d, kind: 'source' as const })),
    ...translations.map((d) => ({ ...d, kind: 'translation' as const })),
  ].sort((a, b) => a.t - b.t);
  const lags: number[] = [];
  let speechAt: number | undefined;
  for (const e of events) {
    if (e.kind === 'source') speechAt ??= e.t;
    else if (speechAt !== undefined) {
      lags.push(e.t - speechAt);
      speechAt = undefined;
    }
  }
  return lags;
}

/** Longest stretch with no new caption text while audio was playing (shows "waiting for a pause"). */
export function longestCaptionGap(translations: Delta[], audioMs: number): number {
  const times = translations.filter((d) => d.t <= audioMs).map((d) => d.t);
  let prev = 0;
  let longest = 0;
  for (const t of [...times, audioMs]) {
    longest = Math.max(longest, t - prev);
    prev = t;
  }
  return longest;
}

export function percentile(values: number[], p: number): number | null {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))]!;
}
