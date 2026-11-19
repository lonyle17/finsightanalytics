#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."
npm ci --no-audit --no-fund
npm run lint
npm run build
test -s dist/index.html
mkdir -p deploy/site
cp -R dist/. deploy/site/
