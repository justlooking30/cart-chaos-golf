'use strict';
// The secret island: a lagoon island hidden behind a smoking volcano far out to sea in Free Drive. World side: the hole (Lava Lagoon), its
// terrain and colours, palms and tiki torches, the volcano and its smoke, the distant island seen from the air, the reef that turns boats
// back, and the flight hooks. The visit itself (welcome scene, Flo, Island Paul, the lei, the lock on leaving) is in isleplay.js.
//
// Two scenes share the same look. In Free Drive (hole 3 with the sea to the east) the volcano and a small palm island are scenery out at
// ISLE_FD; fly over the crater and down onto the lagoon behind it and the game loads the island hole (ISLE_HOLE, H.isle): the same volcano
// as a backdrop, a real lagoon with a tee on the beach, an island green and palms all round. Nothing of it is built until Free Drive starts
// (a few thousand triangles) or the player arrives (the hole, like any other).

const ISLE = { cx: 0, cz: 110, ax: 150, az: 140 }; // the island's outline in the hole's own coordinates (an ellipse, wobbled)
const LAG = { x: 0, z: 82, rx: 86, rz: 46 };         // the lagoon between the tee beach and the green
const ISLE_HOLE = {
  name: 'Lava Lagoon', par: 3, pin: [3, 131], green: [0, 129, 13], fw: 9, fairway: [[0, 12], [0, 24]], teeLift: 1.6, tag: 'Carry the lagoon. White sand, palms and a volcano.',
  bunkers: [[-21, 143, 6], [23, 146, 6.5], [2, 157, 5.5], [-35, 118, 5]], water: [], seed: 41, seaY: 0, isle: true, camLift: -.2, aim: [3, 131],
};
const SECRET_HOLES = [ISLE_HOLE];
const ISLE_FD = { vx: 700, vz: 345, lx: 880, lz: 345, reef: 275, cx: 880, cz: 345, ringR: 180, ringH: 66 }; // Free Drive: the volcano is the high peak of a ring of cliffs round the lagoon island (a drowned caldera); the current turns boats back
const VOL = { H: 82, rim: 19, prof: [[128, -7], [104, 2], [84, 20], [64, 38], [46, 56], [31, 70], [21, 79], [19, 82]], pos: new V3(), group: null, plume: null, t: 0 };
const SI = { on: false, locked: false, seen: false, done: false, fd: null, holeGroup: null, msgT: 0, reefT: 0, palm: null, torches: [], lo: null };
try { SI.seen = localStorage.getItem('ccg-isle-seen') === '1'; SI.done = localStorage.getItem('ccg-isle-done') === '1'; } catch (e) {}

/* ---------------- Terrain: heights, surfaces and colours ---------------- */
function isleE(x, z) { // > 0 on land, 0 on the shoreline, < 0 at sea
  const dx = (x - ISLE.cx) / ISLE.ax, dz = (z - ISLE.cz) / ISLE.az, a = Math.atan2(dz, dx);
  return 1 - Math.hypot(dx, dz) + Math.sin(a * 3 + 1.3) * .045 + Math.sin(a * 5 + .4) * .03;
}
function isleShape(x, z, h) { // h: the hole's own gentle land (rawHeight and the flattened tee and green); returns the island's height
  const e = isleE(x, z), base = 1.15 + clamp(h, -1, 4) * .5, beach = clamp(e * 16, -3.4, .9), w = sstep(.05, .3, e);
  let y = beach * (1 - w) + base * w;
  const q = Math.hypot((x - LAG.x) / LAG.rx, (z - LAG.z) / LAG.rz); // the lagoon: a shallow turquoise basin with soft banks
  if (q < 1.15) y += (Math.min(y, -1.3 - 1.2 * sstep(.8, .15, q)) - y) * sstep(1.15, .88, q);
  const gd = Math.hypot(x - H.green[0], z - H.green[1]); // the green stands up out of the lagoon on its own island
  if (gd < H.green[2] + 9) y += (base - y) * (1 - sstep(H.green[2] + 1, H.green[2] + 8, gd));
  return y;
}
function isleSurf(x, z) { return heightAt(x, z) < H.seaY - .02 ? 'water' : null; } // sea and lagoon; everything else comes from the painted map
const IC = { deep: srgbLin(0x2c93a3), shoal: srgbLin(0xdcd2a4), sand: srgbLin(0xeadcae), wet: srgbLin(0xcdbb8a), grass: srgbLin(0x4e9a36), lush: srgbLin(0x2f7a2c), dry: srgbLin(0x93a642), rock: srgbLin(0x3d342e) };
function isleColor(x, z, h, slope, fine, out) {
  const e = isleE(x, z), n = vnoise(x / 23 + 3.1, z / 23 - 1.7);
  if (h < -.4) wmix(IC.shoal, IC.deep, sstep(-1.4, -3.2, h), out); // sea floor: pale sand in the shallows, blue-green below
  else {
    wmix(IC.grass, IC.lush, sstep(-.1, .5, n), out); wmix(out, IC.dry, sstep(.45, .8, n) * .55, out);
    wmix(out, IC.sand, 1 - sstep(.07, .2, e + (vnoise(x / 9, z / 9) - .5) * .06), out); // a wide beach right round the island
    wmix(out, IC.wet, (1 - sstep(.0, .05, e)) * .7, out);
    const q = Math.hypot((x - LAG.x) / LAG.rx, (z - LAG.z) / LAG.rz); wmix(out, IC.sand, sstep(1.5, 1.12, q) * (1 - sstep(1.12, 1.0, q)) * .9, out); // sand banks round the lagoon
  }
  const v = 1 + (fine ? vnoise(x / 3.1 + 1, z / 3.1) * .05 : 0); out[0] *= v; out[1] *= v; out[2] *= v; return out;
}
function isleIsSand(x, z) { const e = isleE(x, z), q = Math.hypot((x - LAG.x) / LAG.rx, (z - LAG.z) / LAG.rz); return e < .22 || (q < 1.5 && q > 1.0 && e < .6 && heightAt(x, z) < 1.4); } // sand: the wide beach, and the banks round the lagoon
function islePaintBase(ctx, s) { // the ground texture's base layer, from the same colour function the endless-world tiles use (one sample per yard)
  const b = H.b, w = Math.ceil(b.W), hh = Math.ceil(b.Hh), c = document.createElement('canvas'); c.width = w; c.height = hh;
  const g = c.getContext('2d'), im = g.createImageData(w, hh), col = [0, 0, 0], enc = v => Math.round(255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - .055));
  for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) {
    const x = b.minX + i + .5, z = b.minZ + j + .5, h = heightAt(x, z); isleColor(x, z, h, 0, false, col);
    const k = (j * w + i) * 4; im.data[k] = enc(col[0]); im.data[k + 1] = enc(col[1]); im.data[k + 2] = enc(col[2]); im.data[k + 3] = 255;
  }
  g.putImageData(im, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(c, 0, 0, w * s, hh * s);
}

