'use strict';
// The ball, the cart and Daisy (model, poses, driving the cart).

/* ---------------- Ball ---------------- */
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(.1, 24, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .35, emissive: 0x222222 }));
ballMesh.castShadow = true;
scene.add(ballMesh);
const BALL_R = .1;
const aimRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthWrite: false }));
aimRing.rotation.x = -Math.PI / 2; scene.add(aimRing);
const aimDots = [];
for (let i = 0; i < 14; i++) { const d = new THREE.Mesh(new THREE.CircleGeometry(.35, 10), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .35, depthWrite: false })); d.rotation.x = -Math.PI / 2; scene.add(d); aimDots.push(d); }

/* ---------------- The cart and Daisy ---------------- */
function makeGirl() {
  const g = new THREE.Group();
  const skin = M(0xd9a487, { roughness: .55 }), shirt = M(0xd8586e, { roughness: .95 }), skort = M(0xf2f2ee, { roughness: .9 });
  const hairM = new THREE.MeshStandardMaterial({ map: hairTex, roughness: .5, color: 0xffffff }), visorM = M(0xf7f7f7, { roughness: .6 });
  const shoe = M(0xf4f4f4, { roughness: .7 }), lens = M(0x141414, { roughness: .08, metalness: .6 });
  const sph = (r, mat, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), mat); m.scale.set(sx, sy, sz); return m; };
  const limb = (r0, r1, len, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 18), mat); m.position.y = -len / 2; return m; };
  // skeleton: pelvis -> spine (torso, arms, neck, head) and pelvis -> legs
  const pelvis = new THREE.Group(); g.add(pelvis);
  const spine = new THREE.Group(); spine.position.y = .92; pelvis.add(spine);
  const prof = [[.0, 0], [.15, 0], [.165, .05], [.14, .2], [.13, .25], [.15, .36], [.165, .44], [.17, .5], [.12, .56], [.06, .6], [0, .6]].map(([x, y]) => new THREE.Vector2(x, y));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), shirt); torso.scale.z = .72; torso.position.y = .03; spine.add(torso);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(.065, .018, 8, 24), shirt); collar.rotation.x = Math.PI / 2; collar.position.y = .62; spine.add(collar);
  const skortP = [[0, 0], [.2, 0], [.19, .08], [.165, .2], [0, .2]].map(([x, y]) => new THREE.Vector2(x, y));
  const sk = new THREE.Mesh(new THREE.LatheGeometry(skortP, 32), skort); sk.scale.z = .78; sk.position.y = .82; pelvis.add(sk);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.045, .05, .12, 16), skin); neck.position.y = .68; spine.add(neck);
  const head = new THREE.Group(); head.position.y = .83; spine.add(head);
  head.add(sph(.105, skin, .9, 1.12, 1));
  const jaw = sph(.07, skin, 1, .8, 1); jaw.position.set(0, -.06, .03); head.add(jaw);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.014, .04, 12), skin); nose.rotation.x = Math.PI / 2 - .3; nose.position.set(0, -.005, .105); head.add(nose);
  for (const sx of [-1, 1]) { const ear = sph(.022, skin, .5, 1, .8); ear.position.set(.093 * sx, 0, 0); head.add(ear); }
  const lips = sph(.022, M(0xb06a66, { roughness: .4 }), 1.3, .45, .6); lips.position.set(0, -.058, .092); head.add(lips);
  for (const sx of [-1, 1]) { const l = sph(.03, lens, 1.15, .8, .35); l.position.set(.038 * sx, .025, .1); head.add(l); }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(.025, .006, .006), lens); bridge.position.set(0, .03, .108); head.add(bridge);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.113, 32, 20, 0, Math.PI * 2, 0, Math.PI * .58), hairM); hair.scale.set(.95, 1.1, 1.06); hair.rotation.x = -.42; hair.position.set(0, .012, -.012); head.add(hair);
  const back = sph(.1, hairM, .95, 1.05, .9); back.position.set(0, -.02, -.04); head.add(back);
  const ponyP = [[0, 0], [.035, -.03], [.05, -.12], [.04, -.25], [.015, -.34], [0, -.36]].map(([x, y]) => new THREE.Vector2(x, y));
  const pony = new THREE.Mesh(new THREE.LatheGeometry(ponyP, 20), hairM); pony.position.set(0, .04, -.12); pony.rotation.x = .35; head.add(pony);
  const band = new THREE.Mesh(new THREE.TorusGeometry(.108, .012, 10, 40), visorM); band.rotation.x = Math.PI / 2 - .12; band.scale.set(.95, 1.08, 1); band.position.y = .05; head.add(band);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.11, .11, .01, 32, 1, false, -Math.PI / 2, Math.PI), visorM); brim.position.set(0, .055, .09); brim.rotation.x = .12; head.add(brim);
  // arms: shoulder -> elbow -> hand (each hand can hold a drink)
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(.19 * sx, .52, 0); spine.add(sh);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.06, .058, .14, 18), shirt); sleeve.position.y = -.05; sh.add(sleeve);
    sh.add(limb(.045, .038, .28, skin));
    const elbow = new THREE.Group(); elbow.position.y = -.28; sh.add(elbow); elbow.add(sph(.038, skin)); elbow.add(limb(.036, .028, .25, skin));
    const hand = new THREE.Group(); hand.position.y = -.28; elbow.add(hand); hand.add(sph(.035, skin, .8, 1.3, .55));
    const cup = new THREE.Group(); cup.position.set(0, -.04, .04); cup.visible = false; hand.add(cup);
    const cupBody = new THREE.Mesh(new THREE.CylinderGeometry(.045, .035, .13, 20), M(0xf6f6f2, { roughness: .4 })); cup.add(cupBody);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(.047, .047, .015, 20), M(0x2357a8, { roughness: .4 })); lid.position.y = .07; cup.add(lid);
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .12, 8), M(0xff5fa2, { roughness: .5 })); straw.position.set(.012, .12, 0); straw.rotation.z = -.15; cup.add(straw);
    arms.push({ sh, elbow, hand, cup });
  }
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(.085 * sx, .9, 0); pelvis.add(hip);
    hip.add(limb(.072, .05, .44, skin));
    const knee = new THREE.Group(); knee.position.y = -.44; hip.add(knee); knee.add(sph(.05, skin)); knee.add(limb(.048, .032, .42, skin));
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .05, 16), shoe); sock.position.y = -.4; knee.add(sock);
    const foot = sph(.05, shoe, .85, .6, 1.9); foot.position.set(0, -.45, .05); knee.add(foot);
    legs.push({ hip, knee });
  }
  g.userData = { head, arms, legs, pony, pelvis, spine, cur: null, lookYaw: 0, lookPitch: 0, lookT: -9, lastT: 0, serveSide: 1 };
  return shadowy(g);
}
/* Daisy's body language: every frame we work out where each joint wants to be for what she is doing,
   layer on breathing, glances, talking gestures and reactions, then ease every joint toward it. */
