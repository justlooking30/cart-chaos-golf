# Audio

Everything you hear is generated in code (`js/synth.js`) with WebAudio. There are no recordings, nothing is downloaded, and the whole thing is about 30 KB of source, so the game still runs from `file://`. Daisy's, Paul's and Flo's voices are the only recordings (`voices/*.js`, see `js/audio.js`).

**Nobody has listened to this yet.** It was built and checked by construction and by measurement (see Tests below), not by ear. Expect to tweak levels and melodies; the tables below say where.

## Auditioning everything

Open `audiotest.html` (from disk or the same server as the game), press any key or tap once, then click anything: every music track (start/stop, with tempo, key and loop length), the "chase ends" jingle, each ambience bed, every club hit and landing surface, and every sound effect by name. The Music / Effects Off / Low / High buttons and **M** work there as in the game.

## Volume and mute

Settings has **Music** and **Effects** (Off / Low / High, saved as `ccg-vol-music` and `ccg-vol-fx`; defaults Low and High). Effects also scales the ambience beds and the engine. **M** (or the Sound switch) silences everything. Daisy's voice has its own switch (V). Family and Classic use the same audio.

Mix, in `synth.js`: `MUSIC_BASE` (.26) and `AMB_BASE` (.5) set how loud music and ambience are against effects; `VOL_STEPS` sets what Low and High mean ([0, .5, 1]); `master` (.5) sits under a gentle compressor. While a voice line plays, music is ducked to 28 % and ambience to half, then eases back (`audioTick`).

## Music

Music is data: `MUSIC` in `synth.js`, one entry per track, 16 steps (sixteenth notes) per bar, 8 bars, fixed tempo and key, looping exactly. Parts: `lead` (note names such as `E5`, `.` rest, `-` hold), `chord` and `arp` (patterns over the bar's chord), `bass`, and `drum` rows. Chords are written as names (`C`, `Am`, `G7`) and voiced automatically. A malformed pattern throws when the page loads and `tests/sound.test.js` checks it. To change a tune, edit its `pat` strings; to change feel, edit `bpm`, the part `vol`s or the instrument.

| Track | Plays | Tempo, key, loop | Feel |
| --- | --- | --- | --- |
| `menu` Sunny Clubhouse | Title screen and menus | 84 bpm, C major, 22.9 s | Vibraphone tune, soft pad, plucked arpeggio, shaker and rim click |
| `golf` Fairway Breeze | Playing a hole | 72 bpm, G major, 26.7 s | Very calm: pad, slow pluck, sparse music-box notes, almost no rhythm |
| `chase` Daisy Pursuit | While Daisy chases you | 140 bpm, A minor, 13.7 s | Four-on-the-floor kick, backbeat snare, hats, staccato riff, pulsing bass. When the chase ends the sequencer fades to the round bed and plays a short rising C major jingle (`musicStinger`) |
| `drive` Open Road | Free Drive | 108 bpm, C major, 17.8 s | Whistle-like lead with vibrato, offbeat uke strums, walking bass, kick, shaker. A radio station (challenges.js) replaces it while on |
| `island` Lagoon Strum | The secret island | 100 bpm, C major, 19.2 s | Ukulele-like strums, marimba melody, wood block, shaker |
| `gardens` Hilltop Picnic | Sunny Hilltop Putting Gardens | 96 bpm, D major, 20.0 s | Music-box melody, plucked arpeggio, pad, shaker |

Which track plays is decided by `wantedTrack()`: title, gardens (`G.volc`), island (`G.secret` or `SI.on`), chase (`G.state === 'chase'`), Free Drive (`G.state === 'drive'`, unless the radio is on), otherwise the round bed. Tracks cross-fade (`fade` per track, seconds). Music starts only after the first tap or key (browsers require it), stops on mute or Music Off, and pauses with the page (`audioPause` suspends the context; the sequencer schedules nothing while it is not running).

Instruments (`INST`): `vibes`, `glock`, `marimba`, `pluck`, `uke`, `pad`, `bass`, `whistle`, `zip` (all filtered sine/triangle, with a little square in `zip`), and drums `kick`, `hat`, `shaker`, `rim`, `snare`, `wood`. Parts marked `echo` go through a dotted-eighth delay; every track has a small convolution reverb.

## Ambience

Beds are noise or oscillators through filters with slow swells, faded by where you are (`audioTick`, tune the numbers there and in `ambBuild`):

| Bed | When |
| --- | --- |
| Breeze | Everywhere except the title (stronger on the coast) |
| Birdsong (random chirps) | Parkland and the putting gardens, fading near the cliff edge |
| Surf and gulls | Cliffside, and in Free Drive louder as you near the cliff edge; the secret island |
| Volcano rumble | The secret island, and in Free Drive louder the nearer the volcano |
| Flight bed | Cart wings out. Three styles while the owner decides, `?flysound=a|b|c` in the URL (or `setFlySound('a')`; `audiotest.html` has buttons): **a** swoosh (smooth low-passed noise following airspeed and banking), **b** rocket (low rumbling thrust with soft crackle, swelling on climb/boost, easing on glide), **c** blend (default; light rumble under a quieter swoosh). Take-off and landing sounds match the style. Tune in `FLY_TUNE` / `FLY_MIX` / `flyFrame()` |
| Skid | Braking hard or swerving fast on the ground |
| Boat motor | Amphibious cart in the water (the engine also changes timbre) |

## Sound effects

All in `sfx` (same names the game has always called), built from `pt` (pitched tone), `nz` (shaped noise) and `tone`/`noise` (older helpers other files still call). Levels are the second argument of each call; change them there.

| Name | Sound | Called from |
| --- | --- | --- |
| `thwack` | Club impact by club: woods and driver (crack, ping, low thump), irons (click and ting), wedges (soft thump) | golf.js on a full swing |
| `putt` | Soft tick and roll-off | golf.js |
| `land` and `thud` | Ball landing by surface: turf, rough rustle, green, sand "fump". `thud` uses the surface when the ball is in flight, else a heavy thump | golf.js; `thud` also from cart landings, trees and ragdolls |
| `splash` | Noise swell and bubbles | water hazard, boats |
| `cup` | Ball rattles round the cup, then drops | holed |
| `cheer` | Crowd swell, claps and a bell run | great shots, escaping, goals |
| `horn` | Two toots | Daisy's warnings; the owner's chosen horns in `HORNS` are unchanged |
| `splat`, `bonk` | Run over; knock with a metal clank | encounters, crashes |
| `meter` | Swing meter tick | golf.js |
| `tap` | UI tap on menu buttons (played from audio.js) | all sheets and the title |
| `skid`, `reel`, `gull` | Tyre squeal (one-shot; the bed is in the ambience), fishing reel ratchet (repeats while reeling), one gull | ambience tick |
| `clink`, `rattle`, `pour`, `lighter` | Daisy's drinks (still defined in drinks.js, which overrides these) | drinks.js |
| Cart engine | Saw plus sub through a low-pass that opens with speed, with a chug; `main.js` still sets its pitch and level | every frame |

## Tests

`node tests/sound.test.js`: every sfx exists and plays on a mocked AudioContext; tracks compile and loop; music starts only after a gesture, stops on mute and Off, pauses when the tab is hidden, switches by scene (the chase ends with the jingle), ducks under voice lines; ambience follows the place; volumes persist.

`node tests/sound_render.test.js`: renders each track and effect offline and checks it is finite, audible, not clipping, has no DC offset and that tails decay, and prints a level table.
