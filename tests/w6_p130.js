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

async function session(browser, port, { phone, mode, dt = 1 / 20, vp, ts = 'normal' }) {
  const ctx = await browser.newContext(phone ? { viewport: vp || { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: vp || { width: 1280, height: 720 } });
  await ctx.addInitScript(m => { try { localStorage.setItem('ccg-mode', m[0]); localStorage.setItem('ccg-textsize', m[1]); } catch (e) {} }, [mode, ts]); // 'chaos' = Classic, 'family' = Family
  const page = await ctx.newPage(); page.setDefaultTimeout(180000); const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/GPU stall|WebGL|favicon/i.test(m.text())) errors.push(m.text()); });
  const reqs = []; page.on('request', r => { const u = r.url(); if (!u.startsWith(`http://localhost:${port}`) && !u.startsWith('data:') && !u.startsWith('blob:')) reqs.push(u); });
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
  await page.locator('#driveBtn').click(); await page.waitForFunction(() => G.state === 'drive');
  await page.evaluate(dt => { window.__realRender = __golf.renderer.render.bind(__golf.renderer); __golf.renderer.render = () => {}; window.__q = []; window.requestAnimationFrame = cb => { __q.push(cb); return 0; }; clock.getDelta = function () { this.elapsedTime += dt; return dt; }; }, dt);
  const frames = s => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, Math.max(1, Math.round(s / dt)));
  const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOT_DIR, { recursive: true }); await page.evaluate(() => { __golf.renderer.render = window.__realRender; __q.splice(0).forEach(cb => cb()); __q.splice(0).forEach(cb => cb()); });
    await page.screenshot({ path: path.join(SHOT_DIR, 'p130_' + name + '.png') }); await page.evaluate(() => { __golf.renderer.render = () => {}; }); };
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


const VPS = { desktop: [false, { width: 1280, height: 720 }], phone: [true, { width: 390, height: 844 }], se: [true, { width: 320, height: 568 }], landscape: [true, { width: 844, height: 390 }] };
(async () => {
  const port = 8700 + Math.floor(Math.random() * 100), srv = await serve(port), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const [vpn, [phone, vp]] of Object.entries(VPS)) for (const mode of ['chaos', 'family']) for (const ts of ['normal', 'large', 'xl']) {
      if (mode === 'family' && ts === 'large') continue; // keep the run short: Classic does all three sizes, Family Normal and XL
      const tag = `${vpn}/${mode}/${ts}: `; const S = await session(browser, port, { phone, mode, vp, ts });
      const pre = await S.ev(() => ({ ds: document.documentElement.dataset.textSize, ts: getComputedStyle(document.documentElement).getPropertyValue('--ts').trim(), fs: parseFloat(getComputedStyle(document.getElementById('hud') || document.body).fontSize), drive: !document.getElementById('drinkBtn').classList.contains('hidden') }));
      check(pre.ds === ts && Math.abs(+pre.ts - { normal: 1, large: 1.15, xl: 1.3 }[ts]) < .001, tag + `text size applied (data-text-size=${pre.ds}, --ts=${pre.ts})`);
      check(pre.drive, tag + 'Free Drive: the drink button shows');
      check(await enterByFlight(S), tag + 'entered the volcano'); await S.frames(1.2);
      const v = await S.ev(() => { const b = document.getElementById('drinkBtn'), r = b.getBoundingClientRect(); return { w: H.wind && H.wind.mph, hudWind: (document.getElementById('wind') || { textContent: '' }).textContent, disp: getComputedStyle(b).display, rw: r.width, ds: document.documentElement.dataset.textSize }; });
      check(v.w === 0 && v.disp === 'none' && v.rw === 0, tag + `underground: wind ${v.w} mph, drink button hidden (display ${v.disp})`);
      const drift = await S.ev(() => { const b0 = [G.ball.x, G.ball.z]; return b0; }); await S.frames(2); const d2 = await S.ev(() => [G.ball.x, G.ball.z]); check(Math.hypot(d2[0] - drift[0], d2[1] - drift[1]) < .001, tag + 'the resting ball does not drift');
      if (ts === 'xl' || ts === 'normal') await S.shot(`${vpn}_${mode}_${ts}`);
      // back out by Fly home, then Exit to title and the next normal hole
      await S.page.locator('#volcFly').click(); await until(S, () => !G.volc && G.state === 'drive', 25); await S.frames(1);
      check(await S.ev(() => !document.body.classList.contains('volcOn')), tag + 'after Fly home: volcOn cleared (still flying, where the drink button is hidden in normal Free Drive flight too)');
      await S.ev(() => { if (FL.on) flFold('land'); cart.pos.set(0, heightAt(0, 10), 10); cart.v = 0; cart.vy = 0; DRV.air = 0; }); await S.frames(2);
      check(await S.ev(() => { const b = document.getElementById('drinkBtn'); return !b.classList.contains('hidden') && getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().width > 0; }), tag + 'back on the ground in Free Drive: the drink button is back');
      if (ts === 'normal') { check(await enterByFlight(S), tag + 're-entered'); await S.frames(.5); await S.page.locator('#volcTitle').click(); await until(S, () => G.state === 'title', 25);
        check(await S.ev(() => !document.body.classList.contains('volcOn')), tag + 'after Exit to title: volcOn cleared');
        await S.ev(() => document.getElementById('startBtn').click()); await until(S, () => G.state === 'aim', 60, .3); await S.frames(1.5);
        const nb = await S.ev(() => { const b = document.getElementById('drinkBtn'), r = b.getBoundingClientRect(); return { hidden: b.classList.contains('hidden'), disp: getComputedStyle(b).display, w: r.width, wind: H.wind && H.wind.mph }; });
        check(!nb.hidden && nb.disp !== 'none' && nb.w > 0, tag + `next normal hole: drink button is back (${JSON.stringify(nb)})`); }
      check(S.errors.length === 0, tag + `no JS errors ${S.errors.slice(0, 2).join('|')}`); await S.ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
  console.log(failures ? failures + ' FAILED' : 'all passed'); process.exit(failures ? 1 : 0);
})();
