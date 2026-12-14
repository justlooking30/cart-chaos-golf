'use strict';
// Difficulty levels, the shot tracer and the driving range.

/* ---------------- Difficulty levels ---------------- */
/* meter: speed multiplier; zone: half-width of the white zone; err: scales direction error; curve: scales hook/slice curve;
   shank: |err| above this is a shank; roughDecel: ball slowdown in the rough (lower rolls further).
   chase: warn = seconds Daisy shakes her finger before the hunt; speed = her top speed while she sees you; lost = her speed while she
   has lost you; fill = how much faster the hide meter fills; see = distance at which she spots you even behind a tree; steal = how close
   you must be to grab her cart; stealV = the fastest she may be going for that; slowR/slowV = she eases down to slowV inside slowR
   (a window to steal the cart); tree = how near a trunk counts as cover; glow = softly light up the nearest tree as a hint. */
const DIFFS = {
  easy:   { dist: 1.07, meter: .65, zone: .09,  err: .6, curve: .7,  shank: .85, roughDecel: .75, chase: { warn: 5,   speed: 8.5,  lost: 4,   fill: 2.4, see: 3,   steal: 5,   stealV: 6.5, slowR: 9, slowV: 3.7, tree: 4.5, glow: true } },
  normal: { dist: 1, meter: 1,   zone: .035, err: 1,  curve: 1,   shank: .75, roughDecel: 1,   chase: { warn: 3.6, speed: 10.5, lost: 4.5, fill: 1.5, see: 3.5, steal: 3.8, stealV: 5.4, slowR: 7, slowV: 4.4, tree: 4,   glow: false } },
  pro:    { dist: .95, meter: 1.3, zone: .02,  err: 1,  curve: 1.35, shank: .75, roughDecel: 1,  chase: { warn: 2.2, speed: 12.5, lost: 5,   fill: 1,   see: 3.5, steal: 2.8, stealV: 4.5, slowR: 0, slowV: 0,   tree: 3.5, glow: false } },
};
const dset = () => DIFFS[G.diff] || DIFFS.easy;
const clubCarry = i => CLUBS[i].carry * (i === PUTTER ? 1 : dset().dist); // full-swing carry in yards at this difficulty (Easy a bit longer, Pro a bit shorter)
G.diff = 'easy'; G.tracer = true;
try { const d = localStorage.getItem('ccg-diff'); if (Object.prototype.hasOwnProperty.call(DIFFS, d)) G.diff = d; } catch (e) {}
try { if (localStorage.getItem('ccg-tracer') === 'off') G.tracer = false; } catch (e) {}
function setDiff(d) {
  if (!DIFFS[d]) return; G.diff = d; try { localStorage.setItem('ccg-diff', d); } catch (e) {}
  document.querySelectorAll('.diffBtn').forEach(o => { o.classList.toggle('on', o.dataset.diff === d); o.setAttribute('aria-checked', o.dataset.diff === d); });
}
function setTracer(on) {
  G.tracer = on; try { localStorage.setItem('ccg-tracer', on ? 'on' : 'off'); } catch (e) {}
  const b = $('tracerBtn'); b.classList.toggle('on', on); b.textContent = on ? 'On' : 'Off'; b.setAttribute('aria-checked', on);
}
document.querySelectorAll('.diffBtn').forEach(b => b.onclick = () => setDiff(b.dataset.diff));
$('tracerBtn').onclick = () => setTracer(!G.tracer);
setDiff(G.diff); setTracer(G.tracer);

