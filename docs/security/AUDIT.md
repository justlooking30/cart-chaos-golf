# Security audit: CVE check and fixes

Scope: dependencies (vendored, npm, pip/tools, GitHub Actions) and the game's own code. Audit date: 2026-12-08, base `origin/main` 620ae6d.

Tooling note: this audit ran in a sandbox where `api.osv.dev` and the global GitHub Advisory API (`/advisories`) were not reachable. Advisory lookups used `npm audit` (the npm registry's advisory feed, which mirrors the GitHub Advisory Database for npm) and the audited packages' published advisory history. Rows marked "not machine-checked" should be re-run with `pip-audit` / OSV from a networked machine.

## Summary by severity

| Severity | Count | Items |
|---|---|---|
| Critical / High | 0 | none found |
| Medium | 1 | F1: shared-leaderboard stored DoS (fixed) |
| Low | 3 | F2 prototype-key handling of saved JSON, F3 CI workflow permissions/pinning/lockfile, F4 no CSP (fixed with a minimal one) |
| Informational | 4 | see "Accepted / by design" |

No CVE or GHSA affects any shipped code. The three.js r128 build is not affected by any advisory.

## 1. Dependencies

| Component | Version | Advisories considered | Verdict |
|---|---|---|---|
| `vendor/three/three.min.js` | three.js r128 | CVE-2020-28496 / GHSA-fq6p-x6j3-cmmq (ReDoS in `Color.setStyle`, fixed in 0.125.0); `npm audit` on `three@0.128.0` | **Not affected.** r128 is above the 0.125.0 fix; `npm audit` reports 0 advisories for 0.128.0. File is byte-identical to the npm tarball (`build/three.min.js`), so no tampering. Kept at r128. |
| `vendor/three/GLTFLoader.js` | r128 (examples/js) | same package | **Not affected.** Byte-identical to npm `three@0.128.0` `examples/js/loaders/GLTFLoader.js`. Only loads the game's own bundled models; never fetches user-supplied URLs. |
| `vendor/fonts/*.woff2`, `fonts.css` | Fredoka, Nunito (Google Fonts, OFL) | none (fonts, no code); `fonts.css` has only relative `url()`s | No issue. |
| `tests/package.json`: `playwright` | `^1.49.0`, resolves to 1.65.2 | CVE-2025-59288 (browser download without cert verification, fixed 1.55.1); `npm audit` | **Not affected** at 1.65.2 (and any `^1.49` install now resolves above the fix). `npm audit`: 0 vulnerabilities (prod and dev). Dev/test only, never shipped. |
| `tests/package.json`: `three` | `0.128.0` (exact) | as above | Not affected. Test-only copy. |
| `tests/package-lock.json` | new | n/a | **Added** so CI installs reproducibly (`npm ci`). Previously there was no lockfile, so a compromised newer release would have been pulled silently. |
| `tools/*.py`: `kokoro-onnx`, `soundfile`, `numpy`, `onnxruntime` (installed ad hoc by `tools/setup_env.sh`, no requirements file) | unpinned | not machine-checked (OSV unreachable) | **Not shipped**; offline asset-build scripts, run by the author. Recommendation: pin versions in a `tools/requirements.txt` and run `pip-audit` when next regenerating voices. The model download in `setup_env.sh` uses TLS to huggingface.co and the zip extraction already rejects `..`/absolute paths. |
| `.github/workflows/tests.yml` actions | `actions/checkout@v4`, `setup-node@v4`, `upload-artifact@v4` | GitHub Actions advisories; supply-chain (mutable tags) | No known advisory affects v4 of these. **Hardened:** pinned to commit SHAs, `permissions: contents: read`, `persist-credentials: false`. |

## 2. Findings in the app code

### F1 (Medium, fixed): stored DoS of the shared leaderboard via a hostile `at` timestamp
- **File:** `js/challenges.js` (`chSharedEntries`, `chLbRender`).
- **Issue:** the shared `laps` collection is writable by each player's own client, so any player can store arbitrary fields in their own doc. The board rendered `new Date(entry.at).toISOString()`; for `at` values like `1e20`, a string, or an object that throws `RangeError: Invalid time value`. The exception escaped the `onSnapshot` callback and the finish-screen flow, blanking the leaderboard for every viewer until that doc was removed.
- **Exploitable:** yes, by any player of the artifact (needs only `db.collection('laps').doc(uid).set({park:{ms:1,at:1e20}})` from the console). No code execution; availability only. Confirmed with the new test on baseline (`RangeError: Invalid time value`, 0 rows rendered).
- **Fix:** `chSafeAt()` accepts only a finite number in `(0, 8.64e15]`; everything else renders as an empty date. Regression test: `tests/security_hostile_data.test.js`.

### F2 (Low, fixed): untrusted saved JSON merged without key checks
- **Files:** `js/challenges.js` (load of `ccg-chal`), `js/range.js`, `js/ui.js`.
- **Issue:** `Object.assign(CHS.tt, o.tt)` with a stored `"__proto__"` key replaced the board object's prototype; `DIFFS[o.diff]` accepted keys like `"constructor"`, so a tampered `ccg-diff` / `ccg-round` set an invalid difficulty. Not a global prototype pollution (assignment sets the target's own prototype only), and localStorage is same-origin, so this is self-inflicted corruption rather than a cross-user attack.
- **Fix:** `chMerge()` copies only own keys of plain objects and skips `__proto__`/`constructor`/`prototype`; difficulty checks use `hasOwnProperty`.

