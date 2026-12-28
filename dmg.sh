#!/bin/sh
# Builds dist/Pursang-<version>.dmg: the app beside a link to /Applications.
set -eu
cd "$(dirname "$0")"
rm -rf dist
./build.sh
version=$(plutil -extract CFBundleShortVersionString raw app/Info.plist)
mkdir dist/dmg
ditto dist/Pursang.app dist/dmg/Pursang.app
ln -s /Applications dist/dmg/Applications
hdiutil create -quiet -volname Pursang -srcfolder dist/dmg -format ULFO "dist/Pursang-$version.dmg"
rm -r dist/dmg
echo "dist/Pursang-$version.dmg"
