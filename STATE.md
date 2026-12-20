# STATE.md
STATUS: IN_PROGRESS
CURRENT_MILESTONE: M3
COMPLETED_MILESTONES: [M1, M2]
LAST_VERIFICATION: PASS (./scripts/verify.sh, beat 02)

## Completed Work
### M1 - GitHub Pages Remote UI (`docs/`)
- `docs/index.html`: top bar with lowercase wordmark, ONLINE/OFFLINE connection dot and 1-tap `AUTO/DARK/LIGHT` theme pill; hero control card with big tactile play/pause button, active title, progress bar + `progressLabel`/percentage; compact secret-topic config bar with copy-bookmark-URL button; JetBrains Mono from Google Fonts with monospace fallback.
- `docs/style.css`: OpenCode Dark TUI + Light Paper palettes as CSS variables, Follow System by default, `tabular-nums` readouts, 4px pills / 6px cards, flat 1px hairlines, zero shadows, responsive + reduced-motion handling.
- `docs/app.js`: ntfy transport (`POST https://ntfy.sh/<topic>` for COMMAND, `EventSource .../sse` for STATE) with exponential-backoff auto-reconnect, visibility/online re-subscribe, self-echo prevention (`from !== "phone"` ignored), stale-STATE dedupe by `ts`, optimistic play/pause flip, `Space` shortcut, `localStorage` + `#topic=` hash support, AUTO theme persistence.

### M2 - Firefox for Android Extension Core (`extension/`)
- `extension/manifest.json`: MV2 Firefox Android manifest with `browser_specific_settings.gecko.id` `remote-media-bridge@atharvashelkeatwork.github.io` (min Firefox 120), `storage`/`tabs` permissions, `https://ntfy.sh/*` + `https://ranobes.top/*` host access, persistent background page (keeps the EventSource alive), `browser_action` popup and a `data_collection_permissions: none` declaration.
- `extension/background.js`: SSE subscription to `https://ntfy.sh/<topic>/sse` with exponential backoff (1s..30s, reset on open), self-echo filtering (`from === "phone"` ignored), COMMAND routing to the active / most-recently-used `ranobes.top` tab (active media tab fallback), STATE normalization and a 2s throttle relayed back via `POST https://ntfy.sh/<topic>` (play/pause transitions bypass the throttle), popup status API, topic-change reconnect, online-event reconnect.
- `extension/popup.html`: compact OpenCode-TUI popup (follows system theme, flat hairlines, monospace, `tabular-nums`) with secret-topic input, generate button, last reported media state and copy-remote-link action.
- `extension/popup.js`: cryptographically random 160-bit topic generation (`rmb-` + 32 unambiguous chars), `browser.storage.local` persistence with validation, background status polling (ONLINE/OFFLINE + last STATE) and clipboard copy of the GitHub Pages URL with `#topic=` pre-filled.

## Modified Files
- `docs/index.html` (new, M1)
- `docs/style.css` (new, M1)
- `docs/app.js` (new, M1)
- `extension/manifest.json` (new, M2)
- `extension/background.js` (new, M2)
- `extension/popup.html` (new, M2)
- `extension/popup.js` (new, M2)
- `STATE.md`

## Verification Summary
`./scripts/verify.sh` -> PASS (`docs/app.js`, `extension/background.js`, `extension/popup.js` syntax OK; manifest gecko id OK; milestone checks succeeded).
`web-ext lint` (Firefox manifest schema, run from a throwaway /tmp install) -> 0 errors, 2 warnings: `data_collection_permissions` needs Firefox 140+/Android 142+, above the declared 120 minimum (harmless metadata warning).
Node smoke tests with stubbed `browser`/`EventSource`/DOM -> PASS: SSE connect + topic-change reconnect, 1s/2s backoff then reset on open, self-echo + malformed ntfy envelopes ignored, COMMAND routing priority (active ranobes tab > recent ranobes tab > active media tab), STATE relay with dedupe/throttle and urgent play/pause bypass, popup topic generation/validation/persistence, status rendering and remote-link copy.

## Next Action
Implement Milestone M3 (`extension/content.js`) per `SPEC.md`: control playback on `ranobes.top` (`#listen` player button + paragraph/chapter progress) with fallbacks for `window.speechSynthesis` and generic `<audio>`/`<video>`, respond to `TOGGLE`/`PLAY`/`PAUSE`/`STATUS`, emit periodic STATE updates while playing, and register the content script in `extension/manifest.json`.

## Lessons Learned
- Keep everything zero-backend (`ntfy.sh` HTTPS/SSE on port 443) for work PC firewall compatibility.
- Write a detailed multi-line Conventional Commit message to `.loop-commit-msg` at the end of every beat.
- This machine has no system `node`; Node.js v22 is installed at `~/.opencode/tools/node` and symlinked into `~/.opencode/bin` (already on PATH) so `verify.sh` can run.
- Both sides must ignore `from === "remote"` (self) messages; remote also drops STATE replays older than the newest `ts` seen.
- A persistent MV2 background page is the pragmatic home for a long-lived `EventSource` on Firefox Android; an MV3 event page would suspend the SSE connection.
- Throttle STATE posts in the background (2s) to respect ntfy.sh rate limits while still letting play/pause transitions through immediately.
- Cross-realm objects from Node `vm` contexts fail `assert.deepStrictEqual` prototype checks; compare JSON copies in test harnesses.
