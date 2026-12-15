const { clickMore } = require('./lib');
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
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} }); // (skips the first-launch Family / Classic choice)
  const page = await ctx.newPage(); page.setDefaultTimeout(180000); const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/GPU stall|WebGL|favicon/i.test(m.text())) errors.push(m.text()); });
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
  await clickMore(page, '#driveBtn'); await page.waitForFunction(() => G.state === 'drive');
  await page.evaluate(dt => { window.__realRender = __golf.renderer.render.bind(__golf.renderer); __golf.renderer.render = () => {}; window.__q = []; window.requestAnimationFrame = cb => { __q.push(cb); return 0; }; clock.getDelta = function () { this.elapsedTime += dt; return dt; }; }, dt);
  const frames = s => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, Math.round(s / dt));
  const shot = async name => { if (!SHOTS) return; fs.mkdirSync(SHOT_DIR, { recursive: true }); await page.evaluate(() => { __golf.renderer.render = window.__realRender; __q.splice(0).forEach(cb => cb()); __q.splice(0).forEach(cb => cb()); });
    await page.screenshot({ path: path.join(SHOT_DIR, name + (phone ? '-phone' : '-desktop') + '.png') }); await page.evaluate(() => { __golf.renderer.render = () => {}; }); };
  const ev = f => page.evaluate(f);
  return { page, ctx, errors, frames, shot, ev, phone };
}
async function until(S, fn, maxSecs, step = .1) { const t0 = await S.ev(() => clock.elapsedTime); for (;;) { if (await S.page.evaluate(fn)) return true; await S.frames(step); if ((await S.ev(() => clock.elapsedTime)) - t0 > maxSecs) return false; } }

