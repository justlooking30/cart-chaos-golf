'use strict';
// The Kittiwake Links clubhouse (#183): scenery behind the first tee of the Cliffside course (hole 1 and the quick Warm-Up hole).
// The building is a Blender model (models/clubhouse.glb.js, built by tools/build_clubhouse.py: a grand two-storey brick country club with a white-columned portico, a clock tower, slate hip roofs and dormers, wings with
// balconies over a veranda of rocking chairs, a fountain court and an awning-covered 19th-hole terrace facing the sea, sign, flagpoles, parked carts; a putting green beside it is drawn here, on the ground), fetched in the background like the cart; until it arrives a procedural stand-in (a few merged meshes, about 3.7k triangles) is drawn, and its path to the tee stays. Only the main mass casts a shadow, and not at all in LOWQ.
// It sits behind the tee, so the aim view and the swing camera (which look down the hole) never see it; the title screen's camera is moved round in front of the tee to show it
// (clubTitleCam, used by main.js). Solid parts are circle colliders pushed onto `trees` (course.js calls clubBuild after buildTrees), so the chase, the cart you steal and Daisy's cart
// steer round and bounce off it like a trunk; they carry `solid: true`, which the chase's hiding-tree logic ignores (encounters.js).
// Test hooks: CLUB (on, tris, meshes, group, solids, footprint, rect), clubBuild(), clubClear(x, z).

const CLUB = { on: false, tris: 0, meshes: 0, group: null, solids: [], cx: -2, cz: -31, rot: .1, pad: 0, W: 22, D: 9, lowq: false, name: 'Kittiwake Links Golf Club' };
let _clubTex = null;
function clubTextures() { // clapboard and shingles: white with darker lines, multiplied by the vertex colours
  if (_clubTex) return _clubTex;
  const board = canvasTex(64, (x, S) => { x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); for (let k = 0; k < 4; k++) { x.fillStyle = '#b9b9b9'; x.fillRect(0, k * 16 + 8, S, 2); x.fillStyle = '#e4e4e4'; x.fillRect(0, k * 16 + 10, S, 2); } });
  const shingle = canvasTex(64, (x, S) => { x.fillStyle = '#fff'; x.fillRect(0, 0, S, S); for (let k = 0; k < 4; k++) { x.fillStyle = '#a8a8a8'; x.fillRect(0, k * 16 + 8, S, 2); for (let c = 0; c < 2; c++) { const px = (c * 32 + (k % 2) * 16) % S; x.fillRect(px, k * 16 + 8 - 16 + 2, 2, 14); } } });
  board.encoding = shingle.encoding = THREE.sRGBEncoding; board.anisotropy = shingle.anisotropy = 2;
  return (_clubTex = { board, shingle });
}
function clubSignTex() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d');
  x.fillStyle = '#1f4d3f'; x.fillRect(0, 0, 512, 160); x.strokeStyle = '#e8d9a8'; x.lineWidth = 6; x.strokeRect(9, 9, 494, 142);
  x.strokeStyle = '#e8d9a8'; x.lineWidth = 5; x.lineCap = 'round'; x.beginPath(); x.moveTo(214, 30); x.quadraticCurveTo(232, 12, 248, 28); x.quadraticCurveTo(264, 12, 282, 30); x.stroke(); // a little gull
  x.fillStyle = '#f6efd4'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = 'bold 50px Georgia, "Times New Roman", serif'; x.fillText('KITTIWAKE LINKS', 256, 82);
  x.font = 'bold 28px Georgia, "Times New Roman", serif'; x.fillStyle = '#e8d9a8'; x.fillText('G O L F   C L U B', 256, 128);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
function clubFlagTex() {
  const c = document.createElement('canvas'); c.width = 192; c.height = 120; const x = c.getContext('2d');
  x.fillStyle = '#1d4f7a'; x.fillRect(0, 0, 192, 120); x.fillStyle = '#f3ecd0'; x.fillRect(0, 54, 192, 12);
  x.strokeStyle = '#f3ecd0'; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.moveTo(52, 38); x.quadraticCurveTo(76, 6, 96, 34); x.quadraticCurveTo(116, 6, 140, 38); x.stroke();
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}

