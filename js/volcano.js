'use strict';
// Sunny Hilltop Putting Gardens (#120, redesigned in #131, putt-putt in #148): fly down into the crater of the secret island's volcano and you are warped somewhere else: a bright
// afternoon on rolling hills by a sparkling lake, with 18 putt-putt holes (par 2 to 4): carpet playing surfaces bounded by low rails, each with its own cartoon obstacle (a windmill whose
// sails block the gap, a tunnel through a hill, a ramp up to a raised cup, a drawbridge, swinging and sliding bumpers, a pinwheel, painted lava, banked and angled rails), the garden and flowers around.
// Daisy's three sisters (Flo, Pippa, Willow) cheer from beside the hole and tell a joke at each tee. Calm weather (a breeze of 4 mph at most). Original art, all drawn in code.
//
// The holes are ordinary course holes (the game's own grass, sky, clouds and flags) listed in gardens_data.js (VOLC_HOLES = GD_HOLES, in the shape of HOLES plus the putt-putt extras). This file
// wraps functions from other files (heightAt, surfAt, startEncounter, holeDone, enterAim, siFlightStep, siTick), so island.js, isleplay.js, golf.js and course.js need no change; gardens.js (loaded
// after this file) adds the rails, the obstacles' physics (stepBall) and the sisters. Everything stays inside while G.volc is on; leaving puts every wrapper back to its normal behaviour.
// The sisters' voice lines are recorded (voices/voice-flogarden.js, voice-pippa.js, voice-willow.js, loaded only when the gardens open); this file's own messages are text only.
// Test hooks: window.VOLC, volcBegin(), volcStartHole(i), volcExitFly(), volcExitTitle(); tests/volcano_putting.test.js.

/* ---------------- The 18 holes ----------------
   The holes are putt-putt holes (#148): their layouts, obstacles, jokes and the three sisters are in gardens_data.js (data) and gardens.js (rails, bumpers, moving parts, the carpet, the sisters).
   Like HOLES (tee at 0,0, the hole runs toward +z): pin, green [x, z, r], fw, fairway (the route: each point is an aim stop), bunkers, water.
   Extras: bumps = [x, z, r, height] mounds (negative: a dip); bridge = {z0, z1, x, w} a footbridge over a stream (the stream is a row of water pools). */
const VOLC_HOLES = GD_HOLES;
VOLC_HOLES.forEach(h => { h.volcg = true; h.volcPath = [[0, -4], [0, 0], ...h.fairway, h.pin.slice()]; });
const VOLC_KEY = 'ccg-volcano-best';
const VOLC_SECRET_SAVE = SECRET_HOLES.slice(); // island.js's list (the island card reads it): put back when leaving
const VOLC = { on: false, phase: '', t: 0, prev: null, bar: null, best: 0, peek: false, mills: [], warp: null };
try { VOLC.best = parseInt(localStorage.getItem(VOLC_KEY), 10) || 0; } catch (e) {}
const volcPars = () => VOLC_HOLES.reduce((s, h) => s + h.par, 0);

