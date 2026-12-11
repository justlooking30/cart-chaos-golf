# Game code

The game has no build step. These are plain `<script>` files (not ES modules), so the game still runs when
`index.html` is opened straight from disk. Their top-level `const`, `let` and `function` declarations share one global
scope, so code in one file can use anything declared in another. `index.html` loads them in this order:

| File | What it holds |
| --- | --- |
| `core.js` | Small shared helpers: `$`, `clamp`, `lerp`, `wrap`, `rng`, direction vectors |
| `data.js` | Course data (`HOLES`, `COAST_HOLES`, `CLUBS`, `SURF`) and Daisy's lines (`LINES`) |
| `scene.js` | Renderer, camera, sky dome, lights, procedural textures, distant hills |
| `course.js` | Building a hole: terrain heights, bridges, hills, coast, trees, grass, water, rocks, `loadHole()` |
| `cliffside.js` | Cliffside Links holes 4 to 9 (`CLIFF_HOLES`, pushed onto `COAST_HOLES` after holes 1-3 in `data.js`) and their scenery: dunes (`duneAt`, `dunePaint`) and striped aim markers (`cliffBuild`). Extra hole fields: `dunes`, `markers`, `route`, `minWind`, `camLift`, `knoll` |
| `world.js` | Endless world: terrain chunks streamed around the viewer (`W`, `worldUpdate()`) |
| `cart.js` | Ball, aim guide, the cart and Daisy (`makeGirl()`, `poseGirl()`, `cartDrive()`) |
| `synth.js` | All generated sound: WebAudio graph, Music and Effects volumes, `sfx`, the music sequencer and its six tracks, ambience beds, engine (see `docs/audio.md`; `audiotest.html` auditions it) |
| `audio.js` | Daisy's voice packs (`voices/*.js`), browser speech (`speak()`, `say()`) and audio interruption handling |
| `golf.js` | Game state `G`, starting holes, aiming, the swing meter, ball flight and scoring a shot |
| `encounters.js` | Daisy between shots: congratulations, chases, running you over, stealing her cart |
| `drive.js` | Free Drive physics, airtime and jumps |
| `drinks.js` | Drinks on demand and Daisy's drinks station: cups, ice, pours, garnishes, cigars |
| `fishing.js` | The amphibious cart (pontoons, outboard, wake) and fishing from the boat |
| `ui.js` | Scorecard, keyboard/mouse/touch input, HUD |
| `flight.js` | Cart flight: boost past 120 mph in Free Drive and the cart unfolds wings and flies (arcade flight, landing, soft world edge); drive.js calls `flightUpdate()` |
| `challenges.js` | Free Drive progression: challenges that unlock a radio, horns, nitro, paints, a rod and a crash replay, the gate time trial with ghost and leaderboard (shared via the artifact db, local fallback), and the Goals panel |
| `eject.js` | Free Drive crashes at 60 mph or more: passengers and the camera are thrown out, tumble as a simple ragdoll, get up and rejoin the cart |
| `damage.js` | Optional damage mode: dents, injuries, yelps, smoke and stars |
| `range.js` | Difficulty levels (`DIFFS`), the shot tracer and the driving range (`startRange()`) |
| `island.js` | The secret island (Lava Lagoon): the island hole and its terrain hooks (`isleShape`, `isleColor`, `H.isle`), palms, tiki torches, the volcano with smoke, the ring of cliffs, the reef that turns boats back, the flight rules |
| `isleplay.js` | The island visit: landing and welcome scene, Flo and Island Paul, the lei, the lock on leaving, Lava Lagoon with Flo as host, the Aloha goal and cosmetics, flying home, Exit to title |
| `gardens_data.js` | Sunny Hilltop Putting Gardens data (#148): the 18 putt-putt holes (`GD_HOLES`: outline, rails, obstacles, par), Daisy's three sisters (`GD_SIS`: Flo, Pippa, Willow, their looks and lines) and the 18 jokes (`GD_JOKES`). Loaded before `volcano.js` |
| `volcano.js` | Sunny Hilltop Putting Gardens (#120, #131): fly down into the volcano's crater and a warp takes you to 18 putt-putt holes (`VOLC_HOLES = GD_HOLES`). Wraps `heightAt`, `surfAt`, `holeDone`, `enterAim` and the flight / tick hooks while `G.volc` is on (nothing in other files changes); the scorecard, the best score (`ccg-volcano-best`) and the exits (Fly home, Exit to title). Test hooks: `VOLC`, `volcBegin()`, `volcStartHole(i)` |
| `gardens.js` | The putt-putt part of the gardens (#148), loaded after `volcano.js`: the carpet and low rails (the ball rebounds off them, `stepBall` runs in sub-steps), posts, sliding and swinging bumpers, a pinwheel, windmill sails and a drawbridge that block the way in turn, tunnels, ramps, a banked curve, painted lava that sends the ball back to the tee, the route finder behind the aim ring (`gdRoute`), and the three sisters (standing beside the hole, reacting to putts, introductions, a joke at each tee, each with her own voice pack loaded only when the gardens open). Test hooks: `GD`, `gdRoute()`, `gdInside()` |
| `online.js` | Online 1v1 (#167), after `progress.js`: "Online match" on the title (hidden unless the page runs inside the claude.ai artifact runtime, `window.claude`). A host and a friend join the runtime's `room` capability under `ccg-match-<code>` (4 letters); lobby (nickname, Ready, the host's course / round / level, which the guest's game follows), then a turn-based match: each player swings on their own device, emits the shot (`shot`), the other screen replays the ball to the reported rest spot. The host keeps the authoritative record (`state`, resent on `sync` and whenever someone joins), whoever is farther from the hole plays next (ties: host). Topics: `state`, `shot`, `cue`, `sync` (lobby details are presence). Wraps `startHole`, `ballStop`, `afterShot`, `hit`, `swingPress`, `backToTitle`; small guarded hooks in `main.js` (`onlTick`), `ui.js`, `golfmenu.js`, `progress.js` (`progOnlineMatch`). Test: `tests/online_1v1.test.js` with the fake room in `tests/lib_online_room.js` |
| `clubhouse_interior.js` | Clubhouse interior (#185), after `golfmenu.js`: the lobby, two golf-simulator bays and the sauna, behind the first tee. The interior is its own three.js scene (`models/clubhouse_interior.glb.js`, built by `tools/build_clubhouse_interior.py`), fetched the first time the player goes in (`clubLoad`), with a plain-panel fallback if it cannot load. The bays draw the real course (or the range) into a render target that is the impact screen: the swing meter, physics and wind are the game's own; `hit` and `ballStop` are wrapped for launch data and for the simulator rules (range, closest to the pin, long drive, a hole; one or two players taking turns in Bay 1 / Bay 2). `main.js` calls `clubRender` instead of the plain render while `CLUB.on`. Bests live in `PROG.sim` (`progress.js`, apart from course bests). The sauna (heat meter, ladle and steam, the sand timer, the Relaxed bonus = the next 3 swings run steadier via `G.perks.steady`, a funny "Too hot!" exit) and its synthesised hiss / crackle / creak (`sfx.hiss`, `sfx.crackle`, `sfx.creak` in `synth.js`). Door: `CI_DOOR` (the first Cliffside tee, `E` / button). Test: `tests/clubhouse_interior.test.js` |
| `family.js` | Family / Classic golf: swaps Daisy's lines and text when the mode changes (`famApply`) and shows the first-launch choice. The mode, the parent gate and the adult toggles live in `adult.js` (`famOn()`, `setMode()`) |
| `guided.js` | Guided first hole (#146): first-launch "Play your first hole" offer, the prompt strip, gentler first chase, "You're ready" card, Settings > Replay tutorial. Flag `ccg-guided` (`pending` / `done`); set it to `done` to skip the offer in tests. Wraps `holeDone`, `startEncounter`, `startHelpUp` and `backToTitle` |
| `main.js` | Main loop (`frame()`) and start-up; also exposes `window.__golf` for tests |

## Load order rules

A file can call functions from any file inside functions and event handlers, because those run after everything has
loaded. Code that runs at the top level of a file, while it loads, can only use what earlier files (or earlier lines of
the same file) declared. For example, `scene.js` can build textures with `canvasTex()` only because it is declared
above that code. Event handlers set up while loading must wrap calls into later files, as `ui.js` does with
`$('rangeBtn').onclick = () => startRange();` (assigning `startRange` directly would fail, because `range.js` has not
loaded yet). Keep start-up code (`loadHole(0)`, `requestAnimationFrame(frame)`) in `main.js`, which loads last.

When adding a file, add its `<script>` tag to `index.html` in the right place and start it with `'use strict';`.
- Round length (#142): `G.len` is `'quick'`, `'front3'` or `'full9'` (`ROUND_LENS`, `roundCount()` in `audio.js`; chosen on the title screen, saved as `ccg-len`, and saved with the round in `ccg-round`). `curHoles()` returns `HOLES` / `COAST_HOLES` cut to that many holes, so every list holds the holes in play order and the first three never change. Optional hole fields used by the Parkland back six: `mounds` `[[x, z, r, h]]` (raised ground, `moundAt()` in `course.js`), `plant` `[[x, z]]` (hand-placed trees), `marker` `[x, z]` (a tall striped marker for a blind green), `aim` (where the tee shot points).
- `paulrun.js` (after `paul.js`): Daisy runs Paul over after his bad shots in Vs Paul. Hooks: `paulBallStop()`, `updatePaul()` and `paulFrame()` in `paul.js`.

- `dailycore.js` / `daily.js`: the Daily Challenge. One seeded Time Trial track per UTC day (same for everyone), a per-day shared board `daily-<YYYY-MM-DD>` (claude.ai) or a local best (`ccg-daily`), a title button and a short results card. A run is a Time Trial run with `TT.run.daily` set; `ttFinish` hands it to `dailyFinish`.
- `progress.js` (after `caddy.js`): golf progression (#145). One versioned localStorage record, `ccg-progress` (each section is checked on its own, so a damaged one resets alone): best score per course / round length / difficulty (key `course|len|diff`, where `len` is the title's round-length setting `G.len`: `front3` or `full9`; never the number of scores, so a match that ends early is not a shorter round), best score per hole, career stats (rounds, birdies, longest drive and putt, fairways and greens, water, chases, drinks or snacks, match record vs Paul, Daily Challenges and streak), golf goals (`PROG_GOALS`, Classic and Family lists) with cosmetic unlocks (ball colours, tracer colours, a golden flag, cart paints added to `PAINTS`), and a handicap from the last eight full rounds. It wraps existing functions (`holeDone`, `ballStop`, `runOver`, `startSteal`, `chooseDrink`, `dailyFinish`...) and adds a "Stats & goals" sheet from the title line, "New best!" on the scorecard and a Golf section in the Free Drive Goals panel. Small guarded hooks elsewhere: `progTracerRGB` (range.js), `progFlagCol` (flag.js), `progEvent('escape')` (encounters.js), `chPaintOk` (challenges.js). Test: `tests/progression.test.js`.
