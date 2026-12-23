# Gemini Live API latency tuning for real-time speech-translation captions (as of 2026-12-23)

Scope: Chrome/Edge MV3 extension, tab audio sent as 16 kHz PCM16 mono in 100 ms base64 JSON chunks over WebSocket `BidiGenerateContent`. Two modes: (a) Context mode with `gemini-4-live`, AUDIO output, `outputAudioTranscription`, NO_INTERRUPTION; (b) `gemini-4-live-translate` with `translationConfig.targetLanguageCode`. Goal: 1-2 s from speech to caption, VI<->EN.

Note: Google moved its docs from ai.google.dev to aistudio.google.com (old URLs return 301). Every URL below is the current location, fetched 2026-12-23.

## Current models and published latency numbers

### Takeaway
As of December 2026 the GA Live models are `gemini-live-1`, `gemini-4-live`, `gemini-4-live-translate` and `gemini-transcribe-live-1`, plus `gemini-live-duplex-1` (Live Interactions only). Published latency figures:
- Gemini 4 Live: 0.39 s time to first audio (TTFA), measured after the end of the user's turn.
- Gemini 4 Live Translate: 1.83 s to start translating, per Google's own test.
- An independent test of the older 3.5 Live Translate preview: a steady 1.5-1.9 s lag.

Given these, 1-2 s from speech to caption is realistic for Live Translate. Context mode is held back mainly by turn detection, not by how fast the model generates.

