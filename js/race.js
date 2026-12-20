'use strict';
// Cart Race (title: "Cart Race"): you against Paul and Flo round Paper Clip Park, two laps, with bumper carts.
// Loads after racedata.js and racephys.js. The driving, the bumps and the tip-overs are all cannon-es (js/racephys.js); this file is the course, the rivals' driving (AI), the
// camera, the HUD and the flow (3-2-1, laps, positions, finish). G.state is 'race' while it runs; everything else about the game is left alone.

const RACE = {
  on: false, phase: 'off', t: 0, count: 0, carts: [], me: null, path: null, props: null, paused: false, fam: false, auto: false, laps: RACE_CFG.laps, cps: RACE_CFG.cps,
  banter: { until: 0, who: '', text: '', last: 0, cool: {} }, results: null, saved: {}, hudT: 0, fps: { n: 0, t: 0, v: 0 }, camMode: 'chase', shake: 0, stats: { bumps: 0, tips: 0, playerTips: 0 },
};
const RACE_VIS_OFF = .74;           // the chassis origin (centre of mass) sits this far above the ground when the cart rests on its wheels: the model's origin is on the ground
const raceEl = id => document.getElementById(id);
const RACE_STATION = /^(bottle|candy|chip|cigar|cooler|cup_stack|garnish|ice|lighter|six_pack|snack|sign_|gps)/i;

/* ---------------- The route: waypoints -> a smooth closed racing line, sampled every 2 m ---------------- */
function raceBuildPath() {
  const W = RACE_ROUTE, n = W.length, pts = [];
  for (let i = 0; i < n; i++) { // closed Catmull-Rom
    const p0 = W[(i + n - 1) % n], p1 = W[i], p2 = W[(i + 1) % n], p3 = W[(i + 2) % n], L = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), m = Math.max(2, Math.ceil(L / 2));
    for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t, f = (a, b, c, d) => .5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3); pts.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); }
  }
  // resample evenly (2 m) and rotate so that index 0 is the start line
  let tot = 0; const cum = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; tot += Math.hypot(b[0] - a[0], b[1] - a[1]); cum.push(tot); }
  const N = Math.round(tot / 2), X = [], Z = [];
  for (let i = 0, j = 0; i < N; i++) { const s = i * tot / N; while (cum[j + 1] < s) j++; const a = pts[j], b = pts[(j + 1) % pts.length], u = (s - cum[j]) / (cum[j + 1] - cum[j] || 1); X.push(a[0] + (b[0] - a[0]) * u); Z.push(a[1] + (b[1] - a[1]) * u); }
  let i0 = 0, best = 1e9; for (let i = 0; i < N; i++) { const d = Math.hypot(X[i], Z[i] - RACE_START_Z); if (d < best) { best = d; i0 = i; } }
  const x = [], z = []; for (let i = 0; i < N; i++) { x.push(X[(i + i0) % N]); z.push(Z[(i + i0) % N]); }
  const ds = tot / N, s = x.map((_, i) => i * ds), tx = [], tz = [], kap = [];
  for (let i = 0; i < N; i++) { const a = (i + N - 1) % N, b = (i + 1) % N, dx = x[b] - x[a], dz = z[b] - z[a], L = Math.hypot(dx, dz) || 1; tx.push(dx / L); tz.push(dz / L); }
  for (let i = 0; i < N; i++) { const a = (i + N - 3) % N, b = (i + 3) % N, c = tx[a] * tz[b] - tz[a] * tx[b], d = tx[a] * tx[b] + tz[a] * tz[b]; kap.push(Math.atan2(c, d) / (6 * ds)); } // signed curvature (1/m), + = turning left
  const ks = kap.map((_, i) => { let m = 0; for (let k = -3; k <= 3; k++) m += kap[(i + k + N) % N]; return m / 7; });
  return { n: N, x, z, s, ds, len: tot, tx, tz, kap: ks };
}
const rpIdxDist = (P, a, b) => { const d = b - a; return d > P.n / 2 ? d - P.n : d < -P.n / 2 ? d + P.n : d; }; // signed index distance on the loop

/* ---------------- Characters: Paul and Flo in their carts ---------------- */
function raceLoadFigModel(f) { // a second copy of the character model (the base64 is freed after its first parse, so the file is fetched again; the browser has it cached)
  if (f.loading || !THREE.GLTFLoader) return; f.loading = true;
  const key = f.cfg.GLB_URL.replace(/^.*\//, '').replace(/\.glb$/, ''), s = document.createElement('script'); s.src = f.cfg.GLB_URL + '.js';
  s.onload = () => {
    const b64 = (window.CCG_MODELS || {})[key]; if (!b64) return; const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); delete window.CCG_MODELS[key];
    new THREE.GLTFLoader().parse(buf.buffer, '', gltf => { try { glbAttach(f.fig, f.cfg, gltf.scene); raceRecolour(gltf.scene, f.id); f.ready = true; } catch (e) { console.warn('race figure model not used:', e && e.message); } }, () => {});
  };
  document.head.appendChild(s);
}
function raceRecolour(root, id) { if (id === 'flo' && typeof siRecolour === 'function') siRecolour(root, 'flo', true); } // Flo keeps the look she already has (js/isleplay.js): her teal hibiscus top, orange skirt, red hair. Paul keeps his own clothes.
function raceMakeFig(r) {
  const isPaul = r.id === 'paul', fig = isPaul ? makeGuy() : makeGirl(); fig.visible = false; fig.userData.standing = false;
  if (!isPaul && typeof siHairFlower === 'function') fig.userData.head.add(siHairFlower()); // her hibiscus, as everywhere else she appears
  const cfg = Object.assign({}, isPaul ? PAUL : DAISY, { glb: null, modelRequested: false, std: null });
  const f = { id: r.id, fig, cfg, ready: false, loading: false }; raceLoadFigModel(f); return f;
}
function raceCartVisual(color) { // a lookalike of Daisy's cart without her drinks station, in the racer's colour (the Blender model when it has loaded, a plain stand-in otherwise)
  const g = new THREE.Group(), wheels = [], root = CART_GLB.root;
  if (root) {
    const c = root.clone(true), hide = /^(bottle|candy|chip|cigar|cooler|cup_stack|garnish|ice|lighter|six_pack|snack|sign_|gps)/i, mats = new Map();
    c.traverse(o => {
      if (hide.test(o.name)) o.visible = false;
      if (o.isMesh && o.material) { const nm = o.material.name; if (/paint_cream|vinyl_cream/.test(nm)) { if (!mats.has(nm)) { const m = o.material.clone(); m.color.setHex(color).convertSRGBToLinear(); if (/vinyl/.test(nm)) m.color.multiplyScalar(.75); mats.set(nm, m); } o.material = mats.get(nm); } }
    });
    ['wheel_fr', 'wheel_fl', 'wheel_rr', 'wheel_rl'].forEach(n => { const w = c.getObjectByName(n); if (w) { w.rotation.order = 'YXZ'; wheels.push(w); } });
    g.add(c);
  } else { // plain stand-in
    const paint = M(new THREE.Color(color).convertSRGBToLinear(), { roughness: .4 }), dark = M(0x222222, { roughness: .8 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, .5, 2.5), paint); body.position.y = .55; g.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.3, .07, 1.7), paint); roof.position.set(0, 1.92, -.1); g.add(roof);
    for (const [x, z] of [[-.58, .6], [.58, .6], [-.58, -.65], [.58, -.65]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 1.3, 6), dark); p.position.set(x, 1.25, z); g.add(p); }
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.1, .2, .5), M(0xa77b52, { roughness: .6 })); seat.position.set(0, CARTSEAT.top - .1, -.12); g.add(seat);
    for (const [x, z] of [[-.66, .9], [.66, .9], [-.66, -.9], [.66, -.9]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .22, 14), dark); w.rotation.z = Math.PI / 2; const wg = new THREE.Group(); wg.rotation.order = 'YXZ'; wg.position.set(x, .3, z); wg.add(w); g.add(wg); wheels.push(wg); }
  }
  g.rotation.order = 'YXZ'; g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
  return { group: g, wheels };
}

