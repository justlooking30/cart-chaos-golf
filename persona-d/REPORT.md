# Persona D report: retired golfer, 14 handicap, iPad and iPhone

Branch tested: `claude/preview`. Headless Chromium on SwiftShader at iPad 1024x1366 and iPhone 390x844, driven by real taps.

**Testing caveat:** software rendering ran at only 2 fps (iPad) and 4 fps (iPhone). The sim time step is capped, so the game played correctly but slowly. My tap-timed swing bot was clumsy and missed the accuracy zone often, so the +18 round scores say nothing about the game. Distances below were measured with the test hook at full power and zero error. Other findings come from real screens and taps.

Coverage:
- A full Cliffside round on iPhone, including The Leap.
- All three Parkland holes on iPhone were attempted; the log only recorded the first two hole cards.
- Parkland hole 1 on iPad.
- The driving range on iPad.
- Vs Paul: one hole.
- Free Drive on iPhone and iPad.
- One drink order.

I am not an actual 70-year-old, so read the "I" below as the persona.

## First impressions
The title card looks friendly and the buttons are big and easy to hit. The tagline ("Three holes. One very opinionated cart girl.") is small, grey-on-dark text, and I'd miss it. The course itself is pleasant: striped fairways, real tree trunks and a sky with clouds. Cliffside has good atmosphere. It looks like a golf game rather than a mobile gimmick, until the cart girl turns up.

## What's confusing
- **Daisy and the chase.** My first drive finished in the rough, and the screen turned into "RUN! Drag the stick to the glowing tree and keep its trunk between you and Daisy". A golfer has no idea what this is. Bad shots get punished by a cart chasing you. That is the joke, but a retiree will think the app has broken. It needs a plain "Skip the silliness" setting, which should stay switched off during a round.
- **Hole 1 intro text** is up for only about three seconds, in thin white text over a bright sky.
- **The Leap (over-water par 3):** from the tee you see a cliff face and a small patch of green. You can't see the carry, the water or the distance to clear. The game picked a 9 iron (130y) for a 151-yard hole. A real caddie would say "that's a 7 iron, and it's all carry".
- **Lie text wraps** on iPhone: "Lie: tee / box". Hole 2's "Strokes 0 · Total / +6" also wraps awkwardly.
- **The three-tap swing meter** needs explaining. Its help line ("Drag or ◀ ▶ to aim · CLUB · tap SWING") is very small. There is no word saying "first tap = power, second = accuracy".
- **Scorecard "Total 10 (+6)" after one hole** reads like a typo until you notice it is relative to the par of the holes played.

## Text size and readability
- The HUD cards (hole name, strokes, club, "to pin") are about 11–15px. The help line under the meter is about 11px. This is small even on an iPad, and tiny on the iPhone. There is no way to enlarge it except iOS zoom.
- The big yardage message and the hole title are readable.
- White text on a bright sky (hole intro, shot result) loses contrast.
- The touch buttons (SWING, CLUB, ◀ ▶) are a good size.
- The in-game text-size setting I'd want is missing from Settings.

## Golf realism
Per-club carry at full power, zero error (range, measured). Total is the carry plus roll.

| Club | Carry (yds) | Total (yds) |
| --- | --- | --- |
| Driver | 242 | 286 |
| 3 Wood | 219 | 265 |
| 5 Iron | 185 | 211 |
| 7 Iron | 160 | 184 |
| 9 Iron | 129 | 153 |
| Pitching Wedge | 104 | 117 |
| Sand Wedge | 69 | 77 |

