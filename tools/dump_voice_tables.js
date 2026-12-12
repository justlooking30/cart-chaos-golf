const { chromium } = require('playwright'); const fs = require('fs'), http = require('http'), path = require('path');
const root = process.argv[2], out = process.argv[3];
const T = ['LINES','ENT_LINE','MIX_LINES','DMG_LINES','RIDE_LINES','EJ_LINES','EJ_CRAWL','RIDE_CHAT','HELP_LINES','FISH_COACH_LINES','FLY_LINES','PAUL_LINES','PAUL_RIDE','RO_LINES','RANGE_LINES','DRINK_POOL','FOOTLONG','CIGARS','FAMILY_LINES','FAMILY_FOOTLONG','FAMILY_MIX','MATCH_PAUL','MATCH_DAISY','CADDY_LINES'];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage();
  const mime = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css' };
  // three.js is vendored (vendor/three) and loaded from file://; only an older checkout that still points at a CDN gets the local copy: the repo's vendor/three, else $CCG_THREE
  const V = path.resolve(root) + '/vendor/three', O = process.env.CCG_THREE || '';
  const pick = (a, b) => fs.existsSync(a) || !O ? a : b;
  await p.route('**/*', r => {
    const u = new URL(r.request().url());
    if (u.protocol === 'file:') return r.continue();
    if (/GLTFLoader/.test(u.href)) return r.fulfill({ path: pick(V + '/GLTFLoader.js', O + '/examples/js/loaders/GLTFLoader.js'), contentType: 'text/javascript' });
    if (/three(\.min)?\.js|r128/.test(u.href)) return r.fulfill({ path: pick(V + '/three.min.js', O + '/build/three.min.js'), contentType: 'text/javascript' });
    return r.abort();
  });
  p.on('pageerror', e => console.error('pageerror', e.message));
  await p.goto('file://' + path.resolve(root) + '/index.html', { timeout: 180000 }); await p.waitForTimeout(3000);
  const res = await p.evaluate(T => { const o = {}; for (const n of T) { try { o[n] = (0, eval)(n); } catch (e) { o[n] = 'ERR ' + e.message; } } return JSON.parse(JSON.stringify(o)); }, T);
  fs.writeFileSync(out, JSON.stringify(res, null, 1)); await b.close();
})();
