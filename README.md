# cadence

`remote firefox playback over https`

Play/pause and live progress for whatever is playing on your phone, controlled from your work PC.
Zero backend, zero build step, just a static page and a Firefox for Android extension talking
through [`ntfy.sh`](https://ntfy.sh).

`vanilla ES2020` &middot; `Firefox for Android` &middot; `GitHub Pages` &middot; `ntfy.sh`

## What it does

- **Remote play/pause** from a desktop browser, with `Space` as the shortcut.
- **Live progress** - a progress bar plus a human label (`1:23 / 4:56`, `p 12/48`, `75%`).
- **Works with the ranobes reader** (`#listen` player and paragraph/chapter progress),
  `window.speechSynthesis`, and generic `<audio>` / `<video>` elements.
- **Follows your theme** - system light/dark by default, with a one-tap `AUTO` / `DARK` / `LIGHT` pill.
- **No server, no account, no database.** Messages go over HTTPS and SSE on port 443, which keeps
  corporate firewalls happy.

## How it works

Both sides connect to the same secret topic on `ntfy.sh`. The work PC publishes `COMMAND`
messages and subscribes to `STATE`; the phone does the opposite.

```
+--------------------+        +------------------------+        +--------------------+
|      WORK PC       |        |  ntfy.sh/<SECRET_TOPIC>|        |  FIREFOX ANDROID   |
|  docs/ (Pages UI)  | <----> |  HTTPS POST (publish)  | <----> | extension/ (WebExt)|
|  index.html        |        |  SSE (subscribe)       |        | popup.html/js      |
|  style.css         |        |  both on port 443      |        | background.js      |
|  app.js            |        |  zero backend          |        | content.js         |
+--------------------+        +------------------------+        +--------------------+
                                                                  -> ranobes.top reader
```

Message flow:

```
  WORK PC  -- COMMAND -->  ntfy.sh  -- COMMAND -->  FIREFOX ANDROID
  WORK PC  <-- STATE   --  ntfy.sh  <-- STATE   --  FIREFOX ANDROID
```

Every message carries `"from": "remote" | "phone"` so each side can ignore its own echo.

## Repository layout

```
cadence/
├── docs/                  static remote UI, served by GitHub Pages
│   ├── index.html
│   ├── style.css
│   ├── app.js
│   └── favicon.svg
├── extension/             Firefox for Android WebExtension
│   ├── manifest.json
│   ├── icon.svg
│   ├── background.js      SSE relay, command routing, state throttling
│   ├── content.js         reader / speech / media controller
│   ├── popup.html
│   └── popup.js           topic generation, status, remote-link copy
├── scripts/
│   ├── loop.sh
│   └── verify.sh
├── AGENTS.md
├── DESIGN.md
├── SPEC.md
├── STATE.md
├── LICENSE
└── README.md
```

## Quick start

### 1. Host the remote UI on GitHub Pages

The UI lives in `docs/` and is completely static.

1. Push this repository to GitHub.
2. Open **Settings &rarr; Pages**.
3. Under **Build and deployment**, set **Source** to *Deploy from a branch*.
4. Pick your branch (usually `main`) and the **`/docs`** folder, then **Save**.
5. The UI appears at `https://<user>.github.io/cadence/` within a minute or two.

### 2. Install the extension on Firefox for Android

The extension is a plain WebExtension - nothing to compile.

**Option A - permanent install (recommended)**

1. Package the extension:
   ```sh
   cd extension
   zip -r ../cadence.xpi .
   ```
2. Sign it for self-distribution at <https://addons.mozilla.org/developers/>:
   upload the `.xpi`, choose **On your own**, then download the signed file.
3. Open the signed `.xpi` in Firefox for Android and confirm the install.
   (If the browser refuses, enable the debug menu in **Settings &rarr; About Firefox**
   by tapping the logo five times, then install from file.)

The manifest pins the add-on ID `cadence@atharvashelkeatwork.github.io`, so later
signed versions update in place.

**Option B - developer install**

With USB debugging enabled and the phone connected:

```sh
cd extension
web-ext run --target=firefox-android --android-device=<device>
```

### 3. Pair both sides

1. Open the extension popup on the phone and tap **generate** to create a random secret topic
   (or type your own).
2. Tap **copy remote link** - it copies the GitHub Pages URL with `#topic=...` appended.
3. Open that link on the work PC. The topic is read from the URL hash and saved to `localStorage`.
4. Start something on the phone (ranobes reader, speech, or a media element) and press
   `Space` on the work PC.

Both sides must use the **same** topic. Treat it as a password: anyone who knows it can
send commands to your phone and read its playback state.

## Protocol

Topic: `ntfy.sh/<SECRET_TOPIC>` - HTTPS POST to publish, `EventSource` SSE to subscribe.

| Direction      | Payload |
| -------------- | ------- |
| Remote &rarr; Phone | `{"from":"remote","type":"COMMAND","action":"TOGGLE"\|"PLAY"\|"PAUSE"\|"STATUS","ts":number}` |
| Phone &rarr; Remote | `{"from":"phone","type":"STATE","playing":boolean,"title":string,"url":string,"progress":number,"progressLabel":string,"ts":number}` |

- `TOGGLE` pauses whatever is actually playing, `PLAY` / `PAUSE` are explicit.
- `STATUS` asks the phone for an immediate `STATE` snapshot.
- The phone emits `STATE` every second while playing; the background throttles posts to
  keep `ntfy.sh` happy, but lets play/pause transitions through immediately.

## Development

There is no build step and no npm dependency.

```sh
./scripts/verify.sh          # syntax, manifest and milestone checks
./scripts/verify.sh --final  # release readiness
```

## Design

The UI follows the OpenCode Dark TUI / Light Paper palette with JetBrains Mono and
tabular numerals. See [DESIGN.md](DESIGN.md) for the full visual spec.

## Privacy

No analytics, no cookies, no server. Playback state transits `ntfy.sh` under your secret
topic and is kept in browser storage on each side. Anyone with the topic can read it, so
use a generated one and keep it to yourself.

## License

[MIT](LICENSE) &copy; 2026 Atharva Shelke
