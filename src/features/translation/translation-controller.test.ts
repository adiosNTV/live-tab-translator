import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '@/shared/settings';
import type { LiveSessionEvents } from './engine/gemini-live-session';
import { TranslationController, type LiveSessionLike } from './translation-controller';

class FakeSession implements LiveSessionLike {
  isReady = false;
  connected = false;
  closed = false;
  audio: string[] = [];
  constructor(
    public setup: any,
    public events: LiveSessionEvents,
  ) {}
  connect() {
    this.connected = true;
  }
  sendAudio(b: string) {
    this.audio.push(b);
  }
  close() {
    this.closed = true;
  }
  ready() {
    this.isReady = true;
    this.events.onReady();
  }
  drop(code: number, reason = '') {
    this.events.onClose({ code, reason, byClient: false });
  }
}

function make(engine: 'context' | 'translate' = 'context') {
  const sessions: FakeSession[] = [];
  const onCaption = vi.fn();
  const onStatus = vi.fn();
  const ctrl = new TranslationController({
    apiKey: 'k',
    settings: { ...DEFAULT_SETTINGS, engine },
    pageContext: { title: 'My Video', channel: '', siteName: '', description: '' },
    onCaption,
    onStatus,
    createSession: (setup, events) => {
      const s = new FakeSession(setup, events);
      sessions.push(s);
      return s;
    },
  });
  ctrl.start();
  return { ctrl, sessions, onCaption, onStatus };
}

const systemPrompt = (s: FakeSession): string => s.setup.systemInstruction.parts[0].text;

describe('TranslationController', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('connects, reports listening, streams captions and forwards audio', () => {
    const { ctrl, sessions, onCaption, onStatus } = make();
    expect(onStatus).toHaveBeenCalledWith('connecting');
    const s = sessions[0]!;
    expect(systemPrompt(s)).toContain('Title: My Video');
    s.ready();
    expect(onStatus).toHaveBeenLastCalledWith('listening', { detectedLang: undefined });
    ctrl.pushAudio('A');
    expect(s.audio).toEqual(['A']);
    s.events.onTranslationDelta('Xin ');
    s.events.onTranslationDelta('chào');
    expect(onCaption).toHaveBeenLastCalledWith('Xin chào');
  });

  it('reports detected source language once per change', () => {
    const { sessions, onStatus } = make();
    sessions[0]!.events.onSourceDelta('hel', 'en');
    sessions[0]!.events.onSourceDelta('lo', 'en');
    expect(onStatus.mock.calls.filter(([, extra]) => extra?.detectedLang === 'en')).toHaveLength(1);
  });

  it('hands over to a fresh session on GoAway, carrying recent lines into its prompt', () => {
    const { ctrl, sessions } = make();
    const first = sessions[0]!;
    first.ready();
    first.events.onSourceDelta('hello everyone', 'en');
    first.events.onTranslationDelta('xin chào mọi người');
    first.events.onTurnComplete();

    first.events.onGoAway(50_000);
    expect(sessions).toHaveLength(2);
    const second = sessions[1]!;
    expect(systemPrompt(second)).toContain('Recently said:\nhello everyone');
    expect(systemPrompt(second)).toContain('Your recent subtitles:\nxin chào mọi người');

    // Audio keeps flowing to the old session until the new one is ready.
    ctrl.pushAudio('A');
    expect(first.audio).toEqual(['A']);
    second.ready();
    expect(first.closed).toBe(true);
    ctrl.pushAudio('B');
    expect(second.audio).toEqual(['B']);
  });

  it('reconnects with exponential backoff on transient drops', () => {
    const { sessions, onStatus } = make();
    sessions[0]!.ready();
    sessions[0]!.drop(1011, 'internal');
    expect(onStatus).toHaveBeenLastCalledWith('reconnecting', { message: 'internal' });
    vi.advanceTimersByTime(999);
    expect(sessions).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(sessions).toHaveLength(2);
    sessions[1]!.drop(1006);
    vi.advanceTimersByTime(1999);
    expect(sessions).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(sessions).toHaveLength(3);
  });

  it('stops retrying on fatal errors such as an invalid key', () => {
    const { sessions, onStatus } = make();
    sessions[0]!.drop(1007, 'API key not valid');
    expect(onStatus).toHaveBeenLastCalledWith('error', { message: 'API key not valid' });
    vi.advanceTimersByTime(60_000);
    expect(sessions).toHaveLength(1);
  });

  it('passes the page context to Live Translate as a short instruction', () => {
    const { sessions } = make('translate');
    expect(systemPrompt(sessions[0]!)).toContain('Video title: My Video');
  });

  it('reports smoothed lag from transcribed speech to translation, at most every 2 s', () => {
    const { sessions, onStatus } = make('translate');
    const s = sessions[0]!;
    s.ready();
    const lagReports = () => onStatus.mock.calls.filter(([, extra]) => extra?.lagMs !== undefined).map(([, e]) => e.lagMs);

    s.events.onSourceDelta('hello', 'en');
    vi.advanceTimersByTime(1000);
    s.events.onTranslationDelta('xin chào');
    expect(lagReports()).toEqual([1000]);

    s.events.onSourceDelta('next', 'en');
    vi.advanceTimersByTime(500);
    s.events.onTranslationDelta('tiếp'); // within 2 s of the last report: smoothed but not reported
    expect(lagReports()).toEqual([1000]);

    vi.advanceTimersByTime(2000);
    s.events.onSourceDelta('more', 'en');
    vi.advanceTimersByTime(500);
    s.events.onTranslationDelta('nữa');
    expect(lagReports()).toEqual([1000, Math.round(Math.round(1000 * 0.8 + 500 * 0.2) * 0.8 + 500 * 0.2)]);
  });

  it('retarget opens a session for the new language and closes the old one', () => {
    const { ctrl, sessions } = make('translate');
    sessions[0]!.ready();
    ctrl.retarget('ja');
    expect(sessions[0]!.closed).toBe(true);
    expect(sessions[1]!.setup.generationConfig.translationConfig.targetLanguageCode).toBe('ja');
  });

  it('stop closes everything and cancels pending reconnects', () => {
    const { ctrl, sessions } = make();
    sessions[0]!.drop(1011);
    ctrl.stop();
    vi.advanceTimersByTime(60_000);
    expect(sessions).toHaveLength(1);
  });
});
