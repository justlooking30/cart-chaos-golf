'use strict';
// The ball, the cart and Daisy (model, poses, driving the cart).

/* ---------------- Ball ---------------- */
const ballMesh = new THREE.Mesh(new THREE.SphereGeometry(.1, 24, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .35, emissive: 0x222222 }));
ballMesh.castShadow = true;
scene.add(ballMesh);
const BALL_R = .1;
const aimRing = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.2, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .55, depthWrite: false }));
aimRing.rotation.x = -Math.PI / 2; scene.add(aimRing);

/* ---------------- The cart and Daisy ---------------- */
// y of the top of the seat cushion in cart space and the seated leg pose [l0h, l0k, l1h, l1k]. The procedural cart has a low floor (.62), so
// her knees ride up; the Blender cart (models/cart.glb) has a footwell (floor .44) and a lower cushion, so ensureCartModel() swaps these.
const CARTSEAT = { top: .86, legs: [-1.84, .86, -1.76, .96], inboard: 0 }; // inboard: how far the seat roots move toward the centre line, clear of the hip rails
// hip joint of any figure in the seat: .08 above the cushion (its stand-in hips are .9 tall in its own space, scaled by the pelvis)
const seatY = u => CARTSEAT.top + .08 - .9 * u.pelvis.scale.x;
const seatX = side => side * (.3 - CARTSEAT.inboard);
const SEAT_TOP = CARTSEAT.top;
const DAISY_H = 1.66; // a normal adult woman (about 5 ft 5); she was 1.52 and read as small next to the cart (roof ~1.9) and a player whose eyes are at 1.75 (#115)
const DAISY_FAM = { H: DAISY_H, S: 1, seat: 0, glbDrop: .09, GLB_URL: 'models/daisy_family.glb', GLB_YAW: 0, glb: null, modelRequested: false, isDaisy: true }; // Family mode outfit (capri pants and a polo): same MPFB rig, models/daisy_family.glb.js -> window.CCG_MODELS.daisy_family
const DAISY = { H: DAISY_H, S: 1, seat: 0, glbDrop: .09, GLB_URL: 'models/daisy.glb', GLB_YAW: 0, glb: null, modelRequested: false, isDaisy: true, std: null }; // about 5 ft; S is the stand-in's scale, seat lifts her pelvis in the cart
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
  const raw = new THREE.Box3().setFromObject(g).getSize(new V3()).y; DAISY.S = DAISY.H / raw; pelvis.scale.setScalar(DAISY.S); DAISY.seat = .9 * (1 - DAISY.S) + CARTSEAT.top - .82; // the stand-in was 1.87 m tall: bring her to 5 ft, keep her hips at seat height (the stand-in's skort is .82 tall in her own space). glbDrop: the GLB's bottom sits this much lower than the stand-in's hips, so its buttocks rest on the cushion
  const body = []; g.traverse(o => { if (o.isMesh && !arms.some(a => a.cup.getObjectById(o.id))) body.push(o); }); // hidden when the GLB loads (the drink cups stay)
  g.userData = { head, arms, legs, pony, pelvis, spine, body, cur: null, lookYaw: 0, lookPitch: 0, lookT: -9, lastT: 0, serveSide: 1, holdArm: 1, ik: [] };
  return shadowy(g);
}
/* Small props for the drinks station and Daisy's hands. Each is built around the point where it is held. */
function makeScoop() { // grip at the origin, bowl out along +z, opening up
  const g = new THREE.Group(), steel = M(0xd8dde2, { roughness: .25, metalness: .9 });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(.009, .011, .08, 8), steel); handle.rotation.x = Math.PI / 2; handle.position.z = .02; g.add(handle);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(.042, 14, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xd8dde2, roughness: .25, metalness: .9, side: THREE.DoubleSide }));
  bowl.scale.set(1, .75, 1.25); bowl.position.set(0, .02, .1); g.add(bowl);
  const load = new THREE.Group(); load.position.set(0, .015, .1); g.add(load);
  const iceM = new THREE.MeshPhysicalMaterial({ color: 0xeaf7ff, roughness: .06, transparent: true, opacity: .8, clearcoat: 1 });
  for (let k = 0; k < 5; k++) { const c = new THREE.Mesh(new THREE.BoxGeometry(.024, .024, .024), iceM); c.position.set((k % 3 - 1) * .02, (k > 2 ? .018 : 0), (k % 2 - .5) * .03); c.rotation.set(k, k * 2, k * .5); load.add(c); }
  load.visible = false; g.userData = { bowl, load };
  return g;
}
function makeGarnish(type) {
  if (type === 'lime' || type === 'lemon') {
    const wedge = type === 'lime';
    const geo = wedge ? new THREE.CylinderGeometry(.024, .024, .018, 10, 1, false, 0, Math.PI) : new THREE.CylinderGeometry(.026, .026, .006, 14);
    const m = new THREE.Mesh(geo, M(wedge ? 0x6fbf3a : 0xf5d63a, { roughness: .45 }));
    if (wedge) m.rotation.x = Math.PI / 2;
    const g = new THREE.Group(); g.add(m); return g;
  }
  const g = new THREE.Group(), leaf = M(0x2f9a45, { roughness: .6 }); // mint sprig
  for (let k = 0; k < 4; k++) { const l = new THREE.Mesh(new THREE.SphereGeometry(.014, 8, 6), leaf); l.scale.set(1, .35, 1.7); l.position.set(Math.sin(k * 1.7) * .012, k * .012, Math.cos(k * 1.7) * .012); l.rotation.y = k * 1.7; g.add(l); }
  return g;
}
function makeCigar() { // lies along +z, the foot (the end that is lit) at +z
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .14, 12), M(0x6b4423, { roughness: .8 })); body.rotation.x = Math.PI / 2; g.add(body);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(.0118, .0118, .014, 12), M(0xd9b44a, { roughness: .35, metalness: .4 })); band.rotation.x = Math.PI / 2; band.position.z = -.045; g.add(band);
  const ember = new THREE.Mesh(new THREE.CircleGeometry(.0105, 12), new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: .9, emissive: 0xff5a10, emissiveIntensity: 0 }));
  ember.position.z = .0702; g.add(ember);
  g.userData = { ember, tip: new V3(0, 0, .072) };
  return g;
}
function makeLighter() { // stands on its base, flame on top
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(.026, .05, .012), M(0xd8323a, { roughness: .35 })); body.position.y = .025; g.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(.026, .012, .012), M(0xcfd3d6, { roughness: .2, metalness: .9 })); top.position.y = .056; g.add(top);
  const flame = new THREE.Group(); flame.position.y = .062; flame.visible = false; g.add(flame);
  const outer = new THREE.Mesh(new THREE.ConeGeometry(.008, .034, 10), new THREE.MeshBasicMaterial({ color: 0xffa531, transparent: true, opacity: .85, blending: THREE.AdditiveBlending, depthWrite: false }));
  outer.position.y = .017; flame.add(outer);
  const core = new THREE.Mesh(new THREE.ConeGeometry(.004, .016, 8), new THREE.MeshBasicMaterial({ color: 0x9ad0ff, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false }));
  core.position.y = .008; flame.add(core);
  g.userData = { flame };
  return g;
}
/* Two-bone reach: find shoulder and elbow angles that put a hand (its wrist) on a point given in cart space,
   using the pose's target body angles, so the eased joints glide the hand to where it needs to be. */
