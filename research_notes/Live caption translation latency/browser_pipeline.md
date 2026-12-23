# Browser pipeline latency (Chrome/Edge MV3 tab-audio capture -> cloud STT -> caption overlay)

Pipeline studied: popup `tabCapture.getMediaStreamId` -> offscreen `getUserMedia({chromeMediaSource:'tab'})` -> AudioContext #1 (playback to speakers) + AudioContext #2 (`sampleRate:16000`) -> AudioWorklet posts 128-frame blocks -> main thread chunks to 100 ms PCM16 -> base64 JSON over WebSocket -> captions: offscreen -> `runtime.sendMessage` -> service worker -> `tabs.sendMessage` -> content script -> React overlay in a shadow root.

Summary budget for the browser-side hops. Figures are mostly ESTIMATES derived from the sources and arithmetic below. Network and STT model time are not included.

| Hop | Added latency | Confidence |
|---|---|---|
| Tab loopback capture -> renderer | ~10–30 ms (estimate; no published figure) | Low |
| 16 kHz AudioContext + worklet render quantum | 8 ms per 128-frame block at 16 kHz, plus the hardware buffer (~10 ms on Windows) | Medium |
| Worklet -> main thread postMessage | <1 ms typical, with jitter when the main thread is busy (estimate) | Low |
| **100 ms chunk accumulation** | **average 50 ms, worst case 100 ms** (arithmetic) | High |
| base64 + JSON encode | negligible CPU; +33% payload | High |
| WebSocket send (Nagle) | ~0 (Chromium sets TCP_NODELAY) | Medium |
| Caption hops: offscreen -> SW -> content script | ~1–5 ms each when the SW is warm (estimate); +50 ms or more if the SW must start | Low |
| React render | ~1–16 ms (one frame) when batched (estimate) | Low |

## 1. Capture latency: tabCapture/getUserMedia, AudioContext latencyHint, baseLatency/outputLatency, 16 kHz resampling

### Takeaway
I found no published figure for tab-capture (loopback) latency. The Web Audio part is set mostly by the hardware buffer: about 10 ms on Windows, roughly 20–30 ms round trip on a good Mac at 128 frames. `latencyHint` and the new `renderSizeHint` (Chrome 153) can lower it. A 16 kHz context makes each 128-frame block 8 ms long. Whether Chromium's resampler adds measurable delay is undocumented.

