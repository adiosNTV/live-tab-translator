/**
 * Sentence end: Latin punctuation (optionally followed by a closing quote/bracket) plus whitespace,
 * or CJK full-width punctuation, which needs no space.
 */
const SENTENCE_END = /[.!?…]["'”’)\]]*\s+|[。！？]/g;

/** Returns only the last sentence of `text`, i.e. what comes after the last sentence end that has words after it. */
export function lastSentence(text: string): string {
  let start = 0;
  for (const match of text.matchAll(SENTENCE_END)) {
    const end = match.index + match[0].length;
    if (text.slice(end).trim()) start = end;
  }
  return text.slice(start).trim();
}

/**
 * Turns streamed translation fragments into the text shown in the overlay.
 * Only the current sentence is shown: as soon as a new sentence starts, the previous one is removed.
 * A finished sentence stays on screen until the next one begins (the overlay clears it after silence).
 */
export class CaptionAssembler {
  private lastFinished = '';
  private current = '';

  constructor(private readonly maxChars = 220) {}

  append(delta: string): void {
    this.current += delta;
  }

  /** Ends the turn in progress and returns it in full, for context memory (empty string if nothing). */
  commit(): string {
    const line = this.current.trim();
    this.current = '';
    if (line) this.lastFinished = line;
    return line;
  }

  text(): string {
    const sentence = lastSentence(this.current.trim() ? this.current : this.lastFinished);
    if (sentence.length <= this.maxChars) return sentence;
    // A single very long sentence: keep its newest words. Cut at a word boundary when there is one;
    // CJK text has no spaces, so keep the raw tail.
    const tail = sentence.slice(-this.maxChars);
    if (sentence[sentence.length - this.maxChars - 1] === ' ') return tail.trimStart();
    const firstSpace = tail.indexOf(' ');
    return firstSpace >= 0 && firstSpace < 30 ? tail.slice(firstSpace + 1) : tail;
  }
}
