'use strict';
// Putting Gardens, the putt-putt part (#148): rails round every hole that the ball bounces off, the obstacles' physics (posts, sliding and swinging bumpers, a pinwheel, windmill sails, a drawbridge, tunnels,
// painted lava that sends the ball back to the tee, ramps and a banked curve), the carpet and the cartoon scenery, and Daisy's three sisters (Flo, Pippa, Willow): they stand beside the hole, cheer or groan
// at your putts, introduce themselves when you arrive and tell one joke at each tee. Data (layouts, jokes, lines) is in gardens_data.js; volcano.js owns the warp, the card and the exits.
// Everything is inactive unless G.volc is on. Test hooks: window.GD (GD.geo(), GD.t, GD.blocked(), GD.sis, GD.say), gdRoute(), gdInside().
const GD = { t: 0, sis: null, q: [], cur: null, joke: null, introDone: false, lava: false, anim: [], bubbleEl: null, reacted: 0, lastLine: {}, sfxT: 0, spot: [] };
const GD_T = .2, GD_E = .72, GD_RAIL_H = .46;

/* ---------------- Geometry helpers ---------------- */
const gdGeo = () => (H && H.volcg && H.poly) ? (H.gdg || (H.gdg = gdBuild(H))) : null;
function gdSegD(px, pz, ax, az, bx, bz) { // closest point on a segment: {d, x, z}
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz; let u = L2 > 0 ? ((px - ax) * dx + (pz - az) * dz) / L2 : 0; u = u < 0 ? 0 : u > 1 ? 1 : u;
  const x = ax + dx * u, z = az + dz * u; return { d: Math.hypot(px - x, pz - z), x, z };
}
function gdPolyIn(poly, x, z) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
function gdPolyDist(poly, x, z) { let d = 1e9; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; d = Math.min(d, gdSegD(x, z, a[0], a[1], b[0], b[1]).d); } return d; }
const gdInside = (x, z, m = 0) => { const g = gdGeo(); if (!g) return false; return gdPolyIn(g.poly, x, z) || (m > 0 && gdPolyDist(g.poly, x, z) < m); };
function gdNearPoly(x, z, m) { if (!(H && H.poly)) return false; return gdPolyIn(H.poly, x, z) || gdPolyDist(H.poly, x, z) < m; }
const gdSm = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };

/* ---------------- Building a hole's collision world from its data ---------------- */
function gdBuild(h) {
  const g = { poly: h.poly, segs: [], posts: [], lava: [], gates: [], movers: [], mills: [], draws: [], vis: [], ramps: h.ramps || [], bank: h.bank || null };
  const wall = (pts) => { for (let i = 0; i < pts.length - 1; i++) g.segs.push({ ax: pts[i][0], az: pts[i][1], bx: pts[i + 1][0], bz: pts[i + 1][1] }); };
  const poly = h.poly; wall(poly.concat([poly[0]]));
  for (const w of h.walls || []) wall(w);
  for (const o of h.obs || []) {
    if (o.k === 'post' || o.k === 'cone') g.posts.push({ x: o.x, z: o.z, r: o.r, o });
    else if (o.k === 'lava') g.lava.push(o.c ? { c: o.c } : { r: o.r });
    else if (o.k === 'slide') g.movers.push({ type: 'circle', o, at: t => { const a = 2 * Math.PI * t / o.per + o.ph, s = Math.sin(a); return { x: o.x0 + (o.x1 - o.x0) * (.5 + .5 * s), z: o.z, vx: (o.x1 - o.x0) * .5 * Math.cos(a) * 2 * Math.PI / o.per, vz: 0 }; }, r: o.r });
    else if (o.k === 'pend') { const mid = (o.a0 + o.a1) / 2, amp = (o.a1 - o.a0) / 2; g.movers.push({ type: 'seg', o, at: t => { const a = mid + amp * Math.sin(o.om * t), w = amp * o.om * Math.cos(o.om * t); return [{ px: o.px, pz: o.pz, ax: o.px, az: o.pz, bx: o.px + Math.cos(a) * o.len, bz: o.pz + Math.sin(a) * o.len, w }]; } }); }
    else if (o.k === 'spin') g.movers.push({ type: 'seg', o, at: t => { const a = o.om * t, out = []; for (let k = 0; k < o.n; k++) { const q = a + k * 2 * Math.PI / o.n; out.push({ px: o.x, pz: o.z, ax: o.x, az: o.z, bx: o.x + Math.cos(q) * o.len, bz: o.z + Math.sin(q) * o.len, w: o.om }); } return out; } });
    else if (o.k === 'mill') { // the channel the ball rolls through, and the sails in front of it
      const x0 = o.x - o.open, x1 = o.x + o.open; wall([[-GD_W, o.z], [x0, o.z], [x0, o.z + o.d], [-GD_W, o.z + o.d]]); wall([[GD_W, o.z], [x1, o.z], [x1, o.z + o.d], [GD_W, o.z + o.d]]);
      g.gates.push({ o, kind: 'mill', zg: o.z - .5, blocked: (x, t) => gdSailBlocked(o, x, t) });
    } else if (o.k === 'draw') { // a castle wall with a gate and a drawbridge
      const x0 = o.x - o.open, x1 = o.x + o.open; wall([[-GD_W, o.z], [x0, o.z], [x0, o.z + o.d], [-GD_W, o.z + o.d]]); wall([[GD_W, o.z], [x1, o.z], [x1, o.z + o.d], [GD_W, o.z + o.d]]);
      g.gates.push({ o, kind: 'draw', zg: o.z - .3, blocked: (x, t) => gdDrawUp(t) > .35 });
    }
  }
  let mnx = 1e9, mxx = -1e9, mnz = 1e9, mxz = -1e9; for (const [x, z] of poly) { mnx = Math.min(mnx, x); mxx = Math.max(mxx, x); mnz = Math.min(mnz, z); mxz = Math.max(mxz, z); } g.bb = { mnx, mxx, mnz, mxz };
  return g;
}
function gdSailBlocked(o, x, t) { // is a sail across the ball's path at lateral position x (ball at ground level)?
  const th0 = t * o.om, yg = .12 - o.hub; for (let k = 0; k < 4; k++) { const th = th0 + k * Math.PI / 2, dx = Math.sin(th), dy = -Math.cos(th), px = x - o.x, along = px * dx + yg * dy, across = px * Math.cos(th) + yg * Math.sin(th); if (along > .25 && along < o.len && Math.abs(across) < o.w / 2 + BALL_R) return true; }
  return false;
}
const gdDrawUp = t => { const p = ((t % 6) + 6) % 6; return gdSm((p - 3.4) / .6) * (1 - gdSm((p - 5.4) / .6)); }; // 0 = the bridge is down (open), 1 = up (closed)
function gdLavaAt(x, z, m = 0) { const g = gdGeo(); if (!g || !g.lava.length) return false; for (const l of g.lava) { if (l.c) { if (Math.hypot(x - l.c[0], z - l.c[1]) < l.c[2] + m) return true; } else if (x > l.r[0] - m && x < l.r[2] + m && z > l.r[1] - m && z < l.r[3] + m) return true; } return false; }

/* ---------------- Heights: ramps and the banked curve; the carpet is all green ---------------- */
{
  const baseH = heightAt, baseS = surfAt;
  heightAt = function (x, z) {
    const h = baseH(x, z); if (!(H && H.volcg && H.poly)) return h; const g = H.gdg || (H.gdg = gdBuild(H)); if (!g.ramps.length && !g.bank) return h;
    if (!(gdPolyIn(g.poly, x, z) || gdPolyDist(g.poly, x, z) < .3)) return h;
    let y = 0; for (const r of g.ramps) if (x >= r.x0 && x <= r.x1) y += r.h * gdSm((z - r.z0) / (r.z1 - r.z0));
    const b = g.bank; if (b) { const dx = x - b.cx, dz = z - b.cz, ang = Math.atan2(dz, dx) * 180 / Math.PI; if (ang >= b.a0 && ang <= b.a1) y += b.amt * (Math.hypot(dx, dz) - b.Rc) / b.hw * Math.sin(Math.PI * (ang - b.a0) / (b.a1 - b.a0)); }
    return h + y;
  };
  surfAt = function (x, z) { // the whole carpet plays like a green (the hole's old fairway strip is only a stretch of it); lava is handled in stepBall
    if (!(H && H.volcg && H.poly)) return baseS(x, z); const s = baseS(x, z); return (s === 'rough' || s === 'bunker' || s === 'ob') && gdInside(x, z, .35) ? 'green' : s;
  };
}

