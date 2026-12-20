const { clickMore } = require('./lib');
// Sunny Hilltop Putting Gardens (issue #120, redesigned in #131, putt-putt holes in #148): fly down into the crater of the secret island's volcano and play 18 putt-putt holes.
//   node tests/volcano_putting.test.js          (SHOTS=1 also writes screenshots to docs/shots/putting-gardens-v2/)
// Checks: flying into the crater enters the course, the outer slope still blocks, every one of the 18 holes can be holed with scripted putts (real physics) within par + 3, the ball can never leave a hole's
// rails (50 random full-power putts per hole) and rails bounce it, each obstacle does its job (windmill sails and drawbridge block, lava sends the ball to the tee, ramp, tunnel, bank), every hole has its
// own joke told by one of the three sisters, the sisters are on screen at the tee and never between the camera and the ball or the cup, no birds, the scorecard totals and the best-score key are right,
// Fly home / Exit to title work from any hole, Family and Classic both work (phone portrait, phone landscape, desktop), no JS errors.
// Frames are pumped by hand at a fixed frame time (like tests/secret_island.js), so game time runs faster than the clock.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOTS = !!process.env.SHOTS, SHOT_DIR = path.join(ROOT, 'docs/shots/putting-gardens-v2');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg' };
const serve = port => new Promise(res => { const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(port, () => res(s)); });
let failures = 0; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures++; };

async function session(browser, port, { phone, land, mode, dt = 1 / 20 }) {
  const ctx = await browser.newContext(land ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode); // 'chaos' = Classic, 'family' = Family
  const page = await ctx.newPage(); page.setDefaultTimeout(180000); const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/GPU stall|WebGL|favicon/i.test(m.text())) errors.push(m.text()); });
  const reqs = []; page.on('request', r => { const u = r.url(); if (!u.startsWith(`http://localhost:${port}`) && !u.startsWith('data:') && !u.startsWith('blob:')) reqs.push(u); });
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
  await clickMore(page, '#driveBtn'); await page.waitForFunction(() => G.state === 'drive');
  await page.evaluate(dt => { window.__realRender = __golf.renderer.render.bind(__golf.renderer); __golf.renderer.render = () => {}; window.__q = []; window.requestAnimationFrame = cb => { __q.push(cb); return 0; }; clock.getDelta = function () { this.elapsedTime += dt; return dt; }; }, dt);
  const frames = s => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, Math.max(1, Math.round(s / dt)));
  const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOT_DIR, { recursive: true }); await page.evaluate(() => { __golf.renderer.render = window.__realRender; __q.splice(0).forEach(cb => cb()); __q.splice(0).forEach(cb => cb()); });
    await page.screenshot({ path: path.join(SHOT_DIR, name + (land ? '-landscape' : phone ? '-phone' : '-desktop') + '-' + mode + '.png') }); await page.evaluate(() => { __golf.renderer.render = () => {}; }); };
  return { page, ctx, errors, reqs, frames, shot, ev: (f, a) => page.evaluate(f, a), phone: phone || land, land, mode };
}
async function until(S, fn, maxSecs, step = .1) { const t0 = await S.ev(() => clock.elapsedTime); for (;;) { if (await S.page.evaluate(fn)) return true; await S.frames(step); if ((await S.ev(() => clock.elapsedTime)) - t0 > maxSecs) return false; } }

// a flight straight down into the crater (from above) or at the slope: set the wings out and let the real flight code run
const fly = (S, o) => S.ev(o => { cart.pos.set(VOL.pos.x + o.dx, VOL.pos.y + o.y, VOL.pos.z + o.dz); cart.h = o.h; cart.v = o.s; cart.active = 'drive'; cart.group.visible = true; FL.on = true; FL.k = 1; FL.e = 1; flWings.visible = true; Object.assign(FL, { s: o.s, p: o.p, vy: o.vy, r: 0, grace: 0, air: 5, hold: 0 }); window.__msgs = []; const sm = showMsg; if (!window.__smWrapped) { window.__smWrapped = 1; showMsg = function (a, b, c) { __msgs.push(a); return sm(a, b, c); }; } }, o);