### F3 (Low, fixed): CI hardening
No injection found: `tests.yml` only interpolates `matrix.*` (static) into `run:`, triggers on `pull_request` (not `pull_request_target`) and `workflow_dispatch`, and uses no secrets. Added least-privilege `permissions`, SHA-pinned actions, `persist-credentials: false`, and `npm ci` with a lockfile.

### F4 (Low, fixed): no Content-Security-Policy
`index.html` now carries `object-src 'none'; base-uri 'none'; form-action 'none'`. These are meta-CSP-safe, break nothing (the page has no `<object>`, `<base>` or `<form>`), and work from `file://`, the artifact host and WKWebView.
A stricter policy (`script-src 'self'`) is feasible, since there are no inline scripts or `on*=` handlers and no `eval`/`new Function`, but `'self'` is unreliable under `file://`, and the artifact host injects its own runtime. Recommended for the iOS build only, set natively on the WKWebView page (e.g. `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'none'`), after testing there. `style-src 'unsafe-inline'` is needed because the game sets inline styles.

### Reviewed and found safe
- **XSS from shared names:** all names from the shared db pass `NameFilter.display()` (type check, 12-char cap, filter) and are written with `textContent` / `insertCell().textContent`. The test confirms `<img onerror>` in a name stays text.
- **XSS via `innerHTML`:** 40+ `innerHTML` sites were reviewed. Interpolated values are constants (course/track/challenge names, icons), numbers (`chFmt`, par, scores, `G.tab` coerced with `+`) or code-built strings. The only user-influenced one was the saved name written into an `<input value="…">`; it is now assigned through `.value`, not interpolated. The name prompt additionally strips `<>&"`.
- **`eval` / `new Function` / string timers:** none. **`postMessage` / `message` listeners / `window.open` / `location` assignment:** none in game code (the artifact bridge `window.claude` is the host's). **Network:** no `fetch`/XHR/WebSocket/beacon; the game is offline apart from `window.claude`.
- **About-sheet links:** all 11 external links use `target="_blank" rel="noopener"`. Six point at `http://www.makehumancommunity.org/...`; on iOS, App Transport Security would block plain http inside the WebView, and those pages should be moved to https if the site serves them (not verifiable from here). Left unchanged to avoid pointing at a URL that was not checked.
- **JSON.parse of storage:** all calls are in `try/catch`; round data is type-checked (`Number.isInteger`, `isFinite`).

## 3. Shared database access rules (`laps`)
Rules are declared when the artifact is published, not in this repository, so they could not be inspected here. The client-side contract, from `js/challenges.js`: one doc per player at `laps/{uid}`, read by everyone, written only by its owner, and only when a lap beats the stored best. Recommended server-side rules, in case they are not already set:
- read: any viewer; create/update/delete: only when the doc id equals the caller's uid.
- if the rules language allows it, validate `name` is a string of 3 to 12 characters, `park.ms`/`coast.ms` are numbers within a plausible range (for example 10 000 to 600 000 ms), and `at` is a number.

Accepted risk: a client-writable board cannot stop a player from submitting a fake fast time. The game's filter and the validation above limit abuse but cannot prevent it; impact is cosmetic.

## 4. Verification
New: `tests/security_hostile_data.test.js` (fails on baseline, passes now). Re-run: `smoke`, `round_regression`, `leaderboard-filter`, `tt_name_prompt`, `voice_coverage`, `about_sheet`. `about_sheet.test.js` has 4 failures that are identical on baseline `origin/main` (title-link row overlap and the Privacy text missing `ccg-isle-seen` / `ccg-isle-done`); they are unrelated to this audit and left for a separate fix.