/* ---------------- Palms, torches and bushes (instanced, built once, shared by both scenes) ---------------- */
const TRK = lin(0x7b5d3e), FRD = lin(0x2f8f35), COC = lin(0x5a3a1c);
function isleMakePalm() { // a coconut palm: flared, ringed, leaning trunk; a crown of pinnate fronds with real leaflets; a cluster of coconuts
  const P = { tp: [], tn: [], tc: [], ti: [], fp: [], fn: [], fc: [], fi: [] }, Hh = 9.5, seg = 14, ring = 8, lean = 2.3, bend = .9, LF = LOWQ ? 9 : 14;
  const trunkAt = t => [lean * t * t + bend * Math.sin(t * 3) * .25, Hh * t, bend * .35 * t * t]; // x, y, z of the trunk axis
  for (let k = 0; k <= seg; k++) {
    const t = k / seg, c = trunkAt(t), r = (.36 - .14 * t + .3 * Math.exp(-t * 14)) * (1 + .1 * (k % 2)), sh = (.72 + .2 * Math.sin(k * 2.3)) * (k % 2 ? .86 : 1);
    for (let j = 0; j < ring; j++) { const a = j / ring * 6.283 + k * .08; P.tp.push(c[0] + Math.cos(a) * r, c[1], c[2] + Math.sin(a) * r); P.tn.push(Math.cos(a), .1, Math.sin(a)); P.tc.push(TRK.r * sh, TRK.g * sh, TRK.b * sh * (.9 + .1 * Math.sin(j))); }
  }
  for (let k = 0; k < seg; k++) for (let j = 0; j < ring; j++) { const a = k * ring + j, b = k * ring + (j + 1) % ring, c = a + ring, d = b + ring; P.ti.push(a, c, b, b, c, d); }
  const top = trunkAt(1), nco = P.tp.length / 3;
  for (let i = 0; i < 6; i++) { // coconuts clustered under the crown (low-poly spheres, merged into the trunk geometry)
    const a = i / 6 * 6.283, base = P.tp.length / 3, cx = top[0] + Math.cos(a) * .32, cy = top[1] - .35 - (i % 2) * .12, cz = top[2] + Math.sin(a) * .32, r = .17;
    for (let la = 0; la <= 3; la++) for (let lo = 0; lo < 5; lo++) { const th = la / 3 * Math.PI, ph = lo / 5 * 6.283; const nx = Math.sin(th) * Math.cos(ph), ny = Math.cos(th), nz = Math.sin(th) * Math.sin(ph); P.tp.push(cx + nx * r, cy + ny * r * 1.1, cz + nz * r); P.tn.push(nx, ny, nz); P.tc.push(COC.r, COC.g, COC.b); }
    for (let la = 0; la < 3; la++) for (let lo = 0; lo < 5; lo++) { const a0 = base + la * 5 + lo, a1 = base + la * 5 + (lo + 1) % 5; P.ti.push(a0, a0 + 5, a1, a1, a0 + 5, a1 + 5); }
  }
  void nco;
  const fronds = 12;
  for (let f = 0; f < fronds; f++) {
    const ang = f / fronds * 6.283 + (f % 2) * .22, len = 5.2 + (f % 3) * .6 - (f % 4 === 3 ? 1.1 : 0), ca = Math.cos(ang), sa = Math.sin(ang), perp = [-sa, ca], arch = 1.9 + (f % 3) * .45 + (f % 4 === 3 ? .9 : 0), N = 12;
    const rach = t => [top[0] + ca * len * t, top[1] + .25 + Math.sin(t * 2.3) * arch - t * t * (1.6 + (f % 2) * .5), top[2] + sa * len * t]; // the midrib: rises, arches, droops
    let prev = null;
    for (let k = 0; k <= N; k++) {
      const t = k / N, c = rach(t), w = .07 * (1 - t * .7), base = P.fp.length / 3, tint = .55 + .45 * t;
      for (const sd of [-1, 1]) { P.fp.push(c[0] + perp[0] * w * sd, c[1], c[2] + perp[1] * w * sd); P.fn.push(0, 1, 0); P.fc.push(FRD.r * .55, FRD.g * .5, FRD.b * .55); }
      if (prev !== null) P.fi.push(prev, prev + 1, base, prev + 1, base + 1, base); prev = base;
    }
    for (let k = 2; k <= N; k++) { // leaflets: long thin blades down both sides, shorter toward the tip, hanging and sweeping back
      const t = k / N, c = rach(t), c2 = rach(Math.min(1, t + .05)), L = (1.35 * Math.sin(Math.min(1, t * 1.05 + .12) * 3.0) + .18) * (1 - t * .45), g = .5 + .5 * t;
      for (let m = 0; m < LF / 7; m++) for (const sd of [-1, 1]) {
        const dt = m * .018, c3 = rach(Math.min(1, t + dt)), tip = [c3[0] + perp[0] * L * sd * .9 + ca * L * .35, c3[1] - L * (.3 + .1 * m), c3[2] + perp[1] * L * sd * .9 + sa * L * .35], base = P.fp.length / 3, col = [FRD.r * (.55 + .5 * g), FRD.g * (.5 + .5 * g), FRD.b * (.55 + .4 * g)];
        P.fp.push(c3[0], c3[1], c3[2], c2[0], c2[1], c2[2], tip[0], tip[1], tip[2]); P.fn.push(0, 1, 0, 0, 1, 0, 0, 1, 0); P.fc.push(...col, ...col, FRD.r * .5, FRD.g * .7, FRD.b * .4); P.fi.push(base, base + 1, base + 2);
      }
    }
  }
  const mk = (p, n, c, i) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(i); return g; };
  return { trunk: mk(P.tp, P.tn, P.tc, P.ti), fronds: mk(P.fp, P.fn, P.fc, P.fi) };
}
const frondTex = (() => { // (unused now: the fronds have real leaflets) // a feathery palm leaf: a rib and slanted leaflets on transparent
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineCap = 'round';
  g.lineWidth = 3; g.beginPath(); g.moveTo(32, 0); g.lineTo(32, 256); g.stroke(); g.lineWidth = 4;
  for (let y = 4; y < 252; y += 7) { const L = 30 * Math.sin(Math.min(1, y / 256 * 1.15) * 2.9) * .5 + 6; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(32, y); g.lineTo(32 + s * L, y + 12 + L * .35); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
})();
function isleGear() { // shared geometry and materials, created on first use
  if (SI.gear) return SI.gear;
  const palm = isleMakePalm(), gear = { palm,
    trunkMat: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }),
    frondMat: new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .75 }),
    poleGeo: new THREE.CylinderGeometry(.045, .06, 1.9, 6), poleMat: new THREE.MeshStandardMaterial({ color: lin(0x7a5a36), roughness: .9 }),
    bowlGeo: new THREE.ConeGeometry(.15, .22, 8, 1, true), flameGeo: new THREE.ConeGeometry(.1, .34, 7), flameMat: new THREE.MeshBasicMaterial({ color: lin(0xffa21f) }),
    bushGeo: new THREE.IcosahedronGeometry(1, 0), bushMat: new THREE.MeshStandardMaterial({ color: lin(0x2b7a30), roughness: .9, flatShading: true }),
  };
  gear.bowlMat = new THREE.MeshStandardMaterial({ color: lin(0x3a2a1c), roughness: .8, side: THREE.DoubleSide });
  return (SI.gear = gear);
}
function isleInstances(parent, spots, kind) { // spots: [x, z, scale, yaw]
  const G2 = isleGear(), dummy = new THREE.Object3D(), n = spots.length; if (!n) return [];
  const mk = (geo, mat, cast) => { const m = new THREE.InstancedMesh(geo, mat, n); m.castShadow = !!cast; m.receiveShadow = false; m.frustumCulled = false; parent.add(m); return m; };
  const meshes = kind === 'palm' ? [mk(G2.palm.trunk, G2.trunkMat, true), mk(G2.palm.fronds, G2.frondMat, false)] : kind === 'torch' ? [mk(G2.poleGeo, G2.poleMat, true), mk(G2.bowlGeo, G2.bowlMat, false), mk(G2.flameGeo, G2.flameMat, false)] : [mk(G2.bushGeo, G2.bushMat, false)];
  const hash = (a, b) => { const v = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return v - Math.floor(v); }, col = new THREE.Color();
  spots.forEach(([x, z, s, yaw, y0], i) => {
    const y = y0 ?? heightAt(x, z), hs = .8 + hash(yaw, i) * .5, ws = .85 + hash(i, yaw) * .3, tx = (hash(yaw, 3 + i) - .5) * .24, tz = (hash(5 + i, yaw) - .5) * .3, tint = .85 + hash(i, 7) * .3; // palms differ: height, girth, a lean either way, a shade
    meshes.forEach((m, k) => {
      dummy.position.set(x, y + (kind === 'torch' ? [.95, 1.9, 2.05][k] : kind === 'bush' ? s * .45 : -.12 * s), z); dummy.rotation.order = 'YXZ'; dummy.rotation.set(kind === 'palm' ? tx : 0, yaw, kind === 'palm' ? tz : 0);
      if (kind === 'bush') dummy.scale.set(s, s * .7, s); else if (kind === 'palm') dummy.scale.set(s * ws, s * hs, s * ws); else dummy.scale.setScalar(s);
      dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
      if (kind === 'palm') { col.setRGB(k ? tint * (.9 + hash(i, 11) * .2) : tint, k ? tint * (.9 + hash(i, 13) * .15) : tint * .96, k ? tint * .85 : tint * .92); m.setColorAt(i, col); }
    });
  });
  meshes.forEach(m => { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }); return meshes;
}

