'use strict';
// Nova Lux, the pop star: model, dance break, her track and the golf coach.


/* =====================================================================================
   Nova Lux: an ORIGINAL pop-star character (original name, look, song and dance).
   - makePopStar() / posePopStar(): her procedural model and dance + coaching poses
   - popMusic*: her original dance-pop track, composed live in WebAudio (no samples, no lyrics)
   - dance break: after a holed putt (optional), skippable with Space or the Skip button
   - PopCoach: tiny API (start / onShot / stop) for the driving range, also usable in golf mode
   ===================================================================================== */
const POP = { dance: true, coach: false };
try { POP.dance = localStorage.getItem('ccg-pop-dance') !== '0'; POP.coach = localStorage.getItem('ccg-pop-coach') === '1'; } catch (e) {}
const POP_BPM = 124, POP_BEAT = 60 / POP_BPM, POP_STEP = POP_BEAT / 4, POP_BARS = 7;

function makePopStar() {
  const g = new THREE.Group();
  const ds = m => { m.side = THREE.DoubleSide; return m; };
  const skin = M(0x6e4129, { roughness: .6 }), top = M(0x067a76, { roughness: .8 });
  const jacket = ds(M(0xa00c55, { roughness: .4, metalness: .2 })), gold = M(0xffc83d, { roughness: .25, metalness: .8 });
  const shorts = ds(M(0x1230b8, { roughness: .7 })), white = M(0xfafafa, { roughness: .6 });
  const hairM = ds(M(0xf3f0ff, { roughness: .35 })), lilac = ds(M(0xb79cff, { roughness: .4 })), mint = ds(M(0x8ff2cf, { roughness: .4 }));
  const lens = M(0x2a2358, { roughness: .08, metalness: .6 }), lime = M(0xb8ff3a, { roughness: .5 }), lipM = M(0xd2366f, { roughness: .35 }), sole = M(0xff5fa2, { roughness: .5 });
  const sph = (r, mat, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), mat); m.scale.set(sx, sy, sz); return m; };
  const limb = (r0, r1, len, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 18), mat); m.position.y = -len / 2; return m; };
  const V2 = pts => pts.map(([x, y]) => new THREE.Vector2(x, y));
  const pelvis = new THREE.Group(); g.add(pelvis);
  const spine = new THREE.Group(); spine.position.y = .92; pelvis.add(spine);
  // teal tank top under a cropped magenta jacket with gold trim
  const torsoG = new THREE.Group(); torsoG.scale.z = .72; torsoG.position.y = .03; spine.add(torsoG);
  torsoG.add(new THREE.Mesh(new THREE.LatheGeometry(V2([[.0, 0], [.15, 0], [.165, .05], [.14, .2], [.13, .25], [.15, .36], [.165, .44], [.17, .5], [.12, .56], [.06, .6], [0, .6]]), 32), top));
  torsoG.add(new THREE.Mesh(new THREE.LatheGeometry(V2([[.145, .25], [.165, .36], [.18, .44], [.186, .5], [.14, .56], [.085, .59]]), 32), jacket));
  const hem = new THREE.Mesh(new THREE.TorusGeometry(.146, .01, 8, 32), gold); hem.rotation.x = Math.PI / 2; hem.position.y = .25; torsoG.add(hem);
  const zip = new THREE.Mesh(new THREE.BoxGeometry(.012, .3, .01), gold); zip.position.set(0, .41, .182); torsoG.add(zip);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(.085, .016, 8, 24), gold); collar.rotation.x = Math.PI / 2; collar.position.y = .59; torsoG.add(collar);
  // high-waist electric-blue shorts with a gold belt
  const wst = new THREE.Mesh(new THREE.LatheGeometry(V2([[.15, 0], [.19, .07], [.176, .2], [.16, .22]]), 32), shorts); wst.scale.z = .78; wst.position.y = .8; pelvis.add(wst);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(.172, .011, 8, 32), gold); belt.rotation.x = Math.PI / 2; belt.scale.y = .78; belt.position.y = .99; pelvis.add(belt);
  const buckle = new THREE.Mesh(new THREE.BoxGeometry(.04, .03, .012), gold); buckle.position.set(0, .99, .142); pelvis.add(buckle);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, .12, 16), skin); neck.position.y = .68; spine.add(neck);
  const head = new THREE.Group(); head.position.y = .83; spine.add(head);
  head.add(sph(.105, skin, .9, 1.12, 1));
  const jaw = sph(.07, skin, 1, .8, 1); jaw.position.set(0, -.06, .03); head.add(jaw);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.014, .04, 12), skin); nose.rotation.x = Math.PI / 2 - .3; nose.position.set(0, -.005, .105); head.add(nose);
  for (const sx of [-1, 1]) { const ear = sph(.022, skin, .5, 1, .8); ear.position.set(.093 * sx, 0, 0); head.add(ear); }
  const lips = sph(.022, lipM, 1.3, .45, .6); lips.position.set(0, -.058, .092); head.add(lips);
  // round mint-tinted shades with gold frames, and gold hoop earrings
  for (const sx of [-1, 1]) {
    const l = sph(.03, lens, 1.15, 1.1, .35); l.position.set(.04 * sx, .025, .1); head.add(l);
    const fr = new THREE.Mesh(new THREE.TorusGeometry(.034, .004, 8, 24), gold); fr.position.set(.04 * sx, .025, .106); head.add(fr);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(.004, .004, .11), gold); arm.position.set(.094 * sx, .03, .05); head.add(arm);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(.02, .004, 8, 20), gold); hoop.rotation.y = Math.PI / 2; hoop.position.set(.1 * sx, -.045, 0); head.add(hoop);
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(.011), gold); star.position.set(.1 * sx, -.068, 0); head.add(star);
    const strand = new THREE.Mesh(new THREE.CylinderGeometry(.008, .004, .2, 8), sx < 0 ? mint : lilac); strand.position.set(.09 * sx, -.07, .045); strand.rotation.z = .05 * sx; head.add(strand);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(.03, .006, .006), gold); bridge.position.set(0, .03, .108); head.add(bridge);
  // platinum hair: cap, two high puffs with pastel scrunchies and long mint/lilac-tipped pigtails
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.113, 32, 20, 0, Math.PI * 2, 0, Math.PI * .58), hairM); cap.scale.set(.95, 1.1, 1.06); cap.rotation.x = -.42; cap.position.set(0, .012, -.012); head.add(cap);
  const back = sph(.1, hairM, .95, 1.05, .9); back.position.set(0, -.02, -.04); head.add(back);
  const tailR = u => u < .05 ? .03 + u * .3 : u < .3 ? .045 : .045 * Math.cos(Math.min(1, (u - .3) / .27) * Math.PI / 2);
  const seg = (u0, u1, mat) => { const pts = []; for (let i = 0; i <= 6; i++) { const u = u0 + (u1 - u0) * i / 6; pts.push(new THREE.Vector2(Math.max(0, tailR(u)), -u)); } return new THREE.Mesh(new THREE.LatheGeometry(pts, 14), mat); };
  const tails = [];
  for (const sx of [-1, 1]) {
    const tg = new THREE.Group(); tg.position.set(.082 * sx, .105, -.025); head.add(tg);
    tg.add(sph(.052, hairM)); tg.children[0].position.y = .035;
    const sc = new THREE.Mesh(new THREE.TorusGeometry(.046, .012, 8, 20), sx < 0 ? lilac : mint); sc.rotation.x = Math.PI / 2; sc.position.y = -.005; tg.add(sc);
    tg.add(seg(.01, .22, hairM)); tg.add(seg(.22, .4, sx < 0 ? mint : lilac)); tg.add(seg(.4, .57, sx < 0 ? lilac : mint));
    tg.userData.side = sx; tails.push(tg);
  }
  // arms: magenta jacket sleeves with gold cuffs and bracelets
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(.19 * sx, .52, 0); spine.add(sh);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.062, .058, .2, 18), jacket); sleeve.position.y = -.09; sh.add(sleeve);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(.058, .008, 8, 18), gold); cuff.rotation.x = Math.PI / 2; cuff.position.y = -.19; sh.add(cuff);
    sh.add(limb(.045, .038, .28, skin));
    const elbow = new THREE.Group(); elbow.position.y = -.28; sh.add(elbow); elbow.add(sph(.038, skin)); elbow.add(limb(.036, .028, .25, skin));
    const band = new THREE.Mesh(new THREE.TorusGeometry(.032, .006, 8, 16), gold); band.rotation.x = Math.PI / 2; band.position.y = -.2; elbow.add(band);
    const hand = new THREE.Group(); hand.position.y = -.28; elbow.add(hand); hand.add(sph(.035, skin, .8, 1.3, .55));
    arms.push({ sh, elbow, hand });
  }
  // legs: bare thighs, tall white socks with a lilac stripe, chunky white sneakers with pink soles and lime laces
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(.085 * sx, .9, 0); pelvis.add(hip);
    const sleg = new THREE.Mesh(new THREE.CylinderGeometry(.085, .082, .24, 16), shorts); sleg.position.y = -.07; hip.add(sleg);
    hip.add(limb(.072, .05, .44, skin)); hip.children[hip.children.length - 1].scale.set(.97, 1, .97);
    const knee = new THREE.Group(); knee.position.y = -.44; hip.add(knee); knee.add(sph(.05, skin)); knee.add(limb(.048, .032, .42, skin));
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(.045, .036, .26, 16), white); sock.position.y = -.29; knee.add(sock);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(.046, .007, 8, 18), lilac); stripe.rotation.x = Math.PI / 2; stripe.position.y = -.18; knee.add(stripe);
    const foot = sph(.055, white, .9, .7, 2.0); foot.position.set(0, -.435, .055); knee.add(foot);
    const sl = sph(.058, sole, .95, .25, 2.1); sl.position.set(0, -.468, .055); knee.add(sl);
    const lace = new THREE.Mesh(new THREE.BoxGeometry(.022, .012, .07), lime); lace.position.set(0, -.4, .06); knee.add(lace);
    legs.push({ hip, knee });
  }
  g.userData = { head, arms, legs, pelvis, spine, tails, pony: tails[0], cur: null, lastT: 0, baseYaw: 0, name: 'Nova Lux' };
  return shadowy(g);
}

