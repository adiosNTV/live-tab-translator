# Stop waiting for turns to cut lag

Turn detection causes most of the extension's caption delay. The browser adds little.

- In Context mode, `gemini-4-live` with automatic voice activity detection starts translating only after about 800 ms of silence. Talking-head video and speech over music may go several seconds without that much silence. Captions then arrive in bursts, many seconds late.
- All browser-side steps together cost about 70 to 150 ms: capture, 100 ms chunking, base64, two extension messaging hops and React.

The changes with the largest gain, in order:

1. Make Live Translate, `gemini-4-live-translate`, the default for continuous speech. Google's docs say it translates "without waiting for turns". Google measured 1.83 s to the first translation. An independent test of the previous model version found a steady lag of 1.5 to 1.9 s. All of these numbers sit inside the 1 to 2 s target, on the free tier.
2. In Context mode, cap turn length. Use a shorter `silenceDurationMs`, and have the client end a turn every 2 to 4 s.
3. Show a provisional caption with the last 1 to 3 words greyed out. Text appears early, and the visible part doesn't flicker.

Browser fixes are cheap. They save about 50 to 100 ms and prevent rare stalls of one second.

Only one design removes the lag entirely: a separate mode for recorded video that already has captions. It fetches the subtitle track, translates it ahead of time and shows each line at the matching `video.currentTime`. That mode is a larger project and breaks more easily.

Measure before changing anything. Time each stage of the pipeline on your own Vietnamese and English clips. No published benchmark covers Vietnamese and English latency for any engine.

## Turn detection causes most of the lag

