# Research: Live Tab-Audio Translation Extension

_Date: 2026-12-23 · Scope: Chrome + Edge (MV3), personal project, free-tier first, Vietnamese ↔ English priority, 1–2s latency target._

## Executive summary

| Question | Answer | Confidence |
|---|---|---|
| Can an MV3 extension capture the current tab's audio? | Yes. `chrome.tabCapture.getMediaStreamId()` in the service worker, consumed by an **offscreen document** via `getUserMedia` (Chrome 116+). | High (official docs) |
| Does the user still hear the tab? | Only if we re-route the stream to an `AudioContext` destination. Capturing a tab mutes it otherwise. | High (official docs) |
| Best free cloud engine? | **Gemini Live Translate** (`gemini-4-live-translate`): streaming speech→translation, 70+ languages incl. `vi`, input + output text transcripts, free tier. | High (official docs) |
| Most natural, *context-aware* cloud option? | **Gemini Live** (`gemini-4-live`) with a system prompt carrying page context (video title, channel, glossary). Live Translate takes **audio only, no text input**, so it cannot receive context. | Medium (text-only output for this path must be checked in the spike) |
| Free on-device option? | Chrome built-in AI: **Prompt API with audio input** (Gemini Nano, extensions, Chrome Stable) or **Whisper/PhoWhisper via transformers.js** + **Translator API** (`vi` supported). | Medium: latency for live use is not proven |
| Does on-device work in Edge? | Not via Chrome's built-in APIs (Gemini Nano/Translator are Chrome-specific). Edge = cloud only in v1. | Medium |

**Recommendation:** Cloud default = Gemini Live Translate (purpose-built, lowest risk, free). Add a "Context mode" on Gemini Live for more natural, video-aware wording. On-device mode comes after the cloud path works.

## 1. Tab audio capture (Chrome/Edge MV3)

