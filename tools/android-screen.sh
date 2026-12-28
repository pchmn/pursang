#!/bin/sh
# Shares one emulator's screen. Prints the pid to kill, then the local port scrcpy answers on.
set -u
here=$(cd "$(dirname "$0")" && pwd)
server=$PPID
version=4.0
remote=/data/local/tmp/simdeck-scrcpy.jar

serial=
for found in $(adb devices | awk '/^emulator-[0-9]+[[:space:]]+device$/ { print $1 }'); do
    name=$(adb -s "$found" emu avd name </dev/null 2>/dev/null | head -n 1 | tr -d '\r')
    if [ "$name" = "$1" ]; then serial=$found; break; fi
done
[ -n "$serial" ] || { echo "adb does not see this emulator" >&2; exit 1; }

dir=$(mktemp -d) || exit 1
trap 'rm -rf "$dir"' EXIT
adb -s "$serial" push "$here/scrcpy-server" "$remote" >"$dir/out" 2>&1 || { cat "$dir/out" >&2; exit 1; }
# scrcpy reads it as a positive 32-bit number.
id=$(printf '%08x' $((0x$(od -An -N4 -tx4 /dev/urandom | tr -d ' ') & 0x7fffffff)))
port=$(adb -s "$serial" forward tcp:0 "localabstract:scrcpy_$id") || exit 1
adb -s "$serial" shell "CLASSPATH=$remote" app_process / com.genymobile.scrcpy.Server "$version" \
    "scid=$id" log_level=info audio=false tunnel_forward=true max_size=1600 max_fps=60 clipboard_autosync=false \
    </dev/null >"$dir/out" 2>&1 &
screen=$!
(
    while kill -0 "$server" && kill -0 "$screen"; do sleep 1; done
    kill "$screen"
    adb -s "$serial" forward --remove "tcp:$port"
) >/dev/null 2>&1 &

tries=0
until adb -s "$serial" shell cat /proc/net/unix </dev/null 2>/dev/null | grep -q "@scrcpy_$id"; do
    tries=$((tries + 1))
    if [ "$tries" -gt 100 ] || ! kill -0 "$screen" 2>/dev/null; then
        kill "$screen" 2>/dev/null
        tail -n 5 "$dir/out" >&2
        echo "scrcpy did not share the screen" >&2
        exit 1
    fi
    sleep 0.1
done
echo "$screen"
echo "$port"
