#!/bin/sh
# Puts the freshly built page into the installed prototype over USB. No reinstall, so no Play Protect prompt.
set -eu
cd "$(dirname "$0")/.."
app=io.github.xdgfx.havebeen.prototype
adb shell "run-as $app sh -c 'mkdir -p files && cat > files/index.html'" < dist/android/index.html
[ "$(md5 -q dist/android/index.html)" = "$(adb shell "run-as $app md5sum files/index.html" | cut -d' ' -f1)" ] && echo "pushed; reopen the app"