/* Her body language. t is seconds since this move began (dance moves start on the beat); the move name picks the choreography. */
const POP_KEYS = ['py', 'px', 'pz', 'yaw', 'sx', 'sy', 'sz', 'hx', 'hy', 'hz', 'a0x', 'a0z', 'e0x', 'e0z', 'a1x', 'a1z', 'e1x', 'e1z', 'l0h', 'l0k', 'l0z', 'l1h', 'l1k', 'l1z', 'tx', 'tz'];
function posePopStar(fig, move, t, opt = {}) {
  const u = fig.userData, now = performance.now() / 1000, dt = clamp(now - (u.lastT || now), 0, .1); u.lastT = now;
  const PI = Math.PI, b = t * POP_BPM / 60, s1 = Math.sin(PI * b), c1 = Math.cos(PI * b), dip = (1 + Math.cos(2 * PI * b)) / 2;
  const T = { py: 0, px: 0, pz: 0, yaw: 0, sx: 0, sy: 0, sz: 0, hx: 0, hy: 0, hz: 0, a0x: .05, a0z: -.1, e0x: -.25, e0z: 0, a1x: .05, a1z: .1, e1x: -.25, e1z: 0, l0h: 0, l0k: 0, l0z: 0, l1h: 0, l1k: 0, l1z: 0, tx: 0, tz: 0 };
  let spin = 0, rate = 14;
  const bend = (leg, a) => { T['l' + leg + 'h'] = -a; T['l' + leg + 'k'] = 2 * a; };
  const handsOnHips = () => { T.a0x = -.05; T.a0z = -.5; T.e0x = -1.4; T.e0z = .55; T.a1x = -.05; T.a1z = .5; T.e1x = -1.4; T.e1z = -.55; };
  const look = opt.look || 0; T.hy = look * .8; T.sy = look * .15;
  switch (move) {
    case 'wave': // arrival: a big wave, other hand on hip
      bend(0, .1 + .08 * dip); bend(1, .1 + .08 * dip);
      T.a1x = -.2; T.a1z = 2.35; T.e1x = -.3; T.e1z = Math.sin(now * 9) * .55 - .2;
      T.a0z = -.5; T.e0x = -1.4; T.e0z = .55; T.pz = .07; T.sz = -.06; T.hz = -.1; T.tz = .12 * Math.sin(now * 3); break;
    case 'steptouch': case 'steptouch2': { // side step + toe-touch on every beat, arm pumps alternating
      const w = -c1, f0 = Math.pow((1 - w) / 2, 2), f1 = Math.pow((1 + w) / 2, 2);
      T.px = .11 * w; T.pz = .06 * w; T.yaw = -.2 * c1;
      T.l0h = -(.14 + .5 * f0); T.l0k = .28 + .9 * f0; T.l0z = -.3 * f0; T.l1h = -(.14 + .5 * f1); T.l1k = .28 + .9 * f1; T.l1z = .3 * f1;
      if (move === 'steptouch') { T.a1x = -1.3 - .7 * c1; T.e1x = -1.2 - .4 * c1; T.a0x = -1.3 + .7 * c1; T.e0x = -1.2 + .4 * c1; T.a0z = -.3; T.a1z = .3; }
      else { T.a1x = -2.4 - .4 * c1; T.a1z = .45; T.e1x = -.4; T.a0x = -2.4 + .4 * c1; T.a0z = -.45; T.e0x = -.4; }
      T.sz = -.06 * w; T.sy = .12 * c1 + look * .15; T.hz = .08 * w; T.py = -.02 * dip; T.tx = .12 * dip; T.tz = .22 * c1; break; }
    case 'buildup': { // arms alternate overhead and she bounces higher as the riser climbs
      const amp = clamp(t / (4 * POP_BEAT), 0, 1), s2 = Math.sin(2 * PI * b), hop = Math.abs(Math.sin(PI * b));
      bend(0, .18 + .16 * (1 - hop)); bend(1, .18 + .16 * (1 - hop)); T.py = (.012 + .06 * amp) * hop;
      T.a0x = -2.4 + .45 * s2; T.a0z = -.4; T.e0x = -.5 - .5 * s2; T.a1x = -2.4 - .45 * s2; T.a1z = .4; T.e1x = -.5 + .5 * s2;
      T.sx = -.08; T.hx = -.1 + .08 * dip; T.sz = .06 * s1; T.tx = .2 + .2 * amp * dip; T.tz = .3 + .3 * amp; break; }
    case 'hipsway': case 'hipsway2': { // slow hip sway with a body roll through chest and head (hipsway2: double time, other arm up)
      const r = move === 'hipsway' ? PI * b : 2 * PI * b, S = Math.sin(r), sg = move === 'hipsway2' ? -1 : 1;
      T.px = .09 * S * sg; T.pz = .14 * S * sg; T.sz = -.1 * S * sg; T.sx = .22 * Math.sin(r - 1.5); T.hx = .16 * Math.sin(r - 2.7); T.yaw = .22 * S * sg;
      bend(0, .3 + .16 * S * sg); bend(1, .3 - .16 * S * sg);
      const up = sg > 0 ? 0 : 1, dn = 1 - up, oz = i => i === 0 ? -1 : 1; // oz: which way is "outward" for each arm
      T['a' + up + 'x'] = -2.1 + .35 * Math.sin(r - .6); T['a' + up + 'z'] = .55 * oz(up); T['e' + up + 'x'] = -.6 + .3 * S; T['e' + up + 'z'] = 0;
      T['a' + dn + 'x'] = -.05; T['a' + dn + 'z'] = .5 * oz(dn); T['e' + dn + 'x'] = -1.4; T['e' + dn + 'z'] = -.55 * oz(dn);
      T.hz = -.1 * S; T.tx = .15; T.tz = .3 * S; break; }
    case 'spin': { // one full pirouette in two beats, knee tucked, arms out
      const k = clamp(t / (2 * POP_BEAT), 0, 1); spin = (k * k * (3 - 2 * k)) * 2 * PI;
      T.a0x = -.2; T.a0z = -1.4; T.e0x = -.2; T.a1x = -.2; T.a1z = 1.4; T.e1x = -.2; T.l0h = -.06; T.l0k = .12; T.l1h = -1.0; T.l1k = 1.7; T.sx = .05; T.hx = -.08;
      T.tx = .5; T.tz = .9; rate = 30; break; }
    case 'claps': { // arms-up claps on every beat with little hops
      const op = (1 - dip), hp = Math.abs(Math.sin(PI * b));
      T.a0x = -2.75; T.a1x = -2.75; T.a0z = -.12 - .5 * op; T.a1z = .12 + .5 * op; T.e0x = -.3 - .3 * op; T.e1x = -.3 - .3 * op;
      bend(0, .16 + .2 * (1 - hp)); bend(1, .16 + .2 * (1 - hp)); T.py = .05 * hp; T.sx = -.1; T.hx = -.12 + .1 * dip; T.hz = .08 * c1; T.tx = .25; T.tz = .25 + .3 * op; break; }
    case 'final': { // the closing pose: one hand to the sky, one on the hip, weight on one leg
      const punch = Math.exp(-t * 6), pulse = .015 * Math.sin(now * 5);
      T.l0h = -.04; T.l0k = .08; T.l1h = -.35; T.l1k = .3; T.l1z = .28; T.px = -.07; T.pz = .13; T.sz = -.1 - .05 * punch; T.sx = -.06 + .1 * punch + pulse; T.yaw = -.3;
      T.a1x = -2.85; T.a1z = .35; T.e1x = -.12; T.a0x = -.05; T.a0z = -.55; T.e0x = -1.45; T.e0z = .6; T.hz = .16; T.hx = -.12; T.tx = .1; T.tz = .25; break; }
    case 'coach_tempo': { // metronome arm: forearm swings side to side, count the rhythm
      bend(0, .08); bend(1, .08); T.a1x = -.55; T.a1z = .25; T.e1x = -1.55; T.e1z = Math.sin(t * 5.5) * .7; T.a0z = -.45; T.e0x = -1.4; T.e0z = .55; T.hx = .05 + .05 * Math.sin(t * 11); T.pz = .05; break; }
    case 'coach_timing': { // taps her wrist watch: watch the needle and wait for it
      bend(0, .08); bend(1, .08); T.a0x = -1.15; T.a0z = -.15; T.e0x = -1.35; T.a1x = -1.0; T.a1z = .3; T.e1x = -1.5 + .12 * Math.sin(t * 9); T.e1z = .85; T.hx = .1; T.hz = .06; break; }
    case 'coach_club': { // hands apart, measuring the yardage
      const o = .1 * Math.sin(t * 3.2); bend(0, .08); bend(1, .08);
      T.a0x = -1.35; T.a0z = -.4 - o; T.e0x = -.4; T.a1x = -1.35; T.a1z = .4 + o; T.e1x = -.4; T.hx = -.05; break; }
    case 'coach_cheer': { // fist pump
      const p = Math.abs(Math.sin(t * 8)); bend(0, .1 + .12 * (1 - p)); bend(1, .1 + .12 * (1 - p)); T.py = .035 * p;
      T.a1x = -2.7 + .15 * p; T.a1z = .3; T.e1x = -.3 - .6 * (1 - p); T.a0z = -.5; T.e0x = -1.4; T.e0z = .55; T.hx = -.12; T.hz = -.08; T.tz = .3 * p; T.tx = .2; break; }
    case 'coach_point': { // points the way forward
      bend(0, .08); bend(1, .08); T.a0x = -1.45; T.a0z = -.1; T.e0x = -.1; T.a1z = .5; T.e1x = -1.4; T.e1z = -.55; T.sy = -.12 + look * .15; T.hy = -.2 + look * .8; T.sz = .03; break; }
    case 'coach_nod': { // nice one: a thumbs-up arm and a nod
      bend(0, .08); bend(1, .08); T.a1x = -.9; T.a1z = .35; T.e1x = -1.95; T.a0z = -.5; T.e0x = -1.4; T.e0z = .55; T.hx = .12 * Math.sin(t * 7); T.pz = .06; break; }
    default: // 'idle' / 'coach_idle': hands on hips, a gentle bounce to a slow count
      bend(0, .1 + .05 * Math.sin(now * 1.7)); bend(1, .1 + .05 * Math.sin(now * 1.7));
      handsOnHips(); T.pz = .05 * Math.sin(now * .9); T.sz = -.03 * Math.sin(now * .9); T.tz = .1 * Math.sin(now * 1.3); T.tx = .05;
      if (move === 'idle') { T.sx = .03; T.pz = .05; }
  }
  if (!u.cur) u.cur = Object.assign({}, T);
  const kk = 1 - Math.exp(-dt * rate), c = u.cur;
  for (const key of POP_KEYS) c[key] += (T[key] - c[key]) * kk;
  const [A0, A1] = u.arms, [L0, L1] = u.legs;
  // keep the lowest foot on the floor: lower the pelvis by however much her legs are folded
  const drop = (h, k, z) => .89 - (.44 * Math.cos(h) + .45 * Math.cos(h + k)) * Math.cos(z);
  const ground = Math.min(drop(c.l0h, c.l0k, c.l0z), drop(c.l1h, c.l1k, c.l1z));
  u.pelvis.position.set(c.px, -ground + c.py, 0); u.pelvis.rotation.z = c.pz;
  u.spine.rotation.set(c.sx, c.sy, c.sz); u.head.rotation.set(c.hx, c.hy, c.hz);
  A0.sh.rotation.set(c.a0x, 0, c.a0z); A0.elbow.rotation.set(c.e0x, 0, c.e0z); A1.sh.rotation.set(c.a1x, 0, c.a1z); A1.elbow.rotation.set(c.e1x, 0, c.e1z);
  L0.hip.rotation.set(c.l0h, 0, c.l0z - c.pz); L0.knee.rotation.x = c.l0k; L1.hip.rotation.set(c.l1h, 0, c.l1z - c.pz); L1.knee.rotation.x = c.l1k;
  for (const tg of u.tails) tg.rotation.set(c.tx, 0, tg.userData.side * (.28 + c.tz * .6));
  fig.rotation.y = u.baseYaw + c.yaw + spin;
}

