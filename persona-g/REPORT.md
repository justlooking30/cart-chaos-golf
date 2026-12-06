# Cart Chaos Golf: persona G review (18-year-old HS golfer, ~8 hcp, phone gamer)

Builds played: **S1 = 99a8af4**, **S2 = 55b4cc2**, **S3 = 6a58300** (all merged from origin/main).
Screenshots: `persona-g/shots/` (s1_*, s2_*, s3_*). Raw notes: session1.md, session2.md.

**Honest limits of this test.** Headless Chromium + swiftshader, phone viewport 390x844 with real touch taps on the on-screen SWING button, but a *bot* timed the meter (random power/accuracy, no aiming), so I did not feel the swing the way a person on a phone would. Rendering was switched off between screenshots to keep game logic fast. Not done: I never raced the Time Trial gates, never finished a full 3-hole Cliffside round in one go (hole 3 hit the step cap), I tested boat/fishing in S2 only (the S3 re-run broke on my own harness), and I did not find a hidden island (sampled heightAt east of the beach, x 300-2500, no land). Scores are for how good it is to play, not just whether it runs.

## Scores per mode (1-10): S1 / S2 / S3

| Mode | S1 | S2 | S3 |
|---|---|---|---|
| Quick round (1 hole) | 8 | 8 | 8 |
| Full round, Parkland | 6 | 6 | 6 |
| Full round, Cliffside + The Leap | 5 | 5 | 7 |
| Vs Paul | 6 | 6 | 6 |
| Driving range | 8 | 8 | 8 |
| Free Drive (boost/flight/crashes/Goals) | 8 | 8 | 8 |
| Boat + fishing | - | 7 | - (not rerun) |
| Time Trial + leaderboard | 6 | 6 | 6 |
| Drinks | 7 | 7 | 7 |
| Settings / About | 7 | 8 | 8 |

## Per mode: good and bad

**Quick round.** Good: loads fast, auto club pick, a "Your first swing" 3-step overlay, one hole done in about two minutes, birdie banner and Daisy waving from the cart. Bad: that first-swing overlay sits on top of the shot and covers the lower fairway; no way to see my club distances before I swing.

**Parkland full.** Good: three distinct holes (Welcome Mat, Splash Zone, Cart Path Carnage), scorecard at the end, and the "Daisy has been banned from the course for vehicular golf rage" line after my bot's 21 (+9) is genuinely funny. Bad: a bad shot is punished twice: the +1 stroke and then a chase. My bot got run over five times in a row on hole 1 for 11 strokes. If you are bad you spend more time in chases than playing golf, which is not fun for a speedrunner.

**Cliffside + The Leap.** Good: the ocean and cliff look great, and The Leap's hint ("carry the inlet, safe miss left") is a real golf decision. S1/S2 bug: after a splash on The Leap Daisy sat in "hunt" 32 yd away for 40+ seconds and never reached a standing player. S3: fixed (she now drives round, runs me over and does the help-up sequence; PR #91). Bad: hole 3 (Long Shore, 521 par 5) is out-of-bounds-happy; the bot went OB right after a 289 drive.

**Vs Paul.** Good: second scorecard column and Paul's own ball. Bad: it is just alternating play; no stakes, no match-play result I could see before my bot's chase loop ate the time. Paul does not feel like a rival.

**Driving range.** Good: instant readout (carry, total, offline, nearest target), session stats. Best mode for practising. Bad: the readout only shows the last shot until you open the "..." menu; Driver is 231 carry / 278 total on Easy every time (see realism).

**Free Drive.** Good: fast, silly, great feel; boost to flight past ~120 mph, 194 mph top, air in metres, Goals panel (7 goals, 1/7 after 40 s). Bad: S3 flight reached 120 m, higher than S1's 91-113 m: fun but easy to go so high that you are bored. Goals are not obvious until you open them.

**Boat + fishing (S2).** Good: driving off the beach turns the cart into a boat, F cast worked, caught a fish. Bad: waiting for a bite took a while with nothing else to do.

**Time Trial + leaderboard.** Good: two tracks (Fairway Loop, Beach Run), local leaderboard. Bad: leaderboard empty and local only; no ghost for new players, no share. A speedrunner needs a global board. I did not actually race it.

