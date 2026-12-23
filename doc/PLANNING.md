# Planning: Live Tab Translator

_Date: 2026-12-23. Companion to `PRD.md` and `RESEARCH.md`._

## 1. Architecture

```
 Popup (Start/Stop, target lang) ──msg──▶ Service worker
                                           │ tabCapture.getMediaStreamId({targetTabId})
                                           │ create offscreen doc (USER_MEDIA)
                                           ▼
                                   Offscreen document
                                   getUserMedia(tab stream)
                                   ├─▶ AudioContext.destination   (user keeps hearing audio)
                                   └─▶ AudioWorklet: downmix → 16 kHz PCM16 → 100 ms chunks
                                           │
                                           ▼
                                   Engine adapter ──WebSocket──▶ Gemini Live / Live Translate
                                           │ (or on-device worker)
                                           ▼ caption events {text, isFinal, srcLang}
                                   Service worker ──tabs.sendMessage──▶ Content script
                                                                       Shadow-DOM overlay
                                                                       (drag, scale, 2-line clamp,
                                                                        fullscreen re-attach)
```

### Components

| Component | Responsibility |
|---|---|
| `background` service worker | Owns session state. Gets the stream ID. Creates and closes the offscreen document. Injects the overlay with `scripting.executeScript`. Relays captions and sets the badge. |
| `offscreen` | Runs the audio pipeline and the engine adapter. The WebSocket lives here because the browser can suspend the service worker. |
| `audio-worklet` | Downsamples to 16 kHz mono PCM16 and emits 3,200-byte chunks of 100 ms. |
| `engines/*` | `GeminiTranslateEngine`, `GeminiContextEngine`, and later `OnDeviceEngine`, all behind one interface. |
| `content/overlay` | Caption UI in a closed shadow root. Drag and scale use pointer events and CSS `transform`. Handles fullscreen. |
| `popup` and `options` | Controls and settings. |
| `storage` | `chrome.storage.sync` holds settings, style, position and scale. `chrome.storage.local` holds the API key. |

### Engine interface

This is the only abstraction the project adds.

```ts
interface Engine {
  start(opts: { targetLang: string; context?: string }): Promise<void>;
  pushAudio(pcm16: ArrayBuffer): void;      // 100 ms chunks
  onCaption(cb: (c: { text: string; isFinal: boolean; srcLang?: string }) => void): void;
  onError(cb: (e: EngineError) => void): void;
  stop(): Promise<void>;
}
```

### Progressive context in Context mode

The main design is one long-lived Gemini Live session on `gemini-4-live` with text output. A Live session keeps everything it has heard in its context. Context builds up with no extra requests and no extra latency.

```
 metadata seed ─▶ [ Gemini Live session: audio in ─▶ translated text out ]
                        ▲  remembers all prior audio + its own translations
                        │
 every ~2 min: ask for an updated "memory" (topic, speakers, names→translations)
                        │
 on GoAway / reconnect: new session seeded with metadata + memory + last ~10 lines
```

- System instruction: "You are a live subtitle translator. Translate to {target}. Use everything said so far to resolve meaning, names and tone. Keep names/terms consistent with your memory. Output only the subtitle text."
- Memory refresh: a short text turn asks the model for its memory as JSON. The offscreen document stores it and uses it only to seed reconnects. M0 must check that a text turn mid-session doesn't interrupt the audio translation. If it does, a separate Flash call generates the memory instead.
- Fallback design, if the Live session can't stream text translation well: a cascade. Live Translate's `inputAudioTranscription` gives the source text. Gemini Flash translates each phrase with a prompt of metadata, memory and the last N source and translation pairs. This gives more control. One request per phrase hits the free-tier requests-per-minute limit, and the Flash free limit is unverified. Requests would be throttled to phrase boundaries.

### Key decisions

| Decision | Choice | Why |
|---|---|---|
| Framework | WXT, a Vite-based MV3 framework, with TypeScript. Vanilla DOM for the overlay. | WXT handles the manifest, hot reload, and Chrome and Edge builds. The overlay is too small to need React. Check the current WXT docs at setup. |
| Where the WebSocket lives | Offscreen document | It survives service worker suspension and already holds the audio. |
| Overlay isolation | Shadow DOM with `all: initial` | Host page CSS can't leak in. |
| Drag and scale | Pointer events with `transform: translate() scale()` | No layout thrash. Covers FR-12 and FR-13. |
| 2-line limit | Fixed box height of 2 line-heights, `overflow: hidden`, text anchored to the bottom | The box always shows the newest text. CSS `line-clamp` would keep the oldest. |
| Fullscreen | Listen to `fullscreenchange` and re-parent the host into `document.fullscreenElement`. The popover top layer is the fallback. | Covers FR-15. |
| Silence and keep-alive | Keep streaming audio chunks, including silence | The server closes a session after 120 s with no input. |
| Long sessions | On GoAway, open a new session before the old one drops and swap them | Needed for livestreams, goal G5. |
| API key | Stored in `chrome.storage.local` and used directly from the offscreen document | Personal project. Ephemeral tokens need a server. |

