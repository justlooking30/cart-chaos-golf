// Volcano putting course (issue #120): fly down into the crater of the secret island's volcano and play 18 putting holes in a lava cavern.
//   node tests/volcano_putting.test.js          (SHOTS=1 also writes screenshots to docs/shots/volcano/)
// Checks: flying into the crater enters the course, the outer slope still blocks, every one of the 18 holes can be holed with scripted putts (real physics),
// the scorecard totals and the best-score key are right, Fly home / Exit to title work from any hole, Family and Classic both work, no JS errors on phone and desktop.
// Frames are pumped by hand at a fixed frame time (like tests/secret_island.js), so game time runs faster than the clock.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOTS = !!process.env.SHOTS, SHOT_DIR = path.join(ROOT, 'docs/shots/volcano');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg' };
const serve = port => new Promise(res => { const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(port, () => res(s)); });
let failures = 0; const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures++; };

async function session(browser, port, { phone, mode, dt = 1 / 20 }) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } });
  await ctx.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode); // 'chaos' = Classic, 'family' = Family
  const page = await ctx.newPage(); page.setDefaultTimeout(180000); const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/GPU stall|WebGL|favicon/i.test(m.text())) errors.push(m.text()); });
  const reqs = []; page.on('request', r => { const u = r.url(); if (!u.startsWith(`http://localhost:${port}`) && !u.startsWith('data:') && !u.startsWith('blob:')) reqs.push(u); });
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
  await page.locator('#driveBtn').click(); await page.waitForFunction(() => G.state === 'drive');
  await page.evaluate(dt => { window.__realRender = __golf.renderer.render.bind(__golf.renderer); __golf.renderer.render = () => {}; window.__q = []; window.requestAnimationFrame = cb => { __q.push(cb); return 0; }; clock.getDelta = function () { this.elapsedTime += dt; return dt; }; }, dt);
  const frames = s => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, Math.max(1, Math.round(s / dt)));
  const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOT_DIR, { recursive: true }); await page.evaluate(() => { __golf.renderer.render = window.__realRender; __q.splice(0).forEach(cb => cb()); __q.splice(0).forEach(cb => cb()); });
    await page.screenshot({ path: path.join(SHOT_DIR, name + (phone ? '-phone' : '-desktop') + '-' + mode + '.png') }); await page.evaluate(() => { __golf.renderer.render = () => {}; }); };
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