const _ikM = new THREE.Matrix4(), _ikQ = new THREE.Quaternion(), _ikQ2 = new THREE.Quaternion(), _ikE = new THREE.Euler(), _ikP = new V3(), _ikS = new V3(1, 1, 1), _ikY = new V3(0, 1, 0), _ikH = new V3();
const _ikZero = new V3();
const IK = { L1: .28, L2: .28, useBias: false, off: [null, null], bias: [new V3(), new V3()] };  // bias: how far the model's wrist sits from the stand-in's wrist, fed back each frame so the model's wrist lands on the target
 // upper-arm and forearm length and shoulder offset in spine space (unscaled units); glbAttach measures the model's own
function armFK(p, out) { // hand position in shoulder space for [ax, az, ex, ez]
  const [ax, az, ex, ez] = p, L = IK.L2;
  const fx = L * Math.sin(ez), fy0 = -L * Math.cos(ez), x = fx, y = fy0 * Math.cos(ex) - IK.L1, z = fy0 * Math.sin(ex);
  const x1 = x * Math.cos(az) - y * Math.sin(az), y1 = x * Math.sin(az) + y * Math.cos(az);
  out.set(x1, y1 * Math.cos(ax) - z * Math.sin(ax), y1 * Math.sin(ax) + z * Math.cos(ax)); return out;
}
function ikArm(girl, T, i, P) {
  const u = girl.userData;
  const seated = girl.parent === cart.group && !u.standing; // in the seat the whole body sits higher (seatY) and turns by T.ry; on foot it turns with the figure itself
  _ikQ.setFromAxisAngle(_ikY, seated ? T.ry : girl.rotation.y); _ikQ2.setFromEuler(_ikE.set(T.sx, T.sy, T.sz)); _ikQ.multiply(_ikQ2);
  _ikS.setScalar(DAISY.S); _ikP.set(girl.position.x, girl.position.y + T.py + (seated ? seatY(u) : 0) + .92 * DAISY.S, girl.position.z);
  _ikM.compose(_ikP, _ikQ, _ikS).invert();
  const q = P.clone().sub(IK.useBias && DAISY.glb && girl === cart.girl ? IK.bias[i] : _ikZero).applyMatrix4(_ikM), so = IK.off[i]; if (so) q.sub(so); else { q.x -= (i ? .19 : -.19); q.y -= .52; }
  const lim = [[-3.1, 1.3], i ? [-.9, 2.7] : [-2.7, .9], [-2.6, -.05], [-.12, .12]]; // the elbow is a hinge: flexion only (never hyper-extended), almost no sideways bend
  let st = u.ik[i] ? u.ik[i].slice() : [T[`a${i}x`], T[`a${i}z`], -.8, 0];
  const sgn = i ? 1 : -1; // elbows hang below the shoulder and point out and back, never up or across the chest: a soft pole preference on the elbow position
  const cost = p => {
    const c = armFK(p, _ikH).distanceToSquared(q) + .003 * p[3] * p[3];
    const ey = -IK.L1 * Math.cos(p[1]) * Math.cos(p[0]), ex = IK.L1 * Math.sin(p[1]) * sgn, ez = -IK.L1 * Math.cos(p[1]) * Math.sin(p[0]); // upper-arm end in shoulder space (outward is +ex)
    return c + .15 * Math.pow(Math.max(0, ey + .3 * IK.L1), 2) + .1 * Math.pow(Math.max(0, .03 - ex), 2) + .03 * Math.pow(Math.max(0, ez - .06), 2); // light: the hand must still land on its target
  };
  let best = cost(st), step = .35;
  for (let it = 0; it < 70 && step > .003; it++) {
    let better = false;
    for (let k = 0; k < 4; k++) for (const s of [1, -1]) {
      const p = st.slice(); p[k] = clamp(p[k] + s * step, lim[k][0], lim[k][1]); const c = cost(p);
      if (c < best) { best = c; st = p; better = true; }
    }
    if (!better) step *= .5;
  }
  u.ik[i] = st; T[`a${i}x`] = st[0]; T[`a${i}z`] = st[1]; T[`e${i}x`] = st[2]; T[`e${i}z`] = st[3];
}
const MIX_TURN = { ry: 1.15, sy: .75 }; // how far Daisy swivels on the seat and twists to face the drinks station
/* Daisy's body language: every frame we work out where each joint wants to be for what she is doing,
   layer on breathing, glances, talking gestures and reactions, then ease every joint toward it. */