/* ---------------- Setting up and tearing down ---------------- */
function raceRegistryColliders() { // worker 55's shared registry of fixed structures, if the game has one (names tried in turn); each entry is {type:'cyl'|'box', x, z, y, r|hx hy hz, h, yaw}. Nothing here yet on main: RACE.addColliders(list) feeds a list in later
  const reg = (typeof SOLIDS !== 'undefined' && SOLIDS) || (typeof COLLIDERS !== 'undefined' && COLLIDERS) || window.CCG_SOLIDS || window.SOLID_REGISTRY;
  const list = reg && (typeof reg.list === 'function' ? reg.list() : Array.isArray(reg) ? reg : reg.items);
  return Array.isArray(list) ? raceNormColliders(list) : [];
}
function raceSolidColliders() { // js/solid.js (worker 55's shared registry): SOLID.all holds circles (k 0: x, z, r) and boxes (k 1: x, z, hu, hv, sa, ca) with absolute y0 / y1
  if (typeof SOLID === 'undefined' || !SOLID || !Array.isArray(SOLID.all)) return [];
  return SOLID.all.map(c => { const y0 = c.y0 > -1e8 ? c.y0 : heightAt(c.x, c.z) - .2, y1 = c.y1 < 1e8 ? c.y1 : y0 + 4, h = Math.min(8, Math.max(.4, y1 - y0));
    return c.k === 1 ? { type: 'box', x: c.x, z: c.z, y: y0, hx: c.hv, hy: h / 2, hz: c.hu, yaw: Math.atan2(c.sa, c.ca), kind: 'structure' } : { type: 'cyl', x: c.x, z: c.z, y: y0, r: c.r, h, kind: 'structure' }; });
}
function raceNormColliders(list) { // accept {kind|type: 'cyl'|'circle'|'box'|'rect', x, z, r | w/d/hx/hz, y, h}
  const out = []; for (const o of list) { if (!o || !isFinite(o.x) || !isFinite(o.z)) continue; const y = o.y != null ? o.y : heightAt(o.x, o.z), ty = o.type || o.kind;
    if (/box|rect/.test(ty)) out.push({ type: 'box', x: o.x, z: o.z, y, hx: o.hx || (o.w || 2) / 2, hy: o.hy || (o.h || 2) / 2, hz: o.hz || (o.d || 2) / 2, yaw: o.yaw || o.rot || 0, kind: 'structure' });
    else out.push({ type: 'cyl', x: o.x, z: o.z, y, r: o.r || .6, h: o.h || 3, kind: 'structure' }); } return out;
}
RACE.addColliders = list => rpAddColliders(raceNormColliders(list)); // the adapter for the shared collider registry

