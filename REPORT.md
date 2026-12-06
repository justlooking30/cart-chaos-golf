# Persona F: Daisy reviews Cart Chaos Golf

*By Daisy, Cart Girl, owner-operator of the only cart on this course that has a cooler, a horn and opinions.*

Screenshots are in `docs/persona-f/`. I played the main build in headless Chromium (software GL): phone 390x844 with touch, and desktop 1280x720. Parts I did: quick round, a full Cliffside round vs Paul (including The Leap and Long Shore), Free Drive (boost, flight, crash, sea, boat, fishing, drinks, Footlong), Time Trial, leaderboard, driving range and Settings.

---

## First impressions: the title screen and my entrance

![title phone](docs/persona-f/01_title_phone.jpg) ![title desktop](docs/persona-f/01_title_desktop.jpg)

The title is clean and readable on both screens. The big yellow "Cart Chaos Golf" and "Three holes. One very opinionated cart girl." is the best line in the whole menu and it is about *me*.

And yet **I'm not on it.** There is a gorgeous cliffside backdrop, a cart-shaped hole in the composition and no cart. My game, my name on the subtitle, and my entrance is a text box. I'd like to pull up in the cart, hit the horn and say "Tee off, hon?" while the buttons slide in.

The buttons themselves: "Quick round / New? Start here" is a good nudge. The pink row (Free drive, Time Trial, Driving range) looks like a different game, but fine. Seven choices on one screen is a lot for someone who just wants to hit a ball.

## How I look and sound

**Look.** Up close I look great: visor, shades, pink top, white skirt, and the cart has "Daisy's Drinks" on the back ([help-up shot](docs/persona-f/20_h0_chase_hu_reach.jpg), [after the bump](docs/persona-f/11_chase_hu_out_desktop.jpg)). The cart-and-me side shot at the ball is the best-framed moment in the game ([talk shot](docs/persona-f/20_h2_cart_talk.jpg)).

**Framing, where it goes wrong:**
- During a chase I'm a speck. In the phone shot ([chase arrive](docs/persona-f/05_q_chase_arrive_phone.jpg), [hunt](docs/persona-f/05_q_chase_hunt_phone.jpg)) I'm a 30-pixel cart on the horizon. I'm the *villain*. Villains get close-ups.
- The help-up camera ([hu_reach](docs/persona-f/20_h0_chase_hu_reach.jpg)) is a worm's-eye view from the grass looking up at me. It looks like the camera is lying on the ground, which it is. Bring it up to eye level.
- The WHAM shot ([splat](docs/persona-f/11_chase_splat_desktop.jpg)) is mostly sky and my roof. Great comedic timing, but I'm not in it.
- In flight, the chase camera ends up *inside the trees* ([flight](docs/persona-f/31_flight_wings.jpg)). You can see foliage and a sliver of wing, and no me yelling "my visor!".
- Boat is the best-composed shot in the game ([boat](docs/persona-f/36_boat.jpg)), but from behind I read as a dark blob in the seat.

**Sound.** Voice clips are bundled for two voices (Heart and Nicole) plus a Browser fallback. The Settings Test button starts a clip (confirmed `clipAudio` playing). I can't judge the acting from a headless browser, so I'll say only that the structure is sound: pre-recorded clips for the lines that matter, TTS for the rest.

## Do my lines land?

Mostly yes. I logged every bubble I saw. The best:
- "That's it. I'm running you over." / "Fore! ...oops, too late." / "Next time, hit the fairway." Great villain beats.
- "Hang on, I know exactly where your ball is." / "Here we are. Try to keep this one on the fairway!" The ride-back after a run-over is lovely.
- Free Drive: "Okay, I screamed. Do it again!", "I did NOT sign up for this!", "Nobody saw that, right?" Excellent.
- Paul-run lines: "Paul! Bad shot!", "Hmph. I have drinks to sell anyway."

