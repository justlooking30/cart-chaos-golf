# Loading performance (#186)

Measured with `tests/load_perf.js`: the game is served over local HTTP with gzip (like the artifact host), on a 390×844 phone viewport, CPU throttled 4× (CDP), network throttled by CDP:

| Profile | Down | Round trip |
|---|---|---|
| Fast 3G | 1.6 Mbit/s | 562 ms |
| 4G | 9 Mbit/s | 170 ms |

Cold = empty HTTP cache. Warm = same browser profile that has already loaded the game once (files come from the HTTP cache). Medians of 2 runs (before) and 3 runs (after). The test browser renders in software (SwiftShader), so absolute times are slower than a real phone; compare the columns, not the seconds.

- **First paint**: first-contentful-paint (the loading screen).
- **Title usable**: `LOAD.finishedAt`, scripts have run and every title button works.
- **Play ready**: `LOAD.readyAt`, the cart and Daisy are in, so Play starts at once with no "Getting Daisy ready…" wait.
- **Transferred**: bytes the server sent (gzip), by type.
- **Long tasks**: main-thread tasks over 50 ms (count / total ms).

## Before and after

| | First paint | Title usable | Play ready | Transferred | Long tasks |
|---|---|---|---|---|---|
| Fast 3G cold, before | 4.04 s | 42.2 s | 55.1 s | 6.23 MB | 33 / 22.6 s |
| **Fast 3G cold, after** | **0.68 s** | **20.0 s** | **24.3 s** | **4.32 MB** | 14 / 14.3 s |
| 4G cold, before | 1.37 s | 19.0 s | 27.3 s | 6.23 MB | 23 / 17.8 s |
| **4G cold, after** | **0.28 s** | **12.1 s** | **16.3 s** | **4.32 MB** | 14 / 14.0 s |
| Fast 3G warm, before | 0.24 s | 9.4 s | 15.9 s | 0 MB | 18 / 15.0 s |
| **Fast 3G warm, after** | 0.16 s | 10.1 s | **14.5 s** | 0 MB (voice 2.5 MB streamed) | 15 / 14.2 s |
| 4G warm, before | 0.24 s | 10.4 s | 17.0 s | 2.5 MB (voice) | 18 / 16.0 s |
| **4G warm, after** | 0.23 s | 10.3 s | **14.7 s** | 0 MB | 16 / 14.2 s |

Cold bytes by type (gzip):

| | HTML | JS (scripts) | CSS | Fonts | Models | Voice (Heart) |
|---|---|---|---|---|---|---|
| Before | 9 KB | 612 KB | 25 KB | 85 KB | 2 978 KB (base64 `.glb.js`) | 2 517 KB |
| After | 12 KB | 623 KB | 25 KB | 85 KB | **1 060 KB** (binary `.glb`) | 2 517 KB |

Raw model sizes: cart 1.27 → 0.35 MB, Daisy 2.98 → 0.99 MB, Daisy Family 3.06 → 0.90 MB, Paul 1.94 → 0.59 MB (9.3 MB → 2.8 MB). Classic loads only the cart and the everyday Daisy (1.3 MB) and Family only the cart and her Family outfit (1.25 MB); the other one is fetched only if the player switches mode or visits the island.

JS parse / compile / evaluate (one traced 4G cold run each, `--trace`, 4× CPU): V8 compile events total 7 ms before and 12 ms after (lazy compilation and streaming parse do almost nothing up front), `EvaluateScript` totals 4.6 s before and 4.8 s after: the top-level code of the 50 scripts (building the world, ocean and UI) is the same, as expected, and it is the bulk of the long tasks that remain. The base64 string scripts no longer dominate; the decoder and GLTF parse now run in promise callbacks off the script path.

Warm runs are CPU bound (script evaluation and building the world under a 4× slower CPU and software GL), not network bound, so they barely move. The 14 s of long tasks that remain is mostly world and scene construction in the scripts; it is the next target (see "Not done").

## What changed

