#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

npm run check
npx cf deploy --mode cloudflare
scripts/check-live.sh
echo "✓ deployed to https://vmux.co"
