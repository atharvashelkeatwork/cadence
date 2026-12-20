# STATE.md
STATUS: COMPLETE
CURRENT_MILESTONE: none (M1-M4 complete)
COMPLETED_MILESTONES: [M1, M2, M3, M4]
LAST_VERIFICATION: PASS (./scripts/verify.sh --final, beat 04)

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

### M3 - Media & Progress Controller (`extension/content.js`)
- `extension/content.js`: content script that owns playback control. Priority: playing `<audio>`/`<video>` -> `speechSynthesis` (pause/resume) -> ranobes `#listen` player button (click) -> generic media. `TOGGLE` pauses whatever is actually playing, `PLAY`/`PAUSE` act on speech or media (and click `#listen` when the reader is driven by something else), `STATUS` answers synchronously with a STATE snapshot. Progress: real media `currentTime`/`duration` (`m:ss / m:ss`) unless the reader player is the active source, otherwise paragraph/chapter progress from the highlighted paragraph (`p 12/48`) or a scroll-position estimate. Emits a STATE every second while playing (and on media `play`/`pause`/`ended`/`loadedmetadata`/`ratechange` events), stays quiet while idle; `background.js` does the 2s ntfy throttling.
- `extension/manifest.json`: registered `content.js` via `content_scripts` for `https://ranobes.top/*` and `https://*.ranobes.top/*` (`document_idle`). Kept host access scoped to the reader site so the install prompt stays narrow; the media fallback covers media elements on those pages.

### M4 - GitHub Release Readiness
- `README.md`: OpenCode-style project readme - what it does, a column-aligned pure-ASCII architecture diagram (all box lines 86 columns) plus message-flow block, repository layout tree, GitHub Pages `/docs` deployment steps, Firefox for Android install paths (signed self-distribution `.xpi` and `web-ext` developer install), pairing walkthrough, protocol table, development commands, design pointer, privacy note and license.
- `LICENSE`: MIT license, Copyright (c) 2026 Atharva Shelke.
- `./scripts/verify.sh --final` exits 0 with every required file present.

## Modified Files
- `docs/index.html` (new, M1)
- `docs/style.css` (new, M1)
- `docs/app.js` (new, M1)
- `extension/manifest.json` (new M2; content_scripts entry M3)
- `extension/background.js` (new, M2)
- `extension/popup.html` (new, M2)
- `extension/popup.js` (new, M2)
- `extension/content.js` (new, M3)
- `README.md` (new, M4)
- `LICENSE` (new, M4)
- `STATE.md`

## Verification Summary
`./scripts/verify.sh --final` -> PASS (beat 04): `docs/app.js`, `extension/background.js`, `extension/content.js`, `extension/popup.js` syntax OK; manifest gecko id OK; all required release files present (`README.md`, `LICENSE`, `.gitignore`, docs and extension sources); "PASS: All final checks succeeded." README ASCII diagram columns audited with `awk` - every diagram line is 86 characters wide.
Earlier beats: `./scripts/verify.sh` -> PASS; `web-ext lint` -> 0 errors, 2 warnings (`data_collection_permissions` needs Firefox 140+/Android 142+, above the declared 120 minimum, harmless metadata warning); Node smoke tests with stubbed `browser`/`EventSource`/DOM and content-script tests with stubbed DOM/speechSynthesis -> PASS (SSE reconnect/backoff, self-echo + malformed envelopes ignored, COMMAND routing priority, STATE dedupe/throttle with urgent bypass, popup topic generation/validation/persistence, media STATUS progress, PAUSE/PLAY/TOGGLE, speech pause/resume, paragraph + scroll progress, 1 Hz STATE while playing, quiet idle).

## Next Action
None - all milestones M1-M4 are complete and `./scripts/verify.sh --final` passes. Future work would be optional polish (e.g. AMO listing assets, icons, or additional player selectors).

## Lessons Learned
- Keep everything zero-backend (`ntfy.sh` HTTPS/SSE on port 443) for work PC firewall compatibility.
- Write a detailed multi-line Conventional Commit message to `.loop-commit-msg` at the end of every beat.
- This machine has no system `node`; Node.js v22 is installed at `~/.opencode/tools/node` and symlinked into `~/.opencode/bin` (already on PATH) so `verify.sh` can run.
- Both sides must ignore `from === "remote"` (self) messages; remote also drops STATE replays older than the newest `ts` seen.
- A persistent MV2 background page is the pragmatic home for a long-lived `EventSource` on Firefox Android; an MV3 event page would suspend the SSE connection.
- Throttle STATE posts in the background (2s) to respect ntfy.sh rate limits while still letting play/pause transitions through immediately.
- Cross-realm objects from Node `vm` contexts fail `assert.deepStrictEqual` prototype checks; compare JSON copies in test harnesses.
- The content script can emit at 1 Hz unconditionally while playing; the background already dedupes and throttles, so no second throttle is needed in the page.
- Box diagrams drift out of alignment fast; audit line widths (`awk`/`length($0)`) before committing ASCII art.
