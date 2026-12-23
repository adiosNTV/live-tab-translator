# Simultaneous (Streaming) Speech Translation and Live Translated Captions: Techniques and Production Latency

Scope: algorithmic strategies to cut speech-to-translated-caption lag, their trade-offs, production system architectures and lag, SOTA streaming model latency (2023–2026), and caption display guidance. Context: browser extension, LLM-based live speech model in the cloud, Vietnamese <-> English, target lag 1–2 s, current bottleneck is waiting for end-of-turn.

Metric glossary (used throughout):
- **AL (Average Lagging)**: on average, how far (in seconds of source audio, or source words) the output lags behind an ideal translator that keeps pace with the speaker. **LAAL** (length-adaptive AL) corrects AL for over-long outputs. **StreamLAAL** is LAAL computed on long-form unsegmented audio.
- **End Offset / Ending Offset**: time between the end of the source speech and the end of the output.
- **Erasure**: words deleted from the end of the displayed text and replaced, per word of final output. This is the "flicker" metric for re-translation systems.

## 1. Simultaneous translation policies: wait-k, local agreement, re-translation, monotonic attention

### Takeaway
There are four policy families. **Fixed policies** (wait-k) stay a fixed k words behind the speaker. **Adaptive learned policies** (monotonic attention: MILk, MMA, EMMA) learn when to wait. **Agreement policies** (LocalAgreement-n) commit only the text that consecutive hypotheses agree on. **Re-translation** translates the whole growing prefix again on each update and revises what is shown. Only agreement and re-translation can wrap a black-box cloud model without retraining it, so they are the realistic client-side options. SOTA speech systems reach about 1.7–3 s AL/LAAL; Whisper-Streaming with LocalAgreement-2 reaches about 3.3 s for ASR alone.

