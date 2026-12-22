#!/usr/bin/env bash
# Builds the GitHub Pages site into _site/: landing page, screenshots, API reference and the demo.
# The Pages workflow and local previews both use it. Needs `npm ci` in frontend/chronos-web first.
#
#   scripts/build-site.sh [base path, default /Chronos]
set -euo pipefail
cd "$(dirname "$0")/.."
base="${1:-/Chronos}"
root="$PWD"

rm -rf _site
mkdir -p _site/api
cp -r docs/site/. _site/
cp -r docs/screenshots _site/screenshots
cp frontend/chronos-web/public/favicon.svg _site/
touch _site/.nojekyll

cp docs/openapi.json _site/api/
REDOCLY_TELEMETRY=off npx --yes @redocly/cli@2.97.0 build-docs docs/openapi.json \
  --output _site/api/index.html --title "Chronos API reference" --inlineBundle

cd frontend/chronos-web
npx ng build --configuration demo --base-href "$base/demo/" --output-path "$root/_site/.demo"
mv "$root/_site/.demo/browser" "$root/_site/demo"
rm -rf "$root/_site/.demo"
