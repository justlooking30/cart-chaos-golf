'use strict';
// The volcano course (#120): a secret 18-hole putting course inside the volcano of the secret island. Fly down into the crater in Free Drive and a glowing
// lava cavern opens: 18 short holes (par 2 or 3) on basalt platforms, narrow bridges, ramps and bowls, with crystals and sweeping crystal bumpers in the way.
// Lava round the platforms is a hazard (one penalty stroke, the ball goes back to where it was putted from). Original art, all drawn in code, nothing to download.
//
// This file only wraps functions from other files (heightAt, surfAt, stepBall, ballStop, startEncounter, holeDone, enterAim, siFlightStep, siTick ...), so
// island.js, isleplay.js, golf.js and course.js need no change. Everything stays inside while G.volc is on and H.volc is set; leaving puts every wrapper back to
// its normal behaviour. No voice lines: messages are text only (nothing here goes to say() / speak()), so there is nothing new to record.
// Test hooks: window.VOLC, volcBegin(), volcStartHole(i), volcExitFly(), volcExitTitle(); tests/volcano_putting.test.js.

/* ---------------- The 18 holes ----------------
   A hole is a path of platforms: pts = [x, z, halfWidth, height?] joined by capsules (so a narrow part is a bridge). The tee is (0, 0) and the hole runs toward +z; the
   first point sits behind the tee so the camera has floor under it. The pin is the last point unless pin is given. Anything off the path is lava.
   alt = extra paths joined to the main one; obst = [x, z, r] crystal bumpers; mov = sweeping crystal bumpers {cx, cz, ax, az, r, sp, ph}; bowl = [x, z, R, depth]. */