### Cited Findings
- Tab audio capture is built on `WebContentsAudioInputStream`, which reuses the `VirtualAudioInputStream` mixing code so a tab's output becomes one input stream. The stream survives navigations and reloads. — [Chromium code review 11416350](https://codereview.chromium.org/11416350/); [web_contents_audio_input_stream.h](https://chromium.googlesource.com/chromium/src/+/a753229/content/browser/media/capture/web_contents_audio_input_stream.h)
- The current tab-audio loopback code is in `services/audio/loopback_stream.cc`, and its docs are still "to be added later". — [Chromium docs/media/capture](https://chromium.googlesource.com/chromium/src.git/+/main/docs/media/capture/)
- A 2016 review of the mirroring code says buffer delay must be passed in the timing argument to the mixer's pull call, so the loopback path does buffer. — [codereview 1897953003](https://codereview.chromium.org/1897953003)
- Chromium's audio latency tracing guide measures round trips between the audio service and the renderer. It excludes hardware buffers. — [Audio Latency Tracing](https://chromium.googlesource.com/chromium/src/+/refs/heads/main/docs/media/latency_tracing.md)
- Chrome's recommended pattern is to capture in an offscreen document (Chrome 116+ for stream IDs used in an SW or offscreen document). To "Continue to play the captured audio to the user", route `createMediaStreamSource(stream)` to `destination`. Recording started from a popup stops when the popup closes. An offscreen document keeps recording across navigations. — [Chrome: Audio recording and screen capture](https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture)
- Capturing from a content script hits a known bug that mutes the audio. Capturing in an offscreen document or popup avoids it. A developer reports that connecting the source to the destination and to a processor in the offscreen document gives playback and transcription at the same time. — [chromium-extensions thread](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/JI7AW48PxGs/m/QZ69ZIx1AgAJ)
- `latencyHint: 'interactive'` implies the hardware buffer size, and the smallest buffer that can be requested is the current hardware buffer size. — [Chromium CR 2750543003](https://codereview.chromium.org/2750543003); [Chromium CR 2501863003](https://codereview.chromium.org/2501863003)
- A numeric `latencyHint: 0` asks for a smaller buffer than `'interactive'`. Measured end-to-end mic-to-speaker latency in Chrome (2016 MacBook) was ~67 ms by default and ~19 ms with `latencyHint: 0` and EC/NS/AGC off. A 2024 commenter measured ~70 ms with those optimisations and ~100 ms without them (MacBook Air 2022), so results vary a lot by machine. — [Jeff Kaufman, "Browser audio latency"](https://www.lesswrong.com/posts/ooXEzrX7Y9Go6D7st/browser-audio-latency)
- On Windows the default audio engine buffer is ~10 ms. Since Windows 10 the driver can set a different buffer size. — [Microsoft: Low latency audio](https://learn.microsoft.com/en-sg/WINDOWS-HARDWARE/DRIVERS/audio/low-latency-audio)
- MDN's example shows `baseLatency` of 0.00 s for a default context and 0.15 s for `'playback'`. These are values from one machine only. — [MDN baseLatency](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/baseLatency)
- Chrome 153 adds `renderSizeHint` (an integer, `'default'` = 128, or `'hardware'`). It is only a hint, so read back `context.renderQuantumSize`. Measured round trip on macOS/M4/RME: 64 frames = 25.69 ms, 128 = 28.58 ms, 256 = 31.48 ms. — [Classmethod: Chrome 153 renderSizeHint](https://dev.classmethod.jp/en/articles/chrome-153-webaudio-render-size-hint-latency/)
- Chrome reports `MediaTrackSettings.latency` as a constant 0.01 s, whatever the real device latency. — [Kaufman](https://www.lesswrong.com/posts/ooXEzrX7Y9Go6D7st/browser-audio-latency)
- For a real-time AudioContext, Chromium applies output resampling only once, at the end of the output chain in the browser-process AudioService. This covers output only, not MediaStream input into a context with a different rate. — [media-dev thread](https://groups.google.com/a/chromium.org/g/media-dev/c/pBSbas5OQvI)
- Firefox has historically refused to connect a MediaStream to an AudioContext with a different sample rate ("Connecting AudioNodes from AudioContexts with different sample-rate is currently not supported"). The Firefox bug is still open. — [Bugzilla 1388586](https://bugzilla.mozilla.org/show_bug.cgi?id=1388586)
- Some projects create the AudioContext at the device's native rate with `latencyHint:'interactive'` and resample to 16 kHz themselves. — [keet-streaming AudioEngine.ts](https://huggingface.co/spaces/ysdede/keet-streaming/blob/main/src/lib/audio/AudioEngine.ts)

### Inferences
- At 16 kHz one render quantum is 128/16000 = 8 ms, versus 2.67 ms at 48 kHz. The worklet therefore adds at most ~8 ms of block granularity. That is small next to the 100 ms chunking.
- The 48k -> 16k resampler in Chromium is a polyphase/sinc filter. Its group delay is likely a few ms at most (ESTIMATE, not sourced). Running a separate 16 kHz context also opens a second output device stream. Using one 48 kHz context and downsampling inside the worklet (a simple FIR/decimate, or linear interpolation if quality allows) removes a context and its buffers. Expect a gain of a few ms (estimate).
- The second (16 kHz) context's `latencyHint` does not matter for STT latency in the way it does for playback, because capture data flows through `process()` once per quantum. Its hardware-buffer callback size still sets how often `process()` runs, so `'interactive'` or `0` is still the right choice. Avoid `'playback'`, which can mean buffers of ~150 ms.

### Gaps
- No measured latency for the tab loopback (`loopback_stream.cc` / `WebContentsAudioInputStream`) was found. It would need an in-tab test: play a click in the tab and timestamp it in the worklet with `currentTime`/`performance.now()`.
- No source quantifies the delay of the Chromium MediaStream -> 16 kHz context resampler.
- No Windows-specific `baseLatency`/`outputLatency` values for Chrome were found.

## 2. AudioWorklet -> main thread, chunking/encoding location, binary vs base64, Nagle, chunk size

### Takeaway
The biggest controllable browser-side delay is chunk accumulation: 100 ms chunks add 50 ms on average and up to 100 ms. Going to 40–50 ms saves ~25–50 ms. Vendors accept 20–100 ms, usually recommending 50–100 ms. Binary frames save 33% of bandwidth but little latency at 256 kbps. Nagle is already off in Chromium. postMessage is fine at this rate. A SharedArrayBuffer ring buffer is the "proper" pattern but brings little gain at 125 msg/s.

### Cited Findings
- Chrome's AudioWorklet design-pattern article calls MessagePort messaging "suboptimal for real-time audio processing" because of "repetitive memory allocation and messaging latency". It recommends a SharedArrayBuffer ring buffer, with a Worker woken via Atomics for heavy work. — [Chrome: Audio worklet design pattern](https://developer.chrome.com/blog/audio-worklet-design-pattern)
- The same article says the 128-frame quantum adds no internal buffering latency. Work inside `process()` must fit in the quantum budget (~3 ms at 44.1 kHz) or audio glitches. — [same](https://developer.chrome.com/blog/audio-worklet-design-pattern)
- Sending a SharedArrayBuffer to an offscreen document has hit problems (thread title: "Failed to send SharedArrayBuffer to Offscreen Document"). SAB also needs cross-origin isolation. — [chromium-extensions thread](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/RiZrVY1-Y5o)
- Base64 makes each audio chunk ~1/3 larger, and connection-level compression doesn't win it back because audio barely compresses. — [Inworld STT WebSocket docs](https://docs.inworld.ai/api-reference/sttAPI/speechtotext/transcribe-stream-websocket)
- Many STT APIs take raw binary frames. Gladia accepts binary frames or base64 JSON. Telnyx uses binary frames with no wrapping. AssemblyAI uses binary frames. — [Gladia](https://docs.gladia.io/api-reference/v2/live/action/audio-chunk.md); [Telnyx](https://developers.telnyx.com/docs/voice/stt/websocket-streaming.md); [AssemblyAI network requirements](https://www.assemblyai.com/docs/streaming/network-requirements)
- DeepL's MessagePack option cuts bandwidth ~25–30% versus JSON. — [DeepL message encoding](https://developers.deepl.com/docs/voice/message-encoding.md)
- Chunk-size guidance: AssemblyAI accepts 20–1000 ms and recommends 50–100 ms. AWS Transcribe suggests 50–200 ms and uniform sizes. Google suggests 100 ms and says larger frames add latency. DeepL suggests 50–250 ms. NVIDIA Nemotron suggests 80 ms for voice agents and 320 ms for captions. — [AssemblyAI](https://www.assemblyai.com/docs/streaming/network-requirements); [AWS](https://docs.aws.amazon.com/transcribe/latest/dg/streaming.html); [Google best practices](https://cloud.google.com/speech-to-text/docs/best-practices); [DeepL](https://developers.deepl.com/api-reference/voice/websocket-streaming); [NVIDIA FAQ](https://perspectives.nvidia.com/nemotron-speech/task/faq/what-streaming-speech-recognition-models-support-audio-chunk-sizes-under-100ms-f/)
- Chromium sets TCP_NODELAY on client TCP sockets right after opening them (`SetDefaultOptionsForClient`). The evidence is secondary or older (a WebRTC commit message, SO, an old Mozilla bug). — [WebRTC commit](https://webrtc.googlesource.com/src/+/9d269408a4fd063605e933f057ab595e533f32f7); [WebKit bug 102079](https://bugs.webkit.org/show_bug.cgi?id=102079); [Chromium tcp_socket.cc](https://chromium.googlesource.com/chromium/src/+/706d93d0d/net/socket/tcp_socket.cc)
- WebSocket send/receive resets the MV3 service worker idle timer (Chrome 116+). This matters only if the socket lives in the SW. — [Chrome SW lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)

### Inferences
- Arithmetic: 16 kHz x 16-bit mono = 32,000 B/s = 256 kbps. A 100 ms chunk is 3,200 B, or ~4,268 B as base64 plus a JSON envelope. A 50 ms chunk is 1,600 B. At 50 ms there are 20 frames/s, each with 2–14 B of WebSocket header plus TLS record overhead (~29 B for AES-GCM). Overhead is under 3%, so small chunks cost little bandwidth.
- Serialisation time from more bytes is about 1 ms extra per 100 ms chunk on a 1 Mbps uplink (0.33 x 3.2 KB x 8 / 1 Mbps). Switching base64 to binary is a bandwidth and CPU win, but a minor latency win (ESTIMATE). Do it if the API supports binary.
- postMessage at 16 kHz/128 frames = 125 msg/s, each 512 B. The cost is microseconds, but every message lands on the offscreen main thread, where GC or other work adds jitter. Accumulating and converting to Int16 inside the worklet, then posting one transferable `ArrayBuffer` per chunk (`port.postMessage(buf, [buf])`), cuts messages 6–12x and removes main-thread conversion work. A SAB ring buffer is optional at this rate.
- Simplest big win: a 40–50 ms chunk instead of 100 ms (saves ~25–50 ms on average). Below ~20 ms some APIs reject the frames (AssemblyAI's minimum is 20 ms), and per-frame overhead grows.
- Even better than a fixed timer: flush the chunk from inside the worklet once N samples have arrived, so the send is driven by the audio clock, not by `setInterval` (see section 6 on throttling).

### Gaps
- No direct benchmark of AudioWorklet postMessage latency in Chrome was found.
- No current Chromium source was read that confirms TCP_NODELAY for WebSocket sockets specifically. It is inferred from the general client-socket setting.

## 3. Extension messaging: sendMessage/tabs.sendMessage, SW wake-up, ports, direct offscreen->content routes, chrome.storage

### Takeaway
Chrome publishes no latency numbers. Anecdotal reports show MV3 messaging can be far slower than MV2 under load, and SW startup costs at least ~50 ms. Routing captions through the SW adds two IPC hops and a risk of cold start. Use a long-lived port, and ideally have the content script connect directly to the offscreen document. Messages are JSON-serialised.

### Cited Findings
- One-time messages (`runtime.sendMessage`, `tabs.sendMessage`) versus long-lived ports (`runtime.connect`, `tabs.connect`): a port can send right after creation, and messages are limited to 64 MiB. The docs give no latency figures. — [Chrome: Message passing](https://developer.chrome.com/docs/extensions/develop/concepts/messaging)
- Chrome serialises extension messages as JSON (other browsers use structured clone), so binary data does not travel efficiently. — [same](https://developer.chrome.com/docs/extensions/develop/concepts/messaging)
- `onConnect` fires once per frame when a tab has several frames, so `tabs.connect` can reach several receivers. Pass `frameId: 0` if only the top frame shows the overlay. — [same](https://developer.chrome.com/docs/extensions/develop/concepts/messaging)
- Offscreen documents support only the `runtime` API. They have no `chrome.tabs` (so no `tabs.sendMessage`) and no `chrome.storage`. Only one offscreen document can exist per extension. — [Chrome: offscreen API](https://developer.chrome.com/docs/extensions/reference/api/offscreen)
- SW lifecycle: the SW is terminated after 30 s idle. Messages from offscreen documents reset the timer (Chrome 109+). Sending on a port keeps it alive (Chrome 114+), but opening a port alone doesn't. Extension API calls reset the timer (Chrome 110+). — [Chrome: SW lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)
- SW startup "can take at least 50 ms" (woxxom). One MV3 test took 7,483 ms against 225 ms in MV2 (9 messages, each doing IndexedDB lookups, low-end Windows PC). Dynamic content-script injection (an `updateContentScript` call on every operation) was one cause; static content scripts helped. No Chromium fix was confirmed. — [chromium-extensions: "MV3 message passing is significantly slower than MV2"](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/pvfoejzpZYs)
- Firefox data (not Chrome): most extension messages take a few ms, with outliers of ~53 ms. — [Bugzilla 1288912](https://bugzilla.mozilla.org/show_bug.cgi?id=1288912)

### Inferences
- Current path: offscreen -> SW (IPC hop 1, via the browser process) -> `tabs.sendMessage` -> content script (IPC hop 2). Each hop on a warm SW is probably ~1–5 ms on desktop (ESTIMATE). Hops get slower when the SW is cold (+50 ms or more) or the machine is busy. The offscreen document's frequent messages should keep the SW warm (Chrome 109+), but the SW gains nothing by sitting in the path.
- Best option, to verify by test: the content script calls `chrome.runtime.connect({name:'captions'})`. `runtime.onConnect` fires in every extension context that listens, which should include the offscreen document since it has `runtime`. The offscreen document then pushes captions straight to the content script over that port, with no SW hop and no wake-up dependency. I found no source confirming offscreen<->content-script ports, so prototype it. Fall back to a SW-held port pair (content <-> SW <-> offscreen) if it fails.
- If the SW stays in the path, hold persistent ports on both sides instead of making one-off `sendMessage` calls for each caption. This avoids per-message channel setup and keeps the SW alive (114+).
- Do not read `chrome.storage` for each caption message. Cache settings in memory in the content script and update them via `chrome.storage.onChanged`. Each `storage.get` is an async IPC round trip (ESTIMATE: ~1–10 ms). The offscreen document cannot use `chrome.storage` at all.
- Keep caption messages small: send deltas or the current partial text, not the full transcript history, because Chrome JSON-serialises them.

### Gaps
- No authoritative Chrome benchmark of `runtime.sendMessage`/`tabs.sendMessage`/port round-trip times was found. Third-party "guides" give unsourced targets (e.g. "<50 ms"), which I excluded.
- Whether a content script's `runtime.connect` reaches an offscreen document's `onConnect` is unconfirmed (see the inference above).

## 4. Rendering: React re-render cost for frequent caption updates, rAF batching

### Takeaway
No source-backed numbers were found. With ~5–20 caption updates per second, React rendering is not a bottleneck if only the caption subtree re-renders. Coalescing updates to one per animation frame caps the added delay at one frame (~16.7 ms at 60 Hz).

### Cited Findings
- No primary source with measured React re-render latency for caption overlays was found in this session.

### Inferences
- Batch incoming caption messages: store the latest text in a ref, and schedule one `requestAnimationFrame` that commits it to state. Later messages within the same frame overwrite the earlier ones. Worst-case added delay is one frame. React 18+ automatic batching already merges updates within one task, but not across separate port messages.
- Note that rAF does not run in background or hidden tabs. That is fine for a visible overlay, but don't put audio or network logic behind rAF.
- Keep the overlay component small and memoised. Render partial (interim) results as one text node, not by re-mapping a growing list. Cap the visible lines. Shadow-root CSS isolation adds no meaningful cost.
- A plain DOM `textContent` update for the interim line would be cheaper still, if profiling shows React overhead (ESTIMATE: sub-ms either way).

### Gaps
- No benchmarks of React render time for high-frequency text updates in an extension content script.

## 5. A/V sync offset from tab capture plus AudioContext playback, and compensation

### Takeaway
Yes. Once the tab is captured, the user hears audio that has gone through the loopback capture and the playback AudioContext's output buffer, while the video plays on the page's normal path. Audio therefore lags video by roughly capture latency plus `baseLatency` plus the extra output latency. This is an estimate: likely ~20–60 ms on wired output, and Bluetooth adds more on top. No direct measurement was found.

### Cited Findings
- Capturing a tab stops its normal local playback. Chrome's sample re-plays the captured stream through a new AudioContext so the user still hears it. — [Chrome screen-capture guide](https://developer.chrome.com/docs/extensions/how-to/web-platform/screen-capture); [chromium-extensions thread](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/JI7AW48PxGs/m/QZ69ZIx1AgAJ)
- `AudioContext.outputLatency` (Chrome/Edge 102+) estimates hardware output latency, such as Bluetooth or USB interfaces. It is used to sync Web Audio output with video. — [web.dev: Synchronize audio and video playback](https://web.dev/articles/audio-output-latency)
- The Blink intent-to-ship notes that `outputLatency` doesn't work properly without a real audio device, and that values depend on the platform. — [blink-dev: Intent to Ship outputLatency](https://groups.google.com/a/chromium.org/g/blink-dev/c/dTQniJNVVMY)
- Firefox's `outputLatency` was observed to be implausibly low (under half of the measured end-to-end latency). — [Kaufman](https://www.lesswrong.com/posts/ooXEzrX7Y9Go6D7st/browser-audio-latency)

### Inferences
- Minimise the offset: create the playback context with `latencyHint: 'interactive'` or `0`, not `'playback'` (which can be ~150 ms per MDN's example). Connect the source straight to `destination` with no processing. Keep the playback context separate from the STT graph, or share one 48 kHz context, so STT work cannot disturb playback.
- An extension cannot easily delay the page's video. Compensating would mean injecting a content script that adjusts the `<video>` element. The only practical lever is a small negative `currentTime` offset, which is fragile and not recommended. Accept the small offset and keep it low.
- For caption timing, the user hears audio about `baseLatency + outputLatency` after the worklet sees it. Captions are already far behind that (STT time), so this offset doesn't need compensating for captions.
- Alternative to investigate: `getDisplayMedia` has a `suppressLocalAudioPlayback` constraint (default false, so local playback continues). Capturing via `getDisplayMedia` with that option, instead of `tabCapture`, would avoid re-playback and its offset. It changes the UX (picker prompt). Not verified for tabCapture-produced streams.

### Gaps
- No measured A/V offset for tabCapture re-playback was found.
- Whether `tabCapture`/`chromeMediaSource:'tab'` honours any "don't mute local playback" option in current Chrome was not confirmed.

## 6. Offscreen document and background throttling

### Takeaway
Offscreen documents are hidden pages, so Chrome's hidden-page timer throttling can apply to `setTimeout`/`setInterval`: aligned to 1 s, or to 1 min under intensive throttling. Pages that produced audible sound in the last 30 s are exempt, and a live MediaStreamTrack also avoids intensive throttling. Drive chunking from the audio clock (worklet), not timers, and don't rely on the `AUDIO_PLAYBACK` reason for the document's lifetime.

### Cited Findings
- Offscreen documents are hidden and can't be focused. `AUDIO_PLAYBACK`-reason documents close after 30 s without audio. Other reasons, including `USER_MEDIA`, have no lifetime limit. — [Chrome offscreen API](https://developer.chrome.com/docs/extensions/reference/api/offscreen)
- Hidden-page timer rules (Chrome 88+): no throttling if the page is visible or produced sound in the past 30 s. Otherwise timers align to 1 s while hidden for under 5 min, while the chain count is under 5, or while WebRTC or a live MediaStreamTrack is in use. Intensive throttling (1 min alignment) applies only when hidden for over 5 min, chain count is 5 or more, the page has been silent for 30 s or more, and WebRTC is not in use. A silent audio track does not count as sound. — [Chrome: Timer throttling in Chrome 88](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)
- SW idle termination after 30 s, and the events that keep it alive (offscreen messages, port messages, WebSocket traffic in 116+). — [Chrome SW lifecycle](https://developer.chrome.com/docs/extensions/develop/concepts/service-workers/lifecycle)

### Inferences
- The offscreen document holds a live tab MediaStreamTrack and plays audible audio, so it should normally avoid 1 s and 1 min throttling. During silent stretches of a video (over 30 s of silence), timer-driven code could fall back to 1 s alignment (the live track avoids intensive throttling but not basic throttling, per the rules above). A `setInterval(100)` chunker could then batch up to 1 s of audio. Flushing chunks from worklet messages (event-driven, on the audio thread) avoids this entirely.
- WebSocket `onmessage` and port events are not timers and are not throttled by these rules. Keep caption forwarding purely event-driven.
- Use `USER_MEDIA` (optionally with `AUDIO_PLAYBACK`) as the offscreen reason, so the document isn't closed during 30 s of silence.
- Content-script rAF and timers in a background tab are throttled. That only matters if the user switches away, and then captions aren't visible anyway.

### Gaps
- Chrome docs don't say explicitly whether offscreen documents get the same timer-throttling policy as hidden tabs. This is assumed because they are hidden documents.

## Ranked optimisations (by expected latency impact; impact sizes are ESTIMATES unless noted)
1. **Cut the chunk size from 100 ms to 40–50 ms** (still within vendor limits of 20 ms or more): saves ~25–50 ms on average (arithmetic). Flush from the worklet's sample count, not a timer.
2. **Take the SW out of the caption path**: content script `runtime.connect` -> offscreen `onConnect` port (verify), or at least persistent ports instead of one-off `sendMessage`. Saves one or two IPC hops (~2–10 ms, estimate) and removes the SW cold-start risk (50 ms or more, worst case seconds under load).
3. **Avoid timer-driven code in the offscreen document** (silence can trigger 1 s alignment): prevents occasional up-to-1 s stalls.
4. **Never read `chrome.storage` per caption**: cache in memory, use `onChanged`.
5. **Send binary PCM frames instead of base64 JSON** (if the API allows): -33% bytes. Small latency gain on slow uplinks, plus less CPU and GC.
6. **Chunk and convert to Int16 inside the worklet, and post transferable buffers**: 125 msg/s becomes 20–25 msg/s, with less main-thread jitter.
7. **Use one AudioContext at the native rate** (or the 16 kHz one with `latencyHint:'interactive'`/`0`). Never use `'playback'`. Consider `renderSizeHint` (Chrome 153+) to trim a few ms.
8. **Coalesce React updates with rAF**: one-frame cap, smooth rendering.
9. **Playback context with a low `latencyHint`** to minimise the A/V offset users hear.
