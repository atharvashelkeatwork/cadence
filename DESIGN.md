# DESIGN.md — cadence Visual Identity & UX Spec

## 1. Brand Identity
- **Name:** `cadence` (strictly lowercase in wordmark, extension name, page title, and README)
- **Tagline:** `remote firefox playback over https`

## 2. Geometric Icon (`extension/icon.svg` & `docs/favicon.svg`)
Strict orthogonal pixel-grid SVG (`viewBox="0 0 64 64"`). Zero gradients, zero drop shadows.
- Background: `<rect width="64" height="64" rx="12" fill="#141212"/>`
- Primary `t` / bridge bar (`fill="#F4F3F2"`): `<path d="M18 18 H46 V26 H36 V46 H28 V26 H18 Z"/>`
- Linked remote node (`fill="#6E6A6A"`): `<rect x="40" y="38" width="8" height="8"/>`

## 3. Aesthetic (OpenCode Visuals x Google UX Tempo)
- **Theme:** Follow System (`prefers-color-scheme`) by default, persisted in `localStorage` (`AUTO` | `DARK` | `LIGHT`), with a 1-tap cycle pill in the top bar.
- **Dark TUI Palette:** canvas `#181616`, surface `#201D1D`, elevated `#2A2626`, ink `#FDFCFC`, secondary `#9A9898`, hairline `#343030`, active `#30D158`, paused/warn `#FF9F0A`, offline `#FF453A`.
- **Light Paper Palette:** canvas `#FDFCFC`, surface `#F4F2F2`, elevated `#EAE7E7`, ink `#201D1D`, secondary `#656363`, hairline `#E2DFDF`, active `#1E8E3E`, paused/warn `#D97706`, offline `#D93025`.
- **Typography:** `JetBrains Mono` (monospace fallback), `font-variant-numeric: tabular-nums` on all progress/time/status readouts.
- **Geometry:** Sharp `4px` badges/pills, `6px` cards/buttons/inputs, flat `1px` hairline borders, zero drop shadows.
