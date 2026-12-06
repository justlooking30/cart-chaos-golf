# Cart Chaos Golf: promo trailer

`cart-chaos-golf-trailer.mp4`: 62.9 s, 1920x1080, 30 fps, H.264 + AAC, about 36 MB. `poster.png` is a 1920x1080 key frame.
Original content only: the game's own art, Daisy's and Paul's recorded voice lines, and an original synthesized soundtrack. Nothing in the game was changed.

## How it was made
1. **Frame-exact capture** (`lib.js`, `shots.js`, `shotdefs.js`, `page_helpers.js`). The game runs in Playwright Chromium (software GL) with `performance.now` and `requestAnimationFrame` replaced by a virtual clock and `Math.random` seeded.
   Each frame advances the main loop by exactly 1/30 s, then the 1920x1080 canvas (or the whole page for DOM overlays) is saved as a JPEG. Pixel ratio is 1 and shadows are on; the game has no graphics setting.
   Every shot is a separate, repeatable process and several run in parallel (about 2.5 s per frame).
2. **Look and cameras** are injected at runtime (`page_helpers.js`): a golden-hour grade (low warm sun, warm sky and fog, long shadows) and scripted dolly, crane and chase cameras through `renderer.render`.
   The HUD is hidden, except for the montage beats. The game's own cameras are used for Daisy's visit, the chase and the bump (eye level on Daisy).
3. **Soundtrack** (`audio.py`): the game's voice MP3s are decoded from `voices/*.js`, placed from event logs (`frames/<shot>/events.json`, recorded while rendering) and mixed with an original 124 BPM track
   (numpy synthesis: pad, bass, arpeggio, hook, drums, riser) and synthesized SFX (club hit, splash, cart engine, wing sweep, horn, thuds). The music is ducked under speech.
4. **Edit** (`edit.py`, `timeline.py`): crossfades, Fredoka captions, light grade and vignette, then x264 (crf 22, maxrate 4.6M, faststart).

Rebuild: `node shots.js <shot>` for each shot in `shotdefs.js` (frames go to `promo/frames/`, git-ignored), then `python3 audio.py && python3 edit.py` (add `--res 720` for a small version). Needs `playwright`, `ffmpeg`, `numpy`.

## Shot list (timestamps in the final video)
```
s1_open        0.00s  dur 8.50
s2_tee         8.00s  dur 6.83
s3_daisy      14.43s  dur 6.00
s4_bad        20.03s  dur 9.67
s5_paul       29.30s  dur 6.83
s6_fly        35.73s  dur 12.00
s7a_boat      47.33s  dur 2.50
s7b_trial     49.75s  dur 2.17
s7c_board     51.84s  dur 1.83
s7d_drinks    53.59s  dur 1.83
s8_end        54.93s  dur 8.00
total 62.93
```
1. 0:00 Cold open: low push over the surf, sea stacks and cliff of The Leap
2. 0:08 Tee shot: address, swing, tracer, landing by the flag
3. 0:14 Daisy drives up and cheers ("Smooth swing, champ!")
4. 0:20 Bad shot into the rough, Daisy's chase and a cartoon bump
5. 0:29 Paul's swing and his line
6. 0:36 Free Drive: boost, wings at 120 mph, coast flight, water landing
7. 0:47 Montage: boat and fishing catch, time-trial gates, leaderboard, drinks menu
8. 0:55 End card: title, tagline, "Play free in your browser"

## Known weak spots
- The captions and the end card are drawn over the game; the leaderboard names are invented demo entries.
- The scene is stepped at 30 fps with the game's own animation rates, so a few game animations (cart wheels at flight speed) look slightly stepped.
- The wings use the game's simple flat model.
