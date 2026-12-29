#!/bin/bash
# codifica os quadros de cada tomada (/tmp/trailer-frames/<cena>) em remotion/public/takes/<cena>.mp4
cd "$(dirname "$0")/../.."
mkdir -p remotion/public/takes
for d in ${TRAILER_OUT:-/tmp/trailer-frames}/*/; do
  n=$(basename "$d"); [ -n "$1" ] && [ "$1" != "$n" ] && continue
  ffmpeg -loglevel error -y -framerate 30 -i "$d/f%05d.jpg" -c:v libx264 -preset medium -crf 15 -g 15 -pix_fmt yuv420p -an "remotion/public/takes/$n.mp4" && echo "$n ok"
done
