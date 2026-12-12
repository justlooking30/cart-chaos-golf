# Red team: Online 1v1 (#167, PR #171)

Attacked as a hostile opponent and as a third page, against `js/online.js` at `becb694`, using the room shim in `tests/lib_online_room.js`. Local only. `tests/redteam_online.test.js` states the SAFE behaviour for each item; on this commit 7 of its 8 checks fail (each failure is a finding below). Reach: **O** = the other player in the match, **T** = any third page that knows the 4-letter code (20^4 = 160 000 codes, no join authentication).

| # | Finding | Sev | Reach | Repro (test) |
|---|---|---|---|---|
| O1 | **Forged host.** Identity is self-asserted: `onlRecv` accepts a message when its `s` matches a presence record with the right `role`, and presence is whatever the sender sets. A third page sets presence `{role:'host', sid:'x'}` and emits `state`; the guest adopts the forged record (seq up to +400, epoch up to +3): any scores, `phase:'over'`, `why:'left'`. The real host's lower seq is then ignored ("ahead of the host" branch), so the guest is locked out of the real match. | High | T | `A`: "a third page posing as the host..." |
| O2 | **Impersonated guest.** The guest's `gid` is public in presence. A third page copies it with a newer `at`; `onlGuestP()` then returns the rogue (newest first) and the host accepts its `shot` and `cue` messages as the guest's (hole in one, `left`). The real guest's messages stop being accepted. | High | T | `A`: "a third page copying the guest's id..." |
| O3 | **Result forgery by a real player.** `onlApplyShot` trusts `res:'holed'`, `end` and `from`: a hole in one from 400 yards away, from a point the ball is not at, is recorded (`done`, 1 stroke). Every hole can be won in one message each. Strokes can also be skipped (up to +3 per shot) and the opponent's `to`/`end` positions are only boxed, not checked against club range. | High | O | `A`: "a shot that starts where the ball is not..." |
| O4 | **Nickname HTML injection.** `onlCleanName` only trims, cuts to 12 and runs the profanity filter, so `<h1>BIG</h1>` (12 characters) is valid. The opponent's name is put into `showMsg()` (innerHTML) by `onlCaption` and `onlRepText`: `Daisy is chasing <h1>BIG</h1>!` renders as markup on the other screen. 12 characters is too short for a known script payload, but links, styled text and layout breaking are possible, and the cap may not hold if the runtime ever allows a longer name. | Medium | O | `A`: "a nickname with markup..." |
| O5 | **Bidi and invisible characters in nicknames** (`U+202E`, zero-width) pass `onlCleanName`; the name filter's `display()` (strips them, PR #170) is not used. Spoofing of who is who in the score table. | Medium | O | `A`: "a bidi-override nickname..." |
| O6 | **Sync amplification.** `onlOnSync` answers every `sync` with a full `state` broadcast plus a presence update, no throttle (the guest side throttles to 1.2 s, the host does not). 200 syncs produced 158 state broadcasts; with the runtime's rate limit this makes the host hit `rate_limited` and drop its real messages. | Medium | O, T (as a peer, if O1/O2 are fixed it is O only) | `A`: "200 sync requests..." |
| O7 | **Classic content pushed to a Family opponent.** `cue` `runover` and `chase` show "got run over" / "Daisy is chasing X" captions, and the run-over cue adds a stroke, on a Family player's screen. The caption is shown even when the stroke change is rejected. | Medium | O | `B` |
| O8 | Not tested live, from reading the code: (a) `ONL.lastQ` is cleared when it holds more than 12 senders, so a peer that rotates its `sid` can replay old messages; harmless today because stale `n` and `seq` are rejected, but fragile. (b) Guest slot: the earliest `at` among claimants wins when the slot is empty, so a page that is in the room first (or sets `at: 1`) holds it and the real friend sees "Waiting…" with the End match button only after 60 s of absence. (c) A forged state with `e` up to +3 and `seq` up to +400 on first contact is accepted (O1). (d) `ccg-online` saved session: `gid` has no length cap (self only). | Low | O, T | none |

