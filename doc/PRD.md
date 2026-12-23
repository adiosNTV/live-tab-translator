# PRD: Live Tab Translator (browser extension)

_Status: Draft v1 · Date: 2026-12-23 · Owner: you · Type: personal project_

## 1. Problem
Videos, livestreams and calls in a foreign language often have no subtitles, or bad auto-subtitles. I want live translated captions for **whatever is playing in the current tab**, in my language, shown over the video without blocking it.

## 2. Goals
- G1: Capture audio from the **active tab only** and show translated captions within **~1–2 s**.
- G2: The user picks the **target language** from a dropdown. The **source language is auto-detected**.
- G3: A caption overlay that is unobtrusive by default, **draggable** and **scalable**, and works in **fullscreen**.
- G4: **Free to run** for personal use (free tiers / on-device).
- G5: Works on **VOD and livestreams** (sessions of unlimited length).

## 3. Non-goals (v1)
Keyboard shortcuts, manual "what is this video about" hints, Firefox/Safari, mobile, accounts or billing, a backend server, transcript history/export, showing the original text, speech-to-speech (dubbing), multiple tabs at once, microphone capture, Chrome Web Store publishing.

## 4. Users & key scenarios
Single user (me). Priority languages **Vietnamese ↔ English**.
1. Watching an English YouTube video → Vietnamese captions, in fullscreen.
2. Watching a Vietnamese livestream for 2+ hours → English captions with no manual restart.
3. A foreign-language podcast/news page with no video → captions float over the page.

## 5. Functional requirements

### 5.1 Capture
- FR-1 Start/stop from the popup (and the toolbar action). Capture applies to the tab active when Start is clicked.
- FR-2 The user keeps hearing the tab audio normally while it is captured.
- FR-3 Capture continues across in-tab navigation. It stops when the tab closes or the user presses Stop.
- FR-4 A clear "capturing" indicator (badge on the toolbar icon).

### 5.2 Translation engine (hybrid, user-selectable)
- FR-5 Engine selector in settings:
  - **Cloud: Gemini Live Translate** (default, decided 2026-12-23: **speed over accuracy**): translates while people talk without waiting for pauses. Gets a short setup instruction (title, channel, glossary) for names. See `doc/LATENCY.md`.
  - **Cloud: Gemini Context mode**: translates with **progressive understanding** (FR-5a/5b). More natural, but waits for pauses (tuned to 300 ms of silence), so it lags more.
  - **On-device (Chrome only)**: private/offline, slower, needs a capable GPU. Shown as unavailable when unsupported.
- FR-5a **Progressive understanding, zero user input.** The translator, not the user, works out the context, step by step:
  1. **Start:** seeded with the page metadata (tab title, meta description / `og:` tags, channel name).
  2. **Every new phrase** is translated with everything heard so far in the session: earlier sentences, their translations, and the speakers. So the next word is translated with knowledge of the topic, names, tone and running jokes.
  3. **Context memory:** the model keeps a short, self-updated memory (topic, who is speaking, names/terms and how it chose to translate them). That keeps translations consistent; a name is translated the same way every time.
  4. **Survives reconnects:** when a session refreshes (long videos/livestreams), the memory and recent lines are carried into the new session, so understanding is never lost.
  - An optional glossary in settings stays available but is never required.
- FR-5b **Self-correction:** while a phrase is still in progress (live partials), its translation may be revised as later words clarify meaning. Once a phrase is final and has scrolled out of the 2 visible lines, it is not changed.
- FR-6 The user enters their own Gemini API key (stored locally only). The key can be tested in settings.
- FR-7 Source language auto-detected. Target language picked from a dropdown in the popup (default: Vietnamese). It can be changed mid-session; the session reconnects.
- FR-8 Long sessions: auto-reconnect on server GoAway/disconnect without user action. Captions may pause for ≤3 s during the reconnect.
- FR-9 Engines sit behind one adapter interface, so new engines (Soniox, Azure, …) can be added later.