/* ---------------- Shot tracer: one reusable camera-facing ribbon ---------------- */
const TR = { MAXP: 800, n: 0, alpha: 0, hold: 0, active: false, ended: false, pts: new Float32Array(800 * 3) };
const trGeo = new THREE.BufferGeometry();
trGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TR.MAXP * 6), 3).setUsage(THREE.DynamicDrawUsage));
trGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TR.MAXP * 6), 3).setUsage(THREE.DynamicDrawUsage));
{ const idx = new Uint16Array((TR.MAXP - 1) * 6); for (let i = 0; i < TR.MAXP - 1; i++) idx.set([2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2], i * 6); trGeo.setIndex(new THREE.BufferAttribute(idx, 1)); }
trGeo.setDrawRange(0, 0);
const trMesh = new THREE.Mesh(trGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
trMesh.frustumCulled = false; trMesh.visible = false; trMesh.renderOrder = 5; scene.add(trMesh);
trMesh.material.depthTest = true; trMesh.material.polygonOffset = true; trMesh.material.polygonOffsetFactor = -2;
function tracerPush(p) {
  if (TR.n >= TR.MAXP) return;
  if (TR.n > 0) { const o = (TR.n - 1) * 3; if (Math.hypot(p.x - TR.pts[o], p.y + .15 - TR.pts[o + 1], p.z - TR.pts[o + 2]) < .5) return; }
  TR.pts.set([p.x, p.y + .15, p.z], TR.n * 3); TR.n++;
}
function tracerBegin() { TR.n = 0; TR.alpha = 1; TR.hold = 0; TR.active = true; TR.ended = false; TR.side = null; tracerPush(G.ball); }
function tracerKill() { TR.active = false; TR.ended = false; TR.n = 0; trMesh.visible = false; trGeo.setDrawRange(0, 0); }
function tracerSample(p, s) { if (TR.active && !TR.ended && (s.mode === 'air' || s.putt)) tracerPush(p); }
function tracerEnd() { if (!TR.active || TR.ended) return; const s = G.sim; tracerPush(s && s.land ? s.land : G.ball); TR.ended = true; TR.hold = .35; TR.fade = 1.65; } // gone about 2 s after the ball stops
const trSide = new V3(), trTan = new V3(), trView = new V3(), trPrev = new V3(), trUp = new V3(0, 1, 0);
function tracerUpdate(dt) {
  if (!TR.active) return;
  if (G.state === 'aim' || G.state === 'title' || G.state === 'drive') { tracerKill(); return; } // never carry over into the next aim
  if (TR.ended) { TR.hold -= dt; if (TR.hold < 0) { TR.alpha = 1 + TR.hold / TR.fade; if (TR.alpha <= 0) { tracerKill(); return; } } }
  if (TR.n < 2 || !G.tracer) { trMesh.visible = false; return; }
  const pa = trGeo.attributes.position.array, ca = trGeo.attributes.color.array, P = TR.pts, n = TR.n;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3, o = i * 3;
    trTan.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]);
    trView.set(P[o] - cam.pos.x, P[o + 1] - cam.pos.y, P[o + 2] - cam.pos.z); const dist = trView.length();
    // ribbon width runs across the path as the camera sees it; where the path points almost straight at the camera (the apex of a shot
    // seen from behind) that direction collapses, so fall back to the sideways direction and keep the ribbon from flipping
    trSide.crossVectors(trTan, trView); const cl = trSide.length(), tl = trTan.length() * dist;
    if (cl < tl * .25) { trSide.crossVectors(trTan, trUp); if (trSide.lengthSq() < 1e-9) trSide.set(1, 0, 0); }
    trSide.normalize(); if (i > 0 && trSide.dot(trPrev) < 0) trSide.negate(); trPrev.copy(trSide);
    const w = clamp(dist * .0035, .05, 1.1) * .5;
    pa.set([P[o] - trSide.x * w, P[o + 1] - trSide.y * w, P[o + 2] - trSide.z * w, P[o] + trSide.x * w, P[o + 1] + trSide.y * w, P[o + 2] + trSide.z * w], i * 6);
    const t = i / (n - 1), k = (.25 + .5 * t * t) * TR.alpha; // dim, orange tail fading in toward a warm yellow head (kept soft so it never washes out the sky)
    const r = k, g = k * (.4 + .45 * t), bl = k * (.08 + .3 * t * t * t);
    const pc = (typeof cbpTracerRGB === 'function' && cbpTracerRGB(t, k)) || (typeof progTracerRGB === 'function' && progTracerRGB(t, k)); // a tracer colour unlocked by a golf goal (progress.js)
    ca.set(pc ? [pc[0], pc[1], pc[2], pc[0], pc[1], pc[2]] : [r, g, bl, r, g, bl], i * 6);
  }
  trGeo.attributes.position.needsUpdate = true; trGeo.attributes.color.needsUpdate = true;
  trGeo.setDrawRange(0, (n - 1) * 6); trMesh.visible = true;
}

