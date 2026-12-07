'use strict';
// Endless world: terrain streamed in chunks around the viewer.

/* ---------------- Endless world: terrain streamed in chunks around the viewer ----------------
   Outside the hand-made course (H.b) the land goes on for ever. Three levels of square tiles surround the viewer:
   128 yd tiles (4 yd cells, with trees), 512 yd tiles (16 yd cells, grove silhouettes) and 2048 yd tiles (64 yd cells).
   A coarser level is cut away (shader discard) wherever the finer level is complete, tiles have skirts against cracks,
   and heights come from heightAt(), so chunks, cart physics and the course mesh always agree. */
const WLV = [{ size: 128, cells: 32, R: LOWQ ? 2 : 3 }, { size: 512, cells: 32, R: LOWQ ? 2 : 3 }, { size: 2048, cells: 32, R: 2 }];
const W = { group: new THREE.Group(), maps: [new Map(), new Map(), new Map()], ready: [null, null, null], mats: [], treeMats: [], built: 0 };
scene.add(W.group);
let worldMinWave = 0; // octaves with a shorter wavelength than this are left out (coarse tiles), 0 = all (physics, L0)
function endlessLand(x, z) { // height of the country outside the course; 0 on its boundary, rising smoothly away from it
  const b = H.b, dx = Math.max(b.minX - x, 0, x - b.maxX), dz = Math.max(b.minZ - z, 0, z - b.maxZ), q = Math.hypot(dx, dz);
  const ramp = sstep(0, 90, q); if (ramp <= 0) return 0;
  const mw = worldMinWave;
  let v = H.coastal ? Math.max(0, H.seaY + 3.2) : 0; // inland never dips under the sea
  if (mw <= 700) { let hl = Math.pow(Math.max(0, vnoise(x / 640 + 13.7, z / 640 - 5.2) + .12), 1.4) * 70 * sstep(150, 800, q); if (H.coastal) hl *= sstep(30, 220, coastX(z) - x); v += hl; }
  if (mw <= 190) v += (vnoise(x / 190 + 2.1, z / 190 + 7.7) * .5 + .5) * 7;
  if (mw <= 70) v += (vnoise(x / 70 - 4.6, z / 70 + 1.9) * .5 + .5) * 1.6;
  if (mw <= 26) v += (vnoise(x / 26 + 9.2, z / 26 - 3.3) * .5 + .5) * .5;
  return v * ramp;
}
const srgbLin = h => { const c = new THREE.Color(h).convertSRGBToLinear(); return [c.r, c.g, c.b]; };
const WC = { rough: srgbLin(0x3e5c25), lush: srgbLin(0x4f7230), dry: srgbLin(0x8a8247), gold: srgbLin(0xa89c5c), dark: srgbLin(0x2b4620), rock: srgbLin(0x6b6355), burnt: srgbLin(0x6f7a3a), sand: srgbLin(0xd3c39a), wet: srgbLin(0xb9a67c), shallow: srgbLin(0x7f9f93), mid: srgbLin(0x3f6a6e), deep: srgbLin(0x1f3a44), cliff: srgbLin(0x6e6556) };
const wmix = (a, b, t, o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
const groveAt = (x, z) => sstep(.05, .45, vnoise(x / 260 + 31.1, z / 260 + 7.9));
const wTmp = [0, 0, 0];
function worldColor(x, z, h, slope, fine, out) {
  if (H.isle) return isleColor(x, z, h, slope, fine, out);
  const b = H.b, q = Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
  const dry = clamp(sstep(-.25, .55, vnoise(x / 300 + 4.4, z / 300 - 2.2)) * .7 + sstep(6, 45, h) * .4, 0, 1);
  wmix(WC.lush, WC.dry, dry, out); if (dry > .6) wmix(out, WC.gold, (dry - .6) * 1.2, out);
  const g = groveAt(x, z); if (g > 0) wmix(out, WC.dark, g * .5, out);
  wmix(WC.rough, out, sstep(0, 180, q), out);
  if (slope > .12) wmix(out, WC.rock, sstep(.12, .45, slope) * .7, out);
  if (H.coastal) {
    const d0 = coastX(z) - x, d = d0 + (H.beach ? (vnoise(x / 11 + 3.3, z / 11) * 5 + vnoise(x / 3.7, z / 3.7 + 8) * 1.6) * sstep(2, 14, d0) : 0); // a ragged sand-to-grass edge wmix(out, WC.burnt, (1 - sstep(10, 45, d)) * .55, out);
    if (H.beach) {
      if (d < 24) { wmix(out, WC.sand, sstep(24, 15, d), out); wmix(out, WC.wet, sstep(5, 1, d), out); wmix(out, WC.shallow, sstep(0, -4, d), out); wmix(out, WC.mid, sstep(-8, -14, d), out); wmix(out, WC.deep, sstep(-22, -30, d), out); }
    } else if (d < 8) { wmix(out, WC.cliff, sstep(8, 3, d), out); wmix(out, WC.deep, sstep(0, -6, d), out); }
  }
  let v = 1; if (fine) v += vnoise(x / 9, z / 9) * .07 + vnoise(x / 3.1 + 1, z / 3.1) * .05;
  out[0] *= v; out[1] *= v; out[2] *= v; return out;
}
// simple low-poly trees, merged per chunk. Templates: [positions, normals, colours] as flat arrays
const WTREE = (() => {
  const make = parts => {
    const P = [], N = [], C = [];
    for (const { geo, col, s, o, smooth } of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, top = Math.max(...Array.from({ length: p.count }, (_, k) => p.getY(k) * s[1] + o[1]), 1);
      for (let k = 0; k < p.count; k++) {
        const px = p.getX(k) * s[0], py = p.getY(k) * s[1], pz = p.getZ(k) * s[2]; P.push(px + o[0], py + o[1], pz + o[2]);
        let nx = n.getX(k), ny = n.getY(k), nz = n.getZ(k); if (smooth) { nx = px; ny = py; nz = pz; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; }
        N.push(nx, ny, nz); const sh = col.shade ? .55 + .45 * clamp((py + o[1]) / top, 0, 1) : 1; C.push(col.c[0] * sh, col.c[1] * sh, col.c[2] * sh);
      }
    }
    return { P, N, C };
  };
  const bark = { c: srgbLin(0x4a3a2a) }, leaf = { c: srgbLin(0x3d5d26), shade: 1 }, pineC = { c: srgbLin(0x2a4a2a), shade: 1 };
  const ico = () => new THREE.IcosahedronGeometry(1, 0), trunk = () => new THREE.CylinderGeometry(.25, .42, 1, 5, 1);
  return [
    make([{ geo: trunk(), col: bark, s: [1, 4.5, 1], o: [0, 2.25, 0] }, { geo: ico(), col: leaf, s: [3.3, 2.9, 3.3], o: [0, 6.6, 0], smooth: 1 }, { geo: ico(), col: leaf, s: [2.4, 2.1, 2.4], o: [1.9, 5.6, .6], smooth: 1 }, { geo: ico(), col: leaf, s: [2.5, 2.2, 2.5], o: [-1.7, 5.8, -1], smooth: 1 }]),
    make([{ geo: trunk(), col: bark, s: [.8, 3.4, .8], o: [0, 1.7, 0] }, { geo: new THREE.ConeGeometry(2.7, 5, 7, 1), col: pineC, s: [1, 1, 1], o: [0, 4.9, 0] }, { geo: new THREE.ConeGeometry(2.1, 4.6, 7, 1), col: pineC, s: [1, 1, 1], o: [0, 7.5, 0] }, { geo: new THREE.ConeGeometry(1.4, 4.2, 7, 1), col: pineC, s: [1, 1, 1], o: [0, 10, 0] }])
  ];
})();
const WTREE_H = [10, 12.5];
function worldMaterials() {
  for (let L = 0; L < 3; L++) {
    const hole = new THREE.Vector4(1e9, 1e9, -1e9, -1e9);
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, side: THREE.DoubleSide, polygonOffset: L > 0, polygonOffsetFactor: L * 2, polygonOffsetUnits: L * 2 });
    m.onBeforeCompile = sh => {
      sh.uniforms.uSea = oceanU.uSea; sh.uniforms.uTime = oceanU.uTime; sh.uniforms.uHole = { value: hole }; sh.uniforms.detailMap = { value: grassDetailTex }; sh.uniforms.macroMap = { value: grassMacroTex };
      sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = 'uniform vec4 uHole;\nuniform float uSea, uTime;\nuniform sampler2D detailMap;\nuniform sampler2D macroMap;\nvarying vec3 vWP;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  if (vWP.x > uHole.x && vWP.z > uHole.y && vWP.x < uHole.z && vWP.z < uHole.w) discard;
  float fdet = 1.0 - smoothstep(50.0, 220.0, length(vWP.xz - cameraPosition.xz));
  { float mc = texture2D(macroMap, vWP.xz / 61.0).r * .55 + texture2D(macroMap, vWP.xz / 19.7 + .21).r * .45; diffuseColor.rgb *= mix(vec3(.84, .98, .88), vec3(1.16, 1.03, .7), smoothstep(.38, .72, mc)); } // blotchy damp and dry patches, no visible tiling
  { float wy = vWP.y - uSea; float wl = .45 + .3 * sin(uTime * .85 + vWP.z * .045 + vWP.x * .02); float wet = (1.0 - smoothstep(0.0, wl, wy)) * smoothstep(-2.5, -.2, wy) * .45 + (1.0 - smoothstep(wl, wl + 1.2, wy)) * smoothstep(-.2, .3, wy) * .12; diffuseColor.rgb *= 1.0 - wet; } // damp sand at the waterline, wetter where the swash reaches
  if (fdet > .01) { float dtl = texture2D(detailMap, vWP.xz / 1.3).r * .6 + texture2D(detailMap, vWP.xz / 9.5).r * .4; diffuseColor.rgb *= mix(1.0, .5 + dtl * 1.05, fdet); }`);
    };
    m.userData.hole = hole; W.mats.push(m);
    if (L < 2) { // trees: L0 dissolves out and L1 dissolves in (screen-door) between 260 and 370 yd
      const tm = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
      tm.onBeforeCompile = sh => {
        sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = 'varying vec3 vWP;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
  float tk = smoothstep(260.0, 370.0, length(vWP.xz - cameraPosition.xz)); float tn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  if (${L === 0 ? 'tk > .985 || tn < tk' : 'tk < .015 || tn > tk'}) discard;`);
      };
      W.treeMats.push(tm);
    }
  }
}
worldMaterials();
function worldTrees(L, i, j, x0, z0, size) {
  const r = rng((((i * 73856093) ^ (j * 19349663) ^ (L * 83492791) ^ (H.seed * 2654435761)) >>> 0) || 7), sp = L === 0 ? 14 : 36, cnt = Math.round(size / sp), b = H.b;
  const P = [], N = [], C = [], list = []; const sinks = L === 0 ? 0 : .6;
  for (let gz = 0; gz < cnt; gz++) for (let gx = 0; gx < cnt; gx++) {
    const x = x0 + (gx + r()) * sp, z = z0 + (gz + r()) * sp, pr = r(), kind = r() < .3 ? 1 : 0, s0 = .8 + r() * .7, tint = .85 + r() * .3, yaw = r() * 6.283;
    if (Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ)) < 160) continue;
    if (H.coastal && coastX(z) - x < 55) continue;
    const gv = groveAt(x, z), p = L === 0 ? .035 + gv * .7 : (gv > .35 ? gv * .8 : 0); if (pr > p) continue;
    const y = heightAt(x, z) - sinks; if (H.coastal && y < H.seaY + 1.5) continue;
    const s = s0 * (L === 0 ? 1 : 2.3), T = WTREE[kind], cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let k = 0; k < T.P.length; k += 3) {
      const lx = T.P[k] * s, lz = T.P[k + 2] * s; P.push(x + lx * cy + lz * sy, y + T.P[k + 1] * s, z - lx * sy + lz * cy);
      const nx = T.N[k], nz = T.N[k + 2]; N.push(nx * cy + nz * sy, T.N[k + 1], -nx * sy + nz * cy); C.push(T.C[k] * tint, T.C[k + 1] * tint, T.C[k + 2] * tint);
    }
    if (L === 0) list.push([x, z, y, .5 * s, WTREE_H[kind] * s]);
  }
  if (!P.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3));
  const m = new THREE.Mesh(g, W.treeMats[L]); m.castShadow = false; m.receiveShadow = false; m.userData.list = list; return m;
}
function worldBuildChunk(L, i, j) {
  const lv = WLV[L], n = lv.cells, size = lv.size, cell = size / n, x0 = i * size, z0 = j * size, b = H.b, ck = { meshes: [], trees: null };
  if (L === 0 && x0 >= b.minX + 10 && x0 + size <= b.maxX - 10 && z0 >= b.minZ + 10 && z0 + size <= b.maxZ - 10) return ck; // wholly under the course mesh
  const prevMW = worldMinWave; worldMinWave = cell * 5;
  const m = n + 3, hs = new Float32Array(m * m);
  for (let bb = 0; bb < m; bb++) for (let a = 0; a < m; a++) {
    let h = heightAt(x0 + (a - 1) * cell, z0 + (bb - 1) * cell);
    if (L > 0 && H.coastal && h < H.seaY - 1.2) h = H.seaY - 30; // far seabed: well below the ocean plane (depth precision)
    hs[bb * m + a] = h;
  }
  const w = n + 1, nv = w * w, P = new Float32Array((nv + 4 * w) * 3), Nn = new Float32Array((nv + 4 * w) * 3), C = new Float32Array((nv + 4 * w) * 3), inside = new Uint8Array(nv), col = [0, 0, 0];
  const drop = L > 0 ? cell * .04 : 0;
  for (let bb = 0; bb <= n; bb++) for (let a = 0; a <= n; a++) {
    const k = bb * w + a, x = x0 + a * cell, z = z0 + bb * cell, h = hs[(bb + 1) * m + a + 1];
    const nx = (hs[(bb + 1) * m + a] - hs[(bb + 1) * m + a + 2]) / (2 * cell), nz = (hs[bb * m + a + 1] - hs[(bb + 2) * m + a + 1]) / (2 * cell), il = 1 / Math.hypot(nx, 1, nz);
    const ins = x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ; inside[k] = ins ? 1 : 0;
    P[k * 3] = x; P[k * 3 + 1] = h - (ins ? .3 : 0) - drop; P[k * 3 + 2] = z; Nn[k * 3] = nx * il; Nn[k * 3 + 1] = il; Nn[k * 3 + 2] = nz * il;
    worldColor(x, z, h, 1 - il, L === 0, col); C[k * 3] = col[0]; C[k * 3 + 1] = col[1]; C[k * 3 + 2] = col[2];
  }
  const depth = Math.max(2, cell * .7), skirt = (s, t, k) => { const q = nv + s * w + t; for (let c = 0; c < 3; c++) { P[q * 3 + c] = P[k * 3 + c]; Nn[q * 3 + c] = Nn[k * 3 + c]; C[q * 3 + c] = C[k * 3 + c]; } P[q * 3 + 1] -= depth; return q; };
  const idx = [];
  for (let bb = 0; bb < n; bb++) for (let a = 0; a < n; a++) {
    const v00 = bb * w + a, v10 = v00 + 1, v01 = v00 + w, v11 = v01 + 1;
    if (inside[v00] && inside[v10] && inside[v01] && inside[v11]) continue;
    idx.push(v00, v01, v10, v10, v01, v11);
  }
  const sk = [[0, i2 => i2], [1, i2 => n * w + i2], [2, i2 => i2 * w], [3, i2 => i2 * w + n]];
  for (const [s, topIdx] of sk) for (let t = 0; t < n; t++) {
    const t0 = topIdx(t), t1 = topIdx(t + 1), b0 = skirt(s, t, t0), b1 = skirt(s, t + 1, t1); idx.push(t0, t1, b0, t1, b1, b0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
  const mesh = new THREE.Mesh(g, W.mats[L]); mesh.receiveShadow = true; ck.meshes.push(mesh);
  if (L < 2) { const tr = worldTrees(L, i, j, x0, z0, size); if (tr) { ck.meshes.push(tr); ck.trees = tr.userData.list; } }
  worldMinWave = prevMW;
  for (const me of ck.meshes) W.group.add(me);
  W.built++; return ck;
}
function worldDisposeChunk(ck) { for (const me of ck.meshes) { W.group.remove(me); me.geometry.dispose(); } }
function worldReset() {
  for (const mp of W.maps) { for (const ck of mp.values()) worldDisposeChunk(ck); mp.clear(); }
  W.ready = [null, null, null]; W.mats.forEach(m => m.userData.hole.set(1e9, 1e9, -1e9, -1e9));
}
function worldUpdate(p, budgetMs) { // keep the tiles around p; builds at most budgetMs worth of chunks per call
  if (!H) return;
  const t0 = performance.now(), cs = 37.5; ocean.position.x = Math.round(p.x / cs) * cs; ocean.position.z = Math.round(p.z / cs) * cs;
  const missing = [];
  for (let L = 0; L < 3; L++) {
    const { size, R } = WLV[L], mp = W.maps[L], ci = Math.floor(p.x / size), cj = Math.floor(p.z / size);
    for (const [key, ck] of mp) { const [ki, kj] = key.split(',').map(Number); if (Math.max(Math.abs(ki - ci), Math.abs(kj - cj)) > R + 1) { worldDisposeChunk(ck); mp.delete(key); } }
    let all = true;
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      const i = ci + di, j = cj + dj;
      if (!mp.has(i + ',' + j)) { all = false; const cd = Math.max(Math.abs(di), Math.abs(dj)); missing.push({ L, i, j, pri: (L === 0 && cd <= 1 ? 0 : L === 2 ? 1 : L === 1 ? 2 : 3) * 1e4 + Math.hypot((i + .5) * size - p.x, (j + .5) * size - p.z) / size * 100 }); }
    }
    const win = { i0: ci - R, i1: ci + R, j0: cj - R, j1: cj + R }, old = W.ready[L];
    if (all) W.ready[L] = win; else if (old) { const r = { i0: Math.max(old.i0, win.i0), i1: Math.min(old.i1, win.i1), j0: Math.max(old.j0, win.j0), j1: Math.min(old.j1, win.j1) }; W.ready[L] = r.i0 <= r.i1 && r.j0 <= r.j1 ? r : null; }
  }
  missing.sort((a, b) => a.pri - b.pri);
  for (const mi of missing) {
    W.maps[mi.L].set(mi.i + ',' + mi.j, worldBuildChunk(mi.L, mi.i, mi.j));
    if (performance.now() - t0 > budgetMs) break;
  }
  for (let L = 1; L < 3; L++) { // coarser tiles are cut away wherever the finer level is complete
    const rd = W.ready[L - 1], s = WLV[L - 1].size, hole = W.mats[L].userData.hole;
    if (rd) hole.set(rd.i0 * s, rd.j0 * s, (rd.i1 + 1) * s, (rd.j1 + 1) * s); else hole.set(1e9, 1e9, -1e9, -1e9);
  }
}
function worldTreeCollide() { // cart against the instanced trees of the endless country
  const lv = WLV[0], ci = Math.floor(cart.pos.x / lv.size), cj = Math.floor(cart.pos.z / lv.size);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const ck = W.maps[0].get((ci + di) + ',' + (cj + dj)); if (!ck || !ck.trees) continue;
    for (const [tx, tz, ty, tr, th] of ck.trees) {
      const dx = cart.pos.x - tx, dz = cart.pos.z - tz, d = Math.hypot(dx, dz), min = tr + 1.15;
      if (d < min && cart.pos.y - ty < th * .5) {
        cart.pos.x = tx + dx / d * min; cart.pos.z = tz + dz / d * min;
        driveTreeHit();
      }
    }
  }
}
function farSurf(x, z) { if (H.isle) return heightAt(x, z) < H.seaY ? 'water' : 'rough'; return H.coastal && coastX(z) - x < -2 ? 'water' : 'rough'; } // free drive beyond the hand-made course
