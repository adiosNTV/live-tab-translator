import { describe, expect, it, vi } from 'vitest';
import { GeminiLiveSession, parseDurationMs, type LiveSessionEvents, type SocketLike } from './gemini-live-session';

class FakeSocket implements SocketLike {
  binaryType = 'blob';
  readyState = 0;
  sent: any[] = [];
  onopen: SocketLike['onopen'] = null;
  onmessage: SocketLike['onmessage'] = null;
  onclose: SocketLike['onclose'] = null;
  onerror: SocketLike['onerror'] = null;
  constructor(public url: string) {}
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close(code = 1000, reason = '') {
    this.onclose?.({ code, reason });
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  /** The Live API sends JSON in binary frames. */
  receive(msg: unknown) {
    this.onmessage?.({ data: new TextEncoder().encode(JSON.stringify(msg)).buffer });
  }
}

function setup() {
  let socket!: FakeSocket;
  const events: LiveSessionEvents = {
    onReady: vi.fn(),
    onTranslationDelta: vi.fn(),
    onSourceDelta: vi.fn(),
    onTurnComplete: vi.fn(),
    onGoAway: vi.fn(),
    onClose: vi.fn(),
  };
  const session = new GeminiLiveSession('k&y', { model: 'models/m' }, events, (url) => (socket = new FakeSocket(url)));
  session.connect();
  return { session, events, socket };
}

describe('GeminiLiveSession', () => {
  it('url-encodes the key and sends setup on open', () => {
    const { socket } = setup();
    expect(socket.url).toContain('BidiGenerateContent?key=k%26y');
    expect(socket.binaryType).toBe('arraybuffer');
    socket.open();
    expect(socket.sent[0]).toEqual({ setup: { model: 'models/m' } });
  });

  it('drops audio until setupComplete, then sends realtimeInput', () => {
    const { session, socket, events } = setup();
    socket.open();
    session.sendAudio('AAAA');
    expect(socket.sent).toHaveLength(1);
    socket.receive({ setupComplete: {} });
    expect(events.onReady).toHaveBeenCalled();
    session.sendAudio('AAAA');
    expect(socket.sent[1]).toEqual({
      realtimeInput: { audio: { data: 'AAAA', mimeType: 'audio/pcm;rate=16000' } },
    });
  });

  it('routes transcriptions, text parts, turn end and goAway', () => {
    const { socket, events } = setup();
    socket.open();
    socket.receive({
      serverContent: {
        inputTranscription: { text: 'hello', languageCode: 'en' },
        outputTranscription: { text: 'xin ' },
        modelTurn: { parts: [{ text: 'chào' }, { text: 'thinking', thought: true }, { inlineData: {} }] },
        turnComplete: true,
      },
    });
    socket.receive({ goAway: { timeLeft: '50s' } });
    expect(events.onSourceDelta).toHaveBeenCalledWith('hello', 'en');
    expect(events.onTranslationDelta).toHaveBeenNthCalledWith(1, 'xin ');
    expect(events.onTranslationDelta).toHaveBeenNthCalledWith(2, 'chào');
    expect(events.onTranslationDelta).toHaveBeenCalledTimes(2);
    expect(events.onTurnComplete).toHaveBeenCalled();
    expect(events.onGoAway).toHaveBeenCalledWith(50_000);
  });

  it('ignores malformed frames and reports who closed', () => {
    const { session, socket, events } = setup();
    socket.onmessage?.({ data: 'not json' });
    socket.close(1008, 'quota');
    expect(events.onClose).toHaveBeenLastCalledWith({ code: 1008, reason: 'quota', byClient: false });
    session.close();
    expect(events.onClose).toHaveBeenLastCalledWith({ code: 1000, reason: 'client closed', byClient: true });
  });
});

describe('parseDurationMs', () => {
  it('parses protobuf durations', () => {
    expect(parseDurationMs('1.5s')).toBe(1500);
    expect(parseDurationMs(undefined)).toBe(0);
  });
});
