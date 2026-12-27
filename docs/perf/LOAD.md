# First load (#186)

Measure with `node tests/load_measure.js [desktop|phone] [fast3g|none] [chaos|family]`. It serves the repo like GitHub Pages (gzip, `max-age=600`, ETag),
loads it cold and then again in the same browser. Headless Chromium with software GL, so the shader compile is far slower than on a real GPU, and runs differ by about 1.5 s.

First visit, Full chaos, before (main 8897516) -> after:

| | first paint | title usable | KB before title | cart and Daisy in | KB in all (with her voice) |
|---|---|---|---|---|---|
| desktop 1280x720, Fast 3G | 4.0 s -> 0.6 s | 47.3 s -> 17.1 s | 858 -> 864 | 59.1 s -> 25.4 s | 7044 -> 6193 |
| phone (iPhone 14), Fast 3G | 4.0 s -> 0.6 s | 44.7 s -> 13.9 s | 852 -> 864 | 56.4 s -> 23.9 s | 7101 -> 6234 |
| desktop, no throttling | 0.1 s -> 0.1 s | 7.9 s -> 8.6 s | | 17.3 s -> 17.9 s | 7044 -> 6193 |
| phone, no throttling | 0.1 s -> 0.1 s | 5.4 s -> 5.3 s | | 7.6 s -> 7.1 s | 7044 -> 6193 |

Second visit: 0 KB over the wire before and after; title usable in 5.3 to 10.1 s, all of it the software-GL compile and texture upload, and no different from before beyond run-to-run noise.

## What made the difference
- **The scripts are preloaded.** The `Content-Security-Policy` meta tag stops Chrome's look-ahead scanner, so each of the ~60 script tags was only requested after the one
  before it had run: one round trip each. The `<link rel="preload">` list in `index.html` fetches them together; `tests/fast_start.test.js` checks that it matches the tags.
- **Paint first.** The loading screen is at the top of `<body>`, and the style sheets and three.js moved below it.
- **Smaller models on the wire** (`tools/glb2js.py`): cart 665 -> 471 KB gzipped, clubhouse 824 -> 728, Daisy 2323 -> 1729, Family Daisy 2456 -> 1925, Paul 1484 -> 1073.
  Float vertex data is rounded to 15 mantissa bits and byte-transposed (`glbBytes()` in `js/core.js` puts it back); PNG textures are recompressed with the same pixels.
  The `.glb` sources are unchanged and nothing new is vendored.
- **Fonts** are WOFF2 (same glyphs): 348 -> 126 KB.

Already deferred before this change, and still: the models and voice packs load after the title; Paul, the clubhouse, race voices and island models load when used.
