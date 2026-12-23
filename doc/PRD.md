# PRD: Live Tab Translator browser extension

_Status: draft v1. Date: 2026-12-23. Owner: you. Type: personal project._

## 1. Problem

Videos, livestreams and calls in a foreign language often have no subtitles, or bad auto-subtitles. I want live translated captions for whatever plays in the current tab. The captions are in my language and sit over the video without blocking it.

## 2. Goals

- G1: Capture audio from the active tab only and show translated captions within about 1-2 s.
- G2: The user picks the target language from a dropdown. The extension detects the source language.
- G3: The caption overlay stays out of the way by default, can be dragged and scaled, and works in fullscreen.
- G4: The extension is free to run for personal use, through free tiers or on-device models.
- G5: It works on recorded videos and on livestreams, with sessions of unlimited length.

## 3. Non-goals for v1

Keyboard shortcuts, manual "what is this video about" hints, Firefox and Safari, mobile, accounts or billing, a backend server, transcript history and export, showing the original text, speech-to-speech dubbing, multiple tabs at once, microphone capture, and Chrome Web Store publishing.

## 4. Users and key scenarios

One user: me. Priority languages are Vietnamese and English, in both directions.

1. I watch an English YouTube video in fullscreen with Vietnamese captions.
2. I watch a Vietnamese livestream for more than 2 hours with English captions and never restart it by hand.
3. I listen to a foreign-language podcast or news page with no video, and captions float over the page.

## 5. Functional requirements

### 5.1 Capture

- FR-1: The user starts and stops capture from the popup or the toolbar action. Capture applies to the tab that is active when the user clicks Start.
- FR-2: The user keeps hearing the tab audio normally during capture.
- FR-3: Capture continues across navigation inside the tab. It stops when the tab closes or the user presses Stop.
- FR-4: A badge on the toolbar icon shows that capture is running.

### 5.2 Translation engine

- FR-5: Settings offer three engines.
  - **Gemini Live Translate** is the default. On 2026-12-23 I chose speed over accuracy. It translates while people talk and does not wait for pauses. A short setup instruction with the video title, channel and glossary keeps names right. See `doc/LATENCY.md`.
  - **Gemini Context mode** translates with progressive understanding, described in FR-5a and FR-5b. Its wording is more natural. It waits for pauses, tuned to 300 ms of silence, so it lags more.
  - **On-device**, Chrome only, is private and works offline. It is slower and needs a capable GPU. The setting shows it as unavailable on unsupported machines.
- FR-5a: Context mode works out the context step by step, with no input from the user.
  1. At start, the page metadata seeds it: the tab title, the meta description and `og:` tags, and the channel name.
  2. The engine translates each new phrase with everything heard so far in the session: earlier sentences, their translations and the speakers. The next word gets translated with knowledge of the topic, names, tone and running jokes.
  3. The model keeps a short memory that it updates itself. The memory holds the topic, who is speaking, and the names and terms with the translation it chose for each. A name gets the same translation every time.
  4. When a session refreshes on a long video or livestream, the memory and recent lines move into the new session.
  - An optional glossary stays available in settings. The user never has to fill it in.
- FR-5b: While a phrase is still in progress, its translation may change as later words clarify the meaning. A final phrase that has scrolled out of the 2 visible lines does not change.
- FR-6: The user enters their own Gemini API key. The extension stores it locally only. Settings has a button to test the key.
- FR-7: The extension detects the source language. The user picks the target language from a dropdown in the popup, with Vietnamese as the default. The user can change it mid-session, and the session reconnects.
- FR-8: On a server GoAway or a disconnect, the extension reconnects without user action. Captions pause for at most 3 s during the reconnect.
- FR-9: All engines sit behind one adapter interface, so new engines such as Soniox or Azure can be added later.

### 5.3 Caption overlay

