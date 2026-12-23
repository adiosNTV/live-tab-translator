# Planning: Live Tab Translator

_Date: 2026-12-23 · Companion to `PRD.md` and `RESEARCH.md`_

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
| `background` (service worker) | Owns session state; gets the stream ID; creates/closes the offscreen doc; injects the overlay with `scripting.executeScript`; relays captions; sets the badge. |
| `offscreen` | Audio pipeline + engine adapter. Long-lived; the WebSocket lives here, because the service worker can be suspended. |
| `audio-worklet` | Downsamples to 16 kHz mono PCM16 and emits 3,200-byte (100 ms) chunks. |
| `engines/*` | `GeminiTranslateEngine`, `GeminiContextEngine`, later `OnDeviceEngine`. One interface. |
| `content/overlay` | Caption UI in a closed shadow root; drag/scale with pointer events + CSS `transform`; fullscreen handling. |
| `popup` / `options` | Controls and settings. |
| `storage` | `chrome.storage.sync`: settings, style, position/scale. `chrome.storage.local`: API key. |

### Engine interface (the only abstraction we add)
```ts
interface Engine {
  start(opts: { targetLang: string; context?: string }): Promise<void>;
  pushAudio(pcm16: ArrayBuffer): void;      // 100 ms chunks
  onCaption(cb: (c: { text: string; isFinal: boolean; srcLang?: string }) => void): void;
  onError(cb: (e: EngineError) => void): void;
  stop(): Promise<void>;
}
```

### Progressive context (Context mode)
Primary design: **one long-lived Gemini Live session** (`gemini-4-live`, text output). A Live session keeps everything it has heard in its context, so it "understands step by step" for free: no extra requests, no extra latency.

```
 metadata seed ─▶ [ Gemini Live session: audio in ─▶ translated text out ]
                        ▲  remembers all prior audio + its own translations
                        │
 every ~2 min: ask for an updated "memory" (topic, speakers, names→translations)
                        │
 on GoAway / reconnect: new session seeded with metadata + memory + last ~10 lines
```