const VOLC_HOLES = [
  { name: 'Warm Rock', par: 2, tag: 'Basalt all the way. Easy does it.', pts: [[0, -4, 3.2], [0, 0, 3.2], [0, 11, 3.2]] },
  { name: 'Ember Alley', par: 2, tag: 'A narrow ledge. Keep it straight.', pts: [[0, -4, 2.2], [0, 0, 1.8], [0, 12, 1.5], [0, 15, 2.6]] },
  { name: 'First Crossing', par: 2, tag: 'A plank bridge over the lava.', pts: [[0, -4, 2.4], [0, 0, 2.4], [0, 5, 2.3], [0, 6, 1], [0, 13, 1], [0, 14, 2.4], [0, 18, 2.8]] },
  { name: 'Crystal Garden', par: 2, tag: 'Crystals bounce the ball. Use them.', pts: [[0, -4, 4], [0, 0, 4], [0, 15, 4]], obst: [[-1.6, 5, .7], [1.9, 8.5, .7], [-.6, 11.5, .6]] },
  { name: 'Left Hook', par: 3, tag: 'A bend to the left round a lava bay.', pts: [[0, -4, 2.4], [0, 0, 2.4], [0, 10, 2.4], [-7, 15, 2.4], [-7, 20, 2.9]] },
  { name: 'Lava Ramp', par: 2, tag: 'Uphill: it takes a firm putt.', pts: [[0, -4, 2.6, 0], [0, 0, 2.6, 0], [0, 6, 2.3, 0], [0, 12, 2.3, 1.2], [0, 17, 3, 1.2]] },
  { name: 'Stepping Stones', par: 3, tag: 'Pads and bridges, left then right.', pts: [[0, -4, 2.3], [0, 0, 2.3], [0, 5, 2.2], [0, 6, 1], [3, 10, 1], [4, 11, 2.2], [6, 15, 2.2], [7, 16, 1], [10, 20, 1], [11, 21, 2.6], [11, 25, 2.9]] },
  { name: 'Obsidian Bowl', par: 2, tag: 'The green is a bowl. Let it roll in.', pts: [[0, -4, 3], [0, 0, 3], [0, 6, 3], [0, 13, 4.6]], pin: [1.2, 13.4], bowl: [0, 13, 4.4, .5] },
  { name: 'Switchbacks', par: 3, tag: 'Two turns, no hurry.', pts: [[0, -4, 2], [0, 0, 2], [0, 8, 2], [-6, 12, 2], [-6, 18, 2], [0, 22, 2], [0, 28, 2.8]] },
  { name: 'Sweeper', par: 2, tag: 'A crystal swings across. Time it.', pts: [[0, -4, 3.5], [0, 0, 3.5], [0, 15, 3.5]], mov: [{ cx: 0, cz: 7.5, ax: 2.4, az: 0, r: .75, sp: .9, ph: 0 }] },
  { name: 'Lava River', par: 3, tag: 'Follow the S-curve between the flows.', pts: [[0, -4, 2.4], [0, 0, 2.4], [3, 6, 1.8], [-1, 12, 1.8], [3, 18, 1.8], [3, 22, 2.9]] },
  { name: 'Basalt Columns', par: 2, tag: 'Thread the crystal columns.', pts: [[0, -4, 4.2], [0, 0, 4.2], [0, 17, 4.2]], obst: [[-2.2, 4, .8], [2, 6.5, .8], [0, 9, .9], [-2.4, 11.5, .8], [2.3, 13.5, .8]] },
  { name: 'Spiral Ledge', par: 3, tag: 'Round the cavern wall.', pts: [[0, -4, 2.2], [0, 0, 2.2], [0, 6, 2], [5, 10, 2], [9, 16, 2], [8, 22, 2], [3, 25, 2.9]] },
  { name: 'Twin Bridges', par: 3, tag: 'Short and narrow, or long and wide.', pts: [[0, -4, 2.4], [0, 0, 2.4], [0, 3, 2.3], [0, 4, .85], [0, 13, .85], [0, 14, 2.4], [0, 18, 2.9]], alt: [[[0, 3, 2], [-7, 7, 2], [-7, 13, 2], [0, 15, 2]]] },
  { name: 'Crystal Gate', par: 2, tag: 'One gap between two big crystals.', pts: [[0, -4, 4], [0, 0, 4], [0, 16, 4]], obst: [[-2.9, 8, 1.6], [2.9, 8, 1.6]] },
  { name: 'Geyser Hop', par: 3, tag: 'Up onto the plateau and down again.', pts: [[0, -4, 2.4, 0], [0, 0, 2.4, 0], [0, 6, 2.4, 0], [0, 10, 2.2, 1.2], [0, 15, 2.2, 1.2], [0, 19, 2.2, 0], [0, 23, 2.9, 0]] },
  { name: 'Pendulum Pass', par: 3, tag: 'Two crystals swing. Wait for a gap.', pts: [[0, -4, 2.6], [0, 0, 2.6], [0, 22, 2.6], [0, 26, 3]], mov: [{ cx: 0, cz: 8, ax: 1.7, az: 0, r: .65, sp: .8, ph: 0 }, { cx: 0, cz: 16, ax: 1.7, az: 0, r: .65, sp: .8, ph: Math.PI }] },
  { name: 'Heart of the Volcano', par: 3, tag: 'Cross the bridge to the burning heart.', pts: [[0, -4, 2.4], [0, 0, 2.4], [0, 6, 1], [0, 11, 1], [0, 13, 3.4], [0, 22, 3.6]], pin: [.8, 22], bowl: [0, 22, 3.6, .4], obst: [[-2, 16.5, .6], [2.1, 18, .6]], mov: [{ cx: 0, cz: 19.5, ax: 1.6, az: 0, r: .5, sp: 1.1, ph: 1 }] },
];
const VOLC_KEY = 'ccg-volcano-best';
const VOLC_LAVA_Y = -.9, VOLC_DEEP = -1.9;
const VOLC_SECRET_SAVE = SECRET_HOLES.slice(); // island.js's list (the island card reads it): put back when leaving
const VOLC = { on: false, phase: '', t: 0, cur: null, hole: -1, movers: [], env: null, prev: null, tex: null, embers: null, lava: null, peek: false, bar: null, best: 0, shake: 0 };
try { VOLC.best = parseInt(localStorage.getItem(VOLC_KEY), 10) || 0; } catch (e) {}
const volcPars = () => VOLC_HOLES.reduce((s, h) => s + h.par, 0);