function raceBuildWorld() {
  rpInit(); const P = RACE.path;
  const x0 = Math.min(...P.x) - 70, x1 = Math.max(...P.x) + 70, z0 = Math.min(...P.z) - 70, z1 = Math.max(...P.z) + 70, es = 2.5, nx = Math.ceil((x1 - x0) / es), nz = Math.ceil((z1 - z0) / es);
  rpGround(heightAt, x0, z0, nx, nz, es); RACE.bounds = { x0, z0, x1: x0 + nx * es, z1: z0 + nz * es };
  const B = RACE.bounds, wall = (x, z, hx, hz) => rpAddStatic({ type: 'box', x, z, y: -20, hx, hy: 30, hz, kind: 'wall' }); // an invisible fence round the edge of the ground
  wall((B.x0 + B.x1) / 2, B.z0, (B.x1 - B.x0) / 2, 1); wall((B.x0 + B.x1) / 2, B.z1, (B.x1 - B.x0) / 2, 1); wall(B.x0, (B.z0 + B.z1) / 2, 1, (B.z1 - B.z0) / 2); wall(B.x1, (B.z0 + B.z1) / 2, 1, (B.z1 - B.z0) / 2);
  let nt = 0; for (const t of trees) { // trees near the road are solid
    let near = false; for (let i = 0; i < P.n; i += 4) if (Math.abs(P.x[i] - t.x) < 16 && Math.abs(P.z[i] - t.z) < 16) { near = true; break; }
    if (near) { rpAddStatic({ type: 'cyl', x: t.x, z: t.z, y: t.y, r: Math.max(.5, t.tr), h: 6, kind: 'tree' }); nt++; }
  }
  RACE.nTrees = nt; RACE.nRegistry = rpAddColliders(raceRegistryColliders().concat(raceSolidColliders()));
  // curbs on the inside of the three sharpest corners: a low raised kerb you can catch a wheel on
  const peaks = []; for (let i = 0; i < P.n; i++) { const k = Math.abs(P.kap[i]); let isMax = k > .018; for (let j = -12; j <= 12 && isMax; j++) if (Math.abs(P.kap[(i + j + P.n) % P.n]) > k) isMax = false; if (isMax) peaks.push(i); }
  RACE.curbs = []; for (const i of peaks.slice(0, 5)) {
    const sgn = Math.sign(P.kap[i]), nx2 = -P.tz[i] * sgn, nz2 = P.tx[i] * sgn, off = RACE_CFG.half + .6, cx = P.x[i] + nx2 * off, cz = P.z[i] + nz2 * off, yaw = Math.atan2(P.tx[i], P.tz[i]);
    const y = heightAt(cx, cz); RACE.curbs.push({ x: cx, z: cz, y, yaw }); rpAddStatic({ type: 'box', x: cx, z: cz, y: y - .1, hx: .45, hy: .2, hz: 3.4, yaw, kind: 'curb' });
  }
}
function raceBuildProps() { // gates, the start arch, curb meshes
  const g = new THREE.Group(); scene.add(g); const P = RACE.path, cpIdx = [];
  for (let k = 0; k < RACE.cps; k++) cpIdx.push(Math.round(k * P.n / RACE.cps) % P.n);
  RACE.cpIdx = cpIdx; RACE.gates = [];
  const mk = (i, isStart, k) => {
    const x = P.x[i], z = P.z[i], y = heightAt(x, z), yaw = Math.atan2(P.tx[i], P.tz[i]), grp = new THREE.Group(), half = RACE_CFG.half + 1.8;
    const col = isStart ? 0xffffff : 0x46e0ff, mat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .9, fog: false }), post = new THREE.CylinderGeometry(.25, .25, 5, 8);
    for (const sx of [-1, 1]) { const p = new THREE.Mesh(post, mat); p.position.set(sx * half, 2.5, 0); grp.add(p); }
    const beamM = isStart ? new THREE.MeshBasicMaterial({ map: raceCheckerTex(), fog: false }) : mat, beam = new THREE.Mesh(new THREE.BoxGeometry(half * 2, .8, .3), beamM); beam.position.y = 5; grp.add(beam);
    const pil = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, 60, 8, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); pil.position.y = 30; grp.add(pil);
    grp.position.set(x, y, z); grp.rotation.y = yaw; g.add(grp); RACE.gates.push({ grp, mat, pil, i, k, isStart, x, z });
  };
  cpIdx.forEach((i, k) => mk(i, k === 0, k));
  for (const c of RACE.curbs) { const m = new THREE.Mesh(new THREE.BoxGeometry(.9, .4, 6.8), new THREE.MeshStandardMaterial({ map: raceCurbTex(), roughness: .8 })); m.position.set(c.x, c.y + .1, c.z); m.rotation.y = c.yaw; m.castShadow = true; g.add(m); }
  RACE.props = g;
}
function raceCheckerTex() { const c = document.createElement('canvas'); c.width = 128; c.height = 16; const x = c.getContext('2d'); for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#fff'; x.fillRect(i * 8, j * 8, 8, 8); } const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; return t; }
function raceCurbTex() { const c = document.createElement('canvas'); c.width = 16; c.height = 128; const x = c.getContext('2d'); for (let j = 0; j < 8; j++) { x.fillStyle = j % 2 ? '#f4f4f4' : '#d8342b'; x.fillRect(0, j * 16, 16, 16); } return new THREE.CanvasTexture(c); }

function raceNewRacer(id, name, color, isMe) {
  const P = RACE.path, c = { id, name, isMe, color, cart: null, fig: null, vis: null, idx: 0, lap: -1, prog: 0, cp: 0, maxCp: 0, finished: false, finishT: 0, place: 0, lane: 0, laneT: 0, laneTo: 0, stuckT: 0, revT: 0, respawnAt: 0, ghostT: 0, tips: 0, bumps: 0, wrongT: 0, bumpT: 0, bumpCool: 4, say: 0, lastCp: 0, waterT: 0, lastP: 0 };
  c.cart = rpMakeCart(0, 0, 0, 0, { name }); c.cart.racer = c; Object.assign(c, { skill: .95, aggr: .3, accent: '#ffd24a' }); return c;
}
function raceGridPlace(c, slot) { // staggered grid behind the line, facing along the road
  const P = RACE.path, back = Math.round((7 + slot * 4.6) / P.ds), i = (P.n - back) % P.n, lat = slot % 2 ? -2.3 : 2.3, x = P.x[i] + (-P.tz[i]) * lat * -1, z = P.z[i] + P.tx[i] * lat * -1; // (left normal is (-tz, tx); lat > 0 puts the cart to the right of the road's centre)
  const yaw = Math.atan2(P.tx[i], P.tz[i]); rpPlace(c.cart, x, heightAt(x, z), z, yaw); c.idx = i; c.lap = -1; c.prog = raceProg(c); c.lastP = c.prog; c.maxCp = 0; c.cp = 0; c.lastCp = (P.n - back + P.n) % P.n; c.lastLap = -1;
}
function raceProg(c) { return c.lap * RACE.path.len + RACE.path.s[c.idx]; }

function raceStart(opts = {}) {
  audioInit(); if (G.state === 'race') return;
  RACE.fam = famOn(); RACE.auto = !!opts.auto; RACE.laps = opts.laps || RACE_CFG.laps;
  RACE.saved = { vsPaul: G.vsPaul, pax: G.pax }; G.vsPaul = false; G.state = 'race'; G.enc = null; G.ballHidden = true; dmgReset(); bubble.until = 0;
  $('title').classList.add('hidden'); $('card').classList.add('hidden'); $('hud').classList.add('hidden'); document.body.classList.add('racing'); $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden');
  loadHole(0, { hole: RACE_HOLE }); RACE.path = raceBuildPath(); raceBuildWorld(); raceBuildProps();
  RACE.world = RP.world; RP.onBump = raceOnBump; RP.onTip = raceOnTip; raceApplyMode();
  loadVoicePackRace(); RACE.on = true; RACE.camYaw = null;
  // the three carts: you (Daisy's own cart, with Daisy riding shotgun), Paul and Flo
  const me = raceNewRacer('me', 'You', 0xf3efe6, true); me.vis = { group: cart.group, wheels: cart.wheels }; RACE.carts = [me];
  RACE.hidden = []; if (CART_GLB.root) CART_GLB.root.traverse(o => { if (o.visible && RACE_STATION.test(o.name)) { o.visible = false; RACE.hidden.push(o); } }); // no drinks station on a race cart
  seatGirl(); cart.girl.position.set(seatX(-1), 0, -.12); cart.girl.visible = true; cart.group.visible = true; cart.active = 'race'; cart.v = 0; cart.vy = 0;
  RACE.figs = RACE.figs || {};
  RACERS.forEach(r => {
    const c = raceNewRacer(r.id, r.name, r.cart, false); Object.assign(c, { skill: r.skill, aggr: r.aggr * (RACE.fam ? .3 : 1), accent: r.accent, grid: r.grid });
    c.vis = raceCartVisual(r.cart); scene.add(c.vis.group);
    const f = RACE.figs[r.id] || (RACE.figs[r.id] = raceMakeFig(r)); c.fig = f; f.fig.visible = true; c.vis.group.add(f.fig); f.fig.position.set(seatX(1), 0, -.12); f.fig.rotation.set(0, 0, 0); if (f.ready) f.cfg.glb && (f.cfg.glb.holder.visible = true);
    RACE.carts.push(c);
  });
  RACE.me = me; raceGridPlace(RACE.carts[0], 2); raceGridPlace(RACE.carts[1], 0); raceGridPlace(RACE.carts[2], 1); // you start at the back, Paul on pole, Flo behind him
  Object.assign(RACE, { phase: 'count', count: 4.2, t: 0, paused: false, results: null, shake: 0, stats: { bumps: 0, tips: 0, playerTips: 0 }, finishAt: 0, lastLead: null, camT: 0 });
  RACE.banter = { until: 0, who: '', text: '', last: 0, cool: {} };
  raceBuildHud(); raceHud(true); scatterGrass(cart.pos); if (typeof touchMode === 'function') touchMode('drive');
  const m = RACE.carts[0].cart.body.position; cam.pos.set(m.x, m.y + 4, m.z - 8); cam.yaw = 0; cam.pitch = -.15; cam.roll = 0; camera.fov = 62; camera.updateProjectionMatrix();
  rpStep(.5); raceSync(0); // settle the suspension before the countdown
  setTimeout(() => RACE.on && raceSay(pick(['paul', 'flo']), 'grid', 2.8), 700);
}
function raceApplyMode() { // Family mode: bumps are gentler
  const C = window.CANNON, w = RP.world, cc = w.getContactMaterial(RP.mats.chassis, RP.mats.chassis);
  if (RACE.fam) { cc.restitution = .18; cc.friction = .05; cc.contactEquationStiffness = 4e6; } else { cc.restitution = .42; cc.friction = .12; cc.contactEquationStiffness = 6e6; } void C;
  RP.bumpGentle = RACE.fam;
}
function raceStop(toTitle = true) {
  if (!RACE.on && G.state !== 'race') return;
  RACE.on = false; RACE.phase = 'off'; RP.onBump = RP.onTip = null; RP.pre = null;
  for (const c of RACE.carts) if (!c.isMe) { scene.remove(c.vis.group); c.fig.fig.visible = false; c.vis.group.remove(c.fig.fig); if (c.fig.cfg.glb) c.fig.cfg.glb.holder.visible = false; }
  if (RACE.props) { scene.remove(RACE.props); RACE.props.traverse(o => { if (o.geometry) o.geometry.dispose(); }); RACE.props = null; }
  raceClearStars(); RACE.carts = []; RP.world = null;
  for (const id of ['raceHud', 'raceBanner', 'raceBubble', 'raceFinish', 'raceMenu', 'raceFlash']) { const e = raceEl(id); if (e) e.remove(); } RACE.hud = null;
  (RACE.hidden || []).forEach(o => { o.visible = true; }); RACE.hidden = [];
  document.body.classList.remove('racing'); G.vsPaul = RACE.saved.vsPaul; G.ballHidden = false; cart.active = false; cart.v = 0; cart.group.rotation.set(0, 0, 0); cart.group.quaternion.identity(); cart.wheels.forEach(w => { w.rotation.set(0, 0, 0); });
  if (toTitle) { G.state = 'title'; cart.group.visible = false; seatGirl(); touchMode('none'); $('title').classList.remove('hidden'); $('hud').classList.add('hidden'); loadHole(0); G.ball.set(0, heightAt(0, 0) + BALL_R, 0); grass.count = CLUMPS; scatterGrass(new V3(1e5, 0, 1e5)); camera.fov = 62; camera.updateProjectionMatrix(); cam.roll = 0; }
  bubble.until = 0; if (typeof syncResume === 'function') syncResume();
}

/* ---------------- Voices: the banter lines are recorded (voices/voice-race.js, Kokoro-82M); a missing clip means a text bubble only ---------------- */
let raceVoiceLoading = false;
function loadVoicePackRace() { if (window.RACE_CLIPS || raceVoiceLoading) return; raceVoiceLoading = true; const s = document.createElement('script'); s.src = 'voices/voice-race.js'; s.onerror = () => { window.RACE_CLIPS = window.RACE_CLIPS || {}; }; document.head.appendChild(s); }
function raceLines(who, ev) { const f = RACE.fam && RACE_LINES_FAM[who] && RACE_LINES_FAM[who][ev]; return f || (RACE_LINES[who] || {})[ev] || []; }
function raceSay(who, ev, secs = 2.8, force = false) {
  const now = performance.now() / 1000, b = RACE.banter; if (!force && (now < b.until - .2 || now - (b.cool[who + ev] || -99) < 14)) return false;
  const list = raceLines(who, ev); if (!list.length) return false; const text = pick(list), nm = who === 'paul' ? 'Paul' : 'Flo';
  b.until = now + secs; b.who = nm; b.text = text; b.cool[who + ev] = now; b.last = now; RACE.lastLine = { who, ev, text };
  if (voiceOn && !muted && !(typeof SIP !== 'undefined' && SIP.on)) {
    const clean = text.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\.\.\./g, ', ').replace(/\b([A-Z]{2,})\b/g, w => w === 'I' ? w : w.toLowerCase()).replace(/\s+/g, ' ').trim(), clip = window.RACE_CLIPS && window.RACE_CLIPS[who] && window.RACE_CLIPS[who][voiceKey(clean)];
    if (clip) playClip(clip);
  }
  return true;
}