async function fullRound(S, label) {
  const tag = label + ': ';
  check(await enterByFlight(S), tag + 'flying down into the crater enters the course');
  await S.frames(.5);
  const st = await S.ev(() => ({ name: H.name, par: H.par, volc: !!H.volcg, club: CLUBS[G.club].name, n: VOLC_HOLES.length, pars: VOLC_HOLES.map(h => h.par), course: G.course, cur: curHoles().length, fl: FL.on, sky: skyDome.visible, bar: document.getElementById('volcBar').classList.contains('on') }));
  check(st.volc && st.name === 'Sunny Welcome' && st.n === 18 && st.cur === 18 && st.club === 'Putter', tag + `hole 1 is Sunny Welcome, 18 holes, putter only (${JSON.stringify(st)})`);
  check(st.pars.every(p => p === 2 || p === 3) && new Set(await S.ev(() => VOLC_HOLES.map(h => h.name))).size === 18, tag + 'all 18 holes are par 2 or 3 and have their own name');
  { const w = await S.ev(() => { const d = document.getElementById('drinkBtn'), c = document.querySelector('#tr, #hudRight, .card#tr'); return { wind: H.wind.mph, ax: windAccel().length(), row: document.getElementById('windMph').textContent, drink: getComputedStyle(d).display }; });
    check(w.wind <= 4 && w.drink === 'none', label + `: calm weather (a ${w.row} mph breeze at most) and the drink button is hidden (${w.drink})`); }
  check(!st.fl && st.sky && st.bar, tag + 'wings folded, the open sky is there, the Exit buttons are showing');
  const names = [], total = { strokes: 0, par: 0 };
  for (let i = 0; i < 18; i++) {
    await S.frames(1.2); if (SHOT_HOLES.has(i)) await S.shot(`hole${String(i + 1).padStart(2, '0')}`);
    const hn = await S.ev(() => ({ i: G.hole, name: H.name, par: H.par, surf: surfAt(0, 0), pinSurf: surfAt(H.pin[0], H.pin[1]), pinY: H.pinV.y, grass: !!H.idMap, lights: sun.intensity > 2, weather: H.wind.mph })); names.push(hn.name);
    const r = await playHole(S, i);
    check(r.ok && hn.i === i && hn.surf === 'green' && hn.pinSurf === 'green' && hn.grass && hn.lights && hn.weather <= 4, tag + `hole ${i + 1} ${hn.name} (par ${hn.par}) holed out in ${r.strokes}`);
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
    await S.frames(2); check(await S.ev(() => !G.volc && curHoles()[0].name !== 'Sunny Welcome'), tag + 'the island hole list is back');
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
    // 4. Water is a penalty with a drop; the little bridge carries the ball; the windmill bounces it; the card button peeks mid-round; tier and birds are there
    { const S = await session(browser, port, { phone: false, mode: 'chaos' }); await enterByFlight(S); await S.frames(1);
      await S.ev(() => volcStartHole(7)); await S.frames(1); // Pond Peek: pond at (-13, 22)
      await S.ev(() => { G.ball.set(-4, heightAt(-4, 22) + BALL_R, 22); G.aimYaw = yawTo(-9, 0); hit(.5, 0); G.ff = true; }); await until(S, () => G.state !== 'flight', 20, .3); await S.frames(.5);
      const wt = await S.ev(() => ({ str: G.strokes, sf: surfAt(G.ball.x, G.ball.z), m: $('msg').textContent, x: G.ball.x }));
      check(wt.str === 2 && wt.sf !== 'water' && /splash|water/i.test(wt.m), `water: +1 penalty and a drop (${wt.str} strokes, "${wt.m.slice(0, 40)}")`);
      await until(S, () => G.state === 'aim', 20, .3); await S.page.locator('#volcCard').click(); await S.frames(.3);
      check(await S.ev(() => !$('card').classList.contains('hidden') && G.state === 'card' && $('cardBody').textContent.includes('Scorecard')), 'the Card button shows the scorecard mid-hole');
      await S.page.locator('#volcCardClose').click(); await S.frames(.3); check(await S.ev(() => G.state === 'aim' && $('card').classList.contains('hidden')), 'closing it goes back to aiming');
      await S.ev(() => volcStartHole(2)); await S.frames(1); // Little Bridge: water either side of the deck, grass on it
      const br = await S.ev(() => ({ deck: surfAt(0, 15), left: surfAt(-6, 15), right: surfAt(6, 15), up: heightAt(0, 15) > H.waterLevels[0], planks: holeGroup.children.some(o => o.isInstancedMesh && o.count > 10) }));
      check(br.deck === 'green' && br.left === 'water' && br.right === 'water' && br.up, `bridge: the deck is playable grass over the stream (${JSON.stringify(br)})`);
      await S.ev(() => volcStartHole(5)); await S.frames(1); // Windmill Green: a putt at the base bounces back
      const wm = await S.ev(() => { G.ball.set(1.2, heightAt(1.2, 14) + BALL_R, 14); G.aimYaw = yawTo(0, 6); hit(.35, 0); G.ff = false; return VOLC.mills.length; });
      await until(S, () => G.state !== 'flight', 20, .2); const b2 = await S.ev(() => ({ z: G.ball.z })); check(wm === 1 && b2.z < 18.9, `a windmill bounces the ball (rest z=${b2.z.toFixed(2)})`);
      await S.frames(1); const sa = await S.ev(() => VOLC.mills[0] ? VOLC.mills[0].rotation.z : 0); await S.frames(1); const sb = await S.ev(() => VOLC.mills[0].rotation.z); check(Math.abs(sb - sa) > .1, 'the windmill sails turn');
      await S.ev(() => volcStartHole(6)); await S.frames(1); const ti = await S.ev(() => ({ lo: heightAt(0, 42) - heightAt(0, 52) }));
      check(ti.lo < -.5, `two-tier green: the top tier is higher (${(-ti.lo).toFixed(2)} yd)`);
      check(await S.ev(() => gullGroup.visible && H.flowers !== false && holeGroup.children.some(o => o.isInstancedMesh && o.count > 20)), 'birds and flowers are there');
      check(S.errors.length === 0, `features: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
  } finally { await browser.close(); srv.close(); }
  console.log(failures ? failures + ' FAILED' : 'all passed'); process.exit(failures ? 1 : 0);
})();