const POSE_KEYS = ['ry', 'py', 'sx', 'sy', 'sz', 'hx', 'hy', 'hz', 'a0x', 'a0z', 'e0x', 'e0z', 'a1x', 'a1z', 'e1x', 'e1z', 'l0h', 'l0k', 'l1h', 'l1k', 'ponyX', 'ponyZ'];
function poseGirl(girl, mode, t, ctx = {}) {
  const u = girl.userData, now = performance.now() / 1000, dt = clamp(now - (u.lastT || now), 0, .1); u.lastT = now;
  if (mode === 'sit') mode = 'drive';
  const T = { ry: 0, py: 0, sx: 0, sy: 0, sz: 0, hx: 0, hy: 0, hz: 0, a0x: .05, a0z: -.08, e0x: -.2, e0z: 0, a1x: .05, a1z: .08, e1x: -.2, e1z: 0, l0h: CARTSEAT.legs[0], l0k: CARTSEAT.legs[1], l1h: CARTSEAT.legs[2], l1k: CARTSEAT.legs[3], ponyX: .35, ponyZ: 0 };
  const inCart = girl.parent === cart.group && !girl.userData.standing, talking = bubble.until > now && (inCart || girl === cart.girl);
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
  } else if (mode === 'wipe') { // Caddy mode: holds the club out in front and rubs it down with the towel
    const s = Math.sin(now * 11); T.a0x = -1.1; T.a0z = -.12; T.e0x = -.95; T.a1x = -1.15 + s * .16; T.a1z = .1 + s * .1; T.e1x = -.95 + s * .12; T.sx = .1; T.hx += .3; T.hy *= .5;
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
  } else if (mode === 'carry' || mode === 'present') { // on foot with the drink in one hand: ctx.hand (world point) for the holding arm, ctx.walk 0..1 for the stride
    const ha = u.holdArm = ctx.arm != null ? ctx.arm : 1, wk = ctx.walk || 0, s = Math.sin(now * 6.8);
    T.l0h = wk * s * .5; T.l1h = -wk * s * .5; T.l0k = wk * (.12 + Math.max(0, -s) * .75); T.l1k = wk * (.12 + Math.max(0, s) * .75);
    const oa = 1 - ha; T[`a${oa}x`] = (oa ? 1 : -1) * wk * s * .38; T[`e${oa}x`] = -.25 - wk * .15; T[`a${oa}z`] = oa ? .1 : -.1;
    T.sx = .05; T.sy += s * .05 * wk; T.py = -.012 * wk; T.ponyX = .35 + Math.cos(now * 6.8) * .12 * wk;
    if (ctx.hand) ikArm(girl, T, ha, ctx.hand);
  } else if (MIX_MODES.has(mode)) { // making a drink: swivel on the seat toward the station and work with both hands
    // ctx: dir (+1 turns toward +x, -1 toward -x), frontArm, front/back (cart-space points for each hand), lookYaw (look at the customer)
    const dir = ctx.dir || -1, fa = ctx.frontArm != null ? ctx.frontArm : dir < 0 ? 1 : 0;
    T.ry = dir * MIX_TURN.ry; T.sy = dir * MIX_TURN.sy; T.sz = 0; T.sx = mode === 'reach' ? .3 : .12;
    if (u.standing) { // working on her feet at the back of the cart: lean in as far as the thing she is reaching for needs
      T.l0h = T.l0k = T.l1h = T.l1k = 0; T.sx = .2;
      if (ctx.back) { const d = Math.hypot(ctx.back.x - girl.position.x, ctx.back.z - girl.position.z); T.sx = .2 + .4 * clamp((d - .5) / .45, 0, 1); }
    }
    T.hy = 0; T.hx = mode === 'reach' ? .2 : .42; T.hz = 0;
    if (mode === 'scoop') { T.sx += .05; T.hz = -dir * .08; }
    if (mode === 'pour') { T.sz = -dir * .05; T.hx = .36; T.hz = dir * .1; }
    if (mode === 'light') { T.hx = .3; T.sx += .04; }
    if (ctx.lookYaw != null) { T.hy = clamp(wrap(ctx.lookYaw - T.ry - T.sy), -1.1, 1.1); T.hx = .05; }
    if (talking) T.hz += Math.sin(now * 2.4) * .06;
    if (ctx.front) ikArm(girl, T, fa, ctx.front);
    if (ctx.back) ikArm(girl, T, 1 - fa, ctx.back);
  } else if (mode === 'stand' || mode === 'walk' || mode === 'reachdown' || mode === 'pullup' || mode === 'beckon') { // on her feet, helping you up
    T.l0h = 0; T.l0k = 0; T.l1h = 0; T.l1k = 0; // legs straight (the defaults above are the seated legs)
    const k = ctx.k || 0, s = Math.sin(now * 6.8);
    if (mode === 'stand') { T.sx = ctx.lean || 0; }
    else if (mode === 'walk') { // a calm, relaxed stroll
      T.l0h = s * .5; T.l1h = -s * .5; T.l0k = .12 + Math.max(0, -s) * .75; T.l1k = .12 + Math.max(0, s) * .75;
      T.a0x = -s * .38; T.a1x = s * .38; T.e0x = -.25 - Math.max(0, s) * .3; T.e1x = -.25 - Math.max(0, -s) * .3;
      T.sx = .06; T.sy += s * .07; T.sz = s * .025; T.py = -.012; T.ponyX = .35 + Math.cos(now * 6.8) * .12;
    } else if (mode === 'reachdown') { // knees bent, bent at the waist, right hand held out to the person on the ground
      T.l0h = -.55; T.l0k = 1.0; T.l1h = -.55; T.l1k = 1.0; T.py = -.11; T.sx = 1.0;
      T.a0x = -1.5; T.a0z = .12; T.e0x = -.2 + Math.sin(now * 2.2) * .05; T.a1x = -1.0; T.a1z = .1; T.e1x = -.1;
      T.hx = -.4; T.hy = 0; T.sy = 0;
    } else if (mode === 'pullup') { // k 0..1: straightens up, leaning back a touch as she hauls you to your feet
      const kk = 1 - k, lb = Math.sin(k * Math.PI) * .12;
      T.l0h = -.55 * kk; T.l0k = kk; T.l1h = -.55 * kk; T.l1k = kk; T.py = -.11 * kk; T.sx = kk - .1 * k - lb;
      T.a0x = -1.5 * kk - .35 * k; T.a0z = .12; T.e0x = -.2; T.a1x = -1.0 * kk + .05 * k; T.a1z = .1 * kk + .08 * k; T.e1x = -.1 * kk - .2 * k;
      T.hx = -.4 * kk; T.hy = 0; T.sy = 0;
    } else { // beckon: waves you toward the cart
      T.a1x = -.6; T.a1z = 1.2; T.e1x = -1.1 + Math.sin(now * 7) * .35; T.sz = .05; T.hz = .1;
    }
  }
  // always: breathing, a little life in the head, and talking nods
  T.sx += Math.sin(now * 1.65) * .015; T.a0x += Math.sin(now * 1.65) * .015; T.a1x += Math.sin(now * 1.65) * .015;
  if (talking) { T.hx += Math.sin(now * 6.5) * .05 + Math.sin(now * 11) * .02; T.hz += Math.sin(now * 2.1) * .07; }
  T.ponyZ = Math.sin(now * 4.7) * .15 - T.sz * 1.5 - (ctx.lat || 0) * .3;
  dmgPose(girl, T, mode, now);
  // ease every joint toward its target (faster for running so the stride keeps its swing)
  if (!u.cur) u.cur = Object.assign({}, T);
  const kk = 1 - Math.exp(-dt * (mode === 'run' ? 26 : mode === 'walk' ? 18 : MIX_MODES.has(mode) ? 14 : 11));
  for (const key of POSE_KEYS) u.cur[key] += (T[key] - u.cur[key]) * kk;
  const c = u.cur, [A0, A1] = u.arms, [L0, L1] = u.legs;
  if (inCart) girl.rotation.y = c.ry;
  u.pelvis.position.y = c.py + (inCart ? seatY(u) : 0); u.spine.rotation.set(c.sx, c.sy, c.sz); u.head.rotation.set(c.hx, c.hy, c.hz);
  A0.sh.rotation.set(c.a0x, 0, c.a0z); A0.elbow.rotation.set(c.e0x, 0, c.e0z);
  A1.sh.rotation.set(c.a1x, 0, c.a1z); A1.elbow.rotation.set(c.e1x, 0, c.e1z);
  const legYaw = inCart ? -c.ry * .8 : 0; // swivelling on the seat turns the body, not the knees: the legs stay mostly forward
  L0.hip.rotation.order = L1.hip.rotation.order = 'YXZ'; const legIn = inCart ? .13 : 0; // knees together: bring both thighs toward the centre line while seated
  L0.hip.rotation.set(c.l0h, legYaw, legIn); L0.knee.rotation.x = c.l0k; L1.hip.rotation.set(c.l1h, legYaw, -legIn); L1.knee.rotation.x = c.l1k;
  u.pony.rotation.set(c.ponyX, 0, c.ponyZ);
  const holding = !!(mode === 'serve' || ctx.serving); // strictly boolean: three.js only skips an object whose visible === false, so an undefined here drew the cup
  // the little cup in her hand is only for the seated hand-across; never while she is on foot (help-up, walking, carrying a made drink) or out of the cart
  const cupOk = holding && girl.parent === cart.group && !u.standing && !(mode === 'stand' || mode === 'walk' || mode === 'reachdown' || mode === 'pullup' || mode === 'beckon' || mode === 'carry' || mode === 'present');
  A0.cup.visible = !!(cupOk && (mode === 'serve' ? u.serveSide < 0 : false)); A1.cup.visible = !!(cupOk && (mode === 'serve' ? u.serveSide > 0 : true));
  if (mode !== 'carry' && mode !== 'present') u.holdArm = mode === 'serve' ? (u.serveSide < 0 ? 0 : 1) : 1; // carrying: the arm that holds the drink is set by the mode
  if (MIX.active || MIX.holding) A0.cup.visible = A1.cup.visible = false; // she is holding the drink she made instead
}
const MIX_MODES = new Set(['reach', 'scoop', 'pour', 'mix', 'light']);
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
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.15, .2, .52), leather); seat.position.set(0, CARTSEAT.top - .1, -.12); g.add(seat);
  const backr = new THREE.Mesh(new THREE.BoxGeometry(1.15, .5, .12), leather); backr.position.set(0, 1.05, -.42); backr.rotation.x = -.12; g.add(backr);
  // the drinks station on the back: a cabinet with an open ice bin, bottles and cans on ice, a stack of cups,
  // a garnish tray, a cedar cigar box and a lighter. Everything is in cart space (+z forward, top of the cabinet at y 1.06).
  const st = cart.station = { y: 1.06 };
  const cab = new THREE.Mesh(new THREE.BoxGeometry(.98, .36, .56), M(0xf6f6f6, { roughness: .4 })); cab.position.set(0, .88, -.92); g.add(cab);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.0, .04, .58), M(0x2357a8, { roughness: .4 })); trim.position.set(0, 1.04, -.92); g.add(trim);
  const binM = M(0x2a62b8, { roughness: .35 });
  for (const [w, d, x, z] of [[.56, .03, 0, -.785], [.56, .03, 0, -1.115], [.03, .33, -.265, -.95], [.03, .33, .265, -.95]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, .22, d), binM); wall.position.set(x, 1.17, z); g.add(wall);
  }
  const iceM = new THREE.MeshPhysicalMaterial({ color: 0xeaf7ff, roughness: .06, metalness: 0, transparent: true, opacity: .78, clearcoat: 1 });
  const iceGeo = new THREE.BoxGeometry(.045, .045, .045);
  const ice = new THREE.InstancedMesh(iceGeo, iceM, 44), dm = new THREE.Object3D();
  for (let i = 0; i < 44; i++) {
    dm.position.set(-.22 + (i % 11) * .044 + (Math.random() - .5) * .012, 1.2 + Math.random() * .05 + (i % 3) * .008, -.81 - Math.floor(i / 11) * .075 - Math.random() * .02);
    dm.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3); dm.updateMatrix(); ice.setMatrixAt(i, dm.matrix);
  }
  g.add(ice);
  // bottles stand in the ice, cans lean in it
  const bottleProf = [[0, 0], [.034, 0], [.036, .012], [.036, .17], [.03, .2], [.012, .245], [.012, .29], [.015, .3], [0, .3]].map(([x, y]) => new THREE.Vector2(x, y));
  st.bottleGeo = new THREE.LatheGeometry(bottleProf, 16);
  const glassM = (c, o = .55) => new THREE.MeshPhysicalMaterial({ color: c, roughness: .08, metalness: 0, transparent: true, opacity: o, clearcoat: 1 });
  for (const [c, o, x, z] of [[0xeef6ff, .45, -.17, -1.05], [0x5a2468, .85, -.06, -1.06], [0x7a4a12, .8, .06, -1.05]]) {
    const b = new THREE.Mesh(st.bottleGeo, glassM(c, o)); b.position.set(x, 1.12, z); g.add(b);
  }
  for (const [c, x, z, r] of [[0x3c8a4a, .19, -1.03, .12], [0xc6e37a, .2, -.87, -.15]]) {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(.033, .033, .12, 16), M(c, { roughness: .25, metalness: .7 })); can.position.set(x, 1.24, z); can.rotation.z = r; g.add(can);
  }
  // the ice scoop rests in the bin until she uses it
  st.scoop = makeScoop(); st.scoop.position.set(-.13, 1.27, -.86); st.scoop.rotation.set(.35, .4, 0); g.add(st.scoop);
  // a stack of clear cups, nested
  const cupM = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, metalness: 0, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false });
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(.05, .037, .22, 20, 1, true), cupM); stack.position.set(0, 1.17, -.69); g.add(stack);
  for (let k = 0; k < 4; k++) { const rim = new THREE.Mesh(new THREE.TorusGeometry(.046 + k * .0012, .004, 6, 20), cupM); rim.rotation.x = Math.PI / 2; rim.position.set(0, 1.13 + k * .046, -.69); g.add(rim); }
  st.cups = new V3(0, 1.29, -.69);
  // garnish tray: lime wedges and a lemon wheel
  const tray = new THREE.Mesh(new THREE.BoxGeometry(.18, .03, .13), M(0x2e2e2e, { roughness: .6 })); tray.position.set(.37, 1.075, -.75); g.add(tray);
  for (let k = 0; k < 3; k++) { const w = makeGarnish('lime'); w.position.set(.32 + k * .05, 1.1, -.73); w.rotation.y = k; g.add(w); }
  const lw = makeGarnish('lemon'); lw.position.set(.38, 1.1, -.79); lw.rotation.set(Math.PI / 2, 0, 0); g.add(lw);
  st.tray = new V3(.37, 1.16, -.75);
  // cedar cigar box with its lid open, three cigars inside, and a lighter beside it
  const cedar = M(0x9a6236, { roughness: .6 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(.2, .05, .14), cedar); box.position.set(-.38, 1.085, -.86); g.add(box);
  const hinge = new THREE.Group(); hinge.position.set(-.38, 1.11, -.93); hinge.rotation.x = -1.9; g.add(hinge);
  const boxLid = new THREE.Mesh(new THREE.BoxGeometry(.2, .012, .14), cedar); boxLid.position.z = .07; hinge.add(boxLid);
  const label = new THREE.Mesh(new THREE.PlaneGeometry(.1, .05), M(0xe8c766, { roughness: .5 })); label.position.set(0, -.007, .07); label.rotation.x = Math.PI / 2; hinge.add(label);
  st.cigars = [];
  for (let k = 0; k < 3; k++) { const c = makeCigar(); c.rotation.y = Math.PI / 2; c.position.set(-.38, 1.122, -.82 - k * .03); g.add(c); st.cigars.push(c); }
  st.box = new V3(-.38, 1.16, -.84);
  st.lighter = makeLighter(); st.lighter.position.set(-.38, 1.08, -1.0); st.lighter.rotation.z = Math.PI / 2; g.add(st.lighter);
  st.lighterAt = new V3(-.38, 1.14, -1.0);
  st.bin = new V3(-.1, 1.3, -.9); st.bottles = new V3(-.06, 1.42, -1.0);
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
  cart.proc = g.children.slice(); // the procedural body, kept as the fallback and hidden while models/cart.glb is in use
  cart.girl = makeGirl(); cart.girl.position.set(.3, 0, -.12); g.add(cart.girl);
  g.visible = false; scene.add(g);
}
cart.group.rotation.order = 'YXZ';
/* The Blender-built cart (models/cart.glb.js, base64 in window.CCG_MODELS). Only used if it loads; the procedural cart stays otherwise.
   Physics and the animated props (scoop, lighter, cigars, wheels' spin) keep using the procedural objects, which the GLB parts mirror. */