/* ---------------- Events from the physics ---------------- */
function raceBumpSound(power) {
  const v = clamp(power / 8, .25, 1) * (RACE.fam ? .55 : 1);
  if (typeof pt !== 'function' || !AC) return; pt(170, .16, .42 * v, { f2: 60 }); nz(.1, .3 * v, { f: 900, f2: 300 }); pt(420, .09, .12 * v, { type: 'triangle', f2: 250, delay: .02 }); if (!RACE.fam) pt(1200, .05, .06 * v, { type: 'square', delay: .01 });
}
function raceOnBump(a, b, rv) {
  if (RACE.phase !== 'go' && RACE.phase !== 'done') return; const ca = a.racer, cb = b.racer; if (!ca || !cb || ca.ghostT > 0 || cb.ghostT > 0) return;
  const now = performance.now() / 1000; if (now - (RACE.lastBumpT || 0) < .35) return; RACE.lastBumpT = now; RACE.stats.bumps++; ca.bumps++; cb.bumps++;
  if (RACE.fam) for (const bd of [a.body, b.body]) bd.angularVelocity.scale(.6, bd.angularVelocity); // gentler: less spin (the bounce is lower too: raceApplyMode)
  raceBumpSound(rv); RACE.bumpAt = now; RACE.bumpPos = [(a.body.position.x + b.body.position.x) / 2, (a.body.position.y + b.body.position.y) / 2 + 1, (a.body.position.z + b.body.position.z) / 2];
  if (ca.isMe || cb.isMe) { RACE.shake = Math.max(RACE.shake, clamp(rv / 10, .15, RACE.fam ? .35 : .8)); const other = ca.isMe ? cb : ca; raceSay(other.id, 'bump', 2.6); }
  else raceSay(Math.random() < .5 ? ca.id : cb.id, 'bump', 2.4);
}
function raceOnTip(c) {
  const r = c.racer; (RACE.tipLog = RACE.tipLog || []).push({ id: r.id, t: +RACE.t.toFixed(1), prog: Math.round(r.prog), idx: r.idx, v: +c.fwdSp.toFixed(1), lat: +c.lat.toFixed(1), off: +r.off.toFixed(1), kap: +RACE.path.kap[r.idx].toFixed(3), x: +c.body.position.x.toFixed(1), z: +c.body.position.z.toFixed(1), steer: +c.steer.toFixed(2) }); r.tips++; r.respawnAt = r.respawnAt || RP.time + 2.0; // (a cart that rights itself and rolls again on a slope keeps its first 2 s) RACE.stats.tips++; if (r.isMe) RACE.stats.playerTips++;
  r.tipFx = { t: 0 }; if (AC && typeof pt === 'function') { pt(240, .3, .3, { f2: 70 }); nz(.35, .35, { f: 700, f2: 200 }); pt(900, .25, .1, { type: 'triangle', f2: 300, delay: .1 }); }
  if (r.isMe) { raceBanner('WHOA! 🌀', 'Back on your wheels in 2…', 1.9, true); const o = RACE.carts[1 + Math.floor(Math.random() * 2)]; setTimeout(() => RACE.on && raceSay(o.id, 'playerTip', 2.6), 900); RACE.shake = Math.max(RACE.shake, .6); }
  else setTimeout(() => RACE.on && raceSay(r.id, 'tip', 2.6), 500);
}
function raceRespawn(c) {
  const P = RACE.path, i = c.lastCp, x0 = P.x[i], z0 = P.z[i], yaw = Math.atan2(P.tx[i], P.tz[i]), lat = c.isMe ? 0 : (c.id === 'flo' ? -1.6 : 1.6), x = x0 - P.tz[i] * lat, z = z0 + P.tx[i] * lat;
  rpPlace(c.cart, x, heightAt(x, z), z, yaw); c.respawns = (c.respawns || 0) + 1; c.ghostT = 1.6; c.cart.body.collisionFilterMask = 1; c.respawnAt = 0; c.tipFx = null; c.stuckT = 0; c.revT = 0; c.idx = i; c.lap = c.lastLap; c.prog = Math.min(c.prog, raceProg(c)); c.waterT = 0; c.cart.tipped = false; c.cart.tipT = 0;
  c.cart.body.velocity.set(0, 0, 0); c.cart.body.angularVelocity.set(0, 0, 0); c.cart.skipSteerLimit = false;
  if (c.isMe) { raceBanner('', '', 0); }
}

