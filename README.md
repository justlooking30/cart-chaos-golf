# Cart Chaos Golf

Cart Chaos Golf is a first-person golf game over one, three or nine holes, built with three.js r128 from cdnjs. There is no build
step: open `index.html`, which loads `css/style.css` and the game scripts in `js/` (see `js/README.md` for what each
file holds). You aim with ← / →, pick a club with ↑ / ↓ and swing with a
three-press meter (start, power, accuracy). After a good shot Daisy, the cart girl, drives up to congratulate you. After a
bad one (water, sand, out of bounds, the rough, a shank or a tree) she tries to run you over with her golf cart. You can
escape by hiding behind a tree trunk until she loses track of you, or by stealing her cart (E) while it is slowed down.
If she runs you over, you lose your turn (+1 stroke), but she feels bad: she climbs out, helps you up off the ground (Space or tap to take her hand) and drives you to your ball in the cart (Space or Esc skips). V turns her voice off and M mutes all sound.
Daisy has two natural voices, Heart (warm) and Nicole (soft), picked in Settings (if the recorded voices cannot load, the device's
own speech steps in quietly). Her lines are pre-recorded MP3 clips in `voices/voice-heart.js` and `voices/voice-nicole.js`,
generated with the open-source Kokoro-82M text-to-speech model (Apache-2.0), and only the chosen voice is loaded.
There is one course of 18 holes (#201): the front nine are the Parkland holes and the back nine the coastal ones (Cliffside). The round is picked under Round options on the title screen and remembered (`ccg-len`): Quick (the one short Warm-Up hole), Front 9 (the default), Back 9 or Full 18; the 18-hole scorecard has Out, In and Total. Older saves are moved over: best scores keep their records (old Cliffside Full 9 -> Back 9, Parkland Full 9 -> Front 9, the old Front 3 rounds stay as their own records), a saved round resumes at the same hole, and an online match from an older game is read as the same holes (a Front 9 or Back 9 is still sent in the old form, Full 18 needs an updated game). Parkland has nine holes (par 35): the three originals, then Lily Pad (an island green), Twin Pines (the fairway splits round a grove and a pond), Over the Top (an uphill par 3 that is blind from the tee), Gambler's Cut (a short risk-reward par 4 over a pond), Timber Run (a tight chute through the trees) and Bogey Falls (a par 5 with a stream across the middle and a pond in front of the green). The scorecard, the HUD counter ("Hole 4 of 9"), resume, match play against Paul (it can end early, "5 and 4") and the tests all follow the round length.
The front nine, Parkland, has tree-lined holes with a pond and a dogleg, and the back nine, Cliffside
Links, an original clifftop course where the ocean is a hazard. It has a par 3 across a rocky cove from an elevated tee,
with windswept cypresses, sea stacks and surf. Cliffside is nine holes (par 35): the cliff-edge fairway of Tern Point, the downhill Shell Beach, the blind dune drive of Heron Dunes, the Mussel Cove carry, the headland green of Gannet Head and the par 5 round Cormorant Bay (`js/cliffside.js`; the cliff holes bring a steady sea wind). Press O (or the pink button) to order a drink from Daisy at any time:
she drives over and hands it to you, and it is on the house (members' privileges); only a cigar is still charged. A sports drink doubles your sprint in the next chase
and cold brew slows the swing meter for your next shot.
The back of Daisy's cart is now a proper drinks station: an open ice bin full of ice with bottles and cans in it, an ice
scoop, a stack of clear cups, a garnish tray of lime and lemon, and a cedar cigar box with a lighter. When you order, she
swivels round on the seat and makes it in front of you: she takes a cup from the stack, scoops ice into it (you hear it
clink), pours from a bottle in the drink's colour, adds a garnish and a straw, then hands it over. On the course the
camera steps round to watch; in Free Drive she does it from the passenger seat, reaching back to the station, and the
chase camera swings round when you slow down. The menu adds Daisy's Special, the Cart Path Cooler (her own invention:
watermelon, cucumber, honey-lime, a splash of gin and soda, with mint), the Transfusion (vodka, grape juice, ginger ale
and lime) and a Virgin Transfusion. She also sells a cigar and a premium cigar from her cedar box and asks whether you'd
like it lit (Y or N): if you say yes she lights it with her lighter and hands it over trailing a little smoke. Everything
is on the house. Keys 1 to 9 and 0 pick the first ten menu items; ↑ / ↓ and Enter reach the rest.
Free drive (under "More ways to play" on the title screen) skips the golf: you drive Daisy's cart, with her riding shotgun, over a hilly course
with jump ramps down the fairway and bridges to launch off: a broken bridge over the pond (jump the gap), two bridges to
nowhere and a high viaduct that ends in mid-air. There is no speed limit. A beach runs along the east side of the map: drive into deep water and the cart sprouts
pontoons and an outboard and becomes a boat (drive back up the beach to roll out). In the boat, F casts a line: press F
again when the bobber dunks, then hold F to reel while keeping the line tension out of the red. Ocean and pond fish
differ, and your catch count and biggest fish are kept. W/S drive, A/D steer, Shift boosts, C switches between the chase and driver's-seat
cameras and Esc returns to the menu. Airtime and your best jump are tracked.
Cart Race (on the title screen) puts you in a cart against Paul and Flo for two laps of Paper Clip Park: a 3-2-1 start, six checkpoints a lap,
your place (1st / 2nd / 3rd), lap and checkpoint on the HUD, and a results screen with places and times. They are bumper carts: carts push and spin each other a little
(with a bump sound), and the AI drivers follow the racing line, ease off or speed up to stay in the race, nudge you now and then and recover on their own. The carts are
rigid bodies in the vendored cannon-es physics engine (MIT; fixed 1/60 s step, three RaycastVehicles on a heightfield of the course, static colliders for trees and curbs),
and the engine decides when one rolls: gentle driving never tips, but BOOST (which lifts the steering assist) with full lock, steep side slopes, curbs and hard side hits can.
A cart that has rolled shows a cartoon tumble and dizzy stars, then is back on its wheels at its last checkpoint after about 2 seconds. W/S drive, A/D steer, Shift boosts
(risky), C switches camera, Esc pauses. Family mode makes the bumps gentler and tones the banter down. `node tests/cart_race.js` covers it.

**Damage mode (optional, off by default):** switch "Damage & injuries" on from the title screen and the cart picks up dents, a cracked windshield, smoke and sparks (press R or the Repair button to fix it), while you and Daisy get cartoon bruises, dizzy stars, limps and yelps. Everything is slapstick with no blood, and it is all patched up between holes.
The world has no visible edge: beyond the hand-made course, rolling California hills, meadows and groves are streamed in as terrain chunks around the camera (three levels of detail out to the horizon, fading into the haze). Free drive has no boundary at all, so you can drive for ever, with the coast and ocean continuing along the east side for beach, boat and fishing anywhere; out-of-bounds stakes still apply in golf.
The title screen has a Difficulty selector: Easy (the default), Normal and Pro, remembered in localStorage. Easy runs the
swing meter at 0.65x speed with a much wider white zone, gentler hooks and slices, smaller direction errors, shanks only
on extreme early swings and a slightly longer roll in the rough; Normal is the classic behaviour; Pro is a faster meter
with a narrow zone and stronger curves. A shot tracer (on by default, switch on the title screen) draws a glowing
broadcast-style line along the ball's flight and fades a few seconds after it lands.
Driving range (under "More ways to play") gives you unlimited balls from a mat: pick any club and the ball resets after every
shot. A wide mowed landing area has yardage target greens with flags at 50, 100, 150, 200 and 250 yds, distance signs and
trees along the sides. Each shot shows its carry, total distance, offline distance left or right and the nearest
target, plus a session summary (shots, longest carry, best accuracy) and the last few shots. Daisy never chases you at the
range; she only stops by now and then to say something nice. Esc or the Menu button returns to the title.

Paul is a second character, picked on the title screen. "Vs Paul" (Golf partner) makes the round a match: Paul plays his own ball
(orange, with a marker) and takes a simulated shot after each of yours, using the same ball physics, clubs, hazards and
penalties. He picks a club for the distance with a little randomness, so he scores around par to bogey. The camera cuts to
him for a short swing and follows his ball, then returns to you; his strokes show in the HUD and as a second scorecard
column with the match result at the end. Daisy still only reacts to your shots. "Passenger: Daisy / Paul" (title screen, or
the button in the Free Drive HUD) swaps who rides shotgun, with the same lean-in-turns and arms-up-in-the-air poses.
Paul is a procedural stand-in figure (`makeGuy()`, same joint layout as Daisy). To use a real model, drop a skinned glTF at
`models/paul.glb` (MakeHuman "game_engine" rig, bones such as `pelvis`, `spine_01`..`spine_03`, `upperarm_l`, `thigh_l`;
faces +Z, any scale: it is resized to 1.83 m with its feet on the ground). It is fetched only when Paul is selected, the
stand-in's joint rotations are retargeted onto its bones, and if the file is missing or cannot load (for example from
`file://`) the stand-in is kept silently. Paul is a British man. His lines are Kokoro clips (voice `bm_george`, British English `en-gb`; Kokoro-82M, Apache-2.0) in `voices/voice-paul.js`
(`window.PAUL_CLIPS`), loaded as soon as you pick him, with an en-GB male browser voice (iOS "Daniel" or "Arthur") as the fallback.
Rebuild with `tools/build_paul_voice.py` (lines in `tools/paul_lines.json`) and check coverage with `tools/check_paul_voice.js`.
Paul's white-and-navy golf cap is an original, unbranded model made in `tools/build_paul_glb.py` (crown plus curved brim, weight 1 on
the head bone; no MakeHuman hat asset is used, so it needs no credit), and the stand-in wears a matching one.
When Paul hits a bad shot (water, out of bounds, sand, rough, shank or tree), Daisy comes for him (`js/paulrun.js`): spectator camera, a short chase, then about 70% of the time WHAM (+1 stroke for Paul, she helps him up and drives him to his ball) and about 30% he escapes behind a tree. Space, Enter, Esc or a tap skips it.