/* ---- Nova Lux's original track: "Glitter Putt" (~124 BPM, D minor-ish dance-pop). Built live in WebAudio. ----
   Bar 0 intro groove + arp, bar 1 build (snare roll, riser, kick drops out), bars 2-5 the drop with the hook, bar 6 final hit. */
const PM = { on: false, timer: null, step: 0, next: 0, t0: 0, n: null, starts: 0, stops: 0, scheduled: 0, lastStop: 0 };
const POP_TOTAL_STEPS = POP_BARS * 16;
const popMidi = n => 440 * Math.pow(2, (n - 69) / 12);
let popNoiseBuf = null;
function popNoiseBuffer() {
  if (!popNoiseBuf) { const n = Math.floor(AC.sampleRate * 1.5), b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; popNoiseBuf = b; }
  return popNoiseBuf;
}
function pmNoise(t, dur, vol, ftype, freq, q, out, f2) {
  const s = AC.createBufferSource(); s.buffer = popNoiseBuffer(); const f = AC.createBiquadFilter(); f.type = ftype; f.Q.value = q || .7; f.frequency.setValueAtTime(freq, t);
  if (f2) f.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .003); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * .4); s.stop(t + dur + .03);
}
function pmOsc(t, type, freq, dur, vol, out, o = {}) {
  const os = AC.createOscillator(); os.type = type; os.frequency.setValueAtTime(freq, t); if (o.f2) os.frequency.exponentialRampToValueAtTime(o.f2, t + (o.fd || dur)); if (o.detune) os.detune.value = o.detune;
  const g = AC.createGain(), a = o.a || .005, r = o.r || .05; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + a);
  g.gain.exponentialRampToValueAtTime(Math.max(.0002, vol * (o.sus == null ? .001 : o.sus)), t + Math.max(a + .01, dur)); g.gain.linearRampToValueAtTime(.0001, t + dur + r);
  let tail = os;
  if (o.lp) { const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q || 1; f.frequency.setValueAtTime(o.lp, t); f.frequency.exponentialRampToValueAtTime(o.lp2 || o.lp, t + dur); os.connect(f); tail = f; }
  tail.connect(g); g.connect(out); if (o.send) g.connect(o.send);
  if (o.vib) { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = 5.5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.vib, t + .18); l.connect(lg); lg.connect(os.detune); l.start(t); l.stop(t + dur + r + .02); }
  os.start(t); os.stop(t + dur + r + .02);
}
const pmKick = (t, v, out) => { pmOsc(t, 'sine', 150, .3, v * .95, out, { f2: 42, fd: .12, a: .002, r: .02 }); pmNoise(t, .015, v * .22, 'highpass', 2500, .7, out); };
const pmClap = (t, v, out) => { for (let k = 0; k < 3; k++) pmNoise(t + k * .011, k === 2 ? .2 : .02, v * .5, 'bandpass', 1500, .9, out); pmOsc(t, 'triangle', 200, .1, v * .3, out, { f2: 140 }); };
const pmHat = (t, v, out, open) => pmNoise(t, open ? .2 : .045, v, 'highpass', 7500, .7, out);
const pmBass = (t, m, dur, v, out) => { const f = popMidi(m); pmOsc(t, 'sawtooth', f, dur, v * .8, out, { a: .004, sus: .5, r: .04, lp: 700, lp2: 220 }); pmOsc(t, 'sine', f, dur, v, out, { a: .004, sus: .8, r: .04 }); };
function pmStab(t, notes, dur, v, out, o = {}) { for (const n of notes) for (const d of [-8, 8]) pmOsc(t, 'sawtooth', popMidi(n), dur, v, out, { detune: d, a: o.a || .006, sus: o.sus == null ? .35 : o.sus, r: o.r || .12, lp: o.lp || 3200, lp2: o.lp2 || 900 }); }
const pmLead = (t, m, dur, v, out, send) => { const f = popMidi(m); pmOsc(t, 'square', f, dur, v, out, { a: .01, sus: .75, r: .07, lp: 4200, lp2: 2400, vib: 9, send }); pmOsc(t, 'sawtooth', f, dur, v * .8, out, { detune: 7, a: .01, sus: .75, r: .07, lp: 4200, lp2: 2400, send }); };
const pmPluck = (t, m, v, out, send) => pmOsc(t, 'square', popMidi(m), .16, v, out, { a: .002, sus: .02, r: .03, lp: 3500, lp2: 600, send });
function pmVox(t, m, kind, v, out, send) { // an original little vocal chop: "oh" / "hey" made from a saw and two formant filters (no words, no sample)
  const f = popMidi(m), dur = kind === 'hey' ? .2 : .3, os = AC.createOscillator(); os.type = 'sawtooth'; os.frequency.setValueAtTime(f * .96, t); os.frequency.linearRampToValueAtTime(f, t + .04);
  const f1 = AC.createBiquadFilter(), f2 = AC.createBiquadFilter(), g2 = AC.createGain(), mix = AC.createGain(), env = AC.createGain();
  f1.type = f2.type = 'bandpass'; f1.Q.value = f2.Q.value = 5; g2.gain.value = .6;
  if (kind === 'hey') { f1.frequency.setValueAtTime(450, t); f1.frequency.linearRampToValueAtTime(650, t + dur); f2.frequency.setValueAtTime(2100, t); f2.frequency.linearRampToValueAtTime(1800, t + dur); pmNoise(t, .05, v * .4, 'highpass', 3000, .7, out); }
  else { f1.frequency.setValueAtTime(520, t); f1.frequency.linearRampToValueAtTime(450, t + dur); f2.frequency.value = 900; }
  os.connect(f1); os.connect(f2); f1.connect(mix); f2.connect(g2); g2.connect(mix); mix.connect(env); env.connect(out); if (send) env.connect(send);
  env.gain.setValueAtTime(.0001, t); env.gain.linearRampToValueAtTime(v, t + .02); env.gain.setValueAtTime(v, t + dur * .6); env.gain.linearRampToValueAtTime(.0001, t + dur);
  os.start(t); os.stop(t + dur + .03);
}
function pmRiser(t, dur, out) {
  const s = AC.createBufferSource(); s.buffer = popNoiseBuffer(); s.loop = true; const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.5; f.frequency.setValueAtTime(500, t); f.frequency.exponentialRampToValueAtTime(7000, t + dur);
  const g = AC.createGain(); g.gain.setValueAtTime(.01, t); g.gain.linearRampToValueAtTime(.3, t + dur - .02); g.gain.linearRampToValueAtTime(.0001, t + dur + .02);
  s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + dur + .05);
}
const POP_CH = [{ root: 50, up: [53, 57, 60, 64] }, { root: 43, up: [58, 62, 65, 72] }, { root: 46, up: [62, 65, 69, 72] }, { root: 45, up: [55, 62, 64, 69] }]; // Dm9, Gm11, Bbmaj9, A7sus4
const POP_PROG = [0, 1, 0, 2, 1, 3, 0];
const POP_HOOK = { 2: [[0, 74, 2], [2, 76, 1], [3, 77, 3], [7, 76, 1], [8, 74, 2], [10, 72, 2], [12, 69, 4]], 3: [[0, 74, 2], [2, 72, 1], [3, 70, 3], [7, 72, 1], [8, 74, 2], [10, 77, 2], [12, 74, 4]],
  4: [[0, 77, 2], [2, 79, 1], [3, 82, 3], [7, 79, 1], [8, 77, 2], [10, 74, 2], [12, 70, 4]], 5: [[0, 76, 2], [2, 74, 1], [3, 69, 3], [6, 74, 2], [8, 76, 2], [10, 79, 2], [12, 81, 3], [15, 81, 1]] };