const CART_GLB = { root: null, wheels: [], steer: null, requested: false, PROP_DROP: .055 };
function ensureCartModel() {
  if (CART_GLB.requested) return; if (!LOAD.go(ensureCartModel)) return; CART_GLB.requested = true;
  try {
    if (!THREE.GLTFLoader) { LOAD.step('cart'); return; }
    const s = document.createElement('script'); s.src = 'models/cart.glb.js'; s.onerror = () => LOAD.step('cart');
    s.onload = () => {
      const b64 = (window.CCG_MODELS || {}).cart; if (!b64) { LOAD.step('cart'); return; }
      const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); delete window.CCG_MODELS.cart;
      new THREE.GLTFLoader().parse(buf.buffer, '', gltf => { try { cartAttach(gltf.scene); } catch (e) { console.warn('cart model not used:', e && e.message); } LOAD.step('cart'); }, () => LOAD.step('cart'));
    };
    document.head.appendChild(s);
  } catch (e) { LOAD.step('cart'); }
}
function cartAttach(root) {
  const by = {}; root.traverse(o => { by[o.name] = o; });
  const names = ['wheel_fr', 'wheel_fl', 'wheel_rr', 'wheel_rl', 'steering_wheel', 'seat_cushion'];
  if (names.some(n => !by[n])) throw new Error('missing cart parts');
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const st = cart.station, keep = new Set([st.scoop, st.lighter, ...st.cigars]);
  cart.proc.forEach(o => { if (cart.wheels.includes(o)) o.children.forEach(c => { c.visible = false; }); else if (!keep.has(o)) o.visible = false; }); // wheel groups stay 'visible': damage and fishing code drives them, and cartSyncGLB mirrors that // body, seat, cabinet, props, roof, wheels, steering wheel...
  ['ice_scoop', 'lighter', 'cigar_1', 'cigar_2', 'cigar_3'].forEach(n => { if (by[n]) by[n].visible = false; }); // she animates the procedural ones
  keep.forEach(o => { o.position.y -= CART_GLB.PROP_DROP; });
  for (const k of ['cups', 'tray', 'box', 'lighterAt', 'bin', 'bottles']) st[k].y -= CART_GLB.PROP_DROP;
  // she works standing behind the cart (z -1.56) and an arm reaches about .5 m, so what she uses moves into the rear half of the cooler:
  // cups and garnish to the free rear-right corner, the cigar box back a little, the lighter forward in its place; the ice scoop sits in the rear of the bin
  const mv = (n, dx, dz) => { if (by[n]) { by[n].position.x += dx; by[n].position.z += dz; } };
  mv('cup_stack', .47, -.51); mv('garnish_tray', .09, -.59); mv('cigar_box', 0, -.2); mv('cigar_box_lid', 0, -.2);
  st.cigars.forEach(c => { c.position.z -= .2; }); st.lighter.position.set(-.5, st.lighter.position.y, -1.18); st.scoop.position.z = -1.05;
  st.cups.set(.47, 1.235, -1.2); st.tray.set(.46, 1.105, -1.335); st.box.set(-.38, 1.105, -1.04); st.lighterAt.set(-.5, 1.085, -1.18); st.bin.set(-.1, 1.245, -1.05); st.bottles.set(.4, 1.25, -1.12);
  cart.group.add(root);
  CART_GLB.root = root; CART_GLB.wheels = ['wheel_fr', 'wheel_fl', 'wheel_rr', 'wheel_rl'].map(n => by[n]); CART_GLB.steer = by.steering_wheel;
  CART_GLB.wheelY = CART_GLB.wheels.map(w => w.position.y);
  // seat: the cushion top is where the GLB says, and she bends her knees for the footwell
  const box = new THREE.Box3().setFromObject(by.seat_cushion); CARTSEAT.top = box.max.y; CARTSEAT.legs = [-1.62, 1.1, -1.56, 1.2]; CARTSEAT.inboard = .04;
  DAISY.seat = .9 * (1 - DAISY.S) + CARTSEAT.top - .82;
  if (cart.girl.userData.cur) { const c = cart.girl.userData.cur; c.l0h = CARTSEAT.legs[0]; c.l0k = CARTSEAT.legs[1]; c.l1h = CARTSEAT.legs[2]; c.l1k = CARTSEAT.legs[3]; }
}
function cartSyncGLB() { // mirror the procedural wheels (spin, wobble, fishing lift, damage) and steering onto the GLB parts
  if (!CART_GLB.root) return;
  cart.wheels.forEach((w, i) => { const g = CART_GLB.wheels[i]; g.visible = w.visible; g.rotation.x = w.rotation.x; g.rotation.z = w.rotation.z; g.position.y = CART_GLB.wheelY[i] + (w.position.y - .3); g.scale.setScalar(w.scale.x); });
  if (cart.wheelMesh) CART_GLB.steer.rotation.y = cart.wheelMesh.rotation.z;
}
ensureCartModel(); // queued until the title is up (LOAD.start)
function placeCart() { // sit the cart on the ground, pitched and rolled to the slope
  const f = cartFwd(), lx = f.z, lz = -f.x, x = cart.pos.x, z = cart.pos.z;
  const hF = heightAt(x + f.x * .9, z + f.z * .9), hB = heightAt(x - f.x * .9, z - f.z * .9), hL = heightAt(x + lx * .65, z + lz * .65), hR = heightAt(x - lx * .65, z - lz * .65);
  cart.pos.y = (hF + hB + hL + hR) / 4;
  cart.group.position.copy(cart.pos); cart.group.rotation.set(-Math.atan2(hF - hB, 1.8), cart.h, Math.atan2(hL - hR, 1.3));
}
const cartFwd = () => new V3(Math.sin(cart.h), 0, Math.cos(cart.h)); // cart model faces +z
function seatGirl() { if (typeof resetMix === 'function') resetMix(); if (cart.girl.parent !== cart.group) { scene.remove(cart.girl); cart.group.add(cart.girl); } cart.girl.position.set(seatX(1), 0, -.12); cart.girl.rotation.set(0, 0, 0); poseGirl(cart.girl, 'sit', 0); }

