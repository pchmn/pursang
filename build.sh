#!/bin/sh
# Builds dist/: the server, its page and the Mac app.
set -eu
cd "$(dirname "$0")"
blood="${BLOOD:-$HOME/.blood/bin/blood}"

if [ -z "${BLOOD_WASM_LD:-}" ]; then
    BLOOD_WASM_LD=$(command -v wasm-ld) || { echo "wasm-ld is missing: brew install lld" >&2; exit 1; }
    export BLOOD_WASM_LD
fi

# Its protocol changes with each version: web/page/android.js and tools/android-screen.sh follow this one.
scrcpy=4.0
scrcpy_sha=84924bd564a1eb6089c872c7521f968058977f91f5ff02514a8c74aff3210f3a
mkdir -p dist/tools
is_scrcpy() { echo "$scrcpy_sha  dist/tools/scrcpy-server" | shasum -a 256 -c - >/dev/null 2>&1; }
if ! is_scrcpy; then
    curl -fsSL -o dist/tools/scrcpy-server "https://github.com/Genymobile/scrcpy/releases/download/v$scrcpy/scrcpy-server-v$scrcpy"
    is_scrcpy || { rm dist/tools/scrcpy-server; echo "scrcpy-server is not the expected file" >&2; exit 1; }
fi
cp tools/*.sh dist/tools/

app=dist/simdeck.app/Contents
mkdir -p dist/web "$app/MacOS" "$app/Resources/tools" "$app/Resources/fonts"
"$blood" build simdeck.web --emit cdylib --target wasm32-unknown-unknown --opt z -o dist/web/surface.wasm
"$blood" build simdeck.server.main -o dist/simdeck-server
"$blood" build simdeck.app.main -o "$app/MacOS/simdeck-app"
cp web/page/*.js web/page/ui.wgsl web/page/index.html web/page/LICENSE view/fonts/titles.ttf dist/web/
cp app/Info.plist "$app/"
cp view/fonts/* "$app/Resources/fonts/"
cp dist/tools/* "$app/Resources/tools/"
cp app/launch.sh "$app/MacOS/simdeck"
chmod +x "$app/MacOS/simdeck"
