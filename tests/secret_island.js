// Secret island (issue #70): fly there for real, land, get the welcome and the lei, try to leave (locked), play Lava Lagoon, then fly home.
//   node tests/secret_island.js            (SHOTS=1 also writes screenshots to docs/shots/secret-island/)
// Needs Playwright with Chromium. Frames are pumped by hand at a fixed frame time (like tests/flight_regression.js), so game time runs faster than the clock.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOTS = !!process.env.SHOTS, SHOT_DIR = path.join(ROOT, 'docs/shots/secret-island');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg' };
const serve = port => new Promise(res => { const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(port, () => res(s)); });
let failures = 0; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures++; };

async function session(browser, port, { phone, dt = 1 / 20 }) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(180000); const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/GPU stall|WebGL|favicon/i.test(m.text())) errors.push(m.text()); });
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
  await page.locator('#driveBtn').click(); await page.waitForFunction(() => G.state === 'drive');
  await page.evaluate(dt => { window.__realRender = __golf.renderer.render.bind(__golf.renderer); __golf.renderer.render = () => {}; window.__q = []; window.requestAnimationFrame = cb => { __q.push(cb); return 0; }; clock.getDelta = function () { this.elapsedTime += dt; return dt; }; }, dt);
  const frames = s => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, Math.round(s / dt));
  const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOT_DIR, { recursive: true }); await page.evaluate(() => { __golf.renderer.render = window.__realRender; __q.splice(0).forEach(cb => cb()); __q.splice(0).forEach(cb => cb()); });
    await page.screenshot({ path: path.join(SHOT_DIR, name + (phone ? '-phone' : '-desktop') + '.png') }); await page.evaluate(() => { __golf.renderer.render = () => {}; }); };
  const ev = f => page.evaluate(f);
  return { page, ctx, errors, frames, shot, ev, phone };
}
async function until(S, fn, maxSecs, step = .1) { const t0 = await S.ev(() => clock.elapsedTime); for (;;) { if (await S.page.evaluate(fn)) return true; await S.frames(step); if ((await S.ev(() => clock.elapsedTime)) - t0 > maxSecs) return false; } }

// the real flight: hold W + Shift at the long clear run south to take off, then steer like a player: toward the smoke, up over the crater, down onto the lagoon
async function flyThere(S) {
  const k = S.page.keyboard; await S.ev(() => { cart.h = Math.PI; });
  await k.down('KeyW'); await k.down('ShiftLeft'); const took = await until(S, () => FL.on, 40); if (!took) return { took: false };
  let phase = 'volcano', t0 = await S.ev(() => clock.elapsedTime), log = [];
  for (;;) {
    const r = await S.ev(() => ({ t: clock.elapsedTime, x: cart.pos.x, z: cart.pos.z, y: cart.pos.y - H.seaY, h: cart.h, on: FL.on, isle: !!H.isle, ph: SIP.phase, ej: !!DRV.eject, boat: DRV.boat, vy: FL.vy }));
    if (r.isle || r.ph === 'fadeout' || r.ph === 'glide') return { took: true, arrived: true, r, log };
    if (r.ej || r.boat || !r.on || r.t - t0 > 300) return { took: true, arrived: false, r, log };
    const tx = phase === 'volcano' ? 700 : 880, tz = 345, dist = Math.hypot(tx - r.x, tz - r.z);
    if (phase === 'volcano' && dist < 30) { phase = 'lagoon'; log.push(['over the crater', Math.round(r.t - t0), Math.round(r.y)]); }
    const err = (() => { let e = Math.atan2(tx - r.x, tz - r.z) - r.h; // the cart faces (sin h, cos h)
      while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; return e; })();
    const want = phase === 'volcano' ? (dist > 260 ? 70 : 105) : (dist > 130 ? 100 : 8);
    const climb = r.y < want - 5, dive = r.y > want + 8;
    await k.up('ArrowLeft'); await k.up('ArrowRight'); await k.up('KeyW'); await k.up('KeyS');
    if (err > .06) await k.down('ArrowLeft'); else if (err < -.06) await k.down('ArrowRight'); // (positive error = target is to the left)
    if (climb) await k.down('KeyS'); else if (dive) await k.down('KeyW');
    if (climb || (phase === 'volcano' && dist > 80)) await k.down('ShiftLeft'); else await k.up('ShiftLeft');
    await S.frames(.15);
  }
}