/* ---------------- Per-step control ---------------- */
function raceCurvAhead(c, v) { // the slowest corner speed allowed by the road ahead, with braking distance
  const P = RACE.path, aLat = (RACE.fam ? .5 : .56) * 9.81 * c.skill; let lim = 99;
  for (let k = 0, d = 0; d < 55; k++, d += P.ds) { const i = (c.idx + k) % P.n, kk = Math.abs(P.kap[i]); if (kk < .004) continue; const vc = Math.sqrt(aLat / kk), allow = Math.sqrt(vc * vc + 2 * 5.2 * d); if (allow < lim) lim = allow; } void v;
  return lim;
}
function raceAI(c) {
  const P = RACE.path, cr = c.cart, b = cr.body, v = cr.fwdSp, me = RACE.me;
  const fw = b.quaternion.vmult(new window.CANNON.Vec3(0, 0, 1)), pos = b.position;
  c.laneT -= RPH.STEP; if (c.laneT <= 0) { c.laneT = 2 + Math.random() * 3; c.laneTo = (Math.random() * 2 - 1) * 1.8; } c.lane += (c.laneTo - c.lane) * .02;
  // keep out of everyone's way (the player included) unless this is a bump attempt: move to the other side of a cart alongside, and ease off if one is just ahead
  let avoid = 0, ease = 1;
  for (const o of RACE.carts) { if (o === c || o.ghostT > 0 || o.respawnAt) continue; const ob = o.cart.body.position, ddx = ob.x - pos.x, ddz = ob.z - pos.z, ah = ddx * fw.x + ddz * fw.z, sd = ddx * fw.z - ddz * fw.x;
    if (ah > -3.5 && ah < 13 && Math.abs(sd) < 3.1 && !(o.isMe && c.bumpT > 0)) { avoid = -Math.sign(sd || 1) * (3.2 - Math.abs(sd)) * 1.1; if (ah > 0 && ah < 6.5 && Math.abs(sd) < 2.2) ease = .88; } }
  c.av = (c.av || 0) + (avoid - (c.av || 0)) * .08;
  let off = clamp(c.lane + c.av, -RACE_CFG.half + 1.2, RACE_CFG.half - 1.2), tx, tz;
  const Ld = clamp(5.5 + Math.abs(v) * .5, 6, 15), ti = (c.idx + Math.round(Ld / P.ds)) % P.n;
  // bump attempts: once in a while, when the player is close, ahead and to the side, aim at them for a moment
  let aimMe = false;
  if (!c.isMe && !me.cart.tipped && me.ghostT <= 0 && c.ghostT <= 0 && RACE.phase === 'go') {
    const dx = me.cart.body.position.x - pos.x, dz = me.cart.body.position.z - pos.z, dist = Math.hypot(dx, dz), ahead = dx * fw.x + dz * fw.z;
    c.bumpCool -= RPH.STEP; if (c.bumpT > 0) { c.bumpT -= RPH.STEP; aimMe = true; if (dist > 14 || ahead < -1 || c.bumpT <= 0) { /* (ahead < -1: they have slipped past, so give up: swinging back round at speed to chase a cart behind is what rolled the bumper) */ aimMe = false; c.bumpT = 0; c.bumpCool = RACE.fam ? 18 : 8 + Math.random() * 6; } }
    else if (c.bumpCool <= 0 && dist < 11 && ahead > -2 && ahead < 10 && Math.random() < c.aggr * .02) { c.bumpT = 2.2; }
  }
  if (aimMe) { const mb = me.cart.body, mv = mb.velocity, mf = mb.quaternion.vmult(new window.CANNON.Vec3(0, 0, 1)); tx = mb.position.x + mv.x * .2 - mf.x * 1.1; tz = mb.position.z + mv.z * .2 - mf.z * 1.1; } // the rear corner: a shove from behind, not a side-on hit
  else { tx = P.x[ti] - P.tz[ti] * -off; tz = P.z[ti] + P.tx[ti] * -off; }
  const dx = tx - pos.x, dz = tz - pos.z, alpha = Math.atan2(fw.x * dz - fw.z * dx, fw.x * dx + fw.z * dz); // + = target is to the right of the cart's nose (a negative cross product: facing +z, right is -x)
  let steer;
  if (c.revT > 0) { c.revT -= RPH.STEP; return { thr: -1, steer: alpha > 0 ? 1 : -1, brake: 0, boost: false }; }
  const dl = Math.max(4, Math.hypot(dx, dz)), delta = Math.atan2(2 * RPH.BASE * Math.sin(alpha), dl); // pure pursuit
  const sa = Math.abs(v), lim = Math.min(.62, Math.atan(RPH.BASE * RPH.SLOPE_ASSIST * 9.81 / Math.max(sa * sa, 1)));
  steer = clamp(delta / lim, -1, 1); // + steer is a right turn, like the D key
  // speed: the corner limit, the rubber band, a little caution after a roll
  const gap = c.prog - me.prog, rubber = clamp(1 - gap / 80 * (RACE.fam ? .1 : .14), .88, 1.12);
  const cl = raceCurvAhead(c, v); let vt = Math.min(cl, RPH.VMAX * c.skill * rubber * 1.02);
  vt *= ease; if (aimMe) vt = clamp(me.cart.fwdSp + (RACE.fam ? .8 : 1.6), 6, vt); // a bump, not a ram: close in only a little faster than you are going
  if (c.ghostT > 0) vt = Math.min(vt, 9);
  const boost = !RACE.fam && gap < -45 && cl > 22 && Math.abs(steer) < .15 && c.ghostT <= 0;
  if (boost) vt = RPH.VMAX * 1.3;
  const thr = clamp((vt - v) * .7, -1, 1);
  // stuck: throttle down and not moving -> back up, turn the other way, and after a second go round again
  if (RACE.phase === 'go' && Math.abs(v) < .7 && thr > .2 && cr.onGround >= 2) { c.stuckT += RPH.STEP; if (c.stuckT > 1.8) { c.stuckT = 0; c.stuckN = (c.stuckN || 0) + 1; if (c.stuckN > 2) { c.stuckN = 0; c.respawnAt = RP.time + .01; } else c.revT = 1.2; } } else c.stuckT = Math.max(0, c.stuckT - RPH.STEP);
  return { thr, steer, brake: 0, boost };
}
function raceMeInput() {
  if (RACE.inputOverride) return typeof RACE.inputOverride === 'function' ? RACE.inputOverride(RACE.me) : RACE.inputOverride; // tests drive the player's cart by script
  const k = keys, jy = -joy.y, jThr = Math.abs(jy) < .1 ? 0 : Math.sign(jy) * clamp((Math.abs(jy) - .1) / .3, 0, 1), jDead = .12 + .15 * clamp(jy, 0, 1), jSteer = Math.abs(joy.x) < jDead ? 0 : Math.sign(joy.x) * (Math.abs(joy.x) - jDead) / (1 - jDead);
  const thr = clamp((k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + jThr, -1, 1), steer = clamp((k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + jSteer, -1, 1);
  return { thr, steer, brake: k.Space ? 1 : 0, boost: !!(k.ShiftLeft || k.ShiftRight) && thr > .15 };
}
function racePreStep(dt) { // runs before every physics step
  if (RACE.phase === 'off') return;
  for (const c of RACE.carts) {
    const cr = c.cart; let inp;
    if (c.fixedInput) inp = c.fixedInput; // tests: a scripted AI
    else if (RACE.phase === 'count') inp = { thr: 0, steer: 0, brake: 1, boost: false };
    else if (c.finished) inp = c.isMe && !RACE.auto ? { thr: 0, steer: 0, brake: .6, boost: false } : c.isMe ? raceAI(c) : { thr: .2, steer: 0, brake: .5, boost: false };
    else if (c.respawnAt || cr.tipped || c.ghostT < 0) inp = { thr: 0, steer: 0, brake: .2, boost: false };
    else if (c.isMe && !RACE.auto) inp = raceMeInput();
    else inp = raceAI(c);
    if (c.isMe && c.finished && RACE.phase === 'done') { const sp = cr.fwdSp; inp = { thr: 0, steer: 0, brake: Math.abs(sp) > 1 ? .5 : 1, boost: false }; }
    cr.boost = inp.boost; rpDrive(cr, inp.thr, inp.steer, inp.brake, inp.boost);
    if (c.ghostT > 0) { c.ghostT -= dt; if (c.ghostT <= 0) { c.ghostT = 0; cr.body.collisionFilterMask = 1 | 2 | 4; } }
    // progress along the road: nearest sample, searched near where it was
    const P = RACE.path, p = cr.body.position; let bi = c.idx, bd = 1e9;
    for (let k = -14; k <= 22; k++) { const i = (c.idx + k + P.n) % P.n, d = (P.x[i] - p.x) ** 2 + (P.z[i] - p.z) ** 2; if (d < bd) { bd = d; bi = i; } }
    if (bd > 80 * 80 || RP.time < .1) { for (let i = 0; i < P.n; i += 3) { const d = (P.x[i] - p.x) ** 2 + (P.z[i] - p.z) ** 2; if (d < bd) { bd = d; bi = i; } } }
    const di = rpIdxDist(P, c.idx, bi); if (di > 0 && c.idx + di >= P.n && bi < c.idx) c.lap++; else if (di < 0 && bi > c.idx && c.idx + di < 0) c.lap--; c.idx = bi; c.off = Math.sqrt(bd);
    c.prog = raceProg(c);
    const cpL = P.len / RACE.cps, cpNow = Math.floor(Math.max(0, c.prog) / cpL); if (cpNow > c.maxCp) { c.maxCp++; c.lastCp = RACE.cpIdx[c.maxCp % RACE.cps]; c.lastLap = Math.floor(c.maxCp / RACE.cps); if (c.isMe && !c.finished && c.maxCp < RACE.laps * RACE.cps) raceCheckpoint(c.maxCp); } // (gates are credited one at a time, in order)
    c.cp = cpNow;
    if (!c.finished && c.prog >= RACE.laps * P.len && c.maxCp >= RACE.laps * RACE.cps && RACE.phase !== 'count') raceFinishRacer(c);
    // tipped for 2 s / stuck on its side / fell out of the world / swam: back on its wheels at the last checkpoint
    if (c.respawnAt && RP.time >= c.respawnAt) raceRespawn(c);
    if (!c.respawnAt && !cr.tipped && cr.upY < .55 && cr.sp < 1.2) { c.sideT = (c.sideT || 0) + dt; if (c.sideT > 2) { c.sideT = 0; c.respawnAt = RP.time + .01; } } else c.sideT = 0;
    if (!c.respawnAt && (p.y < -30 || !isFinite(p.x + p.y + p.z) || c.off > 60)) c.respawnAt = RP.time + .01;
    if (!c.respawnAt && surfAt(p.x, p.z) === 'water') { c.waterT += dt; cr.body.velocity.scale(1 - dt * 2, cr.body.velocity); if (c.waterT > 1.6) { c.respawnAt = RP.time + .01; if (c.isMe) raceBanner('SPLASH! 💦', 'Back to the last checkpoint', 1.6); } } else c.waterT = 0;
    // wrong way (you)
    if (c.isMe && !c.finished) { const fw = cr.body.quaternion.vmult(new window.CANNON.Vec3(0, 0, 1)), al = fw.x * RACE.path.tx[c.idx] + fw.z * RACE.path.tz[c.idx]; c.wrongT = al < -.3 && cr.sp > 2 ? c.wrongT + dt : Math.max(0, c.wrongT - dt * 2); }
  }
}
function raceCheckpoint(n) {
  const lap = Math.floor(n / RACE.cps) + 1, k = n % RACE.cps; if (AC) { tone(880, .12, 'sine', .12); tone(1320, .18, 'sine', .1, 0, .09); }
  if (k === 0) { raceBanner(`Lap ${Math.min(lap, RACE.laps)} of ${RACE.laps}`, lap >= RACE.laps ? 'Final lap!' : '', 1.6); if (lap === RACE.laps) raceSay(pick(['paul', 'flo']), 'lap', 2.6); } else raceBanner('Checkpoint ' + k + '/' + RACE.cps, '', .9);
}
function raceFinishRacer(c) {
  c.finished = true; c.finishT = RACE.t; c.place = RACE.carts.filter(x => x.finished).length;
  if (c.isMe) { RACE.finishAt = performance.now() / 1000; RACE.phase = 'done'; if (AC) { tone(660, .2, 'triangle', .14); tone(880, .2, 'triangle', .14, 0, .15); tone(1320, .4, 'triangle', .14, 0, .3); } raceBanner(['', '1st place! 🏆', '2nd place', '3rd place'][c.place] || 'Finished', '', 2.4); const w = RACE.carts.find(x => !x.isMe && x.finished); void w; }
}
function raceStandings() { return RACE.carts.slice().sort((a, b) => (b.finished - a.finished) || (a.finished && b.finished ? a.finishT - b.finishT : b.prog - a.prog)); }

/* ---------------- Syncing the physics to the three.js cart models ---------------- */
const _rq = new THREE.Quaternion(), _rv = new V3();
function raceSync(dt) {
  for (const c of RACE.carts) {
    const b = c.cart.body, g = c.vis.group, q = b.quaternion; _rq.set(q.x, q.y, q.z, q.w); g.quaternion.copy(_rq);
    _rv.set(0, -RACE_VIS_OFF, 0).applyQuaternion(_rq); g.position.set(b.position.x + _rv.x, b.position.y + _rv.y, b.position.z + _rv.z);
    const sp = c.cart.fwdSp; c.vis.wheels.forEach((w, i) => { w.rotation.x += sp * dt / .3; if (w.rotation.order === 'YXZ' && i < 2) w.rotation.y = -c.cart.steer * 1.0; });
    if (c.isMe) { cart.pos.copy(g.position); cart.v = sp; { const f = _rv.set(0, 0, 1).applyQuaternion(_rq); cart.h = Math.atan2(f.x, f.z); } if (cart.wheelMesh) cart.wheelMesh.rotation.z = -c.cart.steer * 1.1; }
    g.visible = c.ghostT > 0 ? Math.floor(performance.now() / 90) % 2 === 0 : true; // blinks while it is a ghost after a reset
  }
}
/* Cartoon tumble: a ring of dizzy stars circling a cart that has rolled (no blood, no injuries: the driver just sees stars) */
function raceStarTex() { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#ffd24a'; x.strokeStyle = '#b8860b'; x.lineWidth = 3; x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 27, a = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(32 + Math.cos(a) * r, 34 + Math.sin(a) * r); } x.closePath(); x.fill(); x.stroke(); return new THREE.CanvasTexture(c); }
function raceStars(c, dt) {
  const on = !!(c.cart.tipped || c.respawnAt); if (!c.stars) { if (!on) return; const tex = RACE.starTex || (RACE.starTex = raceStarTex()); c.stars = []; for (let i = 0; i < 4; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false })); sp.scale.set(.5, .5, .5); sp.renderOrder = 9; scene.add(sp); c.stars.push(sp); } }
  const b = c.cart.body.position, t = performance.now() / 1000;
  c.stars.forEach((sp, i) => { sp.visible = on; if (on) { const a = t * 4 + i * Math.PI / 2; sp.position.set(b.x + Math.cos(a) * 1.1, b.y + 1.5 + Math.sin(t * 3 + i) * .15, b.z + Math.sin(a) * 1.1); } });
}
function raceClearStars() { for (const c of RACE.carts) if (c.stars) { c.stars.forEach(sp => { scene.remove(sp); sp.material.dispose(); }); c.stars = null; } }

