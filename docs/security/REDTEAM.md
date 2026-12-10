# Red team report: Cart Chaos Golf

Authorised testing of the owner's own code. Everything ran against a local copy served from `file://` in headless Chromium (swiftshader). No traffic left the container: every `http(s)` request was aborted by the harness, and the artifact runtime (`window.claude.use('db'|'user')`) was replaced by a local fake written in `tests/redteam.test.js`. Base: `origin/main` (21a0364). This builds on `docs/security/AUDIT.md` (dependencies, F1 to F4) and does not repeat it.

## Method

| Technique | What was done |
|---|---|
| Static review | Every `localStorage.getItem` (37 sites), every `innerHTML` sink that interpolates a value, every place text from storage or the shared db reaches the DOM, `showMsg()` (takes HTML), script-URL builders, the Family/Classic switch (`adult.js`, `family.js`), the resume save, the daily and lap boards. |
| Input fuzzing | Seeded random fuzzer (keys, button clicks, canvas clicks, viewport resizes, `visibilitychange`/blur/focus/pagehide, forced WebGL context loss and restore, mid-state restarts, `hit()` with random power) over Golf, Vs Paul, Family and Free Drive. 9 runs, 550 to 1 800 actions each. Result: 0 JS errors, no stuck state beyond the existing watchdog, heap 100 to 240 MB after ~100 s (not a long-session soak, see "Not covered"). |
| Hostile storage | Every `ccg-*` key set to wrong types, prototype keys, markup, huge values, `1e999`, and hand-crafted "plausible but wrong" objects; then the title, Stats, Goals panel, leaderboards, resume, Free Drive, fishing message and a finished time trial were exercised. |
| Hostile other player | A fake `window.claude` db delivering crafted snapshots to the `laps` and `daily-<day>` collections: `__proto__` document ids, markup, RTL override, zero-width characters, 100 000-character names, objects and strings where numbers belong, `1 ms` and `1e300 ms` laps, bad timestamps. |
| Physics | `NaN`, `±Infinity`, `1e9`, `1e30` cart speed; `NaN` and 10 000 km positions; `hit()` with `NaN`, `Infinity`, negative and absurd power and accuracy; `NaN` ball in flight. |
| Family leaks | A recorder on `say`, `showMsg`, `speak`, `speakPaul` and the bubbles while playing Family golf (good and bad shots, ride to the ball, Free Drive, drinks menu), scanned for alcohol, cigar, flirt and run-over wording; plus the first-launch path. |

## Findings

Reachability: **N** = a normal player, **D** = a player editing their own device (localStorage, console), **H** = another (hostile) player through the shared db or, later, the room.