## 2. Milestones

### M0: spike, 1 to 2 days

The spike tests the risky parts first.

- [ ] Minimal extension: capture tab audio in the offscreen document and keep it audible.
- [ ] Stream PCM16 to `gemini-4-live-translate` and log `inputAudioTranscription` and `outputAudioTranscription` to the console.
- [ ] Measure latency on 5 clips, English to Vietnamese and Vietnamese to English. Record p50 and p90.
- [ ] Check whether output transcription arrives word by word or once per turn.
- [ ] Run the same clips through `gemini-4-live` with text output and a context system prompt. Compare naturalness and latency.
- [ ] Progressive context check on a 10-minute clip: do names and terms stay consistent, and does accuracy improve over time? Does a mid-session memory request disturb the stream?
- [ ] Pick the default engine for M1 from these results. Context mode wins if its p90 is at most 2.5 s.
- [ ] Test the fullscreen overlay on YouTube, Twitch, a plain `<video>` and Netflix.
- [ ] Check DRM audio capture on Netflix.
- **Exit condition.** Latency p90 at most 2.5 s and readable captions. Otherwise, revisit the engine choice before M1.

### M1: MVP, 3 to 5 days

- [ ] WXT project, manifest with the NFR-6 permissions, and Chrome and Edge builds.
- [ ] Popup with Start and Stop, the target language dropdown, and status.
- [ ] Options page with the API key and a Test button.
- [ ] Offscreen audio pipeline with the default engine from M0, either `GeminiContextEngine` with progressive context or `GeminiTranslateEngine`.
- [ ] Overlay with the default style, 2 lines, live partial text, and clearing on silence.
- [ ] Drag, scale, and saving both for all sites.
- [ ] Fullscreen support with the technique chosen in M0.
- [ ] Badge and basic error states for no key, invalid key and a tab that can't be captured.

### M2: robustness and livestreams, 2 to 3 days

- [ ] GoAway handling with a seamless reconnect, and retry with backoff when the network drops.
- [ ] Target language change mid-session.
- [ ] Handling and messages for an exceeded quota.
- [ ] Clean teardown on tab close, navigation and Stop, with no orphan offscreen documents or sockets.
- [ ] A 3-hour soak test that checks memory against NFR-4.

### M3: Context mode and style settings, 2 to 3 days

- [ ] Finish the second engine, whichever one M0 did not pick as default, so the user can choose either.
- [ ] Context memory: periodic refresh, carried into reconnects with the last 10 lines or so. The content script supplies the metadata seed: title, meta description, `og:` tags and channel name. Optional glossary.
- [ ] Options page with style settings, a live preview and a reset button.

### M4: on-device mode, experimental, 3 to 5 days

- [ ] Detect support for Prompt API audio and the Translator API. Hide the mode when they are unavailable, as on Edge or a weak GPU.
- [ ] Path A: the Prompt API takes audio chunks of about 3 s, cut by voice activity detection, and returns translated text.
- [ ] Path B, if path A handles Vietnamese poorly: PhoWhisper or Whisper through transformers.js in a worker, followed by the Translator API.
- [ ] A progress UI for the model download.

**Total.** About 2 to 3 weeks of part-time work.

## 3. Test plan

| Area | How |
|---|---|
| Audio pipeline | Unit-test the downsampler and chunker with a synthetic sine buffer. Check sample counts and the PCM16 range. |
| Engine adapter | A mock WebSocket server replays recorded Gemini messages. Check caption events and reconnect logic. |
| Overlay | Playwright with the extension loaded. Check drag bounds, the scale clamp, saved position, the 2-line newest-text behavior and fullscreen re-attach. |
| Manual matrix | Each site in windowed and fullscreen mode, in both language directions: YouTube, a live Twitch stream, a plain `<video>`, Netflix and a podcast page. |
| Soak | A 3-hour livestream. Record the reconnect count, the longest caption gap and memory use. |

## 4. Edge cases to handle

- The extension can't capture or inject into `chrome://` pages, the Chrome Web Store or the PDF viewer. It shows an error.
- The user has muted the tab. M0 must check whether capture still receives audio.
- Audio with no speech, such as music, should not produce garbage captions. The engine handles this, and the overlay clears on silence.
- Speech that mixes languages can flip the detected language. v1 accepts this.
- The page goes fullscreen before the overlay is injected.
- The viewport resizes. The overlay position, stored as a fraction of the viewport, gets clamped again.
- The user presses Start twice, or starts on a second tab. Only one session runs, so the first one stops.

## 5. Definition of done

v1 is M1, M2 and M3. It is done when the extension meets PRD FR-1 to FR-19, with the on-device engine in FR-5 excluded until M4. NFR-1, NFR-2 and NFR-4 are measured, and the manual matrix passes on Chrome and Edge.
