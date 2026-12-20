# AGENTS.md — remote-media-bridge Loop Rules

## Mission
Build `remote-media-bridge`: a zero-backend remote play/pause + progress controller for Firefox on Android (`ranobes.top` `#listen` player + `speechSynthesis` + `<audio>`/`<video>` fallback), controlled over HTTPS/SSE from a static GitHub Pages web UI via `ntfy.sh`.

## Non-Negotiable Invariants
1. **Zero Backend:** No Node/Python/Docker server. All communication goes over `https://ntfy.sh/<SECRET_TOPIC>` (HTTPS POST + EventSource SSE on port 443 for corporate firewall compatibility).
2. **Vanilla Stack:** Pure HTML, CSS, and ES2020+ JS only—zero npm build steps, zero bundlers.
3. **Self-Echo Prevention:** Every message carries `"from": "remote" | "phone"`; both sides MUST ignore their own messages.
4. **Visual & UX Standard:** Follow `DESIGN.md` strictly (OpenCode Dark TUI + Light Paper, Follow System + 1-tap `AUTO/DARK/LIGHT` pill, `JetBrains Mono` with `tabular-nums`, optimistic UI state).

## Beat Execution & Detailed Git Commit Protocol
On every iteration:
1. Read `STATE.md`, `SPEC.md`, `DESIGN.md`, and `GUIDANCE.md` (if present). Work ONLY on `CURRENT_MILESTONE`.
2. Implement the milestone cleanly. Keep diffs focused.
3. Run `./scripts/verify.sh`. Fix every error before ending the beat.
4. Update `STATE.md` with completed work, modified files, verify summary, and next milestone.
5. **MANDATORY:** Write a detailed multi-line Conventional Commit message to `.loop-commit-msg`:
   - Line 1: `<type>(<scope>): <concise imperative summary <= 72 chars>`
   - Blank line
   - `## Context & Motivation`
   - `## Key Changes`
   - `## Verification`
6. Only set `STATUS: COMPLETE` in `STATE.md` after ALL milestones M1–M4 are finished and `./scripts/verify.sh --final` exits 0.
