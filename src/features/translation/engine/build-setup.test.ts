import { describe, expect, it } from 'vitest';
import { buildSetup } from './build-setup';

describe('buildSetup', () => {
  it('translate mode uses translationConfig without echo, and omits an empty instruction', () => {
    const setup = buildSetup({ mode: 'translate', model: 'gemini-4-live-translate', targetLang: 'vi' });
    expect(setup).toMatchObject({
      model: 'models/gemini-4-live-translate',
      outputAudioTranscription: {},
      generationConfig: { translationConfig: { targetLanguageCode: 'vi', echoTargetLanguage: false } },
    });
    expect(setup).not.toHaveProperty('systemInstruction');
  });

  it('translate mode carries a setup instruction when given', () => {
    const setup = buildSetup({ mode: 'translate', model: 'm', targetLang: 'vi', systemInstruction: 'names' });
    expect(setup).toMatchObject({ systemInstruction: { parts: [{ text: 'names' }] } });
  });

  it('context mode carries the system prompt and disables barge-in interruption', () => {
    const setup = buildSetup({ mode: 'context', model: 'gemini-4-live', targetLang: 'vi', systemInstruction: 'P' });
    expect(setup).toMatchObject({
      systemInstruction: { parts: [{ text: 'P' }] },
      realtimeInputConfig: {
        activityHandling: 'NO_INTERRUPTION',
        automaticActivityDetection: { endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH', silenceDurationMs: 300 },
      },
      outputAudioTranscription: {},
    });
  });
});
