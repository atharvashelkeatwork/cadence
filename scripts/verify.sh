#!/usr/bin/env bash
set -euo pipefail
FINAL_MODE=false
[[ "${1:-}" == "--final" ]] && FINAL_MODE=true

echo "=== [1/3] Checking JS Syntax ==="
for f in docs/*.js extension/*.js; do
  [ -e "$f" ] && node --check "$f" && echo "  [OK] $f"
done

echo "=== [2/3] Checking Manifest & Zero-Leftover Rebrand Invariants ==="
node -e '
  const m = JSON.parse(require("fs").readFileSync("extension/manifest.json", "utf8"));
  const id = m.browser_specific_settings?.gecko?.id;
  const minD = m.browser_specific_settings?.gecko?.strict_min_version;
  const minA = m.browser_specific_settings?.gecko_android?.strict_min_version;
  if (id !== "cadence-fx@atharvashelkeatwork.github.io") { console.error("FAIL: unexpected gecko.id:", id); process.exit(1); }
  if (minD !== "140.0" || minA !== "142.0") { console.error("FAIL: strict_min_version must be 140.0/142.0"); process.exit(1); }
  console.log("  [OK] extension/manifest.json (" + id + ", min " + minD + "/" + minA + ")");
'

if grep -rniE "remote-media-bridge|tether" docs/ extension/ scripts/loop.sh README.md AGENTS.md SPEC.md DESIGN.md STATE.md >/dev/null 2>&1; then
  echo "FAIL: Legacy brand reference found:"
  grep -rniE "remote-media-bridge|tether" docs/ extension/ scripts/loop.sh README.md AGENTS.md SPEC.md DESIGN.md STATE.md | head -20
  exit 1
fi
echo "  [OK] Zero legacy brand references"

echo "=== [3/3] Final Readiness Checks ==="
if [ "$FINAL_MODE" = true ]; then
  for req in docs/index.html docs/style.css docs/app.js docs/favicon.svg extension/manifest.json extension/icon.svg extension/background.js extension/content.js extension/popup.html extension/popup.js README.md LICENSE .gitignore; do
    [ -f "$req" ] || { echo "FAIL: Missing required file: $req"; exit 1; }
  done
  echo "PASS: All final checks succeeded."
else
  echo "PASS: Milestone checks succeeded."
fi