function racePoseDrivers(dt) {
  const now = performance.now() / 1000;
  for (const c of RACE.carts) {
    if (c.isMe) { poseGirl(cart.girl, 'ride', now, { air: c.cart.onGround < 2, lat: clamp(c.cart.lat * .15 + (c.cart.tipped ? 2 : 0), -1.5, 1.5), accel: 0, bump: 0 }); continue; }
    const f = c.fig, g0 = cart.group; cart.group = c.vis.group; // poseGirl() and glbSync() treat "in the cart" as sitting in cart.group: lend it ours for the call
    try { poseGirl(f.fig, 'drive', now, { steer: clamp(-c.cart.steer * 1.4, -1, 1) }); if (f.cfg.glb) glbSync(f.fig, f.cfg); } finally { cart.group = g0; }
    f.fig.visible = true; if (c.tipFx || c.cart.tipped) { const u = f.fig.userData; u.hy = 0; }
  }
}

/* ---------------- Camera ---------------- */
function raceClubPan(yaw0) { // portrait only (a phone held upright sees about 31 deg across, so the clubhouse beside the start is out of frame): during the countdown the view turns toward it, holds, and is back on the road 1.5 s before GO. Landscape, desktop, reduced motion, a hidden clubhouse and any later phase: 0
  if (RACE.phase !== 'count' || !CLUB.on || camera.aspect >= 1 || reduceMotion()) return 0;
  const C = RACE.count, ss = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); }, w = C > 3.5 ? ss((4.2 - C) / .7) : C > 2.4 ? 1 : ss((C - 1.5) / .9);
  return w ? clamp(wrap(Math.atan2(-(CLUB.cx - cam.pos.x), -(CLUB.cz - cam.pos.z)) - yaw0), -1.1, 1.1) * w : 0;
}
function raceCamera(dt) {
  if (RACE.camOverride) { const o = RACE.camOverride; cam.pos.set(o.x, o.y, o.z); cam.yaw = o.yaw; cam.pitch = o.pitch; cam.roll = 0; return; } // tests and screenshots
  const me = RACE.me, b = me.cart.body, p = b.position; const fwd = _rv.set(0, 0, 1).applyQuaternion(_rq.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w)); // heading of the model
  let vh = Math.hypot(b.velocity.x, b.velocity.z) > 2.5 ? Math.atan2(b.velocity.x, b.velocity.z) : Math.atan2(fwd.x, fwd.z); // face the way it is travelling, so a spinning cart does not whip the view
  const hd = Math.atan2(fwd.x, fwd.z); if (Math.abs(wrap(vh - hd)) > 1.2) vh = hd;
  RACE.camYaw = RACE.camYaw == null ? vh : RACE.camYaw + wrap(vh - RACE.camYaw) * Math.min(1, dt * (me.cart.tipped ? 1.2 : 4));
  if (RACE.camMode === 'seat' && !me.cart.tipped) { cam.pos.set(p.x + Math.sin(hd) * .1, p.y + .95, p.z + Math.cos(hd) * .1).addScaledVector(fwd, .3); cam.yaw = hd + Math.PI; cam.pitch = -.05; cam.roll = 0; return; }
  const bk = 7.2 + clamp(me.cart.sp * .06, 0, .9), want = new V3(p.x - Math.sin(RACE.camYaw) * bk, 0, p.z - Math.cos(RACE.camYaw) * bk); want.y = Math.max(p.y + 3.1, heightAt(want.x, want.z) + 1.6);
  if (RACE.phase === 'count') cam.pos.lerp(want, Math.min(1, dt * 3)); else cam.pos.lerp(want, Math.min(1, dt * 6));
  const look = new V3(p.x, p.y + 1.3, p.z).addScaledVector(new V3(Math.sin(RACE.camYaw), 0, Math.cos(RACE.camYaw)), 4);
  const dx = look.x - cam.pos.x, dy = look.y - cam.pos.y, dz = look.z - cam.pos.z; cam.yaw = lerpAngle(cam.yaw, Math.atan2(-dx, -dz) + raceClubPan(Math.atan2(-dx, -dz)), Math.min(1, dt * 9)); cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); cam.roll = 0;
  if (RACE.shake > 0) { cam.pos.y += (Math.random() - .5) * RACE.shake * .35; cam.pos.x += (Math.random() - .5) * RACE.shake * .25; RACE.shake = Math.max(0, RACE.shake - dt * 1.8); }
  const fovT = 62 + clamp(me.cart.sp - 8, 0, 12) * .7; camera.fov = lerp(camera.fov, fovT, Math.min(1, dt * 3)); camera.updateProjectionMatrix();
}