/* ---------------- The shape of a hole ---------------- */
function volcCompile(h, i) { // segments, bounds, bridges: everything the physics and the mesh need
  const segs = [], add = pts => { for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1]; segs.push({ ax: a[0], az: a[1], aw: a[2], ay: a[3] || 0, bx: b[0], bz: b[1], bw: b[2], by: b[3] != null ? b[3] : (a[3] || 0) }); } };
  // heights carry on along the path unless a point gives its own
  const carry = pts => { let y = 0; return pts.map(p => { if (p[3] != null) y = p[3]; return [p[0], p[1], p[2], y]; }); };
  const main = carry(h.pts); add(main); (h.alt || []).forEach(a => add(carry(a)));
  let minX = 1e9, maxX = -1e9, minZ = 1e9, maxZ = -1e9; for (const s of segs) for (const [x, z, w] of [[s.ax, s.az, s.aw], [s.bx, s.bz, s.bw]]) { minX = Math.min(minX, x - w); maxX = Math.max(maxX, x + w); minZ = Math.min(minZ, z - w); maxZ = Math.max(maxZ, z + w); }
  const pin = h.pin || [main[main.length - 1][0], main[main.length - 1][1]];
  const way = main.slice(2).map(p => [p[0], p[1]]); way[way.length - 1] = pin.slice(); // aim stops: each bend, ending at the pin
  return { i, def: h, segs, main, pin, way, minX, maxX, minZ, maxZ, cx: (minX + maxX) / 2, cz: (minZ + maxZ) / 2, obst: (h.obst || []).map(o => ({ x: o[0], z: o[1], r: o[2] })), mov: h.mov || [], bowl: h.bowl || null };
}
const VI = { m: 0, y: 0 };
function volcInfo(c, x, z) { // how far (m < 0: inside) and what height the nearest platform has here
  let bm = 1e9, by = 0;
  for (const s of c.segs) {
    const dx = s.bx - s.ax, dz = s.bz - s.az, L2 = dx * dx + dz * dz; let t = L2 ? ((x - s.ax) * dx + (z - s.az) * dz) / L2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const m = Math.hypot(x - (s.ax + dx * t), z - (s.az + dz * t)) - (s.aw + (s.bw - s.aw) * t);
    if (m < bm) { bm = m; by = s.ay + (s.by - s.ay) * (t * t * (3 - 2 * t)); }
  }
  VI.m = bm; VI.y = by; return VI;
}
function volcHeight(x, z) {
  const c = VOLC.cur; if (!c) return 0;
  const i = volcInfo(c, x, z); let y = i.y;
  if (c.bowl && i.m < 0) { const [bx, bz, R, d] = c.bowl, q = Math.min(1, Math.hypot(x - bx, z - bz) / R); y -= d * (1 - q * q); }
  return i.m <= 0 ? y : y + (VOLC_DEEP - y) * sstep(0, .6, i.m);
}
function volcSurf(x, z) { const c = VOLC.cur; return c && volcInfo(c, x, z).m <= .04 ? 'green' : 'water'; } // lava plays as water: a penalty stroke and a drop
function volcMover(m, t) { const s = Math.sin(t * m.sp + m.ph); return [m.cx + m.ax * s, m.cz + m.az * s]; }
const volcLos = (c, a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let d = .3; d < L; d += .3) { const k = d / L; if (volcInfo(c, a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k).m > -.2) return false; } return true; };
function volcAimPoint() { // the farthest stop on the route that the ball can see from here: the bend you should aim at (the pin when it is in view)
  const c = VOLC.cur, b = [G.ball.x, G.ball.z]; if (!c) return null;
  for (let k = c.way.length - 1; k >= 0; k--) { const w = c.way[k]; if (Math.hypot(w[0] - b[0], w[1] - b[1]) < .6 && k < c.way.length - 1) continue; if (volcLos(c, b, w)) return { x: w[0], z: w[1], pin: k === c.way.length - 1 }; }
  return { x: c.pin[0], z: c.pin[1], pin: true };
}

/* ---------------- Wrapped game functions ---------------- */
{
  const baseH = heightAt, baseS = surfAt, baseWU = worldUpdate, baseSG = streamGrass, baseStep = stepBall, baseStop = ballStop, baseEnc = startEncounter, baseDone = holeDone, baseSave = roundSave, baseAim = enterAim, baseDrop = dropFromWater;
  heightAt = function (x, z) { return H && H.volc ? volcHeight(x, z) : baseH(x, z); };
  surfAt = function (x, z) { return H && H.volc ? volcSurf(x, z) : baseS(x, z); };
  worldUpdate = function (p, b) { if (H && H.volc) return; return baseWU(p, b); }; // no endless country inside a mountain
  streamGrass = function (c, b) { if (H && H.volc) return; return baseSG(c, b); };
  roundSave = function (o) { if (G.volc) return; return baseSave(o); }; // (no resume in the cavern: a reload starts the round again)
  dropFromWater = function () { if (!G.volc) return baseDrop(); G.ball.copy(G.shotFrom); }; // lava: back to where you putted from
  ballStop = function (res) { // lava sizzles instead of splashing
    if (!G.volc) return baseStop(res);
    const sp = sfx.splash; sfx.splash = () => { sfx.thud(); tone(180, .4, 'sawtooth', .08, -90); };
    try { baseStop(res); } finally { sfx.splash = sp; }
  };
  startEncounter = function (type, line) { // no cart rides in the cavern: the next shot (or the card) comes straight away
    if (!G.volc) return baseEnc(type, line);
    if (G.sim && G.sim.result === 'water') showMsg('SIZZLE! 🔥', 'Lava! +1 penalty stroke · back to where you putted from', 3);
    afterShot();
  };
  holeDone = function () { if (!G.volc) return baseDone(); volcHoleDone(); };
  enterAim = function () { baseAim(); if (G.volc && G.club === PUTTER) { const a = volcAimPoint(); if (a) G.aimYaw = yawTo(a.x - G.ball.x, a.z - G.ball.z); } };
  stepBall = function (dt) { // crystals are bumpers: the ball bounces off them (and off the sweeping ones)
    baseStep(dt); const s = G.sim; if (!G.volc || !s || s.mode !== 'roll' || G.state !== 'flight') return;
    const c = VOLC.cur, b = G.ball, list = c.obst.concat(c.mov.map(m => { const p = volcMover(m, VOLC.t); return { x: p[0], z: p[1], r: m.r }; }));
    for (const o of list) {
      const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz), R = o.r + BALL_R; if (d >= R || d < 1e-4) continue;
      const nx = dx / d, nz = dz / d, vn = s.vel.x * nx + s.vel.z * nz; b.x = o.x + nx * R; b.z = o.z + nz * R;
      if (vn < 0) { s.vel.x -= 1.85 * vn * nx; s.vel.z -= 1.85 * vn * nz; if (-vn > 1) { sfx.thud(); tone(1300 + Math.random() * 400, .12, 'triangle', .05); } }
    }
  };
}
{ // Free Drive flight: the crater is the way in (the cone's slopes stay solid, exactly as before)
  const baseFS = siFlightStep;
  siFlightStep = function (dt) {
    if (volcFlightStep(dt)) return; return baseFS(dt);
  };
  const baseTick = siTick;
  siTick = function (dt) { baseTick(dt); volcTick(dt); };
}
function volcFlightStep(dt) {
  if (VOLC.phase === 'fadeout') { FL.s *= Math.pow(.4, dt); FL.vy = -9; return true; } // sinking into the crater while the screen fades
  if (!siFdActive() || !VOL.group || !VOL.group.visible || VOLC.phase) return false;
  const dx = cart.pos.x - VOL.pos.x, dz = cart.pos.z - VOL.pos.z, y = cart.pos.y - VOL.pos.y, d = Math.hypot(dx, dz);
  if (d < VOLC_CRATER && y > VOL.H - 14 && (y < VOL.H + 1.5 || (y < VOL.H + 14 && FL.vy < -2))) { volcBegin(); return true; } // dip into the smoke from above (a descent inside the opening), or be below the lip
  return false;
}
const VOLC_CRATER = 15; // horizontal radius of the opening (the rim is 19; the outer slopes beyond it are as solid as ever)