- **Distances are tour-pro, not 14 handicap.** A driver that carries 242 and runs to 286 is a young good player. A 14 handicap carries about 200–210 with the driver and a 7 iron about 140. The gaps are tidy and look the same between woods and irons: 3 Wood and Driver differ by 23 yards, and the 5 iron to 7 iron gap is 25 yards. That is fine. There is no gap wedge, no 4/6/8 iron, and no hybrid, which I'd carry.
- **Roll-out** (+44 yards for the driver, +24 with irons) is plausible on firm summer fairways. Wedges rolling 8 yards is very firm.
- **The aim line** is a long yellow beam to the target ring. It is clear and I like it, but there is no wind and no wind arrow. I grep'd the source: no wind anywhere. Wind is a big part of real distance and club choice, so this is the biggest realism gap. There is no club-vs-slope or elevation readout either, except an internal "drop" adjustment that the player never sees.
- **Lies are real in numbers:** rough 85%, bunker 60% (sand wedge 92%). The rough looks right (tufty, yellow-tipped grass). Fringe and green changes are visible.
- **Greens/putting:** the putter aim line points at the hole and the stroke is a power meter (full bar = 40 yds, a great deal for a putt). There is no break shown and no slope read, so putting is only distance control. Greens look flat and smooth, and the grass lines are the best-looking part of the game.
- **Ball flight** is a high white arc, and the ball is tiny from the tee camera. On the iPad I could only see the arc, not where it landed, until the camera moved.
- **Course look:** Parkland has believable tree-lined holes, a pond and bunkers. Cliffside is lovely: sea, headlands, surf and sea stacks. Trees block shots (the ball drops when it clips the canopy), which feels right.

## What's fun and what's annoying
**Fun**
- The range is excellent: a clean readout of carry, total and "on line", yardage boards at 100/150/200/250 and a target green.
- The Leap is a great signature hole.
- Paul as a match-play partner is dry and understated ("Fair enough."). He hit a 275-yard drive on the hole I watched.
- The drink menu is quick: one tap, $7 on the tab, a nice cart close-up.
- The course looks and sounds great.

**Annoying**
- The Daisy chase after every bad shot. I got chased on all three Cliffside holes and the round card said "Daisy has been banned from the course for vehicular golf rage".
- The rough comes after almost any imperfect swing, so every hole turned into 9–11 strokes.
- Free Drive is a ragdoll gag: I held W for 9 seconds and ended in an "Ejected · 66 mph" crash into a tree, with Daisy screaming. That is fine for the grandkids but not for me. There was no obvious way to see the cart or where I was going.
- Only three holes per course.
- The game needs a lot of power to run: my machine here managed 2 fps at iPad size, so an older iPad may struggle.

## Would I keep playing or pay for it?
For the range and the scenery, yes, a little. The golf underneath is thin: no wind, no slope, only 3 holes per course, and a "mishit equals being chased" gimmick. I would pay a few dollars for a "Golf mode" with the silliness off, 9 or 18 holes, wind, and realistic distances I can set to my handicap. At full price for what is here today, no. I'd show it to the grandchildren.

## Top 5 changes, ranked
1. **Add a "Classic golf" switch** that turns off the Daisy chase, ejection gags and cart intrusions, and leaves the drink order optional. Make it a first-screen choice, not buried in Settings.
2. **Add wind:** a visible arrow and mph on the HUD, with the shot and the aim ring adjusted for it. Add a short green-reading hint (slope arrow or break line) for putts.
3. **Distances by handicap:** let the player pick a handicap, or show "your driver carries 205" and scale every club. Add the missing clubs (hybrid, 6/8 iron, gap wedge) so the bag looks like a real one.
4. **Bigger, clearer text:** add a text-size setting. Make the HUD and help line about 1.5× larger, give the hole intro a dark backing, and stop the iPhone wrapping ("Lie: tee / box").
5. **Teach the swing meter, and make the shots easier to follow:** a one-time "tap 1 power, tap 2 accuracy" overlay. After the shot, use a follow camera that shows the ball landing. On The Leap, show the water carry distance, and let the caddie pick a sensible club (not a 9 iron for 151 yards).

## Screenshots (`persona-d/shots/`)
`ipad_title`, `iphone_title`, `pk_h1_tee_ipad`, `pk_h1_flight_ipad`, `pk_h1_shot2_ipad` (the chase), `range_ipad_club0`, `coast_iphone_h2_tee` (The Leap), `coast_iphone_h3_s17_res` (a putt), `coast_iphone_card_h3`, `parkland_iphone_h2_tee`, `parkland_iphone_h3_tee`, `paul_after_iphone`, `drive_iphone_b`, `drive_ipad`, `drinks_after1_iphone`.
