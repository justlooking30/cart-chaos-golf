#!/bin/sh
# Optimise character/prop GLBs for streaming (#186): shrink textures (tools/slim_tex.py), then meshopt-compress geometry with gltfpack (MIT, npm "gltfpack").
# Node names and materials are kept (the game finds bones, wheels and parts by name); positions stay float32, normals/UVs are quantised.
# usage: tools/optimize_models.sh models/daisy.glb [models/paul.glb ...]   (rewrites each .glb and its .glb.js base64 wrapper)
set -e
for f in "$@"; do
  tmp=$(mktemp -d); python3 "$(dirname "$0")/slim_tex.py" "$f" "$tmp/t.glb"
  npx --yes gltfpack@1.3.0 -i "$tmp/t.glb" -o "$tmp/o.glb" -c -kn -km -ke -vpf -vtf -vn 10
  cp "$tmp/o.glb" "$f"; rm -rf "$tmp"; ls -l "$f"
done
python3 "$(dirname "$0")/glb2js.py" "$@"
