// Deterministic capture harness: virtual clock + manual rAF, 1920x1080 software GL, frame-by-frame JPEG capture.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.ttf': 'font/ttf' };
function serve(port) {
  return new Promise(res => { const s = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
    fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } });
  }).listen(port, () => res(s)); });
}
const INIT = `(() => {
  let vt = 1000, cbs = [];
  performance.now = () => vt;
  window.requestAnimationFrame = cb => { cbs.push(cb); return cbs.length; };
  window.__vt = () => vt;
  // advance the virtual clock by dt seconds and run one main-loop iteration
  window.__step = dt => { vt += dt * 1000; const c = cbs; cbs = []; for (const f of c) f(vt); };
  window.__noAudio = true;
  // seeded Math.random so every re-run of a shot is identical
  let sd = (window.__seed = 12345) >>> 0; Math.random = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
})();`;
async function open(port, { w = 1920, h = 1080 } = {}) {
  const srv = await serve(port);
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(600000);
  const logs = []; page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); }); page.on('pageerror', e => logs.push('PAGEERROR ' + e.message));
  await page.addInitScript(INIT);
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.evaluate(() => window.__step(1 / 30));
  return { page, logs, close: async () => { await browser.close(); srv.close(); } };
}
module.exports = { open };