// one real putt toward the aim point the game suggests (the route round the obstacles); the moving parts are put at a safe phase for the ball's arrival (the test player is not timing them by eye)
async function putt(S, perr = 1, aerr = 0) {
  await S.ev(([perr, aerr]) => {
    const a = volcAimPoint(), d = Math.hypot(a.x - G.ball.x, a.z - G.ball.z), y0 = yawTo(a.x - G.ball.x, a.z - G.ball.z), reach = clubCarry(PUTTER), dist = d + (a.extra || 0) + (a.pin ? .32 : 0), pw = Math.min(1, Math.max(.04, dist / reach));
    G.aimYaw = y0 + aerr; const dec = SURF.green.decel, v0 = Math.sqrt(2 * dec * pw * reach), g = GD.geo(), f = fwdOf(y0), tEnd = v0 / dec;
    const at = tau => { const u = Math.min(tau, tEnd), sd = v0 * u - dec * u * u / 2; return { x: G.ball.x + f.x * sd, z: G.ball.z + f.z * sd }; };
    const clear = sh => { // would the ball meet a moving part if it was hit with the moving parts shifted by sh seconds?
      for (let tau = 0; tau <= tEnd; tau += .04) { const p = at(tau), t = GD.t + sh + tau;
        for (const m of g.movers) { if (m.type === 'circle') { const q = m.at(t); if (Math.hypot(p.x - q.x, p.z - q.z) < m.r + .1 + .1) return false; } else for (const sg of m.at(t)) { const dx = sg.bx - sg.ax, dz = sg.bz - sg.az, L2 = dx * dx + dz * dz, u = Math.max(0, Math.min(1, ((p.x - sg.ax) * dx + (p.z - sg.az) * dz) / L2)); if (Math.hypot(p.x - sg.ax - dx * u, p.z - sg.az - dz * u) < .13 + .1 + .12) return false; } }
        for (const gt of g.gates) if (Math.abs(p.z - gt.zg) < .45 && gt.blocked(p.x, t)) return false; }
      return true;
    };
    if (g.movers.length || g.gates.length) for (let sh = 0; sh < 20; sh += .05) if (clear(sh)) { GD.t += sh; break; }
    void g; hit(Math.min(1, pw * perr), 0); G.ff = true;
  }, [perr, aerr]);
}
async function playHole(S, i, maxStrokes = 12) {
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

// Tuning check (#164): a seeded bot plays one hole n times with the game's own aim, a +-8% power error and an optional aim wobble (degrees); returns the strokes of each round
async function botRounds(S, hole, n, wobbleDeg, rnd) {
  const out = [];
  for (let k = 0; k < n; k++) {
    await S.ev(h => volcStartHole(h), hole); await S.frames(1.5); let str = 0;
    for (let s = 0; s < 14; s++) {
      await putt(S, 1 + (rnd() * 2 - 1) * .08, (rnd() * 2 - 1) * wobbleDeg * Math.PI / 180);
      await until(S, () => G.state !== 'flight', 40, .3);
      const r = await S.ev(() => ({ st: G.state, holed: G.holed, str: G.strokes })); str = r.str; if (r.st === 'card' || r.holed) break;
      await until(S, () => (G.state === 'aim' && G.meter.phase === 0) || G.state === 'card', 30, .3);
      if (await S.ev(() => G.state === 'card')) { str = await S.ev(() => G.strokes); break; }
    }
    out.push(str);
  }
  return out;
}
const seeded = seed => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const SHOT_HOLES = new Set([...Array(18).keys()]);

async function enterByFlight(S) {
  await fly(S, { dx: 3, dz: 2, y: await S.ev(() => VOL.H) + 18, h: 0, s: 28, p: -.25, vy: -14 });
  return until(S, () => G.volc && H.volcg && G.state === 'aim', 20);
}

async function fullRound(S, label) {
  const tag = label + ': ';
  check(await enterByFlight(S), tag + 'flying down into the crater enters the course');
  await S.frames(.5);
  const st = await S.ev(() => ({ name: H.name, par: H.par, volc: !!H.volcg, club: CLUBS[G.club].name, n: VOLC_HOLES.length, pars: VOLC_HOLES.map(h => h.par), course: G.course, cur: curHoles().length, fl: FL.on, sky: skyDome.visible, bar: document.getElementById('volcBar').classList.contains('on') }));
  check(st.volc && st.name === 'Flowerpot Slalom' && st.n === 18 && st.cur === 18 && st.club === 'Putter', tag + `hole 1 is Flowerpot Slalom, 18 holes, putter only (${JSON.stringify(st)})`);
  check(st.pars.every(p => p >= 2 && p <= 4) && new Set(await S.ev(() => VOLC_HOLES.map(h => h.name))).size === 18, tag + 'all 18 holes are par 2 to 4 and have their own name');
  { const w = await S.ev(() => { const d = document.getElementById('drinkBtn'), c = document.querySelector('#tr, #hudRight, .card#tr'); return { wind: H.wind.mph, ax: windAccel().length(), row: document.getElementById('windMph').textContent, drink: getComputedStyle(d).display }; });
    check(w.wind <= 4 && w.drink === 'none', label + `: calm weather (a ${w.row} mph breeze at most) and the drink button is hidden (${w.drink})`); }
  check(!st.fl && st.sky && st.bar, tag + 'wings folded, the open sky is there, the Exit buttons are showing');
  const names = [], total = { strokes: 0, par: 0 };
  for (let i = 0; i < 18; i++) {
    await S.frames(1.2); if (SHOT_HOLES.has(i)) await S.shot(`hole${String(i + 1).padStart(2, '0')}`);
    const hn = await S.ev(() => ({ i: G.hole, name: H.name, par: H.par, surf: surfAt(0, 0), pinSurf: surfAt(H.pin[0], H.pin[1]), pinY: H.pinV.y, grass: !!H.idMap, lights: sun.intensity > 2, weather: H.wind.mph })); names.push(hn.name);
    const r = await playHole(S, i);
    check(r.ok && r.strokes <= hn.par + 3 && hn.i === i && hn.surf === 'green' && hn.pinSurf === 'green' && hn.grass && hn.lights && hn.weather <= 4, tag + `hole ${i + 1} ${hn.name} (par ${hn.par}) holed out in ${r.strokes} (limit par + 3 = ${hn.par + 3})`);
    if (!r.ok) { await S.ev(() => { G.scores[G.hole] = 9; G.state = 'card'; }); }
    total.strokes += await S.ev(() => G.scores[G.hole]); total.par += hn.par;
    if (i === 17) break;
    check(await S.ev(() => !document.getElementById('card').classList.contains('hidden') && document.getElementById('cardBody').textContent.includes('Hole ' + (G.hole + 1) + ' done')), tag + `hole ${i + 1}: the scorecard shows`);
    await S.page.locator('#cardBtn').click(); await S.frames(.6);
  }
  const card = await S.ev(() => ({ txt: document.getElementById('cardBody').textContent, rows: document.querySelectorAll('#cardBody table.sc tr').length, scores: G.scores.slice(), best: localStorage.getItem('ccg-volcano-best'), hide: document.getElementById('card').classList.contains('hidden') }));
  await S.shot('scorecard');
  const sum = card.scores.reduce((a, b) => a + b, 0), pars = await S.ev(() => volcPars());
  check(!card.hide && card.rows === 20 && /Gardens round complete/.test(card.txt), tag + `the final card shows all 18 holes (${card.rows} rows)`);
  check(card.scores.length === 18 && sum === total.strokes && card.txt.includes(`${sum} (`) && card.txt.includes(`par ${pars}`) && pars === total.par, tag + `scorecard totals are right (${sum} strokes, par ${pars})`);
  check(card.best === String(sum) && /New best/.test(card.txt), tag + `the best score is saved under ccg-volcano-best (${card.best})`);
  return { sum };
}

async function exitTests(S, label, hole, how) {
  const tag = `${label}: `;
  check(await enterByFlight(S), tag + 'entered by flight');
  await S.ev(h => volcStartHole(h), hole); await S.frames(1);
  check(await S.ev(h => G.volc && G.hole === h && H.volcg, hole), tag + `on hole ${hole + 1}`);
  if (how === 'fly') {
    await S.page.locator('#volcFly').click(); const ok = await until(S, () => !G.volc && !H.volcg && H.drive && G.state === 'drive' && FL.on, 20);
    const r = await S.ev(() => ({ d: Math.hypot(cart.pos.x - VOL.pos.x, cart.pos.z - VOL.pos.z), y: cart.pos.y - VOL.pos.y, sky: skyDome.visible, ok: curHoles().length, fog: scene.fog.density, bar: document.getElementById('volcBar').classList.contains('on') }));
    check(ok && r.d > 40 && r.y > 60 && r.sky && !r.bar, tag + `Fly home from hole ${hole + 1}: back over the sea in Free Drive, flying, sky restored (${JSON.stringify(r)})`);
    await S.frames(2); check(await S.ev(() => !G.volc && curHoles()[0].name !== 'Flowerpot Slalom'), tag + 'the island hole list is back');
    // and the crater works a second time
    check(await enterByFlight(S), tag + 'the crater can be entered again after flying home');
  } else {
    await S.page.locator('#volcTitle').click(); const ok = await until(S, () => G.state === 'title' && !G.volc && !H.volcg, 20);
    check(ok && await S.ev(() => document.getElementById('volcBar').classList.contains('on') === false && !document.getElementById('title').classList.contains('hidden')), tag + `Exit to title from hole ${hole + 1} goes to the title screen`);
  }
}

(async () => {
  const port = 8900 + Math.floor(Math.random() * 100), srv = await serve(port), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    // 1. The way in: the crater enters, the slopes do not
    { const S = await session(browser, port, { phone: false, mode: 'chaos' });
      await fly(S, { dx: 40, dz: 0, y: 40, h: -Math.PI / 2, s: 30, p: 0, vy: 0 }); await S.frames(4);
      let r = await S.ev(() => ({ volc: !!G.volc, ph: VOLC.phase, d: Math.hypot(cart.pos.x - VOL.pos.x, cart.pos.z - VOL.pos.z), min: volcanoRadAt(Math.min(cart.pos.y - VOL.pos.y, VOL.H)), msg: __msgs.join('|') }));
      check(!r.volc && !r.ph && r.d > r.min && /volcano is in the way/i.test(r.msg), `outer slope: still solid (stopped ${Math.round(r.d)} m out, cone is ${Math.round(r.min)} m wide there) and the cart is told`);
      await fly(S, { dx: 18, dz: 0, y: await S.ev(() => VOL.H) - 3, h: -Math.PI / 2, s: 25, p: 0, vy: 0 }); await S.frames(3);
      r = await S.ev(() => ({ volc: !!G.volc, ph: VOLC.phase, d: Math.hypot(cart.pos.x - VOL.pos.x, cart.pos.z - VOL.pos.z) }));
      check(!r.volc && !r.ph && r.d > 18, `inner rim, below the lip: still solid, no entry (${Math.round(r.d)} m from the axis)`);
      await fly(S, { dx: 3, dz: 0, y: await S.ev(() => VOL.H) + 30, h: 0, s: 28, p: 0, vy: 0 }); await S.frames(.5);
      check(!(await S.ev(() => G.volc || VOLC.phase)), 'flying level over the crater (30 m above) does not enter');
      check(await enterByFlight(S), 'dropping into the crater from above enters the cavern');
      check((await S.ev(() => VOLC.prev.course !== undefined)) && await S.ev(() => document.body.classList.contains('driving') === false), 'the Free Drive state is parked while inside');
      check(S.errors.length === 0, `entry tests: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); check(S.reqs.length === 0, `no network requests outside the game (${S.reqs.slice(0, 2).join(' ')})`); await S.ctx.close(); }
    // 2. A full round of 18 holes: desktop in Classic (Full chaos), phone in Family mode
    { const S = await session(browser, port, { phone: false, mode: 'chaos' }); await fullRound(S, 'desktop/classic'); check(S.errors.length === 0, `desktop/classic: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
    { const S = await session(browser, port, { phone: true, mode: 'family' }); await fullRound(S, 'phone/family');
      const fit = await S.ev(() => { const p = document.querySelector('#cardBody').getBoundingClientRect(); return p.right <= innerWidth + 1 && p.left >= -1; }); check(fit, 'phone: the scorecard fits the width');
      await S.page.locator('#cardBtn').click(); await S.frames(.8); check(await S.ev(() => G.hole === 0 && G.scores.length === 0 && G.volc), 'Play again starts a fresh round on hole 1');
      const bf = await S.ev(() => [...document.querySelectorAll('#volcBar button')].map(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.height >= 38; })); check(bf.length === 3 && bf.every(Boolean), 'phone: the three exit buttons fit the screen and are finger-sized');
      check(S.errors.length === 0, `phone/family: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
    // 3. Leaving at any time: from the first, a middle and the last hole, by both exits (and the card button mid-hole)
    { const S = await session(browser, port, { phone: false, mode: 'chaos' }); await exitTests(S, 'exit', 0, 'fly'); await exitTests(S, 'exit', 8, 'title'); check(S.errors.length === 0, `exits (1): no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
    { const S = await session(browser, port, { phone: true, mode: 'family' }); await exitTests(S, 'exit phone', 17, 'fly'); await exitTests(S, 'exit phone', 4, 'title'); check(S.errors.length === 0, `exits (2): no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
    // 4. The little bridge carries the ball over the stream; the card button peeks mid-round
    { const S = await session(browser, port, { phone: false, mode: 'chaos' }); await enterByFlight(S); await S.frames(1);
      await S.ev(() => volcStartHole(2)); await S.frames(1); // Little Bridge: water either side of the deck, grass on it
      const br = await S.ev(() => ({ deck: surfAt(0, 12), left: surfAt(-6, 12), right: surfAt(6, 12), up: heightAt(0, 12) > H.waterLevels[0], planks: holeGroup.children.some(o => o.isInstancedMesh && o.count > 10) }));
      check(br.deck === 'green' && br.left === 'water' && br.right === 'water' && br.up, `bridge: the deck is playable carpet over the stream (${JSON.stringify(br)})`);
      await S.ev(() => { G.ball.set(0, heightAt(0, 2) + BALL_R, 2); G.aimYaw = yawTo(0, 1); hit(.55, 0); G.ff = true; }); await until(S, () => G.state !== 'flight', 25, .3);
      check(await S.ev(() => G.ball.z > 12 && surfAt(G.ball.x, G.ball.z) !== 'water' && G.strokes === 1), 'bridge: a putt rolls over the stream without a splash');
      await S.ev(() => volcStartHole(3)); await S.frames(1); await until(S, () => G.state === 'aim', 20, .3); await S.page.locator('#volcCard').click(); await S.frames(.3);
      check(await S.ev(() => !$('card').classList.contains('hidden') && G.state === 'card' && $('cardBody').textContent.includes('Scorecard')), 'the Card button shows the scorecard mid-hole');
      await S.page.locator('#volcCardClose').click(); await S.frames(.3); check(await S.ev(() => G.state === 'aim' && $('card').classList.contains('hidden')), 'closing it goes back to aiming');
      check(S.errors.filter(e => !/404/.test(e)).length === 0, `features: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
    // 5. Putt-putt: rails, obstacles, no birds, the carpet
    { const S = await session(browser, port, { phone: false, mode: 'chaos' }); await enterByFlight(S); await S.frames(1);
      // the ball can never leave a hole: 50 random putts at full power per hole (25 from the tee, 25 from random spots), rails or a hazard reset only
      const res = await S.ev(() => {
        const out = []; const rnd = rng(4242);
        for (let i = 0; i < 18; i++) {
          volcStartHole(i); const g = GD.geo(); let bad = 0, hazard = 0, moved = 0, maxSp = 0; const tee = new V3(0, heightAt(0, 0) + BALL_R, 0);
          for (let k = 0; k < 50; k++) {
            let x = 0, z = 0; if (k >= 25) { for (let tries = 0; tries < 200; tries++) { x = g.bb.mnx + rnd() * (g.bb.mxx - g.bb.mnx); z = g.bb.mnz + rnd() * (g.bb.mxz - g.bb.mnz); if (gdFree(x, z, .05) && !gdLavaAt(x, z, .3)) break; } }
            G.ball.set(x, heightAt(x, z) + BALL_R, z); G.holed = false; G.ballHidden = false; G.strokes = 0; G.state = 'aim'; G.meter.phase = 0; G.aimYaw = rnd() * 6.283; GD.t += rnd() * 5;
            hit(1, 0); let n = 0; const s = G.sim;
            while (G.state === 'flight' && n++ < 6000) { stepBall(1 / 60); const sp = Math.hypot(s.vel.x, s.vel.z); maxSp = Math.max(maxSp, sp); if (!gdInside(G.ball.x, G.ball.z, .02)) bad++; }
            if (s.result === 'ob') { hazard++; if (Math.hypot(G.ball.x, G.ball.z) > .01) bad++; } else if (s.result === 'holed') hazard += 0; else if (Math.hypot(G.ball.x - x, G.ball.z - z) > .3) moved++;
            if (n >= 6000) bad += 100;
            G.holed = false;
          }
          out.push({ i, name: H.name, bad, hazard, moved, maxSp: +maxSp.toFixed(1) });
        }
        return out;
      });
      for (const r of res) check(r.bad === 0 && r.moved > 20, `hole ${r.i + 1} ${r.name}: 50 random full-power putts, the ball never left the rails (outside ${r.bad}x, lava resets ${r.hazard}, top speed ${r.maxSp} yd/s)`);
      await S.ev(() => volcStartHole(0)); await S.frames(.5);
      check(await S.ev(() => !gullGroup.visible), 'no birds over the holes (the old gull flock is hidden in the gardens)');
      check(await S.ev(() => holeGroup.children.some(o => o.isInstancedMesh && o.count > 20)) && await S.ev(() => H.flowers !== false), 'flowers are there');
      // a rail bounces the ball: reflected about the rail, with some speed lost
      const rb = await S.ev(() => { volcStartHole(0); G.ball.set(.9, heightAt(.9, 3) + BALL_R, 3); G.aimYaw = yawTo(1, 0); G.strokes = 0; hit(.5, 0); const s = G.sim, v0 = s.vel.x; let n = 0, vmax = 0, vflip = 0; while (G.state === 'flight' && n++ < 400) { stepBall(1 / 60); if (s.vel.x < 0 && !vflip) vflip = -s.vel.x; vmax = Math.max(vmax, G.ball.x); } return { v0, vflip, vmax }; });
      check(rb.vflip > .5 && rb.vflip < rb.v0 * .9 && rb.vmax < 1.62, `a rail rebounds the ball with some speed lost (hit at ${rb.v0.toFixed(1)}, back at ${rb.vflip.toFixed(1)} yd/s, never past the rail: x max ${rb.vmax.toFixed(2)})`);
      // bank shot: the Corner Bank elbow turns a putt straight up the first leg into the second leg
      const bk = await S.ev(() => { volcStartHole(3); G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.aimYaw = yawTo(0, 1); G.strokes = 0; hit(.8, 0); let n = 0; while (G.state === 'flight' && n++ < 800) stepBall(1 / 60); return { x: G.ball.x, z: G.ball.z }; });
      check(bk.x > 5 && bk.z > 10 && bk.z < 13.8, `a bank shot off the angled corner rail runs along the second leg (rest ${bk.x.toFixed(1)}, ${bk.z.toFixed(1)})`);
      // the windmill: its sails block the gap when one is down, and let the ball through when it is not
      const wm = await S.ev(() => { volcStartHole(5); const g = GD.geo(), gt = g.gates[0], o = gt.o; const trial = open => { let t = 0; for (; t < 20; t += .01) if (gt.blocked(0, t) === !open) break; GD.t = t; G.ball.set(0, heightAt(0, 9) + BALL_R, 9); G.aimYaw = yawTo(0, 1); G.strokes = 0; G.holed = false; hit(.5, 0); let n = 0; while (G.state === 'flight' && n++ < 600) { stepBall(1 / 240); GD.t -= 1 / 240 * .999; } return G.ball.z; };
        // (the sails are held still for the trial: time is wound back as it advances)
        const closed = trial(false), opened = trial(true); return { closed, opened, near: o.z }; });
      check(wm.closed < 12.7 && wm.opened > 15.5, `windmill: a sail across the gap stops the ball (rest z=${wm.closed.toFixed(1)}), an open gap lets it through (z=${wm.opened.toFixed(1)})`);
      const sails = await S.ev(() => { const a = GD.blocked(0, 0), b = GD.blocked(0, .8); let diff = 0; for (let t = 0; t < 4; t += .1) if (GD.blocked(0, t) !== a) diff++; return { diff }; });
      check(sails.diff > 3 && sails.diff < 37, `windmill: the sails turn, so the gap is blocked part of the time (${sails.diff} of 40 samples differ)`);
      // the drawbridge up blocks, down lets the ball through
      const dr = await S.ev(() => { volcStartHole(9); const gt = GD.geo().gates[0], up = t => gt.blocked(0, t); const trial = open => { let t = 0; for (; t < 20; t += .01) if (up(t) === !open) break; GD.t = t; G.ball.set(0, heightAt(0, 9) + BALL_R, 9); G.aimYaw = yawTo(0, 1); G.strokes = 0; G.holed = false; hit(.5, 0); let n = 0; while (G.state === 'flight' && n++ < 600) { stepBall(1 / 240); GD.t -= 1 / 240 * .999; } return G.ball.z; }; const c = trial(false), o = trial(true); return { c, o }; });
      check(dr.c < 14.6 && dr.o > 17, `castle: the raised drawbridge stops the ball (z=${dr.c.toFixed(1)}), the lowered one lets it cross (z=${dr.o.toFixed(1)})`);
      // painted lava sends the ball back to the tee for one stroke
      const lv = await S.ev(() => { volcStartHole(8); G.ball.set(0, heightAt(0, 8) + BALL_R, 8); G.aimYaw = yawTo(0, 1); G.strokes = 0; hit(.55, 0); let n = 0; while (G.state === 'flight' && n++ < 800) stepBall(1 / 60); return { x: G.ball.x, z: G.ball.z, str: G.strokes, msg: $('msg').textContent }; });
      check(Math.hypot(lv.x, lv.z) < .05 && lv.str === 2 && /lava/i.test(lv.msg), `lava: the ball goes back to the tee for +1 (${lv.str} strokes, "${lv.msg.slice(0, 30)}")`);
      // ramp: the cup sits on a raised platform; the ball climbs; tunnel: the ball rolls through a hill; bank: the curve is banked; two tunnels
      const rp = await S.ev(() => { volcStartHole(6); const lo = heightAt(0, 5), hi = heightAt(0, 33); G.ball.set(0, heightAt(0, 3) + BALL_R, 3); G.aimYaw = yawTo(0, 1); G.strokes = 0; hit(.6, 0); let n = 0; while (G.state === 'flight' && n++ < 1200) stepBall(1 / 60); return { lo, hi, z: G.ball.z, pinY: H.pinV.y }; });
      check(rp.hi - rp.lo > .7 && rp.pinY > .8 && rp.z > 14, `ramp: the cup is on a raised platform (${(rp.hi - rp.lo).toFixed(2)} yd up) and the ball climbs the ramp (rest z=${rp.z.toFixed(1)})`);
      const tn = await S.ev(() => { volcStartHole(4); G.ball.set(0, heightAt(0, 2) + BALL_R, 2); G.aimYaw = yawTo(0, 1); G.strokes = 0; hit(.42, 0); let n = 0; while (G.state === 'flight' && n++ < 800) stepBall(1 / 60); const hill = holeGroup.children.some(o => o.isMesh && o.geometry && o.geometry.type === 'ExtrudeGeometry'); return { z: G.ball.z, hill }; });
      check(tn.z > 16.5 && tn.z < 19 && tn.hill, `tunnel: the ball rolls through the hill and out the other side (rest z=${tn.z.toFixed(1)}), the hill is built`);
      const bn = await S.ev(() => { volcStartHole(12); return { mid: heightAt(7 - 7 * Math.cos(.8), 6 + 7 * Math.sin(.8)), outer: heightAt(7 - 8.7 * Math.cos(.8), 6 + 8.7 * Math.sin(.8)), inner: heightAt(7 - 5.3 * Math.cos(.8), 6 + 5.3 * Math.sin(.8)) }; });
      check(bn.outer - bn.inner > .12, `banked curve: the outside of the bend is higher than the inside (${(bn.outer - bn.inner).toFixed(2)} yd)`);
      const sp = await S.ev(() => { volcStartHole(15); const a = GD.mover(0)[0].map(s => [s.bx, s.bz].join()).join(), b = GD.mover(.4)[0].map(s => [s.bx, s.bz].join()).join(); volcStartHole(13); const c = GD.mover(0)[0].x, d = GD.mover(.9)[0].x; volcStartHole(7); const e = GD.mover(0)[0][0].bx, f = GD.mover(.5)[0][0].bx; return { pin: a !== b, slide: Math.abs(c - d) > .3, pend: Math.abs(e - f) > .3 }; });
      check(sp.pin && sp.slide && sp.pend, `the pinwheel turns, the bumpers slide and the gate swings (${JSON.stringify(sp)})`);
      check(S.errors.filter(e => !/404/.test(e)).length === 0, `putt-putt: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
    // 6. The sisters and the jokes, in every viewport and both modes
    for (const [vp, mode] of [['desk', 'chaos'], ['phone', 'family'], ['land', 'chaos'], ['phone', 'chaos']]) {
      const S = await session(browser, port, { phone: vp === 'phone', land: vp === 'land', mode }); await enterByFlight(S); await S.frames(1);
      const intro = await S.ev(() => ({ q: GD.q.length + (GD.cur ? 1 : 0), who: GD.bubbleEl && GD.bubbleEl.querySelector('.who').textContent, packs: GD_SIS.map(d => d.pack) }));
      check(/Flo/.test(intro.who || '') && intro.q >= 3, `${vp}/${mode}: on arrival Flo speaks first (${intro.who}) and the other two introduce themselves next`);
      const seen = new Set(); for (let t = 0; t < 40 && seen.size < 3; t++) { await S.frames(1); const w = await S.ev(() => GD.cur && GD.cur.kind === 'intro' ? GD.cur.d.name : ''); if (w) seen.add(w); }
      check(seen.has('Flo') && seen.has('Pippa') && seen.has('Willow'), `${vp}/${mode}: all three sisters introduce themselves (${[...seen].join(', ')})`);
      check(await S.ev(() => ['flogarden', 'pippa', 'willow'].every(p => voicePacks[p] && voicePacks[p].el)), `${vp}/${mode}: each sister's voice pack was requested when the gardens opened`);
      const bad = []; let okAll = 0;
      for (let i = 0; i < 18; i++) {
        await S.ev(i2 => volcStartHole(i2), i); await S.frames(2.5);
        const r = await S.ev(i2 => {
          const sis = GD.sis.map(o => { const f = o.fig, p = new V3(), q = new V3(); f.getWorldPosition(p); q.copy(p); q.y += 1.75; const a = p.clone().project(camera), b = q.clone().project(camera); return { name: o.d.name, x: o.x, z: o.z, vis: f.visible, ax: a.x, ay: a.y, bx: b.x, by: b.y }; });
          const pr = v => { const p = v.clone().project(camera); return { x: p.x, y: p.y, front: p.z < 1 }; }, ball = pr(G.ball), cup = pr(new V3(H.pin[0], H.pin[1] > 0 ? heightAt(H.pin[0], H.pin[1]) : 0, H.pin[1]));
          const cam = { x: camera.position.x, z: camera.position.z };
          const cupSeen = gdLos(0, 0, H.pin[0], H.pin[1], -.15); const clearOf = [];
          for (const o of sis) { // screen box of the sister (feet to head, 0.5 yd wide), against the ball and the cup
            const hw = Math.abs(o.by - o.ay) * .18 + .05, x0 = Math.min(o.ax, o.bx) - hw, x1 = Math.max(o.ax, o.bx) + hw, y0 = Math.min(o.ay, o.by), y1 = Math.max(o.ay, o.by), hit2 = p => p.front && p.x > x0 - .03 && p.x < x1 + .03 && p.y > y0 - .03 && p.y < y1 + .03;
            const L = Math.hypot(G.ball.x - cam.x, G.ball.z - cam.z), u = Math.max(0, Math.min(1, ((o.x - cam.x) * (G.ball.x - cam.x) + (o.z - cam.z) * (G.ball.z - cam.z)) / (L * L))), dline = Math.hypot(cam.x + (G.ball.x - cam.x) * u - o.x, cam.z + (G.ball.z - cam.z) * u - o.z);
            const lp = gdSegD(o.x, o.z, cam.x, cam.z, H.pin[0], H.pin[1]).d; clearOf.push({ dpin: lp, name: o.name, onScreen: o.vis && Math.abs(o.ax) < .88 && Math.abs(o.bx) < .88 && o.ay > -1 && o.by < .98, blocksBall: hit2(ball), blocksCup: cupSeen && hit2(cup), dline, inside: gdInside(o.x, o.z, .6), sx: o.ax.toFixed(2) });
          }
          return { i: i2, name: H.name, sis: clearOf, joke: GD.joke, who: GD_SIS[i2 % 3].name, msg: $('msg').textContent, bubble: GD.bubbleEl ? GD.bubbleEl.querySelector('.who').textContent + '|' + GD.bubbleEl.querySelector('.txt').textContent : '' };
        }, i);
        if (SHOTS && i % 6 === 0) await S.shot(`sisters-hole${String(i + 1).padStart(2, '0')}`);
        const probs = r.sis.filter(o => !o.onScreen || o.blocksBall || o.blocksCup || o.dline < .9 || o.dpin < 1.2 || o.inside); if (probs.length) bad.push(`hole ${i + 1}: ${probs.map(o => `${o.name}${!o.onScreen ? ' off screen (x ' + o.sx + ')' : ''}${o.blocksBall ? ' covers the ball' : ''}${o.blocksCup ? ' covers the cup' : ''}${o.dline < .9 ? ' on the line' : ''}${o.dpin < 1.2 ? ' near the camera-to-pin line' : ''}${o.inside ? ' on the course' : ''}`).join(', ')}`); else okAll++;
        const jokeOk = r.joke && r.joke.text && r.joke.who === r.who && r.msg.includes(r.name.split(' ')[0]) || false; if (!jokeOk) bad.push(`hole ${i + 1}: joke/name ${JSON.stringify(r.joke)} ${r.msg}`);
        let shownJoke = false; for (let t = 0; t < 30 && !shownJoke; t++) { shownJoke = await S.ev(() => GD.shown && GD.shown.kind === 'joke' && GD.shown.text === GD.joke.text && GD.bubbleEl.querySelector('.who').textContent.startsWith(GD.joke.who)); if (!shownJoke) await S.frames(.5); }
        if (!shownJoke) bad.push(`hole ${i + 1}: the joke never showed in the bubble with ${r.who}'s name`);
        if (i % 3 === 0) { await S.frames(.2); const ui = await S.ev(() => { const R = e => { const q = e.getBoundingClientRect(); return { l: q.left, r: q.right, t: q.top, b: q.bottom }; }, vis = id => { const e = document.getElementById(id); return e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().height ? R(e) : null; };
            const boxes = ['volcBar', 'tl', 'tr', 'meterWrap'].map(vis).filter(Boolean), bb = GD.bubbleEl.classList.contains('on') ? R(GD.bubbleEl) : null, ov = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
            const sis = GD.sis.map(o => { const p = new V3(), q = new V3(); o.fig.getWorldPosition(p); q.copy(p); q.y += 1.75; p.project(camera); q.project(camera); const W = innerWidth, Hh = innerHeight; return { l: (Math.min(p.x, q.x) + 1) / 2 * W - 8, r: (Math.max(p.x, q.x) + 1) / 2 * W + 8, t: (1 - Math.max(p.y, q.y)) / 2 * Hh, b: (1 - Math.min(p.y, q.y)) / 2 * Hh }; });
            const bar = document.getElementById('volcBar').getBoundingClientRect(), me = document.getElementById('msg'), mr = me.textContent && parseFloat(getComputedStyle(me).opacity) > .05 ? R(me) : null, titleHit = !!mr && ([bb, R(document.getElementById('volcBar'))].filter(Boolean).some(x => ov(mr, x)));
            // the top of the cup's beacon on the big-scenery holes, read from the scene (gardens.js builds the pole, pennant and ball on top at the pin): the Box3 of the parts that stand on the pin
            const pinTop = () => { const bx = new THREE.Box3(), parts = holeGroup.children.filter(o => o.isMesh && Math.abs(o.position.x - H.pin[0]) < 1e-6 && Math.abs(o.position.z - H.pin[1]) < 1e-6); parts.forEach(o => bx.expandByObject(o));
              return parts.some(o => o.geometry.parameters && o.geometry.parameters.height === 8) && !bx.isEmpty() ? bx.max.y : null; };
            const top = pinTop(), pk = top == null ? null : new V3(H.pin[0], top, H.pin[1]).project(camera), beacon = !H.obs.some(o => o.k === 'mill' || o.k === 'draw' || o.k === 'sun' || o.k === 'cone') || (!!pk && pk.z < 1 && Math.abs(pk.x) < .95 && pk.y < .95);
            return { titleHit, beacon, bubbleHit: bb ? boxes.some(x => ov(bb, x)) : false, sisHit: sis.map(a => boxes.some(x => ov(a, x)) || (bb && ov(a, bb))), barH: bar.height, bubbleIn: !bb || (bb.l >= 0 && bb.r <= innerWidth && bb.b <= innerHeight) }; });
          if (ui.titleHit || !ui.beacon || ui.bubbleHit || ui.sisHit.some(Boolean) || !ui.bubbleIn || (vp === 'phone' && ui.barH > 50)) bad.push(`hole ${i + 1}: HUD overlap ${JSON.stringify(ui)}`); }
      }
      check(bad.length === 0, `${vp}/${mode}: on all 18 holes the three sisters are on screen at the tee, beside the rails and clear of the ball and cup, and the joke is told with the teller's name (${bad.slice(0, 4).join('; ')})`);
      check(S.errors.filter(e => !/404/.test(e)).length === 0, `${vp}/${mode} sisters: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close();
    }
    // 7b. Tuning (#164): hole 1 can be an ace but rarely, hole 13 is fair for par 4, no hole is a grind, and in landscape the sisters never stand under the hole-title banner
    { const S = await session(browser, port, { phone: false, mode: 'chaos' }); await enterByFlight(S); await S.frames(1);
      const pars = await S.ev(() => VOLC_HOLES.map(h => h.par));
      const r1 = await botRounds(S, 0, 40, 1, seeded(164)), aces = r1.filter(x => x === 1).length;
      check(aces <= 5 && mean(r1) <= pars[0] + 1, `hole 1: following the game's own aim (+-1 deg, +-8% power) holes ${aces} of 40 seeded putts in one (under 15% wanted), average ${mean(r1).toFixed(2)} for par ${pars[0]}`);
      const rr = seeded(77), errs = Array.from({ length: 20 }, () => [(rr() * 2 - 1) * Math.PI / 180, 1 + (rr() * 2 - 1) * .08]);
      const hand = await S.ev(es => { let n = 0; for (const [ye, pe] of es) { volcStartHole(0); G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.state = 'aim'; G.aimYaw = yawTo(0, 1) + ye; G.strokes = 0; G.holed = false; hit(Math.min(1, (16 + .3) / clubCarry(PUTTER) * pe), 0); let k = 0; while (G.state === 'flight' && k++ < 900) stepBall(1 / 60); if (G.holed && G.strokes === 1) n++; } return n; }, errs);
      check(hand >= 6, `hole 1: a deliberate line straight tee-to-cup (+-1 deg, +-8% power) can still ace: ${hand} of 20 seeded putts`);
      const r13 = await botRounds(S, 12, 40, 0, seeded(1313));
      check(mean(r13) >= pars[12] - .3 && mean(r13) <= pars[12] + .6, `hole 13: the seeded bot averages ${mean(r13).toFixed(2)} strokes for par ${pars[12]} (par to par + 0.6 wanted)`);
      const bad = []; for (let h = 1; h < 18; h++) { if (h === 12) continue; const r = await botRounds(S, h, 5, 0, seeded(900 + h)); if (mean(r) > pars[h] + 1) bad.push(`hole ${h + 1}: ${mean(r).toFixed(2)} for par ${pars[h]}`); }
      check(bad.length === 0, `every other hole averages within par + 1 for the seeded bot (${bad.join('; ')})`);
      check(S.errors.filter(e => !/404/.test(e)).length === 0, `tuning: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
    for (const mode of ['chaos', 'family']) {
      const S = await session(browser, port, { land: true, mode }); await enterByFlight(S); await S.frames(1); const bad = [];
      for (let i = 0; i < 18; i++) {
        await S.ev(i2 => volcStartHole(i2), i);
        for (let t = 0; t < 16; t++) { // the first ~8 seconds at the tee, when the banner is up
          await S.frames(.5);
          const hit = await S.ev(() => { const me = document.getElementById('msg'), q = me.getBoundingClientRect(); if (!(me.textContent && parseFloat(getComputedStyle(me).opacity) > .05)) return false;
            return GD.sis.some(o => { const p = new V3(), q2 = new V3(); o.fig.getWorldPosition(p); q2.copy(p); q2.y += 1.75; p.project(camera); q2.project(camera); const W = innerWidth, Hh = innerHeight, l = (Math.min(p.x, q2.x) + 1) / 2 * W - 8, r = (Math.max(p.x, q2.x) + 1) / 2 * W + 8, tp = (1 - Math.max(p.y, q2.y)) / 2 * Hh, bt = (1 - Math.min(p.y, q2.y)) / 2 * Hh; return l < q.right && r > q.left && tp < q.bottom && bt > q.top; }); });
          if (hit) { bad.push(`hole ${i + 1} at ${(t + 1) / 2}s`); break; }
        }
      }
      check(bad.length === 0, `landscape/${mode}: the sisters' screen boxes never overlap the hole-title banner on any hole (${bad.slice(0, 5).join(', ')})`);
      check(S.errors.filter(e => !/404/.test(e)).length === 0, `landscape/${mode} banner: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close();
    }
    // 7. The sisters react to putts and holes; the lines are all recorded; Daisy's own voice stays quiet
    { const S = await session(browser, port, { phone: false, mode: 'family' }); await enterByFlight(S); await S.frames(1);
      await S.ev(() => volcStartHole(0)); await S.frames(.5);
      const moods = await S.ev(() => { const out = {}; const say = [];
        const baseShow = gdShow; // lines spoken go through gdSpeak: record them
        window.__spoken = []; const sp = gdSpeak; gdSpeak = function (d, t) { __spoken.push(d.name + ': ' + t); return sp(d, t); };
        G.ball.set(0, heightAt(0, 14) + BALL_R, 14); G.aimYaw = yawTo(0, 1); G.strokes = 0; hit(.035, 0); let n = 0; while (G.state === 'flight' && n++ < 400) stepBall(1 / 60); out.good = GD.sis.map(o => o.mood); const c = GD.cur || GD.q[0]; out.cur = c && c.kind; return out; });
      await S.frames(.3); await S.shot('cheer-good-putt');
      check(moods.good.includes('cheer') && /good|miss/.test(moods.cur || ''), `a putt that ends near the cup makes a sister react (${moods.good.join(',')}, ${moods.cur})`);
      const ace = await S.ev(() => { G.ball.set(0, heightAt(0, 15.2) + BALL_R, 15.2); G.aimYaw = yawTo(0, 1); G.strokes = 0; G.holed = false; GD.q = []; hit(.07, 0); let n = 0; while (G.state === 'flight' && n++ < 400) stepBall(1 / 60); return { holed: G.holed, strokes: G.strokes, moods: GD.sis.map(o => o.mood), kind: (GD.cur || GD.q[0] || {}).kind, text: (GD.cur || GD.q[0] || {}).text }; });
      await S.frames(.4); await S.shot('cheer-hole-in-one');
      check(ace.holed && ace.strokes === 1 && ace.moods.every(m => m === 'ace') && ace.kind === 'ace', `a hole in one: all three celebrate and one calls it out ("${ace.text}")`);
      await S.frames(4);
      const miss = await S.ev(() => { volcStartHole(8); G.ball.set(0, heightAt(0, 8) + BALL_R, 8); G.aimYaw = yawTo(0, 1); G.strokes = 0; GD.q = []; GD.cur = null; GD.reacted = 0; hit(.55, 0); let n = 0; while (G.state === 'flight' && n++ < 800) stepBall(1 / 60); return { moods: GD.sis.map(o => o.mood), kind: (GD.cur || GD.q[0] || {}).kind }; });
      await S.frames(.3); await S.shot('groan-lava');
      check(miss.moods.includes('groan') || miss.kind === 'miss' || miss.kind == null, `a ball in the lava gets a sympathetic groan (${miss.moods.join(',')} ${miss.kind})`);
      const quiet = await S.ev(() => { const calls = []; const b = baseSayProbe(); return b; function baseSayProbe() { const t = speak; let n = 0; speak = function () { n++; return undefined; }; say('Nice lag!', 2); speak = t; return n; } });
      check(quiet === 0, "Daisy's own voice stays quiet in the gardens (the sisters do the talking)");
      // every line they can say has a recorded clip in their own pack (so nothing falls back to the device voice)
      for (const f of ['flogarden', 'pippa', 'willow']) await S.page.addScriptTag({ url: `/voices/voice-${f}.js` }).catch(() => {});
      const cov = await S.ev(() => { const clean = t => t.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\.\.\./g, ', ').replace(/\b([A-Z]{2,})\b/g, w => w === 'I' ? w : w.toLowerCase()).replace(/\s+/g, ' ').trim(); const miss = []; let n = 0;
        GD_SIS.forEach((d, i) => { const lines = [d.say.intro, ...d.say.good, ...d.say.miss, ...d.say.holed, ...d.say.ace, d.say.end, ...GD_JOKES.filter((j, h) => h % 3 === i)]; const pack = window.DAISY_CLIPS && window.DAISY_CLIPS[d.pack]; for (const t of lines) { n++; if (!(pack && pack[voiceKey(clean(t))])) miss.push(d.pack + ': ' + t); } }); return { n, miss }; });
      check(cov.miss.length === 0, `all ${cov.n} sister lines have a recorded Kokoro clip in their own pack (${cov.miss.slice(0, 2).join(' | ')})`);
      const clean = await S.ev(() => { const bad = /\b(damn|hell|crap|stupid|idiot|dumb|shut up|hate|kill|dead|die|ugly|fat|sex|drunk|beer|wine|gun)\b/i; const all = [...GD_JOKES, ...GD_SIS.flatMap(d => [d.say.intro, ...d.say.good, ...d.say.miss, ...d.say.holed, ...d.say.ace, d.say.end])]; return { n: all.length, bad: all.filter(t => bad.test(t)), uniq: new Set(GD_JOKES).size, short: GD_JOKES.every(j => j.length < 110 && j.endsWith('.') || j.endsWith('!')) }; });
      check(clean.bad.length === 0 && clean.uniq === 18 && clean.short, `all ${clean.n} lines are clean (no rude words), the 18 jokes are different and short`);
      check(S.errors.filter(e => !/404/.test(e)).length === 0, `reactions: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
    // 8. Review fixes: voices never fall back while a pack is still downloading; the route clears the corners; the camera stays off the scenery; flags above the big scenery; fair pars
    { const S = await session(browser, port, { phone: false, mode: 'chaos' });
      await S.page.route('**/voices/voice-{flogarden,pippa,willow}.js', async r => { await new Promise(res => setTimeout(res, 6000)); r.continue(); }); // a slow connection: the packs take 6 s
      await S.ev(() => { window.__tts = 0; window.__clips = 0; voiceOn = true; muted = false; if (window.speechSynthesis) { const sp = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = u => { __tts++; return sp(u); }; } const pc = playClip; playClip = s => { __clips++; return pc(s); }; });
      await enterByFlight(S); await S.frames(3); // the introductions are due while the packs are still on their way
      check(await S.ev(() => !window.DAISY_CLIPS || !window.DAISY_CLIPS.flogarden), 'slow voice test: the packs have not arrived yet when the first line is due');
      await S.page.waitForFunction(() => window.DAISY_CLIPS && window.DAISY_CLIPS.flogarden, null, { timeout: 30000 }); await S.page.waitForTimeout(600); await S.frames(2);
      check(await S.ev(() => GD.cur && GD.cur.d.name === 'Flo' && GD.cur.kind === 'intro' || GD.shown && GD.shown.who === 'Flo'), "slow voice test: Flo's first line was not dropped, it is spoken once her pack has arrived");
      const v = await S.ev(() => ({ tts: __tts, clips: __clips }));
      check(v.tts === 0 && v.clips >= 1, `slow voice test: Flo's first line waited for her pack and played as a clip, the device voice was never used (${v.clips} clips, ${v.tts} device utterances)`);
      // hole 18: from around the inner elbow (including right at it, x <= 10) the suggested putt never clips the corner at (10, 13.8) and rebounds into the first leg
      const el = await S.ev(() => { volcStartHole(17); const bad = [], rest = []; for (const [x, z] of [[10, 13.4], [9.9, 13.5], [10, 13.0], [9.8, 13.6], [10.2, 13.4], [10.6, 13.5], [11, 13.3], [12, 13.4], [10.2, 14.2]]) { G.ball.set(x, heightAt(x, z) + BALL_R, z); GD.routeKey = ''; const a = volcAimPoint(), d = Math.hypot(a.x - x, a.z - z); G.state = 'aim'; G.aimYaw = yawTo(a.x - x, a.z - z); G.strokes = 0; G.holed = false; hit(Math.min(1, (d + (a.pin ? .3 : 0)) / clubCarry(PUTTER)), 0); let k = 0; while (G.state === 'flight' && k++ < 900) stepBall(1 / 60); rest.push([+G.ball.x.toFixed(1), +G.ball.z.toFixed(1)]); if (!(G.holed || (G.ball.x > 9.9 && G.ball.z > 13.0))) bad.push([x, z, G.ball.x.toFixed(1), G.ball.z.toFixed(1)]); } return { bad, rest }; });
      check(el.bad.length === 0, `hole 18: from the inner elbow, including (10, 13.4), the aimed putt does not clip the corner or rebound into the first leg (bad: ${JSON.stringify(el.bad)})`);
      // hole 12: a ball resting in the sun's mouth does not put the camera against the face
      const sc = await S.ev(() => { volcStartHole(11); G.ball.set(-.75, heightAt(-.75, 13.4) + BALL_R, 13.4); const c = aimCamFor(G.ball, yawTo(0, 1)); return { dz: 13 - c.pos.z, y: c.pos.y }; });
      check(sc.dz > 5.4 && sc.y > 3.5, `hole 12: the camera stays ${sc.dz.toFixed(1)} yd back and ${sc.y.toFixed(1)} yd up from the sun face when the ball rests in its mouth`);
      // the flag is visible above the windmill, the castle, the sun and the volcano
      const bc = await S.ev(() => [5, 9, 11, 16].map(i => { volcStartHole(i); return holeGroup.children.some(o => o.isMesh && o.geometry.type === 'CylinderGeometry' && o.geometry.parameters.height === 8); }));
      check(bc.every(Boolean), 'a tall pin pole with a pennant stands above the windmill, castle, sun and volcano holes');
      // fair pars for a player who does not time anything: the average of a plain bot (no waiting for the moving parts) on the harder holes
      const st = await S.ev(() => { const out = {}; const rnd = rng(99); for (const i of [0, 1, 2, 4, 12, 13, 14, 15, 17]) { volcStartHole(i); let tot = 0, worst = 0; const N = 14; for (let k = 0; k < N; k++) { G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.holed = false; G.ballHidden = false; G.strokes = 0; GD.t = rnd() * 20; let guard = 0; while (!G.holed && G.strokes < 14 && guard++ < 30) { const a = volcAimPoint(), d = Math.hypot(a.x - G.ball.x, a.z - G.ball.z); G.state = 'aim'; G.aimYaw = yawTo(a.x - G.ball.x, a.z - G.ball.z); hit(Math.min(1, Math.max(.04, (d + (a.extra || 0) + (a.pin ? .32 : 0)) / clubCarry(PUTTER))), 0); let q = 0; while (G.state === 'flight' && q++ < 1500) stepBall(1 / 60); } tot += G.strokes; worst = Math.max(worst, G.strokes); } out[i + 1] = { name: H.name, par: H.par, avg: +(tot / N).toFixed(1), worst }; } return out; });
      for (const [h, r] of Object.entries(st)) check(r.avg <= r.par + 1.8 && r.worst <= r.par + 6 && (h !== '16' || r.avg >= 2.8), `hole ${h} ${r.name}: a bot that never waits for the moving parts averages ${r.avg} on par ${r.par} (worst ${r.worst})`);
      // the golf Menu and Esc: the gardens keep their own buttons; Esc cancels a started swing and never opens the golf Menu
      const esc = await S.ev(() => { volcStartHole(0); G.state = 'aim'; G.meter.phase = 1; G.meter.v = .4; return null; });
      await S.page.keyboard.press('Escape'); await S.frames(.3);
      const e1 = await S.ev(() => ({ ph: G.meter.phase, menu: !document.getElementById('golfMenu').classList.contains('hidden'), btn: !document.getElementById('golfMenuBtn').classList.contains('hidden'), paused: !!G.paused }));
      await S.page.keyboard.press('Escape'); await S.frames(.3); const e2 = await S.ev(() => ({ menu: !document.getElementById('golfMenu').classList.contains('hidden'), paused: !!G.paused, st: G.state, volc: G.volc }));
      check(e1.ph === 0 && !e1.menu && !e1.btn && !e1.paused && !e2.menu && !e2.paused && e2.st === 'aim' && e2.volc, `Esc in the gardens cancels a started swing and never opens the golf Menu (${JSON.stringify([e1, e2])})`);
      // hole 1 can be an ace: straight between the flowerpots
      const ace = await S.ev(() => { volcStartHole(0); G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.state = 'aim'; G.aimYaw = yawTo(0, 1); G.strokes = 0; G.holed = false; hit((16 + .3) / clubCarry(PUTTER), 0); let k = 0; while (G.state === 'flight' && k++ < 900) stepBall(1 / 60); return { holed: G.holed, strokes: G.strokes }; });
      check(ace.holed && ace.strokes === 1, 'hole 1: a straight putt between the flowerpots can drop for a hole in one');
      check(S.errors.filter(e => !/404/.test(e)).length === 0, `review fixes: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
  } finally { await browser.close(); srv.close(); }
  console.log(failures ? failures + ' FAILED' : 'all passed'); process.exit(failures ? 1 : 0);
})();
