> **v2** (`cart-chaos-golf-trailer-v2.mp4`, `poster-v2.png`, 59.9 s, 34 MB) is re-rendered on current main (new ocean and coast, flags, secret volcano island).
> The wing shot no longer tilts (the cart is released from the throttle once the wings open, and the cameras sit level on the side), "WE'RE FLYING?!" is placed on the video clock at the moment the wings open,
> the leaderboard uses clearly fictional demo names (DemoDuck, SampleSam, ...) and there is a new volcano fly-over beat (`s6b_volcano`). The timeline below is the v2 cut; v1 is kept for reference.

# Cart Chaos Golf: promo trailer

v1 `cart-chaos-golf-trailer.mp4`: 62.9 s, 1920x1080, 30 fps, H.264 + AAC, about 36 MB. `poster.png` is a 1920x1080 key frame.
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
s1_open        0.00s  dur 8.00
s2_tee         7.50s  dur 6.83
s3_daisy      13.93s  dur 6.00
s4_bad        19.53s  dur 9.67
s5_paul       28.80s  dur 6.83
s6_fly        35.23s  dur 6.50
s6b_volcano   41.33s  dur 3.33
s7a_boat      44.27s  dur 2.50
s7b_trial     46.69s  dur 2.17
s7c_board     48.77s  dur 1.83
s7d_drinks    50.53s  dur 1.83
s8_end        51.86s  dur 8.00
total 59.86
```
(see the layout above for exact v2 start times: cold open, tee shot, Daisy's cheer, bad shot and bump, Paul, wing flight, volcano fly-over, montage of boat/fishing, time trial, leaderboard, drinks, end card)

## Known weak spots
- The captions and the end card are drawn over the game; the leaderboard names are invented demo entries.
- The scene is stepped at 30 fps with the game's own animation rates, so a few game animations (cart wheels at flight speed) look slightly stepped.
- The wings use the game's simple flat model.