/* ---------------- Getting in ---------------- */
function volcBegin() {
  if (VOLC.phase || VOLC.on) return;
  VOLC.phase = 'fadeout'; VOLC.t = 0; $('fade').style.opacity = 1; try { tone(70, 1.2, 'sawtooth', .1, -25); tone(110, 1.2, 'triangle', .07, -40, .1); } catch (e) {}
}
function volcSaveEnv() {
  if (VOLC.env) return;
  VOLC.env = { hs: hemi.color.clone(), hg: hemi.groundColor.clone(), hi: hemi.intensity, sc: sun.color.clone(), si: sun.intensity, fog: scene.fog.color.clone(), fd: scene.fog.density, sky: skyDome.visible, wg: W.group.visible, gf: GL_FAR.mesh.visible, gn: GL_NEAR.mesh.visible, ocean: ocean.visible, gull: gullGroup.visible };
}
function volcRestoreEnv() {
  const e = VOLC.env; if (!e) return; VOLC.env = null;
  hemi.color.copy(e.hs); hemi.groundColor.copy(e.hg); hemi.intensity = e.hi; sun.color.copy(e.sc); sun.intensity = e.si; scene.fog.color.copy(e.fog); scene.fog.density = e.fd;
  skyDome.visible = e.sky; W.group.visible = e.wg; GL_FAR.mesh.visible = e.gf; GL_NEAR.mesh.visible = e.gn; ocean.visible = e.ocean; gullGroup.visible = e.gull;
}
function volcEnter() {
  volcSaveEnv();
  VOLC.prev = { course: G.course, hole: G.hole, scores: G.scores, vsPaul: G.vsPaul, quick: G.quick };
  flightReset(); DRV.boat = false; DRV.air = 0; try { endFishing(); } catch (e) {} cart.v = 0; cart.group.visible = false; cart.active = false; document.body.classList.remove('driving'); seatGirl();
  try { $('driveHud').classList.remove('open'); } catch (e) {}
  SECRET_HOLES.splice(0, SECRET_HOLES.length, ...VOLC_HOLES); // curHoles() for the HUD and the card
  G.volc = true; G.course = 'secret'; G.scores = []; G.vsPaul = false; G.quick = false; G.enc = null; G.holed = false; G.pickUp = false; G.sim = null; G.range = false;
  hemi.color.setHex(0xb0603a); hemi.groundColor.setHex(0xff5a1a); hemi.intensity = .55; sun.color.setHex(0xff9a5a); sun.intensity = .5; scene.fog.color.setHex(0x1a0905); scene.fog.density = LOWQ ? .016 : .011;
  skyDome.visible = false; W.group.visible = false; GL_FAR.mesh.visible = false; GL_NEAR.mesh.visible = false; ocean.visible = false; gullGroup.visible = false;
  VOLC.on = true; VOLC.t = 0; document.body.classList.add('volcOn'); volcStartHole(0);
  showMsg('Inside the volcano! 🌋', 'The secret putting course · 18 holes · exit any time', 4.5);
  VOLC.phase = 'fadein'; $('fade').style.opacity = 0; VOLC.pt = 0; volcBar();
}

