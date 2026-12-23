import type { EngineMode } from '@/shared/settings';

export interface SetupInput {
  mode: EngineMode;
  model: string;
  targetLang: string;
  systemInstruction?: string;
}

/** Builds the BidiGenerateContentSetup payload for each engine mode. */
export function buildSetup({ mode, model, targetLang, systemInstruction }: SetupInput): Record<string, unknown> {
  const base = {
    model: `models/${model}`,
    inputAudioTranscription: {},
    outputAudioTranscription: {},
  };

  if (mode === 'translate') {
    return {
      ...base,
      generationConfig: {
        responseModalities: ['AUDIO'],
        // false: stay silent on speech that is already in the target language.
        translationConfig: { targetLanguageCode: targetLang, echoTargetLanguage: false },
      },
      // Live Translate takes no text turns, but accepts a setup-time instruction for names/terms.
      ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
    };
  }

  return {
    ...base,
    // Native-audio Live models reliably support AUDIO output; we read the text from outputAudioTranscription
    // and drop the audio.
    generationConfig: { responseModalities: ['AUDIO'] },
    systemInstruction: { parts: [{ text: systemInstruction ?? '' }] },
    // Video speech never pauses for the model; don't let new speech cut off a translation mid-sentence.
    realtimeInputConfig: {
      activityHandling: 'NO_INTERRUPTION',
      // End a turn after 300 ms of silence instead of the ~800 ms server default; Google warns
      // that 100–200 ms fragments speech, so 300 is the floor we use.
      automaticActivityDetection: {
        endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
        silenceDurationMs: 300,
        prefixPaddingMs: 20,
      },
    },
  };
}