function clubMerge(base) { // collect boxes, prisms and the like (local to `base`, or world with o.w) into one vertex-coloured BufferGeometry
  const P = [], N = [], Cc = [], U = [], I = [], m4 = new THREE.Matrix4(), nm = new THREE.Matrix3(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V3(), sc = new V3(1, 1, 1), v = new V3(), col = new THREE.Color();
  const api = {
    add(geo, hex, o = {}) {
      e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'); q.setFromEuler(e); p.set(o.x || 0, o.y || 0, o.z || 0); m4.compose(p, q, sc);
      if (!o.w) m4.premultiply(base); nm.getNormalMatrix(m4);
      const pa = geo.attributes.position, na = geo.attributes.normal, ua = geo.attributes.uv, ca = geo.attributes.color, n0 = P.length / 3, su = o.uv ? o.uv[0] : 0, sv = o.uv ? o.uv[1] : 0;
      col.setHex(hex).convertSRGBToLinear(); const k = 1 + (o.j || 0);
      for (let i = 0; i < pa.count; i++) {
        v.fromBufferAttribute(pa, i).applyMatrix4(m4); P.push(v.x, v.y, v.z);
        v.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z);
        Cc.push(col.r * k * (ca ? ca.getX(i) : 1), col.g * k * (ca ? ca.getY(i) : 1), col.b * k * (ca ? ca.getZ(i) : 1)); U.push(ua ? ua.getX(i) * su : 0, ua ? ua.getY(i) * sv : 0);
      }
      if (geo.index) for (let i = 0; i < geo.index.count; i++) I.push(n0 + geo.index.getX(i)); else for (let i = 0; i < pa.count; i++) I.push(n0 + i);
      geo.dispose(); return api;
    },
    box(w, h, d, x, y, z, hex, o = {}) { return api.add(new THREE.BoxGeometry(w, h, d), hex, Object.assign({ x, y, z }, o)); },
    cyl(rt, rb, h, seg, x, y, z, hex, o = {}) { return api.add(new THREE.CylinderGeometry(rt, rb, h, seg), hex, Object.assign({ x, y, z }, o)); },
    ico(r, x, y, z, hex, o = {}) { return api.add(new THREE.IcosahedronGeometry(r, 0), hex, Object.assign({ x, y, z }, o)); },
    prism(L, hb, rise, x, y, z, hex, o = {}) { return api.add(clubPrism(L, hb, rise), hex, Object.assign({ x, y, z }, o)); },
    geometry() {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
    },
    tris: () => I.length / 3,
  };
  return api;
}
function clubPrism(L, hb, rise) { // a gable: triangle cross-section (half base hb, height rise) along x, no bottom face
  const A = [-L / 2, 0, -hb], B = [-L / 2, 0, hb], C = [-L / 2, rise, 0], A2 = [L / 2, 0, -hb], B2 = [L / 2, 0, hb], C2 = [L / 2, rise, 0];
  const tris = [[A, B, C], [A2, C2, B2], [B, B2, C2], [B, C2, C], [A, C2, A2], [A, C, C2]], P = [], U = [];
  for (const t of tris) for (const v of t) { P.push(...v); U.push(v[0] * .3, v[1] * .3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
}

// is (x, z) inside the clubhouse grounds (building, veranda, lawn, parking, path)? Trees are kept out of this area, with a margin
function clubPlan() { // where it stands. Hole option club: 'tee' = behind the tee (z about -30), a little way in from the cliff, turned so its veranda and patio face the sea (the ocean lies east, +x, on a hole 1);
  // club: 'green' = beside the green (a nine ends at the clubhouse: #184), on open ground with its veranda facing the green.
  if (H.club === 'spot' && H.clubAt) { const a = H.clubAt; CLUB.cx = a.x; CLUB.cz = a.z; CLUB.rot = a.rot; return; } // club: 'spot' + clubAt {x, z, rot, toX, toZ}: a given place (the Cart Race, js/racedata.js), exterior only
  if (H.club === 'green') { const p = clubGreenSpot(); if (p) { CLUB.cx = p.x; CLUB.cz = p.z; CLUB.rot = p.rot; return; } }
  CLUB.cz = -30; CLUB.cx = clamp((H.coast && typeof coastX === 'function' ? coastX(CLUB.cz) : 49) - 35, -6, 16); CLUB.rot = 1.1;
}
function clubGreenSpot() { // the nearest spot to the green where the whole grounds (a 44 x 41 yd plot) are dry open ground clear of the green, the bunkers, the water, the fairway and the out-of-bounds line, and the building's own footprint is level enough
  const [gx, gz, gr] = H.green, near = [[0, -6], ...H.fairway], ob = H.ob, best = [];
  const ok = (cx, cz, rot) => {
    const c = Math.cos(rot), s = Math.sin(rot), at = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
    for (let lx = -30; lx <= 26; lx += 5.6) for (let lz = -14; lz <= 27; lz += 5.1) { // (the building, its court and the putting green beside it, with a little spare room)
      const [x, z] = at(lx, lz);
      if (x < ob.minX + 6 || x > ob.maxX - 6 || z < ob.minZ + 6 || z > ob.maxZ - 6) return false;
      const sf = surfAt(x, z); if (sf === 'water' || sf === 'ob') return false;
      if (H.coastal && seaD(x, z) < 14) return false;
      if (Math.hypot(x - gx, z - gz) < gr + 8) return false;
      if (H.bunkerBlobs.some(([bx, bz, br]) => Math.hypot(x - bx, z - bz) < br + 4)) return false;
      if (H.waterBlobs.some(([wx, wz, wr]) => Math.hypot(x - wx, z - wz) < wr + 5)) return false;
      if (distToPolyline(x, z, near) < H.fw + 4) return false;
    }
    let hi = -1e9, lo = 1e9; for (let lx = -12; lx <= 12; lx += 3) for (let lz = -5.5; lz <= 20; lz += 3.1) { const [x, z] = at(lx, lz), y = heightAt(x, z); hi = Math.max(hi, y); lo = Math.min(lo, y); }
    return hi - lo <= 4;
  };
  for (const r of [46, 54, 62, 72, 84, 98]) for (let k = 0; k < 24; k++) {
    const a = k / 24 * 6.2832, cx = gx + Math.cos(a) * r, cz = gz + Math.sin(a) * r, rot = Math.atan2(gx - cx, gz - cz); // (veranda toward the green)
    if (ok(cx, cz, rot)) return { x: cx, z: cz, rot };
  }
  return null;
}
function clubClear(x, z, margin = 0) {
  const a = -CLUB.rot, c = Math.cos(a), s = Math.sin(a), dx = x - CLUB.cx, dz = z - CLUB.cz, lx = dx * c + dz * s, lz = -dx * s + dz * c; // world -> local
  return lx > -22 - margin && lx < 22 + margin && lz > -14 - margin && lz < 27 + margin;
}
const clubLocal = (lx, lz) => { const c = Math.cos(CLUB.rot), s = Math.sin(CLUB.rot); return { x: CLUB.cx + lx * c + lz * s, z: CLUB.cz - lx * s + lz * c }; }; // local -> world

function clubBuild(parent, opts = {}) { // returns true when built (not if the ground under it is water or far too steep)
  clubDispose(); const lo = !!LOWQ, hb = 11, W = CLUB.W, D = CLUB.D, hd = D / 2; CLUB.lowq = lo;
  // the pad: level with the highest ground under the building, with a stone skirt that reaches down to the lowest
  let hi = -1e9, lowest = 1e9, wet = false;
  for (let lx = -12; lx <= 12; lx += 3) for (let lz = -5.5; lz <= 20; lz += 3.1) { const w = clubLocal(lx, lz), y = heightAt(w.x, w.z); hi = Math.max(hi, y); lowest = Math.min(lowest, y); if (surfAt(w.x, w.z) === 'water') wet = true; }
  if (wet || hi - lowest > 6) return false;
  const pad = hi; CLUB.pad = pad; const sk = Math.min(5, hi - lowest + .6);
  const base = new THREE.Matrix4().compose(new V3(CLUB.cx, pad, CLUB.cz), new THREE.Quaternion().setFromAxisAngle(new V3(0, 1, 0), CLUB.rot), new V3(1, 1, 1));
  const body = clubMerge(base), roof = clubMerge(base), det = clubMerge(base), flat = clubMerge(base);
  const CREAM = 0xf3e9d2, WHITE = 0xfaf7ef, RED = 0xa8402f, DARK = 0x8b3526, GREEN = 0x2d6a4f, GLASS = 0x5f9cc4, WOOD = 0xc59a63, STONE = 0xaaa496;

  // --- walls, gable ends, foundation, chimney
  body.box(W + .5, sk + .4, D + .5, 0, (.4 - sk) / 2, 0, STONE);
  body.box(W, 3.6, D, 0, 1.8, 0, CREAM, { uv: [1, 3.6 * 4] });
  body.prism(W, hd, 3.5, 0, 3.6, 0, CREAM, { ry: 0 });
  body.box(1.3, 4.9, 1.3, 6.5, 6.95, -2, 0x9c4a3c, { uv: [1, 5] }); body.box(1.7, .22, 1.7, 6.5, 9.5, -2, 0x7d3a2e);
  // --- the veranda: a stone base, a wood deck, two steps, white posts, railings
  const vz0 = hd, vz1 = hd + 3.4, vw = 10.1; body.box(vw * 2, sk, 3.4, 0, -sk / 2, (vz0 + vz1) / 2, STONE);
  body.box(vw * 2 + .2, .5, 3.5, 0, .25, (vz0 + vz1) / 2 + .05, WOOD, { uv: [1, 1] });
  body.box(4.2, sk + .25, .9, 0, (.25 - sk) / 2, vz1 + .45, STONE); body.box(4.2, sk + .5, .8, 0, (.5 - sk) / 2, vz1 + .1, WOOD);
  const gl = (lx, lz) => { const w = clubLocal(lx, lz); return heightAt(w.x, w.z) - pad; }; // ground level (relative to the pad) under a spot on the lawn
  const posts = [-9.8, -6.6, -3.4, -1.8, 1.8, 3.4, 6.6, 9.8];
  for (const x of posts) body.box(.3, 2.2, .3, x, .5 + 1.1, vz1 - .15, WHITE);
  const bays = [[-9.8, -6.6], [-6.6, -3.4], [-3.4, -1.8], [1.8, 3.4], [3.4, 6.6], [6.6, 9.8]];
  for (const [a, b] of bays) { // front railings
    const len = b - a, mx = (a + b) / 2, rz = vz1 - .15; body.box(len, .1, .14, mx, 1.55, rz, WHITE); body.box(len, .08, .1, mx, .72, rz, WHITE);
    if (lo) body.box(len, .6, .05, mx, 1.12, rz, WHITE); else for (let k = 1; k * .55 < len; k++) body.box(.07, .82, .07, a + k * .55, 1.1, rz, WHITE);
  }
  for (const sx of [-1, 1]) { // side railings
    const rx = sx * 9.8; body.box(.14, .1, 3.2, rx, 1.55, (vz0 + vz1) / 2 - .15, WHITE);
    if (lo) body.box(.05, .6, 3.2, rx, 1.12, (vz0 + vz1) / 2 - .15, WHITE); else for (let k = 1; k < 6; k++) body.box(.07, .82, .07, rx, 1.1, vz0 + k * .55, WHITE);
  }
  // --- the front wall: double door, windows with frames and shutters
  const fz = hd + .02;
  det.box(2.6, 2.8, .1, 0, 1.4, fz, WHITE); det.box(1.1, 2.5, .12, -.6, 1.35, fz + .02, GREEN); det.box(1.1, 2.5, .12, .6, 1.35, fz + .02, GREEN);
  det.box(.7, .8, .14, -.6, 1.8, fz + .03, GLASS); det.box(.7, .8, .14, .6, 1.8, fz + .03, GLASS);
  for (const x of [-7.4, -3.7, 3.7, 7.4]) { det.box(2.0, 1.75, .1, x, 1.95, fz, WHITE); det.box(1.7, 1.45, .14, x, 1.95, fz + .02, GLASS); det.box(.07, 1.45, .16, x, 1.95, fz + .03, WHITE); if (!lo) { det.box(.5, 1.7, .08, x - 1.25, 1.95, fz, GREEN); det.box(.5, 1.7, .08, x + 1.25, 1.95, fz, GREEN); } }
  for (const sx of [-1, 1]) { // the gable ends: a round window up in the attic and a window below
    det.cyl(.7, .7, .1, lo ? 8 : 12, sx * (hb + .02), 5.0, 0, WHITE, { rz: Math.PI / 2 }); det.cyl(.55, .55, .12, lo ? 8 : 12, sx * (hb + .03), 5.0, 0, GLASS, { rz: Math.PI / 2 });
    for (const z of [-2, 2]) { det.box(.1, 1.75, 2.0, sx * (hb + .02), 1.95, z, WHITE); det.box(.14, 1.45, 1.7, sx * (hb + .03), 1.95, z, GLASS); }
  }
  // --- the roof: two slabs on the slopes, a ridge cap, a lean-to over the veranda, three dormers on the front
  const al = Math.atan2(3.5, hd), Ls = 6.75, cz = (Ls / 2 - .1) * Math.cos(al) + .11 * Math.sin(al), cy = 7.1 - (Ls / 2 - .1) * Math.sin(al) + .11 * Math.cos(al), RL = W + 1.6;
  roof.box(RL, .22, Ls, 0, cy, cz, RED, { rx: al, uv: [RL / 1.2, Ls] }); roof.box(RL, .22, Ls, 0, cy, -cz, RED, { rx: -al, uv: [RL / 1.2, Ls] });
  roof.box(RL + .1, .3, .5, 0, 7.3, 0, DARK, { rx: Math.PI / 4 });
  roof.box(vw * 2 + .8, .18, 3.9, 0, 2.95, (vz0 + vz1) / 2 + .2, RED, { rx: .11, uv: [vw * 2 / 1.2, 3.9] });
  for (const x of lo ? [0] : [-6.2, 0, 6.2]) {
    body.box(2.4, 2.5, 2.6, x, 5.25, 2.1, CREAM); det.box(1.5, 1.4, .1, x, 5.6, 3.43, WHITE); det.box(1.2, 1.1, .14, x, 5.6, 3.44, GLASS); det.box(.06, 1.1, .16, x, 5.6, 3.45, WHITE);
    roof.prism(3.4, 1.55, 1.1, x, 6.5, 2.0, RED, { ry: Math.PI / 2, uv: [1, 1] });
  }
  // --- chairs and little tables on the veranda, all looking out over the course
  const chair = (x, z, hex, ry = 0) => { const y0 = .5; det.box(.82, .09, .82, x, y0 + .55, z, hex, { ry }); det.box(.82, .9, .08, x, y0 + .95, z - .4, hex, { rx: -.28, ry, uv: [1, 1] }); det.box(.08, .55, .8, x - .4, y0 + .3, z, hex); det.box(.08, .55, .8, x + .4, y0 + .3, z, hex); };
  const table = (x, z) => { det.cyl(.5, .5, .07, lo ? 8 : 10, x, .5 + .8, z, 0x2a8f8f); det.cyl(.07, .1, .8, 6, x, .5 + .4, z, 0x2a8f8f); };
  const cz2 = vz0 + 1.7;
  for (const sx of [-1, 1]) { chair(sx * 8.4, cz2, WHITE); chair(sx * 6.1, cz2, WHITE); if (!lo) { table(sx * 7.25, cz2 + .5); chair(sx * 4.8, cz2 + .3, 0x3c9aa0); } }
  // --- planters beside the door and the steps, bushes at the corners, hedges along the path
  const planter = (x, y, z, big) => { det.box(1.5, .7, .7, x, y + .35, z, 0xe8dcc4); det.ico(big ? .7 : .55, x, y + .95, z, 0x3b8a3f); if (!lo) { det.ico(.24, x - .35, y + 1.25, z + .2, 0xe8473a); det.ico(.24, x + .3, y + 1.3, z - .05, 0xf5c542); } };
  planter(-2.6, .5, vz0 + .6, true); planter(2.6, .5, vz0 + .6, true);
  if (!lo) { planter(-2.9, gl(-2.9, vz1 + .9), vz1 + .9, false); planter(2.9, gl(2.9, vz1 + .9), vz1 + .9, false); }
  for (const sx of [-1, 1]) for (const z of lo ? [hd + .8] : [hd + .8, -hd - .8]) det.ico(.95, sx * (hb + .9), gl(sx * (hb + .9), z) + .8, z, 0x3b8a3f, { j: .05 });
  // the patio on the sea side: a flagstone slab with a low wall round it
  { const pz0 = vz1 + .5, pz1 = pz0 + 10.4, pm = (pz0 + pz1) / 2; body.box(23, sk + .3, 10.4, 0, (.1 - sk) / 2, pm, 0x9c9488); for (const sx of [-1, 1]) body.box(.45, .7, 10.4, sx * 11.3, .45, pm, STONE); body.box(23, .7, .45, 0, .45, pz1, STONE); }
  // --- flagpole with its flag, and the sign
  const fx = 15.5, fzz = 5.5, fg = gl(15.5, 5.5); det.box(.7, .3, .7, fx, fg + .15, fzz, STONE); det.cyl(.07, .1, 11, 6, fx, fg + 5.6, fzz, 0xf0f0f0); det.ico(.22, fx, 11.2, fzz, 0xe8c85a);
  const sgx = -15.3, sgz = 6.6; det.box(.22, 3.4, .22, sgx - 2.5, 1.0, sgz, 0x5b3d24); det.box(.22, 3.4, .22, sgx + 2.5, 1.0, sgz, 0x5b3d24); det.box(5.9, 2.0, .16, sgx, 2.15, sgz, 0x5b3d24); det.box(6.1, .16, .3, sgx, 3.2, sgz, 0x3f2a18);
  // --- parked golf carts: a row on the left, nose to the course
  const cartRow = []; const cartCols = [[0xf2efe4, 0x2d7f86], [0xf2efe4, 0xd9533c], [0xe9d7a2, 0x2d7f86], [0xf2efe4, 0x3d5a99]];
  const ncart = lo ? 3 : 4, wseg = lo ? 6 : 8;
  for (let k = 0; k < ncart; k++) {
    const lx = 7.7 + k * 2.3, lz = -10.4, w = clubLocal(lx, lz), gy = heightAt(w.x, w.z) - pad + .02, [bc, rc] = cartCols[k];
    det.box(1.35, .38, 2.5, lx, gy + .55, lz, bc, { j: .02 }); det.box(1.3, .5, .6, lx, gy + .9, lz + .9, bc); // body and front cowl
    det.box(1.1, .22, .6, lx, gy + .85, lz - .1, 0x34383c); det.box(1.1, .6, .14, lx, gy + 1.15, lz - .42, 0x34383c); // bench seat and its back
    det.box(.07, .07, .07, lx, gy + 1.3, lz + .55, 0x222222); det.box(.04, .5, .04, lx - .45, gy + 1.55, lz + .45, 0xdddddd); det.box(.04, .5, .04, lx + .45, gy + 1.55, lz + .45, 0xdddddd); det.box(.04, .5, .04, lx - .45, gy + 1.55, lz - .75, 0xdddddd); det.box(.04, .5, .04, lx + .45, gy + 1.55, lz - .75, 0xdddddd);
    det.box(1.5, .09, 2.2, lx, gy + 1.82, lz - .1, rc);
    for (const wx of [-.62, .62]) for (const wz of [-.82, .82]) det.cyl(.3, .3, .2, wseg, lx + wx, gy + .3, lz + wz, 0x1c1c1c, { rz: Math.PI / 2 });
    if (k % 2 === 0) { det.cyl(.2, .22, .95, 6, lx, gy + 1.0, lz - 1.35, 0x2a2a2a); det.cyl(.2, .2, .08, 6, lx, gy + 1.5, lz - 1.35, 0xd9533c); } // a golf bag on the back
    cartRow.push({ x: w.x, z: w.z });
  }
  // --- paving on the ground: apron, the path to the tee and the parking bay (they follow the ground, so they are built in world space)
  const strip = (pts, wd, hex, lift) => { // a ribbon along a polyline, each vertex laid on the ground
    const P = [], N = [], C = [], I = [], col = new THREE.Color(hex).convertSRGBToLinear();
    pts.forEach((pt, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / L, nz = (b.x - a.x) / L;
      for (const s of [-1, 1]) { const x = pt.x + nx * wd / 2 * s, z = pt.z + nz * wd / 2 * s; P.push(x, heightAt(x, z) + lift, z); N.push(0, 1, 0); C.push(col.r, col.g, col.b); } });
    for (let i = 0; i < pts.length - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
  };
  const worldFlat = flat; // (flat meshes are added with o.w = true)
  // (a clubhouse by the green: a short path from its gate towards the cup, not back down the hole to the tee box)
  const pathPts = []; { const s0 = clubLocal(-12.6, vz1 + 1.2 + 5.7), s1 = { x: 8.5, z: -8.4 }, n = lo ? 6 : 10; const tg = H.club === 'green' ? H.green : H.club === 'spot' ? [H.clubAt.toX, H.clubAt.toZ] : null; if (tg) { const gx_ = tg[0] - s0.x, gz_ = tg[1] - s0.z, gl = Math.hypot(gx_, gz_) || 1; s1.x = s0.x + gx_ / gl * 18; s1.z = s0.z + gz_ / gl * 18; } for (let k = 0; k <= n; k++) { const t = k / n; pathPts.push({ x: lerp(s0.x, s1.x, t) + Math.sin(t * Math.PI * 2) * 1.2, z: lerp(s0.z, s1.z, t) }); } }
  CLUB.path = pathPts; // (the cart path from the club's gate to the tee: kept clear of colliders; tests/solid_structures.js drives it)
  worldFlat.add(strip(pathPts, 3.6, 0x8d887a, .05), 0xffffff, { w: true }); worldFlat.add(strip(pathPts, 2.8, 0xbdb9ac, .08), 0xffffff, { w: true });

  // --- a putting green beside the clubhouse (tee side), laid on the ground: fringe, green, cup and flag. In world space so it follows the terrain; it stays when the model replaces the stand-in
  { const gx = -18.5, gz = -.5, rx = 4.6, rz = 3.3, N = lo ? 14 : 24;
    const blob = (rx_, rz_, hex, lift, wob) => { const P = [], Nn = [], C = [], I = [], col = new THREE.Color(hex).convertSRGBToLinear(), c0 = clubLocal(gx, gz); P.push(c0.x, heightAt(c0.x, c0.z) + lift, c0.z); Nn.push(0, 1, 0); C.push(col.r, col.g, col.b);
      for (let k = 0; k < N; k++) { const a = k / N * Math.PI * 2, r = 1 + wob * Math.sin(a * 3 + .6), w = clubLocal(gx + Math.cos(a) * rx_ * r, gz + Math.sin(a) * rz_ * r); P.push(w.x, heightAt(w.x, w.z) + lift, w.z); Nn.push(0, 1, 0); C.push(col.r, col.g, col.b); I.push(0, 1 + k, 1 + (k + 1) % N); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g; };
    worldFlat.add(blob(rx + .7, rz + .7, 0x4f8f3a, .04, .1), 0xffffff, { w: true }); worldFlat.add(blob(rx, rz, 0x78c04e, .07, .1), 0xffffff, { w: true });
    const cp = clubLocal(gx + 1.2, gz - .3), cy = heightAt(cp.x, cp.z); worldFlat.add(new THREE.CylinderGeometry(.22, .22, .02, 8), 0x1a1a1a, { w: true, x: cp.x, y: cy + .09, z: cp.z });
    worldFlat.add(new THREE.CylinderGeometry(.03, .03, 2.4, 5), 0xf4f4f4, { w: true, x: cp.x, y: cy + 1.3, z: cp.z }); worldFlat.add(new THREE.BoxGeometry(.7, .42, .03), 0xe8473a, { w: true, x: cp.x + .36, y: cy + 2.25, z: cp.z });
  }
  // the footprint, for the layout and for solid collision (yards, in the building's own frame: lx right, lz in front; a box is { lx0, lx1, lz0, lz1, h })
  CLUB.footprint = { rot: CLUB.rot, cx: CLUB.cx, cz: CLUB.cz, boxes: [{ name: 'hall', lx0: -11.6, lx1: 11.6, lz0: -5, lz1: 8.4, h: 12 }, { name: 'court', lx0: -11.6, lx1: 11.6, lz0: 8.7, lz1: 19.8, h: 1 }, { name: 'putting green', lx0: -24, lx1: -13, lz0: -4.5, lz1: 3.5, h: 0 }] };

  // --- meshes
  const tex = clubTextures(), g = new THREE.Group(); g.name = 'clubhouse';
  const mBody = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.board, roughness: .9, metalness: 0 }), mRoof = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex.shingle, roughness: .85, metalness: 0 });
  const mDet = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: 0 }), mFlat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const parts = [[body, mBody, true], [roof, mRoof, true], [det, mDet, false], [flat, mFlat, false]];
  for (const [b, m, cast] of parts) { const mesh = new THREE.Mesh(b.geometry(), m); mesh.castShadow = cast && !lo; mesh.receiveShadow = !lo && m !== mFlat; g.add(mesh); }
  const sg = clubLocal(sgx, sgz), signMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 1.72), new THREE.MeshStandardMaterial({ map: clubSignTex(), roughness: .8 }));
  signMesh.position.set(sg.x, pad + 2.15, sg.z); signMesh.rotation.y = CLUB.rot; signMesh.translateZ(.1); g.add(signMesh);
  const fp = clubLocal(fx, fzz), flagG = new THREE.PlaneGeometry(2.9, 1.8, lo ? 2 : 6, 2); const fpos = flagG.attributes.position;
  for (let i = 0; i < fpos.count; i++) { const u = (fpos.getX(i) + 1.45) / 2.9; fpos.setZ(i, Math.sin(u * 5.5) * .22 * u); fpos.setX(i, fpos.getX(i) + 1.45 + .07); } flagG.computeVertexNormals();
  const flagMesh = new THREE.Mesh(flagG, new THREE.MeshStandardMaterial({ map: clubFlagTex(), side: THREE.DoubleSide, roughness: .9 })); flagMesh.position.set(fp.x, pad + 10.2, fp.z); flagMesh.rotation.y = CLUB.rot + Math.PI * .1; g.add(flagMesh);
  parent.add(g); // (the merged parts are already in world space: the group stays at the origin)
  CLUB.group = g; CLUB.on = true; CLUB.meshes = g.children.length; CLUB.tris = g.children.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0);

  // --- colliders: a grid of circles under the building, the veranda and the patio (a cart can't drive onto the patio), then the carts, the flagpole and the sign posts
  const y0 = pad, S = []; const sol = (x, z, tr, h, cr) => S.push({ x, z, y: y0, tr, cr: cr || 0, h, solid: true, tint: 0 });
  for (let lz = -2.5; lz <= 18.6; lz += 3.9) for (let lx = -10.5; lx <= 10.6; lx += 3.5) { const w = clubLocal(lx, lz); sol(w.x, w.z, 3.0, 8, lz < 8 ? 3.0 : 0); }
  for (const c of cartRow) sol(c.x, c.z, .9, 2.4);
  { const w = clubLocal(fx, fzz); sol(w.x, w.z, .3, 11); const s1 = clubLocal(sgx - 2.6, sgz), s2 = clubLocal(sgx + 2.6, sgz); sol(s1.x, s1.z, .45, 3); sol(s2.x, s2.z, .45, 3); }
  CLUB.solids = S; for (const t of S) { t.boxed = true; trees.push(t); } // (the ball and the chase still use these circles; the cart is stopped by the exact boxes below)
  clubSolidBoxes(pad, hb, hd, vz0, vz1, cartRow, [sgx, sgz], [fx, fzz], lo);
  if (H.club === 'spot') CLUB.gate = clubLocal(-12.6, vz1 + 1.2 + 5.7); // (no door: the race has the outside only, and the interior is gone)
  else { const d = clubLocal(0, hd + .1), gt = clubLocal(-12.6, vz1 + 1.2 + 5.7); // the front door, for the clubhouse interior (#185): in the game's yaw convention; r is how near counts as "at the door" (the patio is solid, so it is measured from the lawn)
    window.CCG_CLUBHOUSE_DOOR = { x: d.x, z: d.z, yaw: Math.atan2(-Math.sin(CLUB.rot), -Math.cos(CLUB.rot)), r: 24 }; CLUB.gate = gt; }
  clubAttachModel(); // the modelled version replaces the stand-in as soon as it has loaded (it is fetched in the background, after the cart and Daisy)
  if (!CLUB_GLB.scene && !CLUB_GLB.requested) { const go = () => (typeof LOAD !== 'undefined' && !LOAD.ready && performance.now() - LOAD.t0 < 15000) ? setTimeout(go, 600) : clubEnsureModel(); setTimeout(go, 800); }
  return true;
}
function clubSolidBoxes(pad, hb, hd, vz0, vz1, cartRow, sgn, fl, lo) { // the cart is stopped by exact oriented boxes (solid.js): the building with its veranda and patio, the sign, the flagpole, the corner bushes, the planters and the parked carts
  const box = (lx, lz, hx, hz, y0, y1, name) => { const w = clubLocal(lx, lz); solidBox(w.x, w.z, hz, hx, CLUB.rot, { y0: pad + y0, y1: pad + y1, name }); };
  const circ = (lx, lz, r, y1, name) => { const w = clubLocal(lx, lz); solidCircle(w.x, w.z, r, { y0: pad - 3, y1: pad + y1, name }); };
  const fb = CLUB.footprint.boxes, x1 = fb[0].lx1, z0 = fb[0].lz0, z1 = fb[1].lz1; // the grand clubhouse's footprint (hall, veranda, court), as exposed in CLUB.footprint
  box(0, (z0 + z1) / 2, x1, (z1 - z0) / 2, -3, 11, 'clubhouse'); // walls, veranda (its posts and rails) and the court with its low wall: one solid block, the lawn and the path stay open
  box(sgn[0], sgn[1], 2.7, .2, -1, 3.4, 'club sign');
  circ(fl[0], fl[1], .45, 11, 'flagpole');
  for (const sx of [-1, 1]) circ(sx * 12.5, hd + 1.0, 1.1, 2, 'hedge'); // the big bush at each end of the facade
  if (!lo) for (const sx of [-1, 1]) box(sx * 2.9, vz1 + .9, .75, .35, -1, 1.7, 'planter');
  for (const c of cartRow) solidBox(c.x, c.z, 1.25, .78, CLUB.rot, { y0: pad - .5, y1: pad + 2.2, name: 'parked cart' });
}
/* The Blender-built clubhouse (models/clubhouse.glb.js, tools/build_clubhouse.py; metres, so scaled to yards): 'near_*' parts, 'hi_*' small detail (hidden in LOWQ), 'far_*' a very simple version for distance. */
const CLUB_GLB = { scene: null, requested: false, failed: false };
function clubEnsureModel() {
  if (CLUB_GLB.requested || CLUB_GLB.scene) return; CLUB_GLB.requested = true;
  try {
    if (!THREE.GLTFLoader) { CLUB_GLB.failed = true; return; }
    const sc = document.createElement('script'); sc.src = 'models/clubhouse.glb.js'; sc.onerror = () => { CLUB_GLB.failed = true; };
    sc.onload = () => {
      const b64 = (window.CCG_MODELS || {}).clubhouse; if (!b64) { CLUB_GLB.failed = true; return; }
      const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); delete window.CCG_MODELS.clubhouse;
      new THREE.GLTFLoader().parse(buf.buffer, '', gltf => { CLUB_GLB.scene = gltf.scene; clubAttachModel(); }, () => { CLUB_GLB.failed = true; });
    };
    document.head.appendChild(sc);
  } catch (e) { CLUB_GLB.failed = true; }
}
function clubAttachModel() {
  if (!CLUB.on || !CLUB.group || !CLUB_GLB.scene || CLUB.glb) return;
  try {
    const root = CLUB_GLB.scene, lod = { near: [], hi: [], far: [] }, lo = !!LOWQ;
    root.position.set(CLUB.cx, CLUB.pad, CLUB.cz); root.rotation.set(0, CLUB.rot, 0); root.scale.setScalar(1 / .9144); // metres -> yards
    root.traverse(o => { if (!o.isMesh) return; const k = o.name.split('_')[0]; if (!lod[k]) return; lod[k].push(o);
      o.castShadow = !lo && k === 'near' && /^near_(wall|roof|stone|wood)$/.test(o.name); o.receiveShadow = false; });
    root.visible = true; scene.add(root); root.updateMatrixWorld(true);
    CLUB.group.children.forEach((m, i) => { if (i !== 3) m.visible = false; }); // the stand-in's paving (the path) stays; its building, sign and flag go
    CLUB.glb = { root, lod }; CLUB.lod = '';
    const tri = ms => ms.reduce((n, m) => n + (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3, 0);
    CLUB.tris = tri(lod.near) + (lo ? 0 : tri(lod.hi)); CLUB.farTris = tri(lod.far); CLUB.meshes = lod.near.length + (lo ? 0 : lod.hi.length);
    const dn = root.getObjectByName('door'); if (dn) { const w = new V3(); dn.getWorldPosition(w); const d = window.CCG_CLUBHOUSE_DOOR; if (d) { d.x = w.x; d.z = w.z; } }
    clubUpdate();
  } catch (e) { console.warn('clubhouse model not used:', e && e.message); }
}
function clubUpdate() { // main.js, every frame: near / far versions by distance, small detail only when close and not on a phone
  const g = CLUB.glb; if (!g || !CLUB.on) return;
  const d = Math.hypot(cam.pos.x - CLUB.cx, cam.pos.z - CLUB.cz), k = d < 230 ? (d < 190 && !LOWQ ? 'full' : 'near') : 'far'; if (k === CLUB.lod) return; CLUB.lod = k;
  g.lod.near.forEach(m => { m.visible = k !== 'far'; }); g.lod.hi.forEach(m => { m.visible = k === 'full'; }); g.lod.far.forEach(m => { m.visible = k === 'far'; });
}
function clubWanted(i, opts = {}) { // holes with club: 'tee' or 'green' (data.js: the first tee of each nine and the last green of each nine, and the quick Warm-Ups); never Free Drive (it has its own open runway: tests/flight_regression.js drives 120 mph straight back from the start), the range, the island or the secret holes
  if (opts.hole && opts.hole.club === 'spot' && opts.hole.clubAt) { clubPlan(); return true; } // the Cart Race's hole (racedata.js) asks for the building at a fixed spot
  if (opts.range || opts.isle || opts.hole || G.volc || G.secret) return false;
  if (opts.drive || !H.club) return false; // (a hole opts in with club: 'tee' | 'green')
  clubPlan(); return true;
}
function clubDispose() { // loadHole disposes the geometries it finds in holeGroup; reset the bookkeeping (the model's own geometry is kept for the next hole: it hangs off the scene, not the hole)
  if (CLUB.glb) { scene.remove(CLUB.glb.root); CLUB.glb = null; } try { delete window.CCG_CLUBHOUSE_DOOR; } catch (e) {} CLUB.on = false; CLUB.group = null; CLUB.solids = []; CLUB.tris = 0; CLUB.meshes = 0;
}
const _clubTC = { key: '', dist: 40, h: 15 };
function clubTitleCam(ct) { // the title's slow sweep, moved round in front of the tee to look back at the clubhouse; it is framed in the roomiest gap beside (or above) the menu panel. False when there is none on this hole
  if (!CLUB.on || !CLUB.group) return false;
  const vw = innerWidth, vh = innerHeight, el = document.querySelector('#title .tmain'), r = el ? el.getBoundingClientRect() : { left: vw * .3, right: vw * .7, top: vh * .2, bottom: vh * .8 };
  const regs = [[0, r.left, 0, vh, 1], [r.right, vw, 0, vh, 1], [0, vw, 0, Math.max(0, r.top - 4), 1.15], [0, vw, Math.min(vh, r.bottom + 4), vh, .9]]; // x0, x1, y0, y1, taste
  let best = null, bs = -1; for (const g of regs) { const sc = Math.min((g[1] - g[0]) / 24, (g[3] - g[2]) / 11) * g[4]; if (sc > bs) { bs = sc; best = g; } }
  const side = regs.indexOf(best), [x0, x1, y0, y1] = best, rh = Math.max(40, y1 - y0), lim = side < 2 ? Math.max(40, x1 - x0) * 1.05 : vw * .92, tv = Math.tan(camera.fov * Math.PI / 360), th = tv * (vw / vh);
  const tc = clubLocal(0, 6), tx = tc.x, tz = tc.z, ty = CLUB.pad + 3.5, pts = [[-16, 0, 4], [-16, 3, 9], [13, 0, 21], [-13, 0, 21], [12, 11, -5], [-12, 11, -5], [13, 0, -5], [-13, 0, -5]].map(([a, b, c]) => { const w = clubLocal(a, c); return [w.x, CLUB.pad + b, w.z]; }), tw = clubLocal(0, 0), ptsT = pts.concat([[tw.x, CLUB.pad + 18, tw.z]]); // (ptsT adds the clock tower: used when the gap is roomy enough to show it whole)
  const view = (dist, phi, nx, ny, hh, PTS = pts) => { // camera `dist` yd in front of the building at angle phi; aimed so the building's middle lands on screen point (nx, ny); returns the pose and the box the building covers (px)
    const px = tx + Math.sin(phi) * dist, pz = tz + Math.cos(phi) * dist, py = Math.max(heightAt(px, pz), CLUB.pad) + hh, dx = tx - px, dz = tz - pz, hz = Math.hypot(dx, dz);
    let yaw = yawTo(dx, dz) + Math.atan(nx * th), pitch = Math.atan2(ty - py, hz) - Math.atan(ny * tv), box;
    for (let pass = 0; pass < 7; pass++) { // (a wide lens stretches things at the edge of the picture: aim again from where the box really falls)
      const sy = Math.sin(yaw), cyw = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch), f = [-sy * cp, sp, -cyw * cp], rt = [cyw, 0, -sy], up = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]];
      let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
      for (const [x, y, z] of PTS) { const d = [x - px, y - py, z - pz], dep = d[0] * f[0] + d[1] * f[1] + d[2] * f[2]; if (dep < .5) return null; const u = (d[0] * rt[0] + d[2] * rt[2]) / dep / th, v = (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / dep / tv; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); }
      box = { w: (a1 - a0) / 2 * vw, h: (b1 - b0) / 2 * vh };
      if (pass < 6) { yaw -= Math.atan(((a0 + a1) / 2 - nx) * th) * .8; pitch += Math.atan(((b0 + b1) / 2 - ny) * tv) * .8; }
    }
    return { px, py, pz, yaw, pitch, box };
  };
  // (beside the panel the building may slide a little under its edge, but it stays whole on the screen: its outer edge sits 2% in from the screen's)
  const cxp = side === 0 ? lim / 2 + vw * .02 : side === 1 ? vw - lim / 2 - vw * .02 : vw / 2, nx = cxp / vw * 2 - 1, ny = 1 - ((y0 + y1) / 2) / vh * 2, key = [vw, vh, Math.round(x0), Math.round(x1), Math.round(y0), Math.round(y1)].join();
  if (_clubTC.key !== key) { // find the nearest distance at which the whole building fits its gap
    // how high: Daisy's parked cart (entrance.js) is fitted to the strip beside or under the menu by where the screen's lower edge meets the ground, so keep that
    // ground as far from the lens as it was under the old title camera (about 24 yd along the ray): a pitched-down phone view needs a higher vantage
    let hh = 12; for (; hh < 46; hh += 2) { const v = view(50, .2, nx, ny, hh); if (v && hh / Math.sin(clamp(camera.fov * Math.PI / 360 - v.pitch, .2, 1.5)) >= 24) break; }
    const tall = rh >= 150; let d = 26; for (; d < (tall ? 170 : 90); d += 2) { const v = view(d, .2, nx, ny, hh, tall ? ptsT : pts); if (v && v.box.w <= lim && v.box.h <= (tall ? .9 : .8) * rh) break; } _clubTC.key = key; _clubTC.dist = d; _clubTC.h = hh; _clubTC.tall = tall;
  }
  const v = view(_clubTC.dist, .2 + Math.sin(ct * .05) * .14, nx, ny, _clubTC.h, _clubTC.tall ? ptsT : pts); if (!v) return false;
  cam.pos.set(v.px, v.py, v.pz); cam.yaw = v.yaw; cam.pitch = v.pitch; cam.roll = 0;
  return true;
}