/* ---------------- Building a hole ---------------- */
function volcTex(kind) {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = rng(kind === 'lava' ? 5 : 9);
  if (kind === 'lava') {
    x.fillStyle = '#9e2600'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 90; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 8 + r() * 26); const q = r(), px = r() * S, py = r() * S; g.addColorStop(0, q < .35 ? 'rgba(255,214,90,.9)' : q < .75 ? 'rgba(255,128,18,.8)' : 'rgba(60,12,4,.75)'); g.addColorStop(1, 'rgba(255,100,0,0)'); x.save(); x.translate(px, py); x.fillStyle = g; for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { x.save(); x.translate(ox, oy); x.fillRect(-40, -40, 80, 80); x.restore(); } x.restore(); }
  } else {
    x.fillStyle = '#2b211d'; x.fillRect(0, 0, S, S);
    for (let i = 0; i < 700; i++) { x.fillStyle = r() < .5 ? 'rgba(70,52,44,.4)' : 'rgba(10,6,5,.45)'; x.fillRect(r() * S, r() * S, 2 + r() * 14, 2 + r() * 5); }
    for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(255,${100 + (r() * 80 | 0)},20,${.35 + r() * .4})`; x.lineWidth = 1 + r() * 2; x.beginPath(); let px = r() * S, py = r() * S; x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += (r() - .5) * 40; py += 8 + r() * 26; x.lineTo(px, py); } x.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
}
const VOLC_CRYS = [0x35e0ff, 0xff4fd8, 0xffc23a, 0x7dff6a];
function volcCrystal(r, col, tall) { // a small cluster: one tall point and two leaning ones
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: new THREE.Color(col).multiplyScalar(.55), emissive: col, emissiveIntensity: .42, roughness: .3, flatShading: true });
  const add = (rad, hh, ox, oz, lx, lz) => { const k = new THREE.Mesh(new THREE.ConeGeometry(rad, hh, 5), m); k.position.set(ox, hh / 2 - .1, oz); k.rotation.set(lx, 0, lz); g.add(k); };
  add(r * .7, tall, 0, 0, 0, 0); add(r * .45, tall * .62, r * .55, r * .2, .2, -.25); add(r * .4, tall * .5, -r * .5, -r * .3, -.25, .25); g.userData.mat = m; return g;
}
function volcBuildHole(c, grp) {
  const low = LOWQ, r = rng(c.i * 17 + 3), cell = low ? .85 : .6, pad = 6, mw = 5;
  const x0 = c.minX - pad, x1 = c.maxX + pad, z0 = c.minZ - pad, z1 = c.maxZ + pad, nx = Math.ceil((x1 - x0) / cell), nz = Math.ceil((z1 - z0) / cell);
  // the floor: basalt platforms, glowing at the lava's edge, a polished pad round the pin
  const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); geo.rotateX(-Math.PI / 2); geo.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const pa = geo.attributes.position, col = new Float32Array(pa.count * 3);
  for (let k = 0; k < pa.count; k++) {
    const x = pa.getX(k), z = pa.getZ(k), y = volcHeight(x, z); pa.setY(k, y); const m = volcInfo(c, x, z).m, n = vnoise(x * 1.7, z * 1.7) * .5 + .5;
    let R = .11 + n * .07, Gc = .09 + n * .05, B = .085 + n * .045;
    if (Math.hypot(x - c.pin[0], z - c.pin[1]) < 3.2) { R *= 1.35; Gc *= 1.45; B *= 1.6; } // the polished green
    const glow = sstep(.55, -.05, Math.abs(m + .1)) * (m > -.9 ? 1 : 0); R += (.95 - R) * glow * .85; Gc += (.34 - Gc) * glow * .85; B += (.04 - B) * glow * .85;
    col[k * 3] = R; col[k * 3 + 1] = Gc; col[k * 3 + 2] = B;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
  const floor = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: .05 })); floor.receiveShadow = !low; grp.add(floor);
  // the lava lake
  const lt = volcTex('lava'); lt.repeat.set(10, 10); VOLC.lava = lt;
  const lava = new THREE.Mesh(new THREE.PlaneGeometry(180, 180), new THREE.MeshBasicMaterial({ map: lt, color: 0xffb070 })); lava.rotation.x = -Math.PI / 2; lava.position.set(c.cx, VOLC_LAVA_Y, c.cz); grp.add(lava);
  // the cavern: walls, a ceiling, stalactites, rock spires standing in the lava, crystals
  const rt = volcTex('rock'); rt.repeat.set(8, 2);
  const wall = new THREE.Mesh(new THREE.CylinderGeometry(62, 62, 46, low ? 18 : 28, 1, true), new THREE.MeshBasicMaterial({ map: rt, color: 0x9a8070, side: THREE.BackSide })); wall.position.set(c.cx, 8, c.cz); grp.add(wall);
  const ceil = new THREE.Mesh(new THREE.CircleGeometry(62, low ? 18 : 28), new THREE.MeshBasicMaterial({ color: 0x2a1812, side: THREE.DoubleSide })); ceil.rotation.x = Math.PI / 2; ceil.position.set(c.cx, 30, c.cz); grp.add(ceil);
  const rock = new THREE.MeshStandardMaterial({ color: 0x2c211c, roughness: .95, flatShading: true, emissive: 0x2a0c02, emissiveIntensity: .6 });
  const far = (x, z, e = 7) => volcInfo(c, x, z).m > e;
  const NS = low ? 9 : 16;
  for (let n = 0; n < NS; n++) { const a = r() * 6.283, d = 14 + r() * 40, h = 4 + r() * 9, k = new THREE.Mesh(new THREE.ConeGeometry(1 + r() * 2.2, h, 6), rock); k.rotation.x = Math.PI; k.position.set(c.cx + Math.cos(a) * d, 30 - h / 2 + .5, c.cz + Math.sin(a) * d); grp.add(k); } // stalactites
  for (let n = 0, tries = 0; n < (low ? 7 : 13) && tries < 200; tries++) { const a = r() * 6.283, d = 12 + r() * 38, x = c.cx + Math.cos(a) * d, z = c.cz + Math.sin(a) * d; if (!far(x, z, 6)) continue; n++; const h = 5 + r() * 11, k = new THREE.Mesh(new THREE.ConeGeometry(1.4 + r() * 2.6, h, 6), rock); k.position.set(x, VOLC_LAVA_Y + h / 2 - .6, z); grp.add(k); } // spires in the lava
  const decor = []; for (let n = 0, tries = 0; n < (low ? 10 : 22) && tries < 400; tries++) { const a = r() * 6.283, d = 5 + r() * 34, x = c.cx + Math.cos(a) * d, z = c.cz + Math.sin(a) * d; if (!far(x, z, 2.2)) continue; n++; decor.push([x, z, .4 + r() * .6, VOLC_CRYS[n % 4]]); }
  VOLC.decor = decor.map(([x, z, s, cl]) => { const g = volcCrystal(s, cl, 1.3 + s * 2.6); g.position.set(x, VOLC_LAVA_Y - .1, z); g.rotation.y = r() * 6; grp.add(g); return g; });
  // bridges: planks across every narrow stretch
  const plank = new THREE.MeshStandardMaterial({ color: 0x7a5232, roughness: .9 }), rope = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 1 });
  for (const s of c.segs) {
    if (s.aw > 1.15 || s.bw > 1.15) continue; const dx = s.bx - s.ax, dz = s.bz - s.az, L = Math.hypot(dx, dz), ang = Math.atan2(dx, dz), n = Math.floor(L / .55);
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .08, .46), plank, n), d = new THREE.Object3D();
    for (let k = 0; k < n; k++) { const u = (k + .5) / n, y = s.ay + (s.by - s.ay) * u; d.position.set(s.ax + dx * u, y + .045, s.az + dz * u); d.rotation.set(0, ang, 0); d.scale.set((s.aw + (s.bw - s.aw) * u) * 2 + .25, 1, 1); d.updateMatrix(); im.setMatrixAt(k, d.matrix); }
    im.castShadow = !low; grp.add(im);
    for (let k = 0; k <= Math.floor(L / 2.5); k++) for (const sd of [-1, 1]) { const u = Math.min(1, k * 2.5 / L), w = s.aw + (s.bw - s.aw) * u + .12, post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .06, .5, 6), rope), tip = new THREE.Mesh(new THREE.SphereGeometry(.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffa040 }));
      post.position.set(s.ax + dx * u + Math.cos(ang) * w * sd, s.ay + (s.by - s.ay) * u + .25, s.az + dz * u - Math.sin(ang) * w * sd); tip.position.copy(post.position); tip.position.y += .3; grp.add(post, tip); }
  }
  // crystal bumpers and sweeping ones (the physics is in the stepBall wrapper above)
  c.obst.forEach((o, k) => { const g = volcCrystal(o.r, VOLC_CRYS[k % 4], o.r * 2.6 + .8); g.position.set(o.x, volcHeight(o.x, o.z), o.z); g.rotation.y = k; grp.add(g); });
  VOLC.movers = c.mov.map((m, k) => { const g = volcCrystal(m.r, 0xff4fd8, m.r * 2.6 + .8); grp.add(g); return { g, m }; });
  // tee markers and a ring of ember light round the pin
  for (const sx of [-1.4, 1.4]) { const k = new THREE.Mesh(new THREE.SphereGeometry(.09, 12, 8), new THREE.MeshStandardMaterial({ color: 0xc81e1e, roughness: .3, emissive: 0x400000 })); k.position.set(sx, volcHeight(sx, 1) + .09, 1); grp.add(k); }
  const ring = new THREE.Mesh(new THREE.RingGeometry(.3, .42, 28), new THREE.MeshBasicMaterial({ color: 0xffd36a, transparent: true, opacity: .55, depthWrite: false, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.set(c.pin[0], volcHeight(c.pin[0], c.pin[1]) + .05, c.pin[1]); grp.add(ring); VOLC.ring = ring;
  // embers rising from the lava
  const NE = low ? 28 : 70, ep = new Float32Array(NE * 3), eg = new THREE.BufferGeometry(); for (let k = 0; k < NE; k++) { ep[k * 3] = c.cx + (r() - .5) * 60; ep[k * 3 + 1] = r() * 22; ep[k * 3 + 2] = c.cz + (r() - .5) * 60; }
  eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); const em = new THREE.Points(eg, new THREE.PointsMaterial({ color: 0xff9a3a, size: .35, transparent: true, opacity: .85, depthWrite: false })); em.frustumCulled = false; grp.add(em); VOLC.embers = em;
}
function volcLoadHole(i) {
  if (holeGroup) { scene.remove(holeGroup); holeGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); }); }
  holeGroup = new THREE.Group(); scene.add(holeGroup);
  const d = VOLC_HOLES[i], c = volcCompile(d, i); VOLC.cur = c; VOLC.hole = i;
  const gr = Math.max(...c.main.slice(-2).map(p => p[2]));
  H = { name: d.name, par: d.par, tag: d.tag, pin: c.pin.slice(), green: [c.pin[0], c.pin[1], gr], fw: 3, fairway: [[0, 0], c.pin.slice()], aim: c.pin.slice(), bunkers: [], water: [], bunkerBlobs: [], waterBlobs: [], hills: [], cartPath: [], farTrees: [], stacks: [],
    seed: 600 + i, camLift: 0, teeLift: 0, volc: true, drive: false, isle: false, coastal: false, seaY: -50, waterLevels: [], b: { minX: -80, maxX: 80, minZ: -40, maxZ: 90, W: 160, Hh: 130 }, ob: { minX: -80, maxX: 80, minZ: -40, maxZ: 90 }, tex: null };
  H.length = Math.round(Math.hypot(c.pin[0], c.pin[1])); trees = []; H.pinV = new V3(c.pin[0], volcHeight(c.pin[0], c.pin[1]), c.pin[1]);
  hillMeshes.forEach(m => m.visible = false); setSurf(false); gullGroup.visible = false;
  volcBuildHole(c, holeGroup); buildPin(holeGroup, i); holeEnv('volc', i); H.wind = { mph: 0, yaw: 0, x: 0, z: 0 }; H.tilt.g *= .4; // (no wind underground) // (gentle breaks: a bridge must stay possible)
}
function volcStartHole(i) {
  G.hole = i; volcLoadHole(i); G.strokes = 0; G.ballHidden = false; G.holed = false; G.pickUp = false; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.club = PUTTER;
  const a = volcAimPoint(); G.aimYaw = yawTo(a.x - G.ball.x, a.z - G.ball.z); Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); cam.roll = 0;
  showMsg(`Hole ${i + 1}: ${H.name}`, `Par ${H.par} · ${H.length} yds<br>${H.tag}`, 3.6); enterAim();
}

/* ---------------- Scorecard, best score, leaving ---------------- */
const volcTotal = () => G.scores.reduce((s, v) => s + (v || 0), 0);
function volcCardHtml(kind) {
  let rows = '', tp = 0, ts = 0; VOLC_HOLES.forEach((h, i) => { const sc = G.scores[i]; tp += sc != null ? h.par : 0; if (sc != null) ts += sc; const rel = sc != null ? sc - h.par : null; rows += `<tr><td>${i + 1}. ${h.name}</td><td>${h.par}</td><td class="${rel < 0 ? 'under' : rel > 0 ? 'over' : ''}">${sc ?? '–'}</td></tr>`; });
  const done = G.scores.filter(v => v != null).length, rel = ts - tp, best = VOLC.best;
  const title = kind === 'final' ? 'Volcano round complete! 🌋' : kind === 'peek' ? 'Scorecard 🌋' : `Hole ${G.hole + 1} done 🌋`;
  let note = `${done} of 18 holes played`; if (kind === 'final') { const pars = volcPars(), nb = VOLC.newBest; note = `${ts} strokes (par ${pars}, ${relName(ts - pars)})` + (nb ? ' · <b>New best!</b>' : ''); }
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
  VOLC.on = false; VOLC.phase = ''; VOLC.peek = false; G.volc = false; G.sim = null; G.enc = null; G.holed = false; G.pickUp = false; VOLC.cur = null; VOLC.movers = [];
  SECRET_HOLES.splice(0, SECRET_HOLES.length, ...VOLC_SECRET_SAVE); const p = VOLC.prev; if (p) { G.course = p.course; G.hole = p.hole; G.scores = p.scores; G.vsPaul = p.vsPaul; G.quick = p.quick; }
  $('card').classList.add('hidden'); $('meterWrap').classList.add('hidden'); try { tracerEnd(); } catch (e) {} breakGroup.visible = false; volcRestoreEnv(); if (VOLC.bar) VOLC.bar.classList.remove('on');
}
function volcExitFly() { // back out through the crater: Free Drive, in the air above the volcano
  if (!VOLC.on || VOLC.phase === 'out') return; VOLC.phase = 'out'; VOLC.t = 0; $('fade').style.opacity = 1;
}
function volcFinishFly() {
  volcLeave(); siLoadHome(); G.state = 'drive';
  if (VOL.pos) { cart.pos.set(VOL.pos.x + 70, VOL.pos.y + VOL.H + 28, VOL.pos.z); cart.h = -Math.PI / 2; cam.pos.set(cart.pos.x + 9, cart.pos.y + 3, cart.pos.z); }
  VOLC.phase = ''; $('fade').style.opacity = 0; showMsg('Back out of the volcano! 🌋', 'Fly west to the coast, or dive back into the crater', 3.4);
}
function volcExitTitle() { // Exit to title from any hole
  if (!VOLC.on) return; $('fade').style.opacity = 0; volcLeave(); try { hideDrinkMenu(); } catch (e) {} $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden'); cart.v = 0; exitDrive();
}

/* ---------------- The buttons ---------------- */
function volcBar() {
  if (VOLC.bar) return VOLC.bar;
  const st = document.createElement('style'); st.textContent = `#volcBar { position: fixed; left: 50%; top: max(8px, env(safe-area-inset-top)); transform: translateX(-50%); z-index: 8; display: none; gap: 8px; flex-wrap: wrap; justify-content: center; max-width: calc(100vw - 16px); pointer-events: none; }
body.volcOn #drinkBtn { display: none !important; } /* no drinks cart in the cavern: it covered the Putter card */
#volcBar.on { display: flex; } #volcBar button { pointer-events: auto; min-height: 40px; padding: 0 14px; border-radius: 20px; border: 1px solid rgba(255,255,255,.4); background: linear-gradient(180deg, rgba(255,120,50,.92), rgba(170,40,20,.92)); color: #fff; font: 800 14px var(--display, system-ui); cursor: pointer; text-shadow: 0 1px 2px rgba(0,0,0,.4); }
.volcBtns { display: flex; flex-wrap: wrap; gap: 8px; justify-content: center; margin-top: 10px; } .volcBtns button.go { padding: 10px 18px; font-size: 17px; }`; document.head.appendChild(st);
  const bar = document.createElement('div'); bar.id = 'volcBar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Volcano course');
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
  if (VOLC.phase === 'fadeout') { if (VOLC.t > .7) volcEnter(); return; }
  if (VOLC.phase === 'out') { if (VOLC.t > .55) volcFinishFly(); return; }
  if (VOLC.phase === 'fadein') { VOLC.pt += dt; if (VOLC.pt > .6) VOLC.phase = ''; }
  const bar = volcBar(), show = VOLC.on && G.state !== 'title' && VOLC.phase !== 'out' && $('card').classList.contains('hidden'); bar.classList.toggle('on', !!show);
  if (show && document.body.classList.contains('touch')) { let low = 0; for (const id of ['tl', 'tr']) { const el = $(id), r = el.getBoundingClientRect(); if (el.offsetParent !== null && r.height) low = Math.max(low, r.bottom); } bar.style.top = (low ? low + 6 : 8) + 'px'; } else bar.style.top = '';
  if (VOLC.lava) { VOLC.lava.offset.x += dt * .012; VOLC.lava.offset.y += dt * .007; }
  for (const mv of VOLC.movers) { const p = volcMover(mv.m, VOLC.t); mv.g.position.set(p[0], volcHeight(p[0], p[1]), p[1]); mv.g.rotation.y += dt * 1.4; }
  const pul = .6 + .35 * Math.sin(VOLC.t * 3); (VOLC.decor || []).forEach((g, k) => { g.userData.mat.emissiveIntensity = .38 + .22 * Math.sin(VOLC.t * 2 + k); });
  if (VOLC.ring) VOLC.ring.material.opacity = pul * .7;
  if (VOLC.embers) { const p = VOLC.embers.geometry.attributes.position; for (let k = 0; k < p.count; k++) { let y = p.getY(k) + dt * (1.2 + (k % 5) * .35); if (y > 24) y = -.5; p.setY(k, y); p.setX(k, p.getX(k) + Math.sin(VOLC.t + k) * dt * .4); } p.needsUpdate = true; }
}
window.VOLC = VOLC;