/* ---------------- The volcano: a lathe cone with a glowing crater, smoke puffs and a faint orange light ---------------- */
const VC = { jungle: srgbLin(0x2f6f2c), jungle2: srgbLin(0x3d5a2a), rock: srgbLin(0x5a4a3e), dark: srgbLin(0x2b2523), hot: srgbLin(0x7a2a12), lava: srgbLin(0xff5a14) };
function isleMakeVolcano() {
  if (VOL.group) return VOL.group;
  const g = new THREE.Group(), segs = LOWQ ? 28 : 44, pts = VOL.prof.map(([r, y]) => new THREE.Vector2(r, y)); pts.push(new THREE.Vector2(13, 78), new THREE.Vector2(9, 70), new THREE.Vector2(0, 66));
  const geo = new THREE.LatheGeometry(pts, segs), pa = geo.attributes.position, cols = [], n2 = (x, z) => vnoise(x / 17 + 5, z / 17 - 3);
  for (let i = 0; i < pa.count; i++) { // vertex colours: palms and grass at the foot, dark rock above, black near the rim, orange inside the crater
    const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), r = Math.hypot(x, z), k = n2(x, z); let c;
    const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    if (y > 64 && r < 20) c = r < 12 ? VC.lava : VC.hot;
    else if (y < 6) c = mix(VC.jungle, VC.jungle2, k); else if (y < 30) c = mix(VC.jungle2, VC.rock, sstep(6, 30, y) + (k - .5) * .3); else if (y < 62) c = mix(VC.rock, VC.dark, sstep(30, 62, y) + (k - .5) * .25); else c = VC.dark;
    if (y > 50 && r > 20 && k > .25) c = mix(c, VC.hot, .75); // a few cooled lava streaks below the rim
    cols.push(...c);
    pa.setXYZ(i, x * (1 + (k - .5) * .1), y, z * (1 + (k - .5) * .1));
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
  const cone = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true, side: THREE.DoubleSide })); cone.castShadow = false; g.add(cone);
  const glow = new THREE.Mesh(new THREE.CircleGeometry(11, 20), new THREE.MeshBasicMaterial({ color: lin(0xff6a1a) })); glow.rotation.x = -Math.PI / 2; glow.position.y = 70.5; g.add(glow); VOL.glow = glow;
  const puffTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,.95)'); r.addColorStop(.6, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
  const NP = LOWQ ? 12 : 22, puffs = [];
  for (let i = 0; i < NP; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0x6b625c, transparent: true, depthWrite: false, opacity: 0, fog: true })); sp.userData = { age: i / NP * 12, life: 12, ox: (i * 7 % 5 - 2) * 2 }; puffs.push(sp); g.add(sp); }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, color: 0xff7a2a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: .55, fog: false })); halo.scale.set(54, 36, 1); halo.position.y = 74; g.add(halo);
  VOL.plume = { puffs, halo }; VOL.group = g; g.visible = false; scene.add(g); return g;
}
function isleVolcanoUpdate(dt) { // smoke rises, spreads and drifts; the crater breathes
  const g = VOL.group; if (!g || !g.visible) return; VOL.t += dt;
  for (const sp of VOL.plume.puffs) {
    const u = sp.userData; u.age += dt; if (u.age > u.life) u.age -= u.life; const k = u.age / u.life;
    sp.position.set(u.ox + k * 34 + Math.sin(u.age * .6 + u.ox) * 3, 80 + k * 105, Math.sin(u.age * .45 + u.ox) * 4);
    const s = 16 + k * 62; sp.scale.set(s, s, 1); sp.material.opacity = Math.min(1, k * 7) * (1 - k) * .78; sp.material.color.setRGB(.42 - k * .1, .38 - k * .08, .36 - k * .06);
  }
  VOL.plume.halo.material.opacity = .45 + Math.sin(VOL.t * 2.1) * .1 + Math.sin(VOL.t * 5.3) * .05; VOL.glow.material.color.copy(lin(Math.sin(VOL.t * 3) > .2 ? 0xff7a22 : 0xff5a14));
}
function isleMakeRing() { // the ring of volcanic cliffs round the lagoon island: you cannot sail or fly low through it, only over it
  const R = ISLE_FD.ringR, prof = [[-50, -7], [-28, 10], [-10, 40], [0, ISLE_FD.ringH], [10, 40], [28, 10], [50, -7]].map(([dr, y]) => new THREE.Vector2(R + dr, y));
  const geo = new THREE.LatheGeometry(prof, LOWQ ? 48 : 88), pa = geo.attributes.position, cols = [];
  for (let i = 0; i < pa.count; i++) {
    const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), k = vnoise(x / 38 + 7, z / 38 - 2), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    let c = y < 4 ? mix(VC.jungle, VC.jungle2, k) : y < 30 ? mix(VC.jungle2, VC.rock, sstep(4, 30, y)) : mix(VC.rock, VC.dark, sstep(30, 62, y)); cols.push(...c);
    if (y > 8) pa.setY(i, y + (k + .5) * (y / ISLE_FD.ringH) * 7 - 2);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
  return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true, side: THREE.DoubleSide }));
}
function volcanoRadAt(y) { // the cone's radius at height y (above the sea plane, for collision)
  const p = VOL.prof; if (y <= p[0][1]) return p[0][0]; for (let i = 0; i < p.length - 1; i++) if (y <= p[i + 1][1]) { const t = (y - p[i][1]) / (p[i + 1][1] - p[i][1]); return p[i][0] + (p[i + 1][0] - p[i][0]) * t; }
  return VOL.rim;
}