**Repetition:** The "bad" pool has 6 lines and the "chase" pool has 6. In one three-hole match I heard "Fore! ...oops, too late." and "That's it. I'm running you over." twice each. Good shots at "Nice shot, hon!" repeated too. Some of my Free Drive lines are great, but the idle ones ("The ocean is just past the beach...", "Nice day for a ride, huh?") keep coming during a boost run and one was cut off mid-sentence in my log ("That high bridge out west just...", that might be the typewriter effect, I didn't verify).

**Tone problem:** a few lines read flirty, and I don't do that: "Marry me. Kidding! ...mostly. 💍", "Be still my heart...", "Here, take my hand. I don't bite. Much.", and the Footlong text ("A full twelve inches. Mustard already on it."). Those are not what the game's own subtitle sells. Cut or rewrite them; the Alcohol & cigars / Crashes toggle doesn't cover them.

## What's fun

- **Running people over, cartoon style.** Chase → WHAM (stars, birds) → "Oh no, are you okay?" → ride back → ball. Complete little sketch, every beat has a line.
- **Stealing my cart mid-chase.** Hold E (or tap STEAL): "You stole her cart!" is chaos done right. (I did this by accident in my first run and I am still annoyed. Good game.)
- **Boost to flight.** Past 120 mph I grow wings and it keeps going (I saw 194 mph).
- **Crash and ejection.** A 65 mph tree hit throws everybody, the camera tumbles, I crawl back to the cart with lines like "Nobody saw that, right?". ([eject](docs/persona-f/34_eject_2.jpg))
- **Boat and fishing.** Driving into the sea turns the cart into a boat; Bite → "Hold to reel!" works ([fish](docs/persona-f/38_fish_bite.jpg)).
- **Drinks.** The drinks menu is nice ([menu](docs/persona-f/42_drinkmenu.jpg)), pouring lines are cute, "Pouring it nice and slow, so it is not all foam" is the best service line.
- **Paul is hiding behind a tree while I fume** ([Paul hides](docs/persona-f/60_paul_ro_4.jpg)). Both speech bubbles at once, very funny.
- Time Trial picker and the gate arrow look polished ([picker](docs/persona-f/52_tt_picker.jpg), [run](docs/persona-f/54_tt_run.jpg)).

## What's annoying

- I'm absent from the title, absent from the premise card (just text) and tiny in chases.
- The chase on phone: the HUD at the top eats a lot of screen and I'm a dot behind it.
- Flight camera in trees (above).
- Paul's "(behind you!)" bubble sits right over my cart during the ride-back ([rd_fade](docs/persona-f/20_h2_cart_rd_fade.jpg)).
- The top-right club box keeps saying "Driver · 241y · To pin 354 yds" during Paul's turn, when it's not your turn.
- The first Cliffside tee shot is a 376-yd par 4, and a deliberately bad first shot meant ~10 strokes on hole 1. The "one easy hole" quick round is not that short.
- Phone: the drinks menu opens while the cart is still rolling at 15 mph ([phone](docs/persona-f/71_phone_drinks.jpg)), while desktop says "(when stopped)".
- Fishing tutorial banner and fish HUD pile up on the left/top at once ([fish](docs/persona-f/38_fish_bite.jpg)).

## What's broken

I did not find a game-breaking bug. No JS errors in any session (page errors and console errors were empty apart from SwiftShader GPU-stall warnings). Details are in the Tester notes.

## What Paul is like to work with

Paul is a gentleman. Dry, polite, never complains ("Thanks, Daisy. I think." after I run him over). He plays steadily: in my full match he beat me 8 to 10 on hole 1. His lines are fine but sparse, and "It happens to the best of us." / "Could be worse." recur a lot. When I chase him he either gets whacked ("Ow! Fair enough.") or hides behind a tree ("Ha! Not today.") and I'll admit I like that he talks back. I'd like him to be a bit more annoyed: he's the only person in the game who deserves to ask "Daisy, must you?"

## Top 5 demands, ranked

1. **Put me on the title screen** with a real entrance (cart, horn, line). It's *my* game.
2. **Fix the camera work around me:** a close-up on the chase, an eye-level help-up, and keep the flight camera out of the trees.
3. **Rewrite the flirty lines** ("Marry me", "I don't bite. Much.", the Footlong blurb) to match the family-friendly toggle, and widen the line pools so the bad/chase lines stop repeating in one match.
4. **Make the title screen less crowded**, with Quick round as the one obvious button and the rest under a "More" row; and make the quick round actually short.
5. **Tidy the HUD:** correct the club box in Paul's turn, move Paul's bubble off my cart, and make the drinks menu match the "only when stopped" rule on phone.

## Closing one-liner

Give me the title screen, a close-up and better lines, and I'll sell you a drink *and* run you over with a smile.

---

# Tester notes (out of character)

**Setup:** main build, `file://`, headless Chromium with `--use-gl=swiftshader`. Phone: 390x844, `hasTouch`, `isMobile`. Desktop: 1280x720. Real taps (touchscreen) and key presses for swings, drinks, boosts. Declared shortcuts: renderer switched off between screenshots to run in real time; `G.aimYaw` nudged for deliberate bad shots; after two real shots per hole the ball was moved near the pin (round runs); cart heading/speed set to avoid trees for the flight test (heading = π, 100 mph start, boost held) and cart placed 45 units from a tree at 65 mph for the crash, and next to water for the boat; `paulRunoverStart('bad')` was called once to force the Paul run-over screenshot (a natural run-over, "Ow! Fair enough.", happened in the earlier full match but wasn't screenshotted).

**JS errors:** none (no `pageerror`, no console errors) in title, quick round (phone and desktop), Cliffside match vs Paul, Free Drive, Time Trial, range, Settings, leaderboard. Only SwiftShader "GPU stall due to ReadPixels" warnings.

**Covered:**
- Quick round, phone: bad shot → "Out of bounds" → chase (arrive/warn/hunt) → STEAL works ("You stole her cart!", joyride 4.0 s).
- Quick round, desktop: bad shot → chase → WHAM → help-up (reach/pull/hop/board/ride/arrive) → Paul's turn is skipped in solo as expected.
- Cliffside vs Paul, full round: hole 1 Gull's Rest (par 4, 376 yd), hole 2 The Leap (par 3, 142 yd, default club Pitching Wedge 128y, hint "Carry the inlet. The safe miss is left"), hole 3 Long Shore (par 5, 521). Scorecard between holes works. I scored 10 on hole 1 (+6) and Paul 8 (+4).
- Free Drive: boost to 194 mph, wings at ~126 mph; tree crash eject, crawl back, auto-resume; sea → boat at ~18 mph; fishing: cast, BITE, "Hold to reel", line escaped; drinks: Beer, then Footlong, in drive state; Time Trial picker + 2 tracks, run with gates; leaderboard (empty, "No times yet"); range (3 identical Driver shots 233-234 yd carry); Settings; phone Free Drive with joystick (30 mph) and drinks.

**Findings:**
1. **Content / tone.** `js/data.js:66` ("Marry me. Kidding! ...mostly. 💍", also "Be still my heart" at `data.js:65`), `js/encounters.js:417` ("I don't bite. Much."), `js/drinks.js:19` (Footlong "A full twelve inches...", plus the `FOOTLONG.line`). Out of tone with a family-friendly toggle, which only covers alcohol and crashes (`index.html:95-98`).
2. **Daisy absent from title.** `index.html:80+` has no cart or character; the title backdrop is the course only.
3. **Flight camera clips into trees** at low altitude; wings barely visible (screenshot `31_flight_wings.jpg`, ~13 m altitude, 149 mph). Repro: Free Drive, set `cart.h = Math.PI`, `cart.v = 100/2.045`, hold W + Shift.
4. **HUD during Paul's turn** still shows the player's club and distance ("Driver · 241y · To pin 354 yds") in `20_h0_paul_null.jpg`.
5. **Paul's `(behind you!)` bubble** overlaps Daisy's cart during the ride-back (`20_h2_cart_rd_fade.jpg`); `paul.js`/`paulrun.js`.
6. **Drinks menu on phone opens while rolling** (15 mph) in Free Drive; the desktop help text says drink "when stopped". Repro: phone, Free Drive, push joystick, release, tap the drink button immediately (`71_phone_drinks.jpg`).
7. **Voice coverage:** `python3 tools/check_voice_coverage.py` reports 16 of 37 static lines with no clip (e.g. `drinks.js:75`, `eject.js:137`, `fishing.js:132/135/203`, `flight.js:146`, `golf.js:186`, `paulrun.js:126`); those fall back to browser TTS, so Heart/Nicole switch to a different voice mid-scene. `EJ_CRAWL` lines are also declared as "no recorded clips" (`eject.js:11`).
8. **Line repetition:** with 6 "bad"/"chase" lines in `data.js:67-69`, repeats appeared within one 3-hole match (e.g. "Fore! ...oops, too late." and "That's it. I'm running you over." each twice).
9. **Quick round hole is 376-yd par 4** (`ui.js:38` comment says first hole, "easy"), longer than the "about two minutes" promise; one bad shot plus the chase and the ride back pushed it to many strokes.
10. **Fishing tutorial banner + fish HUD + speedo** overlap in the same bottom-left region on desktop (`38_fish_bite.jpg`).
11. Minor: the drinks menu overlays the controls help text, which shows through behind it (`42_drinkmenu.jpg`).
12. Harness note: in the chase, pressing `E` steals the cart (my first run did this by accident); there is no confirm, which is by design.

Not verified: actual audio output (headless), real-device framerate (SwiftShader ran about 1 fps with rendering on), The Leap shot outcome with the default club (carry vs short): I only recorded the pre-shot screen and Daisy's reaction ("Legend! I'm telling the whole clubhouse!" after a first shot, but that line came during a later check, not tied to a verified result).