Most of the latency comes from one stage. Gemini 4 Live's often quoted 0.39 s time to first audio is measured from the end of the user's turn, and it was benchmarked with thinking set to HIGH ([The Batch](https://www.deeplearning.ai/the-batch/google-drops-the-awkward-silence/); [Artificial Analysis](https://artificialanalysis.ai/models/speech-to-speech)). For captions on continuous speech, the real delay adds up 4 parts:

- how long the turn runs before it ends
- the silence wait at the end of speech
- the time to first audio
- the time to stream the transcript

The server default for `silenceDurationMs` is about 800 ms. The docs warn that values over 2000 ms hurt perceived latency and that 100 to 200 ms "fragments utterances" ([Capabilities](https://aistudio.google.com/docs/live-api/capabilities)). The Context mode setup in `src/features/translation/engine/build-setup.ts` sets no `automaticActivityDetection`, so it runs on these defaults. A speaker who barely pauses holds back the whole sentence. The 10-line rolling memory and NO_INTERRUPTION are the right choices. With interruption on, the next turn would cut off the previous turn's translation. Neither setting shortens the silence wait.

The browser side is small by comparison. The table below shows the estimates and arithmetic from the research notes. The 100 ms chunk is the only cost that is both certain and above 10 ms, and it adds 50 ms on average. The current design already avoids the worst browser problem. Worklet messages drive `PcmChunker`, and it uses no `setInterval`. Chrome aligns timers on hidden pages, which could hold back up to a second of audio during quiet passages ([Chrome timer throttling](https://developer.chrome.com/blog/timer-throttling-in-chrome-88)). `TranslationController` also forwards each `outputTranscription` delta to `onCaption` as it arrives, before `turnComplete`. Within a turn, captions already appear as fast as the model generates them.

| Stage | Context mode today | Live Translate | Source or basis |
|---|---|---|---|
| Waiting for the turn to end on continuous speech | About 0.8 s of silence wait after each pause. Several seconds when the speaker doesn't pause. | None, it translates continuously | [Capabilities](https://aistudio.google.com/docs/live-api/capabilities); [Live Translate](https://aistudio.google.com/docs/live-translate) |
| Model start | Time to first audio of about 0.4 s or less after the turn ends | About 1.83 s to the first translation. A steady lag of 1.5-1.9 s on the 3.5 preview. | [The Batch](https://www.deeplearning.ai/the-batch/google-drops-the-awkward-silence/); [LiveLingo](https://www.livelingo.io/guides/gemini-3-8-live) |
| Filling a 100 ms chunk | 50 ms on average, 100 ms at worst | Same | Arithmetic |
| Capture, worklet and the 16 kHz audio context | About 10-40 ms, estimated | Same | [Chrome worklet pattern](https://developer.chrome.com/blog/audio-worklet-design-pattern) |
| Caption hops from the offscreen document to the service worker to the content script | About 2-10 ms when warm, plus one `storage.session` read per caption. 50 ms or more when the service worker starts cold. | Same | [chromium-extensions](https://groups.google.com/a/chromium.org/g/chromium-extensions/c/pvfoejzpZYs) |
| React overlay | At most 1 frame, about 16 ms | Same | Estimate |

Two caveats apply. Nobody has published latency for Vietnamese on either Gemini model. The 0.39 s figure was measured with thinking set to HIGH, so the speed at the default or MINIMAL level is assumed, not measured.

## Every option side by side

The table rates each option against the current implementation. "Expected gain" is the expected cut in delay from speech to caption. Figures marked "about" are estimates from the research notes. The last column rates the fit for Vietnamese and English. Both languages put the subject before the verb and the verb before the object, so reordering stays mostly local. Vietnamese modifiers follow the noun. That suits low-lag translation better than Japanese or German would. No paper has measured simultaneous translation lag between Vietnamese and English.

| Option | Category | Expected gain | Effort | Risk | Cost and free-tier fit | Fit for Vietnamese and English |
|---|---|---|---|---|---|---|
| Make Live Translate the default for continuous speech | Engine or mode | Seconds on unpaused speech. Lands at about 1.5-2 s. | Very low, the mode already exists | Low. It uses less context, and its detection of accents and language switches is weaker. | Free tier. 20,000 tokens per minute covers one stream. | `vi` is listed. `echoTargetLanguage:false` keeps it quiet when the speech is already in the target language. |
| Context mode: `silenceDurationMs` 300-500, `prefixPaddingMs` 20-100, END_SENSITIVITY_HIGH | Engine tuning | About 0.3-0.5 s per pause. Nothing on unpaused speech. | Very low, setup fields only | Shorter turns lower quality. Needs a new test. | Free | Neutral |
| Context mode: hybrid detection, with the client sending `audioStreamEnd` at local pauses | Engine tuning | Removes the silence wait. Google says it gives "minimal latency". | Low to medium | The docs don't say whether a send in mid-speech forces a turn | Free | Neutral |
| Context mode: manual turns every 2-4 s at low-energy frames | Engine tuning | Caps lag at half the turn length plus time to first audio, about 1.5-2.5 s for a 2 s turn | Medium | Forum posts report 1011 stalls after `activityEnd`. First syllables can get clipped. | Free. Nobody has measured frequent turns against the rate limits. | Good if the cuts land on clause boundaries |
| Thinking unset or MINIMAL, with no `thinkingBudget` | Engine tuning | Some hundreds of ms, extrapolated | Trivial, already unset | None | Free | Neutral |
| Try `responseModalities:["TEXT"]` on gemini-4-live | Engine tuning | Unknown. Text might stop waiting for audio generation. | Trivial experiment | The docs conflict, and the server may reject the setup | Free | Neutral |
| Soniox real-time translation | Other engine | About 2 s, measured by a community app. No gain over Live Translate. | Medium, a new adapter | New vendor. No free credits since October 2025. | About $0.12-0.18 per hour, cheap but paid | Vietnamese and English confirmed in both directions |
| OpenAI gpt-realtime-translate | Other engine | About 2 s, measured by the community. Same as Live Translate. | Medium to high, WebRTC plus a minted secret | Needs a backend to issue client secrets | $0.034 per minute, about $2 per hour, no free tier | Vietnamese input and output confirmed |
| Cascade: streaming speech recognition with Deepgram `vi`, then a fast LLM per final segment | Other engine | About 0.5-1.2 s after each pause, in theory | High | Free-tier request limits only allow one call per segment. Groq changes its free tier often. | $200 Deepgram credit plus free LLM tiers | Deepgram `vi` confirmed. LLM quality varies. |
| Qwen LiveTranslate | Other engine | Worse, about 3-4 s | Medium | Keys work in Singapore only | Free preview | Probably supported, unconfirmed |
| Stable provisional captions: grey out the last 1-3 words, commit the longest common prefix, bias the prompt | Simultaneous translation technique | Perceived lag about 0.5-1 s lower, estimated, with almost no flicker | Low to medium, in `caption-assembler.ts` | The number of greyed words needs tuning by trial | Free | Strong. Local reordering fits a small greyed tail. |
| Show interim source-language text first | Simultaneous translation technique | Shows speech at once, but doubles the reading load | Low, the input transcription already arrives | Clutter. Must be optional. | Free | Useful for bilingual users |
| Re-translate speech recognition partials in a loop with an LLM | Simultaneous translation technique | Provisional text within about 0.5-1 s | High | One API call every 300-700 ms | Exceeds free request limits without throttling | Good |
| Shrink chunks from 100 ms to 40-50 ms, sent from the worklet | Browser | About 25-50 ms | Low, in `pcm.ts` and the worklet | Live Translate docs specify 100 ms, so keep 100 ms there | Free | Not applicable |
| Convert to Int16 and chunk inside the worklet, with transferable buffers | Browser | Small. Less main-thread jitter, from 125 to 10-25 messages per second. | Low | Low | Free | Not applicable |
| Take the service worker and the `storage.session` read per caption out of the caption path with a direct port | Browser | About 2-10 ms, and no more cold-start spikes of 50 ms or more | Low to medium | Nobody has confirmed a port between the offscreen document and the content script. Fall back to ports held by the service worker. | Free | Not applicable |
| Batch overlay updates with requestAnimationFrame | Browser | Caps updates at 1 per frame. Smoother. | Trivial | None | Free | Not applicable |
| Translate the existing subtitle track ahead of time and sync it to `video.currentTime` | Video sync | Zero or negative lag on recorded video with captions | High | YouTube enforces proof-of-origin tokens. Player changes break it. Terms of service apply. | Free LLM tiers in batches | Vietnamese recorded video often has only automatic captions. Translation quality improves with context. |
| Caption cues stamped with media time, aware of pause, seek and playback rate | Video sync | Not faster. Timing stays correct, and cues come back on seek-back. | Medium | Ads and in-page navigation need the time anchor to be set again | Free | Not applicable |
| Fetch media ahead or hook Media Source Extensions, then run batch speech recognition | Video sync | Removes lag on recorded video without captions | Very high | SABR streaming, proof-of-origin tokens and DRM. Must not get around Encrypted Media Extensions. | Groq Whisper, about $0.04 per hour | Whisper quality on Vietnamese unverified |
| Run behind or pause automatically | Video sync | Helps only when the source is ahead of the viewer | Medium | Intrusive. Useless with plain tab capture. | Free | Not applicable |

### Other engines are no faster than Live Translate

The two best alternatives with confirmed Vietnamese support are Soniox and OpenAI gpt-realtime-translate. An open-source app that uses the same 16 kHz PCM input measured both at about 2 s ([phuc-nt/my-translator](https://github.com/phuc-nt/my-translator)). Gemini Live Translate's lag is 1.5 to 1.9 s. Soniox costs about $0.12 to $0.18 per hour and stopped giving free API credits in October 2025 ([Soniox pricing](https://soniox.com/pricing?utm_category=ai); [Soniox blog](https://soniox.com/blog/2025-10-27-free-credits-update-for-soniox-api)). OpenAI costs $0.034 per minute with no free tier ([OpenAI model page](https://developers.openai.com/api/docs/models/gpt-realtime-translate.md)). Qwen's free preview is slower, at about 3 to 4 s. A vendor switch does not lower latency. It becomes worth it only if Live Translate's quality or free quota fails on your clips. Soniox is then the cheapest adapter to build. It accepts temporary keys in the WebSocket subprotocol and needs no backend ([Soniox temporary keys](https://soniox.com/docs/guides/temporary-api-keys)).

One finding narrows the gap between Context mode and Live Translate. The earlier research said Live Translate could not take page context. The current Live Translate docs say it accepts a `systemInstruction` at setup to steer terminology and formality. They also warn that instructions which change formatting or ask for other tasks "may be ignored or degrade translation output" ([Live Translate](https://aistudio.google.com/docs/live-translate)). A short instruction with the video title, channel name and a glossary of names can go into the translate branch of `build-setup.ts`. The rolling memory can't, because Live Translate takes no text input. The default mode then gets some of Context mode's accuracy on names, with no turn wait. Test this before relying on it.

A cascade is the only design whose per-segment latency could beat the end-to-end engines, in theory. The leading streaming speech recognition models return final text about 0.13 to 0.21 s after speech ends ([Artificial Analysis AA-WER Streaming](https://artificialanalysis.ai/articles/new-streaming-speech-to-text-benchmark-aa-wer-streaming)). The total would be about 0.5 to 1.2 s after each segment. That benchmark covers English only, and segments still end at pauses. Free LLM tiers allow about 15 to 30 requests per minute, enough for one call per finished segment. Translating every partial 3 to 5 times a second would need 180 to 300 requests per minute ([Groq rate limits](https://console.groq.com/docs/rate-limits)). A cascade is a large project with an uncertain payoff.

## Stable provisional captions make text under 2 s readable

Research on simultaneous translation measures latency at the display as well as at the engine. The best systems with committed output still average about 1.7 to 3 s of lag. SeamlessStreaming's EMMA policy reaches 26.4 BLEU at 1.88 s average lag, against 28.8 BLEU offline. Committed text under 2 s costs a few BLEU points ([EMMA](https://arxiv.org/pdf/2312.04515)). Google Research's speech-to-speech model uses a fixed lookahead of 2 s, and its earlier cascades ran at 4 to 5 s ([Google Research](https://research.google/blog/real-time-speech-to-speech-translation/)). Google says the move to Gemini 4 Live Translate cut Google Meet's time to translation start from over 3 s to under 2 s ([Workspace Updates](https://workspaceupdates.googleblog.com/2026/12/faster-more-accurate-real-time-speech-translation-in-Google-Meet-with-Gemini-4-Live-Translate.html?m=1)). The 1 to 2 s target matches the best production systems for the first words. Stable text will usually trail by 2 to 3 s.

Google Translate's Transcribe mode shows the first words early without making them jump. It does 3 things:

- It translates the growing prefix again on each update.
- It biases new output toward the words the user has already seen.
- It hides the last few words until the sentence ends.

Together these cut erased words from 2.1 to 0.1 per sentence for a loss of 0.2 BLEU ([Google Research](https://research.google/blog/stabilizing-live-speech-translation-in-google-translate/)). The extension can't change Gemini's decoder, but it can do the hiding and the committing on the client. In `src/features/translation/caption-assembler.ts`, render the committed part normally and the last 1 to 3 words in a lighter style. Treat a word as committed once two updates in a row agree on it. This is LocalAgreement-2, the policy that the Whisper-Streaming paper found best ([Macháček et al.](https://arxiv.org/html/2307.14743)). Gemini's transcription deltas mostly only append text, so this is mostly a styling change. It becomes essential if the extension later adds a loop that translates again. Biasing would then go into the prompt as "keep this prefix unless wrong".

The input transcription already arrives on the same socket. A faint source-language line while the translation is pending costs almost nothing. It should be optional, because it doubles the reading load. Caption guidelines cap reading speed at about 15 to 20 characters per second, and two lines at 45 characters each at most ([Netflix](https://backlothelp.netflix.com/hc/en-us/articles/115001352212-How-is-reading-speed-measured-Do-punctuation-and-spaces-count); [Section508.gov](https://section508.gov/create/captions-transcripts)). The current assembler shows the current sentence and up to 220 characters, which is close to these limits. Once provisional tails start changing, it will need roll-up scrolling by line in place of reflow.

Segmentation follows the same logic. In Context mode, waiting for the end of the turn is the worst way to segment. The research recommends 3 triggers together:

- a provisional update every 0.5 to 1 s
- a commit at clause or punctuation boundaries or at short pauses
- a hard maximum of about 4 to 6 s, so continuous speech never blocks

Manual activity detection does this inside Gemini. Set `automaticActivityDetection.disabled: true`, and have the client send `activityStart` and `activityEnd`. Lag then stays under about half the forced turn length plus the time to first audio. It is also the riskiest Gemini change. Developers report sessions dying with "1011 keepalive ping timeout" after `activityEnd`, and stray audio between turns stalling the model ([Forum 141373](https://discuss.ai.google.dev/t/gemini-2-5-flash-native-audio-preview-with-manual-vad-disabled-true-gemini-never-responds-after-activityend-session-dies-with-1011-keepalive-ping-timeout/141373)). Hybrid detection is the safer first step. Keep server detection on, and send `audioStreamEnd` when a cheap energy-based detector on the client sees a pause. Google says the server then responds "with minimal latency" ([Capabilities](https://aistudio.google.com/docs/live-api/capabilities)).

## Existing caption tracks remove lag on recorded video only

Every approach that works from audio has a floor of about 1.5 to 2 s, because the model can't translate speech it hasn't heard yet. Only a text source that is ahead of the viewer gets below that floor. For recorded video with subtitles, the proven design has 4 steps:

1. Fetch the whole subtitle track.
2. Translate it in batches with surrounding context.
3. Cache the result.
4. Look up the active line against `video.currentTime`.

LinguaFlow, an open-source MV3 extension, works this way. It translates 25 lines per batch with 3 lines of context before and 2 after. It keys its JSON by line so lines stay aligned with the timeline, caches in IndexedDB, and finds the current line with a binary search on `currentTime` ([LinguaFlow](https://github.com/KaiqiZing/linguaflow)). Captions can appear on time or 100 to 300 ms early. Each line is translated with its surrounding sentences, so quality is likely higher than with chunked streaming.

YouTube makes this hard. Direct `timedtext` requests now often return HTTP 200 with an empty body unless the request carries a proof-of-origin token bound to the video ([DEV Community](https://dev.to/jamhimself/why-your-youtube-transcript-scraper-started-returning-empty-strings-and-how-to-fix-it-in-2026-20ed); [yt-dlp PO Token Guide](https://github.com/yt-dlp/yt-dlp/wiki/PO-Token-Guide)). Requests for auto-translated tracks get HTTP 429 ([yt-dlp #13831](https://github.com/yt-dlp/yt-dlp/issues/13831)). A working extension has to intercept the player's own authenticated caption requests from a MAIN-world script at `document_start`. That breaks whenever YouTube changes its player.

Netflix serves text subtitle files separately from its DRM-protected media, which is why language-learning extensions work there. No primary source documents how a specific extension does it. On video without captions, fetching media ahead or hooking Media Source Extensions buffers runs into YouTube's SABR streaming. The extension must never touch media protected by Encrypted Media Extensions ([MDN captureStream](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/captureStream)). Delaying playback doesn't help either. With plain tab capture, the extension processes the audio the user hears, so a delay in playback delays the input by the same amount.

One cheaper part of this work helps the live path too: stamp captions with media time in place of wall-clock time. Record `video.currentTime` and `playbackRate` against the audio clock when capture starts. Set the anchor again on `seeked`, `pause`, `ratechange` and `waiting`. Store each caption as {mediaStart, mediaEnd, text}. Pauses, seeks and rewinds then behave correctly. The extension can drop captions that are more than about 3 s old and show earlier captions again at once after a seek back. The same caption store is what the subtitle-track mode will need later.

## Roadmap: measure, change the defaults, then rebuild the caption model

### Measure first

The most important number is still unknown: the actual lag from speech to caption for Vietnamese and English on your clips. Build a timer into the debug build.

- Tag each 100 ms chunk with its capture time in `src/features/audio/tab-audio-capture.ts` and `pcm.ts`. Map `AudioContext.currentTime` to `performance.now()`.
- Timestamp each `inputTranscription` and `outputTranscription` delta and each `turnComplete` in `src/features/translation/translation-controller.ts`.
- Timestamp the render in `src/entrypoints/overlay.content/index.tsx`. Send the capture time along with the caption so all three clocks line up.

Track 4 metrics:

- Time from speech onset to the first translated word. This is the perceived lag.
- Time from a source word to its translated word. This is the steady lag, matched through the timing of the input transcript.
- Time from the end of a sentence to its final caption.
- Browser overhead: render time minus the arrival time of the delta.

Run both modes on the same fixed set of about 5 clips in each direction, Vietnamese to English and English to Vietnamese. Include a talking head with few pauses, an interview, a lecture, speech over music and fast speech. Also check whether `gemini-4-live` with automatic detection ends turns at all on continuous speech. An older model reportedly did no detection on the server ([LiveLingo](https://www.livelingo.io/guides/gemini-3-8-live)).

### Roadmap in priority order

| Stage | Change | Where it goes | Expected gain |
|---|---|---|---|
| Quick win | Default to Live Translate for continuous speech. Keep Context mode as the option for quality and names. | Default `EngineMode` in `shared/settings.ts`, and the popup text | Seconds on unpaused video |
| Quick win | Pass a short page-context `systemInstruction` to Live Translate, with title, channel and names only. Set `echoTargetLanguage:false` explicitly. | Translate branch of `engine/build-setup.ts` | Better names at no latency cost, to be checked |
| Quick win | Add `automaticActivityDetection` to Context mode with END_SENSITIVITY_HIGH. Compare `silenceDurationMs` at 300, 400 and 500. Set `prefixPaddingMs` to about 50. | Context branch of `engine/build-setup.ts` | About 0.3-0.5 s per pause |
| Quick win | Cache the session's tab ID in service worker memory in place of calling `sessionItem.getValue()` on each caption. Batch overlay renders with requestAnimationFrame. | `entrypoints/background.ts` and `overlay.content/index.tsx` | One storage call fewer per caption. At most 1 render per frame. |
| Quick win | Try `responseModalities:["TEXT"]` on gemini-4-live. The server may reject it. | `engine/build-setup.ts` | Unknown, cheap to learn |
| Medium | Hybrid detection. An energy-based detector in the audio feature emits pause events, and the controller sends `audioStreamEnd`. | Detector in `features/audio/`, send in `translation-controller.ts`. The event type goes in `shared/messaging.ts`, or `offscreen/main.ts` wires it. | Removes the silence wait |
| Medium | Two-tier captions: committed text plus a greyed tail of 1 to 3 words, with LocalAgreement-2. Optional faint source line. | `caption-assembler.ts` emits {committed, tail, source}, and the overlay renders the styles | Earlier text with almost no flicker |
| Medium | Direct caption port. The content script calls `runtime.connect`, and the offscreen document listens with `onConnect`. Ports held by the service worker are the fallback. The port name goes in `shared/messaging.ts`. | `offscreen/main.ts`, `overlay.content/index.tsx` and `background.ts` | About 2-10 ms, and no cold-start spikes |
| Medium | Int16 chunking in the worklet with transferable buffers. Chunks of 40 to 50 ms for Context mode only. Keep 100 ms for Live Translate, as its docs say. | `public/pcm-recorder.worklet.js` and `features/audio/pcm.ts` | About 25-50 ms in Context mode, and less jitter |
| Medium | Stamp captions with media time and set the anchor again on seek, pause and rate change | Video events go from `overlay.content` to the offscreen document through `shared/messaging.ts`. The caption store goes in `shared/`. | Correct timing, and captions return at once after a seek back |
| Larger project | Force a manual turn every 2 to 4 s at low-energy frames. Add a stall watchdog, and reconnect with the existing GoAway and resume logic. | `translation-controller.ts` and `build-setup.ts` | Context mode lag capped at about 1.5-2.5 s |
| Larger project | Subtitle-track mode for recorded video: MAIN-world caption hook, batched translation with context, IndexedDB cache and `currentTime` lookup. Tab capture is the fallback. | A new feature folder such as `features/subtitle-track/`, sharing caption types through `shared/` | Zero lag on recorded video with captions |
| Larger project | An engine adapter for Soniox, or a Deepgram and LLM cascade, only if Live Translate's quality or quota fails | A new `engine/` adapter behind the controller's existing session interface | The same 2 s, or about 1 s per segment in theory |

Every structural item follows the rule that features don't import each other. Types that cross the overlay, audio and translation features go in `src/shared/`. Examples are caption payloads with committed and tail parts, video-time anchors, pause events and caption records. The entrypoints `offscreen/main.ts`, `background.ts` and the overlay content script connect the features. The subtitle-track mode must be its own feature that reuses the shared caption store. It must not go inside `features/translation`.

## What to do next

The biggest gain comes from changing when the model translates. Moving bytes faster through the browser saves only tens of ms.

- Context mode waits for turns, so long unpaused speech is its worst case, and video often has long unpaused speech.
- Live Translate matches the latency of Google Meet's production system and is free. Making it the default with a short context instruction gets most of the gain from a few lines of code.
- Context mode stays as the option for videos where names and tone matter more than a second of lag.
- Below about 1.5 s, the remaining gains are in display: early provisional text that doesn't flicker.
- Zero lag needs a text track that is ahead of playback. Subtitle translation for recorded video is a separate mode.

No engine has published latency numbers for Vietnamese and English. Measurement comes first and sets the order of everything after the quick wins.

## Measured results, 2026-12-23

The benchmark ran with `npm run bench`. It streams in real time through the extension's own `TranslationController`, with a free-tier key, on 7 clips in 2 modes, at most 90 s per clip. Raw data is in `bench/results/`. Clip sources are in `bench/clips/SOURCES.md`.

The synthetic clips have 3.5 s gaps between sentences, so each translation can be matched to its sentence. They give the reliable numbers. On the continuous clips, the per-sentence numbers are unreliable. Translated text for one sentence spills into the next sentence's window, so those numbers read too low. Use the caption-gap column for those clips. The proxy lag, from source transcript to translation, is the number the popup shows. It leaves out transcription delay, so it reads about 1 s lower than the true lag.

| Clip | Live Translate, first word p50 / p90 | Context mode, first word p50 / p90 | Longest caption gap, Live Translate / Context mode |
|---|---|---|---|
| English speech, synthetic, with gaps | **1.44 s / 2.12 s** | 3.81 s / 4.62 s | 5.0 s / 7.2 s, the gaps are in the clip |
| Japanese speech, synthetic, with gaps | **2.15 s / 2.88 s** | 4.11 s / 5.15 s | 5.0 s / 7.4 s |
| English, continuous | 8 of 8 sentences | 8 of 8, but with merged and dropped clauses | **2.2 s** / 6.3 s |
| Japanese, continuous | 8 of 8 sentences | 6 of 8 sentences | **2.7 s** / 5.6 s |
| Japanese novel reading, real | Steady flow | In bursts, proxy p90 of 8.7 s | **1.9 s** / 13.0 s |
| Vietnamese lecture into English, real | Steady flow | In bursts | 19.8 s* / 11.6 s |
| Japanese song, real | Rough, phonetic transliteration | **No output at all** | 26.0 s / 90 s |

\* Probably pauses or chanting in the lecture itself. Not investigated.

**What the numbers show**

- Live Translate reaches the first word about 2 to 2.5 s sooner. On continuous speech, its longest caption gap is about 2 s, against 5.5 to 13 s for Context mode. These numbers support the switch of default.
- In Live Translate, Japanese trails English by about 0.7 s. Japanese puts the verb last, so the model waits for it. The client can't fix this.
- Context mode is also less accurate on continuous speech. It merged or dropped clauses ("Hành tây."), invented content ("cô Mayaya", "buổi livestream", "careous Oh, okay") and produced nothing for the song. The 300 ms silence setting doesn't help on speech without pauses.
- Live Translate sometimes drops the first words after a long silence. In the Japanese clip with gaps, sentence 2 lost "Hôm nay tôi sẽ giới thiệu". Watch for this on content with long pauses.
- The first connection takes 2.1 to 2.4 s, and later connections take 0.3 to 0.6 s. This affects start-up only.
- Songs give a rough idea of the lyrics at best. For music videos, the subtitle-track mode described above is the right fix.

**Next steps, given these results.** Almost all the remaining lag is inside the model, so client-side changes can save only tens of ms. Three options remain:

1. The subtitle-track mode for recorded video, with zero lag where subtitles exist.
2. Running this benchmark again after Google updates its models, with `npm run bench`, which takes about 9 minutes.
3. A faster first connection, by connecting when the popup opens. Google advises against idle pre-warmed connections, so this needs care.
