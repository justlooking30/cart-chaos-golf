'use strict';
// Building a hole: terrain, bridges, hills, coast, trees, grass, water, rocks and loadHole().

/* ---------------- Course building ---------------- */
let H = null;            // current hole data + derived bits
let holeGroup = null;
let trees = [];

function blobs(list, seed) { // each hazard circle -> 3 overlapping circles for an organic shape; 4th value = which hazard
  const r = rng(seed); const out = [];
  list.forEach(([x, z, rad], idx) => {
    out.push([x, z, rad, idx]);
    for (let k = 0; k < 2; k++) { const a = r() * Math.PI * 2; out.push([x + Math.cos(a) * rad * .55, z + Math.sin(a) * rad * .55, rad * (.55 + r() * .2), idx]); }
  });
  return out;
}
function distToPolyline(x, z, pts) {
  let best = 1e9;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / L, 0, 1);
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}

/* ---------------- Terrain: rolling ground, tilted greens, sunken bunkers, ponds in hollows ---------------- */
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function hash2(i, j) { let h = (i * 374761393 + j * 668265263 + H.seed * 982451653) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, z) {
  const i = Math.floor(x), j = Math.floor(z), fx = x - i, fz = z - j, u = fx * fx * (3 - 2 * fx), v = fz * fz * (3 - 2 * fz);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}
const fbm = (x, z) => vnoise(x, z) * .6 + vnoise(x * 2.1 + 5.3, z * 2.1 - 1.7) * .28 + vnoise(x * 4.3 - 2.1, z * 4.3 + 8.2) * .12;
/* Bridges (free drive). Each site: centre x, z, heading, total length, deck height above the ground, kind */
const BRIDGE_SITES = [
  [45, 262, Math.atan2(55, 100), 88, 3.2, 'pond'],   // broken bridge across the pond: jump the gap
  [-50, 150, 0, 46, 5, 'nowhere'],                   // bridges to nowhere: ramp up, fly off the end
  [160, 290, -2.6, 44, 4.5, 'nowhere'],
  [-40, 400, .35, 96, 8, 'viaduct'],                 // long, high viaduct that ends in mid-air
];
function makeBridges() {
  if (!H.drive || H.isle) return [];
  const spans = [];
  for (const [cx, cz, ang, len, hgt, kind] of BRIDGE_SITES) {
    const sa = Math.sin(ang), ca = Math.cos(ang), at = u => heightAt(cx + sa * u, cz + ca * u);
    let top = -1e9; for (let u = -len / 2; u <= len / 2; u += 2) top = Math.max(top, at(u));
    const yA = at(-len / 2), yB = at(len / 2);
    if (kind === 'pond') {
      const yD = Math.max(top, H.waterLevels[0] || 0) + hgt;
      spans.push({ cx, cz, ang, u0: -len / 2, u1: -7, w: 4.2, yA, yD, rampIn: 13, kick: 5 });
      spans.push({ cx, cz, ang, u0: 7, u1: len / 2, w: 4.2, yB, yD, rampOut: 13 });
    } else {
      const yD = Math.max(top - 1, yA) + hgt;
      spans.push({ cx, cz, ang, u0: -len / 2, u1: len / 2, w: kind === 'viaduct' ? 4.6 : 4, yA, yD, rampIn: kind === 'viaduct' ? 26 : 15, kick: 5 });
    }
  }
  return spans;
}
function spanY(sp, u) { // deck height along a span
  if (sp.rampIn && u < sp.u0 + sp.rampIn) return lerp(sp.yA, sp.yD, sstep(0, 1, (u - sp.u0) / sp.rampIn) * .3 + (u - sp.u0) / sp.rampIn * .7);
  if (sp.rampOut && u > sp.u1 - sp.rampOut) return lerp(sp.yD, sp.yB, (u - (sp.u1 - sp.rampOut)) / sp.rampOut);
  if (sp.kick && u > sp.u1 - sp.kick) return sp.yD + 1.4 * ((u - (sp.u1 - sp.kick)) / sp.kick) ** 1.6;
  return sp.yD;
}
function bridgeY(x, z) {
  let best = -1e9;
  for (const sp of H.bridges || []) {
    const dx = x - sp.cx, dz = z - sp.cz, sa = Math.sin(sp.ang), ca = Math.cos(sp.ang), u = dx * sa + dz * ca, v = dx * ca - dz * sa;
    if (u >= sp.u0 && u <= sp.u1 && Math.abs(v) <= sp.w / 2) best = Math.max(best, spanY(sp, u));
  }
  return best;
}
function surfaceY(x, z, refY) { // the cart drives on a deck if it is on (or dropping onto) it, otherwise on the ground
  const t = heightAt(x, z), b = bridgeY(x, z);
  return b > t && b <= refY + .8 ? b : t;
}
const plankTex = canvasTex(256, (x, S) => {
  x.fillStyle = '#7a5a3c'; x.fillRect(0, 0, S, S); const r = rng(61);
  for (let k = 0; k < 8; k++) { const y = k * S / 8, v = 95 + r() * 40 | 0; x.fillStyle = `rgb(${v + 30},${v},${v * .65 | 0})`; x.fillRect(0, y + 1, S, S / 8 - 3);
    for (let g = 0; g < 30; g++) { x.fillStyle = 'rgba(60,40,25,.25)'; x.fillRect(r() * S, y + 2 + r() * (S / 8 - 6), 20 + r() * 60, 1); } }
  x.fillStyle = 'rgba(30,20,10,.8)'; for (let k = 0; k < 8; k++) x.fillRect(0, k * S / 8, S, 2);
});
plankTex.encoding = THREE.sRGBEncoding;
const deckMat = new THREE.MeshStandardMaterial({ map: plankTex, roughness: .85, color: 0xd8c8b0 });
const beamMat = M(0x5b4632, { roughness: .9 }), stoneMat = M(0x8d8a82, { roughness: .95 });
function solidSpan(sp, xoff, u, hu, hv, y0, y1, name, deck) { // a box on a bridge: xoff across the deck, u along it (the bridge's own frame, see makeBridges), half sizes hu along and hv across
  const sa = Math.sin(sp.ang), ca = Math.cos(sp.ang); solidBox(sp.cx + sa * u + ca * xoff, sp.cz + ca * u - sa * xoff, hu, hv, sp.ang, { y0, y1, name, deck });
}
function buildBridges() {
  for (const sp of H.bridges || []) {
    const g = new THREE.Group(); g.position.set(sp.cx, 0, sp.cz); g.rotation.y = sp.ang; holeGroup.add(g);
    const step = 2;
    for (let u = sp.u0; u < sp.u1 - .01; u += step) { // the deck, as short tilted plank sections following the profile
      const ub = Math.min(sp.u1, u + step), ya = spanY(sp, u), yb = spanY(sp, ub), du = ub - u, dy = yb - ya, L = Math.hypot(du, dy);
      const geo = new THREE.BoxGeometry(sp.w, .3, L + .05); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * L / 1.2);
      const d = new THREE.Mesh(geo, deckMat); d.position.set(0, (ya + yb) / 2 - .15, (u + ub) / 2); d.rotation.x = -Math.atan2(dy, du); g.add(d);
      solidSpan(sp, 0, (u + ub) / 2, du / 2, sp.w / 2, Math.min(ya, yb) - .3, Math.min(ya, yb) - .1, 'bridge deck', true); // the underside of the deck: a cart cannot drive in under a deck lower than its roof (it is skipped while riding on the deck)
      // rails and posts where the deck is up off the ground
      const ground = heightAt(sp.cx + Math.sin(sp.ang) * u, sp.cz + Math.cos(sp.ang) * u);
      if (ya - ground > 1.2) for (const side of [-1, 1]) {
        solidSpan(sp, side * (sp.w / 2 - .1), (u + ub) / 2, du / 2 + .05, .1, Math.min(ya, yb) - .1, Math.max(ya, yb) + 1.2, 'bridge rail'); // the rail and its posts are a low wall (solid.js)
        const post = new THREE.Mesh(new THREE.BoxGeometry(.14, 1.1, .14), beamMat); post.position.set(side * (sp.w / 2 - .1), ya + .55, u); g.add(post);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(.1, .12, L + .1), beamMat); rail.position.set(side * (sp.w / 2 - .1), (ya + yb) / 2 + 1.05, (u + ub) / 2); rail.rotation.x = -Math.atan2(dy, du); g.add(rail);
      }
      // stone piers down to the ground (or the pond bed) every few yards
      if (Math.round(u - sp.u0) % 8 === 0 && ya - ground > 1.5) for (const side of [-1, 1]) {
        solidSpan(sp, side * (sp.w / 2 - .5), u, .3, .3, ground - .8, ya - .3, 'bridge support');
        const hgt = ya - ground + .5; const pier = new THREE.Mesh(new THREE.BoxGeometry(.55, hgt, .55), stoneMat); pier.position.set(side * (sp.w / 2 - .5), ground - .5 + hgt / 2 - .3, u); g.add(pier);
      }
    }
    for (const side of [-1, 1]) { // long beams under the deck
      const beam = new THREE.Mesh(new THREE.BoxGeometry(.25, .45, 1), beamMat); beam.visible = false; g.add(beam);
    }
    shadowy(g);
  }
}

