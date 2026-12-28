#!/bin/sh
# Builds dist/Pursang.app: the Mac app, with the server and its page for ivin in its Resources.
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
app=dist/Pursang.app/Contents
res="$app/Resources"
mkdir -p "$res/tools" "$res/web" "$res/fonts" "$res/licenses" "$app/MacOS"
is_scrcpy() { echo "$scrcpy_sha  $res/tools/scrcpy-server" | shasum -a 256 -c - >/dev/null 2>&1; }
if ! is_scrcpy; then
    curl -fsSL -o "$res/tools/scrcpy-server" "https://github.com/Genymobile/scrcpy/releases/download/v$scrcpy/scrcpy-server-v$scrcpy"
    is_scrcpy || { rm "$res/tools/scrcpy-server"; echo "scrcpy-server is not the expected file" >&2; exit 1; }
fi
cp tools/*.sh "$res/tools/"

"$blood" build pursang.web --emit cdylib --target wasm32-unknown-unknown --opt z --lto full -o "$res/web/surface.wasm"
"$blood" build pursang.server.main -o "$res/pursang-server"
"$blood" build pursang.app.main --opt z --lto full -o "$app/MacOS/pursang-app"
cp web/page/*.js web/page/ui.wgsl web/page/index.html web/page/LICENSE view/fonts/titles.ttf "$res/web/"
cp app/Info.plist "$app/"
cp app/icon.icns "$res/"
cp LICENSE licenses/* "$res/licenses/"
cp view/fonts/* "$res/fonts/"
cp app/launch.sh "$app/MacOS/pursang"
chmod +x "$app/MacOS/pursang"

# Without a seal on the whole bundle, macOS calls a downloaded app damaged and offers no way to open it.
codesign --force --sign - "$res/pursang-server" "$app/MacOS/pursang-app"
codesign --force --sign - dist/Pursang.app
