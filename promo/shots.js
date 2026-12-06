// shots.js <shot> [--w 1920] [--h 1080] [--out frames] [--preview K] [--from F] [--to F]
// Renders one shot frame by frame at a fixed 1/30 s step. --preview K: only render every K-th frame (others run game logic only).
const { open } = require('./lib'); const fs = require('fs'), path = require('path');
const defs = require('./shotdefs');
const args = process.argv.slice(2); const name = args[0];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
(async () => {
  const D = defs[name]; if (!D) { console.error('no such shot', Object.keys(defs)); process.exit(1); }
  const w = +opt('w', 1920), h = +opt('h', 1080), K = +opt('preview', 0), outDir = path.resolve(opt('out', path.join(__dirname, 'frames')), name);
  fs.mkdirSync(outDir, { recursive: true });
  const s = await open(8400 + (D.id || 0), { w, h }); const { page } = s;
  await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'page_helpers.js'), 'utf8') });
  if (D.css) await page.addStyleTag({ content: D.css });
  await page.waitForTimeout(2500); await page.evaluate(D.setup); await page.waitForTimeout(D.wait || 2500);
  if (D.skip) { await page.evaluate(() => { window.__noRender = true; }); await page.evaluate(D.skip); await page.evaluate(() => { window.__noRender = false; window.__events.length = 0; }); }
  if (D.cam) await page.evaluate(c => { window.__camFn = eval('(' + c + ')'); }, String(D.cam)); else await page.evaluate(() => { window.__camFn = null; });
  const from = +opt('from', 0), to = +opt('to', D.frames);
  const t0 = Date.now();
  for (let f = 0; f < to; f++) {
    const draw = f >= from && (!K || f % K === 0);
    const out = path.join(outDir, String(f).padStart(5, '0') + '.jpg');
    const r = await page.evaluate(async ([f, draw, act, dom, nr]) => {
      window.__t = f / 30; window.__noRender = !draw;
      if (act) { if (!window.__actFn) window.__actFn = eval('(' + act + ')'); window.__actFn(f / 30, f); }
      __step(1 / 30);
      if (draw && !dom) return renderer.domElement.toDataURL('image/jpeg', .94);
      return null;
    }, [f, draw, D.act ? String(D.act) : null, !!D.dom]);
    if (draw) {
      if (r) fs.writeFileSync(out, Buffer.from(r.split(',')[1], 'base64'));
      else await page.screenshot({ path: out, type: 'jpeg', quality: 94 });
    }
    if (f % 30 === 0) console.log(name, 'frame', f, '/', to, ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
  const ev = await page.evaluate(() => window.__events); fs.writeFileSync(path.join(outDir, 'events.json'), JSON.stringify(ev, null, 1));
  console.log(name, 'errors:', s.logs.slice(0, 5)); await s.close();
})();