const POP_BASS = [[0, 0, 2], [3, 0, 2], [6, 12, 1], [8, 0, 2], [10, 7, 2], [12, 0, 1], [14, 12, 1]];
const POP_STAB = [[0, 2], [3, 1.5], [6, 1], [10, 2], [13, 1.5]];
function popScheduleStep(s, t) {
  const bar = Math.floor(s / 16), st = s % 16, n = PM.n, ST = POP_STEP, ch = POP_CH[POP_PROG[bar]], drop = bar >= 2 && bar <= 5;
  const kick = st % 4 === 0 && (bar !== 1 || st < 12) && (bar !== 6 || st === 0);
  if (kick) { pmKick(t, .9, n.drum); n.chord.gain.cancelScheduledValues(t); n.chord.gain.setValueAtTime(.25, t); n.chord.gain.linearRampToValueAtTime(1, t + .22); } // side-chain pump
  if (bar === 1) { // build: snare roll that tightens, hats on every 16th, noise riser
    if ([0, 4, 8, 10, 12, 13, 14, 15].includes(st)) pmClap(t, .25 + .55 * st / 15, n.drum);
    pmHat(t, .08 + st * .012, n.drum, false); if (st === 0) pmRiser(t, 16 * ST, n.fx);
    if (st % 2 === 0) pmBass(t, ch.root, ST * 1.8, .12 + st * .012, n.bass);
  } else if (bar === 6) {
    if (st === 0) { pmClap(t, .9, n.drum); pmHat(t, .5, n.fx, true); pmNoise(t, 1.4, .35, 'highpass', 5000, .5, n.fx); pmBass(t, ch.root, POP_BEAT * 1.6, .45, n.bass); pmStab(t, [...ch.up, ch.root + 12], POP_BEAT * 1.4, .06, n.chord, { sus: .6, lp: 4200, lp2: 1800, r: .3 }); pmLead(t, 74, POP_BEAT * 1.6, .1, n.lead, n.send); pmLead(t, 86, POP_BEAT * 1.6, .035, n.lead, n.send); pmVox(t, 74, 'hey', .5, n.lead, n.send); }
  } else {
    if (st === 4 || st === 12) pmClap(t, bar === 0 ? .5 : 1, n.drum);
    if (st % 4 === 2) pmHat(t, drop ? .45 : .3, n.drum, true); else if (drop && st % 2 === 1) pmHat(t, .13, n.drum, false);
    for (const [bs, semi, len] of POP_BASS) if (bs === st) pmBass(t, ch.root + semi, ST * len * .9, .42, n.bass);
  }
  if (bar === 2 && st === 0) { pmNoise(t, 1.5, .4, 'highpass', 5000, .5, n.fx); pmVox(t, 77, 'hey', .5, n.lead, n.send); } // the drop lands
  if (bar <= 1) { // pad + arpeggiated plucks
    if (st === 0) pmStab(t, ch.up, 16 * ST, .035, n.chord, { a: .35, sus: .8, r: .3, lp: 900 + bar * 900, lp2: 1800 + bar * 2500 });
    if (st % 2 === 0) pmPluck(t, ch.up[(st / 2) % ch.up.length] + 12, .09 + bar * .02, n.chord, n.send);
  }
  if (drop) {
    for (const [ss, len] of POP_STAB) if (ss === st) pmStab(t, ch.up, ST * len * 1.2, .05, n.chord, { sus: .3 });
    for (const [ns, m, len] of POP_HOOK[bar]) if (ns === st) pmLead(t, m, ST * len * .95, .1, n.lead, n.send);
    if ((bar === 3 || bar === 4) && (st === 8 || st === 10)) pmVox(t, st === 8 ? 69 : 72, 'oh', .45, n.lead, n.send);
    if (bar === 2 && st === 14 || bar === 5 && st === 14) pmVox(t, 74, 'hey', .45, n.lead, n.send);
  }
  PM.scheduled++;
}
function popMusicPump() {
  if (!PM.on || !AC) return;
  while (PM.step < POP_TOTAL_STEPS && PM.next < AC.currentTime + .4) { popScheduleStep(PM.step, PM.next); PM.next += POP_STEP; PM.step++; }
  if (PM.step >= POP_TOTAL_STEPS && AC.currentTime > PM.next + 2.5) popMusicStop(.1);
}
function popMusicStart(delay) {
  audioInit(); if (!AC) return false;
  try { if (AC.state === 'suspended') AC.resume(); } catch (e) {}
  popMusicStop(0);
  const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.knee.value = 12; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .2;
  const bus = AC.createGain(); bus.gain.value = .9; comp.connect(bus); bus.connect(master);
  const dly = AC.createDelay(1); dly.delayTime.value = POP_STEP * 3; const fb = AC.createGain(); fb.gain.value = .3; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  const send = AC.createGain(); send.gain.value = .28; send.connect(dly); dly.connect(lp); lp.connect(fb); fb.connect(dly); lp.connect(comp);
  const mk = () => { const g = AC.createGain(); g.connect(comp); return g; };
  PM.n = { comp, bus, send, dly, drum: mk(), bass: mk(), chord: mk(), lead: mk(), fx: mk() };
  PM.t0 = AC.currentTime + (delay || .1); PM.next = PM.t0; PM.step = 0; PM.scheduled = 0; PM.on = true; PM.starts++;
  clearInterval(PM.timer); PM.timer = setInterval(popMusicPump, 25); popMusicPump();
  return true;
}
function popMusicStop(fade = .15) {
  clearInterval(PM.timer); PM.timer = null; const n = PM.n; if (!PM.on && !n) return;
  PM.on = false; PM.stops++; PM.n = null; PM.lastStop = performance.now();
  if (n && AC) { try { n.bus.gain.cancelScheduledValues(AC.currentTime); n.bus.gain.setValueAtTime(n.bus.gain.value, AC.currentTime); n.bus.gain.linearRampToValueAtTime(0, AC.currentTime + Math.max(.02, fade)); } catch (e) {}
    setTimeout(() => { try { n.bus.disconnect(); n.comp.disconnect(); n.dly.disconnect(); } catch (e) {} }, Math.max(60, fade * 1000 + 80)); }
}

