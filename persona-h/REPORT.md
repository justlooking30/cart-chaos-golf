# Persona H: 35-year-old casual, phone in gaps, laptop at night

Screenshots are in `persona-h/shots/`.

**How I tested.** I loaded `index.html` over `file://` (the static server was blocked in my sandbox), drove it with Playwright, and stayed in character for the feedback.

**Where I played for real, and where I took shortcuts.**
- **Real inputs:** taps, drags, keys and swings.
- **Shortcuts:** I switched the renderer off between screenshots to save time, and I jumped into the Putting Gardens with the `volcEnter()` hook. In the online match my bot skipped Daisy's scenes.
- **Not done:**
  - I did not reach the secret island.
  - I could not judge sound.
  - Frame rate in software GL is meaningless, so I have no performance opinion.
  - I only saw the cigar prompt in the code, not on screen.

## 1. Verdict
- **Would I keep playing?** Yes. The first two minutes are quick and friendly, the swing meter is easy to learn, and it looks far better than a free browser golf game has any right to.
- **Would I tell a friend?** Yes, for the online 1v1. It worked end to end on two landscape phones, and a friend match is what I'd actually use this for.
- **What stops me recommending it blindly:** the landscape-phone screens that clip text (online lobby, final card, settings), and the front menu hides "Full 9" and "Vs Paul" behind a collapsed panel.

## 2. Top 5 problems, ranked by how likely they are to make me quit

### 1. Online lobby is cramped on a landscape phone
- **Where:** Online match > host or join, at 844x390.
- **What I did:** Opened the lobby, shared the code, joined as the guest.
- **What happened:**
  - The Copy invite, Ready, Start and Leave buttons stack over the player list and the settings rows.
  - On the host's screen the "Not ready" status for Mike and the hint line sit behind the buttons.
  - The Easy / Normal / Pro row is cut off at the bottom, so I had to scroll to find the settings.
  - This is the one screen a friend sees first, and it looks broken.
- **Shots:** `shots/s3-03-lobby-host.png`, `shots/s3-04-lobby-guest.png`
- **Fix:** In short landscape viewports, switch to two columns (players and settings on the left, buttons on the right), or make the button block non-sticky.

### 2. Final card clips its text on landscape
- **Where:** End of an online match, landscape phone.
- **What happened:** The "Halved." caption is cut off, and the line below it ("Halved: split the round. 🍹") is hidden behind the Rematch button. I only saw it in the page text.
- **Shot:** `shots/s3-08-G-final.png`
- **Fix:** Let the card body scroll above the buttons, or shrink the table in landscape.

### 3. Round choices are buried
- **Where:** Title screen on the laptop.
- **What I did:** Wanted a 9-hole match against Paul.
- **What happened:**
  - The big yellow button is always "Quick round", even after I saved Full 9.
  - "Full 9 holes" is a small secondary button.
  - Course, level and Vs Paul only appear after opening "Round options", which looks like a summary line, not a control.
  - The title backdrop kept showing Cliffside after I picked Parkland.
  - The first hole of my "Full 9" was on whichever course was last saved.
- **Shots:** `shots/s2-01-title-desktop.png`, `shots/s2-02-options.png`
- **Fix:** Make the main button follow the last-used mode ("Continue: Full 9, Parkland, vs Paul"). Show course and partner as chips outside the fold.

### 4. Settings is one long scroll, and small hints don't scale
- **Where:** Settings, at Extra large text.
- **What happened:**
  - There are about 12 settings in a single column.
  - The grey hint lines (Family mode, Shot tracer) stay tiny at "Extra large".
  - A row is clipped mid-scroll under the Done button, so nothing tells you there is more below.
  - The text-size control works on the title and HUD (checked on the title: the Quick round button and "Round options" row grew with it).
- **Shot:** `shots/s2b-02-settings-xl.png`
- **Fix:** Group into sections (Sound, Look, Game). Scale the hint text with the setting. Add a scroll fade at the bottom.