Leaderboard names are filtered (`js/namefilter.js`): on entry (rejected with "Pick another name", or press the dice button for a random preset such as "Cart Crasher") and again when names are read from the shared board, so a name written by another client shows as a stable "Golfer 1234" while the score stays. Names are normalised (case, spaces, punctuation, repeated letters, leetspeak, Unicode lookalikes) and matched as substrings against a small blocklist, with an allowlist for innocent names like "Cassidy" or "Dickens". The blocklist is trimmed from the LDNOOBW "List of Dirty, Naughty, Obscene, and Otherwise Bad Words" (https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words, CC-BY-4.0), plus added slurs, hate terms and impersonation names. Tests: `node tests/namefilter.test.js` and `node tests/leaderboard-filter.test.js` (headless Playwright).

**Progression.** The title's Stats button opens the Stats & goals sheet (the handicap and "Goals n/10" line is at its top, and Family mode shows no handicap): golf goals that unlock ball colours, shot-tracer colours, a golden flag and cart paints (all cosmetic, none change difficulty), career stats, your best round for each course, round length and difficulty, and your best score on each hole. "New best!" shows on the scorecard, and your bests sit under the course picker in Round options. The handicap is your average score to par over your last eight full rounds, scaled to 18 holes. All of it stays in this device's localStorage (`ccg-progress`). See `js/progress.js`.