**Drinks.** Good: order button on the HUD, hard seltzer for $7 arrives, bar tab updates. Bad: it is a gimmick in a golf round; perks are not shown clearly.

**Settings / About.** Good: S2 added Text size (Normal/Large/Extra large) and the HUD is now bigger and cleaner. Graphics Auto/High/Low, voices, tracer, About credits all work. S3 added a first-run "How would you like to play?" picker (Full chaos vs Family/Classic).

## Session-by-session comparison

- **S1 to S2 (99a8af4 to 55b4cc2):** Better. Text size setting; "Lie: tee box" no longer wraps at 390px; HUD readable. Flight tweaks. The Leap hunt still stuck.
- **S2 to S3 (55b4cc2 to 6a58300):** Better. The Leap hunt bug fixed (commits 8cdc34a, 01b8d52). New Family/Classic mode and a first-run mode picker. Cost: a blocking modal on first launch means one more tap before Quick round, and it blocked my scripted taps (the Playwright "intercepts pointer events"). For a player who just wants to play it is one extra tap, once. Family mode: Daisy did not chase my bad shots, but the drinks button and "Bar tab $0" were still on the HUD (s3_family_hud.png). Maybe soft drinks are intended, but it contradicts "no alcohol / calm".
- Range, Free Drive, Time Trial and drinks were unchanged across all three sessions.

## Replayability

Session 3 is **still fun for 10 minutes, then repetitive**. The same three Parkland holes, the same Daisy lines, nothing changes between runs, the Time Trial board starts empty, and Goals show 1/7 with nothing pushing me to the others. What would bring me back tomorrow: a daily challenge hole with a seeded wind/pin, a global leaderboard (even round score), unlockable cart paints that show on the title screen, and a "beat Paul" ladder. Free Drive is the stickiest mode.

## Golf realism (as a real 8 handicap)

- **Clubs:** Driver 241y listed; shows 231 carry / 278 total on Easy. For a HS 8 handicap, 230 carry is believable but 278 total is hot (roll +47). Wedges (Sand 91y, Gap 112y, 9 iron 144y, 6 iron 177y) are sensible, a real gap wedge for me is about 100-105.
- **Auto club pick** is great for speed, but I miss a way to see the whole bag.
- **Wind:** a small arrow plus mph on the HUD (9 mph). I could not tell how much it moved the ball; no wind-adjusted number on the club.
- **Putting:** a 4-10 yd putt is just aim + power, I did not see a green break read. Putting from the rough on a 10 yd putt felt odd (Lie: rough, putter).
- **Shot feedback:** range readout is good (carry/total/offline/nearest target). On course I get banners (BIRDIE!, SPLASH!, 272 yds) but no fairway-hit / GIR / shot shape stats.

## Bugs (repro and commit)

1. **The Leap hunt stall (S1, S2; fixed in S3).** Cliffside, hole 2, tee at a weak power (~35%), splash, stand still. Daisy stays in `enc.phase = hunt` at ~32 yd for 40+ s. Commits 99a8af4, 55b4cc2. Fixed in 6a58300.
2. **HUD wrap (S1; fixed S2).** 390px width, "Lie: tee box" wrapped to "tee / box". 99a8af4.
3. **Family mode still shows drinks button and bar tab (S3).** Title, pick Family/Classic, Quick round: pink drink button and "Bar tab $0" are visible. 6a58300. May be intended, please confirm.
4. **First-run mode picker blocks the title (S3).** Not a bug for players, but tests or scripts that tap the title first fail until `#pickChaos` or `#pickFamily` is tapped. 6a58300.
5. **Chase loop after repeated misses (S1-S3).** On Parkland hole 1 with poor shots you can get run over several times in a row, 11 strokes. Design issue more than a bug.

## Top 5 changes, ranked

1. **Let me skip or shorten the chase/run-over sequences** (option or after the 2nd time in a hole). It is the biggest pace killer for anyone who just wants to play.
2. **Global leaderboard and a daily seeded challenge** (Time Trial, Quick round) for replayability.
3. **Show the whole bag with carry distances and a wind-adjusted number** (and a green break read for putts).
4. **Make Family mode consistent** (hide the drinks button and bar tab, or call it soft drinks) and keep the first-run picker to one tap.
5. **Make Vs Paul a real match-play result with stakes** (holes won, a final banner) so it feels like a rival.
