#!/bin/sh
for m in sun stars day; do for sc in globe island; do MOOD=$m timeout 50 blender -b -P sky.py -- clay $sc ${1:-45} ${2:-32} 2>&1 | grep -E 'Error|line ' ; done; done
ffmpeg -y -loglevel error $(for m in sun stars day; do for sc in globe island; do echo -i out/sky-$m-$sc.png; done; done) -filter_complex "[0][1][2][3][4][5]hstack=6" out/draft.png