/* ---------------- The ball: substeps, rails, bumpers, moving parts ---------------- */
function gdPush(b, v, cx, cz, rad, wvx, wvz, e) { // push the ball out of a capsule/circle contact at (cx,cz) of combined radius rad; bounce about the normal (relative to the thing's own velocity)
  const dx = b.x - cx, dz = b.z - cz, d = Math.hypot(dx, dz); if (d >= rad) return false;
  let nx, nz; if (d > 1e-5) { nx = dx / d; nz = dz / d; } else { nx = 0; nz = -1; }
  b.x = cx + nx * rad; b.z = cz + nz * rad;
  const rvx = v.x - wvx, rvz = v.z - wvz, vn = rvx * nx + rvz * nz;
  if (vn < 0) { const k = (1 + e) * vn; v.x -= k * nx; v.z -= k * nz; const imp = -vn; if (imp > 1.2 && performance.now() - GD.sfxT > 90) { GD.sfxT = performance.now(); sfx.thud(); try { tone(480 + Math.random() * 220, .08, 'triangle', .04); } catch (e2) {} } }
  return true;
}
function gdCollide(b, s, t) {
  const g = gdGeo(), v = s.vel, R = BALL_R + GD_T;
  for (const sg of g.segs) { const c = gdSegD(b.x, b.z, sg.ax, sg.az, sg.bx, sg.bz); if (c.d < R) gdPush(b, v, c.x, c.z, R, 0, 0, GD_E); }
  for (const p of g.posts) gdPush(b, v, p.x, p.z, p.r + BALL_R, 0, 0, .8);
  for (const m of g.movers) {
    if (m.type === 'circle') { const p = m.at(t); gdPush(b, v, p.x, p.z, m.r + BALL_R, p.vx, p.vz, .85); }
    else for (const sg of m.at(t)) { const c = gdSegD(b.x, b.z, sg.ax, sg.az, sg.bx, sg.bz); if (c.d < .13 + BALL_R) { const rx = c.x - sg.px, rz = c.z - sg.pz; gdPush(b, v, c.x, c.z, .13 + BALL_R, -sg.w * rz, sg.w * rx, .8); } }
  }
  g.gates.forEach((gt, gi) => { // a plane the ball cannot cross while the sail / bridge is across the opening
    const sd = s.gzs || (s.gzs = []), dz = b.z - gt.zg, near = Math.abs(dz) < BALL_R + .12;
    if (!near) { sd[gi] = dz < 0 ? -1 : 1; return; } if (sd[gi] == null) sd[gi] = dz < 0 ? -1 : 1;
    if (gt.blocked(b.x, t)) { if (sd[gi] < 0) { b.z = gt.zg - BALL_R - .12; if (v.z > 0) { v.z = -v.z * .6; v.x *= .9; if (v.z < -1) sfx.thud(); } } else { b.z = gt.zg + BALL_R + .12; if (v.z < 0) v.z = -v.z * .6; } }
  });
  const sp = Math.hypot(v.x, v.z); if (sp > 13) { v.x *= 13 / sp; v.z *= 13 / sp; }
}
{
  const prev = stepBall;
  stepBall = function (dt) {
    const s = G.sim; if (!(G.volc && H && H.volcg && H.poly && s && s.mode === 'roll' && G.state === 'flight')) return prev(dt);
    const g = gdGeo(), b = G.ball, sp = Math.hypot(s.vel.x, s.vel.z), n = Math.max(1, Math.min(14, Math.ceil(sp * dt / .06))), h = dt / n;
    if (!s.gdInit) { s.gdInit = true; s.lastIn = { x: b.x, z: b.z }; }
    for (let i = 0; i < n; i++) {
      GD.t += h;
      if (gdLavaAt(b.x, b.z)) { G.shotFrom.set(0, heightAt(0, 0) + BALL_R, 0); GD.lava = true; s.vel.set(0, 0, 0); ballStop('ob'); return; } // the ball is in the lava: back to the tee, +1 stroke
      prev(h); if (G.sim !== s || s.result !== undefined || G.state !== 'flight') return;
      gdCollide(b, s, GD.t);
      if (!gdPolyIn(g.poly, b.x, b.z)) { b.x = s.lastIn.x; b.z = s.lastIn.z; s.vel.multiplyScalar(-.4); } else { s.lastIn.x = b.x; s.lastIn.z = b.z; } // (never leaves the rails, even if it tunnelled)
      b.y = heightAt(b.x, b.z) + BALL_R;
    }
  };
}

{ // the gardens' camera: a little further back and higher than the course's (the obstacles must never fill the screen), and lifted on a phone on its side (the swing meter covers the top)
  const baseCam = aimCamFor;
  aimCamFor = function (ballPos, yaw) {
    const r = baseCam(ballPos, yaw); if (!(G.volc && H && H.volcg)) return r; const f = fwdOf(yaw);
    r.pos.addScaledVector(f, -1.4); r.pos.y += .55; r.pitch -= .035;
    for (const o of H.obs || []) if ((o.k === 'sun' || o.k === 'mill' || o.k === 'draw') && ballPos.z > o.z - 6 && ballPos.z < o.z + 2) { r.pos.addScaledVector(f, -1.6); r.pos.y += 2.2; r.pitch -= .17; } // (a ball resting by the big scenery: look down on it from further back) if (innerWidth > innerHeight && innerHeight <= 520) r.pitch += .62;
    if (innerWidth < innerHeight * .8) r.pitch += .16; // (a phone held upright: the cards, meter, buttons and joke bubble stack at the top, so the view sits lower and the sisters stand clear below them)
    if (innerWidth > innerHeight && innerHeight <= 520) r.pitch += .09; // (a phone on its side: the swing meter covers the top, so the view sits lower)
    return r;
  };
}