/* ---------------- Scenery for the hole: palms, torches, bushes, the volcano island, a tee sign ---------------- */
function isleBuildScenery() { // called by loadHole() in place of the generic trees
  const r = rng(H.seed * 17 + 3), palms = [], torches = [], bushes = [], grp = holeGroup, onLand = (x, z, m = .5) => heightAt(x, z) > m;
  const clear = (x, z) => { // keep the shot (tee to green), the fairway strip, greens, bunkers and the tee clear
    if (Math.abs(x) < 14 && z < H.green[1] + 4) return false;
    if (Math.hypot(x - H.green[0], z - H.green[1]) < H.green[2] + 5) return false;
    for (const [bx, bz, br] of H.bunkerBlobs) if (Math.hypot(x - bx, z - bz) < br + 2.5) return false;
    return true;
  };
  let cnt = 0; const place = (x, z, s) => { cnt++; palms.push([x, z, s, r() * 6.283]); trees.push({ x, z, y: heightAt(x, z), tr: .4 * s, cr: 2.3 * s, h: 9 * s, pine: false, tint: r(), invisible: true }); };
  const nat = () => 2.2 + r() * r() * 9, free = (x, z, d) => !palms.some(p => Math.hypot(p[0] - x, p[1] - z) < d), grove = (x, z, s) => { for (let k = 0, m = r() < .55 ? 1 + (r() < .4 ? 1 : 0) : 0; k < m; k++) { const a = r() * 6.283, d = 2.2 + r() * 2.2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (onLand(px, pz, .8) && clear(px, pz) && free(px, pz, 1.8)) place(px, pz, s * (.7 + r() * .45)); } }; // (palms grow in loose groves with open gaps between, not at even spacing)
  for (let n = 0, tries = 0; n < (LOWQ ? 20 : 36) && tries < 900; tries++) { // palms round the green, along the lagoon banks and the beach
    const a = r() * 6.283, d = 16 + r() * 26, x = H.green[0] + Math.cos(a) * d, z = H.green[1] + 6 + Math.abs(Math.sin(a)) * d * .9 + 4; if (onLand(x, z, .6) && clear(x, z) && free(x, z, nat())) { place(x, z, .85 + r() * .5); n++; grove(x, z, .9); }
  }
  for (let n = 0, tries = 0; n < (LOWQ ? 20 : 40) && tries < 1500; tries++) { // along the beach and the banks of the lagoon
    const x = ISLE.cx + (r() * 2 - 1) * (ISLE.ax - 10), z = ISLE.cz + (r() * 2 - 1) * (ISLE.az - 10), e = isleE(x, z);
    if (e > .06 && e < .4 && onLand(x, z, .7) && clear(x, z) && Math.hypot(x, z) > 11 && free(x, z, nat() + 1)) { place(x, z, .8 + r() * .6); n++; grove(x, z, .9); }
  }
  for (let n = 0, tries = 0; n < (LOWQ ? 15 : 32) && tries < 2500; tries++) { // a jungle backdrop in the wings behind the green, so the volcano shows between
    const x = ISLE.cx + (r() * 2 - 1) * (ISLE.ax - 14), z = 168 + r() * 70, e = isleE(x, z);
    if (Math.abs(x) > 30 - (z - 168) * .2 && e > .08 && onLand(x, z, .8) && clear(x, z) && free(x, z, nat() + .8)) { place(x, z, .95 + r() * .7); n++; grove(x, z, 1); }
  }
  isleInstances(grp, palms, 'palm');
  for (const [x, z] of [[-16, 10], [16, 8], [-12, 44], [13, 46], [-27, 122], [27, 116], [-18, 150], [18, 152], [-6, 166], [8, 168]]) if (onLand(x, z, .5)) torches.push([x, z, 1, 0]); // tiki torches at the tee, along the lagoon and round the green
  for (const [x, z] of torches) solidCircle(x, z, .3, { y0: heightAt(x, z) - 1, y1: heightAt(x, z) + 3, name: 'tiki torch' });
  const tm = isleInstances(grp, torches, 'torch'); SI.torches = torches; SI.flame = tm[2]; SI.flameMat = tm[2] ? tm[2].material : null;
  for (let n = 0, tries = 0; n < (LOWEST ? 14 : LOWQ ? 40 : 100) && tries < 1800; tries++) { // low hibiscus and fern bushes
    const x = ISLE.cx + (r() * 2 - 1) * (ISLE.ax - 12), z = ISLE.cz + (r() * 2 - 1) * (ISLE.az - 12), e = isleE(x, z);
    if (e > .12 && onLand(x, z, .8) && clear(x, z) && Math.hypot(x, z) > 10) { bushes.push([x, z, .6 + r() * .9, r() * 6]); n++; }
  }
  isleInstances(grp, bushes, 'bush');
  // the volcano island out beyond the north shore: the same cone as in Free Drive, on a ring of pale sand in turquoise shallows
  const v = isleMakeVolcano(); v.position.set(ISLE.cx - 40, H.seaY, ISLE.cz + ISLE.az + 245); v.visible = true; VOL.pos.copy(v.position);
  const ring = new THREE.Mesh(new THREE.CircleGeometry(150, 40), new THREE.MeshBasicMaterial({ color: lin(0x57c7bd), transparent: true, opacity: .5, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.set(v.position.x, H.seaY + .08, v.position.z); grp.add(ring);
  // a sign at the tee, with the hole's name and par
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#7a5130'; g.fillRect(0, 0, 256, 128); g.strokeStyle = '#4b2f18'; g.lineWidth = 8; g.strokeRect(4, 4, 248, 120);
  g.fillStyle = '#ffe9b0'; g.textAlign = 'center'; g.font = '800 30px system-ui, sans-serif'; g.fillText('LAVA LAGOON', 128, 56); g.font = '700 22px system-ui, sans-serif'; g.fillText('Par 3 · ' + H.length + ' yds', 128, 94);
  const tex = new THREE.CanvasTexture(c); tex.encoding = THREE.sRGBEncoding;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), new THREE.MeshStandardMaterial({ map: tex, roughness: .9 })); sign.position.set(-6.5, heightAt(-6.5, 3) + 1.5, 3); sign.rotation.y = .35; grp.add(sign);
  for (const dx of [-1.05, 1.05]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.07, .08, 1.7, 6), SI.gear.poleMat); p.position.set(-6.5 + dx * Math.cos(.35), heightAt(-6.5, 3) + .85, 3 - dx * Math.sin(.35)); grp.add(p); solidCircle(p.position.x, p.position.z, .14, { y0: p.position.y - 2, y1: p.position.y + 1, name: 'sign post' }); }
}

