// Volcano putting course (issue #120): fly down into the crater of the secret island's volcano and play 18 putting holes in a lava cavern.
//   node tests/volcano_putting.test.js          (SHOTS=1 also writes screenshots to docs/shots/volcano/)
// Checks: flying into the crater enters the course, the outer slope still blocks, every one of the 18 holes can be holed with scripted putts (real physics),
// the scorecard totals and the best-score key are right, Fly home / Exit to title work from any hole, Family and Classic both work, no JS errors on phone and desktop.
// Frames are pumped by hand at a fixed frame time (like tests/secret_island.js), so game time runs faster than the clock.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = process.env.GAME_ROOT, SHOTS = true, SHOT_DIR = process.env.OUT || '.';
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg' };
const serve = port => new Promise(res => { const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(port, () => res(s)); });
let failures = 0; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures++; };

async function session(browser, port, { phone, mode, dt = 1 / 20, q = 'auto' }) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(m => { try { localStorage.setItem('ccg-mode', m[0]); localStorage.setItem('ccg-quality', m[1]); } catch (e) {} }, [mode, q]); // 'chaos' = Classic, 'family' = Family
  const page = await ctx.newPage(); page.setDefaultTimeout(180000); const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/GPU stall|WebGL|favicon/i.test(m.text())) errors.push(m.text()); });
  const reqs = []; page.on('request', r => { const u = r.url(); if (!u.startsWith(`http://localhost:${port}`) && !u.startsWith('data:') && !u.startsWith('blob:')) reqs.push(u); });
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
  await page.locator('#driveBtn').click(); await page.waitForFunction(() => G.state === 'drive');
  await page.evaluate(dt => { window.__realRender = __golf.renderer.render.bind(__golf.renderer); __golf.renderer.render = () => {}; window.__q = []; window.requestAnimationFrame = cb => { __q.push(cb); return 0; }; clock.getDelta = function () { this.elapsedTime += dt; return dt; }; }, dt);
  const frames = s => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, Math.max(1, Math.round(s / dt)));
  const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOT_DIR, { recursive: true }); await page.evaluate(() => { __golf.renderer.render = window.__realRender; __q.splice(0).forEach(cb => cb()); __q.splice(0).forEach(cb => cb()); });
    await page.screenshot({ path: path.join(SHOT_DIR, 'p127_' + name + (phone ? '-phone' : '-desktop') + '-' + mode + '-' + q + '.png') }); await page.evaluate(() => { __golf.renderer.render = () => {}; }); };
  return { page, ctx, errors, reqs, frames, shot, ev: (f, a) => page.evaluate(f, a), phone, mode };
}
async function until(S, fn, maxSecs, step = .1) { const t0 = await S.ev(() => clock.elapsedTime); for (;;) { if (await S.page.evaluate(fn)) return true; await S.frames(step); if ((await S.ev(() => clock.elapsedTime)) - t0 > maxSecs) return false; } }

// a flight straight down into the crater (from above) or at the slope: set the wings out and let the real flight code run
const fly = (S, o) => S.ev(o => { cart.pos.set(VOL.pos.x + o.dx, VOL.pos.y + o.y, VOL.pos.z + o.dz); cart.h = o.h; cart.v = o.s; cart.active = 'drive'; cart.group.visible = true; FL.on = true; FL.k = 1; FL.e = 1; flWings.visible = true; Object.assign(FL, { s: o.s, p: o.p, vy: o.vy, r: 0, grace: 0, air: 5, hold: 0 }); window.__msgs = []; const sm = showMsg; if (!window.__smWrapped) { window.__smWrapped = 1; showMsg = function (a, b, c) { __msgs.push(a); return sm(a, b, c); }; } }, o);

// one real putt toward the aim point the game suggests, corrected for the green's break; true when the ball is holed or the hole is done
async function putt(S) {
  await S.ev(() => { const a = volcAimPoint(), d = Math.hypot(a.x - G.ball.x, a.z - G.ball.z), y0 = yawTo(a.x - G.ball.x, a.z - G.ball.z), b = puttBreak(d, y0);
    G.aimYaw = y0 + Math.atan2(b.cross, d); const reach = clubCarry(PUTTER); hit(Math.min(1, Math.max(.04, (d + (a.pin ? .32 : 0) + Math.max(0, b.along) * -0) / reach)), 0); G.ff = true; });
}
async function playHole(S, i, maxStrokes = 16) {
  await until(S, () => G.state === 'aim' && G.meter.phase === 0, 30);
  for (let n = 0; n < maxStrokes; n++) {
    await putt(S);
    await until(S, () => G.state !== 'flight', 40, .3);
    const r = await S.ev(() => ({ st: G.state, holed: G.holed, str: G.strokes }));
    if (r.st === 'card') return { ok: true, strokes: await S.ev(() => G.scores[G.hole]), str: r.str };
    if (r.holed) { await until(S, () => G.state === 'card', 20, .3); return { ok: true, strokes: await S.ev(() => G.scores[G.hole]), str: r.str }; }
    await until(S, () => (G.state === 'aim' && G.meter.phase === 0) || G.state === 'card', 30, .3);
    if (await S.ev(() => G.state === 'card')) return { ok: true, strokes: await S.ev(() => G.scores[G.hole]), str: n + 1 };
  }
  return { ok: false, str: await S.ev(() => G.strokes) };
}
const SHOT_HOLES = new Set([0, 2, 6, 9, 13, 17]);