/* ---------------- Routes: the way round the obstacles (the aim ring points along it; the test player follows it) ---------------- */
function gdFree(x, z, m = .14) {
  const g = gdGeo(); if (!g || !gdPolyIn(g.poly, x, z)) return false; const R = BALL_R + GD_T + m;
  for (const sg of g.segs) if (gdSegD(x, z, sg.ax, sg.az, sg.bx, sg.bz).d < R) return false;
  for (const p of g.posts) if (Math.hypot(x - p.x, z - p.z) < p.r + BALL_R + m) return false;
  if (gdLavaAt(x, z, .22)) return false;
  for (const mv of g.movers) if (mv.o.k === 'spin' && Math.hypot(x - mv.o.x, z - mv.o.z) < mv.o.len + .13 + BALL_R + m) return false; // (the pinwheel's sweep: the route goes round it)
  return true;
}
function gdLos(ax, az, bx, bz, m = .16) { const L = Math.hypot(bx - ax, bz - az); for (let d = .2; d < L; d += .2) if (!gdFree(ax + (bx - ax) * d / L, az + (bz - az) * d / L, m)) return false; return true; }
function gdRoute(fx, fz, tx, tz, mg = .16) { // A* over a .4 grid, then pulled straight: waypoints from the ball to (tx,tz); the whole path keeps the ball's size plus a margin mg clear of rails, posts and lava (a smaller margin is tried when the ball starts tight against a corner)
  const g = gdGeo(); if (!g) return [[tx, tz]]; if (gdLos(fx, fz, tx, tz, mg)) return [[tx, tz]];
  const C = .4, ox = g.bb.mnx, oz = g.bb.mnz, NX = Math.ceil((g.bb.mxx - ox) / C) + 1, NZ = Math.ceil((g.bb.mxz - oz) / C) + 1, idx = (i, j) => j * NX + i;
  const cx = i => ox + i * C, cz = j => oz + j * C, si = Math.round((fx - ox) / C), sj = Math.round((fz - oz) / C), ti = Math.round((tx - ox) / C), tj = Math.round((tz - oz) / C);
  const free = new Int8Array(NX * NZ).fill(-1), ok = (i, j) => { if (i < 0 || j < 0 || i >= NX || j >= NZ) return false; const k = idx(i, j); if (free[k] < 0) free[k] = (i === ti && j === tj) || gdFree(cx(i), cz(j), mg) || (Math.hypot(cx(i) - fx, cz(j) - fz) < 1.1 && gdFree(cx(i), cz(j), 0)) ? 1 : 0; return !!free[k]; };
  const gs = new Float32Array(NX * NZ).fill(1e9), from = new Int32Array(NX * NZ).fill(-1), open = [[0, si, sj]]; gs[idx(si, sj)] = 0; let found = false;
  while (open.length) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (open[k][0] < open[bi][0]) bi = k; const [, i, j] = open.splice(bi, 1)[0]; if (i === ti && j === tj) { found = true; break; }
    for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) { if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (!ok(ni, nj)) continue; if (di && dj && !(ok(i + di, j) && ok(i, j + dj))) continue; const nc = gs[idx(i, j)] + (di && dj ? 1.414 : 1);
      if (nc < gs[idx(ni, nj)]) { gs[idx(ni, nj)] = nc; from[idx(ni, nj)] = idx(i, j); open.push([nc + Math.hypot(ni - ti, nj - tj) * 1.01, ni, nj]); } }
  }
  if (!found) return mg > .01 ? gdRoute(fx, fz, tx, tz, mg > .1 ? .06 : 0) : [[tx, tz]];
  const path = []; for (let k = idx(ti, tj); k >= 0; k = from[k]) path.push([cx(k % NX), cz((k / NX) | 0)]); path.reverse(); path[0] = [fx, fz]; path[path.length - 1] = [tx, tz];
  const out = []; let a = 0; while (a < path.length - 1) { let b2 = path.length - 1; while (b2 > a + 1 && !gdLos(path[a][0], path[a][1], path[b2][0], path[b2][1], mg)) b2--; out.push(path[b2]); a = b2; }
  return out;
}
{
  const baseAim = volcAimPoint;
  volcAimPoint = function () {
    if (!(H && H.volcg && H.poly)) return baseAim();
    const key = G.ball.x.toFixed(2) + ',' + G.ball.z.toFixed(2) + H.name; if (GD.routeKey === key) return GD.routeVal;
    const r = gdRoute(G.ball.x, G.ball.z, H.pin[0], H.pin[1]); let i = 0; while (i < r.length - 1 && Math.hypot(r[i][0] - G.ball.x, r[i][1] - G.ball.z) < .9 && gdLos(G.ball.x, G.ball.z, r[i + 1][0], r[i + 1][1], .1)) i++; const w = r[i]; // (a waypoint close by is skipped only when the next one can be reached in a straight line: never cut a corner)
    const pin = w === r[r.length - 1], y0 = heightAt(G.ball.x, G.ball.z), y1 = heightAt(w[0], w[1]), extra = Math.max(0, y1 - y0) * GRAV * .7 / SURF.green.decel; // (a climb needs a little more putt)
    GD.routeKey = key; return (GD.routeVal = { x: w[0], z: w[1], pin, extra });
  };
}