const POSE_KEYS = ['py', 'sx', 'sy', 'sz', 'hx', 'hy', 'hz', 'a0x', 'a0z', 'e0x', 'e0z', 'a1x', 'a1z', 'e1x', 'e1z', 'l0h', 'l0k', 'l1h', 'l1k', 'ponyX', 'ponyZ'];
function poseGirl(girl, mode, t, ctx = {}) {
  const u = girl.userData, now = performance.now() / 1000, dt = clamp(now - (u.lastT || now), 0, .1); u.lastT = now;
  if (mode === 'sit') mode = 'drive';
  const T = { py: 0, sx: 0, sy: 0, sz: 0, hx: 0, hy: 0, hz: 0, a0x: .05, a0z: -.08, e0x: -.2, e0z: 0, a1x: .05, a1z: .08, e1x: -.2, e1z: 0, l0h: -1.48, l0k: 1.45, l1h: -1.4, l1k: 1.55, ponyX: .35, ponyZ: 0 };
  const inCart = girl.parent === cart.group, talking = bubble.until > now && (inCart || girl === cart.girl);
  const steer = ctx.steer != null ? ctx.steer : inCart ? clamp((cart.turnRate || 0) / 1.6, -1, 1) : 0;
  const wheel = () => { // both hands on the wheel, turning it with the steering
    const a = steer * .35; T.a0x = -1.12 - a; T.a0z = .28; T.e0x = -.45; T.a1x = -1.12 + a; T.a1z = -.28; T.e1x = -.45; T.e0z = .2; T.e1z = -.2;
  };
  // where she is looking: a recent look target wins, otherwise she glances around on her own
  const looking = now - u.lookT < .6;
  const wanderY = Math.sin(now * .31 + 1.3) * .45 + Math.sin(now * .83) * .15, wanderX = Math.sin(now * .47) * .07;
  const lookY = looking ? u.lookYaw : wanderY, lookX = looking ? u.lookPitch : wanderX;
  T.hy = lookY * .75; T.sy = lookY * .22; T.hx = lookX;
  if (mode === 'drive') {
    wheel(); T.sz = steer * .07; T.hy += steer * .15;
    if (talking && Math.abs(cart.v) < 3) { // free hand talks
      T.a0x = -.75 + Math.sin(now * 3.1) * .22; T.a0z = -.12; T.e0x = -1.45 + Math.sin(now * 4.3) * .3; T.e0z = Math.sin(now * 2.7) * .35;
    }
  } else if (mode === 'wave') {
    wheel(); T.a1x = -.25; T.a1z = 2.45; T.e1x = -.3; T.e1z = Math.sin(now * 9) * .55 - .2; T.sz = .06; T.hz = -.1;
  } else if (mode === 'shake') {
    wheel(); T.a0x = -2.3; T.a0z = -.12; T.e0x = -1.25 + Math.sin(now * 15) * .35; T.e0z = 0; T.sx = .16; T.hx += .08; T.py = Math.abs(Math.sin(now * 15)) * .01;
  } else if (mode === 'serve') { // reach a drink across to the golfer
    const side = u.serveSide = lookY >= 0 ? 1 : -1;
    if (side > 0) { T.a0x = -1.12; T.a0z = .28; T.e0x = -.45; T.a1x = -1.3; T.a1z = .6; T.e1x = -.2; T.e1z = 0; }
    else { T.a1x = -1.12; T.a1z = -.28; T.e1x = -.45; T.a0x = -1.3; T.a0z = -.6; T.e0x = -.2; T.e0z = 0; }
    T.sy = lookY * .4; T.sx = .06;
  } else if (mode === 'ride') { // passenger: hangs on to the roof post, leans with the turns, arms up in the air
    T.a0x = -2.0; T.a0z = -.42; T.e0x = -.35; T.a1x = -.55; T.a1z = .15; T.e1x = -.95;
    T.sz = -(ctx.lat || 0) * .1; T.sx = -(ctx.accel || 0) * .015;
    if (ctx.air) { T.a0x = -2.9; T.a0z = -.4; T.e0x = -.15; T.a1x = -2.9; T.a1z = .4; T.e1x = -.15; T.sx = -.12; T.hx = -.25; T.hz = Math.sin(now * 8) * .1; }
    if (ctx.bump) { T.sx += ctx.bump * .3; T.py = -ctx.bump * .05; T.hx += ctx.bump * .2; }
    if (talking && !ctx.air) { T.a1x = -.7 + Math.sin(now * 3.3) * .25; T.e1x = -1.4 + Math.sin(now * 4.1) * .3; T.e1z = Math.sin(now * 2.6) * .3; }
    if (ctx.serving) { T.a1x = -1.25; T.a1z = .7; T.e1x = -.2; T.e1z = 0; T.sy = .35; T.hy = .7; }
  } else if (mode === 'run') {
    const ph = now * 10.5, s = Math.sin(ph);
    T.l0h = s * .85 - .1; T.l1h = -s * .85 - .1; T.l0k = .25 + Math.max(0, -s) * 1.5; T.l1k = .25 + Math.max(0, s) * 1.5;
    T.a0x = -s * .85; T.a1x = s * .85; T.a0z = -.12; T.a1z = .12; T.e0x = -1.5; T.e1x = -1.5;
    T.sx = .22; T.sy += s * .16; T.hy -= s * .08; T.py = Math.abs(Math.cos(ph)) * .06 - .03; T.ponyX = .35 + Math.cos(ph) * .25;
  }
  // always: breathing, a little life in the head, and talking nods
  T.sx += Math.sin(now * 1.65) * .015; T.a0x += Math.sin(now * 1.65) * .015; T.a1x += Math.sin(now * 1.65) * .015;
  if (talking) { T.hx += Math.sin(now * 6.5) * .05 + Math.sin(now * 11) * .02; T.hz += Math.sin(now * 2.1) * .07; }
  T.ponyZ = Math.sin(now * 4.7) * .15 - T.sz * 1.5 - (ctx.lat || 0) * .3;
  dmgPose(girl, T, mode, now);
  // ease every joint toward its target (faster for running so the stride keeps its swing)
  if (!u.cur) u.cur = Object.assign({}, T);
  const kk = 1 - Math.exp(-dt * (mode === 'run' ? 26 : 11));
  for (const key of POSE_KEYS) u.cur[key] += (T[key] - u.cur[key]) * kk;
  const c = u.cur, [A0, A1] = u.arms, [L0, L1] = u.legs;
  u.pelvis.position.y = c.py; u.spine.rotation.set(c.sx, c.sy, c.sz); u.head.rotation.set(c.hx, c.hy, c.hz);
  A0.sh.rotation.set(c.a0x, 0, c.a0z); A0.elbow.rotation.set(c.e0x, 0, c.e0z);
  A1.sh.rotation.set(c.a1x, 0, c.a1z); A1.elbow.rotation.set(c.e1x, 0, c.e1z);
  L0.hip.rotation.x = c.l0h; L0.knee.rotation.x = c.l0k; L1.hip.rotation.x = c.l1h; L1.knee.rotation.x = c.l1k;
  u.pony.rotation.set(c.ponyX, 0, c.ponyZ);
  const holding = mode === 'serve' || ctx.serving;
  A0.cup.visible = holding && (mode === 'serve' ? u.serveSide < 0 : false); A1.cup.visible = holding && (mode === 'serve' ? u.serveSide > 0 : true);
}
const cart = { group: new THREE.Group(), pos: new V3(), h: 0, v: 0, target: new V3(), vmax: 0, active: false, stall: 0, wheels: [], girl: null, honk: 0 };
{
  const g = cart.group;
  const paint = new THREE.MeshPhysicalMaterial({ color: 0xf3efe6, roughness: .32, metalness: 0, clearcoat: 1, clearcoatRoughness: .12 });
  const leather = M(0xa77b52, { roughness: .55 }), rubber = M(0x1b1b1b, { roughness: .95 }), chrome = M(0xdddddd, { roughness: .2, metalness: 1 }), black = M(0x222222, { roughness: .5, metalness: .4 });
  // body: a rounded side profile (z along the cart, y up), extruded across the width
  const sp = new THREE.Shape();
  sp.moveTo(-1.25, .28); sp.lineTo(1.18, .28); sp.quadraticCurveTo(1.3, .3, 1.3, .5); sp.lineTo(1.22, .78); sp.quadraticCurveTo(1.1, .98, .78, 1.0);
  sp.lineTo(.62, .62); sp.lineTo(-.55, .62); sp.lineTo(-.6, .7); sp.lineTo(-1.25, .7); sp.lineTo(-1.25, .28);
  const bodyGeo = new THREE.ExtrudeGeometry(sp, { depth: 1.18, bevelEnabled: true, bevelThickness: .05, bevelSize: .05, bevelSegments: 4, curveSegments: 16 });
  bodyGeo.rotateY(-Math.PI / 2); bodyGeo.translate(.59, 0, 0);
  g.add(new THREE.Mesh(bodyGeo, paint));
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, .16, .52), leather); seat.position.set(0, .74, -.12); g.add(seat);
  const backr = new THREE.Mesh(new THREE.BoxGeometry(1.15, .5, .12), leather); backr.position.set(0, 1.05, -.42); backr.rotation.x = -.12; g.add(backr);
  // drinks cooler on the back
  const cooler = new THREE.Mesh(new THREE.BoxGeometry(.9, .42, .55), M(0xf6f6f6, { roughness: .4 })); cooler.position.set(0, .92, -.95); g.add(cooler);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(.92, .06, .57), M(0x2357a8, { roughness: .4 })); lid.position.set(0, 1.16, -.95); g.add(lid);
  // roof and supports
  const roofShape = new THREE.Shape(); const rw = .7, rl = .95, rr = .12;
  roofShape.moveTo(-rw + rr, -rl); roofShape.lineTo(rw - rr, -rl); roofShape.quadraticCurveTo(rw, -rl, rw, -rl + rr); roofShape.lineTo(rw, rl - rr); roofShape.quadraticCurveTo(rw, rl, rw - rr, rl); roofShape.lineTo(-rw + rr, rl); roofShape.quadraticCurveTo(-rw, rl, -rw, rl - rr); roofShape.lineTo(-rw, -rl + rr); roofShape.quadraticCurveTo(-rw, -rl, -rw + rr, -rl);
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: .06, bevelEnabled: true, bevelThickness: .02, bevelSize: .02, bevelSegments: 2 }); roofGeo.rotateX(Math.PI / 2);
  const roof = new THREE.Mesh(roofGeo, paint); roof.position.set(0, 2.12, -.05); g.add(roof);
  for (const [x, z, h0] of [[-.58, .72, .95], [.58, .72, .95], [-.58, -.72, .7], [.58, -.72, .7]]) { const len = 2.1 - h0; const p = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, len, 12), black); p.position.set(x, h0 + len / 2, z); g.add(p); }
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.05), new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0, metalness: 0, transparent: true, opacity: .18, side: THREE.DoubleSide })); glass.position.set(0, 1.55, .74); glass.rotation.x = -.1; g.add(glass);
  // wheels with chrome hubs
  const tireGeo = new THREE.TorusGeometry(.22, .09, 16, 32); tireGeo.rotateY(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(.15, .15, .14, 24); hubGeo.rotateZ(Math.PI / 2);
  for (const [x, z] of [[-.62, .85], [.62, .85], [-.62, -.85], [.62, -.85]]) {
    const w = new THREE.Group(); w.position.set(x, .3, z); w.add(new THREE.Mesh(tireGeo, rubber)); const hub = new THREE.Mesh(hubGeo, chrome); w.add(hub);
    for (let k = 0; k < 5; k++) { const bolt = new THREE.Mesh(new THREE.BoxGeometry(.16, .03, .03), black); bolt.rotation.x = k * Math.PI / 5; w.add(bolt); }
    g.add(w); cart.wheels.push(w);
  }
  const col = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, .5, 10), black); col.position.set(.3, 1.0, .5); col.rotation.x = -.6; g.add(col);
  const sw = new THREE.Group(); sw.position.set(.3, 1.2, .38); sw.rotation.x = -1.0; g.add(sw); sw.add(new THREE.Mesh(new THREE.TorusGeometry(.16, .02, 10, 28), black));
  const spoke = new THREE.Mesh(new THREE.BoxGeometry(.3, .03, .02), black); sw.add(spoke); const hubc = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .04, 16), black); hubc.rotation.x = Math.PI / 2; sw.add(hubc); cart.wheelMesh = sw;
  for (const x of [-.42, .42]) { const l = new THREE.Mesh(new THREE.CircleGeometry(.07, 20), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff6d0, emissiveIntensity: .6 })); l.position.set(x, .62, 1.36); g.add(l); }
  shadowy(g);
  cart.girl = makeGirl(); cart.girl.position.set(.3, 0, -.12); g.add(cart.girl);
  g.visible = false; scene.add(g);
}
cart.group.rotation.order = 'YXZ';
function placeCart() { // sit the cart on the ground, pitched and rolled to the slope
  const f = cartFwd(), lx = f.z, lz = -f.x, x = cart.pos.x, z = cart.pos.z;
  const hF = heightAt(x + f.x * .9, z + f.z * .9), hB = heightAt(x - f.x * .9, z - f.z * .9), hL = heightAt(x + lx * .65, z + lz * .65), hR = heightAt(x - lx * .65, z - lz * .65);
  cart.pos.y = (hF + hB + hL + hR) / 4;
  cart.group.position.copy(cart.pos); cart.group.rotation.set(-Math.atan2(hF - hB, 1.8), cart.h, Math.atan2(hL - hR, 1.3));
}
const cartFwd = () => new V3(Math.sin(cart.h), 0, Math.cos(cart.h)); // cart model faces +z
function seatGirl() { if (cart.girl.parent !== cart.group) { scene.remove(cart.girl); cart.group.add(cart.girl); } cart.girl.position.set(.3, 0, -.12); cart.girl.rotation.set(0, 0, 0); poseGirl(cart.girl, 'sit', 0); }

