# Cart Chaos Golf

`index.html` is a single-file, first-person golf game (no build step) over three holes, built
with three.js r128 and its Sky shader from cdnjs/jsDelivr. You aim with ← / →, pick a club with ↑ / ↓ and swing with a
three-press meter (start, power, accuracy). After a good shot Daisy, the cart girl, drives up to congratulate you. After a
bad one (water, sand, out of bounds, the rough, a shank or a tree) she tries to run you over with her golf cart. You can
escape by hiding behind a tree trunk until she loses track of you, or by stealing her cart (E) while it is slowed down.
If she runs you over, you lose your turn (+1 stroke). V turns her voice off and M mutes all sound.
Daisy has two natural voices, Heart (warm) and Nicole (soft), picked on the title screen; Browser uses the device's
built-in speech instead. Her lines are pre-recorded MP3 clips in `voices/voice-heart.js` and `voices/voice-nicole.js`,
generated with the open-source Kokoro-82M text-to-speech model (Apache-2.0), and only the chosen voice is loaded.
There are two courses, picked on the title screen: Parkland (tree-lined holes with a pond and a dogleg) and Cliffside
Links, an original clifftop course where the ocean is a hazard. It has a par 3 across a rocky cove from an elevated tee,
with windswept cypresses, sea stacks and surf. Press O (or the pink button) to order a drink from Daisy at any time:
she drives over and hands it to you, and it goes on your bar tab. A sports drink doubles your sprint in the next chase
and cold brew slows the swing meter for your next shot.
Free drive (on the title screen) skips the golf: you drive Daisy's cart, with her riding shotgun, over a hilly course
with jump ramps down the fairway and bridges to launch off: a broken bridge over the pond (jump the gap), two bridges to
nowhere and a high viaduct that ends in mid-air. There is no speed limit. A beach runs along the east side of the map: drive into deep water and the cart sprouts
pontoons and an outboard and becomes a boat (drive back up the beach to roll out). In the boat, F casts a line: press F
again when the bobber dunks, then hold F to reel while keeping the line tension out of the red. Ocean and pond fish
differ, and your catch count and biggest fish are kept. W/S drive, A/D steer, Shift boosts, C switches between the chase and driver's-seat
cameras and Esc returns to the menu. Airtime and your best jump are tracked.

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
`file://`) the stand-in is kept silently. Paul's lines are Kokoro clips (voice `am_michael`) in `voices/voice-paul.js`
(`window.PAUL_CLIPS`), with a male browser voice as the fallback.
