'use strict';
// Sunny Hilltop Putting Gardens (#120, redesigned in #131): fly down into the crater of the secret island's volcano and you are warped somewhere else: a bright afternoon on
// rolling hills by a sparkling lake, with 18 short putting holes (par 2 or 3) on real grass greens. Every hole has its own natural feature: slopes and mounds, a bunker,
// a pond, a stream with a little footbridge, a windmill, a two-tier green. Calm weather (a breeze of 4 mph at most). Original art, all drawn in code.
//
// The holes are ordinary course holes (the game's own grass, greens, bunkers, water, trees, sky, clouds and flags): this file lists them (VOLC_HOLES, in the same
// shape as HOLES, plus a few extras) and wraps functions from other files (heightAt, surfAt, stepBall, startEncounter, holeDone, enterAim, siFlightStep, siTick), so
// island.js, isleplay.js, golf.js and course.js need no change. Everything stays inside while G.volc is on; leaving puts every wrapper back to its normal behaviour.
// No voice lines: messages are text only (nothing here goes to say() / speak()), so there is nothing new to record.
// Test hooks: window.VOLC, volcBegin(), volcStartHole(i), volcExitFly(), volcExitTitle(); tests/volcano_putting.test.js.

/* ---------------- The 18 holes ----------------
   Like HOLES (tee at 0,0, the hole runs toward +z): pin, green [x, z, r], fw (half the fairway width), fairway (the route: each point is an aim stop), bunkers, water.
   Extras: bumps = [x, z, r, height] mounds (negative: a dip); tier = [z, height] a step across the green (a two-tier green); bridge = {z0, z1, x, w} a footbridge over
   a stream (the stream is a row of water pools); mill = [[x, z]] windmills (bumpers the ball bounces off). */