### Cited Findings
- **Wait-k** (Ma et al., STACL): the decoder is trained to emit each target word from a source prefix, staying k words behind the input. It reads k source tokens, then alternates one read and one write. — [Ma et al., arXiv 1810.08398](https://arxiv.org/pdf/1810.08398v1.pdf)
- Word-order divergence is the core problem for fixed policies. SOV-to-SVO translation (Japanese, Korean, German subordinate clauses to English) forces a wait for the sentence-final verb. Proposed fixes include reordering-aware training, anticipation, and reordering the training corpus to match target word order. — [Wait-info, arXiv 2210.11220](https://arxiv.org/pdf/2210.11220); [Glancing Future, arXiv 2309.06179](https://arxiv.org/pdf/2309.06179); [Dual-Stream 2D Grid Attention, arXiv 2609.34902](https://arxiv.org/pdf/2609.34902)
- **Monotonic attention**: MMA ([arXiv 1909.12406](https://arxiv.org/pdf/1909.12406)) and its successor EMMA (Meta, 2023) give each attention head its own read/write policy. EMMA fixes the numerical instability and bias of earlier closed-form alignment estimates, and is fine-tuned from an offline model. — [EMMA, arXiv 2312.04515](https://arxiv.org/pdf/2312.04515)
- EMMA (SeamlessM4T-EMMA, multilingual) reports **26.4 BLEU at AL 1.88 s**, against 28.8 BLEU for the offline SeamlessM4T. That is a quality cost of about 2.4 BLEU at under 2 s lag. EMMA beats wait-k at every latency level in both directions. — [EMMA, arXiv 2312.04515](https://arxiv.org/pdf/2312.04515)
- EMMA is the policy inside **SeamlessStreaming**. The Seamless paper reports AL and LAAL on SentencePiece tokens for FLEURS speech-to-text at decision thresholds 0.4–0.7. Extracted values were partly unreadable: about 1.6–1.8 in one latency column and 2.1–2.4 in another. — [Seamless, arXiv 2312.05187](https://arxiv.org/pdf/2312.05187)
- **LocalAgreement-n** (Whisper-Streaming): the audio buffer is re-transcribed on every new chunk, and the longest common prefix of the last n hypotheses is committed. In the CUNI-KIT comparison with hold-n and wait-k at several chunk sizes, LocalAgreement-2 was the most effective policy. — [Macháček et al., arXiv 2307.14743](https://arxiv.org/html/2307.14743)
- Whisper-Streaming reaches **3.3 s average latency** for English ASR on the ESIC European Parliament test set, on an NVIDIA A40. — [arXiv 2307.14743](https://arxiv.org/pdf/2307.14743v2.pdf)
- The Whisper-Streaming README says the latency comes only from the model being unable to confirm output (language ambiguity), not from slow hardware. It also says WhisperStreaming is "becoming outdated" in 2025 and is being replaced by SimulStreaming. — [ufal/whisper_streaming](https://github.com/ufal/whisper_streaming)
- **LLM-based policies at IWSLT 2025**:
  - CMU (Qwen2.5-7B-Instruct on InfiniSST) reported theoretical latencies of **2.2 s and 1.7 s** for its two language pairs. — [CMU IWSLT 2025, arXiv 2506.13143](https://arxiv.org/html/2506.13143v1)
  - MLLP-VRAIN (a modular cascade) reported **31.96 BLEU at StreamLAAL 2.94 s** on ACL 60/60. — [arXiv 2506.18828](https://arxiv.org/html/2506.18828v1)
  - NAIST (Whisper encoder + Qwen) used a local-agreement policy. — [ACL Anthology 2025.iwslt-1.39](https://preview.aclanthology.org/landing_page/2025.iwslt-1.39.pdf)
- **SASST** (syntax-aware chunking + frozen Whisper encoder + decoder-only LLM) reports BLEU at StreamLAAL points from about **1.8 to 4.0 s** on CoVoST2 En→De/Zh/Ja. — [arXiv 2508.07781](https://arxiv.org/html/2508.07781v1)
- **SimulS2S-LLM** trains a speech LLM offline and applies a test-time wait-k policy. At similar latency it scores about 3 ASR-BLEU above prior methods, and up to 4 points above StreamSpeech. — [arXiv 2504.15509](https://arxiv.org/html/2504.15509v1); [ACL 2025](https://aclanthology.org/2025.acl-long.817)
- A 2026 training-free policy (DOA, Papi and Bentivogli) uses decoder attention in off-the-shelf multimodal LLMs (Phi4-Multimodal, Qwen3-Omni) for long-form streaming, with quality reported close to offline decoding. — [arXiv 2605.31432](https://arxiv.org/pdf/2605.31432)

### Inferences
- With a cloud API where the client cannot change decoding, the practical policies are (a) re-translation of a growing window with client-side stabilization, and (b) LocalAgreement-style commit over repeated calls. Wait-k and monotonic attention need model training or token-level decoder control.
- A test-time wait-k (as SimulS2S-LLM does) is possible only if the API lets you prefill or force the already-committed target prefix and decode a few tokens at a time.
- The SOTA figures suggest a 1–2 s target is at the aggressive edge: research systems sit around 1.7–3 s AL. About 1.5–2.5 s average lag with occasional revisions is a realistic aim.

### Gaps
- No clean wait-k AL-vs-BLEU table was retrieved (the original STACL paper has one). The Seamless streaming AL/End-Offset values could not be cleanly extracted.
- Latency metrics differ across papers (AL vs LAAL vs StreamLAAL vs "theoretical"), so the numbers are not strictly comparable.

## 2. Re-translation ("retranslate and revise") for captions: provisional output with minimal flicker

### Takeaway
Google's re-translation work (Arivazhagan et al., 2020; used in Google Translate's Transcribe mode) shows provisional translations immediately and re-translates the full prefix on each update. Two fixes cut flicker to near zero at almost no quality cost: **biasing** new output toward what is already shown, and **masking** the last k words of the provisional translation. Erasure fell from 2.1 to 0.1 for a 0.2 BLEU loss. Re-translation with stabilization beat streaming models (wait-k, MILk) on the BLEU-lag trade-off.

### Cited Findings
- Re-translation translates the source from scratch every time it grows, so earlier output can be revised. Instability is measured as erasure: tokens deleted from the end of the previous output to produce the next. Normalized Erasure (NE) is total erasure divided by final output length. — [Arivazhagan et al. 2019, arXiv 1912.03393](https://arxiv.org/pdf/1912.03393v2.pdf); [arXiv 2004.03643](https://arxiv.org/pdf/2004.03643v3.pdf)
- IWSLT 2018 En-De (TED talks) results:

  | System | BLEU | Lag | Erasure |
  |---|---|---|---|
  | Re-translation | 20.4 | 4.1 s | 2.1 |
  | Re-translation + stabilization | 20.2 | 4.1 s | 0.1 |

  — [Google Research blog](https://research.google/blog/stabilizing-live-speech-translation-in-google-translate/)
- On WMT14 En-De, stabilized re-translation kept erasure under 2 words per 10 generated and gave better BLEU-lag trade-offs than the streaming models MILk and wait-k. — [Google Research blog](https://research.google/blog/stabilizing-live-speech-translation-in-google-translate/)
- **Masking** truncates some number of words from the end of the provisional translation until the end of the source sentence is seen. **Biasing** pushes decoding toward text the user has already seen, which stops back-and-forth flips between equally good translations. High bias with too little masking can hurt quality. Google says: "At the cost of a small delay, the translation now rarely needs to be corrected." — [Google Research blog](https://research.google/blog/stabilizing-live-speech-translation-in-google-translate/)
- Streaming (append-only) models can reach zero erasure, but only by giving up BLEU and lag. Combining biasing with masking "virtually eliminat[es] erasure" while keeping high quality and low latency. — [Arivazhagan et al. 2020, arXiv 2004.03643](https://arxiv.org/abs/2004.03643v2); [IWSLT 2020](https://aclanthology.org/2020.iwslt-1.27)
- Sliding-window re-translation for unsegmented input trades flicker against latency by masking the last k words. — [Sen et al. 2022, arXiv 2210.09754](https://ar5iv.labs.arxiv.org/html/2210.09754)
- 2025 work proposes biased draft verification to reduce perceptible flicker in re-translation-based SimulMT. — [arXiv 2509.21740](https://arxiv.org/pdf/2509.21740v2)
- Microsoft Research identifies flickering partial results as an open stability problem in streaming translation and proposes a revision-controllable approach. — [Microsoft Research](https://www.microsoft.com/en-us/research/wp-json/wp/v2/msr-research-item/997071)
- Amazon Transcribe's partial-result stabilization (an ASR analogue) lets only the last few words of a partial result change, trading some accuracy for faster stable output. — [AWS docs](https://docs.aws.amazon.com/transcribe/latest/dg/streaming-partial-results.html)
- Caption churn is measurable in products. A DeepL-commissioned Slator evaluation found DeepL Voice cut caption churn by 37.6% vs Microsoft Teams and 54.7% vs Zoom. This is vendor-commissioned, so treat it with caution. — [DeepL blog](https://www.deepl.com/en/blog/deepl-voice-slator-caption-churn); [Slator report PDF](https://www.deepl.com/files/Slator_-_Language_Quality_Assessment_of_AI_Translated_Captions__1_.pdf)

### Inferences
- This maps directly onto an LLM API. Every N ms (or on each new ASR partial), send the current sentence's source text plus the previously displayed translation, with an instruction to keep that prefix unless it is wrong. That is prompt-level biasing.
- On the client, render the translation with the last k words masked (k ≈ 1–3), or shown greyed out, until the source clause or sentence ends. That is masking.
- Committing only the longest common prefix of the last two translations (LocalAgreement-2 applied to the translation output) is a cheap, model-agnostic way to achieve near-zero erasure.
- These three techniques together reproduce the Google recipe without model changes.
- Each update costs an API call. Throttling, for example re-translating at most every 300–700 ms or on each new ASR word group, controls cost.

### Gaps
- Google did not publish a specific mask k or bias weight for production. Tuning must be empirical.

## 3. Segmentation: punctuation/clause chunking, max-duration cutoffs, prosodic pauses

### Takeaway
Waiting for end-of-turn is the worst-case segmentation. Production and research systems either stream on fixed-duration audio chunks with a policy on top, or cut at syntactic/clause boundaries plus a hard maximum duration. Smaller chunks mean less lag but less context and more revisions or errors. Longer lookahead raises BLEU. About a 2 s lookahead is the common production sweet spot.

### Cited Findings
- Google's end-to-end streaming S2ST uses a fixed lookahead of **2 s** ("a standard 2-second delay is typically used"). The streaming encoder summarizes the preceding 10 s of audio, and output is produced per 100 ms chunk. Longer lookahead improves BLEU but hurts real-time experience, and lookahead can be tuned per target language. Earlier cascaded systems had **4–5 s** delay. — [Google Research blog: real-time S2ST](https://research.google/blog/real-time-speech-to-speech-translation/)
- In the Google Meet team's experiments, faster than 2–3 s was hard to follow and slower disrupted conversation. The old cascade (ASR → MT → TTS, segment by segment) took **10–20 s**. — [Google blog: How AI made Meet's language translation possible](https://blog.google/products/workspace/google-meet-langauge-translation-ai/)
- In Whisper-Streaming, chunk size (the update interval) is the main tunable. LocalAgreement-2 was best among policies at multiple chunk sizes, and the audio buffer is trimmed at confirmed sentence/segment boundaries to bound compute. — [arXiv 2307.14743](https://arxiv.org/html/2307.14743)
- SASST uses syntax-aware chunking: source is cut at syntactic units before LLM translation, sweeping StreamLAAL from about 1.8 to 4.0 s. — [arXiv 2508.07781](https://arxiv.org/html/2508.07781v1)
- Sliding-window approaches handle unsegmented long-form input without explicit sentence segmentation. — [arXiv 2210.09754](https://ar5iv.labs.arxiv.org/html/2210.09754)
- Hibiki's ablation: a constant 10 s lag gave LAAL 9.02 s, while word-level contextual alignment (wait only as long as each target word actually needs) gave 5.6 s at better quality. — [Hibiki, arXiv 2502.03382](https://arxiv.org/html/2502.03382v1)
- Turn detection vs streaming latency is a known STT trade-off: end-of-turn models add delay in exchange for finality. — [AssemblyAI blog](https://www.assemblyai.com/blog/streaming-stt-latency-vs-turn-detection)

### Inferences
- For the extension, combine three triggers instead of waiting for end-of-turn:
  1. Run a provisional re-translation every 0.5–1 s, or every few new source words.
  2. Commit at clause or punctuation boundaries from the ASR partials, or at short pauses (VAD silence of about 200–400 ms).
  3. Force a commit after a maximum duration (about 4–6 s, or N words) so continuous speech never blocks.
- Vietnamese and English are both SVO, so the main reordering is local: Vietnamese modifiers follow the noun ("nhà lớn" = "big house"), and classifiers and aspect particles differ. A word-level lag of about 2–4 words (wait-k-like) should cover most reordering. Masking the last 1–3 words of the provisional translation fits this well.
- This is linguistic reasoning, not a sourced measurement; see Gaps.

### Gaps
- No paper was found that measures Vietnamese<->English simultaneous translation latency or reordering. Vietnamese appears in the literature mainly as an IWSLT15 En→Vi target for wait-k variants.
- No source quantified optimal VAD pause thresholds for translation segmentation.

## 4. How production products do it

### Takeaway
Production systems moved from cascaded, segment-by-segment pipelines (10–20 s, later 4–5 s) to end-to-end streaming models with a fixed lookahead of about 2–3 s. Google Meet reportedly went below 2 s to translation start in December 2026. Caption products (Teams, Zoom, Chrome) show interim, revisable text, but none publish latency figures.

### Cited Findings
- **Google Meet speech translation**:
  - Old pipeline: 10–20 s. Launched in 2025 with an end-to-end model targeting a 2–3 s window. — [Google blog](https://blog.google/products/workspace/google-meet-langauge-translation-ai/)
  - The underlying research model uses a 2 s fixed delay, plus inference time. — [Google Research](https://research.google/blog/real-time-speech-to-speech-translation/)
  - A December 2026 update moves Meet to "Gemini 4 Live Translate", reportedly cutting time-to-translation-start to **under 2 s, from over 3 s**. Only secondary coverage was verified. — [Google Workspace Updates (Dec 3, 2026)](https://workspaceupdates.googleblog.com/2026/12/faster-more-accurate-real-time-speech-translation-in-Google-Meet-with-Gemini-4-Live-Translate.html?m=1); [Digital Trends](https://digitaltrends.com/computing/gemini-4-live-translate-cuts-the-awkward-lag-from-translated-google-meet-calls)
  - Google's help center says real-time translations have more errors than translations of recordings or text. — [Google Meet Help](https://support.google.com/meet/answer/16221730)
  - Translation is mostly literal. Close language pairs (Es/It/Pt/Fr) were easier than structurally different ones such as German. — [Google blog](https://blog.google/products/workspace/google-meet-langauge-translation-ai/)
- **Google Translate (Transcribe mode)**: re-translation with biasing and masking, as in section 2. — [Google Research](https://research.google/blog/stabilizing-live-speech-translation-in-google-translate/)
- **Microsoft Teams live translated captions**: use Microsoft Speech Translation (Azure) and support 40 spoken languages. They require Teams Premium or Microsoft 365 Copilot on the organizer, and the spoken language must be set correctly. — [Microsoft Translator blog](https://microsoft.com/en-us/translator/blog/2022/10/13/announcing-live-translation-for-captions-in-microsoft-teams); [Teams support](https://support.microsoft.com/office/use-live-captions-in-microsoft-teams-meetings-4be2d304-f675-4b57-8347-cbd000a21260)
- **Azure Speech Translation**: returns interim (intermediate) transcriptions and translations as speech is detected; intermediate translations are produced from intermediate recognition results, so they are revisable. — [Azure docs](https://learn.microsoft.com/en-us/azure/ai-services/speech-service/speech-translation)
  - User Q&A threads complain about latency, but Microsoft publishes no official figure. — [MS Q&A](https://learn.microsoft.com/en-us/answers/questions/1167370/speech-to-speech-translation-latency-influencing-f)
  - Azure "Post-Stream Refinement" keeps partial-result latency unchanged and refines only finals, for transcription. — [Microsoft Tech Community](https://techcommunity.microsoft.com/blog/azure-ai-foundry-blog/post-stream-refinement-is-now-generally-available-in-microsoft-foundry/4540174)
- **Zoom translated captions**: a paid add-on that follows the host's settings. No latency figure is published. — [tech.co](https://tech.co/news/zoom-translated-captions-paid-add-on)
- **Chrome Live Caption / Live Translate**: audio and captions are processed locally, but the same page says captions can be sent to Google for automatic translation, so translation may run in the cloud. It uses more power, and no latency figures are published. — [Chrome Help](https://support.google.com/chrome/answer/10538231?hl=en)
  - Chrome's built-in Translator API (Chrome 138+, desktop) translates on-device in real time, with no published latency. — [Chrome for Developers](https://developer.chrome.com/docs/ai/translate-on-device?hl=en)
- **Apple Live Translation (AirPods/iOS 26)**:
  - Which? found it generally accurate with grammatical slips, delivered "in real time" alongside the speaker's voice. — [Which?](https://www.which.co.uk/news/article/we-tested-apples-live-translation-feature-does-it-really-work-aClEt6o0zOut)
  - A TechRadar reviewer found that a similar feature "couldn't keep up". — [TechRadar](https://www.techradar.com/audio/i-used-a-live-translation-feature-like-airpods-pro-3s-for-earbuds-and-im-not-convinced-its-what-we-need)
  - Apple has provided APIs so third parties (Zoom, Teams) can add it. — [Macworld](https://www.macworld.com/article/3012435/airpods-live-translation-english-german-iphone-testing.html)
  - No reliable measured latency was found. A low-quality site claimed 0.8–1.4 s, with internal inconsistencies, so it is excluded.
- **YouTube auto-translated captions**: no source found in this pass on live auto-translate lag or architecture.

### Inferences
- The industry consensus target is about 2 s (Google research), with 2–3 s judged comfortable for following speech (Meet team), and the best 2026 production reportedly under 2 s to start.
- The user's 1–2 s target matches the current best production systems. It is achievable for provisional captions; stable or committed text will usually trail by 2–3 s.

### Gaps
- No official measured latency for Teams, Zoom, Chrome Live Translate, YouTube, or Apple Live Translation.
- The Gemini 4 Live Translate "<2 s" figure was confirmed only via secondary coverage.

## 5. Measured lag of SOTA streaming models (2024–2026) vs human interpreters

### Takeaway
SOTA simultaneous systems sit at about 1.4–3 s End Offset and 2.8–5.6 s LAAL for speech output, and about 1.7–3 s for text-output LLM systems. Hibiki gets better quality and naturalness than SeamlessStreaming but lags 1–1.4 s more. Professional interpreters still score higher on quality.

### Cited Findings
- **Hibiki (Kyutai, ICML 2025)**, Fr→En speech-to-speech vs Seamless:

  | Test set | Model | ASR-BLEU | End Offset | LAAL |
  |---|---|---|---|---|
  | Short-form (CVSS-C) | Seamless | ≈37 | 1.4 s | 2.8 s |
  | Short-form (CVSS-C) | Hibiki | ≈35.5–38 | 2.8 s | 3.8 s |
  | Long-form (Audio-NTREX) | Seamless | ≈24–25 | 1.6 s | 4.2 s |
  | Long-form (Audio-NTREX) | Hibiki | ≈26–27 | 2.8 s | 5.6 s |

  The table extraction was garbled; the paper describes Hibiki as about 1 s more lag on short-form and 1.4 s more on long-form. — [Hibiki, arXiv 2502.03382](https://arxiv.org/html/2502.03382v1); [ICML 2025](https://proceedings.mlr.press/v267/labiausse25a.html)
- Human evaluation (MOS 1–5, quality / naturalness): professional interpreters 4.18 / 4.12, Hibiki 3.78 / 3.73, Seamless 2.22 / 2.18. — [arXiv 2502.03382](https://arxiv.org/html/2502.03382v1)
- How Hibiki keeps lag low:
  - Contextual alignment: per-word alignment via MADLAD-3B log-likelihood gain, with silences inserted into the target.
  - An alignment-aware TTS that speeds up when lag exceeds 1–2 s.
  - Fixed-rate sampling with no explicit read/write policy.

  Its latency "is fully determined by the silence patterns in the training data". — [arXiv 2502.03382](https://arxiv.org/html/2502.03382v1); [ICML 2026 slides](https://icml.cc/media/icml-2026/Slides/66094.pdf)
- **Hibiki-Zero (Feb 2026)**: trained without aligned data, with RL to reduce latency. It is reported to beat prior SOTA on quality, latency, speaker similarity and naturalness for multilingual→English. Exact figures were not retrieved. — [arXiv 2602.11072](https://arxiv.org/html/2602.11072)
- **SeamlessStreaming/EMMA**: AL of about 1.9 s at 26.4 BLEU (text output, multilingual). — [arXiv 2312.04515](https://arxiv.org/pdf/2312.04515)
- **StreamSpeech (ACL 2024)**: a unified simultaneous ASR + translation + TTS model, used as the main baseline that SimulS2S-LLM beats by up to 4 ASR-BLEU at comparable latency. — [StreamSpeech site](https://ictnlp.github.io/StreamSpeech-site); [arXiv 2504.15509](https://arxiv.org/html/2504.15509v1)
- **LLM-based speech-to-text**: CMU IWSLT 2025 at 1.7–2.2 s theoretical latency ([arXiv 2506.13143](https://arxiv.org/html/2506.13143v1)); MLLP-VRAIN at StreamLAAL 2.94 s ([arXiv 2506.18828](https://arxiv.org/html/2506.18828v1)).
- **Google end-to-end S2ST**: 2 s fixed delay plus inference, vs 4–5 s for earlier cascades. — [Google Research](https://research.google/blog/real-time-speech-to-speech-translation/)

### Inferences
- About 2 s average lag is the practical floor for good-quality committed translation today. Sub-1.5 s generally needs either provisional (revisable) output or an accepted quality drop of about 2–3 BLEU (EMMA: 28.8 → 26.4 at AL 1.9 s).

### Gaps
- No human-interpreter ear-voice-span numbers were retrieved in this pass. Commonly cited figures of about 2–5 s exist in interpreting literature, but were not verified here.
- The exact Hibiki-Zero and SeamlessStreaming End Offset numbers were not cleanly extracted.

## 6. Practical caption display guidance

### Takeaway
Show provisional text early, but keep the unstable tail visually distinct (masked or greyed) and only rewrite the last few words. Respect reading-speed limits: about 15–20 characters per second, no more than 180 wpm, at most 2 lines of about 32–45 characters each. Flicker (churn) is a measurable quality problem that users and evaluators penalize.

### Cited Findings
- Reading speed:
  - Netflix benchmarks about 20 cps for adult content, with spaces and punctuation counted. — [Netflix Backlot](https://backlothelp.netflix.com/hc/en-us/articles/115001352212-How-is-reading-speed-measured-Do-punctuation-and-spaces-count)
  - 12–17 cps is suggested as optimal. — [Amara blog](https://blog.amara.org/2024/10/17/crafting-accessible-subtitles-the-critical-role-of-characters-per-second-cps/)
  - No more than 180 wpm. — [Univ. of Melbourne style guide](https://www.unimelb.edu.au/accessibility/video-captioning/style-guide); [Section508.gov](https://section508.gov/create/captions-transcripts)
- Layout: no more than 2 lines, at most 45 characters per line. — [Section508.gov](https://section508.gov/create/captions-transcripts)
- The DCMP Captioning Key is cited as suggesting 32 characters per line. — [DCMP research PDF](https://dcmp.org/images/learning_center/captioning-key/documents/captioning_presentation_research.pdf)
- Reading constantly changing real-time text is cognitively different from reading static text. — [Rochester caption readability](https://www.cs.rochester.edu/hci/pubs/pdfs/caption_readability.pdf)
- 3Play Media user research covers speed, accuracy and delay trade-offs in fast-paced captioning. — [3Play Media PDF](https://3playmedia.com/wp-content/uploads/2024/08/Captioning-Trade-Offs-in-Fast-Paced-Media-User-Insights-on-Speed-Accuracy-and-Delay.pdf)
- Google's Transcribe mode chose a small extra delay so that "the translation now rarely needs to be corrected". This is evidence that users prefer stability over the last few hundred ms of speed. — [Google Research](https://research.google/blog/stabilizing-live-speech-translation-in-google-translate/)
- Caption churn is a product differentiator (DeepL vs Teams/Zoom, vendor-commissioned). — [DeepL blog](https://www.deepl.com/en/blog/deepl-voice-slator-caption-churn)
- The Meet team found translation faster than 2–3 s hard to follow. This applies to audio; captions can be faster because reading is self-paced. — [Google blog](https://blog.google/products/workspace/google-meet-langauge-translation-ai/)

### Inferences
- Recommended display model for a 2-line, current-sentence caption:
  1. Committed translation in normal style.
  2. Provisional tail (the last 1–3 words, or uncommitted words) in lighter or italic style; only this part may change.
  3. Optionally, a faint source-language partial while the first translated words are pending, to signal that the system is listening.
  4. When the sentence completes, swap to the final translation once rather than word-by-word.
- When the line overflows, scroll up line-wise (roll-up style) rather than reflowing the whole block, so the eye position is preserved.
- Throttle updates to 2–4 per second to limit visual jitter.
- Showing source text early helps bilingual users and signals liveness, but it doubles the reading load. Make it optional and secondary.

### Gaps
- No controlled study was found on whether showing source-language words early helps or hurts comprehension of translated captions.
- No FCC/47 CFR 79.1 live-caption latency guidance was retrieved.
