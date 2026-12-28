#!/bin/sh
# An app opened from the Finder does not get the shell's PATH.
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$sdk/platform-tools:$sdk/emulator:$PATH"
exec "$(dirname "$0")/simdeck-app"
