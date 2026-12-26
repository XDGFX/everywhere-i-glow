#!/bin/sh
# PROTOTYPE. The clay look with real atmospheric scattering; inked in pastels; run atmos.py first.
B=$(ls ~/Library/Caches/ms-playwright/chromium_headless_shell-1255/*/chrome-headless-shell)
for m in ${@:-one}; do for s in globe island; do MOOD=$m blender -b -P pastel.py -- clay $s 100 80 2>&1 | grep -E 'Error|Saved'; done
$B --user-data-dir=/tmp/hb-prof-$m --allow-file-access-from-files --force-device-scale-factor=1.5 --window-size=920,956 --hide-scrollbars --virtual-time-budget=8000 --screenshot=$PWD/out/look-pastel-$m.png "file://$PWD/mock-pastel.html?look=$m" >/dev/null 2>&1
rm -rf /tmp/hb-prof-$m; done; ls out/look-pastel*