### Cited Findings
- Model table, all on free and paid tiers:
  - `gemini-live-1`: GA, `thinking_level` minimal to high, both Live Interactions and `BidiGenerateContent`.
  - `gemini-live-duplex-1`: Live Interactions only, billed per minute, async reasoning low to high, no minimal level.
  - `gemini-4-live`: GA, `BidiGenerateContent` only, `thinking_level` minimal to high.
  - `gemini-4-live-translate`: GA, audio-only output.
  - `gemini-transcribe-live-1`: GA, text transcription.
  - Source: [Live API overview](https://aistudio.google.com/docs/live-api)
- The capabilities page also lists `gemini-3.8-live`, `gemini-3.8-live-extended-thinking`, `gemini-3.1-flash-live-preview` and `gemini-2.5-flash-native-audio-preview-12-2025` as older or legacy models — [Capabilities](https://aistudio.google.com/docs/live-api/capabilities)
- Google's model page claims `gemini-4-live` "Cuts Time to First Audio by over 3x compared to Gemini 3.8 Live" and gives no absolute figure. The page's last update is December 2026 — [gemini-4-live model page](https://aistudio.google.com/docs/models/gemini-4-live)
- Google introduced Gemini 4 Live and Live Translate on 2 December 2026 — [The Batch, 2026-12-18](https://www.deeplearning.ai/the-batch/google-drops-the-awkward-silence/)
- Artificial Analysis benchmark figures, per The Batch:
  - Gemini 4 Live TTFA was 0.39 s, second-fastest of 16 models. Fastest was Raon SpeechChat at 0.04 s.
  - Gemini 3.8 Live: 1.18 s. Gemini 3.8 Live Extended Thinking: 1.35 s. OpenAI models: 0.81-1.34 s.
  - **The Artificial Analysis run used Gemini 4 Live at HIGH thinking.** Google has not published speed at the default, low or medium levels.
  - Source: [The Batch](https://www.deeplearning.ai/the-batch/google-drops-the-awkward-silence/); the leaderboard labels the entry "Gemini 4 Live (High) (0.39s)" ([Artificial Analysis S2S leaderboard](https://artificialanalysis.ai/models/speech-to-speech))
- **Live Translate "started translating fastest among five systems tested by Google, at 1.83 seconds."** Ongoing lag was not reported. Qwen 3.8 LiveTranslate was slightly more accurate than Gemini in Google's own test — [The Batch](https://www.deeplearning.ai/the-batch/google-drops-the-awkward-silence/)
- How TTFA is defined: the delay from the end of the user's turn to the first audio packet. 95% of Gemini 4 Live responses begin with filler phrases, so first audio is not necessarily useful content (anecdotal/secondary) — [AlphaSignal](https://alphasignal.ai/news/google-s-gemini-4-live-answers-voice-calls-in-0-39-seconds)
- Independent measurement of `gemini-3.5-live-translate-preview` (older model) over a 452 s stream: a steady 1.51 s completion lag into Spanish and 1.92 s into Japanese, with no drift. Measured 15-16 September 2026 on one API key — [LiveLingo guide](https://www.livelingo.io/guides/gemini-3-8-live)
- For an older generation: Gemini 3.8 Live's average TTFA fell to 1.18 s, from 2.99 s on the previous Gemini model — [BeInCrypto](https://beincrypto.com/gemini-3-8-live-speech-benchmark/)
- Conflicting secondary reports put Gemini 4 Live's Speech-to-Speech Index score at 83.4 (rank 4) or 84.7, and its τ-Voice score at 79.6% or 75.0% — [AlphaSignal](https://alphasignal.ai/news/google-s-gemini-4-live-answers-voice-calls-in-0-39-seconds); [OrcaRouter](https://www.orcarouter.ai/blog/gemini-4-live-launch)

### Inferences
- TTFA counts from the end of the turn. For captions on continuous speech, what matters is the time from speech start to turn end (VAD) plus TTFA plus the transcription stream. That makes turn detection the dominant cost in Context mode.
- The 1.5-1.9 s lag measured on the 3.5 translate preview, and Google's 1.83 s start time for 4 Live Translate, both sit inside the 1-2 s target. Vietnamese was not measured.
- `gemini-4-live` HIGH thinking gave 0.39 s on Artificial Analysis. Default/MINIMAL should be equal or faster, but nobody has published a number for it.

### Gaps
- No published latency for Vietnamese, or for EN<->VI pairs on either model.
- No primary Google blog post was fetched. MarkTechPost returned 403, so the 0.39 s and 1.83 s figures come from The Batch and the Artificial Analysis leaderboard.
- No published p95 or tail latency.

## Automatic VAD tuning (automaticActivityDetection)

### Takeaway
VAD sets how long Context mode waits before it responds. For low latency, use:
- `endOfSpeechSensitivity: END_SENSITIVITY_HIGH` (already the default).
- `silenceDurationMs` of about 300-500 ms. Google recommends 500-800 ms and warns that 100-200 ms fragments utterances.
- `prefixPaddingMs` of 20-100 ms. Never 0.

On videos where speakers rarely pause, automatic VAD may not end a turn for many seconds. Use manual or hybrid turn ending (next section).

### Cited Findings
- Fields: `disabled` (default false), `startOfSpeechSensitivity`, `endOfSpeechSensitivity`, `prefixPaddingMs`, `silenceDurationMs` — [API reference](https://aistudio.google.com/api-reference/live)
- Sensitivity defaults and meanings, quoted from the reference:
  - Start: "The default is START_SENSITIVITY_HIGH". HIGH means "detect the start of speech more often".
  - End: "The default is END_SENSITIVITY_HIGH". HIGH means "ends speech more often".
  - Source: [API reference](https://aistudio.google.com/api-reference/live)
- `silenceDurationMs` is the "Required non-speech duration before end-of-speech is committed. A larger value tolerates longer gaps but increases latency" — [API reference](https://aistudio.google.com/api-reference/live)
- Google's guidance on `silenceDurationMs`, quoted:
  - Server default: "approximately 800ms".
  - Recommended range: 500-800 ms.
  - "Too high (e.g., 2000ms+)" increases perceived latency.
  - 100-200 ms "fragments utterances" and hurts response quality.
  - `prefixPaddingMs` "A value of 0 may cause the beginning of words to be clipped".
  - Source: [Capabilities](https://aistudio.google.com/docs/live-api/capabilities)
- The doc's example config uses START_SENSITIVITY_LOW, END_SENSITIVITY_LOW, prefixPaddingMs 20 and silenceDurationMs 100. That is an illustration only and contradicts the 500-800 ms guidance on the same page — [Capabilities](https://aistudio.google.com/docs/live-api/capabilities)
- `turnCoverage` decides which input counts as the user's turn:
  - Default for Gemini 3.1 and later: `TURN_INCLUDES_AUDIO_ACTIVITY_AND_ALL_VIDEO`, which excludes silence.
  - `TURN_INCLUDES_ALL_INPUT` includes inactivity.
  - Source: [API reference](https://aistudio.google.com/api-reference/live)
- `activityHandling`: `START_OF_ACTIVITY_INTERRUPTS` is the default (barge-in). `NO_INTERRUPTION` means "The model's response will not be interrupted" — [API reference](https://aistudio.google.com/api-reference/live)
- `gemini-4-live` uses "upgraded telephony Voice Activity Detection (VAD)" — [gemini-4-live model page](https://aistudio.google.com/docs/models/gemini-4-live)
- `gemini-3.8-live` (an older GA model) reportedly "performs no server-side speech detection", so streamed audio got no response at all unless manual activity signals were sent. Observed September 2026, and not confirmed by Google — [LiveLingo](https://www.livelingo.io/guides/gemini-3-8-live)

### Inferences
- Continuous speech in Context mode: a turn ends only after `silenceDurationMs` of non-speech. Talking-head videos with background music may never produce one, so the caption lags until the speaker breathes. Expect multi-second to tens-of-seconds delays. Captions then arrive in bursts, one per turn, at roughly turn length + about 0.3-0.8 s VAD + TTFA + generation time.
- Keep NO_INTERRUPTION in Context mode. With barge-in, the next speech onset would cut off the previous turn's translation, which is fatal for captions.
- END_SENSITIVITY_HIGH with `silenceDurationMs` around 300-400 ms is a reasonable aggressive setting for captions. Fragmentation costs less in translation than in dialogue, though translation quality on fragments does drop. Test against 500 ms.
- Model names drift. Verify that `gemini-4-live` actually emits turns with automatic VAD before relying on it, given the reported 3.8 behaviour.

### Gaps
- Google gives no numeric mapping from sensitivity enums to thresholds.
- Nobody has published measurements of how `silenceDurationMs` affects caption latency on continuous media.

## Manual and hybrid activity detection

### Takeaway
Manual activity detection (`disabled: true`, client sends `activityStart`/`activityEnd`) lets the extension force turn ends, for example every 2-4 s at the quietest point. This turns Context mode into chunked translation with a bounded delay.

Hybrid VAD keeps server VAD on and has the client send `audioStreamEnd` to skip the silence wait. Google says this gives "minimal latency".

The pitfalls are reported stalls and 1011 timeouts after `activityEnd`, and clipped first syllables, since the server adds no pre-roll buffer in manual mode.

### Cited Findings
- Manual mode:
  - Set `automaticActivityDetection.disabled: true`; the client sends `activityStart`/`activityEnd`.
  - "An audioStreamEnd isn't sent in this configuration."
  - The server adds no pre-speech buffer and no silence tolerance.
  - Google recommends at least 500 ms end-of-speech threshold in the client detector.
  - Source: [Capabilities](https://aistudio.google.com/docs/live-api/capabilities)
- activityStart/activityEnd "can only be sent if automatic (i.e. server-side) activity detection is disabled". audioStreamEnd should be sent only when automatic detection is enabled — [API reference](https://aistudio.google.com/api-reference/live)
- Hybrid VAD:
  - Server VAD stays on for speech start.
  - The client sends `audio_stream_end` when its local VAD hears speech stop. This skips the default silence-detection delay so the response returns "with minimal latency".
  - Server VAD remains as a fallback.
  - Sources: [Capabilities](https://aistudio.google.com/docs/live-api/capabilities); "zero-latency turn finalization" — [Live transcribe](https://aistudio.google.com/docs/live-api/live-transcribe)
- Reported failure modes (developer forum, anecdotal):
  - Gemini never responds after ActivityEnd and the session dies with "1011 keepalive ping timeout" (2.5 native audio preview, and WebRTC).
  - The client VAD never accumulates silence because the capture track stops delivering frames.
  - Stray noise sent between activityEnd and the next activityStart stalls the model; the advice is to send nothing in that gap.
  - Sources: [Forum 141373](https://discuss.ai.google.dev/t/gemini-2-5-flash-native-audio-preview-with-manual-vad-disabled-true-gemini-never-responds-after-activityend-session-dies-with-1011-keepalive-ping-timeout/141373); [Forum 142838](https://discuss.ai.google.dev/t/gemini-live-manual-vad-webrtc-1011-keepalive-timeout-after-activityend-is-inference-guaranteed-to-trigger/142838)
- A manual activityStart -> PCM -> activityEnd sequence did elicit responses from `gemini-3.8-live` when automatic VAD did not — [LiveLingo](https://www.livelingo.io/guides/gemini-3-8-live)

### Inferences
- Forcing a turn every N seconds is viable but needs care:
  - Choose N of about 2-4 s and cut at a low-energy frame, so translations are not split mid-word.
  - Send `activityStart` immediately after `activityEnd`, or the next speech is lost. Alternatively, buffer about 200 ms of pre-roll.
  - With NO_INTERRUPTION, the model translates turn k while turn k+1 is being captured.
  - Expected caption delay is about N/2 on average (up to N), plus TTFA (about 0.4 s or less), plus transcript streaming. N = 2 s gives roughly 1.5-2.5 s.
- Hybrid mode is the lower-risk change: keep server VAD and send `audioStreamEnd` from a client VAD, or on a timer, during pauses. Whether `audioStreamEnd` sent mid-speech forces a turn end has not been documented or tested.
- Every forced cut loses cross-sentence context. Keep the session (and its context) alive so the model still sees prior turns.

### Gaps
- No official statement on whether frequent forced turns degrade quality or trigger rate limiting.
- No official fix for the activityEnd stall. The forum threads are unresolved.

## TEXT vs AUDIO response modality, transcription, native audio

### Takeaway
The docs disagree on whether text output exists:
- The Live overview and capabilities pages describe output as audio plus transcripts, and say native audio models support only AUDIO.
- The `gemini-4-live` model page says "Output: Text and audio".

The documented route to text is `responseModalities: [AUDIO]` plus `outputAudioTranscription`. Live Translate is audio-only, with transcripts.

### Cited Findings
- "The native audio models only support the AUDIO response modality." For text, use output audio transcription — [Capabilities](https://aistudio.google.com/docs/live-api/capabilities)
- The Live API overview lists output as "Audio (raw 16-bit PCM, 24 kHz, little-endian), text transcripts". It does not list plain text output for any model — [Live API overview](https://aistudio.google.com/docs/live-api)
- The `gemini-4-live` model page lists "Output: Text and audio", which conflicts with the pages above — [gemini-4-live model page](https://aistudio.google.com/docs/models/gemini-4-live)
- Output transcriptions "are part of the Generation output". The last one in a turn is sent before `generationComplete`/`interrupted`. Ordering against audio is not guaranteed, but the server "tries to send transcripts close to the matching audio" — [API reference](https://aistudio.google.com/api-reference/live)
- Live Translate: `responseModalities: ["AUDIO"]`, output is audio only, and `inputAudioTranscription`/`outputAudioTranscription` give transcripts with a `languageCode` — [Live Translate](https://aistudio.google.com/docs/live-translate)
- `gemini-transcribe-live-1` streams `interim_input_transcription`, described as "low-latency, speculative partial hypotheses updated while the speaker is actively talking", and suggests it for live subtitles. Sessions are limited to 10 minutes — [Live transcribe](https://aistudio.google.com/docs/live-api/live-transcribe)
- Forum report: on Gemini 3.1 Flash Live, inputTranscription stopped streaming incrementally (older model) — [Forum 136977](https://discuss.ai.google.dev/t/gemini-live-flash-3-1-api-inputtranscription-no-longer-streams-incrementally/136977)

### Inferences
- Because output transcription is tied to audio generation, the caption text arrives roughly at audio pace, not token-generation pace. Showing transcript deltas as they arrive, without waiting for turnComplete, is the main way to cut latency here.
- Trying `responseModalities: ["TEXT"]` on `gemini-4-live` is a cheap experiment given the model page's claim. Expect a possible setup error. Half-cascade models (text output) seem to have been retired from the current lineup; none is listed.
- An alternative pipeline: `gemini-transcribe-live-1` interim captions (source language, near zero delay) plus a separate text MT step. This can show source text immediately and translation slightly later, but it adds a second call.

### Gaps
- No measurements compare transcript-only latency with what a direct TEXT modality would give.
- Whether `gemini-4-live` really accepts a TEXT modality has not been confirmed.

## Thinking configuration

### Takeaway
Current Live models use `thinkingLevel`, not `thinkingBudget`. On `gemini-4-live`, leave `thinkingLevel` unset or set it to `MINIMAL`; this is the "fast default mode". `thinkingBudget: 0` is rejected on the current models. No thinking options are documented for Live Translate.

### Cited Findings
- `gemini-live-1`: omit `thinkingLevel` or set MINIMAL for "fast default responses". LOW/MEDIUM/HIGH enable background reasoning. `thinkingBudget` is rejected — [Capabilities](https://aistudio.google.com/docs/live-api/capabilities)
- `gemini-4-live`:
  - "Fast default mode (omit thinking_level or set MINIMAL)".
  - LOW/MEDIUM/HIGH "Runs background reasoning for multi-step tasks while speaking updates".
  - `thinking_budget` and XHIGH are not supported.
  - Source: [gemini-4-live model page](https://aistudio.google.com/docs/models/gemini-4-live)
- `gemini-3.1-flash-live-preview` defaults to minimal "to optimize for lowest latency". `gemini-live-duplex-1` defaults to medium and rejects minimal. `gemini-2.5-flash-native-audio-preview-12-2025` uses `thinkingBudget` — [Capabilities](https://aistudio.google.com/docs/live-api/capabilities)
- The 0.39 s Artificial Analysis TTFA figure was measured at HIGH thinking — [The Batch](https://www.deeplearning.ai/the-batch/google-drops-the-awkward-silence/)

### Inferences
- Make sure the Context-mode setup does not set any thinking level above MINIMAL. Remove any legacy `thinkingBudget` field, which errors on `gemini-4-live`.
- Avoid `gemini-live-duplex-1` for captions: medium thinking cannot be disabled, billing is per minute, and it is Live Interactions only.

### Gaps
- No published TTFA for MINIMAL vs HIGH on `gemini-4-live`.

## Live Translate streaming behaviour and settings

### Takeaway
`gemini-4-live-translate` translates continuously, "as the speaker talks without waiting for turns". It has no lag or latency knob. Its only behavioural switches are:
- `echoTargetLanguage` (default false: stays silent when the input is already in the target language).
- An optional `systemInstruction`.

Google reports about 1.83 s to the first translation.

### Cited Findings
- "Continuous stream processing", translating "as the speaker talks without waiting for turns". The page calls the model "low-latency" and gives no figures — [Live Translate](https://aistudio.google.com/docs/live-translate)
- `translationConfig` sits inside `generationConfig` on WebSockets, with fields:
  - `targetLanguageCode`: BCP-47, default "en".
  - `echoTargetLanguage`: default false. With true, "background noise or music may introduce artifacts".
  - Source: [Live Translate](https://aistudio.google.com/docs/live-translate); also [API reference](https://aistudio.google.com/api-reference/live)
- Other settings and limits:
  - The optional voice preset is one of 2,000+; omitting it gives instant voice replication.
  - `systemInstruction` is accepted only at setup and can steer terminology and formality.
  - Instructions that change formatting or ask for tasks other than translation are "unsupported and may be ignored or degrade translation output".
  - Audio input only, no text input, no tools.
  - Source: [Live Translate](https://aistudio.google.com/docs/live-translate)
- Session limits:
  - The session closes after "120 seconds of client inactivity" (1008) with no GoAway; WebSocket ping does not count.
  - Maximum 60 min, with a GoAway `timeLeft` about 50 s before the end.
  - Keep-alive silence is billed.
  - Source: [Live Translate](https://aistudio.google.com/docs/live-translate)
- Language detection "struggles with heavy accents, similar languages ... or rapid language switches"; Google says this affects the input transcript — [Live Translate](https://aistudio.google.com/docs/live-translate)
- 1.83 s to start translating; continuous lag not reported — [The Batch](https://www.deeplearning.ai/the-batch/google-drops-the-awkward-silence/)
- The older 3.5 translate preview held a steady 1.5-1.9 s lag over 7.5 min — [LiveLingo](https://www.livelingo.io/guides/gemini-3-8-live)

### Inferences
- Live Translate is the most direct way to meet the 1-2 s target for continuous video speech. VAD tuning probably does not apply, since it does not wait for turns. Whether `realtimeInputConfig` is honoured there is not documented.
- For VI<->EN: set `echoTargetLanguage: false` so English segments are not repeated when the target is English. A mixed-language video then produces captions only for the non-target speech.
- During silent stretches, send silence chunks (which are billed) to avoid the 120 s inactivity close.

### Gaps
- Vietnamese is presumably among the "70+ languages", but the full table was not checked.
- No documented setting to trade lag against accuracy.

## Chunk size and audio format

### Takeaway
The docs conflict:
- Best practices say 20-40 ms chunks (or 20-100 ms) and no significant buffering.
- The Live Translate and Live Transcribe pages say 100 ms chunks.

Format is 16 kHz PCM16 LE mono, `audio/pcm;rate=16000`, which the extension already uses. Moving from 100 ms to 40 ms saves at most about 30-60 ms on average. That is small next to VAD and model time.

### Cited Findings
- "Send audio in chunks of 20ms to 40ms"; "small chunks (20ms - 100ms) to minimize latency"; "Don't buffer input audio significantly (such as 1 second)" — [Best practices](https://aistudio.google.com/docs/live-api/best-practices)
- "Send audio in chunks of 100ms" (3,200 bytes) — [Live Translate](https://aistudio.google.com/docs/live-translate)
- "100 ms chunks (1,024 to 2,048 frames at 16 kHz ...)" — [Live transcribe](https://aistudio.google.com/docs/live-api/live-transcribe)
- Input is natively 16 kHz; other rates are resampled. Output is 24 kHz — [Capabilities](https://aistudio.google.com/docs/live-api/capabilities)
- Filter out empty or "<= 4-byte all-zero leading PCM chunks". Resample 44.1/48 kHz to 16 kHz on the client — [Best practices](https://aistudio.google.com/docs/live-api/best-practices)
- Native audio uses about 25 tokens per second of audio — [Best practices](https://aistudio.google.com/docs/live-api/best-practices)

### Inferences
- Keep 100 ms for Live Translate, since that is the documented value. For Context mode, 40-50 ms is a cheap test.
- Base64 JSON overhead at 32 kB/s is negligible.
- Resample on the client so the server does not spend time resampling.

### Gaps
- No measurements of chunk size against latency.

## Connection setup, warm-up, auth, region, tier

### Takeaway
Google advises against keeping pre-warmed idle connections: "Open sessions only when ready to send input". Other points:
- A direct client-to-Gemini connection with ephemeral tokens avoids a proxy hop.
- Use session resumption and context compression so long videos do not pay reconnect or context-growth costs.
- The free tier is available for all four GA BidiGenerateContent models. There is no documented latency or queueing difference by tier.

### Cited Findings
- "avoid pre-warmed idle connection pools"; "Open sessions only when ready to send input" — [Best practices](https://aistudio.google.com/docs/live-api/best-practices)
- "Avoiding a backend media proxy lowers latency". For browsers, connect directly with ephemeral tokens minted by a backend; `BidiGenerateContent` has its own ephemeral tokens — [Live API overview](https://aistudio.google.com/docs/live-api)
- Without context window compression, audio-only sessions are capped at 15 min. Session resumption handles let you reconnect without losing context. Use the GoAway `timeLeft` to reconnect early — [Best practices](https://aistudio.google.com/docs/live-api/best-practices)
- Free-tier TPM:
  - `gemini-4-live`: 65,000.
  - `gemini-4-live-translate`: 20,000.
  - `gemini-transcribe-live-1`: 50,000.
  - `gemini-live-1`: 65,000, with 5 concurrent sessions and 20 RPD.
  - Tier 1 TPM: 250k for gemini-4-live, 100k for translate.
  - "Specified rate limits are not guaranteed and actual capacity may vary."
  - Source: [Rate limits](https://aistudio.google.com/docs/rate-limits)
- `gemini-4-live` is free of charge on the free tier, and free-tier data is used to improve products — [gemini-4-live model page](https://aistudio.google.com/docs/models/gemini-4-live)
- `gemini-4-live` does not support Priority inference — [gemini-4-live model page](https://aistudio.google.com/docs/models/gemini-4-live)
- Paid pricing:
  - gemini-4-live: audio in $0.005/min, audio out $0.018/min — [model page](https://aistudio.google.com/docs/models/gemini-4-live)
  - Live Translate: about $0.0368/min — [The Batch](https://www.deeplearning.ai/the-batch/google-drops-the-awkward-silence/)

### Inferences
- At about 25 tokens per second, 1 min of audio is about 1,500 input tokens, plus output. The free translate limit of 20k TPM easily covers one real-time stream.
- Possibly warm the session as soon as the user enables captions on a tab, accepting the 120 s inactivity close. Do not keep a pool.
- The MV3 offscreen document can hold the WebSocket directly. Use an ephemeral token from a backend if the API key must not ship in the extension.

### Gaps
- No documented regional endpoints for the Gemini Developer API Live service; the docs do not cover it.
- No published setup or handshake time for the connection.
- No evidence either way that the free tier is deprioritised.

## Developer reports and benchmarks (2025-2026)

### Takeaway
Independent data:
- Artificial Analysis TTFA: Gemini 4 Live (High) 0.39 s; 3.8 Live 1.18 s; an older model 2.99 s.
- One measured continuous-translation lag of about 1.5-1.9 s, on the 3.5 translate preview.

Developer forum reports mainly concern manual-VAD stalls and transcription-streaming regressions, not raw speed.

### Cited Findings
- See the Artificial Analysis and The Batch figures in the first section — [Artificial Analysis](https://artificialanalysis.ai/models/speech-to-speech); [The Batch](https://www.deeplearning.ai/the-batch/google-drops-the-awkward-silence/)
- Gemini 3.1 Flash Live production observations — [Forum 136670](https://discuss.ai.google.dev/t/gemini-3-1-flash-live-great-upgrade-from-2-5-two-model-behavior-observations-from-production-voice-app/136670) (not fetched)
- Manual-VAD 1011 stall threads — [Forum 141373](https://discuss.ai.google.dev/t/gemini-2-5-flash-native-audio-preview-with-manual-vad-disabled-true-gemini-never-responds-after-activityend-session-dies-with-1011-keepalive-ping-timeout/141373)

### Inferences
- Ranked levers for this extension, by expected effect:
  1. **Use Live Translate for continuous speech.** It does not wait for turns, and its lag is about 1.5-2 s. This is the largest lever.
  2. **In Context mode, bound turn length.** Use manual or hybrid turn ends every 2-4 s, or `silenceDurationMs` of about 300-500 ms with END_SENSITIVITY_HIGH. This saves seconds on continuous media.
  3. **Show transcript deltas immediately** instead of waiting for turnComplete. This saves hundreds of ms to seconds per turn.
  4. **Keep thinking at MINIMAL or unset.** This saves hundreds of ms, extrapolated from the 3.8 Extended Thinking delta of about 0.17 s.
  5. **Connect directly without a proxy, and use resumption and compression.** This saves tens of ms and avoids stalls.
  6. **Use 20-50 ms chunks.** This saves 30-60 ms at most.

### Gaps
- No public benchmark of caption latency specifically, as opposed to TTFA, for Gemini Live.
