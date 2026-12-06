# Tools

Scripts used to build Cart Chaos Golf's assets. Install the tooling with `setup_env.sh`: Blender, the MakeHuman
add-on (MPFB) with free CC0 and CC-BY asset packs, and the Kokoro text-to-speech model. three.js r128 is vendored in `vendor/three`, so the headless tests need nothing
from `/opt`.

- `build_daisy.py`: builds Daisy in Blender with MakeHuman and exports a rigged `.glb` and preview renders.
  Run it with `DAISY_H=0.42 HAIR=ponytail01 blender -b --factory-startup --python tools/build_daisy.py -- OUTDIR`.
- `build_voices.py`: records Daisy's lines (`daisy_lines.json`) with Kokoro into `voices/voice-heart.js` and
  `voices/voice-nicole.js`. Run it with `cd /opt/ccg/kokoro && ./venv/bin/python -I <repo>/tools/build_voices.py
  /opt/ccg/kokoro <repo>/tools/daisy_lines.json <repo>/voices`.
- `dump_voice_tables.js` + `check_voice_coverage.py`: coverage check for the recorded voices. `NODE_PATH=$(npm root -g) node tools/dump_voice_tables.js <repo> tables.json`
  evaluates the game's line tables in a headless page, then `python3 -I tools/check_voice_coverage.py <repo>/js voices tables.json` lists every
  spoken-line candidate with no clip (a few false positives from the static scan, such as identifiers passed next to `say(`, are expected).
  When you add or change a spoken line, add it to `daisy_lines.json` / `paul_lines.json` (with the right `angry` flag) and rebuild.
- `tests/voice_fallback.test.js`: loads the game headless, orders every drink (Footlong included), speaks every scripted line and fails if any of
  them falls back to the browser voice. `node tests/voice_fallback.test.js [game root]`.
- `build_flo_voice.py`: records Flo's lines (`flo_lines.json`, Kokoro voice af_bella) into `voices/voice-flo.js`. Island Paul's lines live in `paul_lines.json`; add new ones and run `build_paul_voice.py ... --merge` to record only the missing lines.
- `tests/secret_island.js`: flies to the secret island for real (desktop and phone), plays Lava Lagoon, checks the lock, the boat current and Exit to title. `SHOTS=1` writes screenshots to `docs/shots/secret-island/`.
- `tests/voice_coverage.test.js`: fails if any spoken line (static literals in speech calls, plus every line table incl. the Family set) has no recorded clip.