## CI (optional)
GitHub Actions smoke tests (`.github/workflows/tests.yml`, Playwright, headless Chromium) are not a required check. Start them from the Actions tab (tests > Run workflow), or add the `needs-ci` label to a pull request that was not tested ahead of time.

## Credits and licences

The same credits are in the game: title screen > **About**. Privacy: see [PRIVACY.md](PRIVACY.md).

**Characters.** Daisy and Paul are built in Blender with [MakeHuman](http://www.makehumancommunity.org) and the MPFB2 add-on (`tools/build_daisy_glb.py`, `tools/build_paul_glb.py`; assets installed by `tools/setup_env.sh`). The base mesh, rig, skins, hair, eyes and eyebrows are CC0 from the MakeHuman community, and so is Paul's polo shirt (namuhekam). These clothing assets are CC-BY and are credited here as the licence requires; they were fitted to the characters and their colours adjusted:

| Asset | Used for | Creator | Licence | Source |
|---|---|---|---|---|
| Ladies tank 1 (`elvs_ladies_tank1`) | Daisy's top | Elvaerwyn | CC-BY | http://www.makehumancommunity.org/node/1447 |
| Ladies sunglass 1 (`elvs_ladies_sunglass1`) | Daisy's sunglasses | Elvaerwyn | CC-BY | http://www.makehumancommunity.org/node/1414 |
| Pleated mini skirt (`mtknife_pleated_mini_skirt`) | Daisy's skirt | MTKnife | CC-BY | http://www.makehumancommunity.org/node/1961 |
| Sun visor / sports visor (`punkduck_sun_visor_sports_visor`) | Daisy's visor | punkduck | CC-BY | http://www.makehumancommunity.org/node/694 |
| Tennis shoes (`punkduck_tennis_shoes`) | Daisy's and Paul's shoes | punkduck | CC-BY | http://www.makehumancommunity.org/node/748 |
| Male trouser short 2 (`elvs_male_trouser_short_2`) | Paul's shorts | Elvaerwyn | CC-BY | http://www.makehumancommunity.org/node/1806 |



**Voices.** Daisy's and Paul's lines are recorded with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0, by hexgrad; voices `af_heart`, `af_nicole`, `bm_george`) through `kokoro-onnx`; see `tools/build_voices.py`.

**Code and fonts.** three.js r128 and its GLTFLoader (MIT), and the Fredoka and Nunito fonts (SIL OFL 1.1), are vendored under `vendor/`; the game has no network dependencies at load. Licence texts are in `vendor/LICENSES.md`.

**Name filter.** `js/namefilter.js` uses a hand-trimmed subset of the [LDNOOBW](https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words) word list (CC-BY-4.0).

The cart, the music and the sound effects are original (generated in code).

**The title screen.** One big **Play** button remembers the round you last chose and shows it on a second line ("Front 9 · Easy", "Full 18 · Normal · vs Paul"). Under it, **More ways to play** opens a sheet with Free drive, Time Trial, Driving range, Daily challenge and Online match (nothing is locked), and **Round options** folds out Round (Quick, Front 9, Back 9, Full 18), Partner and Level. Scores, Stats, Help, Settings and About are the small icons below. The game modes are called **Family** and **Full chaos** everywhere. Tests: `tests/title_redesign.js`.