## Recommended fixes (for the builder, branch `claude/online-1v1`)

1. **Bind identity to the runtime, not the message.** Every received message and every `peers()` entry carries the runtime's own sender id (`m.peer`, `m.by` in the shim). Pin them: the host is the peer whose first valid `state` came from the player who created the code (the host pins the guest peer when it first claims the slot, and keeps `peer` with it); accept `state` only from the pinned host peer and `shot`/`cue` only from the pinned guest peer, and compare `m.peer` on every message. Ignore self-asserted `role`, `gid`, `at` and `sid` for trust decisions (keep them for display). This closes O1, O2 and the slot theft in O8.
2. **Validate a shot against the record.** Require `s.from` within ~1.5 yd of `M.ball[who]` (or the tee on a new hole), `|s.to - s.from|` at most the club's carry times about 1.3 plus roll, `holed` only when `end` is within ~0.5 yd of the pin and the stroke count is at least 1, and `st` equal to `M.st + 1 + penalties` with penalties only for `water` / `ob` results. A real client's own physics will always satisfy these. This narrows O3 to plausible cheating (cannot be closed without a server).
3. **Names:** run every name through `NameFilter.display(name, uid)` (strips bidi, zero-width, control and `<>&"`), and never call `showMsg()` with player text: use `textContent` (the bubble) or escape. Also make `showMsg` callers pass text, not HTML, for anything with a name.
4. **Throttle:** answer at most one `sync` per ~1.5 s per peer and coalesce state broadcasts (and persist at most once per second).
5. **Family:** when `famOn()`, do not show `runover` or `chase` captions at all (show nothing, or "Friend is taking a ride"), and never let a peer's cue change the strokes of a Family match unless the stroke change itself validates.

## Round 2 (head `9ab4269`: identity pinned to `peer`/`by`, shots validated, sync throttled)

Verified closed: O1, O2 (a late joiner copying the host's or guest's whole presence cannot speak), O4, O5, O6, O7. Held up under: a 100 000-level and a 3 MB payload from the pinned peer (dropped in well under 1.5 s, no throw), epoch and sequence edge values from the pinned host (1e9, negative, NaN, +4 epochs, +1e9 seq), and a soak of 25 rounds of sync/cue floods plus 500 presence changes (per-peer tables stay bounded: `seen` capped, `rate`, `lastQ`, `q2` small; no heap growth beyond 60 MB). Test: `node tests/redteam_online.test.js C` and `D`.

| # | Remaining finding | Sev | Reach | Status |
|---|---|---|---|---|
| P1 | **A hostile host can rewrite the guest's own result.** The pinned host's `state` is adopted whole, so a host can set `st.g = 9`, `done.g = true` and the guest's score; the guest knows its own stroke count and scores locally but does not compare. | Medium | other player (host) | Fixable: the guest keeps its own shot log and refuses a record whose `st[me]`, `done[me]`, `sc[me]` or `ball[me]` disagree with what it played (accept only what it can still reconcile, e.g. a +1 run-over). Repro: test C check 3. |
| P2 | **Shot limits are generous: a hole in one from the tee of a 352-yard par 4 with a 5 % swing is accepted.** `reach = carry*1.6 + 25` does not use the reported power, so any club reaches (driver about 390 yd). Aces in one or two messages on par 3s and short par 4s. | Medium | other player | Fixable in part: make reach `max(.1, pw) * carry * 1.3 + 15` (`pw` is already sent and clamped), and require `|to - from|` for a putt to be at most the putter's reach. Still cheatable inside the limits (a client that reports a plausible but invented ball path): **accepted**, a client-simulated game cannot prevent it without a server. |
| P3 | **Null-`by` path:** without the `user` capability, a third page copying the guest's public `gid` takes the guest's seat when the real guest blips out of the room (it matches on `gid`), and the real guest is then locked out. | Medium without `by`, none with it | third page, only on pages without `user` | Live page declares `user`, so `by` is non-null: **accepted** there. Cheap hardening: when `by` is empty, never re-pin mid-match (wait for the same peer, or show End match after the timeout). Repro: test D. |
| P4 | Lobby: the first claimant the runtime shows keeps the seat, so anyone who knows (or brute-forces, 160 000 codes) the 4-letter code and joins before the friend takes the guest seat and the friend sees "full"; the host has no way to remove them. | Low | third page with the code | **Accepted** for a code shared by chat; hardening: a "Remove player" button and a 5 or 6 letter code. |
| P5 | A pinned peer can send `q = 1e9` and block its own later messages only (self-harm); a hostile host's `e` may rise by 3 per record. | Info | other player | Accepted. |

