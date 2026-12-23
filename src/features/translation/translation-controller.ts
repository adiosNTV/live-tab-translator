import { CaptionAssembler } from './caption-assembler';
import type { PageContext } from '@/shared/page-context/collect-page-context';
import type { SessionStatus } from '@/shared/session';
import type { Settings } from '@/shared/settings';
import { ContextMemory } from './context-memory';
import { buildSetup } from './engine/build-setup';
import { GeminiLiveSession, type LiveSessionEvents } from './engine/gemini-live-session';
import { buildSystemInstruction, buildTranslateInstruction } from './prompts';

export interface LiveSessionLike {
  readonly isReady: boolean;
  connect(): void;
  sendAudio(base64Pcm: string): void;
  close(): void;
}

export type SessionFactory = (setup: Record<string, unknown>, events: LiveSessionEvents) => LiveSessionLike;

export interface ControllerOptions {
  apiKey: string;
  settings: Settings;
  pageContext: PageContext | null;
  onCaption(text: string): void;
  onStatus(status: SessionStatus, extra?: { message?: string; detectedLang?: string; lagMs?: number }): void;
  createSession?: SessionFactory;
}

/** Close codes where retrying cannot help: bad request/key (1007) or policy, e.g. quota or unknown model (1008). */
const FATAL_CLOSE_CODES = new Set([1007, 1008]);
const MAX_RETRIES = 8;
const MAX_BACKOFF_MS = 30_000;
const LAG_REPORT_INTERVAL_MS = 2000;

/**
 * Owns the Live session lifecycle: GoAway handover to a fresh session, reconnect with backoff,
 * retargeting, and carrying context (page + recent lines) into every new session.
 */
export class TranslationController {
  private active: LiveSessionLike | null = null;
  private pending: LiveSessionLike | null = null;
  private stopped = false;
  private retries = 0;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private targetLang: string;
  private sourceLine = '';
  private detectedLang: string | undefined;
  /** When source speech was first transcribed with no translation since; used to estimate lag. */
  private speechAt: number | undefined;
  private lagMs: number | undefined;
  private lagReportedAt = 0;
  private readonly memory = new ContextMemory();
  private readonly captions = new CaptionAssembler();
  private readonly createSession: SessionFactory;

  constructor(private readonly opts: ControllerOptions) {
    this.targetLang = opts.settings.targetLang;
    this.createSession =
      opts.createSession ?? ((setup, events) => new GeminiLiveSession(opts.apiKey, setup, events));
  }

  start(): void {
    this.opts.onStatus('connecting');
    this.active = this.open();
  }

  pushAudio(base64Pcm: string): void {
    this.active?.sendAudio(base64Pcm);
  }

  retarget(targetLang: string): void {
    if (targetLang === this.targetLang) return;
    this.targetLang = targetLang;
    this.finishLine();
    this.pending?.close();
    this.pending = null;
    const old = this.active;
    this.opts.onStatus('connecting');
    this.active = this.open();
    old?.close();
  }

  stop(): void {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    this.active?.close();
    this.pending?.close();
    this.active = this.pending = null;
  }

  private open(): LiveSessionLike {
    const { settings, pageContext } = this.opts;
    const mode = settings.engine;
    const setup = buildSetup({
      mode,
      model: settings.models[mode],
      targetLang: this.targetLang,
      systemInstruction:
        mode === 'context'
          ? buildSystemInstruction({
              targetLang: this.targetLang,
              page: pageContext,
              glossary: settings.glossary,
              memory: this.memory.snapshot(),
            })
          : buildTranslateInstruction(pageContext, settings.glossary) || undefined,
    });
    // Factory runs before `session` is assigned, but callbacks only fire after connect().
    const session: LiveSessionLike = this.createSession(setup, this.eventsFor(() => session));
    session.connect();
    return session;
  }

  private eventsFor(self: () => LiveSessionLike): LiveSessionEvents {
    return {
      onReady: () => {
        const s = self();
        if (s === this.pending) {
          // GoAway handover: the fresh session is ready, retire the old one.
          this.active?.close();
          this.active = s;
          this.pending = null;
        }
        if (s === this.active) {
          this.retries = 0;
          this.opts.onStatus('listening', { detectedLang: this.detectedLang });
        }
      },
      onTranslationDelta: (text) => {
        this.captions.append(text);
        this.opts.onCaption(this.captions.text());
        this.recordLag();
      },
      onSourceDelta: (text, lang) => {
        this.sourceLine += text;
        this.speechAt ??= Date.now();
        if (lang && lang !== this.detectedLang) {
          this.detectedLang = lang;
          this.opts.onStatus('listening', { detectedLang: lang });
        }
      },
      onTurnComplete: () => this.finishLine(),
      onGoAway: () => {
        if (self() === this.active && !this.pending && !this.stopped) this.pending = this.open();
      },
      onClose: ({ code, reason, byClient }) => this.handleClose(self(), code, reason, byClient),
    };
  }

  /**
   * Lag from "speech transcribed" to "translation shown", smoothed. It excludes the transcription delay
   * itself, so true speech-to-caption lag is somewhat higher; use it to compare settings, not as an absolute.
   */
  private recordLag(): void {
    if (this.speechAt === undefined) return;
    const now = Date.now();
    const sample = now - this.speechAt;
    this.speechAt = undefined;
    this.lagMs = this.lagMs === undefined ? sample : Math.round(this.lagMs * 0.8 + sample * 0.2);
    if (now - this.lagReportedAt >= LAG_REPORT_INTERVAL_MS) {
      this.lagReportedAt = now;
      this.opts.onStatus('listening', { detectedLang: this.detectedLang, lagMs: this.lagMs });
    }
  }

  private finishLine(): void {
    this.memory.addTranslation(this.captions.commit());
    this.memory.addSource(this.sourceLine);
    this.sourceLine = '';
    this.opts.onCaption(this.captions.text());
  }

  private handleClose(s: LiveSessionLike, code: number, reason: string, byClient: boolean): void {
    if (byClient || this.stopped) return;
    if (s === this.pending) {
      this.pending = null;
      return;
    }
    if (s !== this.active) return;

    if (this.pending) {
      // Old session dropped before the handover finished; the pending one takes over when ready.
      this.active = this.pending;
      this.pending = null;
      return;
    }
    this.active = null;

    const message = reason || `Connection closed (code ${code})`;
    if (FATAL_CLOSE_CODES.has(code) || this.retries >= MAX_RETRIES) {
      this.opts.onStatus('error', { message });
      return;
    }
    const delay = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** this.retries++);
    this.opts.onStatus('reconnecting', { message });
    this.retryTimer = setTimeout(() => {
      if (!this.stopped) this.active = this.open();
    }, delay);
  }
}