### 5. Too many stacked text layers on the phone's first swing
- **Where:** Guided first hole, phone portrait.
- **What happened:**
  - Five things are on screen at once: the meter hint line, the "Your first swing" banner, the "1. Aim" step card, a "Skip tutorial" pill and the "Hole 1: Warm-Up" banner.
  - They fight for the same strip. The hole banner also sits over the aim line and ball.
  - On the desktop tee the hole banner covers the flag (`shots/s2-hole1-tee.png`).
  - A related nit: on the par-3 "Lily Pad" the auto-selected club is a 9 Iron at 144y for a 152-yard hole, so a newcomer starts short.
- **Shots:** `shots/s1-03-guided-aim.png`, `shots/s1-04-meter-power.png`
- **Fix:** Show only the current step. Fade the hole banner after about 2 seconds, or move it off the aim line. Pick the club that reaches the pin.

## 3. What was fun, top 5
1. **Online 1v1 works.** Host, join, ready, a three-hole match and a halved result, with matching cards on both phones and a clear "your turn / waiting" HUD. `shots/s3-05-H-aim.png`
2. **The first two minutes.** The mode choice is two big buttons, then a single "Play your first hole · about 2 minutes" button. No text wall. `shots/s1-02-after-mode.png`
3. **Daisy's chase and ride.** I hit a tree and the "Uh oh... here comes Daisy" HUD, arrow and DAISY · 13 yd marker told me exactly what was going on. After the run-over she apologises, picks me up and drives me to the ball in about 15 seconds, and Space skips it. `shots/s1-09-chase-b.png`, `shots/s1-08-chase.png`
4. **The drinks station.** The menu is clear, prices are shown, the Transfusion arrived with a fun line, and the tab updated ($9). `shots/s1-12b-drink-menu.png`, `shots/s1-13-drink-6.png`
5. **Free Drive and the Putting Gardens.** Boosting down the fairway over hills got me airborne (3 seconds of airtime at 99 mph in my test). The gardens have Flo greeting you at the tee and lovely putt-putt art. `shots/s2c-03-driving.png`, `shots/s2d-02-gardens-b.png`

Also good:
- The 9-hole card with a "New best!" and handicap line is a nice end to a round. `shots/s2-card9.png`
- Family mode behaved: after an out-of-bounds shot Daisy gave a friendly lift and no chase.
- Paul's match showed "You 1 UP" on the card. `shots/s2b-05-paul.png`

## 4. Smaller nits
- During Paul's turn the camera showed empty fairway with "Paul's turn" over it. I never saw him swing in that frame.
- The landscape HUD (hole info, strokes, Paul or Mike, match, tab) takes up about a third of the top-left. The aim meter at the top is thin.
- The meter's help text ("Drag or ◀ ▶ to aim · CLUB · tap SWING") is very small on phone.
- The shot tracer is a wide yellow wedge on the first hole and covers a lot of the fairway on a phone.
- The drink menu is just 5 items on the front 9, and not every item leads to the cigar offer (Ice water doesn't), so the flow is inconsistent. That's fine, but the "free" row sits oddly beside paid ones.
- My bot's holes took a few minutes each in software GL, so I can't say anything about real frame rate.
- The Daily challenge and Time Trial buttons compete with Quick round for attention on the title.

## 5. Scores (1-10)
| Area | Score | Note |
|---|---|---|
| First 2 minutes | 9 | Mode pick, one yellow button, the first hole is guided. Only the stacked text on the phone hurts. |
| Controls | 8 | Three-press meter is easy. Aim drag and buttons both work. Keys on desktop are clearly labelled. Joystick for the chase worked. |
| Fun | 8 | Chase, drinks, Free Drive, gardens and Paul all add variety. |
| Look | 9 | Great trees, water and Daisy. Hole banners cover the aim line. |
| Sound | n/a (6 guess) | I couldn't hear anything in headless Chromium. Voice lines, SFX and music are in the code. |
| Online play | 7 | Core flow works well. Docked a lot for the cramped landscape lobby and the clipped final card. |