/* ---------------- The land: the game's own terrain plus this hole's features ---------------- */
function volcDeckY() { return Math.max(...H.waterLevels, -9) + .42; }
const volcOnDeck = (x, z) => { const b = H.bridge; return !!b && Math.abs(x - b.x) < b.w / 2 && z > b.z0 && z < b.z1; };
function volcExtra(x, z) { // mounds, the tier step and the big soft hills round the course
  let y = 0;
  if (H.bumps) for (const [bx, bz, r, h] of H.bumps) { const q = ((x - bx) ** 2 + (z - bz) ** 2) / (r * r); if (q < 9) y += h * Math.exp(-q); }
  if (H.tier) { const [gx, gz, gr] = H.green; y += H.tier[1] * sstep(H.tier[0] - 1.2, H.tier[0] + 1.2, z) * (1 - sstep(gr, gr + 3, Math.hypot(x - gx, z - gz))); }
  const t = distToPolyline(x, z, H.volcPath) - H.fw - 12;
  if (t > 0) { let a = sstep(0, 34, t) * (1 - sstep(70, 118, t)); for (const [wx, wz, wr] of H.water) a *= sstep(wr * 1.35 + 2, wr * 1.35 + 14, Math.hypot(x - wx, z - wz)); y += a * (vnoise(x / 40 + 3, z / 40 - 1) * .5 + .5) * 11; }
  return y;
}
{
  const baseH = heightAt, baseS = surfAt, baseEnc = startEncounter, baseDone = holeDone, baseSave = roundSave, baseAim = enterAim;
  heightAt = function (x, z) {
    const h = baseH(x, z); if (!(H && H.volcg)) return h;
    return (volcOnDeck(x, z) ? Math.max(h, volcDeckY()) : h) + volcExtra(x, z);
  };
  surfAt = function (x, z) {
    const s = baseS(x, z); if (!(H && H.volcg)) return s;
    if (volcOnDeck(x, z)) return 'green'; // the footbridge
    return s === 'fairway' || s === 'tee' || s === 'fringe' ? 'green' : s; // it is a putting course: everything mown plays like a green
  };
  roundSave = function (o) { if (G.volc) return; return baseSave(o); }; // (no resume in the gardens: a reload starts the round again)
  startEncounter = function (type, line) { // no cart rides here: the next shot (or the card) comes straight away
    if (!G.volc) return baseEnc(type, line);
    afterShot();
  };
  holeDone = function () { if (!G.volc) return baseDone(); volcHoleDone(); };
  enterAim = function () { baseAim(); if (G.volc && G.club === PUTTER) { const a = volcAimPoint(); if (a) G.aimYaw = yawTo(a.x - G.ball.x, a.z - G.ball.z); } };
}
{ // Free Drive flight: the crater is the way in (the cone's slopes stay solid, exactly as before)
  const baseFS = siFlightStep;
  siFlightStep = function (dt) { if (volcFlightStep(dt)) return; return baseFS(dt); };
  const baseTick = siTick;
  siTick = function (dt) { baseTick(dt); volcTick(dt); };
}
function volcFlightStep(dt) {
  if (VOLC.phase === 'fadeout') { FL.s *= Math.pow(.4, dt); FL.vy = -9; return true; } // sinking into the crater while the warp plays
  if (!siFdActive() || !VOL.group || !VOL.group.visible || VOLC.phase) return false;
  const dx = cart.pos.x - VOL.pos.x, dz = cart.pos.z - VOL.pos.z, y = cart.pos.y - VOL.pos.y, d = Math.hypot(dx, dz);
  if (d < VOLC_CRATER && y > VOL.H - 14 && (y < VOL.H + 1.5 || (y < VOL.H + 14 && FL.vy < -2))) { volcBegin(); return true; } // dip into the smoke from above (a descent inside the opening), or be below the lip
  return false;
}
const VOLC_CRATER = 15; // horizontal radius of the opening (the rim is 19; the outer slopes beyond it are as solid as ever)

/* ---------------- Aim stops: the route's bends, ending at the pin ---------------- */
function volcLos(a, b) { // can the ball roll straight from a to b over mown grass (not through water, sand, the windmill or off the fairway)?
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  for (let d = .4; d < L; d += .4) {
    const x = a[0] + (b[0] - a[0]) * d / L, z = a[1] + (b[1] - a[1]) * d / L; if (surfAt(x, z) !== 'green') return false;
  }
  return true;
}
function volcAimPoint() {
  if (!H || !H.volcg) return null; const b = [G.ball.x, G.ball.z], way = H.fairway.map(p => [p[0], p[1]]).concat([H.pin.slice()]);
  for (let k = way.length - 1; k >= 0; k--) { const w = way[k]; if (k < way.length - 1 && Math.hypot(w[0] - b[0], w[1] - b[1]) < 1.5) continue; if (volcLos(b, w)) return { x: w[0], z: w[1], pin: k === way.length - 1 }; }
  return { x: H.pin[0], z: H.pin[1], pin: true };
}

