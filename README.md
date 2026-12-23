<p align="center">
  <img src="assets/logo.svg" width="128" height="128" alt="Live Tab Translator logo">
</p>

<h1 align="center">Live Tab Translator</h1>

A Chrome / Edge extension that listens to the audio playing in your current tab (videos, livestreams, podcasts, calls) and shows **live translated captions** on top of the page.

> Status: v0.1, personal project. Not on the Chrome Web Store; install from source (below).

---

## Features

| | |
|---|---|
| 🎧 **Captures one tab** | Translates only the tab you start it on. You keep hearing the audio normally. |
| 🌏 **Pick your language** | Choose the target language from a dropdown (default **Tiếng Việt**). The spoken language is **detected automatically**. Change languages mid-video without stopping. |
| ⚡ **Live Translate (default)** | Lowest lag: translates while people talk, without waiting for pauses. Uses the video title, channel and your glossary to keep names right. The popup shows the current lag. |
| 🧠 **Context mode** | More natural wording: the translator builds its understanding as the video plays and uses everything said so far. Waits for short pauses, so captions lag more. Switch in Settings. |
| 💬 **Live captions** | Text appears while people speak. Shows the newest **2 lines**. Clears after a few seconds of silence. |
| 🖱️ **Drag anywhere** | Drag the caption box to any spot on the screen. |
| 🔍 **Scale it** | Drag the bottom-right corner handle, or hold **Ctrl** and scroll over the box (50%–300%). |
| 💾 **Remembers layout** | Position and size are saved and reused on every site. |
| 🖥️ **Fullscreen** | Captions stay visible when a video goes fullscreen. |
| 📡 **Livestreams** | Long sessions reconnect automatically in the background, keeping the context. |
| 🎨 **Style settings** | Font size, font, text colour, background colour and opacity, with a live preview. Default is white text on semi-transparent black. |
| 📖 **Glossary (optional)** | Add names or terms you want translated a specific way. |
| 💸 **Free to run** | Uses the free tier of Google's Gemini API with your own key. |

---

## Requirements

- **Google Chrome 116+** or **Microsoft Edge 116+** (desktop)
- **Node.js 20+** and npm (to build the extension)
- A free **Gemini API key** (see step 1)

---

## Installation

### 1. Get a free Gemini API key

1. Go to **[Google AI Studio](https://aistudio.google.com/)** and sign in with a Google account.
2. Open **Get API key** → **Create API key**.
3. Copy the key. You'll paste it into the extension's settings later.

### 2. Build the extension

```sh
git clone https://github.com/adiosNTV/live-tab-translator.git
cd live-tab-translator
npm install
npm run build          # Chrome  → .output/chrome-mv3
npm run build:edge     # Edge    → .output/edge-mv3
```

### 3. Load it into your browser

**Chrome**
1. Open `chrome://extensions`.
2. Turn on **Developer mode** (top-right).
3. Click **Load unpacked** and select the `.output/chrome-mv3` folder.

**Edge**
1. Open `edge://extensions`.
2. Turn on **Developer mode** (left sidebar).
3. Click **Load unpacked** and select the `.output/edge-mv3` folder.

Pin the extension to the toolbar (puzzle-piece icon → pin) for quick access.

### 4. Add your API key

1. Right-click the extension icon → **Options** (or open the popup → **Settings**).
2. Paste your Gemini key, click **Test**. You should see **✓ Key works**.
3. Click **Save**.

---

## How to use

1. Open a tab with audio, e.g. a YouTube video or a livestream.
2. Click the extension icon.
3. Choose **Translate to** (e.g. Tiếng Việt).
4. Click **Start on this tab**. The toolbar icon shows a red **ON** badge.
5. Captions appear near the bottom of the page:
   - **Move:** drag the box.
   - **Resize:** drag the corner handle (appears on hover) or **Ctrl + scroll** over the box.
   - **Hide:** hover and click **×**.
6. Click the icon → **Stop** to end. Closing the tab also stops it.

---

## Settings

| Setting | What it does |
|---|---|
| Gemini API key | Your key. Stored only on this computer. |
| Engine | **Live Translate** (fastest, default) or **Context mode** (more natural, slower). |
| Default target language | Language preselected in the popup. |
| Glossary | Optional, one per line, e.g. `Hà Nội = Hanoi`. |
| Caption style | Font size, font, colours, background opacity. **Reset to default** restores white-on-black. |
| Advanced → model ids | Change the Gemini model names if Google renames them. |

---

## Privacy

- Audio is sent to **Google Gemini** for translation only while captions are running.
- On the **free tier, Google may use the audio and text to improve its products**. Use a paid key if that matters to you.
- Your API key stays in the browser's local extension storage and is sent only to Google.
- No other servers, no analytics.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Start button is greyed out | Add and save your API key in Settings. |
| "API key not valid" | Re-copy the key from AI Studio, click **Test**, then **Save**. |
| Quota / rate-limit error | Free-tier limit reached. Wait a bit, or use a paid key. |
| No captions on the page | Reload the tab and start again. Browser pages (`chrome://`, Web Store, PDF viewer) can't show captions. |
| Model not found | Google renamed a model. Update it under **Settings → Advanced**. |
| Captions on Netflix or other DRM sites | May not work; protected sites can block audio capture. |

---

## Known limitations

- One tab at a time.
- Desktop Chrome / Edge only (no Firefox, Safari or mobile).
- Accuracy depends on audio quality. Heavy accents, music over speech or fast language switching reduce quality.
- An on-device (offline) mode is planned but not built yet.

---

## For developers

```sh
npm run dev          # Chrome with hot reload (npm run dev:edge for Edge)
npm test             # unit + component tests (Vitest)
npm run type-check   # TypeScript
npm run build        # production build
npm run zip          # packaged .zip in .output/
```

**Stack:** [WXT](https://wxt.dev) (MV3), React 19, TypeScript, Vitest + Testing Library.

```
src/
  entrypoints/   background · offscreen (audio capture + Gemini socket) · popup · options · overlay.content
  features/      audio · translation · overlay · popup · options
  shared/        settings · session · messaging · languages · page-context · lib
public/          pcm-recorder.worklet.js
doc/             PRD, research, plan
```

Rules for contributors (e.g. features never import from each other) are in [`CLAUDE.md`](CLAUDE.md). Product docs are in [`doc/`](doc/).