/* ---------------- Environment: golden tropical light on the island, put back when you leave ---------------- */
function isleSolveFog(hex) { // the same trick scene.js uses: pick the fog colour that lands on the sky's horizon haze after tone mapping
  const aces = c => { const m = (a, b, d) => [0.59719 * a + 0.35458 * b + 0.04823 * d, 0.076 * a + 0.90834 * b + 0.01566 * d, 0.0284 * a + 0.13383 * b + 0.83777 * d]; let v = m(c[0], c[1], c[2]).map(q => q * renderer.toneMappingExposure / 0.6);
    v = v.map(q => (q * (q + 0.0245786) - 0.000090537) / (q * (0.983729 * q + 0.4329510) + 0.238081)); return [1.60475 * v[0] - 0.53108 * v[1] - 0.07367 * v[2], -0.10208 * v[0] + 1.10813 * v[1] - 0.00605 * v[2], -0.00327 * v[0] - 0.07276 * v[1] + 1.07602 * v[2]].map(q => Math.min(.999, Math.max(1e-4, q))); };
  const tg = lin(hex), t = [tg.r, tg.g, tg.b]; let f = t.slice(); for (let i = 0; i < 40; i++) { const o = aces(f); f = f.map((q, k) => Math.min(8, q * t[k] / o[k])); } return f;
}
function isleEnv(on) {
  if (!SI.lo) SI.lo = { z: skyU.zenith.value.clone(), m: skyU.mid.value.clone(), h: skyU.horizon.value.clone(), g: skyU.ground.value.clone(), sc: skyU.sunCol.value.clone(), sd: SUN_DIR.clone(), hs: hemi.color.clone(), hg: hemi.groundColor.clone(), hi: hemi.intensity, sunC: sun.color.clone(), sunI: sun.intensity, fog: scene.fog.color.clone(), fd: scene.fog.density, osh: oceanU.uShallow.value.clone(), omi: oceanU.uMid.value.clone(), ode: oceanU.uDeep.value.clone() };
  const L = SI.lo;
  if (on) {
    skyU.zenith.value.copy(lin(0x2174c8)); skyU.mid.value.copy(lin(0x62b0e6)); skyU.horizon.value.copy(lin(0xeee0c8)); skyU.ground.value.copy(lin(0xcdbd9f)); skyU.sunCol.value.copy(lin(0xffc070));
    SUN_DIR.set(-.55, .34, -.76).normalize(); skyU.sunDir.value.copy(SUN_DIR); hemi.color.setHex(0xa9cdf2); hemi.groundColor.setHex(0xd9b070); hemi.intensity = .74; sun.color.setHex(0xffc27a); sun.intensity = 2.9;
    const f = isleSolveFog(0xeee0c8); scene.fog.color.setRGB(f[0], f[1], f[2]); scene.fog.density = .00042;
    oceanU.uShallow.value.copy(lin(0x58e0cf)); oceanU.uMid.value.copy(lin(0x1bb5b7)); oceanU.uDeep.value.copy(lin(0x0d6f95)); // the lagoon's turquoise (the ocean is a shader now, ocean.js)
  } else if (SI.envOn) {
    skyU.zenith.value.copy(L.z); skyU.mid.value.copy(L.m); skyU.horizon.value.copy(L.h); skyU.ground.value.copy(L.g); skyU.sunCol.value.copy(L.sc); SUN_DIR.copy(L.sd); skyU.sunDir.value.copy(L.sd);
    hemi.color.copy(L.hs); hemi.groundColor.copy(L.hg); hemi.intensity = L.hi; sun.color.copy(L.sunC); sun.intensity = L.sunI; scene.fog.color.copy(L.fog); scene.fog.density = L.fd;
    oceanU.uShallow.value.copy(L.osh); oceanU.uMid.value.copy(L.omi); oceanU.uDeep.value.copy(L.ode);
  }
  SI.envOn = on;
}
{ // every hole load puts the light and the volcano where they belong
  const baseLoad = loadHole;
  loadHole = function (i, opts = {}) {
    SI.holeGroup = null; if (VOL.group) VOL.group.visible = false; if (SI.fd) SI.fd.visible = false; // (the Free Drive island only exists in Free Drive)
    baseLoad(i, opts);
    isleEnv(!!H.isle); SI.on = !!H.isle; if (!H.isle) siFdPlace();
  };
}