- System instruction: "You are a live subtitle translator. Translate to {target}. Use everything said so far to resolve meaning, names and tone. Keep names/terms consistent with your memory. Output only the subtitle text."
- Memory refresh: a short text turn asks the model for its memory as JSON. It is stored in the offscreen doc and used only to seed reconnects. **Verify in M0** that a text turn mid-session doesn't interrupt the audio translation. If it does, generate the memory with a separate Flash call instead.
- **Fallback design (if the Live session can't stream text translation well):** a cascade. Live Translate's `inputAudioTranscription` (source text) feeds Gemini Flash, which translates each phrase with a prompt of metadata + memory + the last N source/translation pairs. More control, but one request per phrase hits the free-tier RPM limit (Flash free RPM unverified). Throttle to phrase boundaries.

### Key decisions
| Decision | Choice | Why |
|---|---|---|
| Framework | **WXT** (Vite-based MV3 framework) + TypeScript, vanilla DOM for the overlay | Handles manifest, HMR, Chrome+Edge builds. The overlay is too small to need React. (Check the current WXT docs at setup.) |
| Where the WebSocket lives | Offscreen document | Survives service-worker suspension; already holds the audio |
| Overlay isolation | Shadow DOM + `all: initial` | Host page CSS can't leak in |
| Drag/scale | Pointer events + `transform: translate() scale()` | No layout thrash; FR-12/13 |
| 2-line limit | Fixed box height = 2 × line-height, `overflow: hidden`, text anchored to the bottom | Always shows the *newest* text (CSS `line-clamp` would keep the oldest) |
| Fullscreen | Listen to `fullscreenchange`; re-parent the host into `document.fullscreenElement` (fallback: popover top layer) | FR-15 |
| Silence/keep-alive | Keep streaming audio chunks, including silence | Avoids the 120 s inactivity close |
| Long sessions | Handle GoAway → open a new session before the old one drops, swap seamlessly | Livestreams (G5) |
| API key | Stored in `chrome.storage.local`; used directly from the offscreen doc | Personal project; ephemeral tokens need a server |

## 2. Milestones

### M0: Spike (1–2 days). Prove the risky parts first
- [ ] Minimal extension: capture tab audio in the offscreen doc, keep it audible.
- [ ] Stream PCM16 to `gemini-4-live-translate`; log `inputAudioTranscription`/`outputAudioTranscription` to the console.
- [ ] Measure latency on 5 clips (EN→VI, VI→EN): record p50/p90.
- [ ] Check whether output transcription arrives incrementally (live partials) or per turn.
- [ ] Same clips via `gemini-4-live` with TEXT output + a context system prompt: compare naturalness and latency.
- [ ] Progressive-context check: on a 10-min clip, do names/terms stay consistent and does accuracy improve over time compared with the start? Does a mid-session text turn (memory request) disturb the stream?
- [ ] Decide the default engine for M1 from these results (Context mode preferred if p90 ≤ 2.5 s).
- [ ] Overlay fullscreen test: YouTube, Twitch, plain `<video>`, Netflix.
- [ ] Check DRM audio capture on Netflix.
- **Exit:** latency ≤2.5 s p90 and readable captions. Otherwise revisit the engine choice before M1.

### M1: MVP (3–5 days)
- [ ] WXT project, manifest (permissions per NFR-6), Chrome + Edge builds.
- [ ] Popup: Start/Stop, target language dropdown, status.
- [ ] Options: API key + Test button.
- [ ] Offscreen audio pipeline + the engine M0 picked as default (`GeminiContextEngine` with progressive context, or `GeminiTranslateEngine`).
- [ ] Overlay: default style, 2 lines, live partials, clear on silence.
- [ ] Drag + scale + global persistence.
- [ ] Fullscreen support (technique chosen in M0).
- [ ] Badge + basic error states (no key / invalid key / uncapturable tab).

### M2: Robustness & livestreams (2–3 days)
- [ ] GoAway handling + seamless reconnect; network loss retry with backoff.
- [ ] Target language change mid-session.
- [ ] Quota-exceeded handling and messaging.
- [ ] Clean teardown on tab close, navigation and Stop (no orphan offscreen docs or sockets).
- [ ] 3-hour soak test (memory per NFR-4).

### M3: Context mode + style settings (2–3 days)
- [ ] Finish the second engine (whichever M0 did not make default), so both are selectable.
- [ ] Context memory: periodic refresh, carried into reconnects with the last ~10 lines; metadata seed from the content script (title, meta description, `og:` tags, channel name); optional glossary.
- [ ] Options: style settings with live preview + reset.

### M4: On-device mode (experimental, 3–5 days)
- [ ] Feature-detect Prompt API audio / Translator API. Hide the mode when unavailable (Edge, weak GPU).
- [ ] Path A: Prompt API audio chunks (VAD-gated ~3 s) → translated text.
- [ ] Path B (if A is poor at Vietnamese): PhoWhisper/Whisper via transformers.js in a worker → Translator API.
- [ ] Model download progress UI.

**Total:** ~2–3 weeks of part-time work.

## 3. Test plan
| Area | How |
|---|---|
| Audio pipeline | Unit-test the downsampler/chunker (sample counts, PCM16 range) with a synthetic sine buffer. |
| Engine adapter | Mock WebSocket server replays recorded Gemini messages; check caption events and reconnect logic. |
| Overlay | Playwright with the extension loaded: drag bounds, scale clamp, persistence, 2-line newest-text behavior, fullscreen re-attach. |
| Manual matrix | Sites × {windowed, fullscreen} × {EN→VI, VI→EN}: YouTube, Twitch live, plain `<video>`, Netflix, a podcast page. |
| Soak | 3-hour livestream: reconnect count, max caption gap, memory. |

## 4. Edge cases to handle
- `chrome://`, Chrome Web Store and PDF viewer tabs can't be captured or injected. Show an error.
- The tab is muted by the user. Capture still receives audio? (verify in M0)
- Audio with no speech (music) should not send garbage captions. Rely on the engine and clear on silence.
- Mixed-language speech: auto-detect may flip. Accept it in v1.
- The page goes fullscreen before the overlay is injected.
- Viewport resize: re-clamp the overlay position (stored as %).
- Two Start presses / starting on a second tab: stop the first session (single-session rule).

## 5. Definition of done (v1 = M1 + M2 + M3)
All PRD FR-1…FR-19 met (FR-5 on-device excluded until M4), NFR-1/2/4 measured, and the manual matrix passes on Chrome and Edge.
