# STATE.md
STATUS: IN_PROGRESS
CURRENT_MILESTONE: M2
COMPLETED_MILESTONES: [M1]
LAST_VERIFICATION: PASS (./scripts/verify.sh, beat 01)

## Completed Work
### M1 - GitHub Pages Remote UI (`docs/`)
- `docs/index.html`: top bar with lowercase wordmark, ONLINE/OFFLINE connection dot and 1-tap `AUTO/DARK/LIGHT` theme pill; hero control card with big tactile play/pause button, active title, progress bar + `progressLabel`/percentage; compact secret-topic config bar with copy-bookmark-URL button; JetBrains Mono from Google Fonts with monospace fallback.
- `docs/style.css`: OpenCode Dark TUI + Light Paper palettes as CSS variables, Follow System by default, `tabular-nums` readouts, 4px pills / 6px cards, flat 1px hairlines, zero shadows, responsive + reduced-motion handling.
- `docs/app.js`: ntfy transport (`POST https://ntfy.sh/<topic>` for COMMAND, `EventSource .../sse` for STATE) with exponential-backoff auto-reconnect, visibility/online re-subscribe, self-echo prevention (`from !== "phone"` ignored), stale-STATE dedupe by `ts`, optimistic play/pause flip, `Space` shortcut, `localStorage` + `#topic=` hash support, AUTO theme persistence.

## Modified Files
- `docs/index.html` (new)
- `docs/style.css` (new)
- `docs/app.js` (new)
- `STATE.md`

## Verification Summary
`./scripts/verify.sh` -> PASS (`docs/app.js` syntax OK; no manifest yet; milestone checks succeeded).
Additionally smoke-tested `docs/app.js` against a stubbed DOM: SSE URL + STATUS on open, STATE->UI mapping, self-echo and stale-message rejection, optimistic Space toggle, theme cycle/persistence, hash-topic reconnect.

## Next Action
Implement Milestone M2 (`extension/manifest.json`, `extension/popup.html`, `extension/popup.js`, `extension/background.js`) per `SPEC.md`: Firefox Android manifest with gecko id, secret-topic generation/storage, connection status, GitHub Pages link copy, SSE command routing and STATE POSTing.

## Lessons Learned
- Keep everything zero-backend (`ntfy.sh` HTTPS/SSE on port 443) for work PC firewall compatibility.
- Write a detailed multi-line Conventional Commit message to `.loop-commit-msg` at the end of every beat.
- This machine has no system `node`; Node.js v22 is installed at `~/.opencode/tools/node` and symlinked into `~/.opencode/bin` (already on PATH) so `verify.sh` can run.
- Both sides must ignore `from === "remote"` (self) messages; remote also drops STATE replays older than the newest `ts` seen.
