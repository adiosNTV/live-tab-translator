# Engine alternatives for low-latency live speech-to-translated-text captions (Vietnamese <-> English)

Research date: 2026-12-23. Vendor latency figures are vendor claims unless stated otherwise. About 17 tool calls were used. Several figures could not be checked against the live pricing pages; these are flagged.

## 1. End-to-end streaming speech translation APIs: latency, Vietnamese support, pricing and free tier

### Takeaway
Three end-to-end services both confirm Vietnamese and work from a browser with short-lived tokens: Soniox, OpenAI gpt-realtime-translate and Qwen LiveTranslate. Only Soniox is near-free (about $0.12-0.18/hr), but it no longer gives free API credits to new signups. OpenAI costs about $2/hr. A community app measured both at about 2 s. Qwen has a free preview, but its latency is about 3-4 s, which is too slow for the 1-2 s target. Speechmatics and Azure have free tiers, but their current Vietnamese translation support is unconfirmed. Deepgram and AssemblyAI only transcribe (no translation), and Gladia's Vietnamese translation target is unconfirmed.

### Comparison table

| Engine | Type | Latency (claimed / measured) | Vietnamese | Streaming translation | Browser / WebSocket auth | Free tier / price |
|---|---|---|---|---|---|---|
| **Soniox** (stt-rt-v5/v6) | E2E STT plus translation on the same WebSocket | Vendor: "sub-200ms" (STT); translation "before the sentence ends", no ms figure. Community app: about 2 s end to end | Yes, vi<->en, one-way and two-way modes | Yes, `one_way` / `two_way` | Yes, temporary API key (max 3600 s, can be single-use) passed in the WebSocket subprotocol | No free API credits for new signups since Oct 2025. Real-time $0.12/hr (STT); translation pages say ~$0.18/hr |
| **OpenAI gpt-realtime-translate** | E2E speech-to-speech plus text | No official ms figure; "keeps pace with conversation". Community app: about 2 s | Yes: input (70+ languages) and output (one of 13 targets) | Yes, `session.output_transcript.delta` | Browser: WebRTC with a short-lived client secret minted by a server. WebSocket is meant for backends | $0.034/min (about $2.04/hr), billed on audio duration. No free tier found |
| **Alibaba Qwen LiveTranslate Flash Realtime** (3 / 3.5 / 3.8) | E2E, WebSocket | Qwen3: about 3 s; Qwen3.5: 2.8 s (vendor, per-token speech-to-speech). Community app: about 4 s | Qwen3.5/3.8 list 60 languages. Vietnamese was not checked individually, but a community app uses it with vi/en | Yes | WebSocket with a DashScope key, Singapore region only (per community app) | Free preview, text only (per community app). Official free quota not checked |
| **Speechmatics** real-time translation | E2E | "<1 s" for real-time STT in general. No figure for translation or Vietnamese | Listed as a translation pair to/from English in a 2023 announcement. Not checked again for 2026 | Yes (unified translation API) | Not checked | Free tier: 2 concurrent real-time connections. Monthly hours and whether translation is metered not checked |
| **Azure Speech Translation** (continuous) | E2E | No figure found | Not confirmed in the sources retrieved | Yes, real-time, up to 2 text targets per audio hour | Not checked (the SDK normally uses an auth token) | Pricing page says 5 audio hours free per month for speech translation (Standard). Page was partly garbled |
| **Google Cloud STT v2 Chirp 3** plus Translation API | Cascaded (Google) | No figure found | vi-VN generally available for Chirp 3 (regional tables conflict) | STT streaming via StreamingRecognize; translation is a separate call | Needs a service account or OAuth. Not browser-friendly without a proxy | $300 general new-customer credit. A 60 min/month free STT tier was not confirmed |
| **Deepgram Nova-3** | STT only | Not checked for vi | Yes, `language=vi` (added in a Nova-3 expansion) | No translation | Yes: temporary JWT from `/auth/grant` (30 s TTL, needed only to connect), passed via subprotocol `['token', key]` | $200 signup credit (minutes covered vary by source) |
| **AssemblyAI Universal-Streaming** | STT only | Not checked | **Not confirmed**: the Nov 2025 multilingual streaming covered en/es/fr/de/it/pt only. The STT-3.7 Vietnamese page is unclear about streaming | No | Not checked | Not checked |
| **Gladia** real-time | STT plus live translation | Partials "<103 ms"; 273 ms median (vendor) | Vietnamese STT yes. Vietnamese as a translation target **not confirmed** (38 targets) | Yes | Not checked | Pricing pages conflict: 10 hr/month free vs €50 credit; $0.75/hr real-time translation |

