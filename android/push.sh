#!/bin/sh
# Puts the freshly built page into the installed prototype over USB. No reinstall, so no Play Protect prompt.
set -eu
cd "$(dirname "$0")/.."
app=io.github.xdgfx.havebeen.prototype
adb shell "run-as $app sh -c 'mkdir -p files && cat > files/index.html'" < dist/android/index.html
[ "$(md5 -q dist/android/index.html)" = "$(adb shell "run-as $app md5sum files/index.html" | cut -d' ' -f1)" ] 
# Leaving the app only hides it, and it would come back with the old page.
adb shell am force-stop $app && echo "pushed and closed; open the app"
