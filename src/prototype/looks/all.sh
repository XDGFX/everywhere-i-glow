#!/bin/sh
# PROTOTYPE. Renders both scenes in each look, then the phone mock-ups.
for l in clay paper tiles; do for s in globe island; do blender -b -P render.py -- $l $s 100 96 2>&1 | grep -E 'Error|Saved'; done
"$(ls -d ~/Library/Caches/ms-playwright/chromium_headless_shell-1255/*/chrome-headless-shell | head -1)" --allow-file-access-from-files --force-device-scale-factor=1.5 --window-size=920,956 --hide-scrollbars --virtual-time-budget=8000 --screenshot=out/look-$l.png "file://$PWD/mock.html?look=$l" 2>/dev/null
done; ls -la out/look-*
