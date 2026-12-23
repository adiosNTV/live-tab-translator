# Research: live tab audio translation extension

_Date: 2026-12-23. Scope: Chrome and Edge on MV3, a personal project, free tiers first, Vietnamese and English as the priority languages, and a latency target of 1 to 2 s._

## Summary

| Question | Answer | Confidence |
|---|---|---|
| Can an MV3 extension capture the current tab's audio? | Yes. The service worker calls `chrome.tabCapture.getMediaStreamId()`, and an offscreen document opens the stream with `getUserMedia`. This needs Chrome 116 or later. | High, from the official docs |
| Does the user still hear the tab? | Only if the extension plays the stream back through an `AudioContext` destination. Otherwise, capture mutes the tab. | High, from the official docs |
| Best free cloud engine? | Gemini Live Translate, `gemini-4-live-translate`. It turns streaming speech into a translation, supports over 70 languages including `vi`, returns text transcripts of the input and the output, and has a free tier. | High, from the official docs |
| Cloud option with the most natural wording that uses context? | Gemini Live, `gemini-4-live`, with a system prompt that carries page context: the video title, the channel and a glossary. Live Translate takes audio only, with no text input, so it can't receive context. | Medium. The spike must check text-only output on this path. |
| Free on-device option? | Chrome's built-in AI. Either the Prompt API with audio input, which runs Gemini Nano and is available to extensions in Chrome Stable, or Whisper and PhoWhisper through transformers.js followed by the Translator API, which supports `vi`. | Medium. Nobody has shown these to be fast enough for live use. |
| Does on-device work in Edge? | Not through Chrome's built-in APIs, because Gemini Nano and the Translator API are Chrome-specific. Edge gets cloud engines only in v1. | Medium |

**Recommendation.** Use Gemini Live Translate as the cloud default, because it is built for this job, carries the least risk and is free. Add a Context mode on Gemini Live for wording that uses the video's context. Build the on-device mode after the cloud path works.

## 1. Tab audio capture in Chrome and Edge MV3

- The flow has 4 steps.
  1. A user gesture happens: a popup click, the toolbar action or a shortcut.
  2. The service worker calls `chrome.tabCapture.getMediaStreamId({ targetTabId })`.
  3. It passes the ID to an offscreen document created with reason `USER_MEDIA`.
  4. The offscreen document calls `getUserMedia({ audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId } } })`.