function cartDrive(dt, opts = {}) {
  const h0 = cart.h;
  if (cart.stall > 0) { cart.stall -= dt; cart.v *= Math.pow(.02, dt); }
  else {
    const dx = cart.target.x - cart.pos.x, dz = cart.target.z - cart.pos.z; const dist = Math.hypot(dx, dz);
    let desired = Math.atan2(dx, dz);
    // steer around trees in the way
    const f = cartFwd(); const look = 3 + Math.abs(cart.v) * .5;
    for (const t of [...trees, ...H.farTrees]) {
      const tx = t.x - cart.pos.x, tz = t.z - cart.pos.z; const ahead = tx * f.x + tz * f.z; if (ahead < 0 || ahead > look) continue;
      const lat = tx * f.z - tz * f.x; if (Math.abs(lat) < t.tr + 1.4 && ahead < dist) desired += (lat > 0 ? -1 : 1) * .9;
    }
    const diff = wrap(desired - cart.h);
    cart.h = wrap(cart.h + clamp(diff, -2.1 * dt, 2.1 * dt));
    let tv = cart.vmax * clamp(1 - Math.abs(diff) / 1.6, .2, 1);
    if (opts.arrive) tv = Math.min(tv, Math.max(0, (dist - .3) * 1.4));
    cart.v += clamp(tv - cart.v, -14 * dt, 7 * dt);
  }
  const f = cartFwd(), prevC = cart.pos.clone(); cart.pos.addScaledVector(f, cart.v * dt);
  if (!H.drive && surfAt(cart.pos.x, cart.pos.z) === 'water') { cart.pos.copy(prevC); cart.v *= .3; if (opts.onBonk && Math.abs(cart.v) > 3) cart.stall = .8; }
  // tree collisions
  for (const t of [...trees, ...H.farTrees]) {
    const dx = cart.pos.x - t.x, dz = cart.pos.z - t.z, d = Math.hypot(dx, dz), min = t.tr + 1.1;
    if (d < min) {
      cart.pos.x = t.x + dx / d * min; cart.pos.z = t.z + dz / d * min;
      if (Math.abs(cart.v) > 5) dmgCrash(Math.abs(cart.v));
      if (Math.abs(cart.v) > 5 && opts.onBonk) opts.onBonk();
      cart.v *= .3;
    }
  }
  placeCart();
  cart.wheels.forEach(w => w.rotation.x += cart.v * dt / .3);
  trackTurn(h0, dt);
}
function trackTurn(h0, dt) { if (dt > 0) cart.turnRate = lerp(cart.turnRate || 0, wrap(cart.h - h0) / dt, Math.min(1, dt * 8)); if (cart.wheelMesh) cart.wheelMesh.rotation.z = clamp(cart.turnRate || 0, -2, 2) * -.9; }
function girlHeadLookAt(p) {
  const hp = new V3(); cart.girl.userData.head.getWorldPosition(hp);
  const parentYaw = cart.girl.parent === cart.group ? cart.h : cart.girl.rotation.y;
  const a = wrap(Math.atan2(p.x - hp.x, p.z - hp.z) - parentYaw), u = cart.girl.userData;
  u.lookYaw = clamp(a, -1.5, 1.5); u.lookPitch = clamp(-Math.atan2(p.y - hp.y, Math.hypot(p.x - hp.x, p.z - hp.z)), -.45, .45); u.lookT = performance.now() / 1000;
}
