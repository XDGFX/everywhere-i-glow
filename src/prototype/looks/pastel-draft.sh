#!/bin/sh
for m in soft deep; do for sc in globe island; do MOOD=$m timeout 60 blender -b -P pastel.py -- clay $sc ${1:-50} ${2:-32} 2>&1 | grep -E 'Error|line ' ; done; done
ffmpeg -y -loglevel error $(for m in soft deep; do for sc in globe island; do echo -i out/pastel-$m-$sc.png; done; done) -filter_complex "[0][1][2][3]hstack=4" out/draft.png
