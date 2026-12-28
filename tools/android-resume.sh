#!/bin/sh
# Starts the emulator of the AVD "$1" with the options after it, and waits until Android answers.
# `avdslim start` cannot do it: it always adds -no-snapshot-load.
set -u
avd=$1
shift
. "$(cd "$(dirname "$0")" && pwd)/find-emulator.sh"
emulator=$(command -v emulator) || emulator="${ANDROID_HOME:-$HOME/Library/Android/sdk}/emulator/emulator"

log=$(mktemp -t simdeck-emulator) || exit 1
# Its own process group, or it would stop with simdeck.
set -m
nohup "$emulator" -avd "$avd" "$@" </dev/null >"$log" 2>&1 &
started=$!
set +m

give_up() {
    kill "$started" 2>/dev/null
    wait "$started" 2>/dev/null
    tail -n 5 "$log" >&2
    exit 1
}
# Long enough for the cold boot the emulator falls back to when it refuses the snapshot.
end=$(($(date +%s) + 120))
serial=
while [ "$(date +%s)" -lt "$end" ]; do
    kill -0 "$started" 2>/dev/null || give_up
    [ -n "$serial" ] || serial=$(find_emulator "$avd")
    if [ -n "$serial" ] && [ "$(adb -s "$serial" shell getprop sys.boot_completed </dev/null 2>/dev/null | tr -d '\r')" = 1 ]; then exit 0; fi
    sleep 0.1
done
give_up