/* ---------------- Getting in: the warp ---------------- */
function volcWarp(on) { // a short swirl of light that covers the change of place
  if (!VOLC.warp) {
    const st = document.createElement('style');
    st.textContent = `#volcWarp { position: fixed; inset: 0; z-index: 9; pointer-events: none; opacity: 0; overflow: hidden; background: radial-gradient(circle at 50% 50%, #fff 0%, #c9f3ff 18%, #8f7bff 42%, #3a1d86 70%, #12062e 100%); }
#volcWarp::before { content: ''; position: absolute; inset: -30%; background: conic-gradient(from 0deg, rgba(255,255,255,0), rgba(255,255,255,.55), rgba(255,255,255,0), rgba(255,220,120,.5), rgba(255,255,255,0), rgba(120,220,255,.55), rgba(255,255,255,0)); }
#volcWarp.in { animation: volcWarpIn .9s ease-in forwards; } #volcWarp.in::before { animation: volcSpin .9s ease-in forwards; }
#volcWarp.out { animation: volcWarpOut .8s ease-out forwards; } #volcWarp.out::before { animation: volcSpin .8s ease-out reverse forwards; }
@keyframes volcWarpIn { from { opacity: 0; transform: scale(.5); } to { opacity: 1; transform: scale(1.6); } } @keyframes volcWarpOut { from { opacity: 1; transform: scale(1.6); } to { opacity: 0; transform: scale(1); } }
@keyframes volcSpin { from { transform: rotate(0deg); } to { transform: rotate(280deg); } }
@media (prefers-reduced-motion: reduce) { #volcWarp::before { display: none; } @keyframes volcWarpIn { from { opacity: 0; transform: none; } to { opacity: 1; transform: none; } } @keyframes volcWarpOut { from { opacity: 1; transform: none; } to { opacity: 0; transform: none; } } }`;
    document.head.appendChild(st); const el = document.createElement('div'); el.id = 'volcWarp'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); VOLC.warp = el;
  }
  const el = VOLC.warp; el.classList.remove('in', 'out'); void el.offsetWidth; if (on === 'in' || on === 'out') el.classList.add(on);
}
function volcWhoosh() { try { tone(220, .9, 'sine', .08, 1400); tone(330, .9, 'triangle', .05, 1500, .06); } catch (e) {} }
function volcBegin() {
  if (VOLC.phase || VOLC.on) return;
  VOLC.phase = 'fadeout'; VOLC.t = 0; volcWarp('in'); volcWhoosh();
}
function volcEnter() {
  VOLC.prev = { course: G.course, hole: G.hole, scores: G.scores, vsPaul: G.vsPaul, quick: G.quick };
  flightReset(); DRV.boat = false; DRV.air = 0; try { endFishing(); } catch (e) {} cart.v = 0; cart.group.visible = false; cart.active = false; document.body.classList.remove('driving'); seatGirl();
  try { $('driveHud').classList.remove('open'); } catch (e) {}
  SECRET_HOLES.splice(0, SECRET_HOLES.length, ...VOLC_HOLES); // curHoles() for the HUD and the card
  G.volc = true; G.course = 'secret'; G.scores = []; G.vsPaul = false; G.quick = false; G.enc = null; G.holed = false; G.pickUp = false; G.sim = null; G.range = false;
  VOLC.on = true; VOLC.t = 0; document.body.classList.add('volcOn'); volcStartHole(0);
  showMsg('Welcome to the Hilltop Gardens! 🌼', 'A secret putting course · 18 holes · exit any time', 4.5);
  VOLC.phase = 'fadein'; VOLC.pt = 0; volcWarp('out'); volcBar();
}

