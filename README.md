# Cart Chaos Golf

Cart Chaos Golf is a first-person golf game over three holes, built with three.js r128 from cdnjs. There is no build
step: open `index.html`, which loads `css/style.css` and the game scripts in `js/` (see `js/README.md` for what each
file holds). You aim with ← / →, pick a club with ↑ / ↓ and swing with a
three-press meter (start, power, accuracy). After a good shot Daisy, the cart girl, drives up to congratulate you. After a
bad one (water, sand, out of bounds, the rough, a shank or a tree) she tries to run you over with her golf cart. You can
escape by hiding behind a tree trunk until she loses track of you, or by stealing her cart (E) while it is slowed down.
If she runs you over, you lose your turn (+1 stroke), but she feels bad: she climbs out, helps you up off the ground (Space or tap to take her hand) and drives you to your ball in the cart (Space or Esc skips). V turns her voice off and M mutes all sound.
Daisy has two natural voices, Heart (warm) and Nicole (soft), picked on the title screen; Browser uses the device's
built-in speech instead. Her lines are pre-recorded MP3 clips in `voices/voice-heart.js` and `voices/voice-nicole.js`,
generated with the open-source Kokoro-82M text-to-speech model (Apache-2.0), and only the chosen voice is loaded.
There are two courses, picked on the title screen: Parkland (tree-lined holes with a pond and a dogleg) and Cliffside
Links, an original clifftop course where the ocean is a hazard. It has a par 3 across a rocky cove from an elevated tee,
with windswept cypresses, sea stacks and surf. Press O (or the pink button) to order a drink from Daisy at any time:
she drives over and hands it to you, and it goes on your bar tab. A sports drink doubles your sprint in the next chase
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
goes on your bar tab. Keys 1 to 9 and 0 pick the first ten menu items; ↑ / ↓ and Enter reach the rest.
Free drive (on the title screen) skips the golf: you drive Daisy's cart, with her riding shotgun, over a hilly course
with jump ramps down the fairway and bridges to launch off: a broken bridge over the pond (jump the gap), two bridges to
nowhere and a high viaduct that ends in mid-air. There is no speed limit. A beach runs along the east side of the map: drive into deep water and the cart sprouts
pontoons and an outboard and becomes a boat (drive back up the beach to roll out). In the boat, F casts a line: press F
again when the bobber dunks, then hold F to reel while keeping the line tension out of the red. Ocean and pond fish
differ, and your catch count and biggest fish are kept. W/S drive, A/D steer, Shift boosts, C switches between the chase and driver's-seat
cameras and Esc returns to the menu. Airtime and your best jump are tracked.

**Damage mode (optional, off by default):** switch "Damage & injuries" on from the title screen and the cart picks up dents, a cracked windshield, smoke and sparks (press R or the Repair button to fix it), while you and Daisy get cartoon bruises, dizzy stars, limps and yelps. Everything is slapstick with no blood, and it is all patched up between holes.
The world has no visible edge: beyond the hand-made course, rolling California hills, meadows and groves are streamed in as terrain chunks around the camera (three levels of detail out to the horizon, fading into the haze). Free drive has no boundary at all, so you can drive for ever, with the coast and ocean continuing along the east side for beach, boat and fishing anywhere; out-of-bounds stakes still apply in golf.
Nova Lux is an original pop-star character (her name, look and music are all invented for this game, with no real
person or song behind her): platinum pigtails with mint and lilac tips, round shades, a cropped magenta jacket, electric-blue
high-waist shorts and chunky sneakers. Two optional switches on the title screen control her. "Dance break on putts"
(on by default): when you hole out, she appears by the pin and dances for about 14 seconds to her own track, "Glitter Putt", an
instrumental dance-pop tune at 124 BPM composed live in WebAudio (four-on-the-floor kick, claps, hats, bass, chord stabs,
a hook, a build and a drop, with a couple of "oh" and "hey" vocal chops and no lyrics) while the camera orbits her; Space
or the Skip button jumps straight to the scorecard, and M mutes it. "Coach" (off by default): she stands near your ball and
gives plain-language golf tips after each shot, covering timing (early hooks, late slices), tempo, club choice and putt pace.
The coach is also exposed as `PopCoach.start(scene, position, facing)`, `PopCoach.onShot({ club, power, acc, err, carry,
total, offline, holed })` and `PopCoach.stop()` so a driving range can reuse her. Both settings are saved in localStorage.
The title screen has a Difficulty selector: Easy (the default), Normal and Pro, remembered in localStorage. Easy runs the
swing meter at 0.65x speed with a much wider white zone, gentler hooks and slices, smaller direction errors, shanks only
on extreme early swings and a slightly longer roll in the rough; Normal is the classic behaviour; Pro is a faster meter
with a narrow zone and stronger curves. A shot tracer (on by default, switch on the title screen) draws a glowing
broadcast-style line along the ball's flight and fades a few seconds after it lands.
Driving range (on the title screen) gives you unlimited balls from a mat: pick any club and the ball resets after every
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