function makeHills() { // free-drive only: big rolling hills everywhere, plus a line of jump ramps down the fairway
  if (H.fixedHills) return H.fixedHills; // Cart Race (js/racedata.js): the circuit's own hills
  if (!H.drive || H.isle) return [];
  const r = rng(H.seed * 13 + 5), out = [], b = H.b;
  const clearOf = (x, z, rad) => (!H.coast || seaD(x, z) > rad + 30) && BRIDGE_SITES.every(([bx, bz, , len]) => Math.hypot(x - bx, z - bz) > rad + len / 2 + 8) && Math.hypot(x, z) > rad + 22 && Math.hypot(x - H.green[0], z - H.green[1]) > rad + H.green[2] + 6 && H.water.every(([wx, wz, wr]) => Math.hypot(x - wx, z - wz) > rad + wr * 1.4 + 4);
  for (let n = 0, tries = 0; n < 26 && tries < 400; tries++) {
    const x = b.minX + 40 + r() * (b.W - 80), z = b.minZ + 40 + r() * (b.Hh - 80), rad = 16 + r() * 18, h = 4 + r() * 8;
    if (clearOf(x, z, rad * .6)) { out.push([x, z, rad, h]); n++; }
  }
  for (let k = 0; k < H.fairway.length - 1; k++) { // ramps: short, steep humps you can jump off at speed
    const [ax, az] = H.fairway[k], [bx, bz] = H.fairway[k + 1], L = Math.hypot(bx - ax, bz - az);
    for (let d = 35; d < L - 15; d += 55) { const x = ax + (bx - ax) * d / L + (r() - .5) * 12, z = az + (bz - az) * d / L; if (clearOf(x, z, 6)) { const rr = 6 + r() * 2.5, hh = 2.4 + r() * 1.1, first = !out.some(o => o[4]); out.push(first ? [x, z, 5.4, 4.4, true] : [x, z, rr, hh, true]); } } // the very first ramp is taller and steeper: at the speeds you reach it (about 35 mph) it is a real launch, not a hop
  }
  return out;
}
const FAIRWAY_FLAT = .68, FAIRWAY_BLEND = 12; // fairways keep about a third of the land's undulation, fading back to the full hills over 12 m of rough
function rawHeight(x, z) {
  const d = distToPolyline(x, z, H.fairway) - H.fw, rw = sstep(-4, 24, d); // rw: 0 on the fairway, 1 deep in the rough
  const de = distToPolyline(x, z, H.fwExt || (H.fwExt = [[0, 0], ...H.fairway])) - H.fw; // the strip from the tee to the first fairway point is flattened too, so there is no step off the tee
  const k = 1 - FAIRWAY_FLAT * (1 - sstep(0, FAIRWAY_BLEND, Math.min(d, de))); // 1/3 on the fairway, 1 in the rough: gently rolling playing surface, soft edges, no steps
  let hl = 0, ramps = 0; for (const [hx, hz, hr, hh, ramp] of H.hills) { const q = ((x - hx) ** 2 + (z - hz) ** 2) / (hr * hr); if (q < 9) { if (ramp) ramps += hh * Math.exp(-q); else hl += hh * Math.exp(-q); } } // the free-drive jump ramps stay as they are
  return (H.range ? .3 : 1) * (ramps + k * (hl + fbm(x / 85, z / 85) * 3.4 + fbm(x / 28 + 11, z / 28 - 4) * .45) + rw * (fbm(x / 28 + 11, z / 28 - 4) * .75 + fbm(x / 10 - 3, z / 10 + 9) * .75));
}
function knollAt(x, z) { // a rounded headland raised under the tee (hole option knoll: [x, z, radius, height])
  const k = H.knoll; if (!k) return 0; const u = Math.min(1, Math.hypot(x - k[0], z - k[1]) / k[2]);
  if (k[4]) { const c = Math.cos(u * Math.PI / 2); return k[3] * c * c; } // a 5th number (1) = a soft rounded bell, for the raised tees of #184: no flat top, no ledge at the foot
  return k[3] * (1 - sstep(0, 1, u));
}
function moundAt(x, z) { // raised ground (hole option mounds: [[x, z, radius, height]]): a rise to a green on a hill, or a crest that hides it
  let m = 0; for (const [mx, mz, mr, mh] of H.mounds || []) m += mh * (1 - sstep(0, 1, Math.hypot(x - mx, z - mz) / mr)); return m;
}
function landHeight(x, z) {
  if (x <= H.b.minX || x >= H.b.maxX || z <= H.b.minZ || z >= H.b.maxZ) return endlessLand(x, z); // the endless country beyond the course (world chunks)
  let h = rawHeight(x, z) + knollAt(x, z) + moundAt(x, z) + (H.dunes ? duneAt(x, z) : 0);
  const [gx, gz, gr] = H.green, gw = 1 - sstep(gr + 1, gr + 13, Math.hypot(x - gx, z - gz));
  if (gw > 0) { const gh = H.greenH + (x - gx) * H.gTilt[0] + (z - gz) * H.gTilt[1] + Math.sin((x - gx) / 5.5 + H.seed) * Math.cos((z - gz) / 6.5) * .16; h += (gh - h) * gw; }
  const tw = 1 - sstep(0, H.knoll && H.knoll[4] ? 18 : 7, H.isle ? Math.hypot(x, z - 3) - 8 : Math.max(Math.abs(x) - 5, Math.abs(z) - 6)); if (tw > 0) h += (H.teeH - h) * tw;
  const e = Math.min(x - H.b.minX, H.b.maxX - x, z - H.b.minZ, H.b.maxZ - z);
  return h * sstep(0, 35, e);
}
const coastWander = (z, z0) => 45 * (Math.sin(z / 430 + 1.3) - Math.sin(z0 / 430 + 1.3)) + 20 * (Math.sin(z / 157) - Math.sin(z0 / 157)); // the coast meanders on past the ends of the hand-made part
/* The sea is east (+x) of the coast line, or west (-x) when a hole says coastSide: -1 (H.cs = -1: the sea on the player's RIGHT). seaD = how far inland of the shoreline a point is (negative = in the sea). */
const seaD = (x, z) => H.cs < 0 ? x - coastX(z) : coastX(z) - x;
function coastX(z) { // x of the cliff edge at this z (ocean is beyond it)
  const c = H.coast; if (z <= c[0][1]) return c[0][0] + coastWander(z, c[0][1]);
  for (let k = 0; k < c.length - 1; k++) if (z <= c[k + 1][1]) { const t = (z - c[k][1]) / (c[k + 1][1] - c[k][1]); return c[k][0] + (c[k + 1][0] - c[k][0]) * t; }
  return c[c.length - 1][0] + coastWander(z, c[c.length - 1][1]);
}
const SEA_Y = -7;
function heightAt(x, z) {
  let h = landHeight(x, z);
  if (H.isle) h = isleShape(x, z, h); // the secret island (island.js): a lagoon island in open sea
  else if (H.beach) { // a sandy beach that slopes gently into the sea, so the cart can drive straight in
    const d = seaD(x, z); if (d < 25) { const t = sstep(25, -40, d); h += (H.seaY - 3 - h) * t; }
  } else if (H.coastal) { // headlands rise a little toward the edge, then a sheer rocky cliff drops to the sea
    const d = seaD(x, z);
    if (d < 50) { h -= 1.6 * (1 - sstep(3, 50, d)); if (d < 2) { const t = sstep(2, -6, d); h += ((H.seaY ?? SEA_Y) - 2.5 + fbm(x / 6, z / 6) * 1.2 - h) * t; } } // land falls gently toward the edge, then the cliff
  }
  // ponds: keep the land around a pond above its water line, then scoop out the hollow
  for (let p = 0; p < H.water.length; p++) {
    const [px, pz, pr] = H.water[p]; const R = pr * 1.35 + 2, d0 = Math.hypot(x - px, z - pz); if (d0 > R + 6) continue;
    const lv = H.waterLevels[p];
    h += (Math.max(h, lv + .12) - h) * (1 - sstep(R, R + 6, d0));
    let w = 0; for (const [wx, wz, wr, wp] of H.waterBlobs) if (wp === p) w = Math.max(w, 1 - sstep(wr - 4, wr + 3, Math.hypot(x - wx, z - wz)));
    h += (Math.min(h, lv - .6) - h) * w;
  }
  let dep = 0;
  for (const [bx, bz, br] of H.bunkerBlobs) { const d = Math.hypot(x - bx, z - bz); if (d < br + 1) dep = Math.max(dep, 1 - sstep(br * .35, br + .9, d)); }
  return h - dep * .55;
}
function prepTerrain() {
  const r = rng(H.seed + 77);
  H.teeH = 0; H.greenH = 0; H.gTilt = [0, 0]; H.waterLevels = [];
  H.teeH = rawHeight(0, 0) + knollAt(0, 0) + .3 + (H.teeLift || 0);
  H.greenH = rawHeight(H.green[0], H.green[1]) + moundAt(H.green[0], H.green[1]) + .15;
  const a = r() * 6.28, m = .016 + r() * .012; H.gTilt = [Math.cos(a) * m, Math.sin(a) * m];
  H.water.forEach(([x, z, rad], p) => {
    let lo = 1e9; const R = rad * 1.35 + 2;
    for (let k = 0; k < 40; k++) { const ang = k / 40 * 6.28; lo = Math.min(lo, landHeight(x + Math.cos(ang) * R, z + Math.sin(ang) * R)); }
    H.waterLevels[p] = lo - .25;
  });
}
const groundY = (x, z) => heightAt(x, z);

