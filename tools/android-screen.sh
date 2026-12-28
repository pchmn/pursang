#!/bin/sh
# Shares one emulator's screen. Prints the pid to kill, then the local port scrcpy answers on.
set -u
here=$(cd "$(dirname "$0")" && pwd)
server=$PPID
version=4.0
remote=/data/local/tmp/pursang-scrcpy.jar

. "$here/find-emulator.sh"
serial=$(find_emulator "$1")
[ -n "$serial" ] || { echo "adb does not see this emulator" >&2; exit 1; }

dir=$(mktemp -d) || exit 1
trap 'rm -rf "$dir"' EXIT
adb -s "$serial" push "$here/scrcpy-server" "$remote" >"$dir/out" 2>&1 &
push=$!
# scrcpy reads it as a positive 32-bit number.
id=$(printf '%08x' $((0x$(od -An -N4 -tx4 /dev/urandom | tr -d ' ') & 0x7fffffff)))
port=$(adb -s "$serial" forward tcp:0 "localabstract:scrcpy_$id") || exit 1
wait "$push" || { cat "$dir/out" >&2; adb -s "$serial" forward --remove "tcp:$port"; exit 1; }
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
# Each try waits on the device, up to half a second: asking again from the Mac would take longer.
until adb -s "$serial" shell "for i in \$(seq 50); do grep -q @scrcpy_$id /proc/net/unix && exit 0; sleep 0.01; done; exit 1" </dev/null >/dev/null 2>&1; do
    tries=$((tries + 1))
    if [ "$tries" -gt 20 ] || ! kill -0 "$screen" 2>/dev/null; then
        kill "$screen" 2>/dev/null
        tail -n 5 "$dir/out" >&2
        echo "scrcpy did not share the screen" >&2
        exit 1
    fi
done
echo "$screen"
echo "$port"
