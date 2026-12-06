# Tools

Scripts used to build Cart Chaos Golf's assets. Install the tooling with `setup_env.sh`: Blender, the MakeHuman
add-on (MPFB) with free CC0 and CC-BY asset packs, the Kokoro text-to-speech model, and three.js r128 for headless
tests.

- `build_daisy.py`: builds Daisy in Blender with MakeHuman and exports a rigged `.glb` and preview renders.
  Run it with `DAISY_H=0.42 HAIR=ponytail01 blender -b --factory-startup --python tools/build_daisy.py -- OUTDIR`.
- `build_voices.py`: records Daisy's lines (`daisy_lines.json`) with Kokoro into `voices/voice-heart.js` and
  `voices/voice-nicole.js`. Run it with `cd /opt/ccg/kokoro && ./venv/bin/python -I <repo>/tools/build_voices.py
  /opt/ccg/kokoro <repo>/tools/daisy_lines.json <repo>/voices`.