## Round 3 (head `9ce1e73`): P1 to P4 retested

`node tests/redteam_online.test.js` sections A to D all pass. New variations in section E:

| Item | Status | Detail |
|---|---|---|
| P1 host rewrites the guest's result | **Mostly closed, one gap (P1a, medium)** | Same-epoch rewrites of strokes, done flag, scores, ball, course or length are refused (checks P1b, P1c pass). **Gap:** `onlOwnOk` runs only when the epoch is equal. A record with `e + 1` (up to +3 is allowed) is treated as a fresh match and adopted whole, so a hostile host can set the guest's strokes (7) and result (done) by bumping the epoch. Fix: a new-epoch record is adopted only if it is an empty new match (hole 0, all strokes 0, no scores, no done flags, balls at the tee), which is all `onlNewM` ever produces. |
| P2 shots inside the reach formula | **Closed for aces from the tee; one cheap gap (P2b, low)** | A full-power driver "ace" on the 376-yd hole is refused (reach 308). The reported aim direction is not checked: a shot with `yaw` 3 rad (backwards) that travelled forward is accepted. Fix: require the angle between `yaw` and the bearing `from` to `to` to be under about 0.6 rad (hooks and slices are far smaller). Short holes and par 3s can still be "aced" by an invented but plausible shot: **accepted**, not fixable without a server. |
| P4 removed peer returns | **Closed** | A removed guest returning on a new peer label with the same `by` does not get the seat (ban is by peer and by `by:`); a different player can still take the free seat. Without `by` a new peer label is not banned: **accepted** (the live page declares `user`). |
| P4 brute-forcing codes | **Closed (accepted residual)** | Codes are 6 letters from 20 (64 million). Enumerating active rooms by joining is not practical at the runtime's rate limits. `Math.random()` generates them (not a CSPRNG): fine for a short-lived invite, noted. |

## Round 4 (final check, head `3dfdf0b` merged as `cc7055b` on the test branch)

All of sections A to F pass (`node tests/redteam_online.test.js`, 50 checks). The earlier P2b failure was the test's own mistake: `yawTo(dx, dz) = atan2(-dx, -dz)`, so a shot along +z has yaw about PI and "aimed away" is yaw 0; the check now uses that convention and has an honest-shot control. Fresh variations that hold: honest shot accepted, 0.7 rad slice or hook accepted, 0.95 rad off (either side) rejected, missing yaw does not validate a long shot; a new-epoch record carrying finished scores is refused (a new epoch is adopted only as an empty match right after a finished one); `__proto__` and `constructor` keys in states and shots pollute nothing.

| Item | Status |
|---|---|
| O1 to O7 (round 1) | CLOSED |
| P1 host rewrites the guest's result (same epoch and epoch bump) | CLOSED |
| P2 shot limits (reach scaled by power, direction within 0.8 rad) | CLOSED; an invented but plausible shot on short holes and par 3s stays **accepted** (needs a server) |
| P3 null-`by` seat theft | CLOSED (no mid-match re-pin without `by`) |
| P4 seat squatting, removed peer returning, code brute force | CLOSED; without `by` a new peer label is not banned: **accepted** (live page declares `user`) |