const volcStream = (z, x0 = -18, x1 = 18) => { const o = []; for (let x = x0; x <= x1; x += 6) o.push([x, z, 3.6]); return o; };
const VOLC_HOLES = [
  { name: 'Sunny Welcome', par: 2, tag: 'Gentle and flat. Soak up the sun.', pin: [0, 26], green: [0, 26, 8], fw: 9, fairway: [[0, 10], [0, 20]], bunkers: [], water: [], seed: 701 },
  { name: 'Daisy Swell', par: 2, tag: 'A grassy swell rolls through the middle.', pin: [0, 28], green: [0, 28, 8], fw: 9, fairway: [[0, 10], [0, 22]], bunkers: [], water: [], seed: 702, bumps: [[0, 16, 6, 1.5]] },
  { name: 'Little Bridge', par: 2, tag: 'Cross the stream on the little wooden bridge.', pin: [0, 32], green: [0, 32, 8], fw: 9, fairway: [[0, 10], [0, 24]], bunkers: [], water: volcStream(15), seed: 703, bridge: { z0: 9.5, z1: 20.5, x: 0, w: 3.2 } },
  { name: 'Sandy Corner', par: 2, tag: 'Two bunkers guard the green.', pin: [0, 30], green: [0, 29, 8], fw: 9, fairway: [[0, 10], [0, 22]], bunkers: [[-6.5, 27, 3.2], [6.5, 31, 3]], water: [], seed: 704 },
  { name: 'Left Bend', par: 3, tag: 'Follow the fairway round to the left.', pin: [-15, 46], green: [-15, 46, 8], fw: 9, fairway: [[0, 12], [-6, 26], [-12, 38]], bunkers: [[-6, 40, 3.5]], water: [], seed: 705 },
  { name: 'Windmill Green', par: 2, tag: 'The windmill is in the way. Go round.', pin: [0, 34], green: [0, 34, 8], fw: 9, fairway: [[0, 10], [-3.8, 20], [0, 28]], bunkers: [], water: [], seed: 706, mill: [[1.2, 20]] },
  { name: 'Two-Tier Terrace', par: 3, tag: 'Putt up to the top tier.', pin: [0, 50], green: [0, 44, 9], fw: 9, fairway: [[0, 12], [0, 30]], bunkers: [], water: [], seed: 707, tier: [47, .9] },
  { name: 'Pond Peek', par: 2, tag: 'A pond to the left. Stay right of it.', pin: [3, 30], green: [3, 30, 8], fw: 9, fairway: [[0, 10], [2, 22]], bunkers: [], water: [[-13, 22, 6]], seed: 708 },
  { name: 'Rolling Hills', par: 3, tag: 'Hills and hollows. Read the slope.', pin: [0, 54], green: [0, 54, 8], fw: 9, fairway: [[0, 12], [0, 28], [0, 42]], bunkers: [], water: [], seed: 709, bumps: [[-4, 20, 7, 1.2], [5, 34, 8, -1], [-3, 46, 6, 1.1]] },
  { name: 'Stream Crossing', par: 3, tag: 'A stream and a bunker before the green.', pin: [0, 50], green: [0, 50, 8], fw: 9, fairway: [[0, 12], [0, 36]], bunkers: [[6, 44, 3.2]], water: volcStream(27), seed: 710, bridge: { z0: 21.5, z1: 32.5, x: 0, w: 3.2 } },
  { name: 'Bunker Garden', par: 3, tag: 'Flowers, sand and a tiny green.', pin: [0, 52], green: [0, 52, 7], fw: 9, fairway: [[0, 12], [0, 36]], bunkers: [[-8, 48, 3.5], [8, 50, 3.5], [0, 61, 4], [-5, 36, 3]], water: [], seed: 711 },
  { name: 'Lakeside', par: 2, tag: 'The sparkling lake is right beside you.', pin: [2, 30], green: [2, 30, 8], fw: 9, fairway: [[0, 10], [1, 22]], bunkers: [], water: [[-26, 14, 17]], seed: 712 },
  { name: 'Right Hook', par: 3, tag: 'Round to the right, then up the hill.', pin: [16, 48], green: [16, 48, 8], fw: 9, fairway: [[0, 12], [8, 26], [14, 38]], bunkers: [[8, 42, 3.4]], water: [], seed: 713, bumps: [[14, 40, 7, 1.3]] },
  { name: 'Upper Terrace', par: 3, tag: 'A long, steady climb to the flag.', pin: [0, 48], green: [0, 48, 8], fw: 9, fairway: [[0, 12], [0, 32]], bunkers: [], water: [], seed: 714, bumps: [[0, 30, 12, 2.2]] },
  { name: 'Windmill Alley', par: 3, tag: 'Another windmill. Bend it round.', pin: [-2, 52], green: [-2, 52, 8], fw: 9, fairway: [[0, 12], [-3.4, 30], [-1, 44]], bunkers: [[5, 46, 3.2]], water: [], seed: 715, mill: [[2.8, 30]] },
  { name: 'Bridge and Bunkers', par: 3, tag: 'Over the stream, past the sand.', pin: [0, 54], green: [0, 54, 8], fw: 9, fairway: [[0, 12], [0, 40]], bunkers: [[-6.5, 49, 3.3], [6.5, 51, 3.3]], water: volcStream(26), seed: 716, bridge: { z0: 20.5, z1: 31.5, x: 0, w: 3.2 } },
  { name: 'Figure Eight', par: 3, tag: 'Swing left, then right, round the pond.', pin: [8, 50], green: [8, 50, 8], fw: 9, fairway: [[0, 12], [-6, 26], [4, 38]], bunkers: [], water: [[8, 22, 5.5], [-12, 40, 5]], seed: 717 },
  { name: 'Sunny Finale', par: 3, tag: 'A bridge, a windmill and a two-tier green.', pin: [0, 62], green: [0, 56, 9], fw: 9, fairway: [[0, 12], [0, 28], [-3.2, 40]], bunkers: [[7, 52, 3.2]], water: volcStream(22), seed: 718, bridge: { z0: 16.5, z1: 27.5, x: 0, w: 3.2 }, mill: [[3, 40]], tier: [59, .9] },
];
VOLC_HOLES.forEach(h => { h.volcg = true; h.volcPath = [[0, -4], [0, 0], ...h.fairway, h.pin.slice()]; });
const VOLC_KEY = 'ccg-volcano-best';
const VOLC_SECRET_SAVE = SECRET_HOLES.slice(); // island.js's list (the island card reads it): put back when leaving
const VOLC = { on: false, phase: '', t: 0, prev: null, bar: null, best: 0, peek: false, mills: [], warp: null };
try { VOLC.best = parseInt(localStorage.getItem(VOLC_KEY), 10) || 0; } catch (e) {}
const volcPars = () => VOLC_HOLES.reduce((s, h) => s + h.par, 0);
const VOLC_MILL_R = 1.7;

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
  const baseH = heightAt, baseS = surfAt, baseStep = stepBall, baseEnc = startEncounter, baseDone = holeDone, baseSave = roundSave, baseAim = enterAim;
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
  stepBall = function (dt) { // the windmills are bumpers: the ball bounces off the base
    baseStep(dt); const s = G.sim; if (!G.volc || !s || s.mode !== 'roll' || G.state !== 'flight' || !H.mill) return;
    const b = G.ball;
    for (const [mx, mz] of H.mill) {
      const dx = b.x - mx, dz = b.z - mz, d = Math.hypot(dx, dz), R = VOLC_MILL_R + BALL_R; if (d >= R || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, vn = s.vel.x * nx + s.vel.z * nz; b.x = mx + nx * R; b.z = mz + nz * R;
      if (vn < 0) { s.vel.x -= 1.7 * vn * nx; s.vel.z -= 1.7 * vn * nz; if (-vn > 1) { sfx.thud(); tone(520 + Math.random() * 200, .1, 'triangle', .05); } }
    }
  };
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
    if (H.mill) for (const [mx, mz] of H.mill) if (Math.hypot(x - mx, z - mz) < VOLC_MILL_R + .5) return false;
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

/* ---------------- Dressing a hole: flowers, windmills, a footbridge, birds ---------------- */
function volcDecor() {
  const grp = holeGroup, r = rng(H.seed * 7 + 1), low = LOWQ; VOLC.mills = [];
  // flowers along the edges of the fairway (never on the water, the sand or the mown grass)
  const NF = low ? 70 : 150, heads = new THREE.InstancedMesh(new THREE.SphereGeometry(.13, 6, 4), new THREE.MeshStandardMaterial({ roughness: .6 }), NF), stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(.015, .02, .4, 4), new THREE.MeshStandardMaterial({ color: 0x3f8a3a, roughness: 1 }), NF), d = new THREE.Object3D();
  const cols = [0xff7aa8, 0xffd23f, 0xffffff, 0xb56bff, 0xff8a3d, 0x6bb7ff]; let n = 0;
  for (let tries = 0; n < NF && tries < NF * 12; tries++) {
    const k = r() * (H.volcPath.length - 1) | 0, [ax, az] = H.volcPath[k], [bx, bz] = H.volcPath[k + 1], u = r(), side = r() < .5 ? -1 : 1, off = H.fw + 2.5 + r() * 20;
    const L = Math.hypot(bx - ax, bz - az) || 1, x = ax + (bx - ax) * u - side * off * (bz - az) / L, z = az + (bz - az) * u + side * off * (bx - ax) / L;
    if (surfAt(x, z) !== 'rough' || z < -8 || H.waterBlobs.some(([wx, wz, wr]) => Math.hypot(x - wx, z - wz) < wr + 3) || volcOnDeck(x, z)) continue;
    const y = heightAt(x, z), s = .8 + r() * .7; d.rotation.set(0, 0, 0); d.scale.setScalar(s);
    d.position.set(x, y + .4 * s, z); d.updateMatrix(); heads.setMatrixAt(n, d.matrix); heads.setColorAt(n, new THREE.Color(cols[(r() * cols.length) | 0]));
    d.position.set(x, y + .2 * s, z); d.updateMatrix(); stems.setMatrixAt(n, d.matrix); n++;
  }
  heads.count = stems.count = n; heads.instanceMatrix.needsUpdate = true; if (heads.instanceColor) heads.instanceColor.needsUpdate = true; grp.add(stems, heads);
  // windmills (bumpers): white tower, red cap, four turning sails
  const white = new THREE.MeshStandardMaterial({ color: 0xf3efe6, roughness: .85 }), red = new THREE.MeshStandardMaterial({ color: 0xb8402e, roughness: .8 }), wood = new THREE.MeshStandardMaterial({ color: 0xa8794a, roughness: .9 });
  for (const [mx, mz] of H.mill || []) {
    const g = new THREE.Group(), y = heightAt(mx, mz); g.position.set(mx, y, mz); g.rotation.y = Math.PI; // sails face the tee
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.7, 5.6, low ? 10 : 14), white); tower.position.y = 2.8; const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 1.8, low ? 10 : 14), red); cap.position.y = 6.5; g.add(tower, cap);
    const door = new THREE.Mesh(new THREE.BoxGeometry(.7, 1.2, .2), red); door.position.set(0, .6, 1.62); g.add(door);
    const hub = new THREE.Group(); hub.position.set(0, 5.4, 1.2); for (let k = 0; k < 4; k++) { const sail = new THREE.Mesh(new THREE.BoxGeometry(.7, 3.4, .1), wood), arm = new THREE.Group(); sail.position.y = 2.1; arm.add(sail); arm.rotation.z = k * Math.PI / 2; hub.add(arm); }
    g.add(hub); g.traverse(o => { if (o.isMesh) o.castShadow = !low; }); grp.add(g); VOLC.mills.push(hub);
  }
  // the footbridge: planks, rails and posts over the stream
  if (H.bridge) {
    const b = H.bridge, y = volcDeckY(), L = b.z1 - b.z0, np = Math.floor(L / .5), plank = new THREE.MeshStandardMaterial({ color: 0x9a6a3e, roughness: .9 }), im = new THREE.InstancedMesh(new THREE.BoxGeometry(b.w, .1, .44), plank, np);
    for (let k = 0; k < np; k++) { d.position.set(b.x, y - .05, b.z0 + (k + .5) * L / np); d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1); d.updateMatrix(); im.setMatrixAt(k, d.matrix); }
    im.castShadow = im.receiveShadow = !low; grp.add(im);
    for (const sd of [-1, 1]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(.1, .1, L), plank); rail.position.set(b.x + sd * b.w / 2, y + .8, (b.z0 + b.z1) / 2); grp.add(rail);
      for (let z = b.z0 + .4; z <= b.z1; z += 2.2) { const post = new THREE.Mesh(new THREE.BoxGeometry(.14, .9, .14), plank); post.position.set(b.x + sd * b.w / 2, y + .4, z); post.castShadow = !low; grp.add(post); } }
  }
  // birds wheeling over the hole (the course's gull flock: small white birds)
  gullGroup.visible = true; H.gullAt = [H.pin[0] * .5, H.pin[1] * .5];
}
function volcStartHole(i) {
  G.hole = i; startHole(); // the game's own: loads the hole, resets the shot, aims, shows the name
  if (H.wind) H.wind.mph = Math.min(H.wind.mph, 4); if (H.tilt) H.tilt.g *= .6; // calm weather: a gentle breeze at most, friendly breaks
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
  const st = document.createElement('style'); st.textContent = `#volcBar { position: fixed; left: 50%; top: max(8px, env(safe-area-inset-top)); transform: translateX(-50%); z-index: 8; display: none; gap: 8px; flex-wrap: wrap; justify-content: center; max-width: calc(100vw - 16px); pointer-events: none; }
body.volcOn #drinkBtn { display: none !important; } /* no drinks cart in the gardens: it covered the Putter card */
#volcBar.on { display: flex; } #volcBar button { pointer-events: auto; min-height: 40px; padding: 0 14px; border-radius: 20px; border: 1px solid rgba(255,255,255,.5); background: linear-gradient(180deg, rgba(110,200,120,.94), rgba(40,130,90,.94)); color: #fff; font: 800 14px var(--display, system-ui); cursor: pointer; text-shadow: 0 1px 2px rgba(0,0,0,.4); }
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
  if (show && document.body.classList.contains('touch')) { let low = 0; for (const id of ['tl', 'tr']) { const el = $(id), r = el.getBoundingClientRect(); if (el.offsetParent !== null && r.height) low = Math.max(low, r.bottom); } bar.style.top = (low ? low + 6 : 8) + 'px'; } else bar.style.top = '';
  for (const hub of VOLC.mills) hub.rotation.z += dt * .7; // the sails turn
}
window.VOLC = VOLC;
