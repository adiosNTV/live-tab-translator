import { useEffect, useState } from 'react';
import { LANGUAGES } from '@/shared/languages';
import { apiKeyItem, loadSettings, settingsItem, type EngineMode, type Settings } from '@/shared/settings';
import { ApiKeySection, type ApiKeyTester } from './ApiKeySection';
import { StyleSection } from './StyleSection';

const ENGINES: { value: EngineMode; label: string; hint: string }[] = [
  {
    value: 'translate',
    label: 'Live Translate (recommended, fastest)',
    hint: 'Translates while people talk, without waiting for pauses. Uses the video title, channel and glossary for names.',
  },
  {
    value: 'context',
    label: 'Context mode',
    hint: 'Understands the whole conversation for more natural wording, but waits for short pauses, so captions lag more.',
  },
];

/** Edits a local draft and saves on demand, so sliders and colour pickers don't hit the storage.sync write quota. */
export function OptionsApp({ testApiKey }: { testApiKey: ApiKeyTester }) {
  const [draft, setDraft] = useState<Settings | null>(null);
  const [apiKey, setApiKey] = useState('');
  const [saved, setSaved] = useState(true);

  useEffect(() => {
    loadSettings().then(setDraft);
    apiKeyItem.getValue().then(setApiKey);
  }, []);

  if (!draft) return null;

  const update = (patch: Partial<Settings>) => {
    setDraft({ ...draft, ...patch });
    setSaved(false);
  };

  const save = async () => {
    await Promise.all([settingsItem.setValue(draft), apiKeyItem.setValue(apiKey)]);
    setSaved(true);
  };

  return (
    <main className="options">
      <h1>Live Tab Translator settings</h1>

      <ApiKeySection
        apiKey={apiKey}
        model={draft.models[draft.engine]}
        testApiKey={testApiKey}
        onChange={(k) => {
          setApiKey(k);
          setSaved(false);
        }}
      />

      <section>
        <h2>Translation</h2>
        <fieldset>
          <legend>Engine</legend>
          {ENGINES.map((e) => (
            <label key={e.value} className="radio">
              <input
                type="radio"
                name="engine"
                value={e.value}
                checked={draft.engine === e.value}
                onChange={() => update({ engine: e.value })}
              />
              <span>
                {e.label}
                <small>{e.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="field">
          Default target language
          <select value={draft.targetLang} onChange={(e) => update({ targetLang: e.target.value })}>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Glossary (optional, Context mode)
          <textarea
            rows={4}
            placeholder={'One per line, e.g.\nHà Nội = Hanoi'}
            value={draft.glossary}
            onChange={(e) => update({ glossary: e.target.value })}
          />
        </label>
      </section>

      <StyleSection style={draft.style} onChange={(style) => update({ style })} />

      <details>
        <summary>Advanced: model ids</summary>
        {(['context', 'translate'] as const).map((mode) => (
          <label key={mode} className="field">
            {mode === 'context' ? 'Context mode model' : 'Live Translate model'}
            <input
              value={draft.models[mode]}
              onChange={(e) => update({ models: { ...draft.models, [mode]: e.target.value.trim() } })}
            />
          </label>
        ))}
      </details>

      <div className="save-bar">
        <button type="button" className="primary" disabled={saved} onClick={save}>
          {saved ? 'Saved' : 'Save'}
        </button>
      </div>
    </main>
  );
}