/* ---------------- Dressing a hole: flowers and a footbridge (gardens.js adds the rails, the carpet and the obstacles) ---------------- */
function volcDecor() {
  const grp = holeGroup, r = rng(H.seed * 7 + 1), low = LOWQ; VOLC.mills = [];
  // flowers along the edges of the fairway (never on the water, the sand or the mown grass)
  const NF = low ? 70 : 150, heads = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 6, 4), new THREE.MeshStandardMaterial({ roughness: .6 }), NF), stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.015, .02, .4, 4), new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 1 }), NF), d = new THREE.Object3D();
  const cols = [0xff7aa8, 0xffd23f, 0xffffff, 0xb56bff, 0xff8a3d, 0x6bb7ff]; let n = 0;
  for (let tries = 0; n < NF && tries < NF * 12; tries++) {
    const k = r() * (H.volcPath.length - 1) | 0, [ax, az] = H.volcPath[k], [bx, bz] = H.volcPath[k + 1], u = r(), side = r() < .5 ? -1 : 1, off = H.fw + 2.5 + r() * 20;
    const L = Math.hypot(bx - ax, bz - az) || 1, x = ax + (bx - ax) * u - side * off * (bz - az) / L, z = az + (bz - az) * u + side * off * (bx - ax) / L;
    if (surfAt(x, z) !== 'rough' || z < -8 || (typeof gdNearPoly === 'function' && gdNearPoly(x, z, 1.4)) || H.waterBlobs.some(([wx, wz, wr]) => Math.hypot(x - wx, z - wz) < wr + 3) || volcOnDeck(x, z)) continue;
    const y = heightAt(x, z), s = .8 + r() * .7; d.rotation.set(0, 0, 0); d.scale.setScalar(s);
    d.position.set(x, y + .4 * s, z); d.updateMatrix(); heads.setMatrixAt(n, d.matrix); heads.setColorAt(n, new THREE.Color(cols[(r() * cols.length) | 0]));
    d.position.set(x, y + .2 * s, z); d.updateMatrix(); stems.setMatrixAt(n, d.matrix); n++;
  }
  heads.count = stems.count = n; heads.instanceMatrix.needsUpdate = true; if (heads.instanceColor) heads.instanceColor.needsUpdate = true; grp.add(stems, heads);
  // the footbridge: planks, rails and posts over the stream
  if (H.bridge) {
    const b = H.bridge, y = volcDeckY(), L = b.z1 - b.z0, np = Math.floor(L / .5), plank = new THREE.MeshStandardMaterial({ color: 0x9a6a3e, roughness: .9 }), im = new THREE.InstancedMesh(new THREE.BoxGeometry(b.w, .1, .44), plank, np);
    for (let k = 0; k < np; k++) { d.position.set(b.x, y - .05, b.z0 + (k + .5) * L / np); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); d.updateMatrix(); im.setMatrixAt(k, d.matrix); }
    im.castShadow = im.receiveShadow = !low; grp.add(im);
    for (const sd of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, L), plank); rail.position.set(b.x + sd * b.w / 2, y + .8, (b.z0 + b.z1) / 2); grp.add(rail);
      for (let z = b.z0 + .4; z <= b.z1; z += 2.2) { const post = new THREE.Mesh(new THREE.BoxGeometry(.14, .9, .14), plank); post.position.set(b.x + sd * b.w / 2, y + .4, z); post.castShadow = !low; grp.add(post); } }
  }
  // (no birds: the old seagull flock looked wrong over the greens, so the gardens have none; gullGroup stays hidden here)
  gullGroup.visible = false;
}
function volcStartHole(i) {
  G.hole = i; startHole(); // the game's own: loads the hole, resets the shot, aims, shows the name
  if (H.wind) H.wind.mph = Math.min(H.wind.mph, 4); H.tilt = null; // calm weather: a gentle breeze at most; the carpets are dead flat (the slopes are the ramps and mounds)
  volcDecor(); const a = volcAimPoint(); if (a && G.club === PUTTER) { G.aimYaw = yawTo(a.x - G.ball.x, a.z - G.ball.z); Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); }
}