### Cited findings
- Soniox Vietnamese translation pages claim "ultra-low latency" and translation "before the sentence ends", give no ms figure, and list one_way and two_way modes. They price async at $0.16/hr and real-time at $0.18/hr — [Soniox Vietnamese translation](https://soniox.com/speech-translation/vietnamese)
- A Soniox page claims "Sub-200ms real-time latency" for Vietnamese STT — [Soniox Vietnamese voice agents](https://soniox.com/speech-to-text/use-cases/voice-agents/vietnamese)
- Soniox pricing: real-time streaming $0.12/hr, async $0.10/hr — [Soniox pricing](https://soniox.com/pricing?utm_category=ai)
- Soniox stopped free credits for new API signups (Oct 2025) because of abuse. The consumer app has a separate free plan — [Soniox blog](https://soniox.com/blog/2025-10-27-free-credits-update-for-soniox-api); [Soniox app pricing](https://soniox.com/soniox-app/pricing)
- gpt-realtime-translate costs $0.034 per minute of audio, outputs audio and text, and returns transcript deltas while audio is still arriving — [OpenAI model page](https://developers.openai.com/api/docs/models/gpt-realtime-translate.md)
- Its 13 output languages include Vietnamese and English, and Vietnamese is among the 70+ input languages. Browser apps use WebRTC with a server-minted short-lived client secret; WebSocket is for backends. Text arrives via `session.output_transcript.delta` and the source transcript via `session.input_transcript.delta` (needs gpt-realtime-whisper). No latency figures are given — [OpenAI cookbook: realtime translation guide](https://developers.openai.com/cookbook/examples/voice_solutions/realtime_translation_guide)
- OpenAI launched it in May 2026 alongside gpt-realtime-2 — [TNW](https://thenextweb.com/news/openai-gpt-realtime-2-voice-models)
- Qwen3-LiveTranslate-Flash-Realtime: about 3 s latency and 18 input languages. Qwen3.5: 2.8 s and 60 languages (29 with audio output). Qwen3.8 is the newest — [Alibaba docs](https://www.alibabacloud.com/help/en/model-studio/qwen3-5-livetranslate-flash-realtime); [MarkTechPost](https://www.marktechpost.com/2026/05/20/alibaba-qwen-team-introduces-qwen3-5-livetranslate-flash-real-time-multimodal-interpretation-across-60-languages-at-2-8-second-latency/); [Qwen3.8 blog](https://www.alibabacloud.com/blog/qwen3-8-livetranslate-names-the-speaker--carries-the-meaning-_603581). Alibaba pages conflict on the original model's language count (18 vs 19).
- Speechmatics real-time translation includes to/from English pairs, including Vietnamese (2023) — [Speechmatics announcement](https://www.speechmatics.com/company/articles-and-news/speechmatics-to-launch-pioneering-real-time-speech-translation-capabilities). Real-time STT is "<1 second latency", and the free tier gives 2 concurrent real-time connections — [Speechmatics real-time](https://www.speechmatics.com/product/real-time)
- Azure Speech Translation: 5 audio hours free per month (Standard). Real-time translation is billed per audio hour and includes up to 2 text target languages — [Azure Speech pricing](https://azure.microsoft.com/en-us/pricing/details/speech/)
- Chirp 3 lists vi-VN as GA and supports V2 StreamingRecognize. Regional availability tables conflict. Google offers $300 in new-customer credits — [Chirp 3 docs](https://docs.cloud.google.com/speech-to-text/docs/models/chirp-3?authuser=4); [Google Speech](https://cloud.google.com/speech?hl=bg)
- Deepgram supports Vietnamese via `language=vi`, real-time or prerecorded — [Deepgram Vietnamese](https://deepgram.com/product/speech-to-text/vietnamese); [Nova-3 expansion](https://deepgram.com/blog/deepgram-expands-nova-3-with-11-new-languages-across-europe-and-asia)
- AssemblyAI multilingual Universal-Streaming (Nov 2025) covers 6 languages, without Vietnamese — [AssemblyAI blog](https://www.assemblyai.com/blog/introducing-multilingual-universal-streaming); Vietnamese page — [AssemblyAI Vietnamese](https://www.assemblyai.com/languages/vietnamese)
- Gladia: partials in under 103 ms, live translation into 38 targets, and inconsistent free-tier and pricing info — [Gladia real-time](https://www.gladia.io/product/speech-to-text-api/real-time); [Gladia translation](https://www.gladia.io/product/audio-intelligence/speech-to-text-translation); [Gladia Vietnamese](https://www.gladia.io/product/languages/vietnamese)

### Inferences
- For vi<->en captions, the realistic drop-in alternatives to Gemini Live are **Soniox** (cheapest paid option, about $0.12-0.18/hr, at roughly 2 s), **OpenAI gpt-realtime-translate** (about 17x the price, at roughly 2 s) and **Qwen LiveTranslate** (free preview, but about 3-4 s).
- None of the end-to-end options with confirmed Vietnamese is truly free on an ongoing basis, apart from the Qwen preview and possibly Azure's 5 hr/month. Gemini Live's free tier is still the only free option at under 2 s that we know of. Soniox at about $0.15/hr costs under $5 for 30 hours of watching, which counts as near-free.

### Gaps
- None of the vendors gives an official first-partial or final latency for **translation** in ms. Only STT figures, or the community app's rough "~2 s" figures, exist.
- Azure: Vietnamese translation support, the browser token flow and latency were not confirmed in the sources retrieved.
- Speechmatics: current (2026) Vietnamese translation support and free monthly minutes not confirmed.
- Qwen: whether Vietnamese is in the 60-language list and the official free quota were not confirmed.
- Gemini Live's own current latency and free limits were out of scope and not checked again.

## 2. Cascaded pipeline: streaming STT plus fast text translation

### Takeaway
A cascade is fastest when final STT segments (or punctuated, stable partials) are translated by a fast LLM or MT API. Translating every partial runs into free-tier RPM limits. Groq's free tier is about 30 RPM per model, and Gemini Flash-Lite's free tier was 15 RPM historically. Partials typically arrive several times per second, so free tiers only work for debounced, segment-level translation (about 0.5-1 requests/s).

### Cited findings
- On Artificial Analysis's streaming STT benchmark, time to final transcript after end of speech is about 0.1-0.2 s for leaders: Cartesia Ink-2 0.21 s, ElevenLabs Scribe v2 Realtime 0.14 s (final) and 0.13 s (first partial). Deepgram is named Pareto-optimal — [Artificial Analysis AA-WER Streaming](https://artificialanalysis.ai/articles/new-streaming-speech-to-text-benchmark-aa-wer-streaming); [AlphaSignal summary](https://alphasignal.ai/news/artificial-analysis-aa-wer-streaming-benchmark-reveals-no-voice-ai-model-wins.md). The benchmark is English-centric (AgentTalk, VoxPopuli, Earnings22), so Vietnamese latency is not measured.
- Groq free tier: 30 RPM and 14,400 RPD for llama-3.1-8b-instant (community/aggregators), but another page says 1,000 RPD. A Dec 2026 blog claims Llama 3.1 8B was removed from the free tier on 2026-08-16. The figures conflict, and Groq says to check the console's limits page — [Groq rate limits](https://console.groq.com/docs/rate-limits); [Groq community](https://community.groq.com/t/what-are-the-rate-limits-for-the-groq-api-for-the-free-and-dev-tier-plans/42); [Activepieces](https://www.activepieces.com/blog/groq-free-tier-daily-request-limits-2026-guide)
- Gemini 2.5 Flash-Lite (preview 06-17) free tier was historically 15 RPM, 250k TPM and 1,000 RPD. Current values are only shown in AI Studio — [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits); [forum](https://discuss.ai.google.dev/t/does-gemini-2-5-flash-lite-preview-06-17-have-unlimited-rpd/92421)
- A TTFT-first latency benchmark of inference APIs for voice agents exists (Aug 2026) and is relevant to choosing a translation LLM, but its numbers were not retrieved — [MarkTechPost](https://www.marktechpost.com/2026/08/30/lowest-latency-inference-apis-for-voice-and-realtime-agents-a-time-to-first-token-ttft-first-benchmark/)

### Inferences
- Expected cascade latency is about 0.15-0.5 s (STT final after a pause), plus 0.2-0.5 s (LLM TTFT and a short translation on Groq, Cerebras or Flash-Lite), plus network. In theory that is about 0.5-1.2 s after each segment ends, which can beat the end-to-end engines. The cost is translating per segment rather than continuously, and segments only end at pauses, so long sentences delay the caption. This is an estimate, not a measurement.
- Viable free cascade: **Deepgram Nova-3 `vi`/`en` streaming** (the $200 credit covers a long time for personal use), then a **Gemini Flash-Lite or Groq** translation per final segment, debounced to stay under 15-30 RPM. Translating every partial at 3-5 Hz would need 180-300 RPM, which is beyond free tiers.
- Soniox already does this cascade internally and returns translated tokens on the same socket, which removes the RPM problem for about $0.15/hr.

### Gaps
- Current Cerebras free-tier RPM, Google Translate API and DeepL free quotas and latency were not checked (out of tool budget). Commonly cited figures (DeepL Free 500k chars/month, Google Translate 500k chars/month free) are **unverified here**.
- No independent Vietnamese streaming STT latency benchmark was found.

## 3. Independent latency benchmarks (2025-2026)

### Takeaway
The main independent source is Artificial Analysis AA-WER Streaming (June 2026), which covers STT only and is English-centric. I found no independent benchmark of streaming **speech translation** latency. The only cross-engine translation figures come from one open-source app author's rough approximations.

### Cited findings
- AA-WER Streaming measures time from VAD end of speech to the first final transcript, and to the first partial. It covers 25 models; leaders are listed in section 2 — [Artificial Analysis methodology](https://artificialanalysis.ai/speech-to-text/methodology); [leaderboard](https://artificialanalysis.ai/speech-to-text/streaming)
- phuc-nt/my-translator (Tauri app, 16 kHz PCM): Soniox about 2 s and about $0.12/hr; OpenAI Realtime translate about 2 s and about $4/hr with voice; Qwen LiveTranslate Flash about 4 s, free preview, text only, Singapore-region key; local Whisper plus Gemma about 10 s. It connects directly to the providers with user-supplied keys and no relay server — [GitHub: phuc-nt/my-translator](https://github.com/phuc-nt/my-translator)
- Soniox's comparison pages claim better Vietnamese WER than AssemblyAI and Speechmatics. This is competitor marketing — [Soniox vs Speechmatics (vi)](https://soniox.com/compare-stt/soniox-vs-speechmatics/vietnamese); [Soniox vs AssemblyAI (vi)](https://soniox.com/compare-stt/soniox-vs-assemblyai/vietnamese)

### Inferences
- my-translator's figures are the most relevant real-world data point: the same input format (16 kHz PCM), Vietnamese target and direct connection. They put Soniox and OpenAI on par at about 2 s, at the edge of the 1-2 s target.
- The ~$4/hr OpenAI figure from my-translator conflicts with the official $0.034/min (about $2.04/hr). It may include TTS or be based on older token pricing, so flag it as stale.

### Gaps
- No independent measurement of Gemini Live vs Soniox vs OpenAI translation latency for vi<->en.

## 4. Browser extension usability (direct WebSocket with API key or temporary token)

### Takeaway
All the leading options can be called from an extension. Soniox and Deepgram accept short-lived tokens in the WebSocket subprotocol, and OpenAI uses WebRTC with an ephemeral client secret. For a personal extension, the long-lived key can be stored in the extension (accepted risk) or used to mint temporary keys from the service worker. Google Cloud STT needs a proxy or OAuth.

### Cited findings
- Soniox: temporary API keys exist for browser WebSocket use. They are minted via `POST /v1/auth/temporary-api-key`, last up to 3600 s, can be single-use, and are passed as `new WebSocket(url, ['soniox-api-key', key])` (per the docs, as summarised in search results). A Web SDK exists (`@soniox/speech-to-text-web`) — [Soniox temporary API keys](https://soniox.com/docs/guides/temporary-api-keys); [Soniox WebSocket auth](https://soniox.com/docs/guides/websocket-authentication); [Web SDK](https://soniox.com/docs/sdk/web-SDK)
- Deepgram: a temporary JWT from `/auth/grant` with a 30 s TTL is only needed at connect time, and the browser passes it via subprotocol `['token', key]` — [Deepgram token-based auth](https://developers.deepgram.com/docs/token-based-authentication); [Deepgram dev.to](https://dev.to/deepgram/browser-live-transcription-protecting-your-api-key-5891)
- OpenAI gpt-realtime-translate: browser via WebRTC to `/v1/realtime/translations/calls` with a server-minted short-lived client secret — [OpenAI cookbook](https://developers.openai.com/cookbook/examples/voice_solutions/realtime_translation_guide)
- Qwen LiveTranslate: WebSocket API — [Alibaba docs](https://www.alibabacloud.com/help/en/model-studio/qwen3-5-livetranslate-flash-realtime); keys are Singapore-region only — [my-translator](https://github.com/phuc-nt/my-translator)

### Inferences
- In an MV3 extension, the offscreen document or service worker can hold the user's own key and mint Soniox or Deepgram temporary keys itself, with no backend. Because the extension is personal, a "server" is not strictly needed.
- OpenAI's WebRTC path suits an offscreen document. Feeding tab-capture audio in as a MediaStream track avoids manual PCM framing.

### Gaps
- Azure Speech JS SDK token flow and Speechmatics browser JWT were not checked.

## Recommendation shortlist (from the findings above)
1. **Soniox real-time translation**: best price-to-latency for vi<->en (about $0.12-0.18/hr, about 2 s, native one-way and two-way, temporary keys in the browser). Needs a small prepaid balance because free credits ended.
2. **Keep Gemini Live (free)**: still the only option with confirmed free use that we know of. Use Soniox or a cascade as a fallback.
3. **Free cascade**: Deepgram Nova-3 (`vi` or `en`, $200 credit) plus Gemini Flash-Lite or Groq translating each final segment, debounced under free RPM. In theory this could reach about 1 s after each pause, but it is unmeasured and the free-tier limits are unstable (the Groq model may have been removed).
4. **OpenAI gpt-realtime-translate**: high quality with Vietnamese confirmed, at about 2 s, but about $2/hr and no free tier.
5. **Qwen LiveTranslate (free preview)**: free but about 3-4 s, outside the target. Only a backup.
- Not recommended for vi captions: AssemblyAI (Vietnamese streaming unconfirmed), Gladia (Vietnamese translation target unconfirmed), Google Cloud Chirp (no browser-friendly auth).
