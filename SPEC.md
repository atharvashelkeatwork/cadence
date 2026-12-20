# SPEC.md — remote-media-bridge

## Protocol (`ntfy.sh/<SECRET_TOPIC>`)
- Remote -> Phone: `{"from":"remote","type":"COMMAND","action":"TOGGLE"|"PLAY"|"PAUSE"|"STATUS","ts":number}`
- Phone -> Remote: `{"from":"phone","type":"STATE","playing":boolean,"title":string,"url":string,"progress":number,"progressLabel":string,"ts":number}`

## Milestones
### M1: GitHub Pages Remote UI (`docs/`)
- `docs/index.html`, `docs/style.css`, `docs/app.js` matching `DESIGN.md`.
- Sends commands via `fetch("https://ntfy.sh/" + topic, { method: "POST", body })` and listens via `EventSource("https://ntfy.sh/" + topic + "/sse")` with auto-reconnect.
- `Space` toggles Play/Pause, optimistic UI update, live progress bar + `progressLabel`, `localStorage` + `#topic=` URL hash support.

### M2: Firefox for Android Extension Core (`extension/`)
- `extension/manifest.json` (Firefox Android compatible with `browser_specific_settings.gecko.id`: `remote-media-bridge@atharvashelkeatwork.github.io`).
- `extension/popup.html` + `extension/popup.js`: configure/generate random secret topic (`browser.storage.local`), show connection status, copy GitHub Pages link with `#topic=`.
- `extension/background.js`: maintains `EventSource` to `ntfy.sh/<topic>/sse` with exponential backoff reconnect, routes `COMMAND` to the active/matching `ranobes.top` (or media) tab, and POSTs `STATE` back to `ntfy.sh`.

### M3: Media & Progress Controller (`extension/content.js`)
- Controls playback on `ranobes.top` (`#listen` player button + paragraph/chapter progress) with fallbacks for `window.speechSynthesis` (pause/resume) and generic `<audio>`/`<video>` (`currentTime`/`duration`).
- Responds to `TOGGLE`, `PLAY`, `PAUSE`, `STATUS` and emits periodic `STATE` updates while playing so the Work PC progress bar stays live.

### M4: GitHub Release Readiness (`README.md` & `LICENSE`)
- Clean OpenCode-style `README.md` with column-aligned pure-ASCII architecture diagram, GitHub Pages `/docs` setup, and Firefox for Android installation steps.
- MIT `LICENSE` (Copyright 2026 Atharva Shelke).
- Pass `./scripts/verify.sh --final`.

### M5: Full `tether` Rebrand, SVG Icon & AMO Zero-Warning Polish
- **Complete Rebrand (Zero `remote-media-bridge` leftovers):**
  - Replace all references to `remote-media-bridge` across `docs/`, `extension/`, `README.md`, and `AGENTS.md` with `tether`.
  - Update GitHub Pages URLs to `https://atharvashelkeatwork.github.io/tether/` and repo URLs to `atharvashelkeatwork/tether`.
- **OpenCode Geometric Icon:**
  - Create `extension/icon.svg` and `docs/favicon.svg` using the exact pixel-grid paths from `DESIGN.md`.
  - Wire `icon.svg` in `extension/manifest.json` (`icons` and `action`/`browser_action`) and `favicon.svg` in `docs/index.html`.
- **AMO Zero-Warning Manifest:**
  - Set `browser_specific_settings.gecko.id` to `tether@atharvashelkeatwork.github.io` and `strict_min_version` to `"140.0"`.
  - Set `browser_specific_settings.gecko_android.strict_min_version` to `"142.0"`.
- **Verification:**
  - Zero occurrences of `remote-media-bridge` (case-insensitive) in `docs/`, `extension/`, or `README.md`.
  - Pass `./scripts/verify.sh --final` and write a detailed Conventional Commit message to `.loop-commit-msg`.