/* ---------------- Aim guide: a bolder line, ring and pole so it shows up on the pale tee box and over the range turf ---------------- */
const aimPole = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe45a, transparent: true, opacity: .7, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false }));
aimPole.renderOrder = 6; aimPole.visible = false; scene.add(aimPole);
aimRing.material.color.set(0xffe45a); aimRing.material.opacity = .9; aimRing.material.depthTest = false; aimRing.renderOrder = 6;
/* The target line: one continuous glowing ribbon from the ball to the ring, laid on the terrain (three vertices across, so its edges are soft),
   fading toward the target. One mesh and one geometry, rebuilt only when the ball, the aim or the club changes. */
const AIM_SEG = 170, aimLineGeo = new THREE.BufferGeometry();
aimLineGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((AIM_SEG + 1) * 9), 3).setUsage(THREE.DynamicDrawUsage));
aimLineGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array((AIM_SEG + 1) * 9), 3).setUsage(THREE.DynamicDrawUsage));
{ const idx = []; for (let i = 0; i < AIM_SEG; i++) { const a = i * 3, b = a + 3; idx.push(a, a + 1, b, a + 1, b + 1, b, a + 1, a + 2, b + 1, a + 2, b + 2, b + 1); } aimLineGeo.setIndex(idx); }
aimLineGeo.setDrawRange(0, 0);
const aimLine = new THREE.Mesh(aimLineGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false }));
aimLine.renderOrder = 6; aimLine.frustumCulled = false; aimLine.visible = false; scene.add(aimLine);
let aimLineKey = '';
function aimLineBuild(ex, ez) {
  const P = aimLineGeo.attributes.position.array, C = aimLineGeo.attributes.color.array, bx = G.ball.x, bz = G.ball.z, L = Math.hypot(ex - bx, ez - bz) || 1, dx = (ex - bx) / L, dz = (ez - bz) / L, nx = -dz, nz = dx, putt = G.club === PUTTER;
  const n = clamp(Math.round(L / (putt ? .5 : 1.5)), 6, AIM_SEG); let o = 0;
  for (let i = 0; i <= n; i++) {
    const t = i / n, d = t * L, x = bx + dx * d, z = bz + dz * d, w = putt ? .05 : Math.min(.13 + d * .0032, .7), // half-width: about .3 m across at the ball, widening with distance so it still reads far down the hole
       y = heightAt(x, z) + .1 + (putt ? 0 : Math.min(.25, d * .004)); // a little lift so hills and grass never swallow it
    const k = 1.1 - .6 * t, cr = 1 * k, cg = .85 * k, cb = .4 * k; // warm gold, dimming toward the target
    for (const [side, glow] of [[-1, .25], [0, 1], [1, .25]]) { P[o] = x + nx * w * side; P[o + 1] = side ? heightAt(x + nx * w * side, z + nz * w * side) + .1 + (putt ? 0 : Math.min(.25, d * .004)) : y; P[o + 2] = z + nz * w * side; C[o] = cr * glow; C[o + 1] = cg * glow; C[o + 2] = cb * glow; o += 3; }
  }
  aimLineGeo.setDrawRange(0, n * 12); aimLineGeo.attributes.position.needsUpdate = true; aimLineGeo.attributes.color.needsUpdate = true;
}
function aimGuideUpdate(show) { // after main.js has placed the ring: the line, and the ring and pole sized to read at any range
  aimPole.visible = show; aimLine.visible = show; if (!show) return;
  { const key = [G.ball.x.toFixed(2), G.ball.z.toFixed(2), aimRing.position.x.toFixed(2), aimRing.position.z.toFixed(2), G.club].join(); if (key !== aimLineKey) { aimLineKey = key; aimLineBuild(aimRing.position.x, aimRing.position.z); } }
  const rd = cam.pos.distanceTo(aimRing.position); aimRing.scale.setScalar(G.club === PUTTER ? .15 : Math.max(aimRing.scale.x, rd * .02));
  let ph = G.club === PUTTER ? 1.5 : clamp(rd * .05, 3, 10);
  if (G.club !== PUTTER) { // blind shot: rise above whatever terrain hides the ring, up to 14 yd, so the line is still readable; open holes keep the short column
    const rx = aimRing.position.x, rz = aimRing.position.z, ry = aimRing.position.y, cx = cam.pos.x, cy = cam.pos.y, cz = cam.pos.z; let top = ry + ph;
    for (let i = 1; i < 24; i++) { const t = i / 24, h = heightAt(cx + (rx - cx) * t, cz + (rz - cz) * t) + 1.2; if (h > cy) top = Math.max(top, cy + (h - cy) / t); }
    ph = top - ry > ph + .01 ? clamp(top - ry + 6, ph, 14) : ph; // blocked: clear the terrain and show a few yards of column above it
  }
  aimPole.scale.set(Math.max(.8, rd * .022), ph, Math.max(.8, rd * .022)); aimPole.position.set(aimRing.position.x, aimRing.position.y + ph / 2, aimRing.position.z);
}