/* ---------------- Free Drive: the volcano on the horizon, the little island behind it, the current and the flight rules ---------------- */
function siFdPlace() { // called after every non-island hole load: scenery appears only in Free Drive (and is built only then)
  if (!(H && H.drive && !H.isle && !H.range)) { if (SI.fd) SI.fd.visible = false; if (VOL.group) VOL.group.visible = false; return; }
  const v = isleMakeVolcano(); v.position.set(ISLE_FD.vx, H.seaY, ISLE_FD.vz); v.visible = true; VOL.pos.copy(v.position);
  if (!SI.fd) {
    const g = new THREE.Group(), gear = isleGear(), sandM = new THREE.MeshStandardMaterial({ color: lin(0xe9dcb0), roughness: 1 }), grassM = new THREE.MeshStandardMaterial({ color: lin(0x4e9a36), roughness: 1 });
    const prof = [[62, -3], [54, -1.2], [46, -.2], [40, .35], [34, .9]].map(([x, y]) => new THREE.Vector2(x, y)); // a gently rounded mound: a beach, a lawn on top
    const mound = new THREE.Mesh(new THREE.LatheGeometry(prof, 30), sandM); g.add(mound);
    const lawn = new THREE.Mesh(new THREE.CircleGeometry(33, 30), grassM); lawn.rotation.x = -Math.PI / 2; lawn.position.y = .95; g.add(lawn);
    const shoal = new THREE.Mesh(new THREE.CircleGeometry(178, 64), new THREE.MeshBasicMaterial({ color: lin(0x57c7bd), transparent: true, opacity: .45, depthWrite: false })); shoal.rotation.x = -Math.PI / 2; shoal.position.y = .1; g.add(shoal);
    g.add(isleMakeRing());
    const r = rng(11), palms = [], torches = [];
    for (let i = 0; i < (LOWQ ? 12 : 22); i++) { const a = i / 22 * 6.283 + (r() - .5) * .9, d = 12 + r() * r() * 28 + r() * 8; palms.push([Math.cos(a) * d, Math.sin(a) * d, .8 + r() * .6, r() * 6.28, d > 32 ? .2 : .9]); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; torches.push([Math.cos(a) * 41, Math.sin(a) * 41, 1, 0, .4]); }
    isleInstances(g, palms, 'palm'); isleInstances(g, torches, 'torch'); void gear;
    scene.add(g); SI.fd = g; SI.fdSolids = [...palms.map(([x, z, s]) => [x, z, .4 * s, 9 * s, 'palm trunk']), ...torches.map(([x, z]) => [x, z, .3, 3, 'tiki torch'])];
  }
  SI.fd.position.set(ISLE_FD.lx, H.seaY, ISLE_FD.lz); SI.fd.visible = true;
  for (const [x, z, r, h, name] of SI.fdSolids || []) solidCircle(ISLE_FD.lx + x, ISLE_FD.lz + z, r, { y0: H.seaY - 2, y1: H.seaY + 1 + h, name }); // the little island's palms and torches are solid too
}
function siFdActive() { return !!(H && H.drive && !H.isle && !H.range && G.state === 'drive'); }
function siReef(h) { // a current turns boats back from the island: Free Drive's and the island scene's own
  if (!H || DRV.eject) return; let cx, cz, R;
  if (H.isle) { cx = ISLE.cx; cz = ISLE.cz; R = 300; } else if (siFdActive()) { cx = ISLE_FD.cx; cz = ISLE_FD.cz; R = ISLE_FD.reef; } else return;
  const dx = cart.pos.x - cx, dz = cart.pos.z - cz, d = Math.hypot(dx, dz); if (H.isle ? d < R : d > R) return;
  const k = H.isle ? (d - R) : (R - d); // metres inside the reef zone
  const nx = dx / (d || 1), nz = dz / (d || 1), push = H.isle ? -1 : 1;
  cart.pos.x += nx * push * Math.min(k, 26 * h + k * .15); cart.pos.z += nz * push * Math.min(k, 26 * h + k * .15); cart.v *= Math.pow(.35, h);
  if (performance.now() - SI.reefT > 5000) { SI.reefT = performance.now(); showMsg('A strong current pushes you back', H.isle ? 'The reef keeps boats away from the volcano' : 'Boats cannot reach that island. Something else might...', 2.8); sfx.splash(); }
}
function ringHalf(y) { return y <= 10 ? 28 + (10 - y) / 16 * 22 : y <= 40 ? 10 + (40 - y) / 30 * 18 : Math.max(0, (ISLE_FD.ringH - y) / 26 * 10); } // half the ring's width at height y
function siFlightStep(dt) { // the volcano and the ring of cliffs are solid: the way in is over them
  if (!siFdActive() || !VOL.group || !VOL.group.visible) return;
  { const dx = cart.pos.x - ISLE_FD.lx, dz = cart.pos.z - ISLE_FD.lz, dL = Math.hypot(dx, dz), y = cart.pos.y - H.seaY, dr = dL - ISLE_FD.ringR, top = ISLE_FD.ringH - 2;
    if (y < top && Math.abs(dr) < ringHalf(y) + 3 && dL > 1) {
      const sg = dr >= 0 ? 1 : -1, want = ISLE_FD.ringR + sg * (ringHalf(y) + 4), nx = dx / dL, nz = dz / dL; cart.pos.x = ISLE_FD.lx + nx * want; cart.pos.z = ISLE_FD.lz + nz * want; FL.s *= Math.pow(.5, dt * 6); FL.vy = Math.max(FL.vy, 3);
      cart.h = lerpAngle(cart.h, Math.atan2(nx * sg, nz * sg) + Math.PI, Math.min(1, dt * 2));
      if (performance.now() - SI.msgT > 2500) { SI.msgT = performance.now(); camShake = Math.max(camShake, .6); sfx.bonk(); showMsg('A wall of volcanic cliffs! 🌋', 'Fly over the ridge (or the smoking crater)', 2.4); }
    } }
  const dx = cart.pos.x - VOL.pos.x, dz = cart.pos.z - VOL.pos.z, y = cart.pos.y - VOL.pos.y, d = Math.hypot(dx, dz);
  if (y > VOL.H + 3 || y < -6 || d > 135) return; const rc = volcanoRadAt(Math.min(y, VOL.H)) + 4; if (d >= rc) return;
  const nx = dx / (d || 1), nz = dz / (d || 1); cart.pos.x = VOL.pos.x + nx * rc; cart.pos.z = VOL.pos.z + nz * rc; FL.s *= Math.pow(.5, dt * 6); FL.vy = Math.max(FL.vy, 3);
  cart.h = lerpAngle(cart.h, Math.atan2(nx, nz) + Math.PI, Math.min(1, dt * 2)); // the nose swings away from the slope
  if (performance.now() - SI.msgT > 2500) { SI.msgT = performance.now(); camShake = Math.max(camShake, .6); sfx.bonk(); showMsg('The volcano is in the way! 🌋', 'Climb over the crater', 2.2); }
}