/* ---------------- Scorecard, best score, leaving ---------------- */
const volcTotal = () => G.scores.reduce((s, v) => s + (v || 0), 0);
function volcCardHtml(kind) {
  let rows = '', tp = 0, ts = 0; VOLC_HOLES.forEach((h, i) => { const sc = G.scores[i]; tp += sc != null ? h.par : 0; if (sc != null) ts += sc; const rel = sc != null ? sc - h.par : null; rows += `<tr><td>${i + 1}. ${h.name}</td><td>${h.par}</td><td class="${rel < 0 ? 'under' : rel > 0 ? 'over' : ''}">${sc ?? '–'}</td></tr>`; });
  const done = G.scores.filter(v => v != null).length, rel = ts - tp, best = VOLC.best;
  const title = kind === 'final' ? 'Gardens round complete! 🌼' : kind === 'peek' ? 'Scorecard 🌼' : `Hole ${G.hole + 1} done 🌼`;
  let note = `${done} of 18 holes played`; if (kind === 'final') { const pars = volcPars(); note = `${ts} strokes (par ${pars}, ${relName(ts - pars)})` + (VOLC.newBest ? ' · <b>New best!</b>' : ''); }
  return `<h2>${title}</h2><table class="sc"><tr><th>Hole</th><th>Par</th><th>Score</th></tr>${rows}<tr><td><b>Total</b></td><td>${tp}</td><td><b>${ts}</b> (${relName(rel)})</td></tr></table>
    <p class="sub">${note}${best ? ` · Best 18-hole score: <b>${best}</b>` : ' · No full round yet'}</p>`;
}
function volcShowCard(kind) {
  const last = kind === 'final', body = volcCardHtml(kind);
  $('cardBody').innerHTML = body + `<div class="volcBtns">${kind === 'peek' ? '<button class="go" id="volcCardClose">Back to the hole</button>' : `<button class="go" id="cardBtn">${last ? 'Play again' : 'Next hole'}</button>`}<button class="go alt" id="volcCardFly">✈ Fly home</button><button class="go alt" id="volcCardTitle">Exit to title</button></div>`;
  $('card').classList.remove('hidden');
  const b = $('cardBtn'); if (b) b.onclick = () => { $('card').classList.add('hidden'); if (last) { G.scores = []; volcStartHole(0); } else volcStartHole(G.hole + 1); };
  const cl = $('volcCardClose'); if (cl) cl.onclick = () => { $('card').classList.add('hidden'); if (VOLC.peek) { VOLC.peek = false; G.state = 'aim'; touchMode('aim'); } };
  $('volcCardFly').onclick = () => volcExitFly(); $('volcCardTitle').onclick = () => volcExitTitle();
}
function volcHoleDone() {
  const i = G.hole, h = VOLC_HOLES[i]; G.scores[i] = Math.min(G.strokes, h.par + 6); G.state = 'card'; touchMode('none'); sfx.cheer();
  const last = i === VOLC_HOLES.length - 1; VOLC.newBest = false;
  if (last) { const tot = volcTotal(); if (!VOLC.best || tot < VOLC.best) { VOLC.best = tot; VOLC.newBest = true; try { localStorage.setItem(VOLC_KEY, String(tot)); } catch (e) {} } }
  volcShowCard(last ? 'final' : 'hole');
}
function volcLeave() { // common to both exits: everything back as it was
  document.body.classList.remove('volcOn');
  VOLC.on = false; VOLC.phase = ''; VOLC.peek = false; G.volc = false; G.sim = null; G.enc = null; G.holed = false; G.pickUp = false; VOLC.mills = [];
  SECRET_HOLES.splice(0, SECRET_HOLES.length, ...VOLC_SECRET_SAVE); const p = VOLC.prev; if (p) { G.course = p.course; G.hole = p.hole; G.scores = p.scores; G.vsPaul = p.vsPaul; G.quick = p.quick; }
  $('card').classList.add('hidden'); $('meterWrap').classList.add('hidden'); try { tracerEnd(); } catch (e) {} breakGroup.visible = false; if (VOLC.bar) VOLC.bar.classList.remove('on');
}
function volcExitFly() { // back out through the crater: Free Drive, in the air above the volcano
  if (!VOLC.on || VOLC.phase === 'out') return; VOLC.phase = 'out'; VOLC.t = 0; volcWarp('in'); volcWhoosh();
}
function volcFinishFly() {
  volcLeave(); siLoadHome(); G.state = 'drive';
  if (VOL.pos) { cart.pos.set(VOL.pos.x + 70, VOL.pos.y + VOL.H + 28, VOL.pos.z); cart.h = -Math.PI / 2; cam.pos.set(cart.pos.x + 9, cart.pos.y + 3, cart.pos.z); }
  VOLC.phase = ''; $('fade').style.opacity = 0; volcWarp('out'); showMsg('Back at the volcano! 🌋', 'Fly west to the coast, or dive back into the crater', 3.4);
}
function volcExitTitle() { // Exit to title from any hole
  if (!VOLC.on) return; $('fade').style.opacity = 0; volcWarp(''); volcLeave(); try { hideDrinkMenu(); } catch (e) {} $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden'); cart.v = 0; exitDrive();
}

