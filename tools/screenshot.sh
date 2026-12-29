#!/bin/sh
# Copies the screen of the device "$2" of the platform "$1", at its own size, to the Mac's clipboard.
set -u
here=$(cd "$(dirname "$0")" && pwd)
dir=$(mktemp -d) || exit 1
trap 'rm -rf "$dir"' EXIT
shot="$dir/screen.png"

if [ "$1" = ios ]; then
    xcrun simctl io "$2" screenshot --type=png "$shot" >"$dir/out" 2>&1 || { tail -n 5 "$dir/out" >&2; exit 1; }
else
    . "$here/find-emulator.sh"
    serial=$(find_emulator "$2")
    [ -n "$serial" ] || { echo "adb does not see this emulator" >&2; exit 1; }
    adb -s "$serial" exec-out screencap -p </dev/null >"$shot" || exit 1
fi
# screencap can fail and still exit 0.
[ "$(head -c 4 "$shot" | tail -c 3)" = PNG ] || { echo "the device gave no picture" >&2; exit 1; }
osascript -e 'on run argv' -e 'set the clipboard to (read (POSIX file (item 1 of argv)) as «class PNGf»)' -e 'end run' "$shot"