/* ---------------- The frame ---------------- */
function raceTickLogic(dt) { // everything except drawing: used by the frame and by RACE.fast() in tests
  RACE.on = true; if (RACE.paused) return;
  RP.pre = racePreStep;
  if (RACE.phase === 'count') {
    const was = Math.ceil(RACE.count); RACE.count -= dt; const n = Math.ceil(RACE.count);
    if (n !== was && n >= 1 && n <= 3) { raceBanner(String(n), '', .95, false, true); if (AC) tone(520, .16, 'square', .1); }
    if (RACE.count <= 0) { RACE.phase = 'go'; RACE.t = 0; raceBanner('GO!', '', 1.1, false, true); if (AC) { tone(780, .35, 'square', .13); tone(1040, .35, 'square', .1, 0, .02); } setTimeout(() => RACE.on && raceSay(pick(['paul', 'flo']), 'go', 2.4), 600); }
  } else if (RACE.phase === 'go') RACE.t += dt; else if (RACE.phase === 'done') { RACE.t += dt; }
  rpStep(dt);
  // positions, leads, trailing
  const st = raceStandings(); st.forEach((c, i) => { c.pos = i + 1; });
  if (RACE.phase === 'go') { const lead = st[0].id; if (lead !== RACE.lastLead && RACE.t > 6) { if (lead === 'me') { const o = pick(['paul', 'flo']); raceSay(o, 'behind', 2.6); } else raceSay(lead, 'lead', 2.4); } RACE.lastLead = lead; }
  if (RACE.phase === 'done') raceMaybeEnd(false);
  for (const c of RACE.carts) { if (c.tipFx) c.tipFx.t += dt; }
}
function raceMaybeEnd(force) {
  if (RACE.results) return; const now = performance.now() / 1000, all = RACE.carts.every(c => c.finished);
  if (!(all || force || now - RACE.finishAt > 9 || (RACE.auto && all))) return;
  const P = RACE.path, tot = RACE.laps * P.len;
  const rows = raceStandings().map(c => { let t = c.finishT, est = false; if (!c.finished) { est = true; const avg = Math.max(4, c.prog / Math.max(8, RACE.t)); t = RACE.t + Math.max(0, tot - c.prog) / avg; } return { id: c.id, name: c.name, t, est, tips: c.tips, bumps: c.bumps }; });
  rows.sort((a, b) => a.t - b.t); rows.forEach((r, i) => { r.place = i + 1; }); RACE.results = rows; raceShowFinish();
}
function raceFrame(dt) {
  if (!RACE.on && G.state === 'race') RACE.on = true;
  RACE.fps.n++; RACE.fps.t += dt; if (RACE.fps.t >= 1) { RACE.fps.v = RACE.fps.n / RACE.fps.t; RACE.fps.n = 0; RACE.fps.t = 0; }
  raceTickLogic(RACE.paused ? 0 : dt); raceSync(RACE.paused ? 0 : dt); racePoseDrivers(dt); for (const c of RACE.carts) raceStars(c, dt);
  raceCamera(RACE.paused ? 0 : dt);
  const me = RACE.me; if (RACE.props) RACE.gates.forEach(g => { const next = ((me.maxCp + 1) % RACE.cps) === g.k; g.mat.opacity = next ? .95 : .35; g.pil.visible = next || (g.isStart && RACE.phase === 'count'); g.grp.scale.setScalar(next ? 1 : 1); });
  raceHud();
  // engine sound follows the player's cart (main.js reads cart.v)
}
RACE.fast = function (sec, hook) { // tests: step the whole race without drawing (the AI drives for you when RACE.auto is set)
  const dt = 1 / 60; for (let i = 0; i < sec * 60; i++) { raceTickLogic(dt); raceSync(dt); if (hook && hook(i) === false) break; if (RACE.results) break; } raceHud(true);
};

