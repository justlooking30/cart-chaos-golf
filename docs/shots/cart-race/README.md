# Cart Race screenshots and clip (PR: Cart Race mode, branch claude/cart-race-mode)

Headless Chromium (software GL), game running from `file://`.

- `title-*.png`: the title with the new Cart Race button (phone portrait and landscape; `title-375x667.png` is the short-phone layout, three buttons to a row).
- `race-count-*`, `race-go-*`, `race-finish-*`: the 3-2-1, racing (with Flo's banter bubble) and the results screen at 390x844, 844x390 and 1280x720, and in Family mode (`family-390x844`).
- `countdown-480x270.png`, `bump-480x270.png`, `tumble-airborne-480x270.png`, `tumble-stars-480x270.png`: frames from the clip.
- `cart-race-clip.mp4` (14 s, 12 fps, 480x270): the start (3-2-1, GO), Paul nudging the back of your cart, then a forced sharp turn on a steep side slope: the cart rolls (cannon-es decides), tumbles with dizzy stars while Flo asks if you are okay, and is put back on its wheels at the last checkpoint after about 2 s. Each frame was rendered by stepping the game by hand at 1/12 s, because software GL draws about 2 frames a second.
