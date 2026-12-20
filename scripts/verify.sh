#!/usr/bin/env bash
set -euo pipefail
FINAL_MODE=false
[[ "${1:-}" == "--final" ]] && FINAL_MODE=true

echo "=== [1/3] Checking JS Syntax ==="
for f in docs/*.js extension/*.js; do
  [ -e "$f" ] && node --check "$f" && echo "  [OK] $f"
done

echo "=== [2/3] Checking Manifest & Static Invariants ==="
if [ -f "extension/manifest.json" ]; then
  node -e "const m=JSON.parse(require('fs').readFileSync('extension/manifest.json','utf8')); if(!m.browser_specific_settings?.gecko?.id) process.exit(1); console.log('  [OK] extension/manifest.json (gecko id:', m.browser_specific_settings.gecko.id + ')');"
fi

echo "=== [3/3] Final Readiness Checks ==="
if [ "$FINAL_MODE" = true ]; then
  for req in docs/index.html docs/style.css docs/app.js extension/manifest.json extension/background.js extension/content.js extension/popup.html extension/popup.js README.md LICENSE .gitignore; do
    [ -f "$req" ] || { echo "FAIL: Missing required file: $req"; exit 1; }
  done
  echo "PASS: All final checks succeeded."
else
  echo "PASS: Milestone checks succeeded."
fi