/* ---------------- HUD ---------------- */
const ORD = ['', '1st', '2nd', '3rd'];
function raceBuildHud() {
  for (const id of ['raceHud', 'raceBanner', 'raceBubble', 'raceFinish', 'raceMenu']) { const e = raceEl(id); if (e) e.remove(); }
  const h = document.createElement('div'); h.id = 'raceHud'; h.innerHTML =
    '<div id="raceCard" class="card" role="group" aria-label="Race status"><b id="racePos">1st</b><span class="rOf">/3</span><div class="rCol"><span id="raceLap">Lap 1/2</span><span id="raceCp">Checkpoint 1/6</span></div></div>' +
    '<div id="raceSpeed" aria-label="Speed"><b id="raceMph">0</b><span>mph</span></div>' +
    '<button type="button" id="raceMenuBtn" aria-label="Menu" aria-haspopup="dialog">☰</button>' +
    '<canvas id="raceMap" width="160" height="160" aria-hidden="true"></canvas>' +
    '<div id="raceWrong" class="hidden">WRONG WAY ↺</div>' +
    '<div id="raceKeys" class="kbOnly">W / S drive · A / D steer · Shift boost (risky!) · C camera · Esc menu</div>';
  document.body.appendChild(h);
  const bn = document.createElement('div'); bn.id = 'raceBanner'; bn.setAttribute('role', 'status'); bn.setAttribute('aria-live', 'polite'); document.body.appendChild(bn);
  const bb = document.createElement('div'); bb.id = 'raceBubble'; bb.className = 'hidden'; bb.innerHTML = '<span class="who"></span><span class="txt"></span>'; document.body.appendChild(bb);
  const mn = document.createElement('div'); mn.id = 'raceMenu'; mn.className = 'overlay hidden'; mn.setAttribute('role', 'dialog'); mn.setAttribute('aria-modal', 'true'); mn.setAttribute('aria-label', 'Paused');
  mn.innerHTML = '<div class="panel"><h2>Paused</h2><button class="go" id="raceResume" type="button">Resume <kbd>Esc</kbd></button><button class="go alt" id="raceRestart" type="button">Restart race</button><button class="go alt" id="raceQuit" type="button">Quit to title</button></div>';
  document.body.appendChild(mn);
  raceEl('raceMenuBtn').onclick = e => { e.stopPropagation(); raceMenu(true); }; raceEl('raceResume').onclick = () => raceMenu(false); raceEl('raceRestart').onclick = () => { raceMenu(false); raceStop(false); G.state = 'title'; raceStart({ auto: RACE.auto }); }; raceEl('raceQuit').onclick = () => { raceMenu(false); raceStop(true); };
  RACE.hud = { pos: raceEl('racePos'), lap: raceEl('raceLap'), cp: raceEl('raceCp'), mph: raceEl('raceMph'), map: raceEl('raceMap'), wrong: raceEl('raceWrong'), banner: bn, bubble: bb };
  RACE.bannerT = 0; RACE.mapBase = null;
}
function raceMenu(on) { RACE.paused = on; const m = raceEl('raceMenu'); if (m) m.classList.toggle('hidden', !on); if (on) { for (const k in keys) keys[k] = false; joyReset(); const b = raceEl('raceResume'); if (b) b.focus({ preventScroll: true }); } }
function raceBanner(text, sub, secs, bad, big) {
  const b = RACE.hud && RACE.hud.banner; if (!b) return; RACE.bannerT = secs; b.className = (text || sub ? 'on ' : '') + (big ? 'big' : '') + (bad ? ' bad' : ''); b.innerHTML = text + (sub ? '<small>' + sub + '</small>' : '');
}
function raceHud(force) {
  const H_ = RACE.hud; if (!H_) return; const now = performance.now() / 1000; if (!force && now - RACE.hudT < .1) return; const dt = RACE.hudT ? now - RACE.hudT : .1; RACE.hudT = now;
  const me = RACE.me; if (!me) return; const lap = clamp(Math.floor(me.maxCp / RACE.cps) + 1, 1, RACE.laps);
  const pos = me.pos || 1; if (H_.pos.textContent !== ORD[pos]) H_.pos.textContent = ORD[pos]; H_.lap.textContent = `Lap ${lap}/${RACE.laps}`; H_.cp.textContent = `Checkpoint ${me.maxCp % RACE.cps}/${RACE.cps}`;
  H_.mph.textContent = Math.round(Math.abs(me.cart.fwdSp) * 2.237); H_.wrong.classList.toggle('hidden', !(me.wrongT > 1.2));
  if (RACE.bannerT > 0) { RACE.bannerT -= dt; if (RACE.bannerT <= 0) H_.banner.className = ''; }
  const bb = H_.bubble, bt = RACE.banter; if (bt.until > now) { bb.classList.remove('hidden'); bb.querySelector('.who').textContent = bt.who; bb.querySelector('.txt').textContent = bt.text; bb.dataset.who = bt.who; } else bb.classList.add('hidden');
  // minimap
  const cv = H_.map, x = cv.getContext('2d'), P = RACE.path;
  if (!RACE.mapBase) { const xs = Math.min(...P.x), xe = Math.max(...P.x), zs = Math.min(...P.z), ze = Math.max(...P.z), sc = 136 / Math.max(xe - xs, ze - zs); RACE.mapBase = { xs, zs, sc, ox: (160 - (xe - xs) * sc) / 2, oz: (160 - (ze - zs) * sc) / 2 }; }
  const M_ = RACE.mapBase, mp = (px, pz) => [M_.ox + (px - M_.xs) * M_.sc, 160 - (M_.oz + (pz - M_.zs) * M_.sc)];
  x.clearRect(0, 0, 160, 160); x.fillStyle = 'rgba(14,38,30,.62)'; x.fillRect(0, 0, 160, 160); x.lineWidth = 7; x.lineJoin = 'round'; x.strokeStyle = 'rgba(255,255,255,.55)'; x.beginPath(); for (let i = 0; i <= P.n; i += 2) { const [a, b] = mp(P.x[i % P.n], P.z[i % P.n]); i ? x.lineTo(a, b) : x.moveTo(a, b); } x.stroke();
  x.fillStyle = '#fff'; { const [a, b] = mp(P.x[0], P.z[0]); x.fillRect(a - 7, b - 3, 14, 6); }
  for (const c of RACE.carts) { const [a, b] = mp(c.cart.body.position.x, c.cart.body.position.z); x.fillStyle = c.isMe ? '#ffd24a' : c.accent; x.beginPath(); x.arc(a, b, c.isMe ? 9 : 7, 0, 7); x.fill(); x.lineWidth = 3; x.strokeStyle = '#102'; x.stroke(); }
}
function raceShowFinish() {
  const el = document.createElement('div'); el.id = 'raceFinish'; el.className = 'overlay'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Race results');
  const rows = RACE.results, me = rows.find(r => r.id === 'me'), fmt = t => chFmt(t);
  let best = 0; try { best = +localStorage.getItem('ccg-race-best') || 0; if (me && !me.est && (!best || me.t < best)) { best = me.t; localStorage.setItem('ccg-race-best', String(me.t)); me.isBest = true; } } catch (e) {}
  const verdict = me.place === 1 ? (RACE.fam ? 'You won! Great driving! 🏆' : 'You won! Paul and Flo are eating your dust. 🏆') : me.place === 2 ? 'Second place. So close!' : 'Third this time. Rematch?';
  el.innerHTML = '<div class="panel"><h2>Race results</h2><p class="sub">' + verdict + '</p><table class="sc rfTable"><tr><th>Place</th><th>Racer</th><th>Time</th></tr>' +
    rows.map(r => `<tr class="${r.id === 'me' ? 'meRow' : ''}"><td>${ORD[r.place]}</td><td>${r.name}</td><td>${r.est ? '~' : ''}${fmt(r.t)}</td></tr>`).join('') + '</table>' +
    `<p class="sub">Tip-overs: ${me.tips} · Bumps: ${RACE.stats.bumps}${best ? ' · Best time ' + fmt(best) : ''}${me.isBest ? ' (new!)' : ''}</p>` +
    '<button class="go" id="raceAgain" type="button">Race again</button><button class="go alt" id="raceTitle" type="button">Back to title</button></div>';
  document.body.appendChild(el); raceEl('raceAgain').onclick = () => { raceStop(false); G.state = 'title'; raceStart({ auto: RACE.auto }); }; raceEl('raceTitle').onclick = () => raceStop(true); raceEl('raceAgain').focus({ preventScroll: true });
  const w = rows[0].id; raceSay(w === 'me' ? pick(['paul', 'flo']) : w, w === 'me' ? 'lose' : 'win', 3, true); if (w !== 'me' && me.place === 2) setTimeout(() => raceSay(rows[1].id === 'me' ? rows[2].id : rows[1].id, 'mid', 2.4, true), 3200);
  raceHud(true);
}

/* ---------------- Wiring ---------------- */
addEventListener('keydown', e => {
  if (G.state !== 'race') return;
  if (e.code === 'Escape' && !e.repeat) { if (!raceEl('raceFinish')) { raceMenu(!RACE.paused); e.preventDefault(); e.stopImmediatePropagation(); } }
  else if (e.code === 'KeyC' && !e.repeat) RACE.camMode = RACE.camMode === 'chase' ? 'seat' : 'chase';
  else if (RACE.paused) e.stopImmediatePropagation();
}, true);
function raceWarm() { RACE.figs = RACE.figs || {}; RACERS.forEach(r => { if (!RACE.figs[r.id]) RACE.figs[r.id] = raceMakeFig(r); }); } // start fetching Paul's and Flo's models as soon as the button is touched
{ const b = $('raceBtn'); if (b) { b.addEventListener('pointerenter', raceWarm, { once: true }); b.addEventListener('focus', raceWarm, { once: true }); b.addEventListener('touchstart', raceWarm, { once: true, passive: true }); } }
{ const b = $('raceBtn'); if (b) b.onclick = () => { try { localStorage.setItem('ccg-race-seen', '1'); } catch (e) {} raceStart(); }; try { if (localStorage.getItem('ccg-race-seen') && $('raceNew')) $('raceNew').hidden = true; } catch (e) {} }
window.__race = RACE; Object.assign(RACE, { start: raceStart, stop: raceStop });
