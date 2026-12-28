#!/bin/sh
# Shares one simulator's screen. Prints the pid to kill, then the address and token as JSON.
set -u
here=$(cd "$(dirname "$0")" && pwd)
server=$PPID
umask 077
dir=$(mktemp -d) || exit 1
trap 'rm -rf "$dir"' EXIT
node "$here/node_modules/@expo/serve-sim/dist/serve-sim.js" --require-token --single-device "$1" -q >"$dir/out" 2>&1 &
screen=$!
# serve-sim would outlive a killed simdeck.
(
    while kill -0 "$server" && kill -0 "$screen"; do sleep 2; done
    kill "$screen"
) >/dev/null 2>&1 &

tries=0
until address=$(grep -m1 '^{"url"' "$dir/out"); do
    tries=$((tries + 1))
    if [ "$tries" -gt 200 ] || ! kill -0 "$screen" 2>/dev/null; then
        kill "$screen" 2>/dev/null
        tail -n 5 "$dir/out" >&2
        echo "serve-sim did not share the screen" >&2
        exit 1
    fi
    sleep 0.2
done
echo "$screen"
echo "$address"
