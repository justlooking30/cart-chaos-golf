# Persona E: parent of a 15-year-old (phone, one-handed, portrait)

Honest scope note: headless swiftshader runs this game at ~4 fps and ball flight stalled my script, so I actually played: title, Settings (incl. Adult content, toggled with real taps), How to play, Leaderboard, Hole 1 aiming + swing meter, and Free Drive on iPhone 390x844 / Pixel 412x915. I did NOT see a live run-over, Time Trial lap, fishing or drink-pour on screen; for those I read the code (js/encounters.js, drinks.js, adult.js, eject.js, challenges.js) and say so below.
I also opened the drink menu in Free Drive (`11-drive-drinkmenu.png`): that day's menu was 1. Beer $7, 2. Hard seltzer $7, 3. Virgin Transfusion, 4. Sports drink, 5. Footlong. Beer and seltzer sit at the top, so alcohol is the first thing a teen sees (menu changes daily).
Screenshots: `01-title`, `02-settings`, `03-settings-adult-off`, `04-help`, `05-leaderboard`, `06-golf-start`, `07-swing1`, `10-freedrive` (.png).

## First 60 seconds
- Title screen is clear and friendly: big Tee off / Free drive / Time Trial / Driving range, "Three holes. One very opinionated cart girl." Nice. Defaults to Easy + Solo, good for a casual parent.
- One tap to a hole. Aim line, meter and 3-tap swing are understandable (the in-meter hints "Tap SWING again to set POWER" help a lot).
- Zero explanation of the "run you over" idea until I open How to play. A parent opening this for the first time doesn't learn the premise (or the content) before the game starts.
- Top HUD cards clip text on a 390px phone ("Strokes 0 · Total" cuts off, "Lie:" cut off, bar tab cramped; 06-golf-start.png).

## One-handed portrait
- Good: SWING is a big thumb-reach button bottom right, CLUB beside it; joystick bottom-left and BOOST bottom-right in Free Drive. Everything reachable with a thumb.
- Left/right aim arrows are bottom left, so aiming uses the other thumb or a stretch; drag-to-aim helps. The Drink button is a small pink circle (~44px) wedged between the arrows and CLUB; easy to hit by accident in a swing.
- Menu button top right in Free Drive is a long reach one-handed.

## Short sessions
- A 3-hole round with a 3-tap swing is fine for a 5-minute commute burst; Free Drive and Driving range are good "one more go" modes.
- But there's no save/resume mid-round I could see, and each shot has long camera flight + Daisy encounters, so a round can overrun a 5-minute stop.

## Content concerns
1. **Alcohol & cigars** (drinks.js): the cart menu offers Beer, Hard seltzer, a gin cocktail, a vodka "Transfusion", plus cigars ("Care for a cigar with that? ($8)", "Want me to light it for you?"). Cigar is offered after an alcoholic drink about 30% of the time. Daisy line: "One cold beer. Pace yourself, champ!" There IS a good non-alcohol list (Virgin Transfusion, ice water, lemonade) and the Adult toggle removes alcohol and cigars. Default is ON.
2. **Run-over gag is the core loop and is NOT covered by any toggle.** Daisy chases you after every bad shot and "runs you over" (WHAM! 💥, knock-back, tweety birds). Lines: "That's it. I'm running you over. 🚗💨", "Prepare to meet my bumper!", "Gotcha! 💅". It's cartoon, no blood, and funny, but a parent who flips "Crashes: Off" expecting a family mode will still get run over every bad shot. `grep ADULT.crashes` shows it only gates high-speed ejection and Damage mode.
3. **Crashes / Damage & injuries**: Damage mode (dents, dizzy stars, yelps like "Ow! My head!") is Off by default and says "Cartoon only, no blood" — reassuring. Ejection from the cart at speed in Free Drive is gated by Crashes.
4. **Daisy's look and dialogue**: from Free Drive screenshot she's a stylised cartoon figure in a white cart; I saw nothing revealing. Dialogue is flirty-light: "Nice shot, hon! 😍", "Be still my heart... what a strike! 💖", "Marry me. Kidding! ...mostly. 💍", "Wow! Cold drink on the house? 🍹". Not creepy for a 15-year-old, but it's an adult woman flirting with the player. It can't be toggled off, and the Daisy voice is AI TTS I couldn't judge. Daisy also offers "Footlong hot dog: A full twelve inches" ("a full twelve inches, mustard's already on it") — that's a clear innuendo gag; fine for 15, I'd notice it for 10.
5. **Leaderboard names**: Time Trial asks "Your name" (3-12 chars, free text, no profanity filter in code). Currently local only ("Local scores on this device", 05-leaderboard.png), but the code has a shared board that appears when hosted with a database: then any player's free-typed name shows to everyone, unfiltered. For a teen, that's the one place a stranger's text could show up. I'd want a filter or preset names.

## Adult content settings: clear? lockable?
- Found in Settings in a box titled "Adult content": "Alcohol & cigars" and "Crashes", footer "Turn off for a family-friendly game." (02-settings.png).
- **Clarity problems**: (a) the On button in that box is dark grey, same look as Off (03-settings-adult-off.png), while Sound/Shot tracer "On" is gold. I could not tell state at a glance; I only knew from the label text flipping. (b) "Crashes" doesn't say what it means (does it include the run-over? no). (c) The box is below the fold of the Settings sheet and Damage mode is a separate toggle elsewhere.
- **Not lockable**: no PIN, no parent gate, defaults ON, stored in localStorage `ccg-adult-alc` / `ccg-adult-crash`. My 15-year-old flips it back in two taps, clears site data, or uses another browser and it's back to ON.
- Want: default OFF (or ask on first launch: "Who's playing? Family-friendly / Full chaos"), a parent PIN or a simple "hold to unlock" gate, a clear On/Off visual, and a one-line description of each switch. Also a toggle for "Daisy chases you" (a gentler "bump" mode).

## Age I'd allow
**13+ with the toggles off, 15 is fine as it ships.** Reasons: no blood, no nudity seen, cartoon violence the same as a Looney-Tunes gag; the real issues are alcohol/cigars being casual and rewarded (perks like steadier hands from cold brew are non-alcohol, good) and unfiltered leaderboard names. I'd say 10-12 would be OK only with both toggles off and the run-over softened. Honestly my 15-year-old would be fine; I'd just like control.

## Top 5 changes (ranked)
1. Make the Adult toggles real family controls: default Off (or first-run choice), PIN/long-press lock, and clear On/Off styling (currently both states look dark).
2. Add a switch for the Daisy run-over / chase (or make "Crashes: Off" cover it), and state plainly what each toggle covers.
3. Profanity-filter or preset-pick leaderboard names before any shared board goes live; show "Local only" vs "Shared" clearly.
4. Fix mobile HUD clipping (top-left stats card truncates "Total", top-right "Lie:") and enlarge/separate the Drink button so it isn't hit by accident.
5. Add a 5-minute-friendly mode: show premise on first launch, "quick round" (1 hole) / resume where you left off, shorter flight/encounter skips.
