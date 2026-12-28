#!/bin/sh
# An app opened from the Finder does not get the shell's PATH.
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$sdk/platform-tools:$sdk/emulator:$PATH"
here=$(cd "$(dirname "$0")" && pwd)
export PURSANG_TOOLS="$here/../Resources/tools" PURSANG_FONTS="$here/../Resources/fonts"
exec "$here/pursang-app"
