# Cart Chaos Golf: App Store pre-submission review (persona C, App Review)

Build: `claude/preview` (all features). Tested in headless Chromium (SwiftShader WebGL) at iPhone 390×844 (3× for menus, 1× for gameplay because software GL is too slow at 3×), iPhone landscape 844×390, iPad 1024×1366 and iPad landscape 1366×1024. three.js r128 and GLTFLoader were served locally because cdnjs is blocked in this sandbox. Screenshots are in `review/shots/`.

Played: golf on Cliffside and Parkland, Vs Paul, a deliberate shank into the chase and run-over plus the help-up, the drinks menu and drink-making on the course and in Free Drive, a cigar order, Free Drive at 90 mph with airtime, a forced 60 mph+ ejection, the boat and the fishing tutorial, a Time Trial finish with name entry, the leaderboard, the driving range, and Settings including the Adult content toggles. No page errors or JS exceptions appeared in any run. The only console error is the blocked Google Fonts request.

Note: I assumed a WKWebView or Capacitor shell with the game files bundled. Where a finding depends on how you wrap the game, I say so.

---

## 1. Likely rejection reasons, ranked by severity

### R1 (high): Code and assets loaded at runtime from third-party CDNs (Guidelines 2.5.2 and 2.1)
**Evidence:** `index.html:8-11` loads three.js from cdnjs, GLTFLoader from jsDelivr and fonts from fonts.googleapis.com. Everything in the game depends on three.js.
**Why it gets rejected:** with no network (airplane mode, a captive portal, or China, where Google Fonts and often jsDelivr are blocked) the app opens to a title card over a blank canvas and nothing works. App Review rejects that under 2.1 (the app doesn't work). Downloading executable JavaScript from the internet into a native wrapper is also exactly what 2.5.2 forbids ("apps may not download, install, or execute code which introduces or changes features"). Reviewers do flag remote `<script src>` in wrapped apps. The fonts request sends the user's IP address to Google, which also affects your privacy label (R6).
**Fix:** vendor `three.min.js` (r128), `GLTFLoader.js`, Fredoka and Nunito (both OFL) into the bundle. Remove the `preconnect`. Serve everything from the app (Capacitor `capacitor://` or a WKURLSchemeHandler). Test the app with networking turned off.

### R2 (high): Sexualised camera framing of Daisy (1.1.4 risk; at minimum it raises the age rating)
**Evidence:**
- `review/shots/iphone1_22_helpup.png`: after a run-over, the "take her hand" camera lies on the ground looking straight up at Daisy, who is bending over the player in a pleated mini skirt. The frame reads as an upskirt angle. A reviewer who sees it once will screenshot it.
- `review/shots/iphone1_13_drink_hand.png`: the drink-making camera sits low and behind her at skirt height while she reaches over the cart.
- Model build: `tools/build_daisy_glb.py:19-30` deliberately shapes the body ("hourglass", "lifted chest … fuller on top"). The outfit is a low-cut tank top and a micro pleated skirt (`tools/build_daisy_glb.py:54-55`). `tools/renders/daisy_proportions.png` shows nipple-like shading through the tank top.
- Dialogue adds flirtation: "Marry me. Kidding! ...mostly. 💍", "Be still my heart…", "😘", "hon", "baby" (`js/data.js:61-68`), and the footlong described as "A full twelve inches" (`js/drinks.js:19`).

On its own the character is not "overtly sexual" content, so a straight 1.1.4 rejection is unlikely. But the low camera angle, the body shaping and the "cart girl" framing together will push the rating to Mature/Suggestive Themes. A reviewer who decides the help-up camera is voyeuristic can reject under 1.1.
**Fix:**
- Help-up: put the camera at eye level beside her (over the player's shoulder) and cap the upward pitch so the camera never looks up from below her hips. `encounters.js` "hu_*" phases.
- Drink-making: frame her from the front or side at chest height, not low and behind.
- Model: rebuild with neutral bust settings (`BUST_LIFT`, `BUST_TOP` = 0) and an opaque tank-top material so no shading shows through. Use a golf skort or knee-length skirt and a polo (the build script already calls the garment `polo`).
- Lines: cut "Marry me", "😘" and the "twelve inches" gag. They add rating weight for no gameplay value.

### R3 (high): Alcohol served to the driver while driving, and proactive cigar offers (1.4.3, plus a 1.4.5 / age-rating concern)
**Evidence:**
- In Free Drive the drink menu (beer, hard seltzer, Transfusion with vodka, gin cocktail) opens while you are driving: `js/drinks.js:68-70`, `review/shots/iphone1_45_drive_drinkmenu.png` and `iphone1_46_drive_drink_station.png`. The same mode rewards 100 mph and "be thrown out of the cart at 60 mph" with unlocks (`js/challenges.js:15,18`).
- Daisy offers a cigar unprompted after 30% of alcoholic drinks (`js/drinks.js:26,80,207-222`) and lights it for you (`iphone1_76_cigar_lit.png`).
- "NO WAY! Drinks are on me!" is the reward for a great shot (`js/data.js:62`).
- Both the Alcohol & cigars and Crashes toggles default to ON (`js/adult.js:3-5`), and nothing asks for an age.

1.4.3 bans apps that "encourage consumption of … tobacco … or excessive amounts of alcohol". Drinking while driving at 100+ mph, plus a character who pushes tobacco, is the pattern reviewers act on. Credit where due: alcohol gives no gameplay advantage, since only the sports drink and cold brew have perks.
**Fix (pick at least the first two):**
1. In Free Drive, offer only the alcohol-free menu. Daisy is the passenger, but the player is the driver.
2. Delete the unprompted cigar offer (`cigarOfferGate` and `cigarOfferDrive`). Better still, drop cigars entirely, which removes the tobacco answer from the rating.
3. Default `ADULT.alcohol` to off, or show an age prompt on first launch before enabling it. Make the alcohol items read as optional flavour, not a reward.
4. Change "Drinks are on me!" to something like "Lemonade's on me!".

### R4 (medium-high): "Turn off for a family-friendly game" is not true (2.3 accuracy; it also matters for the rating)
**Evidence:** Settings (`index.html:96-99`, `review/shots/iphone_02_settings.png`). The Crashes toggle only gates ejection and damage (`js/eject.js:23`, `js/damage.js:13`). The core punishment of being deliberately run over by Daisy's cart, with a WHAM, a white impact flash, a tumble and a +1 stroke (`js/encounters.js:358-380`, `iphone1_21_runover_splat.png`, `iphone1_22_helpup.png`), and Daisy running Paul over (`js/paulrun.js`), both stay on. A reviewer who switches everything off and still gets run over will treat the label as misleading.
**Fix:** either have Crashes off also replace the run-over with a non-contact outcome (she honks, stops short and you take the stroke), or reword the note to "Turns off drinks, cigars and high-speed crashes". Either way, answer the violence questions in the questionnaire for the run-over.

### R5 (medium): Leaderboard names have no filtering or moderation (1.2, becomes high if the board goes online)
**Evidence:** name entry accepts any 3 to 12 characters and strips only `<>&"` (`js/challenges.js:492-498,556`). `review/shots/iphone1_71_tt_name_entry.png` and `iphone1_73_leaderboard_name.png` show "FCKU69" saved and displayed. The "shared" board uses `window.claude.use('db')` (`js/challenges.js:266-302`), which exists only inside a Claude artifact. In a WKWebView it silently falls back to a device-local board, so the shipped app as-is has no cross-user content.
- Local-only: 1.2 does not apply (users only see their own names). Still, add a profanity filter, because reviewers type rude names to test.
- If you add any online board: 1.2 requires all of the following: a filter for objectionable content, a way to report a name, a way to block a user, a way to remove offending entries, and published contact information. App Review checks for these.
**Fix:** use Game Center leaderboards (`GKLeaderboard`). Apple then handles identity, nicknames, reporting and moderation, and 1.2 is satisfied with almost no work. Remove the `window.claude` path from the iOS build. If you keep your own backend, add a word-list filter client-side and server-side, a "Report" link on each row, local hiding of reported or blocked IDs, and a takedown tool.

### R6 (medium): No privacy policy; privacy label not decided yet (5.1.1, App Store Connect requirement)
**Evidence:** the code has no privacy or credits link (`grep -i privacy` finds nothing). Every app needs a privacy policy URL in App Store Connect and an accessible link in the app.
**Data inventory from the code:**
- localStorage only: settings, best times, ghost traces, the player name, fish records (`js/challenges.js:9-10`, `js/adult.js`, `js/drive.js:30-31`, etc.). Nothing leaves the device.
- No analytics, ads, IDFA, ATT, cookies or fetch/XHR calls to your own servers. Good.
- The third-party requests are fonts.googleapis.com (IP address and user agent), cdnjs and jsDelivr. After the fix in R1 these go away.
- The shared board would store a name plus a user ID plus times on the artifact backend.

**Fix:** after R1, and with a local or Game Center leaderboard, the label can honestly be **Data Not Collected**. Publish a short policy that says so, mentions Game Center if you use it, and gives a contact address. Link it from Settings. If you run your own leaderboard backend instead, declare "User Content: Other" (the nickname) and "Gameplay Content", both linked to an identifier and not used for tracking. If that backend creates accounts, you also need in-app account deletion (5.1.1(v)).

### R7 (medium): Missing CC-BY and licence attribution (5.2.1 / 5.2.2)
**Evidence:** Daisy and Paul are built from MakeHuman community assets. `tools/build_daisy_glb.py:50-58` uses `elvs_ladies_tank1`, `mtknife_pleated_mini_skirt`, `punkduck_tennis_shoes`, `punkduck_sun_visor_sports_visor`, `elvs_ladies_sunglass1`, `ponytail01`, `eyebrow010` and `eyelashes04`. Several of these are CC-BY, which requires credit. `tools/build_daisy_glb.py:1` and `tools/build_paul_glb.py:1` both say "credited in README", but `README.md` contains no such credits. The app has no credits screen.
**Also needed:** Kokoro-82M (Apache-2.0) needs its licence text, and NOTICE if it has one, shipped with the app. three.js needs its MIT notice. Fredoka and Nunito need the OFL. The characters themselves look original; I saw no real-person likeness or branding.
**Fix:** add an "About & credits" sheet under Settings. List each MakeHuman asset with its author and licence (taken from each `.mhclo` file's `author` and `license` lines), MakeHuman (CC0 base mesh), Kokoro-82M (Apache-2.0, with the voice names), three.js (MIT) and the fonts (OFL). Include the full licence texts in the bundle. A reviewer won't always check this, but a rights holder can file a 5.2 complaint.

### R8 (medium): Audio interruptions and the silent switch (2.1 / HIG)
**Evidence:** `js/audio.js:6-14` creates one AudioContext on first touch and never calls `resume()`. The code has no `visibilitychange` or `statechange` handling. The engine oscillator runs for the whole session at zero gain. Voice lines play through an `<audio>` element (`js/audio.js:57-60`).
**On iOS:** after a phone call, Siri or an alarm, the AudioContext goes to `interrupted` and stays there, so all sound effects stop until the app is killed. The game also plays `<audio>` voice clips while the ring/silent switch is on, but Web Audio effects behave differently, so the experience is inconsistent. Reviewers commonly test with the silent switch on and with a call interruption.
**Fix:**
- JS: on `visibilitychange`, suspend the context when the page is hidden and resume it when visible. Also resume on `AC.onstatechange` when the state is `interrupted` or `suspended` and the page is visible. Stop the engine oscillator when you are not driving.
- Native: set `AVAudioSession` to `.ambient`. That makes the game respect the silent switch and lets the user's music keep playing. Set `navigator.audioSession.type = 'ambient'` on iOS 17+ as well.

### R9 (medium): Performance and memory on older devices (2.1 crash risk)
**Evidence:** about 14 MB of models and 6 MB of voice audio ship as base64 inside `.js` files (`models/*.glb.js`, `voices/*.js`), which costs a third more bytes plus string-decoding time on the main thread. The scene uses PCF soft shadows with a 1024 map on touch, antialiasing, DPR up to 1.5 on touch (`js/scene.js:5-13,86`), endless streamed terrain, instanced grass, and two skinned characters. Cold load took 6 to 8 s on a desktop CPU with software GL.
**Risk:** on 3 GB devices (iPhone XR/11/SE 2 era) the WKWebView content process can be killed by jetsam. The app then shows a white screen, which App Review logs as a crash under 2.1.
**Fix:** ship the `.glb` and `.mp3` files as binaries loaded from the bundle. Add a Low quality tier, picked automatically when `navigator.hardwareConcurrency <= 4` or on low-memory devices: DPR 1, no shadows or basic shadows, shorter grass and terrain radius. Watch `webglcontextlost` and recover. Profile on a real iPhone XR/11 in Instruments.

### R10 (low-medium): Minimum functionality for a wrapped web app (4.2)
The game has plenty of content: two courses, a match mode, Free Drive, Time Trial, a range and fishing. It passes 4.2 on substance. What reviewers penalise in web wrappers is browser behaviour leaking through. Before submitting, check:
- Disable link previews, long-press callouts and text selection in the WKWebView, plus pinch and double-tap zoom. The viewport already sets `user-scalable=no`, but WKWebView needs `allowsLinkPreview = false` and `-webkit-touch-callout: none`.
- Turn off bounce and overscroll (`scrollView.bounces = false`).
- Turn off the "Browser" voice option's dependency on `speechSynthesis`, or test it. It works in WKWebView, but some voices are not installed.
- The help sheet says "tap 🍹 Drink" but the button is an icon or "Order a drink" (`index.html:119` against `iphone1_10_golf_aim_coast.png`). Small, but reviewers read instructions.
- Never let a raw web error page show: handle `webView(_:didFail…)`.

### R11 (low): Visual polish that reads as "incomplete" (2.1)
- A hidden toast (`#chToast`) peeks 4 px into view at the top centre in every in-game screen, as an orange sliver. See any `iphone1_*` shot. `js/challenges.js:37`: translate it further, or set `visibility:hidden` when empty.
- Fishing: the fishing HUD card is covered by the drink button and Menu in portrait (`iphone1_51_fishing.png`).
- iPad landscape: the mph readout at the top left is nearly invisible over the sky (`ipadL_93_freedrive.png`).
- Golf HUD: "Lie: tee box" wraps into the corner on iPhone portrait (`iphone1_10_golf_aim_coast.png`).
- "Bar tab $9" uses a real currency sign. There is no IAP, so this is fine, but expect a reviewer question on whether purchases exist. Consider "Tab: 9 🪙" or say "pretend" in the help text.

### Checked and fine
- **Simulated gambling:** none. No betting, casino, loot boxes or random paid rewards (grep for bet, wager, casino, slot, lottery and loot found only grass-instancing "slots").
- **Blood and gore:** none. Ejections are slapstick tumbles and crawls with stars and groans (`js/eject.js:1-20`, `iphone1_42/43/44_*.png`).
- **IAP, ads, tracking, ATT:** none.
- **Safe areas:** HUD, drive HUD, toasts and panels all use `env(safe-area-inset-*)` and `viewport-fit=cover` (`css/style.css:19-20,73,134,190`). Landscape and portrait both lay out correctly on iPhone and iPad.
- **Tap targets:** touch mode sets 44 px minimums on buttons (`css/style.css:141-156,232,281`). A DOM audit of the in-game touch HUD found no visible control under 44×44 pt. The title-screen segmented buttons are 44 to 52 px in touch mode.
- **Captions:** every voice line also appears as a speech bubble. Good.

---

## 2. Expected age rating (2025 system: 4+ / 9+ / 13+ / 16+ / 18+)

**As submitted today: 16+ most likely, possibly 13+.** These are my estimates. App Store Connect computes the rating from your answers, and Apple doesn't publish the exact mapping from frequency to tier, so confirm in the questionnaire.

| Questionnaire item | Honest answer for the current build | Effect |
|---|---|---|
| Alcohol, Tobacco or Drug Use or References | **Frequent**: an always-available drinks menu with named cocktails, beer, cigars that are lit and handed over, and a bar tab | the main driver; 16+ territory |
| Mature or Suggestive Themes | **Infrequent/Mild** at best; Frequent if the reviewer weighs the low camera angles and the flirt lines | 13+ to 16+ |
| Cartoon or Fantasy Violence | **Frequent**: run over after every bad shot; ejection crashes | 13+ |
| Realistic Violence | arguable: realistic human models hit by a vehicle. If the reviewer reads it this way, 16+ | |
| Profanity / Crude Humor | Infrequent/Mild ("Ew. That was hideous.", the footlong gag) | 9+ to 13+ |
| Gambling / Simulated Gambling / Contests | None | — |
| User-generated content / messaging | None if the board is local or Game Center | — |
| Unrestricted web access | **No.** Make sure no link opens the web | — |

The in-app Adult content toggles do not lower the rating. Apple rates the content the app can show, and both toggles default to ON.

**What gets it to 13+:** no cigars; no alcohol in Free Drive; alcohol behind a default-off toggle; the camera fixes in R2 and the dialogue trims; the run-over shown as a cartoon "bonk" (stars, no impact flash). Then you can answer alcohol as Infrequent/Mild, suggestive themes as None, and cartoon violence. That is a clean **13+**.

**What gets it to 9+:** all of the above, plus no alcohol at all (Daisy sells lemonade, iced tea and hot dogs), plus the run-over replaced by a non-contact near-miss chase (she skids to a stop and you take the stroke). Cartoon violence becomes Infrequent/Mild, which is **9+**.

---

## 3. Metadata, privacy and policy items needed before submission

1. **Privacy policy URL** (required), hosted page and in-app link. See R6 for the wording basis.
2. **App Privacy label:** "Data Not Collected" once R1 is done and the leaderboard is local or Game Center. Otherwise declare per R6.
3. **Age-rating questionnaire,** answered honestly per section 2. Under the 2025 questionnaire you also answer the in-app controls and capabilities questions: no parental controls, no age assurance, no messaging or UGC, no advertising.
4. **Support URL** with a working contact address.
5. **Screenshots** of actual gameplay for 6.9" and 6.5" iPhone and 13" iPad. Leave out the alcohol menu, cigars and the help-up angle (an image that contradicts the rating draws a closer review). No device frames with text that could be read as Apple endorsement.
6. **Description and subtitle:** "Three holes. One very opinionated cart girl." is fine. Don't promise online leaderboards unless they exist (2.3.1). Mention that the run-over is cartoon slapstick. Don't mention "AI voices" unless you're comfortable answering where they came from; they're fine (Kokoro, Apache-2.0).
7. **Category:** Games › Sports (or Casual). **Do not** pick the Kids category (5.1.4 and alcohol).
8. **Export compliance:** no encryption beyond HTTPS. Set `ITSAppUsesNonExemptEncryption = NO`.
9. **Credits and licences screen** in the app plus licence files in the bundle (R7).
10. **Review notes:** "Single-player game, no account, no network required. Settings › Adult content toggles drinks and crashes. Free Drive: tap Free drive on the title screen. The leaderboard is local / Game Center." Notes like these speed up review and stop reviewers hunting.
11. **Game Center entitlement** if you adopt it for the leaderboard (recommended).

---

## 4. Quick wins (each about an hour or less)

1. Vendor three.js, GLTFLoader and the fonts locally (R1). This is the most likely single cause of a rejection.
2. Free Drive menu: filter out `alc` items when `G.state === 'drive'` (`js/drinks.js:68-70` → `showDrinkMenu`, or `menuToday()`).
3. Delete the unprompted cigar offer: set `OFFER_CHANCE = 0` (`js/drinks.js:26`).
4. Default `ADULT.alcohol` to `false` (`js/adult.js:5`: use `=== '1'`).
5. Clamp the help-up camera pitch so it never looks up past horizontal at Daisy. Reposition the drink-making camera.
6. Cut "Marry me", "😘", "baby" and "twelve inches" (`js/data.js:61-68`, `js/drinks.js:19`). Change "Drinks are on me!" to "Lemonade's on me!".
7. Profanity filter on the leaderboard name (a small word list plus leetspeak normalisation) in both name inputs (`js/challenges.js:498,556`).
8. Fix the Crashes toggle copy, or make it also soften the run-over (R4).
9. AudioContext resume and suspend on `visibilitychange` and `statechange`; set the native audio session to `.ambient` (R8).
10. Add an About & credits sheet plus a privacy link in Settings (R6, R7).
11. `@media (prefers-reduced-motion: reduce)`: skip the white impact flash (`koFlash`, `js/encounters.js:356`) and the camera shake and roll during the run-over and ejection. This is accessibility and photosensitivity hygiene, and it helps if you fill in the Accessibility Nutrition Labels.
12. Add `aria-label` to `#tSprint` (`index.html:77`; it is the one touch button without one). Fix the orange toast sliver and the overlaps in R11.

---

### Screenshot index (`review/shots/`)
- Menus at 3×: `iphone_01_title`, `iphone_02_settings` (Adult content box), `iphone_03_help`, `iphone_04_leaderboard`, `iphone_05_timetrial_pick`
- Golf: `iphone1_10_golf_aim_coast`, `iphone1_30_parkland_vspaul`, `iphone1_31_paul_turn`, `iphoneL_81_golf`, `ipad_92_golf`
- Drinks: `iphone1_11_drink_menu`, `iphone1_12_drink_making`, `iphone1_13_drink_hand` (low rear camera), `iphone1_45_drive_drinkmenu` (alcohol while driving), `iphone1_46_drive_drink_station`, `iphone1_76_cigar_lit`
- Chase and run-over: `iphone1_20_chase_start`, `iphone1_21_runover_splat`, `iphone1_22_helpup` (**the upskirt-angle frame**)
- Free Drive and crashes: `iphone1_40_freedrive`, `iphone1_41_drive_fast`, `iphone1_42/43/44_eject_*`, `ipadL_93_freedrive`
- Boat and fishing: `iphone1_50_boat`, `iphone1_51_fishing` (HUD overlap)
- Time Trial and leaderboard: `iphone1_70_tt_finish`, `iphone1_71_tt_name_entry`, `iphone1_73_leaderboard_name` (unfiltered name), `iphone1_56_leaderboard_after`
- Range: `iphone1_60_range`, `iphone1_61_range_shot`
- Other: `iphoneL_80_title`, `ipad_90_title`, `ipad_91_settings`

Limits of this test: there was no real iOS device, so I couldn't directly test WKWebView, silent-switch or interruption behaviour, notch rendering, or memory. Those findings come from the code plus known iOS behaviour and need confirming on a device.
