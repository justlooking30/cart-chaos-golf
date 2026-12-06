#!/bin/bash
# Builds the Family-mode Daisy: models/daisy_family.glb + models/daisy_family.glb.js (window.CCG_MODELS.daisyFamily).
# usage: tools/build_daisy_family.sh [OUTDIR]   (needs the tooling from tools/setup_env.sh)
set -e
R="$(cd "$(dirname "$0")/.." && pwd)"; O="${1:-$(mktemp -d)}"; mkdir -p "$O"
FAMILY=1 blender -b --factory-startup --python "$R/tools/build_daisy_glb.py" -- "$O"
cp "$O/daisy_family.glb" "$R/models/daisy_family.glb"
python3 "$R/tools/glb2js.py" "$R/models/daisy_family.glb"