/* ---------------- The buttons ---------------- */
function volcBar() {
  if (VOLC.bar) return VOLC.bar;
  const st = document.createElement('style'); st.textContent = `#volcBar { position: fixed; width: max-content; left: 50%; top: max(8px, env(safe-area-inset-top)); transform: translateX(-50%); z-index: 8; display: none; gap: 8px; flex-wrap: wrap; justify-content: center; max-width: calc(100vw - 16px); pointer-events: none; }
body.volcOn #drinkBtn { display: none !important; } /* no drinks cart in the gardens: it covered the Putter card */
#volcBar.on { display: flex; } #volcBar button { pointer-events: auto; min-height: 40px; padding: 0 14px; border-radius: 20px; border: 1px solid rgba(255,255,255,.5); background: linear-gradient(180deg, rgba(110,200,120,.94), rgba(40,130,90,.94)); color: #fff; font: 800 14px var(--display, system-ui); cursor: pointer; text-shadow: 0 1px 2px rgba(0,0,0,.4); }
@media (max-width: 480px) { #volcBar { gap: 5px; } #volcBar button { padding: 0 9px; font-size: 13px; } } /* (one row on a phone held upright) */
@media (orientation: landscape) and (max-height: 520px) { #volcBar { top: auto; bottom: max(6px, env(safe-area-inset-bottom)); } } /* (a phone on its side: the buttons sit along the bottom, clear of the swing meter at the top) */
.volcBtns { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 10px; } .volcBtns button.go { padding: 10px 18px; font-size: 17px; }`; document.head.appendChild(st);
  const bar = document.createElement('div'); bar.id = 'volcBar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Hilltop Gardens');
  bar.innerHTML = '<button type="button" id="volcCard">📋 Card</button><button type="button" id="volcFly">✈ Fly home</button><button type="button" id="volcTitle">⏏ Exit to title</button>';
  document.body.appendChild(bar); VOLC.bar = bar;
  $('volcCard').onclick = () => { if (G.state === 'aim' && G.meter.phase === 0 && !VOLC.peek) { VOLC.peek = true; G.state = 'card'; touchMode('none'); volcShowCard('peek'); } };
  $('volcFly').onclick = () => volcExitFly(); $('volcTitle').onclick = () => volcExitTitle();
  return bar;
}

/* ---------------- Per frame ---------------- */
function volcTick(dt) {
  if (!VOLC.on && VOLC.phase !== 'fadeout') return;
  VOLC.t += dt;
  if (VOLC.phase === 'fadeout') { if (VOLC.t > .9) volcEnter(); return; }
  if (VOLC.phase === 'out') { if (VOLC.t > .9) volcFinishFly(); return; }
  if (VOLC.phase === 'fadein') { VOLC.pt += dt; if (VOLC.pt > .8) VOLC.phase = ''; }
  const bar = volcBar(), show = VOLC.on && G.state !== 'title' && VOLC.phase !== 'out' && $('card').classList.contains('hidden'); bar.classList.toggle('on', !!show);
  if (show && document.body.classList.contains('touch') && !(innerWidth > innerHeight && innerHeight <= 520)) { let low = 0; for (const id of ['tl', 'tr']) { const el = $(id), r = el.getBoundingClientRect(); if (el.offsetParent !== null && r.height) low = Math.max(low, r.bottom); } bar.style.top = (low ? low + 6 : 8) + 'px'; } else bar.style.top = '';
}
window.VOLC = VOLC;
