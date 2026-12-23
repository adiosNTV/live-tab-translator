import { useState } from 'react';

export type ApiKeyTester = (apiKey: string, model: string) => Promise<{ ok: true } | { ok: false; message: string }>;

interface Props {
  apiKey: string;
  model: string;
  onChange(apiKey: string): void;
  testApiKey: ApiKeyTester;
}

export function ApiKeySection({ apiKey, model, onChange, testApiKey }: Props) {
  const [result, setResult] = useState('');
  const [testing, setTesting] = useState(false);

  const test = async () => {
    setTesting(true);
    setResult('Testing…');
    const r = await testApiKey(apiKey, model);
    setResult(r.ok ? '✓ Key works' : `✗ ${r.message}`);
    setTesting(false);
  };

  return (
    <section>
      <h2>Gemini API key</h2>
      <p className="hint">
        Free key from Google AI Studio. Stored only on this computer. Free-tier audio may be used by Google to improve
        its products.
      </p>
      <div className="row">
        <input
          type="password"
          aria-label="Gemini API key"
          autoComplete="off"
          value={apiKey}
          onChange={(e) => onChange(e.target.value.trim())}
        />
        <button type="button" disabled={!apiKey || testing} onClick={test}>
          Test
        </button>
      </div>
      {result && <p className="status" aria-live="polite">{result}</p>}
    </section>
  );
}