// Inputs: desktop holds keys, a phone presses the on-screen joystick and BOOST button with real pointer events
function inputs(S) {
  const k = S.page.keyboard, pe = (id, type, pid, x, y) => S.page.evaluate(([id, type, pid, x, y]) => document.getElementById(id).dispatchEvent(new PointerEvent(type, { pointerId: pid, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: pid === 1 })), [id, type, pid, x, y]);
  let jc = null, boostOn = false;
  return {
    // st = [turn (right +), forward (+: W / stick up; in the air that climbs)], boost on/off
    async set(st, boost) {
      if (!S.phone) { for (const [key, on] of [['ArrowLeft', st[0] < -.1], ['ArrowRight', st[0] > .1], ['KeyW', st[1] > .1], ['KeyS', st[1] < -.1], ['ShiftLeft', boost]]) await (on ? k.down(key) : k.up(key)); return; }
      if (!jc || await S.ev(() => joy.id === null)) { jc = await S.ev(() => { const r = document.getElementById('joyBase').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await pe('joyZone', 'pointerdown', 1, jc[0], jc[1]); }
      const b = await S.page.locator('#tSprint').boundingBox(), bx = b.x + b.width / 2, by = b.y + b.height / 2;
      if (boost && !boostOn) await pe('tSprint', 'pointerdown', 2, bx, by); if (!boost && boostOn) await pe('tSprint', 'pointerup', 2, bx, by); boostOn = boost;
      await pe('joyZone', 'pointermove', 1, jc[0] + st[0] * 60, jc[1] - st[1] * 60);
    },
    async release() { await this.set([0, 0], false); },
  };
}
// the real flight: take off at the long clear run south, then steer like a player: toward the smoke, up over the volcano (beside its opening), down onto the lagoon
async function flyThere(S, IN, opts = {}) {
  await S.ev(() => { cart.h = Math.PI; }); await IN.set([0, 1], true); const took = await until(S, () => FL.on, 40); if (!took) return { took: false };
  let phase = 'volcano', t0 = await S.ev(() => clock.elapsedTime), log = [];
  for (;;) {
    const r = await S.ev(() => ({ t: clock.elapsedTime, x: cart.pos.x, z: cart.pos.z, y: cart.pos.y - H.seaY, h: cart.h, on: FL.on, isle: !!H.isle, ph: SIP.phase, ej: !!DRV.eject, boat: DRV.boat }));
    if (r.isle || r.ph === 'fadeout' || r.ph === 'glide') return { took: true, arrived: true, r, log };
    if (r.ej || r.boat || !r.on || r.t - t0 > (opts.maxSecs || 300)) return { took: true, arrived: false, r, log };
    // (the volcano's opening is a way in to the Hilltop Gardens (volcano.js): a cart that dives inside 15 m of its centre is warped away. The pilot goes over the cone's flank 36 m to the side, so it never depends on the phase of its own climb and dive)
    const tx = phase === 'volcano' ? 700 : 880, tz = phase === 'volcano' ? 381 : 345, dist = Math.hypot(tx - r.x, tz - r.z);
    if (phase === 'volcano' && dist < 30) { phase = 'lagoon'; log.push(['over the volcano', Math.round(r.t - t0), Math.round(r.y)]); }
    const err = (() => { let e = Math.atan2(tx - r.x, tz - r.z) - r.h; while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI; return e; })(); // the cart faces (sin h, cos h)
    const want = opts.low ? 22 : phase === 'volcano' ? (dist > 260 ? 70 : 105) : (dist > 130 ? 100 : 8);
    const climb = r.y < want - 5, dive = r.y > want + 8;
    await IN.set([err > .06 ? -1 : err < -.06 ? 1 : 0, climb ? 1 : dive ? -1 : 0], climb || (phase === 'volcano' && dist > 80));
    await S.frames(.15);
  }
}
// plays Lava Lagoon with the real swing: the club the game picks, aimed at the pin, with a safety net after three strokes
async function playOut(S) {
  for (let i = 0; i < 400 && (await S.ev(() => G.state !== 'card')); i++) {
    const s = await S.ev(() => ({ st: G.state, sw: G.meter.phase, str: G.strokes, d: d2(G.ball, H.pinV) }));
    if (s.st === 'cart') { await S.ev(() => { if (G.enc) G.enc.skip = true; }); await S.frames(.2); continue; }
    if (s.st === 'aim' && s.sw === 0) {
      if (s.str >= 3 && s.d > 6) await S.ev(() => { G.ball.set(H.pin[0] - 2, heightAt(H.pin[0] - 2, H.pin[1]) + BALL_R, H.pin[1] - 1.5); G.club = PUTTER; });
      await S.ev(() => { G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); const d = d2(G.ball, H.pinV); hit(G.club === PUTTER ? Math.min(1, d / clubCarry(PUTTER) * 1.12) : Math.min(1, Math.max(.3, d * 1.02 / clubCarry(G.club))), 0); });
      await S.frames(.3); continue;
    }
    await S.frames(.25);
  }
}
const ISLE_FD_REEF = 275;
async function visit(S, label) {
  const IN = inputs(S), tag = `${label}: `;
  check(await S.ev(() => typeof CHAL !== 'undefined' && CHAL.some(c => c.id === 'aloha')), tag + 'Goals has the secret entry');
  const g0 = await S.ev(() => siGoalView()); check(g0.name === '???', tag + `before the first flight the Goals entry reads "???" (${g0.name})`);
  await S.shot('01-coast-plume');
  await S.ev(() => { window.__bub = new Set(); const prev = siTick; siTick = function (dt) { prev(dt); if (SI.on && bubble.text && bubble.until > performance.now() / 1000) __bub.add(bubble.text); }; }); // everything the speech bubble shows on the island
  const res = await flyThere(S, IN); check(res.took, tag + 'took off with the wings (120 mph + BOOST)');
  check(res.arrived, tag + `flew over the volcano and down onto the lagoon island (${JSON.stringify(res.log)}, ended ${JSON.stringify(res.r && { x: Math.round(res.r.x), z: Math.round(res.r.z), y: Math.round(res.r.y), ph: res.r.ph })})`);
  const g1 = await S.ev(() => siGoalView()); check(g1.name === 'Find the secret island', tag + `after the first flight the entry reveals "Find the secret island" (${g1.name})`);
  await IN.release(); if (!res.arrived) return false;
  await until(S, () => SIP.phase === 'glide', 5); await S.frames(1.4); await S.shot('02-landing');
  await until(S, () => SIP.phase === 'greet', 20);
  await S.ev(() => { DRV.talkT = .05; }); // (the idle chatter timer is about to go off: it must stay quiet here)
  await S.frames(4); await S.shot('03-flo-and-paul');
  const cs = await S.ev(() => ({ on: SI.on, isle: !!H.isle, st: G.state, flo: SIP.figs && SIP.figs.flo.visible, ip: SIP.figs && SIP.figs.ip.visible, glbF: SIP.figs && SIP.figs.floCfg.glb ? 1 : 0, glbP: SIP.figs && SIP.figs.ipCfg.glb ? 1 : 0 }));
  check(cs.on && cs.isle && cs.st === 'drive' && cs.flo && cs.ip, tag + `landed: the island hole is loaded, Flo and Island Paul are there (${JSON.stringify(cs)})`);
  { // the palms (issue #182): varied and grouped, not a wall; standing on dry land, clear of the tee, green, Flo, Paul and the cart; instanced with a modest triangle budget
    const pm = await S.ev(() => { const m = []; scene.traverse(o => { if (o.isInstancedMesh && o.geometry === SI.gear.palm.trunk) m.push(o); }); const o = m.sort((a, b) => b.count - a.count)[0], q = new THREE.Matrix4(), p = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Quaternion(), pts = [];
      for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, q); q.decompose(p, e, sc); pts.push([p.x, p.z, sc.y / sc.x, heightAt(p.x, p.z)]); }
      const nn = pts.map((a, i) => Math.min(...pts.map((b, j) => j === i ? 1e9 : Math.hypot(a[0] - b[0], a[1] - b[1])))), mean = nn.reduce((a, b) => a + b, 0) / nn.length, sd = Math.sqrt(nn.reduce((a, b) => a + (b - mean) ** 2, 0) / nn.length), ratios = pts.map(a => a[2]), rm = ratios.reduce((a, b) => a + b, 0) / ratios.length;
      const keep = [SIP.figs.flo.position, SIP.figs.ip.position, cart.pos].map(v => [v.x, v.z]), bad = pts.filter(a => a[3] < .5 || (Math.abs(a[0]) < 14 && a[1] < H.green[1] + 4) || Math.hypot(a[0] - H.green[0], a[1] - H.green[1]) < H.green[2] + 5 || keep.some(k => Math.hypot(a[0] - k[0], a[1] - k[1]) < 1.5)).length;
      const tris = (o.geometry.index.count + SI.gear.palm.fronds.index.count) / 3; return { n: o.count, meshes: m.length, cv: sd / mean, ysd: Math.sqrt(ratios.reduce((a, b) => a + (b - rm) ** 2, 0) / ratios.length), bad, tris, instColor: !!o.instanceColor }; });
    check(pm.n > 40 && pm.n <= 190 && pm.tris <= 1300, tag + `palms stay instanced with a modest budget (${pm.n} palms, ${Math.round(pm.tris)} triangles each)`);
    check(pm.cv > .45 && pm.ysd > .08 && pm.instColor, tag + `palms are varied and grouped, not evenly spaced (gap variation ${pm.cv.toFixed(2)}, height variation ${pm.ysd.toFixed(2)})`);
    check(pm.bad === 0, tag + `no palm in water, on the tee corridor or green, or on Flo, Paul or the cart (${pm.bad} bad)`);
  }
  check(cs.glbF === 1 && cs.glbP === 1, tag + 'Flo and Island Paul use the character models (Daisy and Paul rigs, recoloured)');
  const said = await S.ev(() => ({ b: bubble.text, who: SIP.who })); check(/Aloha|Flo|lagoon/i.test(said.b) && /Flo|Paul/.test(said.who), tag + `Flo and Island Paul speak (${said.who}: ${said.b})`);
  // the welcome: you have stepped out of the cart, and Flo and Island Paul are on screen, face-on, with nothing between you and them
  await until(S, () => SIP.phase === 'greet' && SIP.t > 3.5, 30); await S.frames(.5);
  await until(S, () => SIP.phase === 'greet' && SIP.t > 3.5, 30); await S.frames(.5);
  const fr = () => S.ev(() => { camera.updateMatrixWorld(true); const ray = new THREE.Raycaster(), out = {}; const seat = new V3(.3, 1.62, -.05).applyEuler(cart.group.rotation).add(cart.pos);
    out.dbg = JSON.stringify([cam.pos, cam.yaw, SIP.figs.flo.position, SIP.figs.ip.position, SIP.t].map(v => v.toArray ? v.toArray().map(x => +x.toFixed(1)) : +v.toFixed(2))); out.fromSeat = Math.hypot(cam.pos.x - seat.x, cam.pos.z - seat.z); out.fromCart = Math.hypot(cam.pos.x - cart.pos.x, cam.pos.z - cart.pos.z);
    for (const [name, fig] of [['Flo', SIP.figs.flo], ['Island Paul', SIP.figs.ip]]) { let ok = true, why = '';
      const camRight = new V3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)); // shoulders count too: the figure must be fully in frame with a margin, also on a portrait phone
      for (const [dy, side] of [[1.5, 0], [1.0, 0], [1.4, -.3], [1.4, .3], [1.0, -.3], [1.0, .3]]) { const pt = fig.position.clone().setY(fig.position.y + dy).addScaledVector(camRight, side), pr = project(pt), d = cam.pos.distanceTo(pt);
        if (pr.behind || pr.x < innerWidth * .04 || pr.x > innerWidth * .96 || pr.y < innerHeight * .04 || pr.y > innerHeight * .96) { ok = false; why = 'cut off at the edge of the screen (' + Math.round(pr.x) + ',' + Math.round(pr.y) + ' of ' + innerWidth + 'x' + innerHeight + ', dy ' + dy + ' side ' + side + ')'; break; }
        ray.set(cam.pos, pt.clone().sub(cam.pos).normalize()); ray.far = d - .15; const solids = []; scene.traverse(o => { if ((o.isMesh) && !o.isSkinnedMesh && o.visible && o.parent) { let v = true; for (let n = o; n; n = n.parent) if (!n.visible) v = false; if (v) solids.push(o); } }); const hits = ray.intersectObjects(solids, false).filter(h => { for (let o = h.object; o; o = o.parent) if (o === fig || o === camera || o.isSprite || o === VOL.group || o.isPoints) return false; return h.object.visible && h.object !== ocean; });
        if (hits.length) { ok = false; why = 'hidden behind ' + (hits[0].object.name || hits[0].object.type); break; } }
      const faceYaw = Math.atan2(cam.pos.x - fig.position.x, cam.pos.z - fig.position.z), diff = Math.abs(((fig.rotation.y - faceYaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI);
      out[name] = ok && diff < .6 ? 'ok' : (ok ? 'not facing you (' + diff.toFixed(2) + ')' : why); }
    { const camRt = new V3(Math.cos(cam.yaw), 0, -Math.sin(cam.yaw)), rect = fig => { const xs = [], ys = []; for (const side of [-.34, .34]) for (const dy of [0, 1.85]) { const q = project(fig.position.clone().setY(fig.position.y + dy).addScaledVector(camRt, side)); xs.push(q.x); ys.push(q.y); } return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) }; }; // a person: 68 cm wide (arms and a hat brim included), 1.85 m tall
      const a = rect(SIP.figs.flo), c = rect(SIP.figs.ip), ox = Math.min(a.r, c.r) - Math.max(a.l, c.l), oy = Math.min(a.b, c.b) - Math.max(a.t, c.t); out.overlapPx = ox > 0 && oy > 0 ? Math.round(ox) : 0; out.flo = a; out.ip = c; }
    return out; });
  // from the first spoken line both are already on screen, fully in frame and not standing in front of each other
  const fl = await until(S, () => SI_SCRIPT.lines[0].done || SI_SCRIPT_BACK.lines[0].done, 20); await S.frames(.15);
  const f00 = await fr(); check(fl && f00.Flo === 'ok' && f00['Island Paul'] === 'ok' && f00.overlapPx === 0 && /Aloha|Welcome/.test(await S.ev(() => bubble.text)), tag + `from Flo's first line both are in frame, side by side with no overlap (${JSON.stringify({ Flo: f00.Flo, Paul: f00['Island Paul'], overlapPx: f00.overlapPx })})`);
  check(await S.ev(() => !IPAUL_LINES.land || SIP.who !== 'Island Paul' || SIP.t > 0), tag + 'Island Paul does not speak before he is on screen');
  // Flo's top covers her middle in every pose of the intro, and Paul's straw hat stays on his head (issue #173)
  const poseCheck = async label => {
    const b = await S.ev(() => { const f = SIP.figs.flo, t = f.userData.spine.children.find(c => c.name === 'tunic'), sar = f.userData.pelvis.children.find(c => c.geometry && c.geometry.type === 'LatheGeometry' && c !== t), hat = SIP.figs.ip.userData.head.children.find(c => c.type === 'Group');
      f.updateMatrixWorld(true); const tb = new THREE.Box3().setFromObject(t), sb = new THREE.Box3().setFromObject(sar), hb = new THREE.Box3().setFromObject(hat), hp = new THREE.Vector3(), fh = new THREE.Vector3(); SIP.figs.ip.userData.head.getWorldPosition(hp); f.userData.head.getWorldPosition(fh);
      const A = f.userData.arms, up = Math.max(...A.map(a => { const v = new THREE.Vector3(); a.hand.getWorldPosition(v); return v.y; }));
      return { gapTop: sb.max.y - tb.min.y, chest: fh.y - tb.max.y, hatDx: Math.hypot((hb.min.x + hb.max.x) / 2 - hp.x, (hb.min.z + hb.max.z) / 2 - hp.z), hatBelow: hp.y - hb.min.y, hatAbove: hb.max.y - hp.y, handUp: up - f.position.y, t: SIP.t }; });
    check(b.gapTop > .1 && b.chest > .15 && b.chest < .6, tag + `Flo's top overlaps the skirt and reaches the chest, so no midriff in the ${label} pose (overlap ${b.gapTop.toFixed(2)} m, top ${b.chest.toFixed(2)} m under her head)`);
    check(b.hatDx < .06 && b.hatBelow > -.08 && b.hatBelow < .16 && b.hatAbove > .08 && b.hatAbove < .26, tag + `Island Paul's hat sits on his head bone in the ${label} pose (off-centre ${b.hatDx.toFixed(3)}, brim ${b.hatBelow.toFixed(2)} above, top ${b.hatAbove.toFixed(2)})`);
    if (label !== 'greeting') check(b.handUp > 1.4, tag + `Flo's arm goes up on the model for the ${label} (hand ${b.handUp.toFixed(2)} m, at ${b.t.toFixed(1)} s)`);
  };
  await poseCheck('greeting'); await S.frames(1.5); await poseCheck('wave');
  await S.frames(2.5); const f0 = await fr(); check(f0.Flo === 'ok' && f0['Island Paul'] === 'ok' && f0.overlapPx === 0, tag + `during the greeting both are fully in frame, shoulders included (${JSON.stringify(f0)})`);
  await until(S, () => SIP.leiOn, 60); await S.frames(.5); await poseCheck('lei'); await S.frames(1.1);
  const f1 = await fr(); check(f1.fromSeat > 1 && f1.fromCart > 1.2, tag + `you stepped out of the cart for the welcome (${f1.fromSeat.toFixed(1)} m from the seat, ${f1.fromCart.toFixed(1)} m from the cart)`);
  check(f1.Flo === 'ok' && f1['Island Paul'] === 'ok' && f1.overlapPx === 0, tag + `Flo and Island Paul are on screen, not overlapping,, face-on and not hidden at the lei (${JSON.stringify(f1)})`);
  await S.shot('04-lei');
  check(await S.ev(() => SIP.leiOn && !$('isleLei').hidden), tag + 'Flo puts the lei on you: first-person lei and the HUD icon');
  await until(S, () => SIP.phase === 'walk', 90); await S.ev(() => { DRV.talkT = .05; bubble.until = 0; });
  await until(S, () => SIP.phase === 'free', 90); await S.ev(() => { DRV.talkT = .05; bubble.until = 0; }); await S.frames(1);
  { // ordering a drink on the island still works: Daisy's greeting and the serve line are heard (only ride chatter is silenced)
    await S.ev(() => { bubble.until = 0; bubble.text = ''; MIX.active = false; MIX.holding = false; G.drinksMenu = false; openDrinks(); });
    const greet = await S.ev(() => ({ text: bubble.text, menu: G.drinksMenu })); check(greet.menu && /Thirsty|What can I get|cooler|get you/i.test(greet.text) || (greet.menu && greet.text.length > 3), tag + `ordering on the island: Daisy greets you and the menu opens ("${greet.text}")`);
    await S.ev(() => { const d = (typeof DRINK_POOL !== 'undefined' ? DRINK_POOL : menuToday())[0]; bubble.until = 0; bubble.text = ''; chooseDrink(d); window.__drinkLine = d.line; }); await S.frames(2.5);
    const serve = await S.ev(() => ({ text: bubble.text, line: window.__drinkLine, menu: G.drinksMenu })); check(!serve.menu && serve.text.length > 3, tag + `ordering on the island: Daisy's serve line shows ("${serve.text}")`);
    await S.ev(() => { try { resetMix(); } catch (e) {} bubble.until = 0; });
  }
  { const ride = await S.ev(() => { const all = new Set(Object.values(RIDE_LINES).flat()); return [...__bub].filter(t => all.has(t)); }); check(ride.length === 0, tag + `no Free Drive ride quips on the island, from the landing to the tee (${ride.join(' | ') || 'none'}; bubble showed ${await S.ev(() => __bub.size)} lines)`); }
  check(await S.ev(() => SIP.foot && !cart.group.children.some(c => c === cam) && Math.hypot(cam.pos.x, cam.pos.z + 1) < 2), tag + 'after the lei you walked to the tee (on foot, at the tee)');
  const fit = await S.ev(() => [...document.querySelectorAll('#isleBar button')].filter(b => !b.hidden).map(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.height >= 38; }));
  check(fit.length >= 2 && fit.every(Boolean), tag + `the island buttons fit the screen and are finger-sized (${fit.length})`);
  // the lock: no boost, no flight, Flo says no; Fly home says no too
  await IN.set([0, 1], true); await S.frames(6); await S.shot('05-locked');
  const lk = await S.ev(() => ({ fl: FL.on, mph: Math.abs(cart.v) * 2.045, line: bubble.text, locked: siLocked(), flo: FLO_LINES.locked.includes(bubble.text) }));
  check(lk.locked && !lk.fl && lk.flo, tag + `locked: BOOST does nothing and Flo says "${lk.line}" (${Math.round(lk.mph)} mph, flying ${lk.fl})`);
  check(lk.mph < 33, tag + `locked: still limited to 30 mph on the island (${Math.round(lk.mph)})`);
  await IN.release();
  await S.page.locator('#isleFly').click(); await S.frames(.5); check(await S.ev(() => SI.on && G.state === 'drive' && H.isle && siLocked()), tag + 'locked: Fly home does not leave');
  await S.shot('08-cosmetics-locked');
  await S.page.locator('#isleTee').click(); await S.frames(.5);
  check(await S.ev(() => G.state === 'aim' && G.secret && H.name === 'Lava Lagoon' && H.par === 3), tag + 'Tee off starts Lava Lagoon (par 3, normal golf)');
  await S.shot('06-tee');
  await playOut(S);
  check(await S.ev(() => G.state === 'card' && SIP.holed && chDone('aloha')), tag + `holed out in ${await S.ev(() => G.scores[0])}: the scorecard shows, Aloha is unlocked`);
  await S.shot('07-scorecard');
  check(await S.ev(() => $('cardBody').textContent.includes('Lava Lagoon') && $('cardBody').textContent.includes('Lei')), tag + 'scorecard has the hole and the unlock');
  await S.page.locator('#cardBtn').click(); await S.frames(1);
  check(await S.ev(() => G.state === 'drive' && SI.on && !siLocked() && !G.secret), tag + 'back on the island in Free Drive, no longer locked');
  await S.shot('09-cosmetics');
  await S.ev(() => { bubble.until = 0; bubble.text = ''; }); await IN.set([0, 1], true); await S.frames(3); const ub = await S.ev(() => ({ line: bubble.text, foot: SIP.foot })); await IN.release();
  check(ub.foot && !(await S.ev(() => FLO_LINES.locked.includes(bubble.text))), tag + 'unlocked: back on foot beside the cart, and Flo no longer says no');
  // a stalled game (frames crawling, so game time barely moves) must not trap you on foot: the walk to the cart and the fade finish on the wall clock
  await S.ev(() => { window.__dt0 = clock.getDelta; clock.getDelta = function () { this.elapsedTime += .0005; return .0005; }; });
  await S.page.locator('#isleFly').click(); await S.frames(.5); check(await S.ev(() => SIP.phase === 'tocart'), tag + 'Fly home starts the walk back to the cart');
  await S.page.waitForTimeout(9000); await S.frames(.3); await S.page.waitForTimeout(4500); await S.frames(.3);
  check(await S.ev(() => !SI.on && H.drive && FL.on), tag + 'a stalled game still gets you home (the walk and the fade finish on the wall clock)');
  await S.ev(() => { clock.getDelta = window.__dt0; });
  await S.frames(2); await S.shot('10-flying-home');
  const g2 = await S.ev(() => siGoalView()); check(g2.name === 'Aloha', tag + 'Goals now shows Aloha (done)');
  return true;
}
(async () => {
  const port = 8900 + Math.floor(Math.random() * 100), srv = await serve(port), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    // 1. Desktop, then a phone: the whole visit, from the real flight to the flight home
    { const S = await session(browser, port, { phone: false, dt: 1 / 20 }); await visit(S, 'desktop'); check(S.errors.length === 0, `desktop: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }
    { const S = await session(browser, port, { phone: true, dt: 1 / 20 }); await visit(S, 'phone'); check(S.errors.length === 0, `phone: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }

    // 2. Boats are turned back by the current, and flying low does not get you in: it is over the cliffs (or the volcano), or nothing
    { const S = await session(browser, port, { phone: false, dt: 1 / 20 });
      await S.ev(() => { window.__m = []; const sm = showMsg; showMsg = function (a, b, c) { __m.push(a + ' ' + b); return sm(a, b, c); }; cart.pos.set(500, H.seaY, 340); cart.h = Math.PI / 2; cart.v = 6; enterBoat(0); });
      await S.page.keyboard.down('KeyW'); let minD = 1e9, msg = false;
      for (let i = 0; i < 90; i++) { await S.frames(.5); const r = await S.ev(() => ({ d: Math.hypot(cart.pos.x - ISLE_FD.lx, cart.pos.z - ISLE_FD.lz), boat: DRV.boat, m: $('msg').textContent })); minD = Math.min(minD, r.d); if (/current/i.test(r.m)) msg = true; if (await S.ev(() => __m.some(x => /current/i.test(x)))) msg = true; }
      await S.page.keyboard.up('KeyW');
      check(minD > ISLE_FD_REEF - 8, `boat: after 45 s at full throttle it never got closer than ${Math.round(minD)} m to the island (the current holds it at ${ISLE_FD_REEF} m)`);
      check(msg, 'boat: the player is told a current pushes them back');
      await S.ev(() => { cart.pos.set(300, 40, 345); cart.h = Math.PI / 2; FL.on = true; FL.k = 1; FL.e = 1; Object.assign(FL, { s: 40, p: 0, vy: 0, grace: 5, air: 5 }); cart.v = 40; });
      const IN = inputs(S); const res = await flyThere(S, IN, { low: true, maxSecs: 60 }); await IN.release();
      check(!res.arrived, `low flight: staying under 30 m does not get you onto the island (it ended at ${JSON.stringify(res.r && { x: Math.round(res.r.x), z: Math.round(res.r.z) })})`);
      check(S.errors.length === 0, `boat and low flight: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }

    // 3. Exit to title never traps you: from the welcome scene, from Free Drive on the island, and from the golf
    for (const where of ['scene', 'drive', 'golf']) {
      const S = await session(browser, port, { phone: where === 'drive', dt: 1 / 20 });
      await S.ev(() => { exitDrive(); document.querySelector('.lenBtn[data-len="back9"]').click(); }); const t0 = await S.ev(() => ({ len: G.len, course: G.course })), len0 = t0.len; // the title as the player left it: a round picked (Back 9)
      await S.ev(() => { startDrive(hrFreeDefault()); }); await S.frames(.5); // (Free Drive the way its button starts it: on a hole's ground, which sets the course for the drive)
      await S.ev(() => { cart.pos.set(820, H.seaY + 40, 345); cart.h = Math.PI / 2; FL.on = true; FL.k = 1; FL.e = 1; Object.assign(FL, { s: 40, p: -.1, vy: -3, grace: 5, air: 5 }); cart.v = 40; });
      await until(S, () => SI.on && SIP.phase === 'greet', 30); await S.frames(.5);
      if (where === 'scene') { await S.page.keyboard.press('Escape'); await S.frames(.3); check(await S.ev(() => $('isleMenuPop').classList.contains('on')), 'scene: Esc opens the island menu during the welcome scene'); await S.page.locator('#isleExit').click(); }
      else {
        await S.ev(() => { SIP.skip = true; }); await until(S, () => SIP.phase === 'free', 30); await S.frames(.5);
        if (where === 'drive') { await S.page.locator('#hcMore, #dMore').first().click().catch(() => {}); await S.ev(() => $('dMenu').click()); }
        else { await S.page.locator('#isleTee').click(); await S.frames(.5); await S.page.keyboard.press('Escape'); await S.frames(.3); check(await S.ev(() => $('isleMenuPop').classList.contains('on')), 'golf: Esc opens the island menu'); await S.page.locator('#isleExit').click(); }
      }
      await S.frames(1);
      const st = await S.ev(() => ({ st: G.state, title: !$('title').classList.contains('hidden'), isle: !!H.isle, on: SI.on, sec: G.secret, course: G.course, fade: $('fade').style.opacity, env: sun.intensity, ph: SIP.phase, bar: $('isleBar').classList.contains('on'), oc: oceanU.uMid.value.getHexString(), len: G.len, lenOn: (document.querySelector('.lenBtn.on') || {}).dataset && document.querySelector('.lenBtn.on').dataset.len }));
      check(st.st === 'title' && st.title && !st.isle && !st.on && !st.sec && st.course === t0.course && st.len === len0 && st.lenOn === len0 && len0 === 'back9' && st.ph === '' && !st.bar && +st.fade === 0, `Exit to title from the ${where}: back on the title screen, nothing left over (${JSON.stringify(st)})`);
      await S.ev(() => document.getElementById('driveBtn').click()); await S.frames(1.5);
      check(await S.ev(() => G.state === 'drive' && H.drive && !H.isle), `after exiting from the ${where}, Free Drive starts normally again`);
      await S.ev(() => { exitDrive(); startGame(); }); await S.frames(1);
      check(await S.ev(() => G.state === 'aim' && !H.isle && H.name !== 'Lava Lagoon'), `after exiting from the ${where}, a normal round starts normally`);
      check(S.errors.length === 0, `exit from the ${where}: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