- Flow: user gesture (popup click / action / shortcut) → service worker calls `chrome.tabCapture.getMediaStreamId({ targetTabId })` → passes the ID to an offscreen document (reason `USER_MEDIA`) → `getUserMedia({ audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId } } })`.
- `chrome.tabCapture` itself is not exposed to offscreen documents. Only the stream ID crosses over.
- **Must** play the stream back through `AudioContext.destination`, or the tab goes silent.
- Capture in the offscreen doc survives page navigation inside the tab. Capture started from a content script would not.
- Source: [Chrome: Audio recording and screen capture](https://developer.chrome.com/docs/extensions/mv3/screen_capture)

**Unverified risks (spike):** DRM sites (Netflix, etc.) may block or silence captured audio. The tab-mute and tab-volume interaction also needs checking.

## 2. Cloud engines

### 2.1 Gemini Live Translate: recommended default
From the official docs ([Live Translate](https://ai.google.dev/gemini-api/docs/live-api/live-translate), [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), [pricing](https://ai.google.dev/gemini-api/docs/pricing)):
- Model `gemini-4-live-translate`; 70+ languages; **Vietnamese (`vi`) listed**.
- Input: raw PCM16, 16 kHz, mono, little-endian (`audio/pcm;rate=16000`), sent in **100 ms chunks** (3,200 bytes).
- Output: translated audio (24 kHz) plus **`outputAudioTranscription`** (the translated text we display) and **`inputAudioTranscription`** (source text with a `languageCode`, so source detection is automatic).
- Target set via `translationConfig.targetLanguageCode`.
- Sessions: up to **60 min continuous** with a GoAway ~50 s before disconnect. The server handles refresh. **120 s of client inactivity closes the session** (keep sending audio, including silence).
- Browser use: WebSocket. Docs recommend **ephemeral tokens** so the API key is never exposed.
- **Free tier:** input/output free; **20,000 TPM**, RPM/RPD not set. Audio bills at **25 tokens/s**: ~1,500 TPM input plus a similar amount of output audio, roughly 3k TPM per stream, well inside free limits.
- **Free-tier data is used to improve Google products** (paid tier is not). This is a privacy note for the user.
- Paid fallback: ~$0.0053/min input + ~$0.0315/min output audio, about **$2.2/hour**.
- Limits: **audio-only input, no text input**. Text-only output isn't documented, so we receive audio and ignore it. The docs note that detection struggles with heavy accents, similar languages and rapid language switching. No latency numbers are published.

### 2.2 Gemini Live (general): "Context mode"
- `gemini-4-live`: free TPM **65,000**. It takes a system instruction, so we can inject the tab title, page description, channel name and a user glossary. That should give more natural, domain-aware phrasing (names, slang, tone).
- To verify in the spike: TEXT response modality for live translation, latency compared with Live Translate, and whether one session can stream translation continuously without turn-taking.

### 2.3 Other options considered
| Engine | Notes | Why not default |
|---|---|---|
| Soniox | Real-time speech translation, `vi` supported, about $0.12/hr (third-party figure; pricing pages inconsistent) | No confirmed free tier |
| Speechmatics | Free plan, real-time vi↔en translation | Free limits unknown; extra vendor |
| Groq Whisper large-v3-turbo | Very fast STT; free ~7,200 audio-s/hour (unverified) | STT only (needs a second translate call); chunked HTTP, not streaming |
| Deepgram | Vietnamese STT, streaming | STT only, credits not free forever |
| OpenAI gpt-realtime-translate | Vietnamese target | Paid (~$4/hr, unverified) |
| Azure Speech Translation | Mature, 5 h/month free (from memory, unverified) | Extra vendor/account; keep as possible adapter |

Sources: [AssemblyAI: real-time translation APIs 2026](https://www.assemblyai.com/blog/best-real-time-speech-translation-apis), [Soniox Vietnamese](https://soniox.com/speech-translation/vietnamese), [Speechmatics Vietnamese](https://www.speechmatics.com/speech-to-text/vietnamese), [Groq rate limits](https://console.groq.com/docs/rate-limits), [my-translator (reference project)](https://github.com/phuc-nt/my-translator)

## 3. On-device engines (Chrome only)

| Option | Facts | Risk |
|---|---|---|
| Prompt API + audio input (Gemini Nano) | Available to **extensions in Chrome Stable**; accepts audio; needs a **GPU with >4 GB VRAM**; model downloads on first use | Chunked prompts, not streaming; Vietnamese transcription quality unknown; early error reports |
| Whisper / PhoWhisper (transformers.js, WebGPU) | Runs in a worker; PhoWhisper-tiny/base ONNX exists for Vietnamese; needs VAD chunking; WASM fallback | Chunking adds latency (probably 2–4 s); VRAM growth reported in long sessions |
| Translator API | Chrome 138+ desktop; **`vi` supported**; on-device model download | Text only, so it pairs with one of the above |

Sources: [Chrome Translator API](https://developer.chrome.com/docs/ai/translator-api), [Prompt API (extensions)](https://developer.chrome.com/docs/extensions/ai/prompt-api), [Prompt multimodal](https://developer.chrome.com/blog/prompt-multimodal-origin-trial), [whisper-web](https://github.com/xenova/whisper-web), [PhoWhisper-next](https://www.github.com/huuquyet/PhoWhisper-next), [Realtime Whisper VRAM discussion](https://huggingface.co/spaces/Xenova/realtime-whisper-webgpu/discussions/1)

**Takeaway:** on-device probably can't meet the 1–2 s target on typical hardware. Ship it as an optional "Private / offline" mode with lower expectations.

## 4. Overlay over fullscreen video

- A normal fixed-position element is hidden when a page element (e.g. a YouTube player) goes fullscreen, because only the fullscreen element's subtree renders.
- Option A: on `fullscreenchange`, move the overlay's shadow host **into** `document.fullscreenElement`, and move it back on exit.
- Option B: render the overlay as a **popover** (`popover="manual"`) and re-call `showPopover()` after entering fullscreen. Top-layer elements stack in insertion order, so it should paint above the fullscreen element.
- Both need verification on YouTube, Netflix, Twitch and `<video>` element fullscreen in the spike. A shadow DOM protects the styles either way. _(Engineering knowledge, not sourced. Confidence: medium.)_

## 5. Open uncertainties to close in the spike (M0)
1. Real latency of Live Translate for vi↔en on real video audio (target ≤2 s).
2. Translation naturalness: Live Translate versus Gemini Live with a context prompt, on the same 5 clips.
3. Whether `outputAudioTranscription` arrives incrementally (live partials) or per turn.
4. DRM sites: is captured audio available?
5. Fullscreen overlay technique (A vs B) on 4 sites.
6. API key in the browser: is a key in `chrome.storage.local` acceptable for personal use, or use ephemeral tokens?

_Note: model names, limits and prices change often. Re-check the official pricing and rate-limit pages before relying on them._