1. **Nothing blocks the first frame.** three.js and GLTFLoader were render-blocking `<script>`s in `<head>` (first paint waited for 700 KB of JS) and the stylesheets blocked too. The loading screen is now inline HTML + CSS at the top of `<body>`, system fonts only (no font flash), the scripts are `defer`red (same order, same execution), and the stylesheets sit after the loader (the scripts still wait for them, so the title never flashes unstyled). First paint: 4.0 s → 0.7 s on Fast 3G.
2. **Binary models, fetched in parallel with the scripts.** `models/<name>.glb` is fetched with `fetch()` at low priority from a tiny inline boot script (`CCGM` in `index.html`), so it downloads while the scripts download and run, instead of after them. Base64 is 33 % bigger and a 4 MB string has to be parsed as JS and `atob`-decoded. The base64 `models/<name>.glb.js` stays only as a fallback: it is used on `file://` (where `fetch` of a local file is blocked) and whenever the `.glb` request fails (a host that will not serve `.glb`). `tests/load_intro.test.js` covers both: binary over HTTP, wrapper over `file://`, and a 404 on `.glb` falling back to the wrapper. I could not test the real claude.ai artifact host from this environment, so the fallback is deliberately automatic: if the host serves `.glb` the game gets the small download, if not it behaves like before (and the wrapper is now 3× smaller too).
3. **Meshopt-compressed meshes + smaller textures.** `tools/optimize_models.sh` (`tools/slim_tex.py` then gltfpack 1.3.0, MIT) re-encodes textures (opaque → JPEG q82, alpha-cut → 256-colour PNG, capped at 768 px, normal maps 512) and applies `EXT_meshopt_compression` with float positions (so bounding boxes and the bone retargeting are untouched) and quantised normals/UVs. Node names and materials are kept (the game finds wheels, bones and parts by name). The decoder is `vendor/three/meshopt_decoder.js` (meshoptimizer 1.3.0, MIT, WASM inlined; licence added to `vendor/LICENSES.md`); r128's GLTFLoader already understands the extension, and `core.js` hands the decoder to every `GLTFLoader`. Draco was not needed: meshopt decodes faster and is a smaller decoder.
4. **Only the outfit for the current mode.** Family mode used to queue the everyday Daisy model after the Family one. It now fetches it only when Classic is picked (`famApply`) or when the island needs it.
5. **A loading screen with a real bar.** Half of the bar is scripts that have actually run, half is model bytes received (`CCGM.models()`); it never goes backwards and ends at 100 %. Rotating tips (controls, modes, Daisy, Paul, a spoiler-free island hint). While the title is up but the models are still arriving, a small "Getting Daisy ready… 62 %" chip shows the same number; tapping Play before then still shows the old "Getting Daisy ready…" gate.
6. **Opening cut scene** (`js/intro.js`): a 7 s flyover of the course and the ocean (all procedural, so it starts as soon as the scripts have run) that settles on exactly the title camera, then Daisy's entrance (the cart rolling up) plays when her model is in. Tap, click, Esc, Space, Enter or the Skip button ends it at once; the title is already usable underneath, so it never waits on the scene. First launch per device only (`ccg-intro-seen`), or every launch with Settings > Intro scene (`ccg-intro-on`). Never with reduced motion, never in an automated browser unless the URL has `?intro=1` (always) or `?intro=auto` (normal rules), so existing tests are not blocked.

Frames are in `docs/shots/loading/`: `loader_strip.png` (loading screen on a slow link) and `intro_strip.png` (six intro frames and the title after the hand-off).

## Plugging in a new model

Ship `models/<name>.glb` (run `tools/optimize_models.sh models/<name>.glb`, which also writes the `.glb.js` fallback), add its decoded byte size to `CCGM.size` in `index.html`, and load it with `ccgModel('<name>', gltf => {...}, errCb)` (`js/core.js`). It is fetched the first time `ccgModel` is called, so lazy models (clubhouse, island figures) cost nothing until used. Models the title needs are listed in `LOAD.need`.

## Not done, and why

- **Lazy-loading island, gardens, range, flight, fishing, challenges.** These files share top-level `const`/`let` globals (`GD`, `SIP`, `H`, `RANGE_HOLE`, hooks reassigned by later files such as `volcEnter`) and are referenced from `main.js`, the HUD and the save/resume code. Splitting them safely means a module system, which is a larger and riskier change than this issue, and the measurements do not justify it: scripts are 623 KB gzip and download in parallel with the models; what remains is evaluation time, not bytes.
- **Voice packs.** Heart (2.5 MB gzip, base64 MP3 in JS) is still the biggest download left. It already loads only for the selected Daisy voice and only after the models (300 ms after `LOAD.ready`), but Daisy's entrance line needs it at once. Converting the packs to binary and fetching them on first speech is the obvious next step.
- **Stripping bones/morphs/animations.** The character models have no morph targets or animations; the skeleton is needed by the pose retargeting, so nothing was removed.
- **WebP textures.** r128's GLTFLoader has no `EXT_texture_webp`; JPEG/palette PNG used instead.
- **Concatenating scripts.** Over HTTP/2 the 50 small scripts cost little and `defer` keeps their order; concatenation would make every merge conflict worse for the other workers.

## Regression test

`node tests/load_perf.js` (about 15 minutes for the full matrix; `--profile=4g --only=cold --runs=1` for a quick look) measures the same table and fails if first paint, title, play, long tasks or bytes are more than 20 % (plus a small absolute allowance) worse than `tests/load_baseline.json`, the "after" numbers above. `node tests/load_perf.js --baseline` rewrites it. `node tests/load_intro.test.js` checks the functional side: bar reaches 100 % and never goes back, Classic and Family load only their own outfit, binary models over HTTP, the `.glb.js` fallback over `file://` and on a 404, the intro on first launch / not on the second / on with the setting / never with reduced motion or under automation, and skip by tap, Esc, Space and the Skip button.
