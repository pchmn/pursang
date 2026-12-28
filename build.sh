#!/bin/sh
# Builds dist/: the server, its page and the Mac app.
set -eu
cd "$(dirname "$0")"
blood="${BLOOD:-$HOME/.blood/bin/blood}"

if [ -z "${BLOOD_WASM_LD:-}" ]; then
    BLOOD_WASM_LD=$(command -v wasm-ld) || { echo "wasm-ld is missing: brew install lld" >&2; exit 1; }
    export BLOOD_WASM_LD
fi

app=dist/simdeck.app/Contents
mkdir -p dist/web "$app/MacOS"
"$blood" build simdeck.web --emit cdylib --target wasm32-unknown-unknown --opt z -o dist/web/surface.wasm
"$blood" build simdeck.server.main -o dist/simdeck-server
"$blood" build simdeck.app.main -o "$app/MacOS/simdeck-app"
cp web/page/*.js web/page/ui.wgsl web/page/index.html web/page/LICENSE dist/web/
cp app/Info.plist "$app/"
cp app/launch.sh "$app/MacOS/simdeck"
chmod +x "$app/MacOS/simdeck"