/* ---- speech bubble for Nova Lux (separate from Daisy's) ---- */
const popBub = { text: '', until: 0, fig: null, who: 'Nova Lux' };
function popSay(text, secs, fig, who) { popBub.text = text; popBub.until = performance.now() / 1000 + secs; popBub.fig = fig || null; popBub.who = who || 'Nova Lux'; }
function popBubbleUpdate() {
  const el = $('popBubble'), now = performance.now() / 1000, okState = G.state !== 'title' && G.state !== 'card' && G.state !== 'drive';
  if (popBub.until > now && okState) {
    $('popBubbleText').textContent = popBub.text; $('popWho').textContent = popBub.who;
    let placed = false; el.classList.remove('hidden', 'dock');
    if (popBub.fig && popBub.fig.visible) {
      const hp = new V3(); popBub.fig.userData.head.getWorldPosition(hp); hp.y += .4; const p = project(hp), w = el.offsetWidth, h = el.offsetHeight + 12;
      if (!p.behind && p.x > w / 2 + 8 && p.x < innerWidth - w / 2 - 8 && p.y - h > 8 && p.y < innerHeight - 20) { el.style.left = p.x + 'px'; el.style.top = p.y + 'px'; placed = true; }
    }
    if (!placed) { el.classList.add('dock'); el.style.left = '50%'; el.style.top = '14px'; }
  } else el.classList.add('hidden');
}

