# Cart Chaos Golf: controls and UX review

Reviewed on origin/main (`574025c`), headless Playwright Chromium with software GL, `window.__golf` hooks and real pointer / keyboard events. Sizes and overlaps are `getBoundingClientRect` measurements, not estimates. Review only: no game code was changed.

Already tracked, so **not re-reported**: island HUD overlap (#113), damage meter position (#114), Daisy's serve proportions (#115), Caddy mode (#116), club bag view (PR #112), Family "Snack tab" (PR #110), Daisy's title entrance (#105), daily challenge (#106). Comments on them are in the notes at the end.

**Coverage and limits (be aware before acting on this):**
- Played: first launch and mode choice, title (all six viewports), Quick round, Full round (Cliffside; Parkland title option only), Vs Paul HUD, Free Drive (boost, wings at 194 mph, boat, fishing coach), Time Trial run, Driving range, drinks menu, chase HUD, secret island arrival, Settings / Help / About / Scores, Text size XL, Family mode.
- Full gameplay passes ran on iPhone 14 portrait + landscape, iPhone SE (Playwright's profile is 320x568) and desktop 1280x720, plus iPad for Free Drive. **Pixel 7 was only checked on the title screen.** Parkland was not played in full.
- Not verified: real haptics, real audio, a real iPhone's safe areas / notch, and WebGL frame rate (the container renders at about 4 fps in software, so no performance conclusions). The Time Trial **name prompt did not open in my scripted run** (already covered by `tests/tt_name_prompt.test.js`), and I did not capture the vs Paul scorecard.
- Screenshots in this folder are a curated subset (27 of about 130 taken).

---

## 1. Executive summary

The touch layout is, on the whole, **good**: every touch control I measured on the HUD is at least 44 pt, the 92 px SWING button sits in the right thumb zone, the joystick has a sensible dead zone, a floating origin and a firm-push full-throttle curve, and the three-tap meter works with `pointerdown` so there is no tap latency. The title screen is calm and fits every viewport with no scroll. Family mode really is quieter.

The weaknesses are mostly **missing flows and inconsistencies**, not sizing:

1. **There is no way out of a Full round.** No Menu or Pause button in the golf HUD, Esc does nothing, and the only exit is finishing all holes. On iOS this is both a usability and an App Store review risk. (Resume exists, but only as a consequence of force-quitting.)
2. **Overlapping toasts in Free Drive fishing and boat mode**: the fishing coach card, the fish HUD, Daisy's bubble, achievement toasts and the joystick all collide on phones.
3. **CLUB goes forward only on touch (12 taps to go back one club) while the keyboard goes back with Q / Up.** Fix is trivial and PR #112 should make it moot, but until then it is the worst consistency gap.
4. **The swing meter sits on top of the ball** (portrait and desktop), and its tutorial steps 2 and 3 are dimmed to 60% opacity at 13 px.
5. **Settings and About are 1.8x to 2.2x the screen height** with "Done" below the fold and 18 px-tall links.
6. **Accessibility is thin**: no `prefers-reduced-motion` in CSS (only two JS uses), no screen-reader exposure of HUD or in-game text, no focus trap or `aria-modal` on sheets, no left-handed layout, zoom is disabled.
7. **App Store gaps**: no icon, manifest or launch assets in the repo, no WebGL context-loss handler, 10.7 MB downloaded before the title is usable, and a "cocktail" icon plus "Bar tab" wording remain in Family mode.

---

## 2. Control issues

Severity: **High** = blocks a task or likely to cause a review rejection; **Med** = recurring friction; **Low** = polish.
Device codes: P = iPhone 14 portrait (390x664 viewport), L = iPhone 14 landscape (844x390), SE = iPhone SE, D = desktop 1280x720, All = all of them.

| # | Sev | Where | Device | Evidence | Fix |
|---|-----|-------|--------|----------|-----|
| 1 | **High** | Full round / vs Paul: pause, menu, exit | All | `#hud` contains only `drinkBtn` as a visible button after the round starts; pressing Esc left `state:"aim"` and no menu opened (measured on P and D). `backToTitle()` is only wired to the scorecard's "Back to title". Free Drive, Range and the island each have a Menu / Esc exit, so golf is the odd one out. | Add a small **Menu (II) button** in the golf HUD (top-centre or beside Wind) and Esc on desktop: Resume / Restart hole / Quit to title (state is already saved by `roundSave()` at each shot). Confirm only if strokes > 0. |
| 2 | **High** | Free Drive: boat + fishing coach, toasts | P, SE, L | P: "How to fish, step 2 of 4" card lies over the fish HUD (Line tension / Fish distance) and Daisy's bubble. SE: the coach covers fish-HUD labels, "Paint Shop unlocked" toast and Daisy's line stack under the joystick. L: fish HUD, toast and bubble overlap the joystick ring (joystick top y≈225, bubble y≈262) and "Boat mode!" is half hidden by the coach. See `25-fishing-*`. | One toast slot at a time: queue achievements and Daisy lines while a fishing tutorial or fish HUD is up. Anchor the coach card **above** the fish HUD (or replace the fish HUD while the coach is open). Keep all stacked HUD text out of the joystick's 52% x 52% zone. |
| 3 | **High** | Aim: CLUB button vs keyboard | P, L, D | Touch `CLUB` (`KeyQ` button) does `club = (club+1) % 12`; keyboard Up / W / Q go to the **previous** club and Down / S to the next (measured D: start 7, Up→6, Down,Down→8, Q→7). On touch, the only way back one club is 11 taps, and there is no way to see the other clubs. | Short term: tap = next, long-press or a small ▲ above CLUB = previous. Medium term: PR #112 bag view; make Q = next on keyboard or label both. |
| 4 | **High** | Aim HUD: no way to cancel a started swing | All | Esc during meter phase 1 leaves `phase:1` (measured D). Mis-tapped SWING must be carried through; if power is released late the meter just auto-fires at minimum accuracy on phase 2 (`hit(m.power, METER_MIN)`). | Esc / a tap on an on-screen "Cancel" (or tapping the aim arrows) before the power tap returns to phase 0. Never auto-fire the shot on a missed third tap on Easy. |
| 5 | Med | Aim: meter placement vs ball | P, D | The meter, "Drag or ◀▶ to aim · CLUB · tap SWING" caption and the first-swing card cover the ball and the start of the aim line (ball at ≈(190,527) lies under the caption on P; ball at ≈(640,570) is behind the tutorial card on D). See `11-aim`, `80-desktop-aim`. | Move the meter up so the ball stays visible (or dock it above the buttons only in landscape). Drop the caption once the user has swung once. |
| 6 | Med | Aim: first-swing tutorial legibility | P, D | Steps 2 and 3 render at `opacity: .6` at 13 px over bright fairway; the card hides the lower third of the view for the whole first hole. | Highlight the *current* step, shrink the card to one line after step 1, fade it after the first full swing. |
| 7 | Med | Aim: drink button position | P, SE | `drinkBtn` is 44x44 at x 154–198, only **2 px** from the ▶ aim button (ends x 152) and 12 px from CLUB (starts x 210). Measured on P. It is the only pink target in the aim row. | Move the drink button out of the aim row (top-centre under the HUD, or into the Menu from #1). Keep ≥ 16 px between any two touch targets. |
| 8 | Med | Aim arrows ◀ ▶ | P, L | Hold-to-aim is fixed at 0.6 rad/s (34°/s, measured D with keyboard; same code on touch). There is no fine mode on touch (desktop has Shift = 0.15). At 144 yd, 1° ≈ 2.5 yd. Drag sensitivity is 0.003 rad/px (full-width drag = 67°) and only works before the first swing tap. | Ramp: first 300 ms slow, then fast; or tap = 0.5° step, hold = ramp. Show current aim offset in degrees or a ruler tick near the ball. |
| 9 | Med | Meter readability | P, L | White zone is 51 px (14%) of a 358 px meter on **Easy**, needle is 4 px wide, no tick marks; in L the meter is at the top of the screen (y≈100) while SWING is bottom right (y≈278), so the eyes and thumb are far apart. | Make the needle 6–8 px with a glow, add a "now" cue near SWING (pulse the button when the needle is in the zone), and in landscape put the meter beside the SWING button. |
| 10 | Med | Range: Menu popover vs drink button | P | After opening ⋯ the audit reports `drinkBtn` overlapping `rMenu` (both in the top-right area); the popover also covers the "Driving Range" help banner. See `55-range-menu`. | Hide `drinkBtn` while the range popover is open, or move the drink action into the popover. |
| 11 | Med | Settings sheet length | P, L, SE | Settings panel scroll height 1141 px in a 644 px panel (1.8 screens); "Done" at y=1084 is below the fold. Text-size XL makes it 1425 px. See `32-settings`. | Sticky header with Done / ✕, group into Sound / Display / Gameplay / Adult sections (collapsed) so the first screen shows the five common settings. |
| 12 | Med | About sheet | P | Panel 1412 px tall, privacy text lists 25 raw localStorage keys, 11 inline links are only 18 px tall (<44 pt), and "Done" is at y=1372. | Move credits into a "Credits" subpage, show a plain-language privacy summary with a single link to PRIVACY.md, and give links ≥ 44 pt tap padding. |
| 13 | Med | Flight controls | P, L, D | Verified: stick forward / W climbs (+109 m in 2.5 s), stick back / S dives (−89 m). That is the inverse of most flight games and phone flight toys (pull back to climb). The only hint ("Stick forward to climb, back to dive") appears for 3 s with the "WINGS!" toast, then nothing. See `23-flight`. | Add an **Invert** option in Settings (default per platform), show a persistent small pitch indicator while FL.on, and re-show the hint once per session. |
| 14 | Med | Free Drive camera control | P, L | Only a Camera toggle (chase / seat) in the ⋯ Menu, which was empty-looking when closed (`22-drive-menu`); no camera drag and no look-around; chase camera cannot be adjusted on a slope or in boat mode. | Allow drag-to-orbit on the right half of the screen (springs back); put Camera next to the menu as a visible 44 pt button. |
| 15 | Med | Joystick feel | P, L | Linear ramp, `JDEAD = .12` of a 46 px radius (5.5 px), throttle saturates at 40% travel (18 px), steering dead zone grows to 0.35 when pushing forward. Good for racing, but there is no analog throttle for slow boat or fishing manoeuvres. Stick graphic radius is 68 px while travel is only 46 px. | Keep the design; add a slow-speed throttle curve below 40%, draw the knob limit to match 46 px, and consider a left-handed mirror in Settings (right now SWING / BOOST are right-only and the stick is left-only). |
| 16 | Med | Chase HUD | P | Three lines of text at the top ("Drag the stick to the glowing tree and keep its trunk between you and Daisy · tap STEAL to take her cart while it's slow") during a panic moment; STEAL looks disabled (faded) with no reason. See `58-chase`. | One short imperative line ("Hide behind the glowing tree!"), show STEAL as active only when allowed and label the reason (e.g. "Too fast" ring) when not. |
| 17 | Low | HUD text size | P | Measured at Normal: `#tl .sub`/`#tr .sub` 11.5 px, bubble name 11 px, meter caption 12.5 px, tutorial 13 px. At XL they become 15–17 px but **button labels do not scale** (CLUB 14 px, SWING 18 px at XL, measured). | Raise the Normal minimum to 13–14 px; scale `.tbtn` labels with `--ts` too. |
| 18 | Low | Time Trial / Free Drive HUD contrast | L | Speed readout at idle is dimmed to 40% (`hcDim`) and reads "0 mph" grey over bright grass; "GATE 1/8 100 yd 0:01.1" is 13 px white on mid-green. See `51-tt-run`. | Keep the speed fully opaque at 0 mph for the first 5 s; use a dark text-stroke or pill behind the gate line. |
| 19 | Low | Island buttons | P | `Tee off` 95x40, `Fly home` 109x40, `Skip` 77x40 (below 44 pt). The overlap itself is #113. | Raise to 44 pt min height as part of #113. |
| 20 | Low | Keyboard / mouse | D | Enter does not swing (Space only); mouse click anywhere swings (good), but there is no on-screen hint for Esc in golf (there is no Esc action). V / M exist but are not shown. | Add Enter as a swing key; show "Esc Menu" and "M mute" in the footer hint once #1 exists. |
| 21 | Low | Desktop control sizes | D | Settings / title segmented buttons 40 px and chips 31 px tall; fine for mouse, but an iPad with a trackpad or an iPad running the desktop layout gets the touch layout (verified 44 px+). | No change needed; record in the HIG checklist. |
| 22 | Low | Title screen in landscape | L | Quick round fills the left column but the centre-left is empty and the options details panel is only reachable by tapping a closed `<details>`; Scores / Help / Settings / About are 14 px labels with 44 px icons. See `31-title-options`. | Fine as is; optionally show Course / Level inline in landscape. |
| 23 | Low | Family mode wording and icon | P | Family aim HUD still shows "Bar tab $0" and a pink 🍹 button (`63-aim-family`). The locked "Full chaos" toggle is dark grey with low contrast and no inline reason (reason is in a gate below the fold, `61-settings-family`). | Covered in part by PR #110; also swap the 🍹 icon for a neutral drink / snack icon in Family and show "Hold to unlock" under the locked toggle. |

### Measured sizes summary (touch, all passes)

| Control | Size |
|---|---|
| SWING | 92x92 (84x84 on SE) |
| ◀ ▶ aim, CLUB, BOOST/SPRINT | 64x64 (SPRINT 76 in landscape) |
| Drink button | 44x44 |
| Joystick ring / knob | 136 / 58 (116 in landscape) |
| Free-drive ☰ Menu | 104x44 |
| Island Tee off / Fly home / Skip | 95x40 / 109x40 / 77x40 |
| About inline links | ≈ 40–124 x 18 |

---

## 3. Suggestions for the app

### Quick wins (a day or less each)

1. **Golf Pause / Menu button** (see #1) with Resume, Restart hole, Settings, Quit.
2. **Haptic and audio cue map** in one place: meter lock, perfect zone, splash, chase start. Today there is **no `navigator.vibrate`** anywhere and iOS Safari would not honour it anyway; the Capacitor / WKWebView wrapper needs `UIImpactFeedbackGenerator` calls on the swing taps.
3. **One-toast queue** for Daisy lines, achievements and tutorials (#2).
4. **Left-handed toggle**: mirror stick and buttons.
5. **Reduced motion**: wrap the 8 CSS and JS keyframes and the camera shake / FOV changes in `prefers-reduced-motion` (today only the white flash and shake use it, `js/core.js:16`).
6. **Persistent "Why can't I do that?" hints** for locked states (STEAL, locked Fly home, Family locked toggles).
7. **Raise the minimum HUD font to 13 px** and scale button labels with text size.
8. **Fix pinch zoom**: viewport has `maximum-scale=1, user-scalable=no`; allow zoom on menu sheets at least.
9. **Landscape-lock hint**: portrait works, but the meter is clearer in landscape. Offer "Rotate for best view" the first time.
10. **Add `webglcontextlost` / `webglcontextrestored` handlers** (none today; iOS evicts WebGL under memory pressure and the player would see a frozen or blank canvas).

### Bigger ideas

1. **Accessible alternative input**: switch-control / one-button mode where SWING auto-advances the meter; a larger target zone mode ("Assist").
2. **Screen-reader layer**: expose current hole, club, distance, wind and meter state in an `aria-live` region; label every sheet as `role="dialog" aria-modal` with focus trap and return-focus.
3. **Colour-blind-safe meter and surfaces**: the meter relies on green / yellow / orange / red gradient and the white zone; add pattern or shape markers and an optional high-contrast palette.
4. **Practice-this-shot / ghost line**: show last shot's aim line and carry on the aim screen.
5. **Controller support** (Gamepad API / MFi) for iPad and Apple TV style play.
6. **Adaptive difficulty after three bad swings** and a Skip-tutorial toggle.
7. **Asset budget**: lazy-load Daisy, voices and the cart after the title so the first interactive screen needs under 3 MB (see checklist).

---

## 4. App Store readiness checklist

Legend: ✅ ok · ⚠️ needs work · ❌ missing · ❓ not verifiable here.

| Area | Status | Notes |
|---|---|---|
| Quit / exit path from every mode | ❌ | Golf rounds have none (#1). |
| Touch target ≥ 44 pt | ⚠️ | HUD OK; island buttons 40 px, About links 18 px (#12, #19). |
| Safe areas / notch | ❓ | `viewport-fit=cover` and `env(safe-area-inset-*)` are used; verify on a real device and with the Dynamic Island. |
| Dynamic Type / text scaling | ⚠️ | Three in-app sizes only, button labels do not scale; no system Dynamic Type link (#17). |
| Dark mode / contrast | ⚠️ | Game UI is dark-on-photo; some secondary text is 60% opacity (#6, #18). |
| Reduced motion | ⚠️ | JS-only partial (#5). |
| VoiceOver / accessibility labels | ⚠️ | Menu buttons have `aria-label`s, in-game text has none; sheets lack `aria-modal` / focus trap. |
| Haptics | ❌ | None in code. |
| Zoom | ⚠️ | `user-scalable=no`. |
| Orientation | ⚠️ | Works in both; should declare supported orientations in the wrapper and handle rotation mid-swing. |
| App icon, launch screen, `apple-touch-icon`, web manifest, theme colour | ❌ | None found in `index.html` or the repo root. |
| Privacy policy URL / privacy nutrition labels | ⚠️ | PRIVACY.md and the in-game text exist; App Store Connect needs a **hosted URL**. The in-game list of raw storage keys is not user-friendly. |
| Age rating / content | ⚠️ | Full chaos has alcohol and cigar content (Settings toggle, parent hold exists). Family mode still shows 🍹 and "Bar tab" (#23). Expect 12+ or 17+ for the chaos mode. The first-launch mode choice is clear (`01-firstlaunch-se`). |
| Network use | ✅ | The game makes no requests (about 63 local files); leaderboard note says the iOS build is local-only. |
| Third-party licences | ✅ | In-app credits and `vendor/LICENSES.md`; CC-BY credits present. |
| Loading | ⚠️ | 10.7 MB read before the title is usable (daisy.glb.js 4.0 MB, voice-heart.js 3.3 MB, cart.glb.js 1.7 MB, three.min.js 0.6 MB, fonts). Models ship base64 inside `.js`, which adds about 33%. In the headless container the loading overlay lasted about 7 s (software GL; real devices will be faster, but also thermally limited). Lazy-load voices and Daisy after the title. |
| Memory / context loss | ❌ | No `webglcontextlost` handler; no pause on `visibilitychange` for simulation (audio only). |
| Crash safety | ✅ | A stuck-state watchdog exists in `main.js`; no page errors in any run. |
| Back button / system gestures | ⚠️ | Home-bar swipe on the bottom 20 px: SWING button bottom edge is only 20 px above the viewport bottom on P. Check `safe-area-inset-bottom` on device. |
| In-game purchases / ads | ✅ | None. |
| Game Centre / leaderboards | ⚠️ | Local-only on iOS; consider Game Center instead of the web leaderboard. |

---

## 5. Comments on in-flight work

- **#112 / club bag**: this solves #3. Please keep a keyboard shortcut and make CLUB a tap-to-open bag, not a cycler.
- **#110 Snack tab**: also change the 🍹 icon and "Bar tab" label in `#tl` and `#drinkBtn` for Family (`63-aim-family`).
- **#113 island HUD**: in my run `Tee off` / `Fly home` are 40 px tall; use 44 pt. Also the "A new mystery on your map" toast sits directly under the Lei and Menu chips (`91-island-free`).
- **#114 damage meter**: no conflict seen; just be sure it does not join the fishing stack (#2).
- **#115 / #105**: not reviewed here (visual).
- **#116 Caddy mode**: a good home for the "assist" and one-button swing ideas, and for club suggestion that could also fix #3.
- **#106 daily challenge**: the Scores button is the only entry to leaderboards; put the daily challenge next to Quick round on the title.

## 6. Screenshots (this folder)

`01-firstlaunch-se`, `02-title-iphone14p`, `11-aim-iphone14p-chaos`, `12-meter-phase1-*`, `21/23/24/25-*` (Free Drive, flight, boat, fishing), `31-title-options-iphone14l-chaos`, `32-settings`, `34-about`, `41-aim-xl-real`, `51-tt-run`, `55-range-menu`, `58-chase`, `60`–`63` (Family), `70-vspaul-aim`, `71-drinks-menu`, `80-desktop-aim`, `91-island-free`.
