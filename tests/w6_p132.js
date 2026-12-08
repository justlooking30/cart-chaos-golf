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
    await page.screenshot({ path: path.join(SHOT_DIR, 'p132_' + name + '.png') }); await page.evaluate(() => { __golf.renderer.render = () => {}; }); };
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
  return until(S, () => G.volc && H.volcg && G.state === 'aim', 20);
}

(async () => {
  const port = 8500 + Math.floor(Math.random() * 100), srv = await serve(port), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    // A. real flight in, the warp (screenshot mid-warp), hole 1, no lava / crystal leftovers, calm sky, water
    { const S = await session(browser, port, { phone: false, mode: 'chaos', q: 'high' });
      await fly(S, { dx: 40, dz: 0, y: 40, h: -Math.PI / 2, s: 30, p: 0, vy: 0 }); await S.frames(3);
      check(!(await S.ev(() => G.volc || VOLC.phase)), 'outer slope still blocks (no entry from the side)');
      await fly(S, { dx: 3, dz: 2, y: await S.ev(() => VOL.H) + 18, h: 0, s: 28, p: -.25, vy: -14 });
      let warpShot = false; for (let i = 0; i < 80 && !(await S.ev(() => G.volc && H.volcg && G.state === 'aim')); i++) { await S.frames(.1); if (!warpShot && (await S.ev(() => !!VOLC.phase && !!document.getElementById('volcWarp') && document.getElementById('volcWarp').className.length > 0))) { await S.frames(.25); await S.shot('warp'); warpShot = true; } }
      check(await S.ev(() => G.volc && H.volcg && G.state === 'aim'), 'real flight into the crater warps in to the gardens'); check(warpShot, 'the warp was on screen (screenshot taken mid-warp)');
      await S.frames(1.5); await S.shot('hole01');
      const lf = await S.ev(() => { const bad = []; scene.traverse(o => { if (/lava|crystal|ember|stalact|cavern/i.test(o.name || '')) bad.push(o.name); }); return { bad, fnCrystal: typeof volcCrystal, sky: skyDome.visible, fog: scene.fog.color.getHexString(), name: H.name }; });
      check(lf.bad.length === 0 && lf.fnCrystal === 'undefined' && lf.sky, `no lava / crystal / ember leftovers in the scene (${JSON.stringify(lf)})`);
      const txt = require('fs').readFileSync(path.join(ROOT, 'js/volcano.js'), 'utf8'); console.log('INFO: lava/crystal mentions in js/volcano.js:', (txt.match(/lava|crystal/gi) || []).length);
      const info = []; for (let h = 0; h < 18; h++) { await S.ev(h => volcStartHole(h), h); await S.frames(.4); info.push(await S.ev(() => ({ n: H.name, wind: H.wind && H.wind.mph, water: (H.water || []).length }))); }
      check(info.every(x => x.wind <= 4 && x.wind >= 0), `wind <= 4 mph on all 18 holes (max ${Math.max(...info.map(x => x.wind))})`); console.log('INFO holes with water:', info.map((x, i) => x.water ? i + 1 : null).filter(Boolean).join(','));
      const wh = info.findIndex(x => x.water > 0); check(wh >= 0, 'at least one hole has water');
      if (wh >= 0) { await S.ev(h => volcStartHole(h), wh); await S.frames(1);
        const t = await S.ev(() => { const w = H.water[0]; return { x: w.x != null ? w.x : w[0], z: w.z != null ? w.z : w[1] }; });
        const s0 = await S.ev(t => { const s = G.strokes; G.aimYaw = yawTo(t.x - G.ball.x, t.z - G.ball.z); const d = Math.hypot(t.x - G.ball.x, t.z - G.ball.z); hit(Math.min(1, d / clubCarry(PUTTER)), 0); G.ff = true; return s; }, t);
        await until(S, () => G.state !== 'flight', 30, .3); await S.frames(.6); const a = await S.ev(() => ({ str: G.strokes, bx: G.ball.x, bz: G.ball.z, msg: $('msg').textContent, st: G.state }));
        console.log('INFO water test', JSON.stringify({ t, s0, a })); check(a.str >= s0 + 2 || /water|splash|drop|penalt/i.test(a.msg), 'water: the penalty stroke is added'); }
      check(S.errors.length === 0, 'A: no JS errors ' + S.errors.slice(0, 2).join('|')); await S.ctx.close(); }
    // B. a real keyboard putt on hole 1, then both exits, Classic desktop
    { const S = await session(browser, port, { phone: false, mode: 'chaos' }); await enterByFlight(S); await S.frames(1.2);
      const s0 = await S.ev(() => G.strokes); await S.ev(() => { const a = volcAimPoint(); G.aimYaw = yawTo(a.x - G.ball.x, a.z - G.ball.z); });
      await S.page.keyboard.press('Space'); await S.frames(.6); await S.page.keyboard.press('Space'); await S.frames(.25); await S.page.keyboard.press('Space');
      await until(S, () => G.state !== 'flight' && !(G.meter && G.meter.phase), 40, .3); await S.frames(1);
      check((await S.ev(() => G.strokes)) >= s0 + 1, 'a real 3-key putt registers a stroke');
      await S.ev(() => volcStartHole(4)); await S.frames(1); await S.page.locator('#volcFly').click(); check(await until(S, () => !G.volc && G.state === 'drive', 25), 'Fly home from hole 5 works');
      check(await enterByFlight(S), 'can re-enter after Fly home'); await S.ev(() => volcStartHole(10)); await S.frames(1); await S.page.locator('#volcTitle').click(); check(await until(S, () => G.state === 'title' && !G.volc, 25), 'Exit to title from hole 11 works');
      check(S.errors.length === 0, 'B: no JS errors'); await S.ctx.close(); }
    // C. Family + Low on the phone: a full 18 holes, the card, best score
    { const S = await session(browser, port, { phone: true, mode: 'family', q: 'low' }); check(await enterByFlight(S), 'phone/family/low: enters');
      let tot = 0, bad = 0; for (let i = 0; i < 18; i++) { await S.frames(1); if ([2, 6, 13].includes(i)) await S.shot('hole' + String(i + 1).padStart(2, '0') + '-phone-family-low'); const r = await playHole(S, i); if (!r.ok) { bad++; await S.ev(() => { G.scores[G.hole] = 9; G.state = 'card'; }); } tot += await S.ev(() => G.scores[G.hole]); if (i === 17) break; await S.page.locator('#cardBtn').click(); await S.frames(.6); }
      await S.frames(.6); await S.shot('scorecard-phone-family-low'); const c = await S.ev(() => ({ txt: document.getElementById('cardBody').textContent, best: localStorage.getItem('ccg-volcano-best'), sc: G.scores.slice() }));
      const sum = c.sc.reduce((a, b) => a + b, 0), pars = await S.ev(() => volcPars()); check(bad === 0, 'phone/family/low: all 18 holes holed'); check(c.sc.length === 18 && sum === tot && c.txt.includes(`${sum} (`) && c.txt.includes(`par ${pars}`), `phone/family/low: card totals right (${sum} strokes, par ${pars})`);
      check(c.best === String(sum), `phone/family/low: best score saved (${c.best})`); check(S.errors.length === 0 && S.reqs.length === 0, 'phone/family/low: no JS errors, no network requests'); await S.ctx.close(); }
  } finally { await browser.close(); srv.close(); }
  console.log(failures ? failures + ' FAILED' : 'all passed'); process.exit(failures ? 1 : 0);
})();