/* ---------------- Dressing: carpet, rails, scenery ---------------- */
const gdMat = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: lin(c), roughness: .8, metalness: 0 }, o)); // (hex colours are sRGB: lin() as the rest of the game does)
function gdCarpetTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#26a856'; g.fillRect(0, 0, 128, 128);
  const r = rng(77); for (let i = 0; i < 1400; i++) { g.fillStyle = r() < .5 ? 'rgba(10,95,45,.22)' : 'rgba(150,235,140,.18)'; g.fillRect(r() * 128, r() * 128, 2, 2); }
  g.strokeStyle = 'rgba(20,110,50,.2)'; g.lineWidth = 1; for (let i = 0; i < 128; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
}
function gdCarpet(grp, g) {
  const C = .5, ox = Math.floor(g.bb.mnx - 1), oz = Math.floor(g.bb.mnz - 1), NX = Math.ceil((g.bb.mxx + 1 - ox) / C) + 1, NZ = Math.ceil((g.bb.mxz + 1 - oz) / C) + 1, node = new Int32Array(NX * NZ).fill(-1), pos = [], uv = [], idx = [];
  const inC = (x, z) => gdPolyIn(g.poly, x, z) || gdPolyDist(g.poly, x, z) < .28, nd = (i, j) => { const k = j * NX + i; if (node[k] < 0) { const x = ox + i * C, z = oz + j * C; node[k] = pos.length / 3; pos.push(x, heightAt(x, z) + .045, z); uv.push(x * .5, z * .5); } return node[k]; };
  for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NX - 1; i++) { if (!inC(ox + (i + .5) * C, oz + (j + .5) * C)) continue; const a = nd(i, j), b = nd(i + 1, j), c = nd(i + 1, j + 1), d = nd(i, j + 1); idx.push(a, d, c, a, c, b); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: gdCarpetTex(), roughness: .95, metalness: 0 })); m.receiveShadow = !LOWQ; grp.add(m);
}
function gdRails(grp, g, col) {
  const pieces = []; for (const sg of g.segs) { const L = Math.hypot(sg.bx - sg.ax, sg.bz - sg.az), n = Math.max(1, Math.ceil(L / 1.1)); for (let i = 0; i < n; i++) { const u0 = i / n, u1 = (i + 1) / n; pieces.push([sg.ax + (sg.bx - sg.ax) * u0, sg.az + (sg.bz - sg.az) * u0, sg.ax + (sg.bx - sg.ax) * u1, sg.az + (sg.bz - sg.az) * u1]); } }
  const body = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), gdMat(col, { roughness: .6 }), pieces.length), cap = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), gdMat(0xfaf3df, { roughness: .5 }), pieces.length), d = new THREE.Object3D();
  pieces.forEach(([ax, az, bx, bz], k) => {
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az) + .12, nx = -(bz - az) / (L - .12 || 1), nz = (bx - ax) / (L - .12 || 1), hc = heightAt(mx, mz), lo = Math.min(hc, heightAt(mx + nx * 1.1, mz + nz * 1.1), heightAt(mx - nx * 1.1, mz - nz * 1.1)), bot = lo - .04, top = hc + GD_RAIL_H;
    d.position.set(mx, (bot + top) / 2, mz); d.rotation.set(0, -Math.atan2(bz - az, bx - ax), 0); d.scale.set(L, top - bot, GD_T * 2); d.updateMatrix(); body.setMatrixAt(k, d.matrix);
    d.position.set(mx, top + .02, mz); d.scale.set(L, .06, GD_T * 2 + .1); d.updateMatrix(); cap.setMatrixAt(k, d.matrix);
  });
  body.castShadow = !LOWQ; body.receiveShadow = true; grp.add(body, cap);
}
function gdText(txt, w, h, bg, fg, fs) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = `800 ${fs}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, w / 2, h / 2); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; }
function gdPost(grp, p) {
  const o = p.o, y = heightAt(p.x, p.z), gp = new THREE.Group(); gp.position.set(p.x, y + .045, p.z);
  if (o.k === 'cone') { // a little cartoon volcano
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(.28, o.r, o.h, 16), gdMat(0x6b4a3a, { roughness: .95 })); cone.position.y = o.h / 2; gp.add(cone);
    const lava = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .06, 14), new THREE.MeshBasicMaterial({ color: lin(0xff7a1a) })); lava.position.y = o.h + .02; gp.add(lava);
    for (let k = 0; k < 3; k++) { const dr = new THREE.Mesh(new THREE.CylinderGeometry(.07, .1, o.h * .55, 6), new THREE.MeshBasicMaterial({ color: lin(k % 2 ? 0xff9a2a : 0xff5a1a) })); const a = k * 2.1 + .4; dr.position.set(Math.cos(a) * (o.r * .5), o.h * .7, Math.sin(a) * (o.r * .5)); dr.rotation.set(Math.sin(a) * .5, 0, -Math.cos(a) * .5); gp.add(dr); }
    const smoke = new THREE.Mesh(new THREE.SphereGeometry(.28, 8, 6), new THREE.MeshBasicMaterial({ color: lin(0xdddddd), transparent: true, opacity: .8 })); smoke.position.y = o.h + .45; gp.add(smoke); GD.anim.push(t => { smoke.position.y = o.h + .45 + (t * .5 % 1) * .6; smoke.material.opacity = .8 * (1 - (t * .5 % 1)); smoke.scale.setScalar(.7 + (t * .5 % 1)); });
  } else if (o.s === 'barrel') {
    const b = new THREE.Mesh(new THREE.CylinderGeometry(o.r * .9, o.r * .9, .8, 14), gdMat(0xa8794a)); b.position.y = .4; gp.add(b); for (const yy of [.2, .6]) { const band = new THREE.Mesh(new THREE.CylinderGeometry(o.r * .94, o.r * .94, .07, 14), gdMat(0x3b3b3b)); band.position.y = yy; gp.add(band); }
  } else if (o.s === 'mushroom') {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(o.r * .45, o.r * .55, .6, 12), gdMat(0xf6efe0)); st.position.y = .3; gp.add(st); const cap = new THREE.Mesh(new THREE.SphereGeometry(o.r, 14, 8, 0, 6.283, 0, 1.45), gdMat(0xd7463a)); cap.position.y = .55; gp.add(cap);
  } else { // a big terracotta flowerpot with a daisy in it
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(o.r, o.r * .72, .85, 16), gdMat(0xc8613a)); pot.position.y = .42; gp.add(pot); const lip = new THREE.Mesh(new THREE.CylinderGeometry(o.r * 1.08, o.r * 1.08, .16, 16), gdMat(0xd9744a)); lip.position.y = .9; gp.add(lip);
    const soil = new THREE.Mesh(new THREE.CylinderGeometry(o.r * .9, o.r * .9, .04, 14), gdMat(0x4a3322)); soil.position.y = .97; gp.add(soil);
    const st = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .7, 5), gdMat(0x3f8a3a)); st.position.y = 1.3; gp.add(st);
    for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283, pet = new THREE.Mesh(new THREE.SphereGeometry(.13, 8, 6), gdMat(0xffffff)); pet.scale.set(1, .3, 1.7); pet.position.set(Math.cos(a) * .2, 1.66, Math.sin(a) * .2); pet.rotation.y = -a; gp.add(pet); }
    const ctr = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), gdMat(0xffc929)); ctr.position.y = 1.67; gp.add(ctr);
  }
  gp.traverse(o2 => { if (o2.isMesh) o2.castShadow = !LOWQ; }); grp.add(gp);
}
function gdLavaMesh(grp, l) {
  const m = new THREE.MeshBasicMaterial({ color: lin(0xff6a1a) }), glow = new THREE.MeshBasicMaterial({ color: lin(0xffc23a) }), rim = gdMat(0x5a4a44, { roughness: 1 });
  if (l.c) { const [x, z, r] = l.c, y = heightAt(x, z) + .07; const d = new THREE.Mesh(new THREE.CircleGeometry(r, 36), m); d.rotation.x = -Math.PI / 2; d.position.set(x, y, z); grp.add(d); const d2 = new THREE.Mesh(new THREE.CircleGeometry(r * .62, 28), glow); d2.rotation.x = -Math.PI / 2; d2.position.set(x, y + .005, z); grp.add(d2);
    const rm = new THREE.Mesh(new THREE.TorusGeometry(r + .1, .13, 6, 36), rim); rm.rotation.x = Math.PI / 2; rm.position.set(x, y, z); grp.add(rm);
    for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(.16, 8, 6), glow); b.position.set(x + Math.cos(k * 1.7) * r * .5, y + .05, z + Math.sin(k * 1.7) * r * .5); grp.add(b); GD.anim.push(t => { const u = (t * .6 + k * .27) % 1; b.position.y = y + .05 + Math.sin(u * Math.PI) * .22; b.scale.setScalar(.4 + Math.sin(u * Math.PI)); }); } }
  else { const [x0, z0, x1, z1] = l.r, y = heightAt((x0 + x1) / 2, (z0 + z1) / 2) + .07, d = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m); d.rotation.x = -Math.PI / 2; d.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); grp.add(d);
    const d2 = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(.2, x1 - x0 - .4), Math.max(.2, z1 - z0 - .6)), glow); d2.rotation.x = -Math.PI / 2; d2.position.set((x0 + x1) / 2, y + .005, (z0 + z1) / 2); grp.add(d2); }
}
function gdTunnel(grp, o) {
  const hw = o.ow, hh = 1.35, sh = new THREE.Shape(), hole = new THREE.Path(), w = o.w / 2, ah = w * 1.05;
  for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24, x = -Math.cos(a) * hw, y = Math.sin(a) * hh; if (i === 0) sh.moveTo(-hw, -.3); sh.lineTo(x, y); } sh.lineTo(hw, -.3); sh.lineTo(-hw, -.3);
  hole.moveTo(-w, 0); hole.lineTo(-w, ah * .55); for (let i = 1; i <= 14; i++) { const a = Math.PI * i / 14; hole.lineTo(-Math.cos(a) * w, ah * .55 + Math.sin(a) * (ah - ah * .55)); } hole.lineTo(w, 0); hole.lineTo(-w, 0); sh.holes.push(hole);
  const L = o.z1 - o.z0, geo = new THREE.ExtrudeGeometry(sh, { depth: L, bevelEnabled: false, curveSegments: 6 }), m = new THREE.Mesh(geo, gdMat(0x4fa84a, { roughness: 1 }));
  m.position.set(o.x, heightAt(o.x, (o.z0 + o.z1) / 2), o.z0); m.castShadow = !LOWQ; m.receiveShadow = true; grp.add(m);
  for (const zz of [o.z0 - .01, o.z1 + .01]) { const ring = new THREE.Mesh(new THREE.TorusGeometry(w + .08, .12, 6, 18, Math.PI), gdMat(0xb9b0a0)); ring.position.set(o.x, heightAt(o.x, zz) + ah * .42, zz); ring.scale.y = ah / w * .8; grp.add(ring); }
  for (let k = 0; k < 5; k++) { const f = new THREE.Mesh(new THREE.SphereGeometry(.12, 6, 5), gdMat([0xff7aa8, 0xffd23f, 0xffffff, 0xb56bff, 0xff8a3d][k])); const u = (k + .5) / 5; f.position.set(o.x + (k % 2 ? .5 : -.5) * hw, heightAt(o.x, o.z0) + hh * (.55 + .12 * (k % 3)) , o.z0 + L * u); grp.add(f); }
}
function gdMill(grp, g, o) {
  const y = heightAt(o.x, o.z), white = gdMat(0xf3efe6), red = gdMat(0xb8402e), wood = gdMat(0xa8794a), grp2 = new THREE.Group(); grp2.position.set(o.x, y, o.z);
  const px = (w, h, d, x, yy, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, yy, z); b.castShadow = !LOWQ; grp2.add(b); return b; };
  const side = GD_W - o.open; px(side, 1.5, o.d, -o.open - side / 2, .75, o.d / 2, white); px(side, 1.5, o.d, o.open + side / 2, .75, o.d / 2, white); px(2 * o.open + .1, 1.2, o.d, 0, 1.5 + .6 - .6, o.d / 2, white).position.y = 2.1;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.55, 3.6, 14), white); tower.position.set(0, 3.7, o.d / 2); tower.castShadow = !LOWQ; grp2.add(tower);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.5, 14), red); cap.position.set(0, 6.25, o.d / 2); grp2.add(cap); px(.7, 1.0, .12, 0, 3.9, -.9 + .02, red).visible = false;
  const hub = new THREE.Group(); hub.position.set(0, o.hub, -.5 + .0); grp2.add(hub);
  for (let k = 0; k < 4; k++) { const arm = new THREE.Group(), sail = new THREE.Mesh(new THREE.BoxGeometry(o.w, o.len, .1), wood); sail.position.y = -o.len / 2; const bar = new THREE.Mesh(new THREE.BoxGeometry(.08, o.len, .14), red); bar.position.set(0, -o.len / 2, -.05); arm.add(sail, bar); const lat = new THREE.Mesh(new THREE.BoxGeometry(o.w, .07, .13), red); lat.position.set(0, -o.len * .55, -.05); arm.add(lat); arm.rotation.z = k * Math.PI / 2; hub.add(arm); }
  const hubC = new THREE.Mesh(new THREE.CylinderGeometry(.22, .22, .3, 10), red); hubC.rotation.x = Math.PI / 2; hubC.position.set(0, o.hub, -.5); grp2.add(hubC);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, o.hub, 6), gdMat(0x7a5a3a)); post.position.set(0, o.hub / 2, -.5 + .02); grp2.add(post); post.visible = false;
  grp.add(grp2); GD.anim.push(t => { hub.rotation.z = t * o.om; });
}
function gdDraw(grp, g, o) {
  const y = heightAt(o.x, o.z), stone = gdMat(0xb9b0a0), dark = gdMat(0x8a8274), grp2 = new THREE.Group(); grp2.position.set(o.x, y, o.z);
  const bx = (w, h, d, x, yy, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, yy, z); b.castShadow = !LOWQ; grp2.add(b); return b; };
  const side = GD_W - o.open + 1.7;
  for (const sd of [-1, 1]) { bx(side, 2.2, o.d, sd * (o.open + side / 2), 1.1, o.d / 2, stone); for (let k = 0; k < 4; k++) bx(.34, .4, o.d, sd * (o.open + .25 + k * (side - .5) / 3.2), 2.4, o.d / 2, stone); const tw = new THREE.Mesh(new THREE.CylinderGeometry(.95, 1.05, 3.6, 14), stone); tw.position.set(sd * (GD_W + .9), 1.8, o.d / 2); tw.castShadow = !LOWQ; grp2.add(tw); const roof = new THREE.Mesh(new THREE.ConeGeometry(1.25, 1.4, 14), gdMat(sd < 0 ? 0xd7463a : 0x3e7fd0)); roof.position.set(sd * (GD_W + .9), 4.3, o.d / 2); grp2.add(roof);
    const fl = new THREE.Mesh(new THREE.BoxGeometry(.5, .3, .03), gdMat(0xffd23f)); fl.position.set(sd * (GD_W + .9) + .27, 5.35, o.d / 2); grp2.add(fl); const fp = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .8, 4), dark); fp.position.set(sd * (GD_W + .9), 5.1, o.d / 2); grp2.add(fp); }
  bx(2 * o.open + .1, 1.0, o.d, 0, 1.7, o.d / 2, stone); const arch = new THREE.Mesh(new THREE.BoxGeometry(2 * o.open, 1.5, .1), gdMat(0x5a3d26)); arch.position.set(0, .75, o.d + .02); grp2.add(arch);
  const piv = new THREE.Group(); piv.position.set(0, .05, -.05); grp2.add(piv); const plank = new THREE.Mesh(new THREE.BoxGeometry(2 * o.open - .06, .06, 1.7), gdMat(0x9a6a3e)); plank.position.set(0, 0, -.85); piv.add(plank);
  for (let k = 0; k < 4; k++) { const ln = new THREE.Mesh(new THREE.BoxGeometry(2 * o.open - .06, .02, .05), dark); ln.position.set(0, .04, -.3 - k * .4); piv.add(ln); }
  grp.add(grp2); GD.anim.push(t => { const up = gdDrawUp(t); piv.rotation.x = -up * (Math.PI / 2 - .05); piv.position.z = -.05 - up * .2; });
}
function gdSun(grp, o) {
  const y = heightAt(o.x, o.z), R = 2.7, cy = 1.7, sh = new THREE.Shape(); sh.absarc(0, cy, R, 0, Math.PI * 2, false);
  const hole = new THREE.Path(), mw = .85, mh = 1.1; hole.moveTo(-mw, 0); hole.lineTo(-mw, mh - .6); for (let i = 1; i <= 10; i++) { const a = Math.PI * i / 10; hole.lineTo(-Math.cos(a) * mw, mh - .6 + Math.sin(a) * .6); } hole.lineTo(mw, 0); hole.lineTo(-mw, 0); sh.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: .8, bevelEnabled: false, curveSegments: 20 }), face = new THREE.Mesh(geo, gdMat(0xffd23a, { roughness: .7 })); face.position.set(o.x, y, o.z - .4 + .4 - .4); face.castShadow = !LOWQ; grp.add(face);
  const gp = new THREE.Group(); gp.position.set(o.x, y, o.z - .43); grp.add(gp);
  const add = (geo2, col, x, yy, z, sx = 1, sy = 1) => { const m = new THREE.Mesh(geo2, new THREE.MeshBasicMaterial({ color: lin(col) })); m.position.set(x, yy, z); m.scale.set(sx, sy, 1); gp.add(m); return m; };
  for (const sd of [-1, 1]) { add(new THREE.CircleGeometry(.3, 16), 0x3a2a1a, sd * .95, cy + .75, -.0, .8, 1.25).rotation.y = Math.PI; add(new THREE.CircleGeometry(.1, 10), 0xffffff, sd * .98 - .05, cy + .95, -.01).rotation.y = Math.PI; add(new THREE.CircleGeometry(.36, 16), 0xff8f8f, sd * 1.7, cy + .05, -.0).rotation.y = Math.PI; }
  const lip = new THREE.Mesh(new THREE.TorusGeometry(mw + .08, .1, 6, 20, Math.PI), new THREE.MeshBasicMaterial({ color: lin(0xd7463a) })); lip.position.set(0, mh - .6 + 0, -.02); lip.scale.set(1, 1, 1); lip.rotation.y = Math.PI; gp.position.x = o.x; gp.add(lip);
  const smile = new THREE.Mesh(new THREE.TorusGeometry(1.45, .08, 6, 24, Math.PI * .72), new THREE.MeshBasicMaterial({ color: lin(0xd7463a) })); smile.rotation.z = Math.PI + Math.PI * .14; smile.position.set(0, cy + .35, -.02); smile.rotation.y = Math.PI; gp.add(smile);
  lip.position.x = 0; gp.position.x = o.x; face.position.x = o.x; // (the face is centred on the lane, the mouth is off to the left)
  const rays = new THREE.Group(); rays.position.set(o.x, y + cy, o.z - .1); grp.add(rays); for (let k = 0; k < 12; k++) { const r = new THREE.Mesh(new THREE.ConeGeometry(.3, .8, 3), gdMat(0xffa21f)); const a = k / 12 * 6.283; r.position.set(Math.cos(a) * (R + .35), Math.sin(a) * (R + .35), 0); r.rotation.z = a - Math.PI / 2; rays.add(r); } GD.anim.push(t => { rays.rotation.z = t * .3; });
}
function gdGnome(grp, o) {
  const y = heightAt(o.x, o.z), g = new THREE.Group(); g.position.set(o.x, y, o.z); const b = new THREE.Mesh(new THREE.CylinderGeometry(.22, .3, .55, 10), gdMat(0x3e7fd0)); b.position.y = .28; const hd = new THREE.Mesh(new THREE.SphereGeometry(.2, 10, 8), gdMat(0xf2c9a0)); hd.position.y = .7;
  const hat = new THREE.Mesh(new THREE.ConeGeometry(.24, .55, 10), gdMat(0xd7463a)); hat.position.y = 1.08; const bd = new THREE.Mesh(new THREE.SphereGeometry(.2, 8, 6), gdMat(0xffffff)); bd.position.set(0, .56, .08); bd.scale.set(1, 1.1, .8); g.add(b, hd, hat, bd); g.rotation.y = Math.PI * .9; grp.add(g);
}
function gdDressHole() {
  const g = gdGeo(); if (!g) return; const grp = holeGroup; GD.anim = []; gdCarpet(grp, g); gdRails(grp, g, H.rail);
  const tee = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.5), new THREE.MeshBasicMaterial({ color: lin(0xf6f0d4) })); tee.rotation.x = -Math.PI / 2; tee.position.set(0, heightAt(0, 0) + .06, -.1); grp.add(tee);
  const cup = new THREE.Mesh(new THREE.CircleGeometry(.2, 20), new THREE.MeshBasicMaterial({ color: lin(0x151515) })), ring = new THREE.Mesh(new THREE.RingGeometry(.2, .27, 20), new THREE.MeshBasicMaterial({ color: lin(0xfaf3df) })); for (const m of [cup, ring]) { m.rotation.x = -Math.PI / 2; m.position.set(H.pin[0], heightAt(H.pin[0], H.pin[1]) + .062, H.pin[1]); grp.add(m); }
  if ((H.obs || []).some(o => o.k === 'mill' || o.k === 'draw' || o.k === 'sun' || o.k === 'cone')) { // the flag would hide behind the big scenery: a tall pole with a bright pennant stands above it
    const y = heightAt(H.pin[0], H.pin[1]), pole = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 8, 6), new THREE.MeshBasicMaterial({ color: lin(0x1d1d2b) })), pen = new THREE.Mesh(new THREE.ConeGeometry(.5, 1.5, 3), new THREE.MeshBasicMaterial({ color: lin(0xff1f8e) })); // (a dark pole and a hot pink pennant: they stand out against the white windmill and the sky)
    pole.position.set(H.pin[0], y + 4, H.pin[1]); pen.rotation.set(0, 0, -Math.PI / 2); pen.position.set(H.pin[0] + .85, y + 7.2, H.pin[1]); const ball = new THREE.Mesh(new THREE.SphereGeometry(.28, 10, 8), new THREE.MeshBasicMaterial({ color: lin(0xff1f8e) })); ball.position.set(H.pin[0], y + 8.1, H.pin[1]); grp.add(pole, pen, ball);
  }
  for (const p of g.posts) gdPost(grp, p); for (const l of g.lava) gdLavaMesh(grp, l);
  for (const o of H.obs || []) { if (o.k === 'tunnel') gdTunnel(grp, o); else if (o.k === 'mill') gdMill(grp, g, o); else if (o.k === 'draw') gdDraw(grp, g, o); else if (o.k === 'sun') gdSun(grp, o); else if (o.k === 'gnome') gdGnome(grp, o); }
  for (const m of g.movers) { // the moving bumpers, bars and the pinwheel: meshes that follow the same functions as the physics
    if (m.type === 'circle') { const b = new THREE.Mesh(new THREE.CylinderGeometry(m.r, m.r, .8, 18), gdMat(0xd7463a)), top = new THREE.Mesh(new THREE.CylinderGeometry(m.r * .8, m.r * .8, .06, 18), gdMat(0xffffff)); top.position.y = .43; b.add(top); b.castShadow = !LOWQ; grp.add(b); GD.anim.push(t => { const p = m.at(t); b.position.set(p.x, heightAt(p.x, p.z) + .45, p.z); }); }
    else { const n = m.at(0).length, bars = []; for (let k = 0; k < n; k++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(1, .5, .26), gdMat(k % 2 ? 0xf0b73a : 0xd7463a)); bar.castShadow = !LOWQ; grp.add(bar); bars.push(bar); }
      const o = m.o, px = o.px != null ? o.px : o.x, pz = o.pz != null ? o.pz : o.z, hubM = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .9, 12), gdMat(0x3e7fd0)); hubM.position.set(px, heightAt(px, pz) + .45, pz); grp.add(hubM);
      GD.anim.push(t => { const sg = m.at(t); sg.forEach((s, k) => { const L = Math.hypot(s.bx - s.ax, s.bz - s.az); bars[k].scale.x = L; bars[k].position.set((s.ax + s.bx) / 2, heightAt(s.ax, s.az) + .35, (s.az + s.bz) / 2); bars[k].rotation.y = -Math.atan2(s.bz - s.az, s.bx - s.ax); }); }); }
  }
  gdAnimate(); // (poses everything once)
}
function gdAnimate() { for (const f of GD.anim) f(GD.t); }
{ const baseDecor = volcDecor; volcDecor = function () { baseDecor(); GD.anim = []; gdDressHole(); }; }

/* ---------------- Daisy's three sisters ---------------- */
const GD_TOPS = { // each sister's top: a texture drawn in code
  flo: () => FLO_TOP(),
  pippa: () => siTex((g, w, h) => { g.fillStyle = '#ffd23f'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff6c8'; const r = rng(3); for (let i = 0; i < 30; i++) { g.beginPath(); g.arc(r() * w, r() * h, 9 + r() * 6, 0, 7); g.fill(); } }),
  willow: () => siTex((g, w, h) => { g.fillStyle = '#7a4fb0'; g.fillRect(0, 0, w, h); g.fillStyle = '#c9b2ee'; for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 12); }),
};
function gdRecolour(root, d, on) {
  root.traverse(o => {
    if (!o.isMesh) return; const m = o.material, n = (m && m.name) || ''; let rule = null;
    if (/ponytail|hair/i.test(n)) rule = { color: d.hair, map: null };
    else if (/tank|polo|shirt|top/i.test(n)) rule = { color: 0xffffff, map: d.top };
    else if (/pleated|skirt|capri|pant|short/i.test(n)) rule = { color: d.skirt, map: null };
    else if (/tennis|shoe/i.test(n)) rule = { color: d.shoe, map: null };
    else if (/visor|sunglass|cap\b/i.test(n)) rule = { hide: true };
    if (!rule) return; if (!m.userData.orig) m.userData.orig = { map: m.map, color: m.color.getHex(), vis: o.visible };
    if (!on) { m.map = m.userData.orig.map; m.color.setHex(m.userData.orig.color); o.visible = m.userData.orig.vis; m.needsUpdate = true; return; }
    if (rule.hide) { o.visible = false; return; }
    m.color.copy(lin(rule.color)); m.map = rule.map ? (d._tex || (d._tex = GD_TOPS[rule.map]())) : null; m.needsUpdate = true;
  });
}
function gdAccessory(fig, d) {
  const head = fig.userData.head; fig.userData.spine.add(siTunic(d._tex || (d._tex = GD_TOPS[d.top]()))); // a longer top for all three sisters: no midriff in any pose
  if (d.id === 'flo') head.add(siHairFlower());
  else if (d.id === 'pippa') { const bow = new THREE.Group(), red = M(lin(0xe8344e), { roughness: .6 }); for (const sd of [-1, 1]) { const w = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), red); w.scale.set(1.5, 1, .6); w.position.set(sd * .036, 0, 0); bow.add(w); } const kn = new THREE.Mesh(new THREE.SphereGeometry(.02, 8, 6), red); bow.add(kn); bow.position.set(.0, .125, -.045); head.add(bow); }
  else { const hat = new THREE.Mesh(new THREE.SphereGeometry(.108, 18, 10, 0, 6.283, 0, Math.PI * .55), M(lin(0xf0b73a), { roughness: .9 })); hat.position.set(0, .045, .005); hat.scale.y = .85; head.add(hat); const pom = new THREE.Mesh(new THREE.SphereGeometry(.028, 8, 6), M(lin(0xffffff))); pom.position.set(0, .135, .005); head.add(pom); }
}
function gdSkirt(d) { // a plain skirt over the stand-in's legs (the model has its own; this keeps the silhouette the same in both outfits)
  const prof = [[0, 0], [.205, 0], [.23, -.1], [.27, -.28], [.3, -.42], [0, -.42]].map(([x, y]) => new THREE.Vector2(x, y)), m = new THREE.Mesh(new THREE.LatheGeometry(prof, 22), new THREE.MeshStandardMaterial({ color: lin(d.skirt), roughness: .9, side: THREE.DoubleSide })); m.scale.z = .8; m.position.y = .98; m.castShadow = true; m.visible = false; return m;
}
function gdLoadSisters() {
  const fam = typeof famOn === 'function' && famOn(), base = fam ? DAISY_FAM : DAISY;
  if (GD.sis && GD.fam === fam) return GD.sis;
  if (GD.sis) for (const o of GD.sis) scene.remove(o.fig); // (the mode was switched since the last visit: new outfits)
  GD.fam = fam;
  GD.sis = GD_SIS.map((d, i) => { const fig = makeGirl(); fig.visible = false; fig.userData.standing = true; scene.add(fig); gdAccessory(fig, d); return { d, fig, cfg: Object.assign({}, base, { glb: null, modelRequested: false }), x: 0, z: 0, mood: 'idle', moodT: 0, ph: i * 1.9, ready: false, jump: 0 }; });
  const key = base.GLB_URL.replace(/^.*\//, '').replace(/\.glb$/, ''), s = document.createElement('script'); s.src = base.GLB_URL + '.js';
  s.onload = () => { const b64 = (window.CCG_MODELS || {})[key]; if (!b64) return; const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); delete window.CCG_MODELS[key];
    for (const o of GD.sis) new THREE.GLTFLoader().parse(buf.buffer.slice(0), '', gltf => { try { glbAttach(o.fig, o.cfg, gltf.scene); gdRecolour(gltf.scene, o.d, true); o.ready = true; } catch (e) { console.warn('sister model not used:', e && e.message); } }, () => {}); };
  if (THREE.GLTFLoader) document.head.appendChild(s);
  return GD.sis;
}
function gdSpots() { // where the three stand: beside the first stretch of the hole (in the camera's frame at the tee), outside the rails, never on the line from the camera to the ball or the cup
  const g = gdGeo(), r0 = gdRoute(0, 0, H.pin[0], H.pin[1])[0], yaw = yawTo(r0[0], r0[1]), f = fwdOf(yaw), rt = rightOf(yaw), cam = { x: -f.x * 3, z: -f.z * 3 };
  const land = innerWidth > innerHeight && innerHeight <= 520, push = land ? 1.5 : 0; // (a phone on its side: the swing meter's top edge sits level with the front sisters' feet, so they stand a step further back, clear above it)
  const at = (rx, fz) => [rx * rt.x + (fz + push) * f.x, rx * rt.z + (fz + push) * f.z], out = (H.sis || [[-2.5, 5.8], [2.5, 6.6], [-2.55, 7.6]]).map(p => at(p[0], p[1]));
  const lineD = (p, tx, tz) => gdSegD(p[0], p[1], cam.x, cam.z, tx, tz).d;
  out.forEach((p, i) => {
    const sd = Math.sign(p[0] * rt.x + p[1] * rt.z) || 1;
    for (let k = 0; k < 16 && (gdPolyIn(g.poly, p[0], p[1]) || gdPolyDist(g.poly, p[0], p[1]) < .8); k++) { p[0] += rt.x * sd * .3; p[1] += rt.z * sd * .3; }
    if (lineD(p, H.pin[0], H.pin[1]) < 1.3) { const q = [p[0] - 2 * (p[0] * rt.x + p[1] * rt.z) * rt.x, p[1] - 2 * (p[0] * rt.x + p[1] * rt.z) * rt.z]; if (lineD(q, H.pin[0], H.pin[1]) > lineD(p, H.pin[0], H.pin[1]) && gdPolyDist(g.poly, q[0], q[1]) > .8 && !gdPolyIn(g.poly, q[0], q[1])) { p[0] = q[0]; p[1] = q[1]; } } // (the cup is along this side: stand on the other)
    out[i] = p;
  });
  return out;
}
function gdPlaceSisters() {
  const sis = gdLoadSisters(), sp = gdSpots(); GD.spot = sp;
  sis.forEach((o, i) => { o.x = sp[i][0]; o.z = sp[i][1]; o.mood = 'idle'; o.moodT = 0; o.on = true; o.fig.visible = true; o.fig.position.set(o.x, heightAt(o.x, o.z), o.z); o.fig.rotation.y = Math.atan2(-o.x * .35, 14); });
}
function gdPoseSisters(dt) {
  if (!GD.sis) return; const now = performance.now() / 1000;
  for (const o of GD.sis) {
    const f = o.fig; if (!o.on) continue; o.moodT -= dt; if (o.moodT <= 0 && o.mood !== 'idle') o.mood = 'idle';
    const toBall = new V3(G.ball.x, 0, G.ball.z); const tgt = o.mood === 'idle' ? new V3(o.x * .2, 0, o.z + 8) : toBall; f.rotation.y = lerpAngle(f.rotation.y, Math.atan2(tgt.x - o.x, tgt.z - o.z), Math.min(1, dt * 5));
    poseGirl(f, 'stand', now, {}); const A = f.userData.arms, w = Math.sin(now * 9 + o.ph);
    let hop = 0;
    if (o.mood === 'cheer' || o.mood === 'ace') { const k = o.mood === 'ace' ? 1.4 : 1; for (const a of A) { const sd = a === A[1] ? 1 : -1; a.sh.rotation.set(-.25, 0, sd * (2.6 + w * .18)); a.elbow.rotation.set(-.35 + w * .25, 0, 0); } hop = Math.abs(Math.sin(now * 8 + o.ph)) * .16 * k; }
    else if (o.mood === 'groan') { for (const a of A) { const sd = a === A[1] ? 1 : -1; a.sh.rotation.set(-1.15, 0, sd * .5); a.elbow.rotation.set(-1.9, 0, 0); } f.userData.head.rotation.x = .3; }
    else { for (const a of A) { const sd = a === A[1] ? 1 : -1; a.sh.rotation.x = -.05 + Math.sin(now * 1.3 + o.ph) * .02; a.sh.rotation.z = sd * (.1 + Math.sin(now * 1.1 + o.ph) * .02); } }
    f.visible = Math.hypot(o.x - cam.pos.x, o.z - cam.pos.z) > 4.5; // (a sister the camera comes close to steps out of the picture)
    f.position.y = heightAt(o.x, o.z) + hop; if (o.cfg.glb || o.ready) glbSync(f, o.cfg);
  }
}

/* ---------------- Lines: the speech bubble, the voices, the queue ---------------- */
function gdBubble() {
  if (GD.bubbleEl) return GD.bubbleEl; const st = document.createElement('style');
  st.textContent = `#gdBubble { position: fixed; left: 50%; transform: translateX(-50%); z-index: 7; max-width: min(300px, calc(100vw - 24px)); box-sizing: border-box; padding: 7px 12px; background: #fff; color: #222; border-radius: 14px; box-shadow: 0 4px 14px rgba(0,0,0,.35); pointer-events: none; display: none; font: 700 calc(15px * var(--ts, 1))/1.25 var(--body, system-ui); text-align: left; }