/* Daisy's self-driving cart never drives onto, or stops on, a green or a tee box (those are for the player's golf). daisyBad(x, z) is true for those surfaces and for water and out of bounds.
   daisyOff(p, from) finds the nearest spot to p that is none of those, searching in rings; with `from` the spots on that side are preferred (the way she is coming). Free Drive (the player drives) is untouched. */
const gtRaw = (x, z) => { const s = surfAt(x, z); return s === 'green' || s === 'tee'; };
// (the surface map blends neighbouring colours, so a lone map pixel along a fairway edge can read as a tee: only a spot whose neighbours (1.4 yd round) agree is a real green or tee box)
const daisyGT = (x, z) => gtRaw(x, z) && (gtRaw(x + 1.4, z) + gtRaw(x - 1.4, z) + gtRaw(x, z + 1.4) + gtRaw(x, z - 1.4)) >= 3;
const daisyBad = (x, z) => { const s = surfAt(x, z); return s === 'green' || s === 'tee' || s === 'water' || s === 'ob'; };
function daisyOff(p, from, clr = 0) { // clr: also keep that far (yd) clear of every bad surface all round, so the spot is not a pocket between a green and the water that the cart cannot drive into
  const free = (x, z) => { if (daisyBad(x, z)) return false; if (clr) for (let k = 0; k < 8; k++) if (daisyBad(x + Math.cos(k * Math.PI / 4) * clr, z + Math.sin(k * Math.PI / 4) * clr)) return false; return true; };
  const q = p.clone().setY(0); if (free(q.x, q.z)) return q;
  const a0 = from ? Math.atan2(from.z - q.z, from.x - q.x) : 0; let best = null, bs = 1e9;
  for (let r = 2; r <= 60 && !best; r += 2) for (let k = 0; k < 24; k++) {
    const a = a0 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 12, c = new V3(q.x + Math.cos(a) * r, 0, q.z + Math.sin(a) * r);
    if (Math.abs(c.x - inBounds(c.clone()).x) > .01 || Math.abs(c.z - inBounds(c.clone()).z) > .01 || !free(c.x, c.z)) continue;
    const sc = r + (from ? Math.abs(wrap(a - a0)) * 1.5 : 0); if (sc < bs) { bs = sc; best = c; }
  }
  return best || (clr ? daisyOff(p, from) : q);
}
function cartDrive(dt, opts = {}) {
  const h0 = cart.h, avoidGT = !H.drive && cart.active !== 'caddy' && !(G.enc && G.enc.type === 'bad' && G.enc.phase === 'hunt'); // (her caddy cart on the tee is the player's own helper, parked beside them, and while she hunts you in a chase she goes where you are, even onto a tee: neither is part of this rule)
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
    if (avoidGT && !daisyGT(cart.pos.x, cart.pos.z)) { // steer round a green or tee box ahead (the way round the water is the stall below)
      const L = Math.min(4 + Math.abs(cart.v) * .6, Math.max(dist, .5)); let ah = cart.h; // (no further than the target: a stop just beside a tee box is not 'ahead onto the tee')
      for (const turn of [0, .5, -.5, 1, -1, 1.6, -1.6]) { const hh = desired + turn; if (!daisyGT(cart.pos.x + Math.sin(hh) * L, cart.pos.z + Math.cos(hh) * L) && !daisyGT(cart.pos.x + Math.sin(hh) * L * .5, cart.pos.z + Math.cos(hh) * L * .5)) { ah = hh; break; } ah = null; }
      if (ah != null) desired = ah; // (boxed in on every side: carry on, the surface check below keeps her off)
    }
    const diff = wrap(desired - cart.h);
    cart.h = wrap(cart.h + clamp(diff, -2.1 * dt, 2.1 * dt));
    let tv = cart.vmax * clamp(1 - Math.abs(diff) / 1.6, .2, 1);
    if (opts.arrive) tv = Math.min(tv, Math.max(0, (dist - .3) * 1.4));
    cart.v += clamp(tv - cart.v, -14 * dt, 7 * dt);
  }
  const f = cartFwd(), prevC = cart.pos.clone(); cart.pos.addScaledVector(f, cart.v * dt);
  if (!H.drive && surfAt(cart.pos.x, cart.pos.z) === 'water') { cart.pos.copy(prevC); cart.v *= .3; if (opts.onBonk && Math.abs(cart.v) > 3) cart.stall = .8; }
  if (avoidGT && daisyGT(cart.pos.x, cart.pos.z) && !daisyGT(prevC.x, prevC.z)) { cart.pos.copy(prevC); cart.v *= .3; } // never onto a green or a tee box (a cart already standing on one may drive off it)
  // tree collisions
  for (const t of [...trees, ...H.farTrees]) {
    const dx = cart.pos.x - t.x, dz = cart.pos.z - t.z, d = Math.hypot(dx, dz), min = t.tr + 1.1;
    if (d < min && !t.boxed) {
      cart.pos.x = t.x + dx / d * min; cart.pos.z = t.z + dz / d * min;
      if (Math.abs(cart.v) > 5) dmgCrash(Math.abs(cart.v));
      if (Math.abs(cart.v) > 5 && opts.onBonk) opts.onBonk();
      cart.v *= .3;
    }
  }
  { const sh = solidCart({ ai: true }); if (sh && sh.into > 5) { dmgCrash(sh.into); if (opts.onBonk) opts.onBonk(); } } // fixed structures (solid.js); the self-driving cart skips soft ones (flagsticks, tee markers)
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