- Offscreen documents can't call `chrome.tabCapture` themselves. Only the stream ID crosses over.
- The extension must play the stream back through `AudioContext.destination`, or the tab goes silent.
- Capture in the offscreen document survives page navigation inside the tab. Capture started from a content script would not.
- Source: [Chrome: Audio recording and screen capture](https://developer.chrome.com/docs/extensions/mv3/screen_capture)

**Risks for the spike to check.** DRM sites such as Netflix may block or silence captured audio. The interaction with tab mute and tab volume also needs a check.

## 2. Cloud engines

### 2.1 Gemini Live Translate, the recommended default

These facts come from the official docs: [Live Translate](https://ai.google.dev/gemini-api/docs/live-api/live-translate), [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) and [pricing](https://ai.google.dev/gemini-api/docs/pricing).

- The model is `gemini-4-live-translate`. It supports over 70 languages, and the list includes Vietnamese, `vi`.
- Input is raw PCM16 audio, 16 kHz, mono, little-endian, with MIME type `audio/pcm;rate=16000`. The client sends it in 100 ms chunks of 3,200 bytes.
- Output is translated audio at 24 kHz plus two transcripts. `outputAudioTranscription` is the translated text that the overlay displays. `inputAudioTranscription` is the source text with a `languageCode`, so source language detection comes for free.
- `translationConfig.targetLanguageCode` sets the target language.
- A session runs up to 60 minutes. The server sends a GoAway about 50 s before it disconnects and handles the refresh. After 120 s with no input from the client, the server closes the session, so the client keeps sending audio, including silence.
- Browsers connect over a WebSocket. The docs recommend ephemeral tokens so the API key is never exposed.
- The free tier charges nothing for input or output and allows 20,000 tokens per minute. Requests per minute and per day are not limited. Audio costs 25 tokens per second, so one stream uses about 1,500 tokens per minute of input plus a similar amount of output audio. That is about 3,000 tokens per minute per stream, well inside the free limit.
- Google uses free-tier data to improve its products. The paid tier does not. Users need to know this.
- The paid fallback costs about $0.0053 per minute of input and $0.0315 per minute of output audio, which is about $2.20 per hour.
- Limits: the model takes audio input only, with no text input. The docs don't describe text-only output, so the extension receives the audio and ignores it. The docs say detection struggles with heavy accents, similar languages and fast language switching. Google publishes no latency numbers.

### 2.2 Gemini Live as Context mode

- `gemini-4-live` allows 65,000 tokens per minute on the free tier. It takes a system instruction, so the extension can pass the tab title, page description, channel name and a user glossary. That should make names, slang and tone more natural.
- The spike must check three things: text response modality for live translation, latency compared with Live Translate, and whether one session can stream a translation continuously without taking turns.

### 2.3 Other engines considered

| Engine | Notes | Why it isn't the default |
|---|---|---|
| Soniox | Real-time speech translation with `vi` support, about $0.12 per hour. The figure comes from a third party, and the pricing pages disagree. | No confirmed free tier |
| Speechmatics | Free plan with real-time Vietnamese and English translation | Free limits unknown, and it adds a vendor |
| Groq Whisper large-v3-turbo | Very fast speech recognition. The free tier allows about 7,200 audio seconds per hour, unverified. | Speech recognition only, so it needs a second call to translate. It uses chunked HTTP requests and does not stream. |
| Deepgram | Streaming Vietnamese speech recognition | Speech recognition only. Its credits run out. |
| OpenAI gpt-realtime-translate | Supports Vietnamese as a target | Paid, about $4 per hour, unverified |
| Azure Speech Translation | Mature, with 5 free hours per month, a figure from memory and unverified | Adds a vendor and an account. Kept as a possible adapter. |

Sources: [AssemblyAI: real-time translation APIs 2026](https://www.assemblyai.com/blog/best-real-time-speech-translation-apis), [Soniox Vietnamese](https://soniox.com/speech-translation/vietnamese), [Speechmatics Vietnamese](https://www.speechmatics.com/speech-to-text/vietnamese), [Groq rate limits](https://console.groq.com/docs/rate-limits), [my-translator, a reference project](https://github.com/phuc-nt/my-translator)

## 3. On-device engines, Chrome only

| Option | Facts | Risk |
|---|---|---|
| Prompt API with audio input, running Gemini Nano | Available to extensions in Chrome Stable. Accepts audio. Needs a GPU with more than 4 GB of VRAM. Downloads the model on first use. | Takes chunked prompts and does not stream. Vietnamese transcription quality is unknown. Early users report errors. |
| Whisper or PhoWhisper through transformers.js on WebGPU | Runs in a worker. PhoWhisper-tiny and PhoWhisper-base exist as ONNX models for Vietnamese. Needs voice activity detection to cut chunks. Falls back to WASM. | Chunking adds latency, probably 2 to 4 s. Users report VRAM growth in long sessions. |
| Translator API | Chrome 138 or later on desktop. Supports `vi`. Downloads a model to the device. | Translates text only, so it must pair with one of the options above. |

Sources: [Chrome Translator API](https://developer.chrome.com/docs/ai/translator-api), [Prompt API for extensions](https://developer.chrome.com/docs/extensions/ai/prompt-api), [Prompt API multimodal input](https://developer.chrome.com/blog/prompt-multimodal-origin-trial), [whisper-web](https://github.com/xenova/whisper-web), [PhoWhisper-next](https://www.github.com/huuquyet/PhoWhisper-next), [Realtime Whisper VRAM discussion](https://huggingface.co/spaces/Xenova/realtime-whisper-webgpu/discussions/1)

**Conclusion.** On-device engines probably can't meet the 1 to 2 s target on typical hardware. Ship them as an optional private, offline mode and tell users to expect more lag.

## 4. Overlay over fullscreen video

- When a page element such as a YouTube player goes fullscreen, the browser renders only that element's subtree. A normal fixed-position element disappears.
- Option A: on `fullscreenchange`, move the overlay's shadow host into `document.fullscreenElement`, and move it back on exit.
- Option B: render the overlay as a popover with `popover="manual"`, and call `showPopover()` again after the page enters fullscreen. Top-layer elements stack in insertion order, so the overlay should paint above the fullscreen element.
- Both options need testing on YouTube, Netflix, Twitch and fullscreen `<video>` elements during the spike. A shadow DOM protects the styles in both cases. This section comes from engineering knowledge, with no source, at medium confidence.

## 5. Open questions for the spike, M0

1. The real latency of Live Translate between Vietnamese and English on real video audio. The target is at most 2 s.
2. Translation naturalness of Live Translate compared with Gemini Live plus a context prompt, on the same 5 clips.
3. Whether `outputAudioTranscription` arrives word by word or once per turn.
4. Whether captured audio is available on DRM sites.
5. Which fullscreen overlay technique, A or B, works on 4 sites.
6. Whether a key in `chrome.storage.local` is acceptable for personal use, or the extension should use ephemeral tokens.

_Model names, limits and prices change often. Check the official pricing and rate-limit pages again before relying on them._