(async () => {
  const port = 8900 + Math.floor(Math.random() * 100), srv = await serve(port), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    // 1. Desktop: the whole visit, from the real flight to the flight home
    { const S = await session(browser, port, { phone: false, dt: 1 / 20 });
      check(await S.ev(() => typeof CHAL !== 'undefined' && CHAL.some(c => c.id === 'aloha')), 'Goals has the secret entry');
      const g0 = await S.ev(() => siGoalView()); check(g0.name === '???', `before the first flight the Goals entry reads "???" (${g0.name})`);
      await S.shot('01-coast-plume');
      const res = await flyThere(S); check(res.took, 'took off with the wings (120 mph + BOOST)');
      check(res.arrived, `flew over the volcano and down onto the lagoon island (${JSON.stringify(res.log)}, ended ${JSON.stringify(res.r && { x: Math.round(res.r.x), z: Math.round(res.r.z), y: Math.round(res.r.y), ph: res.r.ph })})`);
      const g1 = await S.ev(() => siGoalView()); check(g1.name === 'Find the secret island', `after the first flight the entry reveals "Find the secret island" (${g1.name})`);
      await S.page.keyboard.up('KeyW'); await S.page.keyboard.up('KeyS'); await S.page.keyboard.up('ShiftLeft'); await S.page.keyboard.up('ArrowLeft'); await S.page.keyboard.up('ArrowRight');
      if (res.arrived) {
        await until(S, () => SIP.phase === 'glide', 5); await S.frames(1.4); await S.shot('02-landing');
        await until(S, () => SIP.phase === 'greet', 20); await S.frames(5); await S.shot('03-flo-and-paul');
        const cs = await S.ev(() => ({ on: SI.on, isle: !!H.isle, st: G.state, flo: SIP.figs && SIP.figs.flo.visible, ip: SIP.figs && SIP.figs.ip.visible, glbF: SIP.figs && SIP.figs.floCfg.glb ? 1 : 0, glbP: SIP.figs && SIP.figs.ipCfg.glb ? 1 : 0 }));
        check(cs.on && cs.isle && cs.st === 'drive' && cs.flo && cs.ip, `landed: the island hole is loaded, Flo and Island Paul are there (${JSON.stringify(cs)})`);
        check(cs.glbF === 1 && cs.glbP === 1, 'Flo and Island Paul use the character models (Daisy and Paul rigs, recoloured)');
        const said = await S.ev(() => ({ b: bubble.text })); check(/Aloha|Flo|lagoon/i.test(said.b), `Flo speaks first (${said.b})`);
        await until(S, () => SIP.leiOn, 60); await S.frames(2); await S.shot('04-lei');
        check(await S.ev(() => SIP.leiOn && !$('isleLei').hidden), 'Flo puts the lei on you: first-person lei and the HUD icon');
        await until(S, () => SIP.phase === 'free', 60);
        // the lock: no boost, no flight, Flo says no; Fly home says no too
        await S.page.keyboard.down('KeyW'); await S.page.keyboard.down('ShiftLeft'); await S.frames(6); await S.shot('05-locked');
        const lk = await S.ev(() => ({ fl: FL.on, mph: Math.abs(cart.v) * 2.045, line: bubble.text, locked: siLocked() }));
        const isLine = await S.ev(() => FLO_LINES.locked.includes(bubble.text)); check(lk.locked && !lk.fl && isLine, `locked: BOOST does nothing and Flo says "${lk.line}" (${Math.round(lk.mph)} mph, flying ${lk.fl})`);
        check(lk.mph < 33, `locked: still limited to 30 mph on the island (${Math.round(lk.mph)})`);
        await S.page.keyboard.up('KeyW'); await S.page.keyboard.up('ShiftLeft');
        await S.page.click('#isleFly'); await S.frames(.5); check(await S.ev(() => SI.on && G.state === 'drive' && H.isle), 'locked: Fly home does not leave');
        // boats cannot reach it: in the island scene the reef turns a boat back too
        // play the hole
        await S.page.click('#isleTee'); await S.frames(.5);
        check(await S.ev(() => G.state === 'aim' && G.secret && H.name === 'Lava Lagoon'), 'Tee off starts Lava Lagoon (par 3, normal golf)');
        await S.shot('06-tee');
        const playOut = async () => { let strokes = 0;
          for (let i = 0; i < 400 && (await S.ev(() => G.state !== 'card')); i++) {
            const s = await S.ev(() => ({ st: G.state, ph: G.enc && G.enc.phase, sw: G.meter.phase, str: G.strokes, club: G.club, d: d2(G.ball, H.pinV), surf: surfAt(G.ball.x, G.ball.z) }));
            if (s.st === 'cart') { await S.ev(() => { if (G.enc) G.enc.skip = true; }); await S.frames(.2); continue; }
            if (s.st === 'aim' && s.sw === 0) {
              if (s.str >= 3 && s.d > 6) await S.ev(() => { const a = yawTo(H.pin[0] - 0, H.pin[1] - 0); G.ball.set(H.pin[0] - 2, heightAt(H.pin[0] - 2, H.pin[1]) + BALL_R, H.pin[1] - 1.5); G.club = PUTTER; G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); void a; }); // (a safety net: nobody wants a 10-stroke test)
              await S.ev(() => { if (G.club === PUTTER) G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); else G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); const c = G.club === PUTTER ? 1 : Math.min(1, Math.max(.3, (d2(G.ball, H.pinV) * 1.02) / clubCarry(G.club))); const d = d2(G.ball, H.pinV); hit(G.club === PUTTER ? Math.min(1, d / clubCarry(PUTTER) * 1.12) : c, 0); });
              strokes++; await S.frames(.3); continue;
            }
            await S.frames(.25);
          } return strokes; };
        const strokes = await playOut();
        check(await S.ev(() => G.state === 'card' && SIP.holed && chDone('aloha')), `holed out in ${await S.ev(() => G.scores[0])}: the scorecard shows, Aloha is unlocked`);
        await S.shot('07-scorecard');
        check(await S.ev(() => $('cardBody').textContent.includes('Lava Lagoon') && $('cardBody').textContent.includes('Lei')), 'scorecard has the hole and the unlock');
        await S.page.click('#cardBtn'); await S.frames(1);
        check(await S.ev(() => G.state === 'drive' && SI.on && !siLocked() && !G.secret), 'back on the island in Free Drive, no longer locked');
        await S.page.keyboard.down('KeyW'); await S.page.keyboard.down('ShiftLeft'); await S.frames(5); const ub = await S.ev(() => ({ mph: Math.abs(cart.v) * 2.045 })); await S.page.keyboard.up('KeyW'); await S.page.keyboard.up('ShiftLeft');
        check(ub.mph > 33, `unlocked: BOOST works again (${Math.round(ub.mph)} mph)`);
        await S.shot('08-cosmetics');
        await S.page.click('#isleFly'); await S.frames(1.2); await S.frames(1);
        check(await until(S, () => !SI.on && H.drive && FL.on, 20), 'Fly home: back over the sea in Free Drive with the wings out');
        await S.shot('09-flying-home');
        const g2 = await S.ev(() => siGoalView()); check(g2.name === 'Aloha', 'Goals now shows Aloha (done)');
      }
      check(S.errors.length === 0, `desktop: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
  } finally { await browser.close(); srv.close(); }
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
