# DESIGN.md — remote-media-bridge Visual & UX Spec

## 1. Aesthetic (OpenCode Visuals x Google UX Tempo)
- **Theme:** Follow System (`prefers-color-scheme`) by default, persisted in `localStorage` (`AUTO` | `DARK` | `LIGHT`), with a 1-tap cycle pill in the top bar.
- **Dark TUI Palette:** canvas `#181616`, surface `#201D1D`, elevated `#2A2626`, ink `#FDFCFC`, secondary `#9A9898`, hairline `#343030`, active `#30D158`, paused/warn `#FF9F0A`, offline `#FF453A`.
- **Light Paper Palette:** canvas `#FDFCFC`, surface `#F4F2F2`, elevated `#EAE7E7`, ink `#201D1D`, secondary `#656363`, hairline `#E2DFDF`, active `#1E8E3E`, paused/warn `#D97706`, offline `#D93025`.
- **Typography:** `JetBrains Mono` (Google Fonts link with monospace fallback), `font-variant-numeric: tabular-nums` on all progress/time/status readouts.
- **Geometry:** Sharp `4px` badges/pills, `6px` cards/buttons/inputs, flat `1px` hairline borders, zero drop shadows.

## 2. Work PC Remote UI (`docs/`)
- Top bar: lowercase wordmark `remote-media-bridge` on left; connection dot (`ONLINE` / `OFFLINE`) + 1-tap theme pill (`AUTO`/`DARK`/`LIGHT`) on right.
- Hero control card: large tactile Play/Pause toggle button (`Space` shortcut), optimistic UI flip (<16ms), active page title, and live playback progress bar (`0–100%` + `progressLabel`).
- Compact topic config bar: secret topic input (saved in `localStorage` or auto-loaded from `#topic=<SECRET>` URL hash) + copy-bookmark-URL button.
