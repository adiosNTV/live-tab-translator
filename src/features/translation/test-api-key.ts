import { buildSetup } from './engine/build-setup';
import { GeminiLiveSession } from './engine/gemini-live-session';

export type ApiKeyTestResult = { ok: true } | { ok: false; message: string };

/** Opens a Live session with the given key/model and reports whether setup succeeds. */
export function testApiKey(apiKey: string, model: string, timeoutMs = 10_000): Promise<ApiKeyTestResult> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: ApiKeyTestResult) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      session.close();
      resolve(result);
    };
    const session = new GeminiLiveSession(apiKey, buildSetup({ mode: 'translate', model, targetLang: 'en' }), {
      onReady: () => finish({ ok: true }),
      onClose: ({ code, reason }) => finish({ ok: false, message: reason || `Connection closed (code ${code})` }),
      onTranslationDelta: () => {},
      onSourceDelta: () => {},
      onTurnComplete: () => {},
      onGoAway: () => {},
    });
    const timer = setTimeout(() => finish({ ok: false, message: 'Timed out waiting for Gemini' }), timeoutMs);
    session.connect();
  });
}
