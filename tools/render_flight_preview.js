// Renders before/after previews of the flight sound (take-off burst, then 15 s of flight with speed climbing 30 -> 54 m/s) to MP3, so a person can listen.
// Usage: node tools/render_flight_preview.js [OUT_DIR]   (needs Playwright and ffmpeg; Effects volume High, as in the game's default)
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { launch } = require('../tests/lib'); const { pageRender } = require('../tests/flight_render_lib');
const out = path.resolve(process.argv[2] || path.join(__dirname, 'flight-preview')); fs.mkdirSync(out, { recursive: true });
const SR = 32000;
(async () => {
  const { browser, page } = await launch(); const rows = {};
  for (const which of ['old', 'new']) {
    const r = await page.evaluate(pageRender, { which, secs: 16, SR }); const pcm = Buffer.from(r.pcm, 'base64'); delete r.pcm; rows[which] = r;
    const raw = path.join(out, which + '.raw'); fs.writeFileSync(raw, pcm);
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 's16le', '-ar', String(SR), '-ac', '1', '-i', raw, '-af', 'volume=6dB', '-codec:a', 'libmp3lame', '-b:a', '96k', path.join(out, `flight-${which === 'old' ? 'before' : 'after'}.mp3`)]); fs.unlinkSync(raw);
  }
  fs.writeFileSync(path.join(out, 'numbers.json'), JSON.stringify(rows, null, 1)); console.log(JSON.stringify(rows, null, 1)); await browser.close();
})();