### 5.3 Caption overlay
- FR-10 Default style: **semi-transparent black background, white text, max 2 lines**, bottom-center of the viewport.
- FR-11 **Live partials**: text appears as it streams and may update until the phrase finalizes. Only the **current sentence** is shown (max 2 lines). When a new sentence starts, the previous one is removed. A long sentence keeps its newest words.
- FR-12 **Draggable** anywhere in the viewport (pointer drag on the caption box). Kept inside viewport bounds.
- FR-13 **Scalable** via a resize handle (and/or Ctrl+wheel over the box). Range 50%–300%.
- FR-14 Position and scale are **remembered globally** (stored as viewport-relative %, so they survive resolution changes).
- FR-15 Works in **fullscreen video** (YouTube, generic `<video>`, Twitch; Netflix best effort).
- FR-16 Clears after ~4 s of silence.
- FR-17 Does not break or restyle the host page (isolated with shadow DOM). It never blocks clicks outside the caption box.

### 5.4 Style settings
- FR-18 Configurable: font size base, text color, background color, background opacity, font family (system list). "Reset to default" restores black/white.

### 5.5 Errors & states
- FR-19 Visible, short error states: no API key, invalid key, quota exceeded (free tier), network lost (auto-retry), tab not capturable (e.g. `chrome://` pages), on-device model downloading (with progress).

## 6. Non-functional requirements
| ID | Requirement |
|---|---|
| NFR-1 | Latency: p50 ≤ 1.5 s, p90 ≤ 2.5 s from speech to first displayed translated text (cloud). |
| NFR-2 | Cost: $0 within Gemini free-tier limits for ~1 stream at a time. |
| NFR-3 | Overlay rendering must not drop video frames (no layout thrash; transform-based drag/scale). |
| NFR-4 | Memory: offscreen doc stays under ~150 MB over a 3-hour session (cloud mode). |
| NFR-5 | Privacy: audio leaves the machine only when a cloud engine is selected. Settings say that **Gemini free tier data may be used by Google to improve products**. The API key never leaves `chrome.storage.local` except in requests to Google. |
| NFR-6 | Permissions minimal: `tabCapture`, `offscreen`, `storage`, `activeTab`/`scripting`. No `<all_urls>` host permission beyond what injecting the overlay needs. |
| NFR-7 | Browsers: latest Chrome and Edge stable (MV3, Chrome ≥116 required by the capture path). |

## 7. UX outline
- **Popup:** [Start/Stop] button · Target language dropdown · Engine (small, links to settings) · status line (e.g. "Listening… detected: English").
- **Overlay:** caption box only. A drag cursor and resize handle appear on hover. A tiny ✕ hides it for this session.
- **Options page:** API key + Test · Engine · Context mode glossary · Style settings with live preview · Reset.

## 8. Success metrics (personal)
- Watch a 30-min English video in fullscreen with Vietnamese captions and no manual intervention.
- Run a 2-hour livestream without a session break longer than 3 s.
- A blind check on 5 clips: Context-mode captions judged "natural" at least as often as Live Translate.

## 9. Risks
| Risk | Impact | Mitigation |
|---|---|---|
| Gemini free tier changes or shrinks | Engine stops being free | Adapter interface; on-device fallback; paid tier ≈ $2/h |
| Live Translate quality on fast/slangy Vietnamese | Unnatural captions | Context mode; compare in spike |
| DRM sites block audio capture | No captions on Netflix etc. | Document as known limitation |
| Fullscreen overlay hidden on some players | Core feature broken on that site | Two techniques (re-parent / popover); per-site test matrix |
| API key stored in the browser | Key leak if the machine is compromised | Personal-use acceptance; option to switch to ephemeral tokens later |
| On-device too slow | Mode unusable for live | Mark it "experimental"; cloud remains default |

## 10. Decisions (resolved 2026-12-23)
1. Default target language: **Vietnamese**.
2. Keyboard shortcut: **no** (out of scope).
3. Gemini free-tier data use: **accepted**. A free key is fine; no paid key needed for privacy.
4. Manual context hint: **no**. The user usually can't understand the video, so they can't describe it. Context mode builds its context **automatically** (see FR-5a).

See `RESEARCH.md` for evidence and `PLANNING.md` for the build plan.