| # | Finding | Severity | Reach | Status |
|---|---|---|---|---|
| R1 | **Family leak on first launch.** With the "How would you like to play?" dialog showing, pressing Space or Enter started a full Classic round (alcohol, chase, run-overs available) without a choice ever being made; `O`, `B` and Tab also reached the title behind the dialog. A child mashing keys on a fresh install reaches Classic content. Repro: fresh storage, click the page background, press Enter. | High | N | **Fixed** (`js/family.js`: keys are swallowed while the dialog is open and focus goes to the Family button; the title behind is `inert`). |
| R2 | **Name spoofing through other players' names.** `NameFilter.display()` passed bidi overrides (`U+202E`), zero-width and other invisible characters and `<>&"` straight to the board, so a name could read reversed, look blank or look like another player's name. Rendering used `textContent`, so no script ran. | Medium | H | **Fixed** (`js/namefilter.js`: invisible and control characters and `<>&"` are removed before filtering). |
| R3 | **Absurd laps on the shared boards.** `1 ms` or `0.001 ms` times sat at the top of the Fairway, Beach and Daily boards for everyone, and `1e300` printed a 300-digit time that distorted the table. | Medium | H | **Fixed** for implausible values (only 5 s to 1 h is listed, `js/challenges.js`, `js/dailycore.js`). A faked lap inside that range remains possible: **accepted**, see below. |
| R4 | **`__proto__` document id.** `next[d.id] = v` with id `__proto__` replaced the prototype of the snapshot map, so a hostile document's fields became extra "players" in `for..in`. Needs the db rules to allow that id (the audit recommends `id == uid`, so low in practice). | Low | H | **Fixed** (null-prototype maps, `Object.keys`, object and string checks on both boards). |
| R5 | **Damaged or edited `ccg-chal` crashed the game.** `sel.radio` above 3 threw in `chRefreshQuick()` on every Free Drive entry (frame loop kept alive, but the Free Drive HUD broke), a negative `sel.horn` such as `-3` threw on `H`, a non-array board (`tt.fairway = "x"`) threw in every leaderboard and in the Goals panel, a non-string `name` leaked into inputs, malformed ghost data reached the replay ghost unchecked. | Medium | D | **Fixed** (`chClean()` clamps every field to what the game writes). |
| R6 | **`ccg-best-fish` reached `showMsg()` (HTML).** `{"name":"<img src=x onerror=...>","wt":"x"}` ran script on the next catch (self-XSS) and a non-number weight threw in `toFixed`. | Low | D | **Fixed** (`js/drive.js`: name keeps letters only, weight must be a number). |
| R7 | **`ccg-round` with more scores than holes** was accepted by `roundLoad()`; `totalRel()` on the scorecard indexes the hole list by score, so an entry past the last hole throws. Also unbounded `tab`, `strokes` and ball coordinates (`1e30`) were accepted. | Low | D | **Fixed** (`js/ui.js`, `roundLoad()` clamps and drops bad parts). |
| R8 | **Script URL built from storage.** `ccg-daisy-voice` went into `voices/voice-<id>.js` unchecked (path segments such as `../`), and `ccg-textsize = constructor` passed an `in` test and wrote a function into `--ts`. | Low | D | **Fixed** (`/^[a-z0-9]{1,16}$/` for voice ids; `hasOwnProperty` for text sizes). |
| R9 | **`ccg-daily` garbage** (`"x"`, negative, `1e999` = `Infinity`, a `__proto__` key) was shown as "your best" and `Object.assign` copied the prototype key. | Low | D | **Fixed** (`dailyLocalBest()` and `withBest()` accept only real dates and plausible times). |
| R10 | **Non-finite values spread and froze the frame.** A `NaN`/`Infinity` cart speed or position (or a `1e9` speed that sent the cart 700 000 km away) made `engGain.gain.setTargetAtTime` throw every frame, which aborted the rest of `frameStep()` each time. A `NaN` ball in flight never ended. I could not produce a non-finite value with normal play (9 fuzz runs), so this is defence in depth. | Medium | D (console, a future physics bug) | **Fixed** (`sanityGuard()` in `js/main.js` puts the cart, ball and camera back the next frame; world radius capped at 200 km). |
| R11 | **Zero-power shot gave a `NaN` ball velocity** (`0 / 0` in the side-spin term). The swing meter never produces power below 0.05, so only the test hook or a future caller reaches it. | Low | D | **Fixed** (`js/golf.js`: power is clamped to 0 to 1.5, accuracy to -1 to 1, non-finite values become 0, and the side-spin term is skipped when there is no flight time). |
| R12 | **Unbounded audio nodes.** Each horn, drink or effect call created an oscillator with no cap; 12 000 calls in one tick made 12 000 nodes. | Low | N | **Fixed** (`js/synth.js`: at most 96 live tones and 40 live noise bursts, non-finite arguments ignored). |

### Accepted (documented, not changed)