function cartPathPoints() { // a concrete path along the right of the hole that steers around water and sand
  const pts = [[8, -4], ...H.fairway, [H.green[0], H.green[1] - H.green[2] - 4]], out = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const [ax, az] = pts[k], [bx, bz] = pts[k + 1], L = Math.hypot(bx - ax, bz - az), nx = (bz - az) / L, nz = -(bx - ax) / L;
    for (let d = 0; d < L; d += 4) {
      let x = ax + (bx - ax) * d / L - nx * (H.fw + 11), z = az + (bz - az) * d / L - nz * (H.fw + 11);
      for (const [hx, hz, hr] of [...H.waterBlobs, ...H.bunkerBlobs]) { const dd = Math.hypot(x - hx, z - hz), need = hr + 6; if (dd < need) { x = hx + (x - hx) / dd * need; z = hz + (z - hz) / dd * need; } }
      if (H.coastal && seaD(x, z) < 10) continue; // (the path stays on land: an inlet across the hole leaves a gap in it)
      out.push([x, z]);
    }
  }
  return out;
}
function paintCourse(ctx, s, mode) {
  const { minX, minZ, W, Hh } = H.b;
  const P = (x, z) => [(x - minX) * s, (z - minZ) * s];
  const tex = mode === 'tex', mask = mode === 'mask';
  const idc = v => `rgb(${v},${v},${v})`;
  const circle = (x, z, rad, fill) => { const [px, pz] = P(x, z); ctx.fillStyle = fill; ctx.beginPath(); ctx.arc(px, pz, Math.max(.1, rad * s), 0, Math.PI * 2); ctx.fill(); };
  const soft = (c, x, z, rad, rgb, a) => { const [px, pz] = P(x, z); const g = c.createRadialGradient(px, pz, 0, px, pz, rad * s); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(px - rad * s, pz - rad * s, rad * s * 2, rad * s * 2); };
  const strokePath = (pts, width, style, c) => {
    c.lineWidth = width * s; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = style; c.beginPath();
    pts.forEach(([x, z], i) => { const [px, pz] = P(x, z); i ? c.lineTo(px, pz) : c.moveTo(px, pz); }); c.stroke();
  };
  const r = rng(H.seed + 5);
  if (mask) { // R: fairway stripes, G: green/tee checkerboard, B: mowing direction of each fairway leg
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W * s, Hh * s);
    if (!H.isle) strokePath(H.fairway, H.fw * 2 + 7, 'rgb(0,0,255)', ctx); // B where R is 0: the first cut beside the fairway (the ground shader keeps it lighter than the rough)
    for (let k = 0; k < H.fairway.length - 1; k++) {
      const [ax, az] = H.fairway[k], [bx, bz] = H.fairway[k + 1], a = Math.atan2(bx - ax, bz - az);
      strokePath([[ax, az], [bx, bz]], H.fw * 2, `rgb(255,0,${Math.round((a / Math.PI + .5) * 255)})`, ctx);
    }
    circle(H.green[0], H.green[1], H.green[2], 'rgb(0,255,128)');
    { const [px, pz] = P(-5, -6); ctx.fillStyle = 'rgb(0,200,128)'; ctx.fillRect(px, pz, 10 * s, 12 * s); }
    return;
  }
  // rough: mottled, with straw-coloured and dark patches
  ctx.fillStyle = tex ? '#2f4a1b' : idc(0); ctx.fillRect(0, 0, W * s, Hh * s);
  if (tex && H.isle) islePaintBase(ctx, s); // sand, lagoon and tropical turf from the island's own height field
  else if (tex) { // real turf is never one colour: damp dark patches, lush green, dry yellow-brown spots, then a fine speckle of individual blades
    for (let i = 0; i < W * Hh / 14; i++) { const q = r(); soft(ctx, minX + r() * W, minZ + r() * Hh, 1.5 + r() * r() * 16, q < .3 ? '24,42,12' : q < .5 ? '58,86,30' : q < .72 ? '92,112,44' : q < .88 ? '128,120,56' : '150,128,64', .06 + r() * .12); }
    for (let i = 0; i < W * Hh * (LOWQ ? .25 : .5); i++) { const q = r(); ctx.fillStyle = q < .4 ? 'rgba(25,45,14,.45)' : q < .7 ? 'rgba(110,135,55,.4)' : q < .9 ? 'rgba(150,135,70,.35)' : 'rgba(190,175,110,.3)'; const [px, pz] = P(minX + r() * W, minZ + r() * Hh); ctx.fillRect(px, pz, 1 + r() * 1.5, 1 + r() * 2); }
  }
  if (tex) { // cart path
    const cp = H.cartPath; strokePath(cp, 3.4, '#6f6a5c', ctx); strokePath(cp, 2.8, '#a6a296', ctx);
    for (let i = 0; i < cp.length; i += 2) { const [px, pz] = P(cp[i][0], cp[i][1]); ctx.fillStyle = 'rgba(80,75,65,.25)'; ctx.fillRect(px - 1, pz - 1, 2, 2); }
  }
  // first cut: a darker, slightly longer band right beside the fairway
  if (tex && !H.isle) strokePath(H.fairway, H.fw * 2 + 14, 'rgba(70,112,42,.3)', ctx); // a soft shoulder so rough eases into the first cut
  if (tex && !H.isle) strokePath(H.fairway, H.fw * 2 + 7, '#4b7f2c', ctx);
  if (tex && !H.isle) {
    const tc = document.createElement('canvas'); tc.width = ctx.canvas.width; tc.height = ctx.canvas.height; const t = tc.getContext('2d');
    strokePath(H.fairway, H.fw * 2, '#4f8a30', t);
    t.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 700; i++) soft(t, minX + r() * W, minZ + r() * Hh, 3 + r() * 7, r() < .5 ? '60,95,25' : '140,170,70', .1);
    for (let i = 0; i < 5200; i++) soft(t, minX + r() * W, minZ + r() * Hh, .7 + r() * 2.6, r() < .55 ? '58,98,30' : '140,172,72', .09); // finer, tighter mottle
    for (const [wx, wz, wr] of [[0, 10, 9], [H.green[0], H.green[1] - H.green[2] - 6, 8]]) soft(t, wx, wz, wr, '150,128,64', .28); // worn, a touch dry round the tee and in front of the green
    // divots in the landing zone: small scars filled with sand
    for (let i = 0; i < 260; i++) {
      const k = Math.floor(r() * (H.fairway.length - 1)), [ax, az] = H.fairway[k], [bx, bz] = H.fairway[k + 1], u = r();
      const x = ax + (bx - ax) * u + (r() - .5) * H.fw * 1.5, z = az + (bz - az) * u + (r() - .5) * 4; const [px, pz] = P(x, z);
      t.save(); t.translate(px, pz); t.rotate(r() * .6 - .3); t.fillStyle = r() < .6 ? 'rgba(168,150,105,.85)' : 'rgba(110,95,60,.8)'; t.beginPath(); t.ellipse(0, 0, .18 * s, .3 * s, 0, 0, 7); t.fill(); t.restore();
    }
    ctx.filter = 'blur(.8px)'; ctx.drawImage(tc, 0, 0); ctx.filter = 'none';
  } else if (!H.isle) strokePath(H.fairway, H.fw * 2, idc(60), ctx);
  if (H.isle) { // the island's tee and fairway are soft ovals, not boxes
    const oval = (x, z, rx, rz, fill) => { const [px, pz] = P(x, z); ctx.fillStyle = fill; ctx.beginPath(); ctx.ellipse(px, pz, rx * s, rz * s, 0, 0, 7); ctx.fill(); };
    oval(0, 3, 8.5, 9.5, tex ? '#4a8a30' : idc(30)); if (tex) oval(0, 3, 7.4, 8.4, '#5c9c3a');
  } else { const [px, pz] = P(-5, -6); ctx.fillStyle = tex ? '#529034' : idc(30); ctx.fillRect(px, pz, 10 * s, 12 * s);
    if (tex) { ctx.fillStyle = '#5c9c3a'; ctx.fillRect(px + .35 * s, pz + .35 * s, 9.3 * s, 11.3 * s); ctx.strokeStyle = 'rgba(40,78,28,.16)'; ctx.lineWidth = .9 * s; ctx.strokeRect(px, pz, 10 * s, 12 * s); ctx.strokeStyle = 'rgba(40,78,28,.14)'; ctx.lineWidth = .35 * s; ctx.strokeRect(px, pz, 10 * s, 12 * s); } } // a neat mown tee box
  const [gx, gz, gr] = H.green;
  const feather = (rad, rgb, f) => { const [px, pz] = P(gx, gz), R = (rad + f) * s, g = ctx.createRadialGradient(px, pz, 0, px, pz, R); g.addColorStop(0, `rgb(${rgb})`); g.addColorStop((rad - f) / (rad + f), `rgb(${rgb})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px, pz, R, 0, 7); ctx.fill(); }; // a disc whose edge melts into what is beneath: no hard pixel line
  if (tex) { feather(gr + 5.5, '84,134,52', 1.6); circle(gx, gz, gr + 3.4, '#5a9a38'); circle(gx, gz, gr + 1.6, '#3a7a46'); circle(gx, gz, gr, '#58ad54'); } // a lighter first cut, a bright fringe, a 1.6 yd darker, bluer collar with a crisp edge, then the putting surface
  else { circle(gx, gz, gr + 3, idc(110)); circle(gx, gz, gr, idc(160)); } // (the id map keeps its crisp edges: lies are unchanged)
  if (H.targets) paintRangeTargets(circle, tex, idc);
  if (tex && H.dunes) dunePaint(ctx, s, P, soft); // Heron Dunes (cliffside.js)
  if (tex) { for (let i = 0; i < 140; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * gr; soft(ctx, gx + Math.cos(a) * d, gz + Math.sin(a) * d, 1 + r() * 2.6, r() < .5 ? '60,110,60' : '120,170,100', .08); } }
  // bunkers: grass face, damp darker rim, bright raked sand
  for (const [x, z, rad] of H.bunkerBlobs) circle(x, z, rad + (tex ? .7 : 0), tex ? '#5e6a3a' : idc(210));
  if (tex) {
    for (const [x, z, rad] of H.bunkerBlobs) circle(x, z, rad, '#c9b78f');
    for (const [x, z, rad] of H.bunkerBlobs) circle(x, z, rad - .5, '#e6d9b8');
    for (const [x, z, rad] of H.bunkerBlobs) for (let k = 0; k < rad * 40; k++) { const a = r() * 6.28, d = Math.sqrt(r()) * (rad - .6); const [px, pz] = P(x + Math.cos(a) * d, z + Math.sin(a) * d); ctx.fillStyle = r() < .5 ? 'rgba(150,130,95,.2)' : 'rgba(255,250,235,.25)'; ctx.fillRect(px, pz, 1.5, 1.5); }
  }
  if (H.coastal && !H.isle) {
    const sea = (shift, fill) => { ctx.fillStyle = fill; ctx.beginPath(); H.coast.forEach(([x, z], k) => { const [px, pz] = P(x + (H.cs < 0 ? -shift : shift), z); k ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz); }); const farX = H.cs < 0 ? minX - 50 : minX + W + 50, [ex, ez] = P(farX, H.coast[H.coast.length - 1][1]), [sx2, sz2] = P(farX, H.coast[0][1]); ctx.lineTo(ex, ez); ctx.lineTo(sx2, sz2); ctx.closePath(); ctx.fill(); };
    if (tex) {
      ctx.lineWidth = 16 * s; ctx.strokeStyle = 'rgba(120,115,60,.35)'; ctx.lineJoin = 'round'; ctx.beginPath(); H.coast.forEach(([x, z], k) => { const [px, pz] = P(x - 6 * (H.cs < 0 ? -1 : 1), z); k ? ctx.lineTo(px, pz) : ctx.moveTo(px, pz); }); ctx.stroke(); // wind-burnt grass on the cliff top
      if (H.beach) { sea(-16, '#cdbd93'); sea(-9, '#dccda5'); sea(-3, '#b9a67c'); sea(2, '#7f9f93'); sea(10, '#3f6a6e'); sea(26, '#1f3a44'); } // dry sand, wet sand, shallows, deep water
      else { sea(0, '#6e6556'); sea(1.5, '#5d5446'); sea(4, '#4d463b'); sea(7.5, '#a89a76'); sea(10, '#3f5a58'); sea(16, '#1f3a44'); } // rock face, ledges, beach, shallows
      for (let i = 0; i < 900; i++) { const zz = H.coast[0][1] + r() * (H.coast[H.coast.length - 1][1] - H.coast[0][1]), xx = coastX(zz) + (H.cs < 0 ? -1 : 1) * r() * 7; const [px, pz] = P(xx, zz); ctx.fillStyle = r() < .5 ? 'rgba(40,35,30,.35)' : 'rgba(170,160,140,.3)'; ctx.fillRect(px, pz, 2 + r() * 5, 1 + r() * 3); }
    } else sea(0, idc(250));
  }
  for (const [x, z, rad] of H.waterBlobs) circle(x, z, rad + (tex ? 1.5 : 0), tex ? '#4a4a2c' : idc(250));
  for (const [x, z, rad] of H.waterBlobs) if (!tex) circle(x, z, rad, idc(250));
}

const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: .3, side: THREE.DoubleSide, roughness: .75 });
leafMat.onBeforeCompile = sh => { // hide leaf sprays seen almost edge-on, which would show as streaks
  sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  if (abs(dot(normalize(normal), normalize(vViewPosition))) < .28) discard;');
};
leafTex.encoding = THREE.sRGBEncoding; barkTex.encoding = THREE.sRGBEncoding; hairTex.encoding = THREE.sRGBEncoding;
const leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: .3 });
const barkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 1, color: 0xc8bba8 });
const TREE_K = 1.7; // how much taller the trees are than the first version (1.5-2x)
const trunkGeo = new THREE.CylinderGeometry(.62, 1, 1, 10, 1); trunkGeo.translate(0, .5, 0);
const leafGeo = new THREE.PlaneGeometry(1, 1);
// does this (grown) tree stand between the default tee-shot camera and the ball or the flag? Tested on its crown (a sphere over the top 55% of its height) and its trunk.
function treeHidesStart(t) {
  const ball = new V3(0, heightAt(0, 0) + BALL_R, 0), cam = aimCamFor(ball, yawTo((H.aim || H.fairway[0])[0], (H.aim || H.fairway[0])[1])).pos, flag = new V3(H.pin[0], heightAt(H.pin[0], H.pin[1]) + 3.5, H.pin[1]);
  for (const to of [ball, flag]) {
    const dx = to.x - cam.x, dz = to.z - cam.z, L2 = dx * dx + dz * dz || 1, u = clamp(((t.x - cam.x) * dx + (t.z - cam.z) * dz) / L2, 0, 1); if (u > .98) continue; // (a tree behind the target does not matter)
    const d = Math.hypot(cam.x + dx * u - t.x, cam.z + dz * u - t.z), y = cam.y + (to.y - cam.y) * u - t.y;
    if ((d < (t.cr || 0) * .95 + .6 && y > t.h * .45 - .5 && y < t.h + .5) || (d < t.tr + .6 && y < t.h * .5)) return true;
  }
  return false;
}
function buildTrees() {
  const r = rng(H.seed * 7 + 1);
  const trunks = [], leaves = [], palms = [], minZ = H.b.minZ, maxZ = H.b.maxZ;
  const dummy = new THREE.Object3D(), up = new V3(0, 1, 0), tmp = new V3(), dir = new V3();
  const limb = (from, to, rad) => { // a branch from one point to another
    dir.copy(to).sub(from); const len = dir.length(); dir.normalize();
    trunks.push({ p: from.clone(), q: new THREE.Quaternion().setFromUnitVectors(up, dir), s: [rad, len, rad] });
  };
  const card = (pos, out, size, shade, kind, tint) => leaves.push({ pos, out, size, shade, kind, tint, spin: r() * 6.28 });
  const stump = (base, t, lean) => trunks.push({ p: base.clone().setY(t.y - .3), q: new THREE.Quaternion().setFromUnitVectors(up, lean), s: [t.tr * 1.55, t.h * .05 + .3, t.tr * 1.55] }); // a flared foot, so the trunk widens into the ground
  const leafLow = o => { dummy.position.copy(o.pos); dummy.scale.setScalar(o.size); dummy.lookAt(tmp.copy(o.pos).add(o.out)); dummy.rotateZ(o.spin); dummy.updateMatrix(); const e = dummy.matrix.elements; return e[13] - .5 * (Math.abs(e[1]) + Math.abs(e[5])); }; // lowest corner of a leaf card, placed the same way as below
  H.treesDrawn = 0; let skip = 0;
  for (const t of [...trees, ...H.farTrees]) {
    if (LOWEST && !t.solid && !t.cover && !t.invisible && (skip++ % 3)) continue; // Lowest: draw only a third of the trees; every one stays in `trees`, so its collision is unchanged
    H.treesDrawn++;
    const far = !!t.far, base = new V3(t.x, t.y, t.z), lean = t.cypress ? new V3(-.45 - r() * .25, 1, (r() - .5) * .3).normalize() : new V3((r() - .5) * .4, 1, (r() - .5) * .4).normalize();
    if (t.pine) {
      const trunkTop = base.clone().addScaledVector(lean, t.h * .95);
      trunks.push({ p: base.clone().setY(t.y - .3), q: new THREE.Quaternion().setFromUnitVectors(up, lean), s: [t.tr, t.h * .95 + .3, t.tr] });
      stump(base, t, lean);
      const tiers = far ? 5 : 9;
      for (let k = 0; k < tiers; k++) { // drooping tiers of boughs, narrowing to the tip
        const f = k / (tiers - 1), cy = t.h * (.3 + .68 * f), rad = t.cr * (1.05 - .85 * f) + .3, cnt = far ? 6 : Math.round(10 + 14 * (1 - f));
        const c = base.clone().addScaledVector(lean, cy);
        for (let m = 0; m < cnt; m++) {
          const a = r() * 6.28, d = rad * (.55 + r() * .5); const out = new V3(Math.cos(a), -.35, Math.sin(a)).normalize();
          card(c.clone().add(new V3(Math.cos(a) * d, -r() * .6, Math.sin(a) * d)), out, (far ? 4.6 : 2.5) * (.8 + r() * .5), .55 + .3 * f + .15 * (d / rad), 1, t.tint);
        }
        if (!far && k % 2 === 0) limb(c, c.clone().add(new V3(Math.cos(k) * rad * .8, -.4, Math.sin(k) * rad * .8)), t.tr * .18);
      }
      card(trunkTop, up.clone(), far ? 2.5 : 1.4, .9, 1, t.tint);
      continue;
    }
    if (H.coastal && !far && t.tint < .3 && t.x > coastX(clamp(t.z, minZ, maxZ)) - 55) { palms.push([t.x, t.z, Math.min(2.1, t.h / 9.5), r() * 6.283, t.y]); continue; } // on the shore: a coconut palm (island.js model, instanced)
    // broadleaf: a trunk that forks into limbs, each ending in a lobe of foliage
    const trunkH = t.h * (.38 + r() * .12), trunkAt = trunks.length; let fork = base.clone().addScaledVector(lean, trunkH), lowLeaf = 1e9;
    trunks.push({ p: base.clone().setY(t.y - .3), q: new THREE.Quaternion().setFromUnitVectors(up, lean), s: [t.tr, trunkH + .3, t.tr] });
    stump(base, t, lean);
    const crownC = base.clone().add(new V3(lean.x * t.h * .6, t.h - t.cr * .95, lean.z * t.h * .6));
    const nl = far ? 3 : 5 + Math.floor(r() * 4), lobes = [];
    for (let k = 0; k < nl; k++) {
      const a = r() * 6.28, hr = t.cr * (.25 + r() * .4) * (t.cypress ? 1.5 : 1), vy = (r() - .35) * t.cr * (t.cypress ? .3 : .55);
      const lr = t.cr * (.42 + r() * .3); lobes.push({ c: crownC.clone().add(new V3(Math.cos(a) * hr + (t.cypress ? -t.cr * .4 : 0), vy, Math.sin(a) * hr)), r: lr, flat: t.cypress ? .32 : 1 });
    }
    lobes.push({ c: crownC.clone().add(new V3(t.cypress ? -t.cr * .5 : 0, t.cr * (t.cypress ? .1 : .3), 0)), r: t.cr * .55, flat: t.cypress ? .3 : 1 }); // a crown top (flat-topped pads for a windswept cypress)
    const total = far ? 60 : 260, sumR = lobes.reduce((a, L) => a + L.r * L.r, 0);
    for (const L of lobes) {
      const m = Math.round(total * L.r * L.r / sumR);
      for (let k = 0; k < m; k++) {
        const out = new V3(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); if (out.lengthSq() < .01) out.set(0, 1, 0); out.normalize();
        if (out.y < -.6 && r() < .6) out.y = -out.y * .5; // fewer leaves on the underside
        out.normalize();
        const inner = r() < .25, d = L.r * (inner ? .35 + r() * .4 : .8 + r() * .3);
        const pos = L.c.clone().add(new V3(out.x * d, out.y * d * L.flat, out.z * d));
        if (L.flat < 1) { out.y = out.y * .5 + .5; out.normalize(); }
        const height = clamp((pos.y - t.y) / t.h, 0, 1);
        const shade = inner ? .38 + r() * .12 : .55 + .35 * (out.y * .5 + .5) * (.7 + .3 * height);
        card(pos, out, (far ? 5.5 : 3.0) * (.75 + r() * .5), t.cypress ? shade * .8 : shade, t.cypress ? 2 : 0, t.tint); lowLeaf = Math.min(lowLeaf, leafLow(leaves[leaves.length - 1]));
      }
    }
    // the trunk must reach up into the crown whatever size the tree rolled (a tall, narrow crown would float above a short trunk): lengthen it to just inside the lowest leaf, then fork the limbs from its top
    const reach = (lowLeaf + .5 - t.y) / lean.y; if (reach > trunkH) { trunks[trunkAt].s[1] = reach + .3; fork = base.clone().addScaledVector(lean, reach); }
    if (!far) for (const L of lobes) limb(fork, L.c.clone().lerp(fork, .25), t.tr * (.3 + r() * .15));
  }
  const tm = new THREE.InstancedMesh(trunkGeo, barkMat, trunks.length), barkTint = new THREE.Color();
  trunks.forEach((o, i) => { dummy.position.copy(o.p); dummy.quaternion.copy(o.q); dummy.scale.set(...o.s); dummy.updateMatrix(); tm.setMatrixAt(i, dummy.matrix); tm.setColorAt(i, barkTint.setScalar(.78 + r() * .4)); });
  tm.castShadow = tm.receiveShadow = true; holeGroup.add(tm);
  const lm = new THREE.InstancedMesh(leafGeo, leafMat, leaves.length); lm.customDepthMaterial = leafDepth;
  const col = new THREE.Color();
  leaves.forEach((o, i) => {
    // each leaf spray faces outward from its lobe, so the canopy shades like a solid, sunlit mass
    dummy.position.copy(o.pos); dummy.scale.setScalar(o.size); dummy.lookAt(tmp.copy(o.pos).add(o.out)); dummy.rotateZ(o.spin); dummy.updateMatrix(); lm.setMatrixAt(i, dummy.matrix);
    const sh = o.shade;
    if (o.kind === 1) col.setRGB(.6 * sh, .78 * sh, .62 * sh); else if (o.kind === 2) col.setRGB(.5 * sh, .7 * sh, .55 * sh); else col.setRGB(sh * (.82 + o.tint * .3), sh * (1 + o.tint * .06), sh * (.62 + o.tint * .2));
    lm.setColorAt(i, col);
  });
  lm.castShadow = !LOWQ; lm.receiveShadow = true; holeGroup.add(lm);
  if (palms.length && typeof isleInstances === 'function') isleInstances(holeGroup, palms, 'palm');
}

/* Grass: clumps of curved, tapered blades around the golfer, coloured from the ground beneath, standing still. Two layers share the blade
   mesh: a dense, fine one right around the camera and a coarser one beyond it, so the turf looks thick underfoot and still reaches far out. */
const grassSunView = { value: new THREE.Vector3(0, 1, 0) }; // sun direction in view space, set once per frame by updateGrassLight()
function updateGrassLight(cam) { grassSunView.value.copy(SUN_DIR).transformDirection(cam.matrixWorldInverse); }
const bladeGeo = (() => {
  const pos = [], col = [], nrm = [], idx = []; const r = rng(3), NB = LOWEST ? 2 : LOWQ ? 3 : 5; // blades per clump: High 5, Low 3 (#220), Lowest 2
  for (let b = 0; b < NB; b++) {
    const seed = b === NB - 1, a = r() * 6.28, ox = (r() - .5) * .5, oz = (r() - .5) * .5, w = .05 + r() * .035, hgt = seed ? 1.28 : .6 + r() * .4, lean = .1 + r() * .32, la = r() * 6.28;
    const dryTip = r() < .4 ? .6 + r() * .6 : 0, cx = Math.cos(a), sx = Math.sin(a), base = pos.length / 3, tint = [1 + (r() - .5) * .16, 1 + (r() - .5) * .1, 1 - r() * .16 + (r() - .5) * .08]; // some blades more yellow, some bluer
    const rows = [[0, 1], [.3, .9], [.62, .62], [.86, .3], [1, 0]];
    rows.forEach(([t, wf]) => {
      const y = t * hgt, bend = lean * t * t, px = ox + Math.cos(la) * bend, pz = oz + Math.sin(la) * bend, hw = w * wf * .5;
      pos.push(px - cx * hw, y, pz - sx * hw, px + cx * hw, y, pz + sx * hw);
      const c = .68 + .32 * t, dr = dryTip * Math.max(0, t - .55) * 1.6; col.push(c * tint[0] * (1 + dr * .5), c * tint[1] * (1 + dr * .2), c * tint[2] * (1 - dr * .5), c * tint[0] * (1 + dr * .5), c * tint[1] * (1 + dr * .2), c * tint[2] * (1 - dr * .5)); nrm.push(0, 1, 0, 0, 1, 0);
    });
    for (let k = 0; k < rows.length - 1; k++) { const i0 = base + k * 2; idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2); }
    if (seed) { // a seed head: a short tan spindle at the top of the tallest stem (only long rough shows it)
      const sb = pos.length / 3, tx = ox + Math.cos(la) * lean, tz = oz + Math.sin(la) * lean;
      for (const [yy, ww] of [[hgt * .74, .03], [hgt * .9, .055], [hgt * 1.08, .0]]) { pos.push(tx - cx * ww, yy, tz - sx * ww, tx + cx * ww, yy, tz + sx * ww); col.push(2.3, 1.55, .9, 2.3, 1.55, .9); nrm.push(0, 1, 0, 0, 1, 0); }
      for (let k = 0; k < 2; k++) { const i0 = sb + k * 2; idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3)); g.setIndex(idx);
  return g;
})();
const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, metalness: 0 });
grassMat.onBeforeCompile = sh => { // static blades, lit like leaves: dark at the root, a soft sun-side glow where light comes through, no specular sheen
  sh.vertexShader = 'varying float vGh; varying float vRough;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGh = clamp(position.y * 1.6, 0.0, 1.0); vRough = smoothstep(.09, .17, instanceMatrix[1][1]);');
  sh.fragmentShader = 'varying float vGh; varying float vRough;\nuniform vec3 gSunDir;\n' + sh.fragmentShader
    .replace('#include <color_fragment>', `#include <color_fragment>
  float ao = mix(.52 - .06 * vRough, 1.0, smoothstep(.0, .4, vGh)); // dark where the blades crowd at the root
  diffuseColor.rgb *= ao * (.86 + .36 * vGh) * mix(vec3(1.0), vec3(1.08, 1.0, .86), smoothstep(.7, 1.0, vGh) * (1.0 - vRough)) * (1.0 - vRough * smoothstep(.5, 1.0, vGh) * .2); // lighter, a touch sun-dried tips on short turf; darker, olive tips on the long rough`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  { vec3 vdir = normalize(vViewPosition); float tr = pow(clamp(dot(-vdir, gSunDir), 0.0, 1.0), 3.0); // looking toward the sun: light glows through the blades
    reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.55, .62, .16) * tr * vGh * .55; }`);
  sh.uniforms.gSunDir = grassSunView;
};
const GRASS_R = LOWEST ? 14 : LOWQ ? 24 : 36, GCELL = LOWEST ? 1.1 : LOWQ ? .8 : .5, NEAR_R = LOWEST ? 4 : LOWQ ? 6.5 : 8, NEAR_CELL = LOWEST ? .5 : LOWQ ? .3 : .2;
const ZERO_M = new THREE.Matrix4().makeScale(0, 0, 0);
function makeGrassLayer(R, cell, salt) {
  const N = Math.ceil(R * 2 / cell), count = N * N, mesh = new THREE.InstancedMesh(bladeGeo, grassMat, count);
  mesh.receiveShadow = true; mesh.frustumCulled = false; scene.add(mesh);
  const c0 = new THREE.Color(.3, .42, .14); for (let i = 0; i < count; i++) { mesh.setColorAt(i, c0); mesh.setMatrixAt(i, ZERO_M); }
  return { mesh, R, cell, salt, N, count, cursor: 0, near: salt > 0 };
}
const GL_FAR = makeGrassLayer(GRASS_R, GCELL, 0), GL_NEAR = makeGrassLayer(NEAR_R, NEAR_CELL, 7919);
const grass = GL_FAR.mesh, CLUMPS = GL_FAR.count;
// Each clump belongs to a fixed world cell, so re-filling a slot for the same cell draws exactly the same blades:
// the patch of grass can follow you around without anything shimmering or popping.
function ghash(i, j, k) { let h = (i * 73856093 ^ j * 19349663 ^ k * 83492791 ^ H.seed * 2654435761) | 0; h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
const gDummy = new THREE.Object3D(), gCol = new THREE.Color(), gDry = new THREE.Color(.62, .56, .22);
const turfPatch = (x, z) => .5 + .5 * Math.sin(x * .071 + Math.sin(z * .047) * 2.1) * Math.sin(z * .058 + Math.sin(x * .039) * 1.7); // slow patchiness: 0 damp ... 1 dry
function grassSlot(L, slot, ci, cj, cx, cz) {
  const GN = L.N, a = slot % GN, b = (slot / GN) | 0, i0 = ci - (GN >> 1), j0 = cj - (GN >> 1);
  const i = i0 + ((a - i0) % GN + GN) % GN, j = j0 + ((b - j0) % GN + GN) % GN, S = L.salt;
  const x = (i + ghash(i + S, j, 1)) * L.cell, z = (j + ghash(i + S, j, 2)) * L.cell, d = Math.hypot(x - cx, z - cz);
  if (d > L.R || x < H.b.minX || x > H.b.maxX || z < H.b.minZ || z > H.b.maxZ || (!L.near && d < NEAR_R * .8)) { L.mesh.setMatrixAt(slot, ZERO_M); return; }
  const s = surfAt(x, z), q = ghash(i + S, j, 3);
  if (H.isle && (s === 'rough' || s === 'ob' || isleIsSand(x, z))) { L.mesh.setMatrixAt(slot, ZERO_M); return; } // the secret island's beaches are bare sand
  let h;
  if (s === 'rough' || s === 'ob') h = .2 + q * .38; // long, clumpy
  else if (s === 'fairway' || s === 'tee') h = .045 + q * .03;
  else if (s === 'fringe') h = .05 + q * .02;
  else if (s === 'green' && q > .6) h = .015 + q * .008;
  else { L.mesh.setMatrixAt(slot, ZERO_M); return; }
  const fade = L.near ? 1 - sstep(L.R * .7, L.R, d) : (1 - sstep(L.R * .65, L.R, d)) * sstep(NEAR_R * .8, NEAR_R + 3, d), wsc = (.8 + ghash(i + S, j, 4) * .7) * (L.near ? .55 : 1), hh = h * (.2 + .8 * fade);
  if (fade <= .01) { L.mesh.setMatrixAt(slot, ZERO_M); return; }
  gDummy.position.set(x, heightAt(x, z) - .01, z); gDummy.rotation.set(0, ghash(i + S, j, 5) * 6.28, 0); gDummy.scale.set(hh * 1.5 * wsc, hh, hh * 1.5 * wsc); gDummy.updateMatrix();
  L.mesh.setMatrixAt(slot, gDummy.matrix);
  const T = H.texData, px = clamp(Math.floor((x - H.b.minX) * T.s), 0, T.w - 1), pz = clamp(Math.floor((z - H.b.minZ) * T.s), 0, T.h - 1), k = (pz * T.w + px) * 4, v = .78 + ghash(i + S, j, 6) * .42;
  const rough = s === 'rough' || s === 'ob', dry = clamp((turfPatch(x, z) - .55) * 3, 0, 1) * (rough ? .8 : .35);
  gCol.setRGB(T.data[k] / 255 * v * (rough ? .88 : 1), T.data[k + 1] / 255 * v * (rough ? .9 : 1), T.data[k + 2] / 255 * v * (rough ? .85 : 1)).convertSRGBToLinear();
  if (dry > 0) gCol.lerp(gDry, dry * .35); // sun-bleached patches
  L.mesh.setColorAt(slot, gCol);
}
function streamGrass(center, budget) { // refresh the next slice of slots around the current centre
  if (!H || !H.texData) return;
  for (const L of [GL_FAR, GL_NEAR]) {
    const ci = Math.floor(center.x / L.cell), cj = Math.floor(center.z / L.cell), n = Math.min(Math.ceil(L.count * budget / CLUMPS), L.count - L.cursor), start = L.cursor;
    for (let k = 0; k < n; k++) grassSlot(L, start + k, ci, cj, center.x, center.z);
    L.cursor = (L.cursor + n) % L.count;
    const im = L.mesh.instanceMatrix, ic = L.mesh.instanceColor;
    if (n === L.count) { im.updateRange.count = -1; ic.updateRange.count = -1; }
    else { im.updateRange.offset = start * 16; im.updateRange.count = n * 16; ic.updateRange.offset = start * 3; ic.updateRange.count = n * 3; }
    im.needsUpdate = true; ic.needsUpdate = true;
  }
}
function scatterGrass(center) { GL_FAR.cursor = GL_NEAR.cursor = 0; streamGrass(center, CLUMPS); }

/* Open the view of the sea from the tee (#184): rays across the tee camera's picture (a phone held upright and a wide screen) are marched over the ground; wherever one meets the sea, any tree whose
   crown is in front of it is cut down to a low, wind-cropped tree. Hand-placed trees (hole option plant) and the cover clumps (chase hiding places, cliffside.js) stay. */
function openSeaView() {
  if (!H.coastal || H.drive || H.isle || H.range || !trees.length) return;
  const ball = new V3(0, heightAt(0, 0) + BALL_R, 0), yaw = yawTo((H.aim || H.fairway[0])[0], (H.aim || H.fairway[0])[1]), c = aimCamFor(ball, yaw), vf = Math.tan(31 * Math.PI / 180), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const cand = trees.filter(t => !t.keep && !t.cover && Math.hypot(t.x, t.z) < 700).map(t => ({ t, x: t.x, y: t.y + Math.max(1, t.h - t.cr * .8), z: t.z, r: t.cr * .85 })), drop = new Set();
  for (const [aspect, nx, ny] of [[390 / 844, 9, 18], [16 / 9, 18, 9]]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const u = ((i + .5) / nx * 2 - 1) * vf * aspect, v = (1 - (j + .5) / ny * 2) * vf, dxz = cp - v * sp, dy = sp + v * cp;
    let dx = fx * dxz - rx * u, dz = fz * dxz - rz * u; const L = Math.hypot(dx, dy, dz); dx /= L; dz /= L; const ddy = dy / L;
    let t = 1, hit = 0;
    for (let k = 0; k < 260 && t < 3000; k++) { const x = c.pos.x + dx * t, y = c.pos.y + ddy * t, z = c.pos.z + dz * t, h = heightAt(x, z), sv = Math.max(h, H.seaY); if (y <= sv) { hit = h < H.seaY + .05 ? t : 0; break; } t += Math.max(1.5, t * .02); }
    if (!hit) continue;
    for (const q of cand) { const ox = q.x - c.pos.x, oy = q.y - c.pos.y, oz = q.z - c.pos.z, tc = ox * dx + oy * ddy + oz * dz; if (tc < 1 || tc > hit) continue; if (ox * ox + oy * oy + oz * oz - tc * tc < q.r * q.r) drop.add(q.t); }
  }
  // the picture must also keep the ball and the flag in sight (the tee camera to each): a tree whose crown is across that line is taken out (a hand-placed or cover one only has its picture cropped)
  const gone = new Set();
  for (const to of [ball, new V3(H.pin[0], heightAt(H.pin[0], H.pin[1]) + 3.5, H.pin[1])]) {
    const ddx = to.x - c.pos.x, ddy = to.y - c.pos.y, ddz = to.z - c.pos.z, L = Math.hypot(ddx, ddy, ddz), ux = ddx / L, uy = ddy / L, uz = ddz / L;
    for (const t of trees) { if (t.solid || t.invisible) continue; const lean = t.cypress ? -.33 * t.h : 0, rad = (t.cypress ? t.cr * 1.5 : t.cr * 1.15) + 1.2; // (a windswept cypress leans inland: its crown stands well off its trunk; a pine's cone is wide low down)
      const dx = t.x + lean - c.pos.x, dz = t.z - c.pos.z, u = clamp((dx * ddx + dz * ddz) / (ddx * ddx + ddz * ddz || 1), 0, 1); if (u > .98) continue;
      const d = Math.hypot(c.pos.x + ddx * u - (t.x + lean), c.pos.z + ddz * u - t.z), y = c.pos.y + ddy * u - t.y; if (d < rad && y > t.h * .2 && y < t.h + 1) { if (t.cover || t.keep) t.vis = .3; else gone.add(t); } }
  }
  if (gone.size) trees = trees.filter(t => !gone.has(t)); // (like treeHidesStart, only more exact about a leaning cypress and a wide-based pine: the tree is taken out, not just cropped)
  for (const t of drop) t.vis = .55; // (drawn as low, wind-cropped trees: only the picture changes, so the ball, Paul and the chase hiding places see the same trees as before)
}
/* (a hole's ground mask texture is a shader uniform, not a material map: it is disposed with the old hole below, or each hole load left one on the GPU) */
function loadHole(i, opts = {}) {
  if (holeGroup) { scene.remove(holeGroup); holeGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.map) o.material.map.dispose(); if (o.material && o.material.userData && o.material.userData.maskTex) o.material.userData.maskTex.dispose(); }); }
  holeGroup = new THREE.Group(); scene.add(holeGroup); solidReset(); clubDispose(); // (the clubhouse, js/clubhouse.js, is rebuilt below when this hole has one)
  H = Object.assign({}, opts.hole ? opts.hole : opts.range ? RANGE_HOLE : opts.isle ? ISLE_HOLE : opts.drive ? HOLES[i] : curHoles()[i]); H.drive = !!opts.drive;
  if (H.drive) { H.knoll = null; H.dunes = null; } // (Free Drive keeps its own ground: no raised tee, no dunes)
  if (H.shore === 'beach') H.beach = true; // Parkland's gentle shore (data.js, hole option shore: 'beach' | 'bluff'): a sandy beach that slopes into the sea, or a low grassy bluff
  if (H.isle) { H.coast = [[9999, -9999], [9999, 9999]]; H.beach = true; } // secret island (island.js): open sea on every side, so the coast code stays out of the way (the coast is far off)
  else if (H.drive) { H.coast = [[188, -260], [192, 140], [204, 360], [222, 760]]; H.beach = true; H.seaY = -1.5; }
  H.coastal = !!H.coast; H.cs = H.coastSide === -1 && !H.drive && !H.isle ? -1 : 1; H.seaY = H.seaY ?? SEA_Y; ocean.position.y = H.seaY;
  hillMeshes.forEach(m => m.visible = false); scene.fog.density = (H.coastal ? .0005 : .0009) * (LOWEST ? 2.5 : 1); // (Lowest: denser haze hides the short view distance)
  ocean.visible = H.coastal; setSurf(H.coastal);
  H.bunkerBlobs = blobs(H.bunkers, H.seed);
  H.waterBlobs = blobs(H.water, H.seed + 1);
  const xs = [0, ...H.fairway.map(p => p[0]), H.green[0]], zs = [0, ...H.fairway.map(p => p[1]), H.green[1]];
  let minX = Math.min(...xs) - 110, maxX = Math.max(...xs) + (H.drive ? 300 : 110), minZ = H.knoll && H.knoll[4] ? -100 : -60, maxZ = Math.max(...zs) + 70; // free drive gets open sea to boat around
  if (H.isle) { minX = ISLE.cx - ISLE.ax - 14; maxX = ISLE.cx + ISLE.ax + 14; minZ = ISLE.cz - ISLE.az - 14; maxZ = ISLE.cz + ISLE.az + 14; } // the whole island and its beach
  H.b = { minX, maxX, minZ, maxZ, W: maxX - minX, Hh: maxZ - minZ };
  H.ob = { minX: minX + 22, maxX: maxX - 22, minZ: minZ + 18, maxZ: maxZ - 14 };
  H.length = Math.round(Math.hypot(H.pin[0], H.pin[1]));
  H.cartPath = H.isle ? [] : cartPathPoints();
  H.hills = makeHills();
  prepTerrain();
  H.bridges = makeBridges();
  H.pinV = new V3(H.pin[0], heightAt(H.pin[0], H.pin[1]), H.pin[1]);

  // texture + id map
  const ts = 4, is = 2;
  const tc = document.createElement('canvas'); tc.width = Math.ceil(H.b.W * ts); tc.height = Math.ceil(H.b.Hh * ts);
  paintCourse(tc.getContext('2d'), ts, 'tex');
  H.texData = { data: tc.getContext('2d').getImageData(0, 0, tc.width, tc.height).data, w: tc.width, h: tc.height, s: ts };
  const ic = document.createElement('canvas'); ic.width = Math.ceil(H.b.W * is); ic.height = Math.ceil(H.b.Hh * is);
  const ictx = ic.getContext('2d'); paintCourse(ictx, is, 'id');
  H.idMap = { data: ictx.getImageData(0, 0, ic.width, ic.height).data, w: ic.width, h: ic.height, s: is };
  const texture = new THREE.CanvasTexture(tc); texture.anisotropy = renderer.capabilities.getMaxAnisotropy(); texture.encoding = THREE.sRGBEncoding;
  const groundMat = new THREE.MeshStandardMaterial({ map: texture, roughness: 1 });
  const mc = document.createElement('canvas'); mc.width = Math.ceil(H.b.W); mc.height = Math.ceil(H.b.Hh); paintCourse(mc.getContext('2d'), 1, 'mask');
  const maskTex = new THREE.CanvasTexture(mc); groundMat.userData.maskTex = maskTex;
  groundMat.onBeforeCompile = sh => { // grass detail, blotchy colour variation, mowing stripes that brighten or darken with the viewing angle, a shiny green and a little relief up close
    Object.assign(sh.uniforms, { detailMap: { value: grassDetailTex }, macroMap: { value: grassMacroTex }, stripeMask: { value: maskTex }, detailRep: { value: new THREE.Vector2(H.b.W / 1.3, H.b.Hh / 1.3) } });
    sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = 'uniform sampler2D detailMap;\nuniform sampler2D macroMap;\nuniform sampler2D stripeMask;\nuniform vec2 detailRep;\nvarying vec3 vWP;\nfloat gdt;\nvec4 gsm;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  float dtl = texture2D(detailMap, vUv * detailRep).r * .6 + texture2D(detailMap, vUv * detailRep * .137).r * .4;
  float fn = texture2D(detailMap, vUv * detailRep * 3.7 + .31).r; dtl = dtl * .75 + fn * .25; // a finer octave so close turf isn't smooth
  gdt = dtl; diffuseColor.rgb *= .46 + dtl * 1.05;
  vec4 sm = texture2D(stripeMask, vUv); gsm = sm;
  float fineK = sm.r + sm.g; // 0 in the rough, 1 on short turf
  float mc = texture2D(macroMap, vWP.xz / 53.0).r * .55 + texture2D(macroMap, vWP.xz / 17.3 + .37).r * .45; // two unrelated scales: no visible repeat
  vec3 tpatch = mix(vec3(.8, .97, .86), vec3(1.2, 1.03, .66), smoothstep(.38, .72, mc)); // damp and dark -> dry and yellow
  diffuseColor.rgb *= mix(tpatch, vec3(1.0), clamp(fineK, 0.0, 1.0) * .3); // short turf keeps most of its patchiness
  diffuseColor.rgb *= vec3(.93, .96, .84); // pull the lime towards a natural, slightly olive turf green
  diffuseColor.rgb *= mix(vec3(1.0), vec3(.96, 1.0, 1.03), smoothstep(.55, .9, sm.g)); // greens and tees read a little bluer
  vec2 vd = normalize(vWP.xz - cameraPosition.xz + vec2(.0001));
  float an = (sm.b - .5) * 3.14159; vec2 ax = vec2(sin(an), cos(an)); vec2 pp = vec2(-ax.y, ax.x);
  float sp = dot(vWP.xz, pp) / 3.6; float pass = smoothstep(.4, .6, abs(fract(sp) * 2.0 - 1.0)) * 2.0 - 1.0; // soft-edged alternating passes, about 3.6 yd each
  vec2 qf = vWP.xz / 8.0; float chk = (smoothstep(.4, .6, abs(fract(qf.x) * 2.0 - 1.0)) * 2.0 - 1.0) * (smoothstep(.4, .6, abs(fract(qf.y) * 2.0 - 1.0)) * 2.0 - 1.0);
  float gk = smoothstep(.9, 1.0, sm.g); float sg = dot(vWP.xz, pp) / 2.2; float gpass = smoothstep(.35, .65, abs(fract(sg) * 2.0 - 1.0)) * 2.0 - 1.0; // the putting surface: tight stripes about 2.2 yd wide
  diffuseColor.rgb *= 1.0 + (.1 * dot(vd, ax) + .05) * pass * sm.r + .07 * chk * (vd.x + vd.y) * .7071 * (sm.g - gk) + (.11 * dot(vd, ax) + .06) * gpass * gk;
  float roughK = clamp(1.0 - fineK - sm.b, 0.0, 1.0); float tf = texture2D(detailMap, vUv * detailRep * .45 + .2).r;
  diffuseColor.rgb *= 1.0 - roughK * (.2 + .42 * smoothstep(.35, .72, tf)); diffuseColor.rgb *= mix(vec3(1.0), vec3(.9, .96, .8), roughK); // coarser, darker, tufty rough: clear clumps of dark and light`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
  roughnessFactor = mix(roughnessFactor, .8, smoothstep(.9, 1.0, gsm.g)); // the putting surface is a touch smoother, never glossy`);
    if (!LOWQ) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { float nk = (1.0 - smoothstep(5.0, 38.0, length(vWP.xz - cameraPosition.xz))) * (1.0 - .7 * smoothstep(.9, 1.0, gsm.g)); normal = normalize(normal + vec3(dFdx(gdt), dFdy(gdt), 0.0) * 2.4 * nk); } // blade-scale relief close to the camera`);
  };
  const gg = new THREE.PlaneGeometry(H.b.W, H.b.Hh, Math.round(H.b.W / 1.6), Math.round(H.b.Hh / 1.6));
  gg.rotateX(-Math.PI / 2); gg.translate(minX + H.b.W / 2, 0, minZ + H.b.Hh / 2);
  { const pa = gg.attributes.position; for (let k = 0; k < pa.count; k++) pa.setY(k, heightAt(pa.getX(k), pa.getZ(k))); gg.computeVertexNormals(); }
  const ground = new THREE.Mesh(gg, groundMat); ground.receiveShadow = true; holeGroup.add(ground);
  // reflective water surfaces
  H.water.forEach(([x, z, rad], p) => { // one flat sheet per pond: the shoreline is wherever the ground rises through it
    const w = new THREE.Mesh(new THREE.CircleGeometry(rad * 1.35 + 2, 96), waterMat); w.rotation.x = -Math.PI / 2; w.position.set(x, H.waterLevels[p], z); w.receiveShadow = true; holeGroup.add(w);
  });

  // trees
  trees = [];
  if (H.isle) { H.farTrees = []; isleBuildScenery(); } else {
  const r = rng(H.seed * 31);
  const okSpot = (x, z, clearance) => {
    if (x < H.ob.minX + 3 || x > H.ob.maxX - 3 || z < H.ob.minZ + 3 || z > H.ob.maxZ - 3) return false;
    if (H.coastal && seaD(x, z) < 45) return false; // the strip by the sea is left open (cypresses only)
    if (H.coastal && heightAt(x, z) < H.seaY + 1.5) return false; // never a tree standing in the water
    for (const sp of H.bridges) { const dx = x - sp.cx, dz = z - sp.cz, u = dx * Math.sin(sp.ang) + dz * Math.cos(sp.ang), v = dx * Math.cos(sp.ang) - dz * Math.sin(sp.ang); if (u > sp.u0 - 12 && u < sp.u1 + 25 && Math.abs(v) < sp.w / 2 + 6) return false; }
    if (distToPolyline(x, z, [[0, -6], ...H.fairway]) < H.fw + clearance) return false;
    if (Math.hypot(x - H.green[0], z - H.green[1]) < H.green[2] + 9) return false;
    if (H.drops && distToPolyline(x, z, [H.drops[0], H.pin]) < 10) return false; // keep a fair drop spot and its way to the green clear of trees
    for (const [wx, wz, wr] of H.waterBlobs) if (Math.hypot(x - wx, z - wz) < wr + 3) return false;
    for (const [bx, bz, br] of H.bunkerBlobs) if (Math.hypot(x - bx, z - bz) < br + 2) return false;
    for (const t of trees) if (Math.hypot(x - t.x, z - t.z) < 7) return false;
    for (const [cx, cz] of H.cartPath) if (Math.hypot(x - cx, z - cz) < 5) return false;
    return true;
  };
  const seaThin = (x, z) => H.shore && !H.drive && seaD(x, z) < 130 && r() < .6; // Parkland keeps the sea in view from the tee: far fewer trees between the hole and the shore
  const addTree = (x, z) => { if (H.coastal && heightAt(x, z) < H.seaY + 1.2) return; const pine = r() < .3; trees.push({ x, z, y: heightAt(x, z), tr: .55 + r() * .3, cr: pine ? 3.2 + r() * 1.6 : 4.8 + r() * 3, h: pine ? 16 + r() * 8 : 13 + r() * 8, pine, tint: r() }); };
  for (const [x, z] of H.plant || []) { const n0 = trees.length; addTree(x, z); if (trees.length > n0) trees[n0].keep = true; } // hand-placed trees (hole option plant: [[x, z]]): a grove that splits a fairway, a pinch in a chute
  // lines of trees along both sides of the hole
  const path = [[0, -10], ...H.fairway, [H.green[0], H.green[1] + 20]];
  for (let k = 0; k < path.length - 1 && !H.sparse; k++) { // (an open, view-first hole skips the lines of trees)
    const [ax, az] = path[k], [bx, bz] = path[k + 1]; const L = Math.hypot(bx - ax, bz - az); const nx = -(bz - az) / L, nz = (bx - ax) / L;
    for (let d = 0; d < L; d += 13) for (const side of [-1, 1]) {
      const off = H.fw + 8 + r() * 26; const x = ax + (bx - ax) * d / L + nx * off * side, z = az + (bz - az) * d / L + nz * off * side;
      if (seaThin(x, z)) continue;
      if (okSpot(x, z, 6)) addTree(x, z);
    }
  }
  for (let n = 0; n < (H.sparse ? 45 : 260); n++) { const x = H.ob.minX + r() * (H.ob.maxX - H.ob.minX), z = H.ob.minZ + r() * (H.ob.maxZ - H.ob.minZ); if (!seaThin(x, z) && okSpot(x, z, 14)) addTree(x, z); }
  if (!H.sparse) for (const [x, z] of [[-13, 4], [13, -2], [-17, -12], [18, 12]]) if (okSpot(x, z, -10)) addTree(x, z); // shelter near the tee
  if (H.coastal && !H.beach && !H.shore) { // windswept cypresses on the clifftops, leaning inland away from the sea wind
    const c0 = H.coast[0][1], c1 = H.coast[H.coast.length - 1][1];
    for (let zz = c0 + 20; zz < c1 - 10; zz += 9 + r() * 14) {
      const x = coastX(zz) - (H.cs < 0 ? -1 : 1) * (4 + r() * 12), z = zz;
      if (x < H.ob.minX + 3 || z < H.ob.minZ + 3 || z > H.ob.maxZ - 3) continue;
      if (distToPolyline(x, z, [[0, -6], ...H.fairway]) < H.fw + 4 || Math.hypot(x - H.green[0], z - H.green[1]) < H.green[2] + 6 || Math.hypot(x, z) < 14) continue;
      if (H.sparse && distToPolyline(x, z, [[0, 0], [H.green[0], H.green[1]]]) < 22) continue; // keep the line of the shot clear so the whole carry can be seen
      if (trees.some(t => Math.hypot(x - t.x, z - t.z) < 6)) continue;
      trees.push({ x, z, y: heightAt(x, z), tr: .6 + r() * .25, cr: 5 + r() * 3.5, h: 9 + r() * 6, cypress: true, tint: r() });
    }
  }
  for (const t of cliffCover()) trees.push(t); // clumps of windswept cypress to duck behind in a chase (cliffside.js, hole option cover)
  H.farTrees = []; // a forest out to the horizon (scenery only)
  for (let n = 0; n < (LOWEST ? 60 : LOWQ ? 160 : 340); n++) {
    const side = Math.floor(r() * 4), u = r(), depth = 10 + r() * 140; let x, z;
    if (side === 0) { x = minX - depth; z = minZ - 150 + u * (H.b.Hh + 300); } else if (side === 1) { x = maxX + depth; z = minZ - 150 + u * (H.b.Hh + 300); }
    else if (side === 2) { z = maxZ + depth; x = minX + u * H.b.W; } else { z = minZ - depth; x = minX + u * H.b.W; }
    if (H.coastal && (side === (H.cs < 0 ? 0 : 1) || seaD(x, clamp(z, minZ, maxZ)) < 15)) continue;
    const pine = r() < .35; H.farTrees.push({ x, z, y: 0, tr: .7, cr: pine ? 4 + r() * 2 : 6 + r() * 4, h: pine ? 18 + r() * 8 : 15 + r() * 9, pine, tint: r(), far: true }); H.farTrees[H.farTrees.length - 1].y = heightAt(x, z);
  }
  const club = clubWanted(i, opts); if (club) trees = trees.filter(t => !clubClear(t.x, t.z, 2 + (t.cr || 0) * .4)); // no trees on the clubhouse lawn
  for (const t of [...trees, ...H.farTrees]) if (!t.solid && !t.invisible && !t.cover) { t.h *= TREE_K; } // taller trees: the collision height grows with them, the trunk and crown radii stay as they were; the cliffside cover clumps keep theirs (tuned not to cost shots)
  if (H.pin && (H.aim || H.fairway) && !H.drive && !H.range && !H.isle) trees = trees.filter(t => t.solid || t.invisible || !treeHidesStart(t)); // thin out any tall tree that would stand between the default tee camera and the ball or the flag
  openSeaView(); // the sea must show from the tee: crop the trees that stand in front of it (after the taller-trees scaling and the sight thinning, so it sees the trees as they are drawn)
  { const real = trees; if (trees.some(q => q.vis)) trees = trees.map(q => q.vis ? Object.assign({}, q, { h: q.h * q.vis, cr: q.cr * q.vis }) : q); buildTrees(); trees = real; } // (trees cropped to open the sea view, t.vis, are drawn smaller; their collision stays as it was. The tree builder itself is untouched)
  if (club) clubBuild(holeGroup); // after the trees are drawn: its solid parts join `trees` as circle colliders
  }
  buildBridges();
  buildRocks(); gullsPlace(); cliffBuild();

  // pin, cup, tee markers, OB stakes
  buildPin(holeGroup, i);
  if (H.marker) buildBlindMarker(holeGroup, H.marker); // a tall striped marker for a blind green (hole option marker: [x, z])
  for (const sx of [-4, 4]) { const m = new THREE.Mesh(new THREE.SphereGeometry(.09, 24, 16), M(0xc81e1e, { roughness: .3 })); m.position.set(sx, heightAt(sx, 1) + .09, 1); m.castShadow = true; holeGroup.add(m); solidCircle(sx, 1, .3, { y0: m.position.y - .5, y1: m.position.y + .9, soft: true, name: 'tee marker' }); } // (a little bumper round the ball: it is soft, so only a cart you steer feels it)
  const stakeGeo = new THREE.CylinderGeometry(.06, .06, 1.1, 5), stakeMat = M(0xffffff);
  const { minX: ox0, maxX: ox1, minZ: oz0, maxZ: oz1 } = H.ob;
  const stake = (x, z) => { const s = new THREE.Mesh(stakeGeo, stakeMat); s.position.set(x, heightAt(x, z) + .55, z); holeGroup.add(s); };
  if (!H.drive) { for (let x = ox0; x <= ox1; x += 12) { stake(x, oz0); stake(x, oz1); } for (let z = oz0; z <= oz1; z += 12) { stake(ox0, z); stake(ox1, z); } }
  oceanBake(); worldReset(); worldUpdate(new V3(0, 0, H.drive ? 10 : 60), 400);
  if (H.range) buildRange();
}
const blindMarkerTex = canvasTex(64, (x, S) => { for (let k = 0; k < 8; k++) { x.fillStyle = k % 2 ? '#ffffff' : '#e8281e'; x.fillRect(0, k * S / 8, S, S / 8); } });
function buildBlindMarker(group, [mx, mz]) { // 30 yd red-and-white striped pole with a big orange pennant: clears a crest, readable from the tee
  const h = 30, g = new THREE.Group(); g.position.set(mx, heightAt(mx, mz), mz); group.add(g); solidCircle(mx, mz, .55, { y0: g.position.y - 2, y1: g.position.y + h, name: 'marker pole' });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.4, .55, h, 10), new THREE.MeshStandardMaterial({ map: blindMarkerTex, roughness: .6 })); pole.position.y = h / 2; pole.castShadow = true; g.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(9, 5), new THREE.MeshBasicMaterial({ color: 0xff7a00, side: THREE.DoubleSide })); cloth.position.set(4.9, h - 2.8, 0); g.add(cloth);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.8, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff })); ball.position.y = h + .6; g.add(ball);
}
let flag = null;
const ocean = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000), oceanMat);
ocean.rotation.x = -Math.PI / 2; ocean.position.set(2500, -7, 250); ocean.visible = false; ocean.receiveShadow = true; scene.add(ocean);
const rockMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x5e564c).convertSRGBToLinear(), roughness: .95 });
function buildRocks() { // boulders along the foot of the cliffs and sea stacks offshore
  if (!H.coastal) return;
  const r = rng(H.seed * 3), list = [], c0 = H.coast[0][1], c1 = H.coast[H.coast.length - 1][1];
  if (!H.beach) for (let i = 0; i < 160; i++) { const z = c0 + r() * (c1 - c0), x = coastX(z) + (H.cs < 0 ? -1 : 1) * (3 + r() * 14); list.push([x, H.seaY - 1 + r() * 1.5, z, .8 + r() * 2.6]); }
  for (let i = 0; i < 7; i++) { const z = c0 + 40 + r() * (c1 - c0 - 80), x = coastX(z) + (H.cs < 0 ? -1 : 1) * (40 + r() * 120); list.push([x, H.seaY - 2, z, 5 + r() * 6, 1.6 + r()]); }
  for (const [x, z, rad, tall] of H.stacks || []) list.push([x, H.seaY - 2, z, rad, tall]); // sea stacks standing in the inlet
  const geo = new THREE.DodecahedronGeometry(1, 1); const im = new THREE.InstancedMesh(geo, rockMat, list.length); const d = new THREE.Object3D();
  list.forEach(([x, y, z, sc, tall], i) => { solidCircle(x, z, sc * .85, { y0: y - sc, y1: y + sc * (tall || .85), name: 'rock' }); d.position.set(x, y, z); d.rotation.set(r() * 3, r() * 3, r() * 3); d.scale.set(sc, sc * (tall || (.6 + r() * .5)), sc * (.8 + r() * .4)); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
  im.castShadow = im.receiveShadow = true; holeGroup.add(im);
  buildSurf();
}
/* Surf: foam streaming along the foot of every cliff, plus a ring of white water round each sea stack. Both are flat strips just above the sea,
   animated from main.js (surfUpdate) so the foam surges in and out. */
const foamTex = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); const r = rng(9);
  for (let i = 0; i < 520; i++) { const x = r() * 256, y = Math.pow(r(), 1.7) * 64, w = 4 + r() * 22, a = (1 - y / 64) * (.12 + r() * .4); g.fillStyle = `rgba(255,255,255,${a})`; g.beginPath(); g.ellipse(x, y, w, 1 + r() * 3.5, 0, 0, 7); g.fill(); g.beginPath(); g.ellipse(x - 256, y, w, 1 + r() * 3.5, 0, 0, 7); g.fill(); }
  const gr = g.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.3, 'rgba(255,255,255,.5)'); gr.addColorStop(.6, 'rgba(255,255,255,.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 64);
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return t;
})();
const foamTexB = foamTex.clone(); foamTexB.needsUpdate = true;
const foamMatA = new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: .85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); // the foam layers are 2 cm apart: a depth bias (which scales with distance) keeps them from z-fighting from the air
const foamMatB = new THREE.MeshBasicMaterial({ map: foamTexB, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: .6, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const foamRingTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(.42, 'rgba(255,255,255,0)'); gr.addColorStop(.55, 'rgba(255,255,255,.85)'); gr.addColorStop(.7, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })(); // a soft ring of white water round each sea stack
const foamRingMat = new THREE.MeshBasicMaterial({ map: foamRingTex, color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: .5, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
let foamRings = [];
function buildSurf() {
  if (!H.coastal || H.beach) return;
  const c0 = H.coast[0][1], c1 = H.coast[H.coast.length - 1][1], y = H.seaY + .09;
  const strip = (w0, w1, mat, off) => { // a ribbon along the coast, from w0 to w1 yards out from the cliff foot, measured along the surface normal
    const pos = [], uv = [], idx = []; let len = 0, prev = null;
    for (let z = c0; z <= c1; z += 3) {
      const x = coastX(z), s = (coastX(z + 1) - coastX(z - 1)) / 2, k = 1 / Math.hypot(1, s), nx = k * (H.cs < 0 ? -1 : 1), nz = -s * k * (H.cs < 0 ? -1 : 1); // outward (seaward) normal
      if (prev) len += Math.hypot(x - prev[0], z - prev[1]); prev = [x, z];
      pos.push(x + nx * w0, y, z + nz * w0, x + nx * w1, y, z + nz * w1); uv.push(len / 14, 1, len / 14, 0);
      if (pos.length > 6) { const i = pos.length / 3 - 4; idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 2; m.position.y = off; holeGroup.add(m);
  };
  // (the old foam ribbons along the cliffs are gone: the ocean shader draws a lapping foam band along the real waterline, see ocean.js)
  foamRings = (H.stacks || []).map(([x, z, rad]) => { const m = new THREE.Mesh(new THREE.RingGeometry(rad * .9, rad * 1.7, 36), foamRingMat); m.rotation.x = -Math.PI / 2; m.position.set(x, y + .02, z); m.userData.r = rad; holeGroup.add(m); return m; });
}
function surfUpdate(t) { // foam surges toward the cliffs and back, rings breathe around the stacks
  foamTex.offset.x = t * .018; foamTexB.offset.x = -t * .011 + .3;
  foamMatA.opacity = .8 + .2 * Math.sin(t * .9); foamMatB.opacity = .55 + .35 * Math.sin(t * .9 + 2);
  foamRings.forEach((m, i) => { const s = 1 + .12 * Math.sin(t * 1.3 + i * 1.7); m.scale.set(s, s, 1); });
  foamRingMat.opacity = .38 + .2 * Math.sin(t * 1.1);
}
/* A handful of gulls wheeling over the water (scenery only). */
const gullGroup = new THREE.Group(); gullGroup.visible = false; scene.add(gullGroup);
const gullList = [];
{
  const wingGeo = new THREE.BoxGeometry(1.5, .05, .32), bodyGeo = new THREE.SphereGeometry(.28, 8, 6), mat = new THREE.MeshBasicMaterial({ color: 0xf4f4f0 });
  for (let i = 0; i < 7; i++) {
    const g = new THREE.Group(), body = new THREE.Mesh(bodyGeo, mat); body.scale.set(1, .8, 2.2); g.add(body);
    const wl = new THREE.Mesh(wingGeo, mat), wr = new THREE.Mesh(wingGeo, mat); wl.position.x = -.75; wr.position.x = .75;
    const pl = new THREE.Group(), pr = new THREE.Group(); pl.add(wl); pr.add(wr); g.add(pl, pr); g.userData = { pl, pr, ph: i * 1.7, rad: 14 + i * 5, sp: .12 + (i % 3) * .05, h: 10 + (i * 5) % 17 }; gullGroup.add(g); gullList.push(g);
  }
}
function gullsPlace() { // wheel over the inlet (or just off the cliffs on other coastal holes)
  gullGroup.visible = !!H.coastal && (!H.beach || (!!H.shore && !H.drive)); if (!gullGroup.visible) return;
  const st = H.stacks && H.stacks[0]; H.gullAt = st ? [st[0] - 4, st[1] + 4] : [coastX(60) + (H.cs < 0 ? -40 : 40), 60];
}
function gullUpdate(t) {
  if (!gullGroup.visible) return;
  for (const g of gullList) { const u = g.userData, a = t * u.sp + u.ph;
    g.position.set(H.gullAt[0] + Math.cos(a) * u.rad * 1.5, H.seaY + u.h + Math.sin(t * .7 + u.ph) * 1.5, H.gullAt[1] + Math.sin(a) * u.rad);
    g.rotation.y = -a; g.rotation.z = .25; const f = Math.sin(t * 5 + u.ph * 3) * .55; u.pl.rotation.z = f; u.pr.rotation.z = -f; }
}
// Surf, gulls, birds and wind are ambience beds now (synth.js), driven by where you are; these two stay so older callers still work.
function setSurf(on) { G.wantSurf = false; }
function gull() {}
rippleTex.repeat.set(6, 6);
const waterMat = new THREE.MeshStandardMaterial({ color: 0x1d3c3a, roughness: .08, metalness: .1, normalMap: rippleTex, normalScale: new THREE.Vector2(.12, .12), envMapIntensity: 1.2 });

function surfAt(x, z) {
  if (H.isle) { const s = isleSurf(x, z); if (s) return s; }
  if (H.drive && (x < H.b.minX || x > H.b.maxX || z < H.b.minZ || z > H.b.maxZ)) return farSurf(x, z); // free drive has no out of bounds
  if (!H.drive && x < H.ob.minX || x > H.ob.maxX || z < H.ob.minZ || z > H.ob.maxZ) return 'ob';
  const m = H.idMap; const px = Math.floor((x - H.b.minX) * m.s), pz = Math.floor((z - H.b.minZ) * m.s);
  if (px < 0 || pz < 0 || px >= m.w || pz >= m.h) return 'ob';
  const v = m.data[(pz * m.w + px) * 4];
  let best = 'rough', bd = 1e9; for (const [id, name] of SURF_IDS) { const d = Math.abs(id - v); if (d < bd) { bd = d; best = name; } }
  return best;
}
