# Tools

Scripts used to build Cart Chaos Golf's assets. Install the tooling with `setup_env.sh`: Blender, the MakeHuman
add-on (MPFB) with free CC0 and CC-BY asset packs, and the Kokoro text-to-speech model. three.js r128 is vendored in `vendor/three`, so the headless tests need nothing
from `/opt`.

- `build_clubhouse.py`: builds the Kittiwake Links clubhouse (`models/clubhouse.glb`): a made-up, grand country club (a brick two-storey hall with a columned portico, clock tower, slate roofs, wings with balconies, a fountain court and an awning terrace), all original geometry and painted textures (numpy), no downloaded assets and no real club's name or logo.
  A one-and-a-half-storey clapboard building with a shingled roof, dormers, chimney and framed windows, a covered veranda (posts, balusters, chairs), steps, a flagstone patio with a low wall,
  lanterns, tables, umbrellas and planters, the sign (modelled lettering), a flagpole and four parked carts. Parts are named `near_<material>`, `hi_<material>` (small detail, hidden in LOWQ),
  `far_<material>` (a 2k-triangle stand-in for distance) and an empty `door`. Metres; the front (veranda and patio) is +Z in the GLB. Run
  `blender -b --factory-startup --python tools/build_clubhouse.py -- OUT.glb [RENDER_DIR]` (`NORENDER=1` skips the previews, `SAMPLES=n`), then
  `python3 tools/glbslim.py OUT.glb models/clubhouse.glb 512 256 && python3 tools/glb2js.py models/clubhouse.glb`. `js/clubhouse.js` loads it in the background and keeps a procedural stand-in until it is in.
- `build_daisy.py`: builds Daisy in Blender with MakeHuman and exports a rigged `.glb` and preview renders.
  Run it with `DAISY_H=0.42 HAIR=ponytail01 blender -b --factory-startup --python tools/build_daisy.py -- OUTDIR`.
- `build_daisy_glb.py`: builds the shipped Daisy (`models/daisy.glb`). Run it with
  `blender -b --factory-startup --python tools/build_daisy_glb.py -- OUTDIR` (a `daisy.glb` lands in OUTDIR, already slimmed by `glbslim.py`), then
  `cp OUTDIR/daisy.glb models/ && python3 tools/glb2js.py models/daisy.glb`.
- **Family-mode Daisy** (`models/daisy_family.glb.js`, which sets `window.CCG_MODELS['daisy_family']` and the alias `window.CCG_MODELS.daisyFamily`): the same script with `FAMILY=1`, via `tools/build_daisy_family.sh`.
  Same MPFB `game_engine` rig and bone names as Daisy, so `glbSync`, `ikArm` and `mixAfterSync` work unchanged. It has MakeHuman's neutral adult
  proportions (no bust, hip, waist or leg targets: only her face and neck shaping is kept), a short-sleeved collared polo in the cart's trim blue,
  navy capri pants (mid-calf), and the same hair, shoes, visor and sunglasses as Daisy. The exact command:
  `FAMILY=1 blender -b --factory-startup --python tools/build_daisy_glb.py -- OUTDIR && cp OUTDIR/daisy_family.glb models/ && python3 tools/glb2js.py models/daisy_family.glb`
  (`tools/build_daisy_family.sh [OUTDIR]` does all three). The capris are original geometry: a copy of the body's own hip-to-mid-calf surface, pushed
  out about 7 mm along the normals, thickened at the hem and given the body's skin weights, so they bend with the hips and knees exactly like the legs
  (no clipping on the cart seat). The polo is the CC0 "Male polo shirt" fitted to her body and tinted.
- `preview_poses.py`: renders stand, seated, serve, walk and help-up previews of a rigged Daisy `.glb` in Blender:
  `blender -b --factory-startup --python tools/preview_poses.py -- models/daisy_family.glb tools/renders/daisy_family`.