## Round 5 (head `c48128a`: elevation allowance, rejection resync)

Section G of `tests/redteam_online.test.js`; A to F still pass. Numbers are from the live page and the first Quick hole (pin 376 yd from the tee).

| # | Finding | Sev | Reach | Status |
|---|---|---|---|---|
| Q1 | **Forged ace while the receiver's hole is "not loaded".** `onlShotOk` assumes a 20 m drop when `G.hole !== s.hole`, which adds `20 x 1.3 x cot(loft)` (about 120 yd with a driver). The receiver is on another hole exactly while it reads the scorecard after a hole (the record has moved on, the player has not pressed Next), and the next hole's first turn is the host's. Measured: with the hole loaded a full-power driver can go 355 yd and an ace from the tee of the 376-yd hole is refused; with the receiver on another hole it can go 475 yd and the same ace is **accepted**. | Medium | other player (host aces on the guest's screen after every hole; a guest can do the same when it is the host's turn to be card-bound) | **OPEN.** Fix: do not judge a shot for a hole the receiver has not loaded. Queue it until the hole loads (the `q2` queue already exists), or use `drop = 0` and let the resync path correct an honest downhill shot. Do not add a flat bonus. |
| Q2 | **Elevation bonus is generous.** On the loaded hole, a driver along the steepest line (lowest ground 10 m below the tee) is allowed 410 yd, 1.8 x the 225-yd carry; a flat line allows 355. Teleports of that size are still plausible-looking. | Low | other player | **Accepted** (needs a server to close fully); a tighter fit is possible by capping `drop` at what a ball can fall from the apex (about 25 m) and `cot` for the 12-degree driver. |
| Q3 | **Resync amplification.** Every rejected shot makes the host send a `resync` cue and a full record and zeroes the state coalescing (`lastStateAt = 0`). 80 impossible shots in one burst from the guest produced 62 host messages (the per-peer bucket allows a burst of 30, each answered twice). Breaks the 4-records-a-second coalescing and the 1.5 s sync throttle, and can push the host into `rate_limited` while real shots are queued. | Medium | other player | **OPEN.** Fix: send at most one resync per ~1.5 s per peer and drop the `lastStateAt = 0` reset (a normal coalesced send is enough). |
| Q4 | **Forced rollback is honoured without a rejected shot.** A host `resync` cue sets `forceNext`, and the next record may then be older than the guest's own (`onlOwnOk` allows a lagging record). A hostile host can rewind a hole the guest has finished: with `st.g = 3`, `done.g = true` and a recorded score on the guest, a `resync` cue plus a record with `st.g = 0`, `done.g = false` and no scores is adopted, and the guest replays the hole. | Low to Medium | other player (host) | **OPEN.** Fix: honour `forceNext` only when the guest has a shot of its own that is unacknowledged (`ONL.lastShot` just sent and not yet in the record) and never move `done`, `sc` or `hole` backwards. |

## Round 6 (head `5f9bdef`: no drop allowance for an unloaded hole, 27 yd drop cap and 1.5 x carry + 10 total, resync 1 per 1.5 s, rewinds only for the guest's own unacknowledged shot)

Sections A to H of `tests/redteam_online.test.js`: 51 checks pass, 1 fails.

