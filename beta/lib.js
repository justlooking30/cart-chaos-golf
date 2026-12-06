// Shared harness for beta play-throughs. Serves the repo from Node, launches Chromium with software GL.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png' };
function serve(port = 8123) {
  return new Promise(res => { const s = http.createServer((q, r) => {
    let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
    fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } });
  }).listen(port, () => res(s)); });
}
const ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'];
async function open({ mobile = false, landscape = false, port = 8123 } = {}) {
  const srv = await serve(port);
  const browser = await chromium.launch({ args: ARGS });
  let ctxOpts = { viewport: { width: 1280, height: 720 } };
  if (mobile) { const d = { ...devices['iPhone 14'] }; delete d.defaultBrowserType; if (landscape) { d.viewport = { width: 844, height: 390 }; d.screen = { width: 844, height: 390 }; } ctxOpts = d; }
  const ctx = await browser.newContext(ctxOpts); const page = await ctx.newPage(); page.setDefaultTimeout(300000);
  const logs = []; page.on('console', m => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); }); page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  return { srv, browser, page, logs, close: async () => { await browser.close(); srv.close(); } };
}
const shot = (page, name) => page.screenshot({ path: path.join(__dirname, 'shots', name + '.png') });
const st = page => page.evaluate(() => ({ state: __golf.G.state, hole: __golf.G.hole, strokes: __golf.G.strokes, meter: __golf.G.meter.phase, enc: __golf.G.enc && __golf.G.enc.phase }));
module.exports = { open, shot, st, devices };

// ---- speed shortcuts (declared in the report): skip WebGL draw so game logic runs in real time ----
async function fast(page, on = true) { await page.evaluate(on => { const r = __golf.renderer; if (!r.__orig) r.__orig = r.render.bind(r); r.render = on ? () => {} : r.__orig; }, on); }
async function snap(page, name) { await fast(page, false); await page.waitForTimeout(2500); await shot(page, name); await fast(page, true); }
const waitState = (page, st, t = 120000) => page.waitForFunction(s => __golf.G.state === s, st, { timeout: t, polling: 50 });
// real-keyboard swing: Space to start, Space at desired power, Space when needle returns to ~acc
async function swing(page, power = 0.9, acc = 0.0) {
  await page.waitForFunction(() => __golf.G.state === 'aim' && __golf.G.meter.phase === 0, null, { polling: 50 });
  await page.keyboard.press('Space');
  await page.waitForFunction(p => __golf.G.meter.phase === 1 && __golf.G.meter.v >= p, power, { polling: 'raf' });
  await page.keyboard.press('Space');
  await page.waitForFunction(a => __golf.G.meter.phase === 2 && __golf.G.meter.v <= a, acc, { polling: 'raf' }).catch(() => {});
  await page.keyboard.press('Space');
}
async function startFromTitle(page, { course, diff, extra = [] } = {}) {
  const go = async sel => { const el = page.locator(sel); await el.scrollIntoViewIfNeeded(); await el.click(); };
  if (course) await go(`.courseBtn[data-course=${course}]`);
  if (diff) await go(`.diffBtn[data-diff=${diff}]`);
  for (const e of extra) await go(e);
}
Object.assign(module.exports, { fast, snap, waitState, swing, startFromTitle });

// walk on foot toward (x,z) using real keys: steer with arrows, hold W (+Shift). stop(), when given, can end early.
async function walkTo(page, x, z, { sprint = false, tol = 1.5, max = 40000 } = {}) {
  const t0 = Date.now();
  await page.keyboard.down('KeyW'); if (sprint) await page.keyboard.down('ShiftLeft');
  while (Date.now() - t0 < max) {
    const r = await page.evaluate(([x, z]) => { const p = __golf.player, G = __golf.G; if (G.state !== 'chase' || (G.enc && G.enc.phase !== 'hunt' && G.enc.phase !== 'warn' && G.enc.phase !== 'arrive')) return { done: 1 };
      const dx = x - p.pos.x, dz = z - p.pos.z; const want = Math.atan2(-dx, -dz); // yaw convention: forward = fwdOf(yaw)
      return { d: Math.hypot(dx, dz), dx, dz, yaw: p.yaw }; }, [x, z]);
    if (r.done || r.d < tol) break;
    // forward vector for yaw is fwdOf(yaw); compute signed angle via page
    const turn = await page.evaluate(([dx, dz]) => { const p = __golf.player; const f = fwdOf(p.yaw); const cross = f.x * dz - f.z * dx, dot = f.x * dx + f.z * dz; return Math.atan2(cross, dot); }, [r.dx, r.dz]);
    // sign: positive cross => target is to the (x,z)-handed side; map empirically via rightOf
    const rr = await page.evaluate(([dx, dz]) => { const p = __golf.player; const r = rightOf(p.yaw); return r.x * dx + r.z * dz; }, [r.dx, r.dz]);
    await page.keyboard.up('ArrowLeft'); await page.keyboard.up('ArrowRight');
    if (Math.abs(rr) > 0.6 || Math.abs(turn) > 0.25) await page.keyboard.down(rr > 0 ? 'ArrowRight' : 'ArrowLeft');
    await page.waitForTimeout(60);
  }
  for (const k of ['KeyW', 'ShiftLeft', 'ArrowLeft', 'ArrowRight']) await page.keyboard.up(k);
}
Object.assign(module.exports, { walkTo });

// ---- deterministic stepping: stop the rAF loop, advance the game by a fixed dt, render only the frame we capture ----
async function manual(page, dt = 1 / 30) {
  await page.evaluate(dt => {
    window.__dt = dt; window.__raf = null; 
    window.requestAnimationFrame = cb => { window.__raf = cb; return 0; };
    clock.getDelta = function () { this.elapsedTime += window.__dt; return window.__dt; };
  }, dt);
}
async function step(page, n = 1, render = true) {
  await page.evaluate(([n, render]) => {
    const r = __golf.renderer; const real = r.__orig; const noop = () => {};
    for (let i = 0; i < n; i++) { r.render = (i === n - 1 && render) ? real : noop; const cb = window.__raf; window.__raf = null; if (cb) cb(); }
  }, [n, render]);
}
Object.assign(module.exports, { manual, step });