/* ---- the dance break ---- */
const PD = { on: false, fig: null, disc: null, t0: 0, pre: .9, next: null, count: 0, skipped: false, pos: new V3(), flags: {} };
const POP_CHOREO = [[0, 4, 'steptouch'], [4, 8, 'buildup'], [8, 12, 'hipsway'], [12, 16, 'steptouch2'], [16, 18, 'spin'], [18, 20, 'hipsway2'], [20, 24, 'claps'], [24, 28, 'final']];
const POP_CAM = { az: [[-2, .25], [0, .3], [4, -.6], [8, -.2], [12, .75], [16, 1.0], [18, .2], [20, -.5], [24, 0], [28, 0]], rad: [[-2, 6.2], [0, 4.4], [4, 3.9], [7.6, 4.4], [8, 3.3], [12, 3.6], [16, 2.7], [18, 3.8], [20, 3.4], [24, 2.8], [28, 2.5]],
  h: [[-2, .9], [4, 1.25], [8, .9], [16, 1.5], [20, .6], [24, 1.2], [28, 1.4]] };
const popKF = (arr, b) => { if (b <= arr[0][0]) return arr[0][1]; for (let i = 1; i < arr.length; i++) if (b <= arr[i][0]) { const [b0, v0] = arr[i - 1], [b1, v1] = arr[i], k = (b - b0) / (b1 - b0); return v0 + (v1 - v0) * k * k * (3 - 2 * k); } return arr[arr.length - 1][1]; };
const PC = { pts: null, vel: null, n: 0, ground: 0 };
function popStageInit() {
  if (!PD.fig) { PD.fig = makePopStar(); PD.fig.visible = false; scene.add(PD.fig); }
  if (!PD.disc) {
    const grp = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xff4fa3, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false });
    const d = new THREE.Mesh(new THREE.CircleGeometry(1.9, 48), mat), r = new THREE.Mesh(new THREE.RingGeometry(1.95, 2.3, 48), mat); d.rotation.x = r.rotation.x = -Math.PI / 2; grp.add(d, r); grp.visible = false; grp.userData.mat = mat; PD.disc = grp; scene.add(grp);
  }
  if (!PC.pts) {
    const N = 180, geo = new THREE.BufferGeometry(), col = new Float32Array(N * 3), palette = [0xff4fa3, 0x8ff2cf, 0xb79cff, 0xffc83d, 0x2f5bff, 0xffffff], c = new THREE.Color();
    for (let i = 0; i < N; i++) { c.setHex(palette[i % palette.length]); col.set([c.r, c.g, c.b], i * 3); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    PC.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: .07, vertexColors: true, transparent: true, depthWrite: false })); PC.pts.frustumCulled = false; PC.pts.visible = false; PC.vel = new Float32Array(N * 3); PC.n = N; scene.add(PC.pts);
  }
}
function popConfetti(cx, cy, cz) {
  const p = PC.pts.geometry.attributes.position.array; PC.ground = cy; PC.pts.visible = true;
  for (let i = 0; i < PC.n; i++) { const a = Math.random() * 6.283, r = Math.random() * .6; p[i * 3] = cx + Math.cos(a) * r; p[i * 3 + 1] = cy + 2.3 + Math.random() * .5; p[i * 3 + 2] = cz + Math.sin(a) * r;
    const sp = 1 + Math.random() * 2.6; PC.vel[i * 3] = Math.cos(a) * sp; PC.vel[i * 3 + 1] = 1 + Math.random() * 4; PC.vel[i * 3 + 2] = Math.sin(a) * sp; }
  PC.pts.geometry.attributes.position.needsUpdate = true;
}
function popConfettiTick(dt) {
  if (!PC.pts || !PC.pts.visible) return; const p = PC.pts.geometry.attributes.position.array, v = PC.vel;
  for (let i = 0; i < PC.n; i++) { const k = i * 3; if (p[k + 1] <= PC.ground + .02) continue; v[k + 1] -= 6 * dt; v[k] *= 1 - .8 * dt; v[k + 2] *= 1 - .8 * dt; p[k] += v[k] * dt; p[k + 1] += v[k + 1] * dt; p[k + 2] += v[k + 2] * dt; if (p[k + 1] < PC.ground + .02) p[k + 1] = PC.ground + .02; }
  PC.pts.geometry.attributes.position.needsUpdate = true;
}
function popDanceStart(next) {
  if (PD.on) return false;
  try {
    popStageInit(); const pin = H.pinV, up = new V3(0, 1, 0);
    let dir = new V3(G.shotFrom.x - pin.x, 0, G.shotFrom.z - pin.z);
    if (dir.length() < 3) dir = fwdOf(cam.yaw).multiplyScalar(-1); dir.setY(0).normalize();
    let pos = null; for (const a of [0, .5, -.5, 1, -1, 1.6, -1.6]) { const d = dir.clone().applyAxisAngle(up, a), p = pin.clone().addScaledVector(d, 2.7), sf = surfAt(p.x, p.z); if (sf !== 'water' && sf !== 'ob') { pos = p; dir = d; break; } }
    if (!pos) pos = pin.clone().addScaledVector(dir, 2.7);
    pos.y = heightAt(pos.x, pos.z); PD.pos.copy(pos);
    const f = PD.fig; f.userData.baseYaw = Math.atan2(dir.x, dir.z); f.userData.cur = null; f.position.copy(pos); f.scale.setScalar(.001); f.visible = true; f.rotation.y = f.userData.baseYaw;
    PD.disc.position.set(pos.x, pos.y + .07, pos.z); PD.disc.visible = true;
    if (PopCoach.active && PopCoach.fig) PopCoach.fig.visible = false;
    bubble.until = 0; popBub.until = 0; PD.flags = {}; PD.next = next || null; PD.skipped = false; PD.on = true; G.state = 'dance'; touchMode('none');
    $('danceSkip').classList.remove('hidden'); G.msgT = 0; $('msg').style.opacity = 0;
    posePopStar(f, 'wave', 0, {}); PD.t0 = performance.now(); popMusicStart(PD.pre);
    popSay('That putt deserves a party!', 2.2, f, 'Nova Lux');
    return true;
  } catch (e) { console.error('dance break failed', e); PD.on = false; if (G.state === 'dance') G.state = 'idle'; $('danceSkip').classList.add('hidden'); popMusicStop(0); const n = next; if (n) n(); return false; }
}
function popDanceTick() {
  const tw = (performance.now() - PD.t0) / 1000, tm = tw - PD.pre, b = tm / POP_BEAT, f = PD.fig, pos = PD.pos;
  if (tm >= POP_BARS * 4 * POP_BEAT + .15) return popDanceEnd(false);
  let move = 'wave', ts = tw; if (tm > -.3) { move = 'idle'; ts = 0; }
  if (tm >= 0) { const seg = POP_CHOREO.find(s => b >= s[0] && b < s[1]) || POP_CHOREO[POP_CHOREO.length - 1]; move = seg[2]; ts = (b - seg[0]) * POP_BEAT; }
  const k = clamp(tw / .45, 0, 1), sc = 1 + 2.70158 * Math.pow(k - 1, 3) + 1.70158 * Math.pow(k - 1, 2); f.scale.setScalar(Math.max(.001, sc));
  // her head turns toward the camera
  const ang = Math.atan2(cam.pos.x - pos.x, cam.pos.z - pos.z) - f.rotation.y, look = clamp(wrap(ang), -1.1, 1.1);
  posePopStar(f, move, ts, { look }); f.position.set(pos.x, pos.y, pos.z);
  // stage disc pulses on the beat and changes colour each bar
  const pulse = tm < 0 ? .25 : .25 + .35 * (1 + Math.cos(2 * Math.PI * b)) / 2, hue = (tm < 0 ? .9 : (.9 + Math.floor(Math.max(0, b) / 4) * .17) % 1);
  PD.disc.userData.mat.opacity = pulse; PD.disc.userData.mat.color.setHSL(hue, 1, .6); PD.disc.scale.setScalar(1 + .06 * (1 + Math.cos(2 * Math.PI * b)) / 2);
  const fl = PD.flags;
  if (b >= 8 && !fl.c1) { fl.c1 = 1; popConfetti(pos.x, pos.y, pos.z); popSay('Hey! Drop it!', 1.6, f); }
  if (b >= 20 && !fl.l2) { fl.l2 = 1; popSay('Everybody clap!', 1.8, f); }
  if (b >= 24 && !fl.c2) { fl.c2 = 1; popConfetti(pos.x, pos.y, pos.z); popSay('Thank you, golfers!', 2.2, f); }
  popConfettiTick(.05);
  // camera: orbit and dolly around her
  const az = f.userData.baseYaw + popKF(POP_CAM.az, b), R = popKF(POP_CAM.rad, b), hh = popKF(POP_CAM.h, b);
  const cx = pos.x + Math.sin(az) * R, cz = pos.z + Math.cos(az) * R, cy = Math.max(pos.y + hh, heightAt(cx, cz) + .5), tx = pos.x, ty = pos.y + 1.05, tz = pos.z;
  cam.pos.set(cx, cy, cz); cam.yaw = yawTo(tx - cx, tz - cz); cam.pitch = Math.atan2(ty - cy, Math.hypot(tx - cx, tz - cz)); cam.roll = 0;
}
function popDanceEnd(skipped) {
  if (!PD.on) return; PD.on = false; popMusicStop(skipped ? .08 : .9);
  if (PD.fig) PD.fig.visible = false; if (PD.disc) PD.disc.visible = false; if (PC.pts) PC.pts.visible = false;
  $('danceSkip').classList.add('hidden'); popBub.until = 0; PD.skipped = !!skipped; PD.count++;
  if (PopCoach.active && PopCoach.fig) PopCoach.fig.visible = true;
  G.state = 'idle'; const n = PD.next; PD.next = null; if (n) n();
}
const popDanceSkip = () => popDanceEnd(true);
function popHoleHook() { if (G.holed && POP.dance) popDanceStart(holeDone); else holeDone(); }