| Item | Status |
|---|---|
| Q1 unloaded-hole ace | **CLOSED.** With the receiver on another hole a driver reaches no farther than when it is loaded and the tee-to-pin ace is refused. |
| Q2 elevation bonus | **CLOSED.** The steepest-line driver teleport (lowest ground 10 m down) is held to 1.5 x the level-scaled carry + 10. |
| Q3 resync amplification | **CLOSED.** 80 rejected shots in a burst produce a handful of host messages. |
| Q4 forced rollback | **CLOSED.** A `resync` cue plus an older record is refused without an unacknowledged shot; normal-path records that lower strokes, clear `done`, erase or change a score, move the ball or reopen the match are refused (six variants). A host can still undo the guest's single unacknowledged shot (one at a time): **accepted**, the host is authoritative and could just as well end the match. |
| Run-over cue | **CLOSED.** 40 cues in a row only raise the sender's own strokes, up to the hole limit; nothing of the opponent's moves. |
| H1 putter reach | **OPEN, low.** The putter's reach is `min(1.3 x 40 + 5 + 15, 1.5 x 40 + 10) = 70` yd, but a full-power putt travels exactly its carry (40 yd, putts have no air time or roll beyond that). A putter shot from 60 yd straight into the cup is accepted. Fix: for `club === PUTTER` use `reach = pw x carry x 1.15 + 3`, which is still above any real putt (slopes add little). Other clubs: slack to 1.5 x carry is acceptable. |

## Round 7 (head `da831cb`: putter reach on the green `pw x carry x 1.15 + 10`, elsewhere `min(pw x carry x 2.5 + 10, 1.45 x carry)`, putts exempt from the yaw check)

Sections A to H: 52 checks pass, 0 fail. **H1 CLOSED** (a 60-yd putter shot from off the green is refused; the off-green cap is 58 yd).

Putt exemptions, looked at for a cheap cheat: none beyond what other clubs already allow.
- *Putter from the tee:* the shortest tee-to-pin distance on either course is 142 yd and the off-green putter cap is 58 yd, so a putter ace from a tee is impossible.
- *Holed "putt" from off the green or a faked chip-in:* limited to 58 yd, less than a wedge's allowance (1.5 x 85 + 10), so it is nothing a wedge could not already claim; a short chip-in is indistinguishable from a putt without a server (**accepted**).
- *On the green:* the 56-yd cap exceeds the largest green (about 30 yd across), so every spot on a green can hole out; honest putts are limited by the green's size, not the formula.
- *No yaw check for putts:* a putt can report any aim, but its reach is still capped, so the exemption only lets a cheater choose a direction label, not a position.

## Backspin (PR #189, `claude/backspin-179` at 940b289): red team

`tests/redteam_backspin.test.js`: 14 658 shots (every club, six lies, five landing surfaces, powers 0 to Infinity and NaN, six contacts) on flat test ground, plus cup and water cases and 93 approach shots on every real hole.
Result: nothing non-finite, nothing thrown, every ball at rest within 12.3 s of rolling (the roll limit is 30 s), deepest draw-back 4.50 yd (the cap), the same shot gives the same result whatever `Math.random` returns, and **0 of the honest shots were refused by the online plausibility check** (`onlShotOk`), so spin cannot cause a resync loop; spin only shortens a shot, and a draw-back keeps the ball on the aimed line. A ball that draws back over the cup is holed once; one that backs up off a green into water is a single water result.
Findings: none that is exploitable. Observations: in real play (an aimed approach at the pin with the power a player would use) the banner "Spin! Checks up" showed on 0 of 63 green landings, and the deepest draw-back on a real green was 1.6 yd; the visible draw-back needs a full-power wedge from the fairway onto a green (3 to 4.5 yd, shown by `tests/backspin.test.js`).

## Online lobby and final card layout (PR #191, `claude/online-landscape` at e7b3d1c)

`js/online.js` diff checked: only DOM structure changes (the lobby `onlLobby` / `onlMain` / `onlFoot` wrappers, buttons moved into the footer, the result line prepended to the final card). No message, pin, validation, rate or state code is touched.

Suites on the merged tree (main already included): online_landscape 414/414, online_1v1 all passed, redteam_online (A to H) all passed, smoke 10/10, msg_queue (MQ_VIEWS=l844) 72/72.

