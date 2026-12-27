# Branch audit for issue #55 (2026-12-27)

Read-only audit. Nothing was deleted, closed or commented on. Measured against `main` at `8897516`, with full (unshallowed) history.

| Class | Branches |
|---|---|
| SAFE_MERGED | 170 |
| SAFE_CLOSED_PR | 1 |
| KEEP | 45 |
| Total (excluding main and this audit branch) | 216 |

Files: [branches.csv](branches.csv), [delete_safe_branches.sh](delete_safe_branches.sh) (SAFE_MERGED only, not run).

## The three named branches

- **`claude/daisy-kokoro-voices`** (`2ff7743`): SAFE_MERGED. 0 ahead, 739 behind; merged by PR #2. It was the base of many early PRs, all now closed or merged. Deleting it means closed PR #20 cannot be reopened unless the branch is restored.
- **`claude/preview`** (`a8cd85e`): KEEP under the rules, **not** fully merged. 14 ahead, 813 behind, no PR. 12 of the 14 are merge commits; the other 2 are merge fixups (`89d6d11`, `b0b0534`). It looks safe to retire, but that is your call. A comment in `tests/voice_fallback.test.js` still mentions it (comment only, nothing runs from it).
- **`claude/tests`** (`d9ac5e6`): KEEP, **not** merged. 196 ahead, 928 behind, last commit 2026-12-08. PR #21 used it as the *base*, not the head (the head was `claude/tests-w6`). It holds 773 files under `tests/` that main does not have. No other branch contains it, so deleting it loses them.

## References and settings

- Default branch: `main`. Auto-delete of merged branches is off.
- GitHub Pages is on. The Pages settings endpoint is blocked from the audit environment (HTTP 403), so the configured source was **not read directly**. The deployments returned by the API all have ref `main`. Please confirm in Settings > Pages before deleting.
- The only workflow file, `tests.yml`, names none of these branches. A search of `main` found no githack, jsDelivr or github.io links.
- References outside the repo (bookmarks, other sites) were not checked.

## Worth knowing

- No branch has a commit in the last 3 days; the newest tip is dated 2026-12-21.
- `claude/better-grass` was squash-merged (PR #220), so it is not an ancestor of main, but its content is all there. It is left out of the script.
- `claude/easier-fishing-w6` is the only SAFE_CLOSED_PR (PR #20). It is also left out of the script.
- `claude/family-snack-tab`, `claude/fix-51-52` and `claude/title-tidy` got commits after their PR merged. Check the columns below before removing.
- `claude/taller-trees` and `claude/blender-cart` have commits not in main, yet merging either would change nothing.
- `main` is not reported as protected by the branches API.
- Commit dates are used for "recent"; push times were not checked.

## KEEP

"Unique" counts non-merge commits with no equivalent patch in main. A squash merge or rewrite can make it higher than what is really missing.

| Branch | Ahead | Unique | Last commit | PRs (as head) |
|---|---|---|---|---|
| `claude/audio-preview` | 2 | 2 | 2026-12-11 | - |
| `claude/beta` | 1 | 1 | 2026-12-06 | - |
| `claude/better-grass` | 12 | 12 | 2026-12-13 | #220:merged |
| `claude/blender-cart` | 3 | 3 | 2026-12-06 | - |
| `claude/ci` | 6 | 5 | 2026-12-06 | - |
| `claude/daisy-helps-up` | 1 | 1 | 2026-12-06 | - |
| `claude/family-snack-tab` | 1 | 0 | 2026-12-07 | #110:merged |
| `claude/fix-51-52` | 3 | 1 | 2026-12-06 | #57:merged |
| `claude/flight-sound-preview` | 1 | 1 | 2026-12-10 | - |
| `claude/glb-characters` | 5 | 3 | 2026-12-06 | - |
| `claude/load-186` | 11 | 11 | 2026-12-11 | #194:open |
| `claude/nova-3d` | 5 | 5 | 2026-12-06 | - |
| `claude/nova-3d-hair-wip` | 6 | 6 | 2026-12-06 | - |
| `claude/paul-golfer` | 1 | 1 | 2026-12-06 | - |
| `claude/persona-a` | 3 | 3 | 2026-12-06 | - |
| `claude/persona-b` | 2 | 2 | 2026-12-06 | - |
| `claude/persona-c` | 15 | 3 | 2026-12-06 | - |
| `claude/persona-d` | 15 | 3 | 2026-12-06 | - |
| `claude/persona-e` | 16 | 4 | 2026-12-06 | - |
| `claude/persona-f` | 2 | 2 | 2026-12-06 | - |
| `claude/persona-g` | 5 | 3 | 2026-12-06 | - |
| `claude/persona-h` | 1 | 1 | 2026-12-10 | - |
| `claude/preview` | 14 | 2 | 2026-12-06 | - |
| `claude/promo` | 2 | 2 | 2026-12-07 | - |
| `claude/redteam-online` | 16 | 10 | 2026-12-11 | - |
| `claude/split-modules-1796522507` | 1 | 1 | 2026-12-06 | - |
| `claude/taller-trees` | 2 | 0 | 2026-12-12 | - |
| `claude/tests` | 196 | 196 | 2026-12-08 | - |
| `claude/tests-w38` | 4 | 4 | 2026-12-10 | - |
| `claude/tests-w39` | 17 | 17 | 2026-12-20 | - |
| `claude/tests-w42-title` | 1 | 1 | 2026-12-11 | - |
| `claude/tests-w45` | 2 | 1 | 2026-12-11 | - |
| `claude/tests-w46` | 1 | 1 | 2026-12-12 | - |
| `claude/tests-w51` | 3 | 3 | 2026-12-13 | - |
| `claude/tests-w54` | 1 | 1 | 2026-12-12 | - |
| `claude/tests-w55` | 1 | 1 | 2026-12-12 | - |
| `claude/tests-w56` | 1 | 1 | 2026-12-12 | - |
| `claude/tests-w57` | 1 | 1 | 2026-12-12 | - |
| `claude/tests-w6` | 236 | 235 | 2026-12-09 | #21:closed |
| `claude/tests-w8` | 4 | 4 | 2026-12-13 | - |
| `claude/tests-w8-clubhouse` | 4 | 4 | 2026-12-12 | - |
| `claude/tests-w8-flags` | 1 | 1 | 2026-12-11 | - |
| `claude/tests-w8-island` | 1 | 1 | 2026-12-10 | - |
| `claude/title-tidy` | 2 | 1 | 2026-12-06 | #93:merged |
| `claude/ux-review` | 1 | 1 | 2026-12-07 | - |
