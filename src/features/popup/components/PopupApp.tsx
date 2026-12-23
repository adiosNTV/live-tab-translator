import { useEffect, useState } from 'react';
import { LANGUAGES, languageName } from '@/shared/languages';
import { IDLE_SESSION, sessionItem, type SessionState } from '@/shared/session';
import { apiKeyItem, loadSettings, settingsItem, type Settings } from '@/shared/settings';
import type { PopupActions } from '../popup-actions';

const STATUS_LABEL: Record<SessionState['status'], string> = {
  idle: 'Not running',
  connecting: 'Connecting…',
  listening: 'Listening',
  reconnecting: 'Reconnecting…',
  error: 'Error',
};

export function PopupApp({ actions }: { actions: PopupActions }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [hasKey, setHasKey] = useState(true);
  const [session, setSession] = useState<SessionState>(IDLE_SESSION);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadSettings().then(setSettings);
    apiKeyItem.getValue().then((k) => setHasKey(Boolean(k)));
    sessionItem.getValue().then(setSession);
    return sessionItem.watch((s) => setSession(s ?? IDLE_SESSION));
  }, []);

  if (!settings) return null;

  const running = session.status !== 'idle' && session.status !== 'error';

  const run = async (fn: () => Promise<void>) => {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const changeLanguage = (targetLang: string) => {
    const next = { ...settings, targetLang };
    setSettings(next);
    void settingsItem.setValue(next);
    if (running) void run(() => actions.retarget(targetLang));
  };

  const statusLine =
    session.status === 'error'
      ? session.message ?? STATUS_LABEL.error
      : session.status === 'listening'
        ? [
            STATUS_LABEL.listening,
            session.detectedLang && `heard ${languageName(session.detectedLang)}`,
            session.lagMs !== undefined && `~${(session.lagMs / 1000).toFixed(1)} s lag`,
          ]
            .filter(Boolean)
            .join(' · ')
        : STATUS_LABEL[session.status];

  return (
    <main className="popup">
      <h1>
        <img src="/icon/32.png" width="20" height="20" alt="" />
        Live Tab Translator
      </h1>

      {!hasKey && (
        <p className="notice" role="alert">
          Add your Gemini API key to start.{' '}
          <button type="button" className="link" onClick={actions.openOptions}>
            Open settings
          </button>
        </p>
      )}

      <label className="field">
        <span>Translate to</span>
        <select value={settings.targetLang} onChange={(e) => changeLanguage(e.target.value)}>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </label>

      <button
        type="button"
        className={running ? 'primary stop' : 'primary'}
        disabled={busy || !hasKey}
        onClick={() => run(running ? actions.stop : actions.start)}
      >
        {running ? 'Stop' : 'Start on this tab'}
      </button>

      <p className="status" aria-live="polite">
        {error || statusLine}
      </p>

      <footer>
        <span>{settings.engine === 'context' ? 'Context mode' : 'Live Translate'}</span>
        <button type="button" className="link" onClick={actions.openOptions}>
          Settings
        </button>
      </footer>
    </main>
  );
}