`tests/redteam_landscape.test.js` plays **real** two-page matches through the shim (real shots, real scores, not a made-up record) at 844x390, 667x375 and 390x844, Normal, Large and XL text, and checks that every control is wholly on screen and tappable (the element at its centre is itself), nothing overlaps, and on the final card the result line is above the table, whole and not covered: 142/142 (lobby alone, a lookup that finds nothing with Cancel, joined, ready, Remove player, Rejoin after a reload, a real match to the final card on both pages, a real "left the match", and real win, loss and halved results). Real 3-hole matches at 667x375, 844x390 and 390x844 XL, and a real 9-hole match at 667x375 XL: 40/40. Screenshots: `docs/shots/redteam-landscape/`.

The clipped "Halved." and the result line hidden behind Rematch are **fixed** in real matches: the result line and verdict are whole above the table in every combination tried.

Findings (layout, not security):
| # | Finding | Sev | Status |
|---|---|---|---|
| L1 | **The difficulty (Level) row is below the fold on short landscape phones at larger text.** At 844x390 XL, 667x375 Large and 667x375 XL the lobby panel scrolls by 54 to 91 px and the Level row (and at 667x375 XL the Round row too) is cut off in the first view; it is reachable by scrolling the panel, and the buttons stay in view in the right column, but there is no scroll cue. Portrait and Normal text fit. Only the host can change the level. Test: `FIT=1 VIEWS=l844,l667,p390,p375 node tests/redteam_landscape.test.js` (6 of 24 first-view checks fail). See `fit-host-l667-xl.png`. | Low to medium | **OPEN** |
| L2 | The score table on the final card is a 2-row window at 667x375 XL (a 3- or 9-hole match shows two rows and the Total row only after scrolling), with no scroll cue. The verdict is above it, so the result is never hidden. | Low | OPEN (cosmetic) |
| L3 | The translucent final card lets the match message behind it ("Par / Kimberly: 4 strokes") show through as faint text over the table. | Low | OPEN (cosmetic, may pre-date the change) |

## Host reload race and the resend path (PR #200 at 4edac32, Fixes #196)

Reproduced on main with the PR's `reloadrace` section: after the host reloads while the guest shoots, the host's record is at `seq 3` with `st.g = 1` and the turn is the guest's, the guest's record is at the same `seq 3` with `st.g = 2`, an unacknowledged shot (`pendingShot`) and the turn is the host's, and both sit in the waiting state: the match never finishes. With the fix (`onlLacksMyShot`) the guest resends its shot (at most once per 1.5 s) and the match finishes with identical records (3/3 checks).

Red team of the resend path (`node tests/redteam_online.test.js I`, 22 checks, all pass):
- A host that keeps saying "same record number, without your shot" 200 times in a burst makes the guest resend 4 times or fewer (one per 1.5 s), not 200.
- The host applies the resent shot exactly once; resending it six more times changes no stroke and moves no ball; a changed copy (holed in the cup, or one stroke ahead) is not accepted in its place.
- Reloads at other moments finish with identical records on both pages: the guest while its ball is in the air, the host at hole end (a player has just holed out), both pages at once while aiming, and host then guest at the final card (no half-restored match, no JS errors).
- A to H still pass with the PR (75/75 in `redteam_online`).

Suites on the merged tree (a conflict in `tests/online_1v1.test.js` was resolved by keeping both `reloadrace` and `spinreach`): online_1v1 in full twice, 165/165 each; redteam_online 75/75; smoke 10/10.

Not covered: a reload while a run-over (Daisy) penalty stroke is pending. In that case `pendingShot` is set by the run-over cue, but the resend path resends `lastShot` (already acknowledged, so the host rejects it silently), so a lost penalty is never resent and the guest keeps sending at the 1.5 s rate until its next real shot catches the record up (the host tolerates one missing run-over stroke). Harmless and bounded, low.