- FR-10: The default style is a semi-transparent black background with white text, at most 2 lines, at the bottom center of the viewport.
- FR-11: Text appears as it streams and can update until the phrase is final. The overlay shows only the current sentence, at most 2 lines. When a new sentence starts, the previous one disappears. A long sentence keeps its newest words.
- FR-12: The user can drag the caption box anywhere in the viewport. The box stays inside the viewport.
- FR-13: The user can scale the box with a resize handle or with Ctrl and the mouse wheel over the box. The range is 50% to 300%.
- FR-14: The extension remembers position and scale for all sites. It stores the position as a fraction of the viewport, so it survives resolution changes.
- FR-15: The overlay works over fullscreen video on YouTube, plain `<video>` elements and Twitch. Netflix is best effort.
- FR-16: The overlay clears after about 4 s of silence.
- FR-17: The overlay does not break or restyle the host page. A shadow DOM isolates it. It never blocks clicks outside the caption box.

### 5.4 Style settings

- FR-18: The user can set font size, text color, background color, background opacity and font family from a system list. "Reset to default" restores white on black.

### 5.5 Errors and states

- FR-19: The extension shows short, visible states for these cases: no API key, invalid key, free-tier quota exceeded, network lost with automatic retry, a tab that can't be captured such as a `chrome://` page, and an on-device model download with progress.

## 6. Non-functional requirements

| ID | Requirement |
|---|---|
| NFR-1 | Latency: p50 at most 1.5 s and p90 at most 2.5 s from speech to the first displayed translated text, for cloud engines. |
| NFR-2 | Cost: $0 within Gemini free-tier limits, for about 1 stream at a time. |
| NFR-3 | Overlay rendering must not drop video frames. Drag and scale use CSS transforms and cause no layout thrash. |
| NFR-4 | Memory: the offscreen document stays under about 150 MB over a 3-hour session in cloud mode. |
| NFR-5 | Privacy: audio leaves the machine only when a cloud engine is selected. Settings state that Google may use Gemini free-tier data to improve its products. The API key leaves `chrome.storage.local` only in requests to Google. |
| NFR-6 | Minimal permissions: `tabCapture`, `offscreen`, `storage`, `activeTab` and `scripting`. No `<all_urls>` host permission beyond what injecting the overlay needs. |
| NFR-7 | Browsers: latest stable Chrome and Edge. The capture path needs MV3 and Chrome 116 or later. |

## 7. UX outline

- **Popup.** A Start or Stop button, the target language dropdown, a small engine label that links to settings, and a status line such as "Listening, detected: English".
- **Overlay.** Only the caption box. A drag cursor and a resize handle appear on hover. A small ✕ hides the box for the rest of the session.
- **Options page.** API key with a Test button, engine choice, Context mode glossary, style settings with a live preview, and a reset button.

## 8. Success metrics

- I watch a 30-minute English video in fullscreen with Vietnamese captions and never touch the extension.
- A 2-hour livestream runs with no session break longer than 3 s.
- In a blind check on 5 clips, Context mode captions are judged natural at least as often as Live Translate captions.

## 9. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| The Gemini free tier changes or shrinks | The engine stops being free | Adapter interface, on-device fallback, paid tier at about $2 per hour |
| Live Translate quality on fast or slangy Vietnamese | Captions read unnaturally | Context mode, compared in the spike |
| DRM sites block audio capture | No captions on Netflix and similar sites | Document it as a known limitation |
| Some players hide the overlay in fullscreen | The core feature breaks on that site | Two techniques, re-parenting and popover, plus a per-site test matrix |
| The API key is stored in the browser | The key leaks if the machine is compromised | Accepted for personal use. Ephemeral tokens remain an option later |
| On-device is too slow | The mode is unusable for live use | Mark it experimental. Cloud stays the default |

## 10. Decisions, resolved 2026-12-23

1. Default target language: Vietnamese.
2. Keyboard shortcut: no, out of scope.
3. Gemini free-tier data use: accepted. A free key is fine, and no paid key is needed for privacy.
4. Manual context hint: no. The user usually can't understand the video, so they can't describe it. Context mode builds its context automatically, as FR-5a describes.

See `RESEARCH.md` for evidence and `PLANNING.md` for the build plan.