/* ---------------- Driving range ---------------- */
const RANGE_TARGETS = [[50, -16, 8], [100, 18, 10], [150, -6, 12], [200, 22, 14], [250, -14, 16]]; // [yards, x, radius]
const RANGE_HOLE = { name: 'Driving Range', par: 0, pin: [-6, 150], green: [-6, 150, 12], fw: 40, fairway: [[0, 20], [0, 330]], bunkers: [], water: [], seed: 5, range: true,
  targets: RANGE_TARGETS.map(([yd, x, r]) => [x, yd, r, yd]) };
const RANGE_LINES = ['Nice swinging, hon!', 'Look at you, a natural!', 'Here, a little something to keep you going.', 'You are doing great out here!', 'That one looked pretty from back here.'];
function paintRangeTargets(circle, tex, idc) { // yardage target greens, painted into the course texture and id map
  for (const [x, z, r] of H.targets) { circle(x, z, r + 2.5, tex ? '#4a8430' : idc(110)); circle(x, z, r, tex ? '#5aa03c' : idc(160)); }
}
function signTex(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160; const g = c.getContext('2d');
  g.fillStyle = '#f4f1e6'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#1d4a2c'; g.fillRect(8, 8, 240, 144);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 92px Fredoka, Trebuchet MS, sans-serif'; g.fillText(text, 128, 66);
  g.font = '700 28px Fredoka, Trebuchet MS, sans-serif'; g.fillStyle = '#ffd24a'; g.fillText('YARDS', 128, 126);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
function buildRange() { // mat, target rings and flags, distance signs; trees, fairway and sky come from loadHole
  const grp = holeGroup, hy = (x, z) => heightAt(x, z);
  const mat = new THREE.Mesh(new THREE.BoxGeometry(2.6, .06, 3.2), M(0x0f4a22, { roughness: .95 })); mat.position.set(0, hy(0, 0) + .03, 0); mat.receiveShadow = true; grp.add(mat);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(2.8, .05, 3.4), M(0xe9e4d2, { roughness: .9 })); edge.position.set(0, hy(0, 0) + .015, 0); grp.add(edge);
  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(.28, .22, .45, 14), M(0xd8222f, { roughness: .6 })); bucket.position.set(2.2, hy(2.2, .6) + .22, .6); bucket.castShadow = true; grp.add(bucket);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: true });
  const flagCols = [0xffd24a, 0xff5fa2, 0xd8222f, 0x4aa8ff, 0xffffff];
  H.targets.forEach(([tx, tz, tr, yd], k) => {
    for (const f of [.3, .62, .96]) { // conform each ring to the ground so it never clips
      const ring = new THREE.RingGeometry(tr * f - tr * .05, tr * f, 64); ring.rotateX(-Math.PI / 2); ring.translate(tx, 0, tz);
      const pa = ring.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, hy(pa.getX(i), pa.getZ(i)) + .07);
      const m = new THREE.Mesh(ring, ringMat); grp.add(m);
    }
    if (tx === H.pin[0] && tz === H.pin[1]) return; // the standard pin and flag already stand here
    const py = hy(tx, tz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 3.6, 6), M(0xffffff)); pole.position.set(tx, py + 1.8, tz); grp.add(pole);
    const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(1.8, -.55); shape.lineTo(0, -1.1);
    const fl = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshStandardMaterial({ color: flagCols[k % flagCols.length], side: THREE.DoubleSide, roughness: .8 })); fl.position.set(tx, py + 3.58, tz); grp.add(fl);
  });
  const postGeo = new THREE.CylinderGeometry(.07, .07, 2.4, 6), postMat = M(0x8a6a44, { roughness: .9 }), boardGeo = new THREE.PlaneGeometry(3.4, 2.1);
  for (let yd = 50; yd <= 300; yd += 50) {
    const tex = signTex(String(yd)), bm = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
    for (const sx of [-1, 1]) {
      const x = sx * (H.fw + 4), y = hy(x, yd);
      const post = new THREE.Mesh(postGeo, postMat); post.position.set(x, y + 1.2, yd); post.castShadow = true; grp.add(post);
      const board = new THREE.Mesh(boardGeo, bm); board.position.set(x, y + 2.6, yd); board.rotation.y = Math.PI + sx * .35; grp.add(board); // angled in toward the tee
    }
  }
}
function rangeHudUpdate() {
  const R = G.rng, last = R.shots[R.shots.length - 1];
  const offTxt = o => Math.abs(o) < .5 ? 'on line' : Math.abs(o).toFixed(0) + ' ' + (o > 0 ? 'R' : 'L');
  const offLong = o => Math.abs(o) < .5 ? 'dead on line' : Math.abs(o).toFixed(0) + ' yd ' + (o > 0 ? 'right' : 'left') + ' of line';
  $('rQuick').innerHTML = last ? `<b>${last.carry}</b> carry · <b>${last.total}</b> total · ${offTxt(last.off)}` : 'Hit a ball'; // slim touch bar
  const hud = $('rangeHud'); if (last) { hud.classList.remove('flash'); void hud.offsetWidth; hud.classList.add('flash'); } // the full readout shows briefly after each shot
  $('rLast').innerHTML = last ? `<b>${last.carry}</b> carry · <b>${last.total}</b> total<br>${offLong(last.off)} · nearest ${last.target} yd target (${last.tdist.toFixed(0)} away)` : 'Pick a club and hit one.';
  // best accuracy: the smallest miss from your aim line among full shots (carry of 50+ yd); a straight one reads "on line" rather than 0.0 yd
  $('rShots').textContent = R.shots.length; $('rLong').textContent = R.longest || '-'; $('rAcc').textContent = R.bestOff == null ? '-' : R.bestOff < .5 ? 'on line' : R.bestOff.toFixed(1) + ' yd off';
  $('rList').innerHTML = R.shots.slice(-5).reverse().map(s => `<li><span>${s.club}</span><span>${s.carry} / ${s.total} · ${offTxt(s.off)}</span></li>`).join('');
}
function startRange() {
  audioInit(); document.body.classList.remove('driving'); document.body.classList.add('ranging');
  cart.active = false; cart.group.visible = false; seatGirl(); G.enc = null; G.range = true; G.hole = 0; G.scores = [];
  G.rng = { shots: [], longest: 0, bestOff: null, sinceDaisy: 0, prevClub: 0 };
  loadHole(0, { range: true }); G.ballHidden = false; G.strokes = 0; G.club = 0; G.aimYaw = Math.PI;
  G.ball.set(0, heightAt(0, 0) + BALL_R, 0);
  Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); cam.roll = 0;
  $('title').classList.add('hidden'); $('card').classList.add('hidden'); $('hud').classList.remove('hidden');
  $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden');
  rangeHudUpdate(); enterAim();
  showMsg('Driving Range', 'Unlimited balls · up/down picks a club · Esc for the menu', 4);
}
function exitRange() {
  G.range = false; document.body.classList.remove('ranging'); G.enc = null; G.sim = null; tracerKill(); chaseGuideHide();
  G.state = 'title'; cart.group.visible = false; cart.active = false; cart.v = 0; seatGirl(); bubble.until = 0;
  $('hud').classList.add('hidden'); $('title').classList.remove('hidden'); $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden'); touchMode('none');
  loadHole(0); G.ballHidden = false; G.strokes = 0; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); grass.count = CLUMPS; scatterGrass(new V3(1e5, 0, 1e5));
}
$('rMenu').onclick = () => { if (G.range) exitRange(); };
function rangeReset() { // a fresh ball on the mat
  G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.strokes = 0; G.ballHidden = false; enterAim();
}
function rangeBallStop(res) {
  const s = G.sim, f = G.shotFrom, b = G.ball, rt = rightOf(G.aimYaw), R = G.rng;
  const dx = b.x - f.x, dz = b.z - f.z, total = Math.hypot(dx, dz), off = dx * rt.x + dz * rt.z;
  const carry = s.putt || !s.landed ? total : s.carry;
  let near = null, nd = 1e9;
  for (const [tx, tz, , yd] of H.targets) { const d = Math.hypot(b.x - tx, b.z - tz); if (d < nd) { nd = d; near = yd; } }
  const rec = { club: CLUBS[G.club].name, carry: Math.round(carry), total: Math.round(total), off, target: near, tdist: nd, res };
  R.shots.push(rec); R.longest = Math.max(R.longest, rec.carry);
  if (rec.carry >= 50 && !s.shank && (R.bestOff == null || Math.abs(off) < R.bestOff)) R.bestOff = Math.abs(off);
  rangeHudUpdate(); G.strokes = 0;
  showMsg(`${rec.carry} yd carry`, `${rec.total} total · ${Math.abs(off) < .5 ? 'on line' : Math.abs(off).toFixed(0) + ' yds ' + (off > 0 ? 'right' : 'left') + ' of line'}${res === 'ob' ? ' · out of bounds' : ''}`, 3);
  R.sinceDaisy++;
  if (R.sinceDaisy >= 4 && Math.random() < G.rangeDaisyP) { R.sinceDaisy = 0; startEncounter('good', pick(RANGE_LINES)); return; } // calm: she only ever stops by to be nice
  G.state = 'rwait'; G.waitT = 3.4;
}
function rangeWait(dt) { lookAtSmooth(G.ball, dt, 2); G.waitT -= dt; if (G.waitT <= 0) rangeReset(); }
G.rangeDaisyP = .15;
function rangeTick() { // the putter has no place on a driving range
  if (G.club === PUTTER) G.club = G.rng.prevClub === PUTTER - 1 ? 0 : PUTTER - 1;
  G.rng.prevClub = G.club;
}