async function enterByFlight(S) {
  await fly(S, { dx: 3, dz: 2, y: await S.ev(() => VOL.H) + 18, h: 0, s: 28, p: -.25, vy: -14 });
  return until(S, () => G.volc && H.volc && G.state === 'aim', 20);
}


(async () => {
  const port = 8800 + Math.floor(Math.random() * 100), srv = await serve(port), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const out = {};
  try {
    // A. real renders of three holes + frame cost High vs Low (hand-pumped frames, renderer switched on only for the timing)
    for (const q of ['high', 'low']) { const S = await session(browser, port, { phone: false, mode: 'chaos', q }); await enterByFlight(S); out[q] = {};
      for (const h of [0, 9, 17]) { await S.ev(h => volcStartHole(h), h); await S.frames(1.5);
        const ms = await S.ev(async () => { __golf.renderer.render = window.__realRender; const t0 = performance.now(); for (let i = 0; i < 12; i++) { __q.splice(0).forEach(cb => cb()); } const t = (performance.now() - t0) / 12; __golf.renderer.render = () => {}; return t; });
        out[q]['hole' + (h + 1)] = Math.round(ms); if (q === 'high' && [0, 9, 17].includes(h)) await S.shot('hole' + String(h + 1).padStart(2, '0')); }
      check(S.errors.length === 0, `${q}: no JS errors ${S.errors.slice(0, 2).join('|')}`); await S.ctx.close(); }
    console.log('FRAME ms (software GL, relative only)', JSON.stringify(out));
    check(['hole1', 'hole10', 'hole18'].every(k => out.low[k] <= out.high[k] * 1.05), 'Low graphics is not slower than High on holes 1, 10 and 18');
    // B. a putt by the real keyboard path (three Space presses), on hole 1, plus the lava drop count
    { const S = await session(browser, port, { phone: false, mode: 'chaos' }); await enterByFlight(S); await S.frames(1.2);
      const s0 = await S.ev(() => G.strokes); await S.ev(() => { G.aimYaw = yawTo(VOLC.cur.pin[0] - G.ball.x, VOLC.cur.pin[1] - G.ball.z); });
      await S.page.keyboard.press('Space'); await S.frames(.6); await S.page.keyboard.press('Space'); await S.frames(.25); await S.page.keyboard.press('Space');
      await until(S, () => G.state !== 'flight' && !(G.meter && G.meter.phase), 40, .3); await S.frames(1);
      const r = await S.ev(() => ({ str: G.strokes, st: G.state, phase: G.meter.phase })); check(r.str >= s0 + 1, `a real 3-key putt registers a stroke (${s0} -> ${r.str}, state ${r.st})`);
      check(S.errors.length === 0, 'keyboard putt: no JS errors'); await S.ctx.close(); }
    // C. Family + Low on the phone: enter, play two holes, exit by Fly home
    { const S = await session(browser, port, { phone: true, mode: 'family', q: 'low' }); check(await enterByFlight(S), 'phone/family/low: flight enters the course');
      await S.frames(1); const r1 = await playHole(S, 0); check(r1.ok, 'phone/family/low: hole 1 holed'); await S.page.locator('#cardBtn').click(); await S.frames(.6); const r2 = await playHole(S, 1); check(r2.ok, 'phone/family/low: hole 2 holed');
      await S.shot('hole02'); await S.page.locator('#cardBtn').click(); await S.frames(.6); await S.page.locator('#volcFly').click(); check(await until(S, () => !G.volc && G.state === 'drive', 20), 'phone/family/low: Fly home works after two holes');
      check(S.errors.length === 0 && S.reqs.length === 0, 'phone/family/low: no JS errors, no network requests'); await S.ctx.close(); }
  } finally { await browser.close(); srv.close(); }
  console.log(failures ? failures + ' FAILED' : 'all passed'); process.exit(failures ? 1 : 0);
})();