/* ---- Coach: tips in plain golf language ---- */
function popClubOf(c) {
  if (typeof c === 'number') c = CLUBS[c]; else if (typeof c === 'string') c = CLUBS.find(x => x.name.toLowerCase() === c.toLowerCase()) || { name: c };
  c = c || { name: 'club' }; return { name: c.name, carry: c.carry || null, putter: /putter/i.test(c.name) };
}
function popBestClub(dist) { let best = 0; for (let i = 0; i < PUTTER; i++) if (CLUBS[i].carry >= dist * .92) best = i; return best; }
function popCoachTip(i) {
  const club = popClubOf(i.club), putt = club.putter, ci = CLUBS.findIndex(c => c.name === club.name);
  const power = typeof i.power === 'number' ? i.power : null, pct = power == null ? null : Math.round(power * 100);
  const err = typeof i.err === 'number' ? i.err : typeof i.acc === 'number' ? (Math.abs(i.acc) < .035 ? 0 : clamp(i.acc / .25, -1, 1)) : 0;
  const total = Math.round(i.total || 0), carry = Math.round(i.carry || i.total || 0), off = Math.round(Math.abs(i.offline || 0)), side = (i.offline || 0) > 0 ? 'right' : 'left';
  const target = i.target > 0 ? Math.round(i.target) : null, ft = y => Math.max(1, Math.round(y * 3)), A = Math.abs(err);
  const pre = i.result === 'water' ? 'Splash! ' : i.result === 'ob' ? 'Out of bounds. ' : i.tree ? 'Timber. ' : '';
  const timing = A > .75 ? { text: 'Shank! Your timing was way off the white zone. Take a breath, slow down, and stop the needle in the white zone.', move: 'coach_timing' }
    : A > .25 ? { text: err > 0 ? 'Early on the last press, so it hooked left. Wait for the needle to drop into the white zone before you click.' : 'Late on the last press, so it sliced right. Click a little sooner, as the needle comes down toward the white zone.', move: 'coach_timing' } : null;
  if (i.holed) return { text: pick(['In the hole! That is the stroke I wanted to see: smooth and unhurried.', 'Dropped it! Same pace and same routine on every putt.', 'Beautiful roll. You read the line and trusted the pace.']), move: 'coach_cheer', secs: 4.5 };
  if (putt) {
    const sug = target ? clamp(Math.round(target / (club.carry || 40) * 100), 5, 100) : null;
    let r;
    if (timing && A > .25) r = { text: (err > 0 ? 'Early again, so the putt pulled left. ' : 'Late on the click, so it leaked right. ') + 'On the green, wait for the white zone and let the ball roll straight.', move: 'coach_timing' };
    else if (i.leave != null && i.leave <= 1) r = { text: `Lovely lag putt: about ${ft(i.leave)} ft left. Tap it in next.`, move: 'coach_nod' };
    else if (i.short || (i.short == null && target && total < target * .9)) r = { text: `Short by about ${ft(i.leave || 3)} ft. ${sug ? `For a ${ft(target)} ft putt, set the power near ${sug}%.` : ''} Putts that never reach the hole never go in: be bold.`, move: 'coach_tempo' };
    else if (i.leave != null && i.leave > 2.5) r = { text: `Too firm: it ran about ${ft(i.leave)} ft past. ${sug ? `Try about ${sug}% power for that length.` : 'Ease the power back.'} Ideal pace leaves a tap-in.`, move: 'coach_tempo' };
    else r = { text: 'Good pace, just a touch off line. Check the aim arrow and the slope before you stroke it.', move: 'coach_point' };
    r.secs = 5.2; return r;
  }
  let r = null;
  if (timing) r = timing;
  else if (target && ci >= 0 && ci < PUTTER) {
    const best = popBestClub(target), exp = club.carry * (power == null ? 1 : power);
    if (exp > target * 1.25 && ci < best) r = { text: `The pin was ${target} yds. That ${club.name} carries ${club.carry}, so it flies long. A ${CLUBS[best].name} (about ${CLUBS[best].carry}) is the play from there.`, move: 'coach_club' };
    else if (exp < target * .8 && ci > best && (power == null || power > .85)) r = { text: `The pin was ${target} yds and your ${club.name} only carries ${club.carry}. Take more club: a ${CLUBS[best].name} (about ${CLUBS[best].carry}) reaches it.`, move: 'coach_club' };
  }
  if (!r && pct != null && pct < 55) r = { text: `Tempo check: only ${pct}% power. Smooth is good, but commit and accelerate through the ball. A swing that slows down loses distance.`, move: 'coach_tempo' };
  if (!r && pct != null && pct >= 98) r = { text: 'Max power every time costs control. Swing at about 90% and stay balanced: you give up little distance and find a lot more fairways.', move: 'coach_tempo' };
  if (!r) r = off > 12 ? { text: `${carry} yds, but ${off} yds ${side} of your line. Check your aim arrow before the swing, then trust the timing.`, move: 'coach_point' }
    : { text: `Solid: ${carry} yds and right on line. Keep that rhythm.`, move: err === 0 ? 'coach_cheer' : 'coach_nod' };
  r.text = pre + r.text; r.secs = Math.min(8, 3.2 + r.text.length / 24); return r;
}
const PopCoach = {
  active: false, fig: null, tips: [], last: null, follow: false, gesture: 'coach_idle', gT0: 0, gUntil: 0, _ball: new V3(1e9, 0, 0), _pend: null,
  // start(scene, position, facing): place her (a Vector3-like {x,y,z}); facing is a yaw in radians (0 faces +z) or a point {x,z} to face toward
  start(scn, position, facing) {
    if (!this.fig) this.fig = makePopStar(); const sc = scn || scene; if (this.fig.parent !== sc) sc.add(this.fig);
    this.active = true; this.fig.visible = !(PD && PD.on); this.fig.userData.cur = null; this.place(position, facing); return this.fig;
  },
  place(position, facing) {
    const f = this.fig, y = position.y != null && isFinite(position.y) ? position.y : heightAt(position.x, position.z);
    f.position.set(position.x, y, position.z);
    f.userData.baseYaw = typeof facing === 'number' ? facing : facing && facing.x != null ? Math.atan2(facing.x - position.x, facing.z - position.z) : f.userData.baseYaw;
  },
  // onShot(info): info = { club, power, acc, err, carry, total, offline, holed } (+ optional target, leave, short, result); returns the tip she shows
  onShot(info) {
    if (!this.active) return null; const tip = popCoachTip(info || {}), now = performance.now() / 1000;
    this.last = { info, text: tip.text, move: tip.move }; this.tips.push(this.last); if (this.tips.length > 50) this.tips.shift();
    this.gesture = tip.move; this.gT0 = now; this.gUntil = now + Math.min(tip.secs, 3.5); popSay(tip.text, tip.secs, this.fig, 'Nova Lux · Coach'); return tip;
  },
  stop() { this.active = false; this.follow = false; if (this.fig) { this.fig.visible = false; if (this.fig.parent) this.fig.parent.remove(this.fig); } if (popBub.who !== 'Nova Lux') popBub.until = 0; },
  nearBall() { // golf mode: stand just right of the ball, slightly ahead, turned toward the player
    const f = fwdOf(G.aimYaw), r = rightOf(G.aimYaw); let s = 1, p;
    for (let k = 0; k < 2; k++) { p = G.ball.clone().addScaledVector(r, 2.4 * s).addScaledVector(f, 1); const sf = surfAt(p.x, p.z); if (sf !== 'water' && sf !== 'ob') break; s = -1; }
    p.y = heightAt(p.x, p.z); this._ball.copy(G.ball); return { p, face: { x: cam.pos.x, z: cam.pos.z } };
  },
  tick() {
    if (!this.active || !this.fig || !this.fig.visible) return;
    if (this.follow && G.state === 'aim' && G.meter.phase === 0 && this._ball.distanceTo(G.ball) > 1) { const n = this.nearBall(); this.place(n.p, n.face); }
    const now = performance.now() / 1000, f = this.fig, ang = Math.atan2(cam.pos.x - f.position.x, cam.pos.z - f.position.z) - f.userData.baseYaw, look = clamp(wrap(ang), -1.2, 1.2);
    const g = now < this.gUntil ? this.gesture : 'coach_idle'; posePopStar(f, g, g === 'coach_idle' ? now : now - this.gT0, { look });
  },
};
function popOnHole() {
  if (!POP.coach) { if (PopCoach.active) PopCoach.stop(); return; }
  PopCoach.follow = true; const n = PopCoach.nearBall();
  if (!PopCoach.active) PopCoach.start(scene, n.p, n.face); else { PopCoach.fig.visible = !PD.on; PopCoach.place(n.p, n.face); }
  if (G.hole === 0) popSay("Hi, I'm Nova Lux, your coach. Swing away and I'll tell you what I see.", 6, PopCoach.fig, 'Nova Lux · Coach');
}
function popCoachHit(power, acc, err) { PopCoach._pend = { club: CLUBS[G.club].name, power, acc, err, from: G.shotFrom.clone(), target: G.shotStartDist, aimYaw: G.aimYaw }; }
function popCoachStop(res, dPin) {
  const p = PopCoach._pend; if (!PopCoach.active || !p) return; PopCoach._pend = null; const s = G.sim, putt = !!s.putt;
  let total = d2(G.ball, p.from); if (res === 'ob' || res === 'water') total = s.carry || total;
  const r = rightOf(p.aimYaw), off = (G.ball.x - p.from.x) * r.x + (G.ball.z - p.from.z) * r.z;
  PopCoach.onShot({ club: p.club, power: p.power, acc: p.acc, err: p.err, carry: putt ? total : (s.carry || total), total, offline: off, holed: res === 'holed', target: p.target, leave: dPin, short: putt ? (res !== 'holed' && total < p.target * .97) : undefined, result: res, shank: s.shank, tree: s.tree });
}

