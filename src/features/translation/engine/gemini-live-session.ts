const LIVE_ENDPOINT =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

export interface LiveSessionEvents {
  onReady(): void;
  /** Streamed fragment of the translated text. */
  onTranslationDelta(text: string): void;
  /** Streamed fragment of what was heard, in the source language. */
  onSourceDelta(text: string, languageCode?: string): void;
  onTurnComplete(): void;
  onGoAway(timeLeftMs: number): void;
  onClose(info: { code: number; reason: string; byClient: boolean }): void;
}

/** Minimal surface of the WebSocket we use, so tests can inject a fake. */
export interface SocketLike {
  binaryType: string;
  readyState: number;
  onopen: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  onclose: ((ev: { code: number; reason: string }) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

export type SocketFactory = (url: string) => SocketLike;

const OPEN = 1;
const decoder = new TextDecoder();

/** Parses protobuf Duration JSON ("50s", "1.5s") to milliseconds. */
export function parseDurationMs(value: unknown): number {
  const seconds = typeof value === 'string' ? Number.parseFloat(value) : Number.NaN;
  return Number.isFinite(seconds) ? seconds * 1000 : 0;
}

/** One WebSocket connection to the Gemini Live API. Reconnects are the controller's job. */
export class GeminiLiveSession {
  private socket: SocketLike | null = null;
  private ready = false;
  private closedByClient = false;

  constructor(
    private readonly apiKey: string,
    private readonly setup: Record<string, unknown>,
    private readonly events: LiveSessionEvents,
    private readonly createSocket: SocketFactory = (url) => new WebSocket(url) as unknown as SocketLike,
  ) {}

  get isReady(): boolean {
    return this.ready;
  }

  connect(): void {
    const socket = this.createSocket(`${LIVE_ENDPOINT}?key=${encodeURIComponent(this.apiKey)}`);
    socket.binaryType = 'arraybuffer';
    socket.onopen = () => socket.send(JSON.stringify({ setup: this.setup }));
    socket.onmessage = (ev) => this.handleMessage(ev.data);
    socket.onclose = (ev) => {
      this.ready = false;
      this.events.onClose({ code: ev.code, reason: ev.reason, byClient: this.closedByClient });
    };
    socket.onerror = () => {
      /* onclose always follows and carries the code/reason */
    };
    this.socket = socket;
  }

  sendAudio(base64Pcm: string): void {
    if (!this.ready || this.socket?.readyState !== OPEN) return;
    this.socket.send(
      JSON.stringify({ realtimeInput: { audio: { data: base64Pcm, mimeType: 'audio/pcm;rate=16000' } } }),
    );
  }

  close(): void {
    this.closedByClient = true;
    this.ready = false;
    this.socket?.close(1000, 'client closed');
  }

  private handleMessage(data: unknown): void {
    let msg: any;
    try {
      // The Live API sends JSON in binary frames.
      msg = JSON.parse(typeof data === 'string' ? data : decoder.decode(data as ArrayBuffer));
    } catch {
      return;
    }

    if (msg.setupComplete) {
      this.ready = true;
      this.events.onReady();
    }
    if (msg.goAway) this.events.onGoAway(parseDurationMs(msg.goAway.timeLeft));

    const content = msg.serverContent;
    if (!content) return;
    if (content.inputTranscription?.text) {
      this.events.onSourceDelta(content.inputTranscription.text, content.inputTranscription.languageCode);
    }
    // Text can arrive either as an audio transcription (audio-output models) or as text parts (text-output models).
    if (content.outputTranscription?.text) this.events.onTranslationDelta(content.outputTranscription.text);
    for (const part of content.modelTurn?.parts ?? []) {
      if (typeof part.text === 'string' && !part.thought) this.events.onTranslationDelta(part.text);
    }
    if (content.turnComplete) this.events.onTurnComplete();
  }
}