- `check_daisy_family_ingame.js`: headless Playwright check that serves `daisy_family.glb.js` to the game as Daisy (nothing in the game is changed), runs her
- `build_bartender_glb.py`: Gus Mulligan, the clubhouse bartender (#210): MakeHuman (MPFB) middle-aged base, shirt-and-jeans outfit, oxford shoes, auburn hair, plus an original apron and handlebar moustache built in the script (weighted to the same rig as Paul and Daisy). `blender -b --factory-startup --python tools/build_bartender_glb.py -- OUTDIR` (`NOPREVIEW=0` also renders two stills), then `python3 tools/glb2js.py OUTDIR/bartender.glb` after copying it to `models/` (the script already slims the textures). The game loads `models/bartender.glb.js` only inside the clubhouse (`js/clubhouse_people.js`).
- `build_clubhouse_interior.py`: the clubhouse interior (#185): a lobby with a pro-shop counter, two simulator bays (mat, impact screen, projector, launch monitor) and a sauna annex (benches, stove with hot stones, bucket and ladle, thermometer, sand timer, two cartoon robed figures). Everything is original geometry and generated textures: no asset pack, no brands or logos. Run it with
  `NORENDER=1 blender -b --factory-startup --python tools/build_clubhouse_interior.py -- OUT.glb` (without `NORENDER=1` it also renders Cycles stills of the rooms into `tools/renders/`), then
  `python3 tools/glbslim.py OUT.glb models/clubhouse_interior.glb 512 256 && python3 tools/glb2js.py models/clubhouse_interior.glb`. The game loads `models/clubhouse_interior.glb.js` only when the player first goes inside (`js/clubhouse.js`). Named parts the game drives: `screen_bay1/2`, `bar_menu_board` (today's menu, drawn by `clubhouse_people.js`), `lm_bay1/2`, `board_lobby`, `sand_top`, `sand_bot`, `thermo_fill`, `ladle`, `steam_origin`, `daisy`, `paul`.
  good-shot visit, a drink serve and a Free Drive ride at desktop and phone sizes, and saves screenshots: `node tools/check_daisy_family_ingame.js OUTDIR`.

### Asset credits for the Family-mode Daisy

All from the MakeHuman community asset packs (http://www.makehumancommunity.org/). Nothing models a real person and none carries a brand logo.

| Asset | Creator | Licence | Link |
| --- | --- | --- | --- |
| Polo t-shirt (`namuhekam_male_polo_shirt`, retextured to the cart blue) | namuhekam | CC0 | http://www.makehumancommunity.org/node/2909 |
| Capri pants | original geometry built from the body surface by `build_daisy_glb.py` | n/a | n/a |
| Tennis shoes (`punkduck_tennis_shoes`) | punkduck | CC-BY | http://www.makehumancommunity.org/node/748 |
| Sun visor (`punkduck_sun_visor_sports_visor`) | punkduck | CC-BY | http://www.makehumancommunity.org/node/694 |
| Ladies sunglasses (`elvs_ladies_sunglass1`) | Elvaerwyn | CC-BY | http://www.makehumancommunity.org/node/1414 |
| Ponytail hair, eyes, eyebrows, eyelashes, skin | MakeHuman system assets | CC0 | http://www.makehumancommunity.org/ |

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
- `dump_race_lines.js` + `build_race_voice.py`: Cart Race banter (Paul and Flo, Classic and Family lines from `js/racedata.js`). `node tools/dump_race_lines.js` writes `race_lines.json`; `build_race_voice.py <model.onnx> <voices.bin> race_lines.json voices` records them with Kokoro-82M (Paul `bm_george`, Flo `af_bella`, via kokoro-onnx and its `voices-v1.0.bin`) into `voices/voice-race.js` (`window.RACE_CLIPS = {paul, flo}`). `tests/cart_race.js` fails if a line has no clip.
- `dump_gardens_lines.js` + `build_gardens_voices.py`: the Putting Gardens sisters (#148). `node tools/dump_gardens_lines.js > tools/gardens_lines.json` collects every line from `js/gardens_data.js` (cheers, groans, introductions, the 18 jokes); `build_gardens_voices.py` records them with Kokoro (Apache-2.0) into `voices/voice-flogarden.js` (Flo, af_bella), `voice-pippa.js` (Pippa, af_sky) and `voice-willow.js` (Willow, bf_emma): `cd /opt/ccg/kokoro && ./venv/bin/python -I <repo>/tools/build_gardens_voices.py /opt/ccg/kokoro <repo>/tools/gardens_lines.json <repo>/voices` (needs `model.onnx` and the three voice `.bin` files, see setup_env.sh). Change a line, re-dump, re-record.
- `tests/secret_island.js`: flies to the secret island for real (desktop and phone), plays Lava Lagoon, checks the lock, the boat current and Exit to title. `SHOTS=1` writes screenshots to `docs/shots/secret-island/`.
- `tests/voice_coverage.test.js`: fails if any spoken line (static literals in speech calls, plus every line table incl. the Family set) has no recorded clip.

- `tests/match_play.test.js`: match play against Paul (#108): status maths, early finish ("You win 2 and 1"), halves, the scorecard / HUD text and the stake (drinks on the loser in Classic, lemonades in Family). `build_voices.py ... --merge` records only the lines a voice pack is missing.
