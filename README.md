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