#gdBubble.on { display: block; } #gdBubble .who { display: block; font: 800 calc(11px * var(--ts, 1)) var(--display, system-ui); letter-spacing: .6px; text-transform: uppercase; margin-bottom: 1px; }
body.touch #gdBubble { max-width: min(280px, calc(100vw - 20px)); font-size: calc(14px * var(--ts, 1)); }`; document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'gdBubble'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.innerHTML = '<span class="who"></span><span class="txt"></span>'; document.body.appendChild(el); return (GD.bubbleEl = el);
}
const GD_COL = { flo: '#c4452a', pippa: '#c28800', willow: '#6b3fb0' };
function gdSpeak(d, text) { // the sister's own voice pack (loaded when the gardens opened); if it is still downloading the line waits for it, so it is never spoken in another voice
  const say = () => { const dv = daisyVoice; daisyVoice = d.pack; try { speak(text, 'happy', true); } finally { daisyVoice = dv; } }; // (force: no re-speaking later in Daisy's voice; a clip missing from the pack falls back to the device voice)
  if (window.DAISY_CLIPS && window.DAISY_CLIPS[d.pack]) return say();
  const t = text; loadVoicePack(d.pack, () => { if (GD.cur && GD.cur.text === t) say(); });
}
function gdShow(d, text, secs, kind) {
  GD.cur = { d, text, until: GD.t2 + secs, kind }; GD.shown = { who: d.name, text, kind };
  const el = gdBubble(); el.querySelector('.who').textContent = `${d.name} · ${d.role}`; el.querySelector('.who').style.color = GD_COL[d.id]; el.querySelector('.txt').textContent = text; el.classList.add('on'); gdPlaceBubble();
  gdSpeak(d, text);
}
function gdPlaceBubble() { // in the first clear spot: under the Exit buttons, or beside / under the HUD cards when the swing meter is in the way; never over the buttons, the meter or the cards
  const el = GD.bubbleEl; if (!el) return; const obs = [];
  for (const id of ['tl', 'tr', 'hcTL', 'hcBar', 'swingTut', 'meterWrap']) { const e = $(id); if (e && e.offsetParent !== null) { const q = e.getBoundingClientRect(); if (q.height && q.width && q.top < innerHeight * .45) obs.push(q); } } // (only what hangs from the top: the swing meter of a portrait phone sits at the bottom)
  const bar = VOLC.bar; if (bar && bar.classList.contains('on')) { const q = bar.getBoundingClientRect(); if (q.top < innerHeight * .45) obs.push(q); }
  const h = el.offsetHeight || 60, narrow = innerWidth < 600 || innerHeight < 500, wide = Math.min(300, innerWidth - 24), side = Math.min(236, innerWidth * .3);
  const cands = [{ l: innerWidth / 2 - wide / 2, w: wide }, { l: 8, w: side }, { l: innerWidth - 8 - side, w: side }]; let best = null;
  for (const c of cands) { let top = 6; for (const q of obs) if (q.right > c.l && q.left < c.l + c.w) top = Math.max(top, q.bottom + 6); if (c.w < wide && !narrow) continue; if (!best || top < best.top - 2) best = Object.assign({ top }, c); }
  el.style.left = best.l + best.w / 2 + 'px'; el.style.maxWidth = best.w + 'px'; el.style.top = Math.min(best.top, innerHeight * .5 - h * .2) + 'px';
}
function gdQueue(d, text, secs, kind, front) { const it = { d, text, secs, kind }; if (front) { GD.q.length = 0; GD.cur = null; } GD.q.push(it); }
const lineSecsGd = t => Math.max(2.4, t.length * .06 + .5);
function gdPick(d, kind) { const a = d.say[kind], last = GD.lastLine[d.id + kind]; let t; do { t = a[Math.random() * a.length | 0]; } while (a.length > 1 && t === last); GD.lastLine[d.id + kind] = t; return t; }
function gdMood(o, mood, secs) { o.mood = mood; o.moodT = secs; }
function gdReact(kind) { // kind: good, miss, holed, ace, end. One sister speaks (in turn); the others react with their bodies
  if (!GD.sis) return; const who = GD.reacted++ % 3, sp = GD.sis[who];
  GD.sis.forEach((o, i) => gdMood(o, kind === 'miss' ? (i === who || Math.random() < .5 ? 'groan' : 'idle') : kind === 'ace' ? 'ace' : (i === who || Math.random() < .7 ? 'cheer' : 'idle'), kind === 'ace' ? 4.5 : 2.6));
  if (kind === 'end') { gdQueue(sp.d, sp.d.say.end, lineSecsGd(sp.d.say.end), 'end', true); return; }
  if (kind === 'miss' && Math.random() < .35) return; // (they do not groan at everything)
  const t = gdPick(sp.d, kind); gdQueue(sp.d, t, lineSecsGd(t), kind, true);
}
function gdAtTee(first) {
  const i = G.hole, sis = GD.sis ? GD.sis[i % 3] : null, text = GD_JOKES[i]; GD.joke = { hole: i, who: GD_SIS[i % 3].name, text };
  GD.q = GD.q.filter(l => l.kind === 'intro'); GD.cur = GD.cur && GD.cur.kind === 'intro' ? GD.cur : null;
  if (first) GD_SIS.forEach(d => GD.q.push({ d, text: d.say.intro, secs: lineSecsGd(d.say.intro) + .4, kind: 'intro' }));
  GD.q.push({ d: GD_SIS[i % 3], text, secs: lineSecsGd(text) + 1, kind: 'joke', wait: first ? .4 : 1.8 }); void sis;
}
function gdTickLines(dt) {
  GD.t2 = (GD.t2 || 0) + dt;
  if (GD.cur && GD.t2 >= GD.cur.until) { GD.cur = null; if (GD.bubbleEl && !GD.q.length) GD.bubbleEl.classList.remove('on'); }
  if (!GD.cur && GD.q.length) { const it = GD.q[0]; if (it.wait) { it.wait -= dt; if (it.wait > 0) return; }
    const pk = voicePacks[it.d.pack]; if (!(window.DAISY_CLIPS && window.DAISY_CLIPS[it.d.pack]) && pk && pk.el && (it.hold = (it.hold || 0) + dt) < 20) return; // (her voice pack is still on its way: the line waits for it, it is not dropped)
    GD.q.shift(); gdShow(it.d, it.text, it.secs, it.kind); }
  if (GD.cur && GD.bubbleEl) gdPlaceBubble();
}

