#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
for t in tools/paste/*.test.js tools/nutrition/test.js tools/world/test.js tools/broad/test.js tools/menus/test.js; do
  node "$t"
done
node tools/scan/build-index.js --verify
node --check app/src/main/assets/app.js
python3 -B tools/public/test_prepare.py
echo "Offline source checks passed."