| Item | Why |
|---|---|
| **Reload to undo a bad shot.** The resume save is written at the start of each shot (`golf.js` `enterAim` → `roundSave`), before the stroke is counted, so reloading during flight, a chase or the ride back resumes at the pre-shot position with the old stroke count. | A free mulligan in a single-player game with no shared ranking; the save exists precisely for lost connections and reloads. It does let a player chase a better personal best (`ccg-progress`). Acceptable; closing it would mean saving the stroke before the swing, which makes a crash during flight cost a stroke. |
| **Tampering to unlock everything / set impossible bests** (`ccg-chal.done`, `ccg-progress.goals`, `ccg-progress.bests`, `ccg-volcano-best`). | Cosmetic and local. The values are now clamped so they can no longer crash the game, but they are not authenticated and cannot be (client-only game). |
| **Daily challenge replays.** A player can replay the daily track any number of times. | By design; only the best time is kept (`DailyCore.withBest`, and the write rule keeps the faster time). |
| **Fake times in the 5 s to 1 h range on the shared boards.** | A client-writable board cannot prevent it (see AUDIT section 3). Server-side rules, if the artifact host supports them, are the only real fix. |
| **Family parent gate is a deterrent, not security.** `ccg-mode`, `ccg-fam-alc` and `ccg-fam-crash` can be edited in devtools, and the 3-second hold works with the keyboard. | A child with devtools can also clear site data. The gate stops accidental taps, which is its purpose. |
| **Family wording.** Family's Daisy still says "hon" in one pep-talk line (`FAMILY_LINES.bad`). | A mild endearment written deliberately for Family; no alcohol, cigar, flirt or run-over wording was found in any Family text captured. |
| **CSP is meta-only and has no `script-src`.** | See AUDIT F4: `script-src 'self'` is unreliable under `file://` and the artifact host injects its own runtime. Recommended for the iOS WKWebView build only. |

## Online 1v1 (#167)

`claude/online-1v1` did not exist on the remote when this review ran (`git fetch` reported no such ref), so there is no protocol to review yet. Recommendations for the builder, from what R2 to R4 and the Family leak showed:

1. Treat every field from the room as attacker input: check `typeof`, `Number.isFinite` and a range for each number (positions within the course, power 0 to 1.5, strokes 0 to 60, timestamps), and drop the message otherwise.
2. Store peers in a null-prototype map keyed by a validated id; never use `for..in`, `Object.assign` or `{...msg}` on a message.
3. Never put room text into `innerHTML` or `showMsg()` (which takes HTML). Names go through `NameFilter.display(name, uid)` (now also strips invisible and bidi characters) and then `textContent`.
4. Do not accept free text or a `lineId` that selects a Daisy line from the sender. Send small enums and let each client render its own text from its own tables, so a Classic player cannot push Classic wording into a Family player's game. Both players' modes must be explicit in the handshake, and a Family client must refuse alcohol, cigar, chase and run-over events from the peer.
5. Cap message size and rate (drop more than a few updates per second), and ignore messages from your own uid and for a different match id.
6. Never let the peer set your clock, stroke count or score directly; apply only validated shots and recompute.
7. A peer who stops sending must time out into a clean exit to the title (no wait state without a way out; the existing `stateWatchdog` does not cover a new online state).

## Not covered

Honest limits of this pass: the memory check was ~100 s per run, not a multi-hour soak; Free Drive island flight, the putting gardens and the boat/fishing flow were fuzzed only through random input and the existing tests, not attacked one by one for out-of-bounds or under-terrain exploits; Settings and Stats sheets were opened by the fuzzer and by the tamper runs but not stress-opened while a chase was running (they live on the title, which cannot be reached mid-scene). No real iOS WKWebView was available.

## Tests

`tests/redteam.test.js` (new, `ONLY=2,3` runs chosen sections) holds a regression check for each fixed finding. On unfixed `origin/main` its section 1, 2 and 3 checks fail (the Classic round starts under the dialog; `chRefreshQuick` and the board throw; a 40-score resume is accepted); with the fixes they pass. Results of the existing suites are in the pull request.