/* ---- per-frame hook, title toggles, skip controls ---- */
function popTick() {
  try {
    if (!PD.fig && POP.dance && G.state === 'aim') popStageInit();
    PopCoach.tick(); if (G.state === 'dance') { if (PD.on) popDanceTick(); else G.state = 'idle'; } popBubbleUpdate();
  } catch (e) { if (!popTick.err) { popTick.err = 1; console.error('popTick', e); } if (PD.on) popDanceEnd(true); }
}
function popSyncUi() {
  const d = $('popDanceBtn'), c = $('popCoachBtn');
  d.textContent = 'Dance break on putts: ' + (POP.dance ? 'On' : 'Off'); d.classList.toggle('on', POP.dance); d.setAttribute('aria-pressed', POP.dance);
  c.textContent = 'Coach: ' + (POP.coach ? 'On' : 'Off'); c.classList.toggle('on', POP.coach); c.setAttribute('aria-pressed', POP.coach);
}
$('popDanceBtn').onclick = () => { POP.dance = !POP.dance; try { localStorage.setItem('ccg-pop-dance', POP.dance ? '1' : '0'); } catch (e) {} popSyncUi(); };
$('popCoachBtn').onclick = () => { POP.coach = !POP.coach; try { localStorage.setItem('ccg-pop-coach', POP.coach ? '1' : '0'); } catch (e) {} if (!POP.coach && PopCoach.active) PopCoach.stop(); popSyncUi(); };
$('danceSkip').onclick = e => { e.stopPropagation(); popDanceSkip(); };
addEventListener('keydown', e => { if (G.state === 'dance' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape')) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) popDanceSkip(); } }, true);
popSyncUi();
window.__pop = { POP, PM, PD, PopCoach, popDanceStart, popDanceSkip, popHoleHook, posePopStar, makePopStar, popCoachTip };