/* ---------------- Hooks: starting a hole, entering and leaving the gardens, shots, speech, frames ---------------- */
{
  const baseStart = volcStartHole;
  volcStartHole = function (i) {
    baseStart(i); const first = !GD.introDone && i === 0; GD.introDone = GD.introDone || first || i > 0;
    gdPlaceSisters(); GD.lava = false; GD.routeKey = ''; gdAtTee(first); G.fovOverride = gdFov();
    const a = volcAimPoint(); if (a && G.club === PUTTER) { G.aimYaw = yawTo(a.x - G.ball.x, a.z - G.ball.z); Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); }
  };
  const baseEnter = volcEnter;
  volcEnter = function () { GD.introDone = false; GD.q = []; GD.cur = null; GD.t = 0; GD.t2 = 0; for (const d of GD_SIS) loadVoicePack(d.pack); gdLoadSisters(); baseEnter(); }; // (the sisters' voice packs and models load only now, when the gardens open)
  const baseLeave = volcLeave;
  volcLeave = function () { baseLeave(); { const m = $('msg'); if (m) { m.style.left = ''; m.style.transform = ''; m.style.maxWidth = ''; m.style.top = ''; } } if (GD.sis) for (const o of GD.sis) { o.on = false; o.fig.visible = false; } if (GD.bubbleEl) GD.bubbleEl.classList.remove('on'); GD.q = []; GD.cur = null; G.fovOverride = 0; };
  const baseSay = say; say = function (t, s, a) { if (G.volc) return; return baseSay(t, s, a); }; // (Daisy's drive-by quips would have no recording here: the sisters do the cheering)
  const baseStop = ballStop;
  ballStop = function (res) {
    if (!(G.volc && H && H.volcg && H.poly) || G.pturn || G.range) return baseStop(res);
    const lava = res === 'ob' && GD.lava, d0 = Math.hypot(H.pin[0] - G.shotFrom.x, H.pin[1] - G.shotFrom.z); GD.lava = false;
    baseStop(res); if (lava) showMsg('Lava! Back to the tee', 'It is only painted, but the ball is hot · +1 stroke', 3);
    const dPin = Math.hypot(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z);
    if (res === 'holed') gdReact(G.strokes === 1 ? 'ace' : 'holed'); else if (lava || res === 'water') gdReact('miss'); else gdReact(dPin < 2.4 || dPin < d0 * .45 ? 'good' : dPin > d0 + .4 ? 'miss' : (Math.random() < .5 ? 'good' : 'miss'));
  };
  const baseDone = volcHoleDone; volcHoleDone = function () { baseDone(); if (G.hole === VOLC_HOLES.length - 1) gdReact('end'); };
  const baseTick = siTick; siTick = function (dt) { baseTick(dt); gdTick(dt); };
}
const gdFov = () => (VOLC.on && innerWidth < innerHeight * .8) ? 86 : 0; // a phone held upright: a wider view keeps the three sisters beside the tee on screen
function gdStack() { // top-down: HUD cards and the swing meter, the Exit buttons (portrait), the joke bubble, then the hole banner: none over another
  const bar = VOLC.bar, msg = $('msg'), land = innerWidth > innerHeight && innerHeight <= 520;
  if (bar && bar.classList.contains('on') && document.body.classList.contains('touch') && !land) {
    let low = 0; for (const id of ['tl', 'tr', 'meterWrap', 'swingTut']) { const e = $(id); if (e && e.offsetParent !== null) { const r = e.getBoundingClientRect(); if (r.height && r.top < innerHeight * .4) low = Math.max(low, r.bottom); } } bar.style.top = (low ? low + 6 : 8) + 'px';
  }
  if (!msg) return; msg.style.top = ''; if (!land) { msg.style.left = ''; msg.style.transform = ''; msg.style.maxWidth = ''; } const shown = msg.textContent && parseFloat(getComputedStyle(msg).opacity) > .05; if (!shown && !land) return;
  let floor = 0; const mr = msg.getBoundingClientRect();
  if (land) { // (a phone on its side: the three sisters stand in the middle of the screen, so the banner takes the left column, under the joke bubble, and never covers a sister)
    const bb = GD.bubbleEl && GD.bubbleEl.classList.contains('on') ? GD.bubbleEl.getBoundingClientRect() : null, left = 8, right = Math.max(180, Math.min(300, Math.round(innerWidth * .36)));
    msg.style.left = left + 'px'; msg.style.transform = 'none'; msg.style.maxWidth = (right - left) + 'px'; floor = Math.max(bb ? Math.round(bb.bottom + 8) : 0, Math.round(innerHeight * .46));
  }
  else { for (const e of [bar && bar.classList.contains('on') ? bar : null, GD.bubbleEl && GD.bubbleEl.classList.contains('on') ? GD.bubbleEl : null]) if (e) { const r = e.getBoundingClientRect(); if (r.left < mr.right && r.right > mr.left && r.top < innerHeight * .6) floor = Math.max(floor, r.bottom + 8); } }
  if (land || floor > mr.top) msg.style.top = floor + 'px';
}
function gdTick(dt) {
  if (!VOLC.on) return;
  if (G.state !== 'flight') GD.t += dt; const fv = gdFov(); if (G.fovOverride !== fv && VOLC.phase !== 'out') G.fovOverride = fv;
  gdAnimate(); gdPoseSisters(dt); gdTickLines(dt); gdStack();
}
GD.geo = gdGeo; GD.blocked = (i, t) => { const g = gdGeo(); const gt = g && g.gates[i]; return gt ? gt.blocked(0, t == null ? GD.t : t) : false; };
GD.mover = (t) => { const g = gdGeo(); return g ? g.movers.map(m => m.at(t == null ? GD.t : t)) : []; };
window.GD = GD;
