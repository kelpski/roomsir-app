#!/usr/bin/env bash
# Builds the self-contained GitHub Pages demo into apps/marketplace/dist-demo.
set -euo pipefail
cd "$(dirname "$0")/.."
vite build --mode demo
cp -r demo/uploads dist-demo/uploads
cp dist-demo/index.html dist-demo/404.html   # SPA fallback on GitHub Pages
touch dist-demo/.nojekyll
