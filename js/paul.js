'use strict';
// Paul: golf partner (Vs Paul match play), Free Drive passenger, stand-in figure with optional GLB, and his voice.

/* ======================= Paul: golf partner and passenger =======================
   Paul is a second character. In golf he is a match-play partner (G.vsPaul) who takes a simulated turn after each of yours,
   using the same ball physics as you (his ball state is G.pball; hit()/stepBall() run on it while it is swapped into G.ball).
   In Free Drive he can ride shotgun instead of Daisy (G.pax). His figure is a procedural stand-in (makeGuy) that shares
   Daisy's joint layout; if models/paul.glb loads, its skinned mesh replaces the stand-in and follows the same joints. */
const PAUL = {
  glbDrop: .155,          // seated in the cart: the model's bottom rests on the cushion (its pelvis bone sits .16 above the stand-in's hips)
  H: 1.83,                 // his height in metres (stand-in and GLB are both scaled to this)
  GLB_URL: 'models/paul.glb', GLB_YAW: 0, // the model must face +Z (glTF default); GLB_YAW turns it if it does not
  phase: '', t: 0, swingT: -1, off: 2.6, spot: new V3(), yaw: 0, walkPh: 0, cheer: 0, ctx: 'none',
  plan: null, saved: null, glb: null, rideLinesFor: 'daisy',
  pb: { text: '', until: 0 }, voiceLoaded: false, modelRequested: false,
};
const PAUL_CLUBS = { // length = grip top to the sole; lie = shaft-to-ground angle at address; hands = wrist height at address
  driver: { len: 1.12, lie: 56, hands: [.03, .84, .38] },
  iron: { len: .94, lie: 62, hands: [.05, .82, .38] },
  putter: { len: .86, lie: 72, hands: [0, .84, .34] },
};
Object.defineProperties(PAUL, { // these depend on the club in his hands (see PAUL_CLUBS): feet-line distance from the ball, ball contact, end of the finish
  STANCE: { get: () => paulClubSpec().stance },
  IMPACT: { get: () => paulSwing().impact },
  SWING_END: { get: () => paulSwing().end },
});
const gauss = () => { let u = 0; while (!u) u = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * Math.random()); };
Object.assign(G, { vsPaul: false, pax: 'daisy', pball: new V3(), pstrokes: 0, pdone: false, pholed: false, pscores: [], pturn: false });
try { if (localStorage.getItem('ccg-pax') === 'paul') G.pax = 'paul'; } catch (e) {}

/* ---------- Paul's stand-in figure: same skeleton layout as makeGirl() ---------- */
function makeGuy() {
  const g = new THREE.Group();
  const D = hex => new THREE.Color(hex).convertSRGBToLinear(); // pick colours as they should look on screen (the scene's materials are not colour-managed)
  const skin = M(D(0xd49a78), { roughness: .55 }), polo = M(D(0x1c2f5e), { roughness: .92 }), khaki = M(D(0xc2ab80), { roughness: .92 }), hairM = M(D(0x4a2f1c), { roughness: .6 });
  const shoe = M(D(0xe8e8e4), { roughness: .7 }), dark = M(D(0x1b1612), { roughness: .6 }), white = M(D(0xefefef), { roughness: .4 }), belt = M(D(0x2a2018), { roughness: .6 });
  const sph = (r, mat, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 28, 18), mat); m.scale.set(sx, sy, sz); return m; };
  const limb = (r0, r1, len, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, len, 18), mat); m.position.y = -len / 2; return m; };
  const pelvis = new THREE.Group(); g.add(pelvis);
  const spine = new THREE.Group(); spine.position.y = .92; pelvis.add(spine);
  // chest and waist: wider shoulders than Daisy, tapering to the belt
  const prof = [[0, 0], [.155, 0], [.165, .05], [.155, .2], [.16, .27], [.19, .38], [.215, .46], [.22, .5], [.15, .57], [.07, .61], [0, .61]].map(([x, y]) => new THREE.Vector2(x, y));
  const torso = new THREE.Mesh(new THREE.LatheGeometry(prof, 32), polo); torso.scale.z = .68; torso.position.y = .03; spine.add(torso);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(.075, .02, 8, 24), polo); collar.rotation.x = Math.PI / 2; collar.position.y = .64; spine.add(collar);
  for (const sx of [-1, 1]) { const fl = new THREE.Mesh(new THREE.BoxGeometry(.06, .012, .07), polo); fl.position.set(.04 * sx, .635, .07); fl.rotation.set(.5, -.35 * sx, .35 * sx); spine.add(fl); }
  const plk = new THREE.Mesh(new THREE.BoxGeometry(.03, .16, .008), M(D(0x142347), { roughness: .9 })); plk.position.set(0, .54, .152); spine.add(plk);
  const shortsP = [[0, 0], [.205, 0], [.2, .08], [.185, .2], [0, .2]].map(([x, y]) => new THREE.Vector2(x, y));
  const shorts = new THREE.Mesh(new THREE.LatheGeometry(shortsP, 32), khaki); shorts.scale.z = .72; shorts.position.y = .81; pelvis.add(shorts);
  const bt = new THREE.Mesh(new THREE.TorusGeometry(.19, .013, 8, 32), belt); bt.rotation.x = Math.PI / 2; bt.scale.set(1, .72, 1); bt.position.y = .995; pelvis.add(bt);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(.055, .062, .13, 16), skin); neck.position.y = .69; spine.add(neck);
  // head: strong jaw, short brown hair
  const head = new THREE.Group(); head.position.y = .84; spine.add(head);
  head.add(sph(.107, skin, .92, 1.1, 1));
  const jaw = sph(.08, skin, 1.12, .78, 1); jaw.position.set(0, -.062, .028); head.add(jaw);
  const chin = sph(.034, skin, 1.2, .8, .9); chin.position.set(0, -.12, .068); head.add(chin);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(.015, .045, 12), skin); nose.rotation.x = Math.PI / 2 - .25; nose.position.set(0, -.012, .108); head.add(nose);
  for (const sx of [-1, 1]) {
    const ear = sph(.023, skin, .5, 1, .8); ear.position.set(.098 * sx, -.005, 0); head.add(ear);
    const eye = sph(.014, white, 1.2, .8, .6); eye.position.set(.038 * sx, .02, .097); head.add(eye);
    const iris = sph(.0075, M(D(0x3a2a1a), { roughness: .3 }), 1, 1, .6); iris.position.set(.038 * sx, .02, .104); head.add(iris);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(.04, .009, .01), hairM); brow.position.set(.04 * sx, .047, .1); brow.rotation.z = -.12 * sx; head.add(brow);
  }
  const lips = sph(.02, M(D(0xa85f58), { roughness: .4 }), 1.4, .4, .6); lips.position.set(0, -.062, .096); head.add(lips);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(.115, 32, 20, 0, Math.PI * 2, 0, Math.PI * .56), hairM); hair.scale.set(.97, 1.08, 1.05); hair.rotation.x = -.3; hair.position.set(0, .012, -.008); head.add(hair);
  const back = sph(.1, hairM, .98, .95, .9); back.position.set(0, .0, -.035); head.add(back);
  const quiff = sph(.05, hairM, 1.5, .6, 1); quiff.position.set(0, .1, .06); quiff.rotation.x = -.3; head.add(quiff);
  for (const sx of [-1, 1]) { const sb = sph(.02, hairM, .6, 1.5, .8); sb.position.set(.095 * sx, .025, .035); head.add(sb); }
  // golf cap: white crown (squashed hemisphere) with a navy brim, brim facing forward
  const capW = M(D(0xeeeeea), { roughness: .8 }), capN = M(D(0x142347), { roughness: .8 });
  const crown = new THREE.Mesh(new THREE.SphereGeometry(.118, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), capW); crown.scale.set(.95, .85, 1.1); crown.position.set(0, .05, -.015); head.add(crown); quiff.visible = false;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(.19, .19, .008, 24, 1, false, -Math.PI * .4, Math.PI * .8), capN); brim.scale.set(.6, 1, .85); brim.position.set(0, .052, -.005); brim.rotation.x = .1; head.add(brim);
  // arms: shoulder -> elbow -> hand (hands can hold a drink, like Daisy's)
  const arms = [];
  for (const sx of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(.235 * sx, .53, 0); spine.add(sh);
    sh.add(sph(.06, polo));
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(.068, .064, .15, 18), polo); sleeve.position.y = -.06; sh.add(sleeve);
    sh.add(limb(.052, .042, .28, skin));
    const elbow = new THREE.Group(); elbow.position.y = -.28; sh.add(elbow); elbow.add(sph(.042, skin)); elbow.add(limb(.04, .031, .25, skin));
    const hand = new THREE.Group(); hand.position.y = -.28; elbow.add(hand); hand.add(sph(.04, skin, .85, 1.3, .6));
    const cup = new THREE.Group(); cup.position.set(0, -.04, .04); cup.visible = false; hand.add(cup);
    cup.add(new THREE.Mesh(new THREE.CylinderGeometry(.045, .035, .13, 20), M(0xf6f6f2, { roughness: .4 })));
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(.047, .047, .015, 20), M(0x2357a8, { roughness: .4 })); lid.position.y = .07; cup.add(lid);
    const straw = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .12, 8), M(0xff5fa2, { roughness: .5 })); straw.position.set(.012, .12, 0); straw.rotation.z = -.15; cup.add(straw);
    arms.push({ sh, elbow, hand, cup });
  }
  const legs = [];
  for (const sx of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(.095 * sx, .9, 0); pelvis.add(hip);
    hip.add(limb(.078, .055, .44, skin)); hip.add(limb(.092, .082, .3, khaki));
    const knee = new THREE.Group(); knee.position.y = -.44; hip.add(knee); knee.add(sph(.055, skin)); knee.add(limb(.05, .034, .42, skin));
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(.037, .037, .09, 16), white); sock.position.y = -.38; knee.add(sock);
    const foot = sph(.05, shoe, .9, .62, 2.0); foot.position.set(0, -.45, .05); knee.add(foot);
    legs.push({ hip, knee });
  }
  const raw = new THREE.Box3().setFromObject(g).getSize(new V3()).y; pelvis.scale.setScalar(PAUL.H / raw);
  // his clubs: placed every frame from the swing data, with both hands on the grip (hidden while he drives)
  const club = makeClubs(D, dark); g.add(club);
  const clubHead = new THREE.Object3D(); club.add(clubHead);
  const pony = new THREE.Group(); // poseGirl() expects one; Paul has no ponytail
  const body = []; g.traverse(o => { if (o.isMesh && !club.getObjectById(o.id)) body.push(o); });
  g.userData = { head, arms, legs, pony, pelvis, spine, club, clubHead, body, cur: null, gc: null, lookYaw: 0, lookPitch: 0, lookT: -9, lastT: 0, serveSide: 1 };
  return shadowy(g);
}
const paul = makeGuy();
paul.visible = false; scene.add(paul);
const paxFig = () => G.pax === 'paul' ? paul : cart.girl; // who sits in the passenger seat

/* ---------- Paul's clubs and golf swing ----------
   The club leads: for each moment of the swing we key where his lead (left) wrist is and which way the shaft points, in his own
   space (x = toward the target, y = up, z = toward the ball; the ball is at z = STANCE). Both hands are put on the grip with a
   two-bone IK, first on the stand-in's arms and again on the GLB's own arm bones (its proportions differ), so the hands and the
   club always meet. The body (hips, shoulders, head, legs) is keyed separately: a real sequence, hips first on the way down. */
const paulClubKind = () => { const c = PAUL.plan ? PAUL.plan.club : 0; return c === PUTTER ? 'putter' : c <= 1 ? 'driver' : 'iron'; };
const PAUL_BALL_Y = BALL_R * .6;
function paulClubSpec() { // where his hands and the club head sit at address for the club in hand (cached per club)
  const k = paulClubKind(), c = PAUL_CLUBS[k];
  if (c.stance === undefined) {
    const h = new V3(...c.hands), reach = c.len - .05, dy = h.y - PAUL_BALL_Y, dx = -BALL_R * 1.1 - h.x;
    c.stance = h.z + Math.sqrt(Math.max(.01, reach * reach - dy * dy - dx * dx));
    c.head = new V3(-BALL_R * 1.1, PAUL_BALL_Y, c.stance); c.addr = h; c.kind = k;
  }
  return c;
}
function makeClubs(D, gripM) {
  const all = new THREE.Group(); all.userData.kinds = {};
  const steel = M(D(0xd4d8dc), { roughness: .22, metalness: .95 }), graphite = M(D(0x1d2126), { roughness: .3, metalness: .5 });
  const chrome = M(D(0xe6e9ec), { roughness: .12, metalness: 1 }), black = M(D(0x16181a), { roughness: .45, metalness: .3 }), white = M(D(0xf4f4f0), { roughness: .5 });
  const hd = (mesh, x, y, z) => { mesh.position.set(x, y, z); return mesh; };
  for (const [kind, spec] of Object.entries(PAUL_CLUBS)) {
    const g = new THREE.Group(), L = spec.len, lam = THREE.MathUtils.degToRad(spec.lie);
    // grip and shaft run down the club's -Y axis from the grip top (0) to the hosel (-L)
    g.add(hd(new THREE.Mesh(new THREE.CylinderGeometry(.0145, .0115, .27, 12), gripM), 0, -.135, 0));
    g.add(hd(new THREE.Mesh(new THREE.CylinderGeometry(.0065, .0045, L - .29, 8), steel), 0, -.27 - (L - .29) / 2, 0));
    // the head, built in its own frame (x toward the toe, y up, face toward -z) and turned to the club's lie angle
    const head = new THREE.Group();
    if (kind === 'driver') {
      const crown = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), graphite); crown.scale.set(.058, .03, .048); head.add(hd(crown, .056, .03, .046));
      head.add(hd(new THREE.Mesh(new THREE.BoxGeometry(.1, .045, .004), steel), .056, .028, .002)); // face
      head.add(hd(new THREE.Mesh(new THREE.BoxGeometry(.09, .004, .07), steel), .056, .002, .042)); // sole
    } else if (kind === 'iron') {
      head.add(hd(new THREE.Mesh(new THREE.BoxGeometry(.078, .046, .012), chrome), .042, .024, .006));
      head.add(hd(new THREE.Mesh(new THREE.BoxGeometry(.066, .02, .012), chrome), .044, .012, .016)); // cavity back
      for (let i = 0; i < 5; i++) head.add(hd(new THREE.Mesh(new THREE.BoxGeometry(.05, .0015, .001), black), .042, .012 + i * .007, -.0002)); // grooves
    } else {
      head.add(hd(new THREE.Mesh(new THREE.BoxGeometry(.105, .026, .03), black), .05, .015, .016));
      head.add(hd(new THREE.Mesh(new THREE.BoxGeometry(.003, .0015, .022), white), .05, .0285, .017)); // alignment line
    }
    const hosel = new THREE.Mesh(new THREE.CylinderGeometry(.0075, .0085, .06, 8), kind === 'driver' ? graphite : kind === 'iron' ? chrome : black);
    hosel.position.set(-Math.cos(lam) * .03, Math.sin(lam) * .03, 0); hosel.rotation.z = Math.PI / 2 - lam; head.add(hosel);
    const Xc = new V3(Math.sin(lam), Math.cos(lam), 0), Yc = new V3(-Math.cos(lam), Math.sin(lam), 0), Zc = new V3(0, 0, 1);
    head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(Xc, Yc, Zc).transpose());
    head.position.set(0, -L, 0); g.add(head);
    g.visible = kind === 'iron'; all.add(g); all.userData.kinds[kind] = g;
  }
  return all;
}

/* body keyframes (stand-in joints; the arms are solved by IK during the swing) */
const PG_KEYS = ['py', 'sx', 'sy', 'sz', 'hx', 'hy', 'hz', 'pyaw', 'a0x', 'a0z', 'e0x', 'e0z', 'a1x', 'a1z', 'e1x', 'e1z', 'w1', 'l0h', 'l0k', 'l1h', 'l1k', 'lz'];
const PG_IDLE = { py: 0, sx: .05, sy: 0, sz: 0, hx: 0, hy: 0, hz: 0, pyaw: 0, a0x: .04, a0z: .08, e0x: -.25, e0z: 0, a1x: -.32, a1z: -.1, e1x: -.5, e1z: 0, w1: 0, l0h: 0, l0k: .04, l1h: 0, l1k: .04, lz: .04 };
const PG_ADDR = Object.assign({}, PG_IDLE, { py: -.04, sx: .52, sz: .07, hx: -.35, a0x: -.85, a1x: -.85, a0z: .2, a1z: -.2, e0x: -.2, e1x: -.2, l0h: -.3, l1h: -.3, l0k: .45, l1k: .45, lz: .13 });
const pk = o => Object.assign({}, PG_ADDR, o);
// legs[0] / arms[0] are his right (trail) side, legs[1] / arms[1] his left (lead) side. pyaw/sy > 0 turn him toward the target.
const PAUL_SWINGS = {
  // modelled on the classic mechanics of a modern tour swing: ~3:1 tempo, wide one-piece takeaway, big shoulder turn over a
  // restricted hip turn, lower body starts down with a slight squat, hips ~40 degrees open at impact with the head behind the ball,
  // lead leg posts up, full extension, and a tall balanced finish with the club wrapped behind the neck
  full: { impact: 1.8, end: 3.7, keys: [
    [0, pk({}), [0, 0, 0], null],                                                                       // address: athletic, knees flexed, bent from the hips
    [.8, pk({}), [0, 0, 0], null],
    [1.0, pk({ pyaw: -.1, sy: -.35, hy: .3 }), [-.2, .86, -.02], [-.9, -.15, .25]],                         // takeaway: one piece, low and wide
    [1.2, pk({ pyaw: -.3, sy: -.75, hy: .65, l1h: -.27, l1k: .55 }), [-.36, .96, -.1], [-.98, .05, .15]],   // club parallel to the ground, toe up
    [1.38, pk({ pyaw: -.55, sy: -1.0, sx: .52, hy: .95, l1h: -.24, l1k: .62 }), [-.44, 1.2, -.16], [-.05, .99, .1]], // lead arm parallel, wrists set
    [1.55, pk({ pyaw: -.75, sy: -1.15, sx: .5, sz: .12, hy: 1.15, l0h: -.3, l0k: .42, l1h: -.2, l1k: .7 }), [-.34, 1.52, -.17], [.92, -.08, -.38]], // top (hands high and wide, away from the head): big shoulder turn, club at parallel
    [1.63, pk({ pyaw: -.45, sy: -1.25, sz: .1, py: -.09, hy: 1.0, l0h: -.34, l0k: .62, l1h: -.3, l1k: .62 }), [-.38, 1.3, -.13], [.5, .4, -.75]],  // transition: hips start, slight squat, lag held
    [1.72, pk({ pyaw: .2, sy: -.75, sz: .02, py: -.08, hy: .4, l0k: .62, l1h: -.25, l1k: .45 }), [-.25, 1.0, -.12], [-.45, .88, .15]],   // delivery: hips clearing, club still lagging
    [1.77, pk({ pyaw: .55, sy: -.6, sz: -.08, py: -.06, hy: .05, l1k: .2, l0k: .62 }), [-.1, .86, -.03], [-.85, -.45, .25]],
    [1.8, pk({ pyaw: .7, sy: -.5, sz: -.12, py: -.04, hy: -.25, l1h: -.1, l1k: .05, l0h: -.2, l0k: .6 }), [.08, .02, .01], null],   // impact: hips ~40 deg open, head behind the ball, lead leg posted
    [1.9, pk({ pyaw: .95, sy: -.1, sz: -.12, hy: -.3, l1h: -.06, l1k: .04, l0h: -.15, l0k: .65 }), [.3, .92, -.02], [.95, .1, .3]],   // full extension
    [2.1, pk({ pyaw: 1.15, sy: .35, sx: .3, sz: -.08, hx: -.2, hy: -.35, l1h: -.03, l1k: .03, l0h: -.12, l0k: .65 }), [.28, 1.3, -.22], [.1, .98, -.1]],
    [2.45, pk({ py: 0, pyaw: 1.4, sy: .45, sx: .05, sz: -.04, hx: -.08, hy: -.28, l1h: 0, l1k: .03, l0h: -.1, l0k: .65, lz: .1 }), [0, 1.52, -.45], [-.75, -.45, -.5]],                                                     // finish: tall, chest past the target, club behind the neck
    [3.7, pk({ py: 0, pyaw: 1.4, sy: .45, sx: .05, sz: -.04, hx: -.08, hy: -.28, l1h: 0, l1k: .03, l0h: -.1, l0k: .65, lz: .1 }), [0, 1.52, -.45], [-.75, -.45, -.5]],
  ] },
  putt: { impact: 1.55, end: 2.9, keys: [ // a short pendulum: shoulders rock, wrists quiet, head still
    [0, pk({ sx: .5, hx: -.42, l0h: -.18, l1h: -.18, l0k: .25, l1k: .25, lz: .1 }), [0, 0, 0], null],
    [.6, pk({ sx: .5, hx: -.42, l0h: -.18, l1h: -.18, l0k: .25, l1k: .25, lz: .1 }), [0, 0, 0], null],
    [1.15, pk({ sx: .5, hx: -.42, sz: .06, l0h: -.18, l1h: -.18, l0k: .25, l1k: .25, lz: .1 }), [-.1, .02, 0], 'back'],
    [1.55, pk({ sx: .5, hx: -.42, sz: -.01, l0h: -.18, l1h: -.18, l0k: .25, l1k: .25, lz: .1 }), [.02, 0, 0], null],
    [1.85, pk({ sx: .5, hx: -.4, sz: -.07, l0h: -.18, l1h: -.18, l0k: .25, l1k: .25, lz: .1 }), [.13, .025, 0], 'thru'],
    [2.9, pk({ sx: .5, hx: -.4, sz: -.07, l0h: -.18, l1h: -.18, l0k: .25, l1k: .25, lz: .1 }), [.13, .025, 0], 'thru'],
  ] },
};
const paulSwing = () => PAUL_SWINGS[paulClubKind() === 'putter' ? 'putt' : 'full'];
// resolve a key's club data: hand offsets are relative to the address hands for 'null'/'back'/'thru' keys, absolute otherwise
function paulKeyClub(key, spec) {
  const [, , hv, dv] = key, A = spec.addr;
  const absolute = Array.isArray(dv);
  const H = absolute ? new V3(hv[0], hv[1], hv[2] + A.z) : A.clone().add(new V3(...hv));
  let D;
  if (absolute) D = new V3(...dv).normalize();
  else { const head = spec.head.clone(); if (dv === 'back') head.x -= .24; if (dv === 'thru') head.x += .3; D = head.sub(H).normalize(); }
  return { H, D };
}
const _sq = new THREE.Quaternion();
function paulSwingAt(t) { // body pose, lead-wrist position and shaft direction at swing time t (Paul's space)
  const sw = paulSwing(), K = sw.keys, spec = paulClubSpec();
  let i = 1; while (i < K.length - 1 && t > K[i][0]) i++;
  const k0 = K[i - 1], k1 = K[i], u0 = clamp((t - k0[0]) / (k1[0] - k0[0]), 0, 1), u = u0 * u0 * (3 - 2 * u0);
  const body = {}; for (const k of PG_KEYS) body[k] = k0[1][k] + (k1[1][k] - k0[1][k]) * u;
  // hands: Catmull-Rom through the keyed positions; shaft: rotate from one keyed direction to the next
  const P = j => paulKeyClub(K[clamp(j, 0, K.length - 1)], spec);
  const p0 = P(i - 2).H, p1 = P(i - 1).H, p2 = P(i).H, p3 = P(i + 1).H, t2 = u * u, t3 = t2 * u;
  const H = p1.clone().multiplyScalar(2).add(p2.clone().sub(p0).multiplyScalar(u)).add(p0.clone().multiplyScalar(2).sub(p1.clone().multiplyScalar(5)).add(p2.clone().multiplyScalar(4)).sub(p3).multiplyScalar(t2))
    .add(p3.clone().sub(p0).add(p1.clone().multiplyScalar(3)).sub(p2.clone().multiplyScalar(3)).multiplyScalar(t3)).multiplyScalar(.5);
  const d0 = P(i - 1).D, d1 = P(i).D; _sq.setFromUnitVectors(d0, d1); const D = d0.clone().applyQuaternion(new THREE.Quaternion().slerp(_sq, u)).normalize();
  return { body, H, D };
}
function guyTarget(mode, now) {
  if (mode === 'swing') return paulSwingAt(PAUL.swingT).body;
  if (mode === 'addr') { const T = paulSwingAt(0).body; T.hy = Math.sin(now * .8) * .05; return T; }
  const T = Object.assign({}, PG_IDLE);
  if (mode === 'walk') {
    const s = Math.sin(PAUL.walkPh);
    T.l0h = s * .6; T.l1h = -s * .6; T.l0k = .2 + Math.max(0, -s) * .8; T.l1k = .2 + Math.max(0, s) * .8;
    T.a0x = -s * .4; T.a1x = -.35 + s * .2; T.sx = .08; T.py = -Math.abs(Math.cos(PAUL.walkPh)) * .02; T.hy = Math.sin(now * .5) * .2;
  } else if (mode === 'cheer') { // fist pump
    T.a0x = -2.8; T.a0z = -.15; T.e0x = -.7 + Math.sin(now * 14) * .15; T.hx = -.2; T.sx = -.04; T.py = Math.abs(Math.sin(now * 9)) * .02;
  } else { // idle: weight on one leg, club at his side, glancing around
    T.sx += Math.sin(now * 1.5) * .012; T.hy = Math.sin(now * .35) * .45; T.hx = Math.sin(now * .5) * .05; T.sz = Math.sin(now * .6) * .015;
  }
  return T;
}
function applyGuyPose(u, c) {
  u.pelvis.position.y = c.py; u.pelvis.rotation.y = c.pyaw;
  u.spine.rotation.set(c.sx, c.sy, c.sz); u.head.rotation.set(c.hx, c.hy, c.hz);
  const [A0, A1] = u.arms, [L0, L1] = u.legs;
  A0.sh.rotation.set(c.a0x, 0, c.a0z); A0.elbow.rotation.set(c.e0x, 0, c.e0z); A0.hand.rotation.set(c.w1 * .6, 0, 0);
  A1.sh.rotation.set(c.a1x, 0, c.a1z); A1.elbow.rotation.set(c.e1x, 0, c.e1z); A1.hand.rotation.set(c.w1, 0, 0);
  L0.hip.rotation.order = L1.hip.rotation.order = 'YXZ'; // the legs turn back against the hips so his feet stay planted while he rotates
  L0.hip.rotation.set(c.l0h, -c.pyaw * .85, -c.lz); L0.knee.rotation.x = c.l0k; L1.hip.rotation.set(c.l1h, -c.pyaw * .85, c.lz); L1.knee.rotation.x = c.l1k;
  A0.cup.visible = A1.cup.visible = false;
}
/* two-bone IK: turn joint a (shoulder) and b (elbow) so that c (wrist) reaches the world-space target; the elbow bends toward pole */
const _iv = [new V3(), new V3(), new V3(), new V3(), new V3()], _iq = new THREE.Quaternion(), _iw = new THREE.Quaternion(), _ip = new THREE.Quaternion();
function turnToward(o, from, to) { // rotate o (in world space) so the direction `from` becomes `to`
  _iq.setFromUnitVectors(from.normalize(), to.normalize());
  o.getWorldQuaternion(_iw); o.parent.getWorldQuaternion(_ip);
  o.quaternion.copy(_ip.invert().multiply(_iq.multiply(_iw))); o.updateMatrixWorld(true);
}
function ik2(a, b, c, target, pole) {
  const A = a.getWorldPosition(_iv[0]), B = b.getWorldPosition(_iv[1]), C = c.getWorldPosition(_iv[2]);
  const l1 = A.distanceTo(B), l2 = B.distanceTo(C), dir = target.clone().sub(A); let d = dir.length(); dir.normalize();
  d = clamp(d, Math.abs(l1 - l2) + 1e-3, (l1 + l2) * .999);
  const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
  const perp = pole.clone().sub(A); perp.addScaledVector(dir, -perp.dot(dir)).normalize();
  const E = A.clone().addScaledVector(dir, l1 * cosA).addScaledVector(perp, l1 * sinA), T = A.clone().addScaledVector(dir, d);
  turnToward(a, B.clone().sub(A), E.clone().sub(A));
  const B2 = b.getWorldPosition(_iv[3]), C2 = c.getWorldPosition(_iv[4]);
  turnToward(b, C2.clone().sub(B2), T.sub(B2));
}
/* place the club for this frame and put both stand-in hands on its grip */
const paulGrip = { lead: new V3(), trail: new V3(), D: new V3(), on: false };
function paulClubPose(mode, now) {
  const u = paul.userData, club = u.club, spec = paulClubSpec();
  for (const [k, g] of Object.entries(club.userData.kinds)) g.visible = k === spec.kind;
  const swinging = mode === 'swing' || mode === 'addr';
  paulGrip.on = swinging;
  if (!swinging) { u.arms.forEach(a => { a.sh.scale.setScalar(1); a.hand.scale.setScalar(1); }); return; } // idle, walking, cheering: the club rides in his lead hand (placed in paulClubFollow)
  const s = paulSwingAt(mode === 'swing' ? PAUL.swingT : 0);
  if (mode === 'addr') s.H.x += Math.sin(now * 9) * .012; // a little waggle while he settles over the ball
  paul.updateMatrixWorld(true);
  paulGrip.lead.copy(paul.localToWorld(s.H.clone()));
  paulGrip.trail.copy(paul.localToWorld(s.H.clone().addScaledVector(s.D, .075))); // overlapping grip: trail hand just below the lead
  paulGrip.D.copy(s.D).transformDirection(paul.matrixWorld);
  paulPlaceClub(s.H, s.D);
  // stand-in arms: lead (left) wrist at the top of the grip, trail (right) wrist just below it; elbows hang toward the ground
  const [A0, A1] = u.arms;
  for (const [arm, tgt] of [[A1, paulGrip.lead], [A0, paulGrip.trail]]) {
    arm.sh.scale.setScalar(1); arm.hand.scale.setScalar(1); arm.sh.updateMatrixWorld(true);
    const sh = arm.sh.getWorldPosition(new V3()), pole = sh.clone().add(new V3(0, -.6, 0)).addScaledVector(tgt.clone().sub(sh).normalize(), .1);
    const reach = sh.distanceTo(arm.elbow.getWorldPosition(new V3())) + arm.elbow.getWorldPosition(new V3()).distanceTo(arm.hand.getWorldPosition(new V3())), need = sh.distanceTo(tgt) / .985;
    if (need > reach) { const k = Math.min(1.25, need / reach); arm.sh.scale.setScalar(k); arm.hand.scale.setScalar(1 / k); arm.sh.updateMatrixWorld(true); } // arms a touch short for the grip: stretch just enough
    ik2(arm.sh, arm.elbow, arm.hand, tgt, pole);
  }
}
function paulPlaceClub(Hl, Dl) { // grip top just above the lead wrist, shaft along D, face toward the target (Paul's space)
  const club = paul.userData.club, Y = Dl.clone().negate(), F = new V3(1, 0, 0);
  if (Math.abs(F.dot(Dl)) > .9) F.set(0, 1, 0);
  const Z = F.clone().addScaledVector(Dl, -F.dot(Dl)).normalize().negate(), X = new V3().crossVectors(Y, Z).normalize();
  club.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z.crossVectors(X, Y)));
  club.position.copy(Hl).addScaledVector(Dl, -.04);
}
/* after the GLB has been posed from the stand-in: put its own hands on the grip too (its arms are a different length) */
function paulClubGLB() {
  const m = PAUL.glb, u = paul.userData;
  if (!m) { if (!paulGrip.on) paulClubFollow(u.arms[1].hand); return; }
  const B = m.bones; m.root.updateMatrixWorld(true);
  if (!paulGrip.on) { // open hands and normal arms again while he walks, idles or cheers
    for (const s of ['l', 'r']) { for (const n of ['upperarm_', 'hand_']) if (B[n + s]) B[n + s].scale.setScalar(1); for (const k in FINGER_CURL) for (let i = 1; i <= 3; i++) { const b = B[`${k}_0${i}_${s}`]; if (b && b.userData.rest) b.quaternion.copy(b.userData.rest); } }
    if (B.hand_l) paulClubFollow(B.hand_l); return;
  }
  if (B.spine_01 && B.upperarm_l && B.upperarm_r) { // match the stand-in's forward bend: point the GLB's shoulder line where the stand-in's is
    const base = B.spine_01.getWorldPosition(new V3()), mid = v => v[0].getWorldPosition(new V3()).add(v[1].getWorldPosition(new V3())).multiplyScalar(.5);
    const want = mid([u.arms[0].sh, u.arms[1].sh]).sub(paul.userData.pelvis.getWorldPosition(new V3()).setY(base.y)).normalize();
    turnToward(B.spine_01, mid([B.upperarm_l, B.upperarm_r]).sub(base), want);
  }
  // the GLB's shoulders sit farther from the hands than the stand-in's: bend the spine toward the grip first, and only stretch the arms for what is left
  if (B.spine_01 && B.upperarm_l && B.upperarm_r && B.lowerarm_l && B.lowerarm_r && B.hand_l && B.hand_r) {
    for (const s of ['l', 'r']) { B['upperarm_' + s].scale.setScalar(1); B['hand_' + s].scale.setScalar(1); }
    for (let it = 0; it < 3; it++) {
      B.spine_01.updateMatrixWorld(true);
      const wp = o => o.getWorldPosition(new V3()), base = wp(B.spine_01);
      const reach = Math.min(...['l', 'r'].map(s => wp(B['upperarm_' + s]).distanceTo(wp(B['lowerarm_' + s])) + wp(B['lowerarm_' + s]).distanceTo(wp(B['hand_' + s]))));
      const S = wp(B.upperarm_l).add(wp(B.upperarm_r)).multiplyScalar(.5), G = paulGrip.lead.clone().add(paulGrip.trail).multiplyScalar(.5);
      const over = S.distanceTo(G) - reach * .93; if (over <= .002) break; // aim for arms that are not quite straight, so little or no stretch is needed
      const r = S.clone().sub(base), want = G.clone().sub(base).setLength(r.length());
      const ang = Math.min(r.angleTo(want), over / Math.max(.2, r.length()) * 1.2, .35);
      const to = r.clone().normalize().lerp(want.normalize(), r.angleTo(want) > 1e-4 ? ang / r.angleTo(want) : 0);
      turnToward(B.spine_01, r, to);
    }
  }
  for (const [s, tgt] of [['l', paulGrip.lead], ['r', paulGrip.trail]]) {
    const a = B['upperarm_' + s], b = B['lowerarm_' + s], c = B['hand_' + s]; if (!a || !b || !c) continue;
    a.scale.setScalar(1); c.scale.setScalar(1); a.updateMatrixWorld(true);
    const sh = a.getWorldPosition(new V3()), pole = sh.clone().add(new V3(0, -.6, 0)).addScaledVector(tgt.clone().sub(sh).normalize(), .1);
    // his arms are a little short for the grip at the top of the backswing: lengthen the arm (and keep the hand its size) just enough to reach
    const reach = sh.distanceTo(b.getWorldPosition(new V3())) + b.getWorldPosition(new V3()).distanceTo(c.getWorldPosition(new V3())), need = sh.distanceTo(tgt) / .985;
    if (need > reach) { const k = Math.min(1.3, need / reach); a.scale.setScalar(k); c.scale.setScalar(1 / k); a.updateMatrixWorld(true); }
    ik2(a, b, c, tgt, pole);
    const f = B['middle_01_' + s]; // turn the hand so the fingers wrap down the grip
    if (f) { const w = c.getWorldPosition(new V3()), fp = f.getWorldPosition(new V3()), fore = w.clone().sub(b.getWorldPosition(new V3())).normalize(); turnToward(c, fp.sub(w), fore.lerp(paulGrip.D, .6)); }
    paulCurl(B, s, 1);
  }
}
/* closed, gripping hands: curl each finger joint about the local axis (and direction) that pulls the fingertips toward the palm, found once per bone */
const FINGER_CURL = { index: [.95, 1.25, .8], middle: [1.0, 1.3, .85], ring: [1.0, 1.3, .85], pinky: [1.0, 1.3, .85], thumb: [.35, .5, .4] };
function paulCurl(B, s, amt) {
  const hand = B['hand_' + s]; if (!hand) return;
  for (const [fn, ang] of Object.entries(FINGER_CURL)) {
    const ch = [1, 2, 3].map(i => B[`${fn}_0${i}_${s}`]); if (!ch[0] || !ch[1] || !ch[2]) continue;
    if (!ch[0].userData.curl) { // find the curl axis: try local X and Z both ways, keep the one that brings the tip closest to the wrist
      ch.forEach(b => { b.userData.rest = b.quaternion.clone(); });
      const w = hand.getWorldPosition(new V3()), out = [];
      for (let j = 0; j < 3; j++) {
        const tipB = ch[Math.min(j + 1, 2)]; let best = null, bd = 1e9;
        for (const ax of [new V3(1, 0, 0), new V3(-1, 0, 0), new V3(0, 0, 1), new V3(0, 0, -1)]) {
          ch[j].quaternion.copy(ch[j].userData.rest).multiply(new THREE.Quaternion().setFromAxisAngle(ax, .8)); ch[j].updateMatrixWorld(true);
          const d = tipB.getWorldPosition(new V3()).distanceTo(w) + (j === 2 ? ch[2].getWorldPosition(new V3()).distanceTo(w) : 0); if (d < bd) { bd = d; best = ax; }
        }
        ch[j].quaternion.copy(ch[j].userData.rest); ch[j].updateMatrixWorld(true); out.push(best);
      }
      out[2] = out[1]; ch[0].userData.curl = out;
    }
    ch.forEach((b, j) => { b.quaternion.copy(b.userData.rest).multiply(new THREE.Quaternion().setFromAxisAngle(ch[0].userData.curl[j], ang[j] * amt)); b.updateMatrixWorld(true); });
  }
}
function paulClubFollow(hand) { // not swinging: the club hangs from his lead hand, toe down, angled a little forward
  paul.updateMatrixWorld(true); hand.updateMatrixWorld(true);
  const w = paul.worldToLocal(hand.getWorldPosition(new V3()));
  paulPlaceClub(w.add(new V3(0, -.04, .02)), new V3(.12, -.97, .2).normalize());
}
function resetGuyJoints() { // clear what the golf poses set that poseGirl() does not touch
  const u = paul.userData; u.pelvis.rotation.set(0, 0, 0); u.arms.forEach(a => a.hand.rotation.set(0, 0, 0)); u.legs.forEach(l => { l.hip.rotation.z = 0; l.hip.rotation.y = 0; }); u.gc = null; u.cur = null;
}

/* ---------- optional GLB character models (MakeHuman "game_engine" rig): models/paul.glb and models/daisy.glb ----------
   One hook for both figures. A model is only used if every mesh is skinned and its skeleton lines up with the body; otherwise the
   procedural stand-in stays (quietly). The stand-in's joints keep driving the pose: each frame their world rotations are retargeted
   onto the matching bones, so every existing pose (golf, drive, serve, run, help-up...) works on the GLB without extra code. */
function glbLoad(fig, cfg, label) { // fetch lazily; failures keep the stand-in
  if (cfg.modelRequested) return; if (!LOAD.go(() => glbLoad(fig, cfg, label))) return; cfg.modelRequested = true;
  try {
    if (!THREE.GLTFLoader) { LOAD.step(cfg === DAISY ? 'daisy' : 'paul'); return; }
    // the model ships as <name>.glb.js (base64 in window.CCG_MODELS), which loads from file:// and from hosts that don't serve .glb
    const key = cfg.GLB_URL.replace(/^.*\//, '').replace(/\.glb$/, '');
    const use = () => {
      const b64 = (window.CCG_MODELS || {})[key]; if (!b64) { LOAD.step(key); return; }
      const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      delete window.CCG_MODELS[key]; // free the base64 copy
      new THREE.GLTFLoader().parse(buf.buffer, '', gltf => { try { glbAttach(fig, cfg, gltf.scene); } catch (e) { console.warn(label + ' model not used:', e && e.message); } LOAD.step(key); }, () => LOAD.step(key));
    };
    const s = document.createElement('script'); s.src = cfg.GLB_URL + '.js'; s.onload = use; s.onerror = () => LOAD.step(key); document.head.appendChild(s);
  } catch (e) { LOAD.step(cfg === DAISY ? 'daisy' : 'paul'); }
}
const ensurePaulModel = () => glbLoad(paul, PAUL, 'Paul');
const ensureDaisyModel = () => glbLoad(cart.girl, DAISY, 'Daisy');
const PG_BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'clavicle_l', 'clavicle_r', 'upperarm_l', 'lowerarm_l', 'hand_l', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'thigh_r', 'calf_r', 'foot_r'];
const PG_CHILD = { upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r', thigh_l: 'calf_l', calf_l: 'foot_l', thigh_r: 'calf_r', calf_r: 'foot_r' };
function glbAttach(fig, cfg, root) {
  if (cfg === DAISY ? DAISY.std : cfg.glb) return;
  // only trust a model that can actually be posed: every mesh skinned, and a skeleton that sits inside the body
  let loose = 0; root.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) loose++; });
  if (loose) throw new Error(loose + ' meshes are not skinned to the rig');
  const holder = new THREE.Group(); holder.rotation.y = cfg.GLB_YAW; holder.add(root);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root), h = box.max.y - box.min.y;
  if (!(h > .05)) throw new Error('empty model');
  root.scale.multiplyScalar(cfg.H / h); root.updateMatrixWorld(true); box.setFromObject(root);
  root.position.x -= (box.min.x + box.max.x) / 2; root.position.z -= (box.min.z + box.max.z) / 2; root.position.y -= box.min.y; // centre it and put the feet on the ground
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
  fig.add(holder); fig.updateMatrixWorld(true);
  const bones = {}; root.traverse(o => { if (o.isBone) bones[o.name.toLowerCase()] = o; });
  const inv = new THREE.Matrix4().copy(fig.matrixWorld).invert(), tq = new THREE.Quaternion(), tv = new V3(), ts = new V3();
  const worldQ = b => { new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld).decompose(tv, tq, ts); return tq.clone(); };
  const worldP = b => new V3().setFromMatrixPosition(new THREE.Matrix4().multiplyMatrices(inv, b.matrixWorld));
  if (!bones.head || !bones.pelvis || Math.abs(worldP(bones.head).y - cfg.H * .93) > cfg.H * .15) { fig.remove(holder); throw new Error('skeleton does not line up with the body'); }
  const m = { root, holder, bones, rest: {}, corr: {}, side: {}, baseY: root.position.y, restP: {} };
  for (const n of Object.keys(bones)) m.rest[n] = worldQ(bones[n]);
  for (const n of Object.keys(bones)) if (/^(hand|thumb|index|middle|ring|pinky)/.test(n)) m.restP[n] = worldP(bones[n]); // the rest-pose hand, in figure space: drinks.js builds the grip from it
  for (const n of PG_BONES) { // lining a bone up with a hanging arm or leg: rotate its rest direction to straight down
    const b = bones[n], c = bones[PG_CHILD[n]];
    if (b && c) m.corr[n] = new THREE.Quaternion().setFromUnitVectors(worldP(c).sub(worldP(b)).normalize(), new V3(0, -1, 0));
  }
  m.corr.hand_l = m.corr.lowerarm_l; m.corr.hand_r = m.corr.lowerarm_r;
  for (const n of ['upperarm_l', 'upperarm_r', 'thigh_l', 'thigh_r']) if (bones[n]) m.side[n] = worldP(bones[n]).x > 0 ? 1 : 0; // character-left sits at +x, which is arms[1] / legs[1]
  // the stand-in's meshes are hidden but its joints (and any club or cup in its hands) keep driving the pose
  fig.userData.body.forEach(o => { o.visible = false; });
  if (cfg.isDaisy) measureArms(fig, m, worldP); // the IK reaches with the model's own arm lengths and shoulders
  cfg.glb = m; if (cfg === DAISY) DAISY.std = m;
  if (cfg.isDaisy) daisyOutfit(); // shows the right one of her two outfits
}
function measureArms(fig, m, worldP) {
  const B = m.bones, S = DAISY.S || 1, out = [null, null]; let L1 = 0, L2 = 0, n = 0;
  for (const s of ['l', 'r']) {
    const sh = B['upperarm_' + s], el = B['lowerarm_' + s], ha = B['hand_' + s]; if (!sh || !el || !ha) return;
    const ai = m.side['upperarm_' + s] ?? (s === 'l' ? 1 : 0), ps = worldP(sh), pe = worldP(el), ph = worldP(ha);
    out[ai] = new V3(ps.x / S, (ps.y - .92 * S) / S, ps.z / S); L1 += ps.distanceTo(pe) / S; L2 += pe.distanceTo(ph) / S; n++;
  }
  IK.L1 = L1 / n; IK.L2 = L2 / n; IK.off = out; console.log('Daisy IK arms', IK.L1.toFixed(3), IK.L2.toFixed(3), out.map(v => v && v.toArray().map(x => +x.toFixed(3))));
}
const _q1 = new THREE.Quaternion(), _qi = new THREE.Quaternion();
function glbSync(fig, cfg) {
  const m = cfg.glb; if (!m || !fig.visible) return;
  const u = fig.userData, B = m.bones; fig.updateMatrixWorld(true);
  const gInv = fig.getWorldQuaternion(new THREE.Quaternion()).invert();
  const D = j => j.getWorldQuaternion(new THREE.Quaternion()).premultiply(gInv);
  const dP = D(u.pelvis), dS = D(u.spine), dH = D(u.head), one = new THREE.Quaternion();
  const d = {
    pelvis: dP, spine_01: dP.clone().slerp(dS, 1 / 3), spine_02: dP.clone().slerp(dS, 2 / 3), spine_03: dS, neck_01: dS.clone().slerp(dH, .5), head: dH, clavicle_l: dS, clavicle_r: dS,
  };
  for (const [s, i] of [['l', 1], ['r', 0]]) {
    const ai = m.side['upperarm_' + s] ?? i, li = m.side['thigh_' + s] ?? i;
    d['upperarm_' + s] = D(u.arms[ai].sh); d['lowerarm_' + s] = D(u.arms[ai].elbow); d['hand_' + s] = D(u.arms[ai].hand);
    d['thigh_' + s] = D(u.legs[li].hip); d['calf_' + s] = D(u.legs[li].knee); d['foot_' + s] = one.clone().slerp(D(u.legs[li].knee), .5);
  }
  const done = {};
  for (const n of PG_BONES) {
    const b = B[n]; if (!b) continue;
    _q1.copy(d[n]); if (m.corr[n]) _q1.multiply(m.corr[n]); _q1.multiply(m.rest[n]); // world target = delta * correction * rest
    const pn = b.parent && b.parent.isBone ? b.parent.name.toLowerCase() : null;
    const pw = pn && done[pn] ? done[pn] : pn ? m.rest[pn] : null;
    done[n] = _q1.clone();
    if (pw) b.quaternion.copy(_qi.copy(pw).invert().multiply(_q1)); else b.quaternion.copy(_q1);
  }
  if (cfg === DAISY) { // feedback: where is the model's wrist relative to the stand-in's, in the figure's parent space (the IK targets live there)
    fig.updateMatrixWorld(true);
    for (const sd of ['l', 'r']) {
      const ai = m.side['upperarm_' + sd] ?? (sd === 'l' ? 1 : 0), hb = B['hand_' + sd]; if (!hb) continue;
      const a = hb.getWorldPosition(new V3()), b = u.arms[ai].hand.getWorldPosition(new V3()), par = fig.parent;
      if (par) { par.worldToLocal(a); par.worldToLocal(b); }
      IK.bias[ai].lerp(a.sub(b), .25);
    }
  }
  m.root.position.y = m.baseY + u.pelvis.position.y - (cfg.glbDrop && fig.parent === cart.group && !u.standing ? cfg.glbDrop : 0); // seated in the cart: the model's bottom rests on the cushion
}
const paulAttachModel = root => glbAttach(paul, PAUL, root), paulSyncGLB = () => glbSync(paul, PAUL), daisySyncGLB = () => glbSync(cart.girl, DAISY);
/* Daisy's two outfits share one rig: the everyday model (DAISY.std) and, in Family mode, models/daisy_family.glb.js (DAISY_FAM: capri pants and a polo) when it exists.
   DAISY.glb is always the outfit in use, so glbSync / mixAfterSync / daisyWrist retarget onto whichever one is showing. Without the family file the everyday model stays. */
const ensureFamilyModel = () => glbLoad(cart.girl, DAISY_FAM, 'Daisy (family)');
function daisyOutfit() {
  const want = famOn() && DAISY_FAM.glb ? DAISY_FAM.glb : (DAISY.std || DAISY.glb); // Family -> Classic before the everyday outfit has arrived: keep the one showing rather than no model
  for (const m of [DAISY.std, DAISY_FAM.glb]) if (m) m.holder.visible = m === want;
  if (want) DAISY.glb = want;
  DAISY.outfit = want && want === DAISY_FAM.glb ? 'family' : 'standard';
}
if (famOn()) LOAD.after.push(ensureDaisyModel); else ensureDaisyModel(); // Daisy is in every mode: queued until the title is up (LOAD.start); in Family mode her everyday outfit loads after the models

/* ---------- Paul's voice: recorded Kokoro clips (voices/voice-paul.js), else a male browser voice ---------- */
const PAUL_LINES = {
  start: ["Let's play. May the best golfer win.", 'Ready when you are.'],
  reactGood: ['Nice shot!', 'Great shot!', "That's a beauty.", 'Well played.'],
  reactGreat: ["Wow, that's close!", 'Okay, now you are just showing off.', 'Beautiful!'],
  reactOk: ['Not bad for a rookie.', 'Solid enough.', 'Fair enough.'],
  reactBad: ['Tough break.', 'It happens to the best of us.', 'Ooh, that one got away from you.'],
  reactWater: ["Oof, that's in the drink.", 'Splash. Happens to everyone.'],
  reactOb: ['Out of bounds. Ouch.', 'Ooh, that one left the property.'],
  reactSand: ['Sand. Classic.', 'Welcome to the beach.'],
  reactTree: ['That tree came out of nowhere.', 'Timber.'],
  reactHoled: ['In the hole. Wow.', 'You made that look easy.'],
  tee: ["Let's see what I can do.", 'Here goes nothing.'],
  good: ["That's the one.", 'Right where I wanted it.', 'Pure.'],
  ok: ['Fine. That will do.', 'Could be worse.'],
  bad: ['Ah, come on.', "That's not what I meant."],
  water: ["Oof, that's in the drink.", 'Of course. The water.'],
  ob: ['Out of bounds. Great.', 'Well, that went the wrong way.'],
  sand: ['Sand again.', 'Of course it found the bunker.'],
  holed: ['Down she goes!', 'In the hole!'],
  win: ["Good round. Next one's on me.", 'That was fun. Rematch?'],
  lose: ['Well played. You got me.', 'Okay, that one is yours.'],
  tie: ['A tie. We should settle this.', 'All square. Rematch?'],
  holeWin: ['Hole to you. Well played.', "That hole's yours."],   // match play: how Paul takes each hole
  holeLose: ["That hole's mine.", 'I will take that one.'],
  holeHalve: ["We'll halve that one.", 'Halved. Honours even.'],
};
/* Match-play stakes (issue #108): the loser buys the drinks (Classic) or the lemonades (Family). Paul's line and Daisy's line for each result; keys are YOUR result. All recorded clips. */
const MATCH_PAUL = {
  classic: { win: ['You got me. Drinks are on me.'], lose: ['Drinks are on you, then. Something cold, please.'], tie: ['Halved. We split the tab.'] },
  family: { win: ['Well played. The lemonades are on me.'], lose: ['Well played, me. You owe me a lemonade.'], tie: ['Halved. We both get a lemonade.'] },
};
const MATCH_DAISY = {
  classic: { win: ["Paul's buying, hon! Cold ones all round!"], lose: ["Paul won! You're buying the round, hon!"], tie: ['A tie? Then you split the tab!'] },
  family: { win: ["Paul's buying the lemonades!"], lose: ["You're buying the lemonades, champ!"], tie: ['Halved! Lemonades for everyone!'] },
};
const MATCH_ROUND = 12; // the round of drinks, in bar-tab dollars (Classic only)
const PAUL_RIDE = {
  air: ['Whoa!', 'Now we are flying!', 'Nice air!', 'Hold on!'],
  big: ['That was huge!', 'Okay, that is a record.', 'We were flying!'],
  bonk: ['Watch the trees!', 'Easy on the cart!', 'Ow. Tree.'],
  fast: ['Easy there, speed racer.', 'You know there is a speed limit, right?', 'That is quick for a golf cart.'],
  boat: ['Wait, it floats?', 'A golf cart that floats. Sure.', 'Captain, my captain.'],
  land: ['Back on dry land.', 'Wheels down.'],
  bite: ['Hey, you got a bite!', 'Bite! Reel it in!'],
  catchBig: ["Now that's a fish!", 'Dinner is served.', "I'm telling everyone at the clubhouse."],
  catchSmall: ['Small, but he is a keeper.', 'A fish is a fish.'],
  junk: ['Looks like one of my old golf balls.', 'Toss it back.'],
  snap: ['Easy, you snapped the line.', 'There goes the line.'],
  escape: ['The one that got away.', 'He spat the hook.'],
  wet: ['My shoes are soaked.', 'Not the pond!'],
  idle: ['Nice day for a drive.', 'Try the big hills out past the rough.', 'Hit the humps on the fairway fast to catch air.', 'Floor it. I dare you.', 'The ocean is just past the beach. Drive in, I dare you.', 'Jump the gap on the broken bridge over the pond.'],
  hello: ["Room for one more? Let's roll."],
};
const RIDE_DAISY = JSON.parse(JSON.stringify(RIDE_LINES));
function syncRideLines() { // the shared drive code says RIDE_LINES.x: swap in Paul's wording while he is the passenger
  const want = G.state === 'drive' && G.pax === 'paul' ? 'paul' : 'daisy';
  if (PAUL.rideLinesFor === want) return; PAUL.rideLinesFor = want;
  const src = want === 'paul' ? PAUL_RIDE : RIDE_DAISY; for (const k of Object.keys(RIDE_DAISY)) RIDE_LINES[k] = src[k] || RIDE_DAISY[k];
}
/* While Paul is the passenger, say() uses his voice only for lines that are his (his ride lines and the other Paul tables); lines only Daisy says (drink menu, mixing, damage...) stay in her recorded voice. */
let paulOwn = null;
function paulOwnsLine(text) {
  if (!paulOwn) {
    paulOwn = new Set(["Room for one more? Let's roll."]);
    const add = o => { if (typeof o === 'string') paulOwn.add(o); else if (Array.isArray(o)) o.forEach(add); else if (o) Object.values(o).forEach(add); };
    add(PAUL_RIDE); add(PAUL_LINES);
    if (typeof EJ_LINES !== 'undefined') add(EJ_LINES.paul);
    if (typeof EJ_CRAWL !== 'undefined') add(EJ_CRAWL.paul);
    if (typeof FLY_LINES !== 'undefined') { add(FLY_LINES.paul); add(FLY_LINES.landPaul); }
    if (typeof RO_LINES !== 'undefined') ['flee', 'wham', 'thanks', 'hid'].forEach(k => add(RO_LINES[k]));
  }
  return paulOwn.has(text);
}
function loadPaulVoice() {
  if (PAUL.voiceLoaded || window.PAUL_CLIPS) return; if (!LOAD.go(loadPaulVoice)) return; PAUL.voiceLoaded = true;
  const s = document.createElement('script'); s.src = 'voices/voice-paul.js';
  s.onload = () => { const q = PAUL.pendingLine; PAUL.pendingLine = null; if (q) speakPaul(q); };
  s.onerror = () => { PAUL.voiceFailed = true; const q = PAUL.pendingLine; PAUL.pendingLine = null; if (q) speakPaul(q); }; // missing file: browser voice
  document.head.appendChild(s);
}
if (G.pax === 'paul') loadPaulVoice(); // Paul was the saved passenger: start loading his clips right away
function paulBrowserVoice() {
  if (!window.speechSynthesis) return null;
  const vs = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
  const sc = v => { const n = v.name; let s = 0; if (/natural|neural/i.test(n)) s += 60; if (/google/i.test(n)) s += 30; if (/\b(guy|davis|tony|ryan|daniel|alex|fred|david|mark|james|thomas|christopher|eric|roger|steffan|male|george|arthur|oliver|aaron|gordon)\b/i.test(n) && !/female/i.test(n)) s += 100;
    if (/female|aria|jenny|ava|emma|michelle|sonia|libby|samantha|allison|susan|zira|serena|kate|moira|karen|victoria|tessa|joanna|salli|nicky|zoe/i.test(n)) s -= 100;
    if (/en[-_]GB/i.test(v.lang)) s += 45; if (/\b(daniel|arthur)\b/i.test(n)) s += 30; // British man first: iOS "Daniel" or "Arthur"
    if (/en[-_]US/i.test(v.lang)) s += 5; return s; };
  return vs.sort((a, b) => sc(b) - sc(a))[0] || null;
}
function speakPaul(text) {
  if (!voiceOn || muted) return;
  const clean = text.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\.\.\./g, ', ').replace(/\b([A-Z]{2,})\b/g, w => w === 'I' ? w : w.toLowerCase()).replace(/\s+/g, ' ').trim();
  if (!clean) return;
  if (!window.PAUL_CLIPS && PAUL.voiceLoaded && !PAUL.voiceFailed) { // clips still downloading: hold the line for up to 2 s instead of dropping to the browser voice
    PAUL.pendingLine = text; clearTimeout(PAUL.pendingT);
    PAUL.pendingT = setTimeout(() => { if (PAUL.pendingLine === text) { PAUL.pendingLine = null; PAUL.voiceFailed = !window.PAUL_CLIPS; speakPaul(text); } }, 2000); return;
  }
  const clip = window.PAUL_CLIPS && window.PAUL_CLIPS[voiceKey(clean)];
  if (clip) {
    if (window.speechSynthesis) speechSynthesis.cancel();
    playClip(clip); return;
  }
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(clean), v = paulBrowserVoice(); if (v) { u.voice = v; u.lang = v.lang; } u.pitch = 1; u.rate = .96; u.volume = .95; speechSynthesis.speak(u);
}
function paulSay(text, secs = 2.8) { PAUL.pb.text = text; PAUL.pb.until = performance.now() / 1000 + secs; speakPaul(text); }

/* ---------- Paul's golf turns ---------- */
const paulBallMesh = new THREE.Mesh(new THREE.SphereGeometry(.1, 24, 16), new THREE.MeshStandardMaterial({ color: new THREE.Color(0xe8590c).convertSRGBToLinear(), roughness: .35, emissive: new THREE.Color(0x7a2a00).convertSRGBToLinear() }));
paulBallMesh.castShadow = true; paulBallMesh.visible = false; scene.add(paulBallMesh);
const paulBeacon = new THREE.Mesh(new THREE.ConeGeometry(.06, .2, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a10).convertSRGBToLinear() })); paulBeacon.rotation.x = Math.PI; paulBeacon.visible = false; scene.add(paulBeacon);
function paulSwapIn() { // make Paul's ball and score the active ones, so hit()/stepBall() simulate his shot
  if (G.pturn) return;
  PAUL.saved = { ball: G.ball.clone(), strokes: G.strokes, holed: G.holed, pick: G.pickUp, club: G.club, aim: G.aimYaw, steady: G.perks.steady, from: G.shotFrom.clone(), sd: G.shotStartDist, hidden: G.ballHidden };
  G.ball.copy(G.pball); G.strokes = G.pstrokes; G.ballHidden = false; G.pturn = true;
}
function paulSwapOut() {
  if (!G.pturn) return; const s = PAUL.saved;
  G.pball.copy(G.ball); G.pstrokes = G.strokes;
  G.ball.copy(s.ball); G.strokes = s.strokes; G.holed = s.holed; G.pickUp = s.pick; G.club = s.club; G.aimYaw = s.aim; G.perks.steady = s.steady; G.shotFrom.copy(s.from); G.shotStartDist = s.sd; G.ballHidden = s.hidden; G.pturn = false;
}
function paulHoleInit() {
  if (G.hole === 0) { G.pscores = []; G.stakeDone = false; }
  G.pball.copy(G.ball); G.pstrokes = 0; G.pdone = false; G.pholed = false; G.pturn = false;
  PAUL.phase = ''; PAUL.swingT = -1; PAUL.cheer = 0; PAUL.pb.until = 0;
  PAUL.yaw = G.aimYaw; PAUL.off = 2.6; PAUL.spot.copy(G.ball);
  if (G.vsPaul) { if (G.hole === 0) setTimeout(() => { if (G.vsPaul && G.state === 'aim') paulSay(pick(PAUL_LINES.start)); }, 2200); }
}
function paulRouteAim(reach) { // straight at the pin when the line is clear; otherwise along the hole's route (the fairway line, round a dogleg) as far as this shot can go
  const toPin = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z), f = fwdOf(toPin);
  if (G.strokes > 0 && !canopyBlocks(G.ball, G.ball.x + f.x * reach, G.ball.z + f.z * reach) && !canopyBlocks(G.ball, H.pin[0], H.pin[1])) return toPin;
  if (G.strokes === 0 && H.fairway.length < 3 && !canopyBlocks(G.ball, H.pin[0], H.pin[1])) return toPin;
  const pts = [[0, 0], ...H.fairway, H.pin.slice()]; let bi = 0, bd = 1e9, bt = 0; // the route leg nearest the ball
  for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = clamp(((G.ball.x - ax) * dx + (G.ball.z - az) * dz) / L2, 0, 1), dd = Math.hypot(G.ball.x - (ax + dx * t), G.ball.z - (az + dz * t)); if (dd < bd) { bd = dd; bi = i; bt = t; } }
  let left = reach, x = pts[bi][0] + (pts[bi + 1][0] - pts[bi][0]) * bt, z = pts[bi][1] + (pts[bi + 1][1] - pts[bi][1]) * bt;
  for (let i = bi + 1; i < pts.length && left > 0; i++) { const L = Math.hypot(pts[i][0] - x, pts[i][1] - z); if (L >= left) { x += (pts[i][0] - x) * left / L; z += (pts[i][1] - z) * left / L; left = 0; } else { x = pts[i][0]; z = pts[i][1]; left -= L; } }
  return yawTo(x - G.ball.x, z - G.ball.z);
}
function paulPlan() { // pick a club, aim and swing for Paul's ball (call with his state swapped in). Good, not perfect.
  freeFromTrunk(G.ball);
  if (G.strokes === 0) PAUL.lastSpot = null; // stuck in the trees (his last two swings went nowhere): he declares the ball unplayable, drops a few yards along the route and takes a penalty stroke
  else if (PAUL.lastSpot && PAUL.lastSpot.club !== PUTTER && Math.hypot(G.ball.x - PAUL.lastSpot.x, G.ball.z - PAUL.lastSpot.z) < 2.5) { PAUL.stuck = (PAUL.stuck || 0) + 1; // (a full swing that moved the ball less than 2.5 yd: a bad lie at a water edge, or a tree)
    if (PAUL.stuck >= 1) { const f = fwdOf(paulRouteAim(10)); for (const k of [8, 6, 10, 4, 12]) { const x = G.ball.x + f.x * k, z = G.ball.z + f.z * k, sf = surfAt(x, z); if (sf !== 'water' && sf !== 'ob' && !trees.some(t => Math.hypot(t.x - x, t.z - z) < t.tr + 2)) { G.ball.set(x, heightAt(x, z) + BALL_R, z); G.strokes++; break; } } PAUL.stuck = 0; } }
  else PAUL.stuck = 0;
  G.club = autoClub();
  if (G.club === PUTTER && d2(G.ball, H.pinV) > 40) { G.club = 0; const dd = d2(G.ball, H.pinV) - dropK(); for (let i = 0; i < PUTTER; i++) if (clubCarry(i) >= dd * rollAllow(i)) G.club = i; } // (a ball dropped on a pond's blurred edge can read as 'green': that is not a putt)
  const club = CLUBS[G.club]; let d = G.club === PUTTER ? Math.max(.3, d2(G.ball, H.pinV)) : Math.max(5, d2(G.ball, H.pinV) - dropK()), // (a putt, or a chip from just off the green, is as long as it is)
     lieS = surfAt(G.ball.x, G.ball.z), lie0 = (SURF[lieS] && SURF[lieS].lie) || 1, lf = ci => lieS === 'bunker' && CLUBS[ci].name === 'Sand Wedge' ? .92 : lie0; // (the same lie hit() uses: a sand wedge from a bunker loses little)
  let lie = lf(G.club);
  G.aimYaw = G.club === PUTTER ? yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z) : G.strokes === 0 && H.aim ? yawTo(H.aim[0] - G.ball.x, H.aim[1] - G.ball.z) : paulRouteAim(Math.min(d, clubCarry(G.club) * lie));
  if (G.club !== PUTTER && G.strokes > 0 && trees.some(t => Math.hypot(G.ball.x - t.x, G.ball.z - t.z) < t.cr * .9 + .5)) { G.club = 0; lie = lf(0); d = Math.max(20, Math.min(60, d)); G.aimYaw = paulRouteAim(d); } // standing under a tree's crown: any high shot hits it, so he plays a low driver out along the route
  if (G.club !== PUTTER) { // choose where this shot should land: a safe spot (not water, not out of bounds, not behind a tree) as close to the pin as he can reach. This lays him up short of a cove or pond he cannot carry, steers him round trees and corners of a bay, and keeps him on the hole
    const base = G.aimYaw, want = Math.min(d, clubCarry(0) * lie);
    const clear = (yaw, reach, tight) => { const f = fwdOf(yaw), x = G.ball.x + f.x * reach * 1.04, z = G.ball.z + f.z * reach * 1.04; // the landing spot (with a little roll) and a ring round it: dry, in bounds
      const R = Math.max(3, reach * (G.diff === 'easy' ? .07 : G.diff === 'pro' ? .13 : .1)) * (tight ? .35 : 1); // how far a shot can stray: the room he wants round the landing spot grows with the length of the shot and the level
      const rt = rightOf(yaw); // samples round (and beyond) the landing spot, along the shot and across it: the shot can run on, fall short or stray either side
      for (const a of [-.6, 0, .6, 1.3]) for (const c of [-1, -.5, 0, .5, 1]) { const sf = surfAt(x + (f.x * a + rt.x * c) * R, z + (f.z * a + rt.z * c) * R); if (sf === 'water' || sf === 'ob') return false; }
      return !(canopyBlocks(G.ball, x, z) || trees.some(t => { const u = (t.x - G.ball.x) * f.x + (t.z - G.ball.z) * f.z; return u > 0 && u < reach && Math.hypot(t.x - (G.ball.x + f.x * u), t.z - (G.ball.z + f.z * u)) < t.tr + 1.2; })); };
    let best = null;
    for (const tight of [false, true]) { if (best) break; // (when no spot has room all round, settle for one with little room)
    for (const frac of [1, .85, .7, .55, .42, .3]) { const reach = Math.max(5, want * frac); for (let k = 0; k <= (G.strokes === 0 && H.aim ? 4 : 16); k++) for (const sg of k ? [1, -1] : [1]) {
      const yaw = base + sg * k * .07; if (!clear(yaw, reach, tight)) continue; const f = fwdOf(yaw), x = G.ball.x + f.x * reach, z = G.ball.z + f.z * reach, sf = surfAt(x, z);
      if (Math.hypot(H.pin[0] - x, H.pin[1] - z) > d2(G.ball, H.pinV) - 1.5 && d2(G.ball, H.pinV) > 12) continue; // (it must bring him closer to the pin)
      const cost = Math.hypot(H.pin[0] - x, H.pin[1] - z) + (sf === 'bunker' ? 18 : sf === 'rough' ? 6 : 0) + k * 5 + (1 - frac) * 6; if (!best || cost < best.cost) best = { yaw, reach, cost, frac }; } } }
    if (best && (best.frac < 1 || Math.abs(best.yaw - base) > 1e-6)) { G.aimYaw = best.yaw; if (best.frac < 1) { d = Math.max(5, best.reach); G.club = 0; for (let i = 0; i < PUTTER; i++) if (clubCarry(i) * lf(i) >= d * rollAllow(i)) G.club = i; lie = lf(G.club); } }
    else if (!best && G.strokes > 0) { G.club = 0; lie = lf(0); d = Math.max(20, Math.min(60, d)); G.aimYaw = paulRouteAim(d); } // boxed in: a low punch out along the route
  }
  let dAdj = d; // Paul reads the wind and the break roughly: he allows for about 70% of it, give or take
  if (G.club !== PUTTER) {
    G.aimYaw += gauss() * .012; const c = clubCarry(G.club) * lie, wd = windDrift(G.club, Math.min(d, c), G.aimYaw), k = .7 + gauss() * .15;
    G.aimYaw += Math.atan(wd.cross * k / Math.max(30, d)); dAdj = Math.max(5, d - wd.along * k); // a right drift: aim left (yaw up); a tailwind: club down
  } else { const pb = puttBreak(d, G.aimYaw), k = .7 + gauss() * .2; G.aimYaw += Math.atan(pb.cross * k / Math.max(2, d)); dAdj = Math.max(.5, d - pb.along * k); }
  let power, acc;
  if (G.club === PUTTER) { power = clamp((dAdj + .45) * (1 + gauss() * .09) / clubCarry(G.club), .04, 1); acc = gauss() * .028; }
  else {
    power = clamp(dAdj / (clubCarry(G.club) * lie) * (H.carry ? (G.strokes === 0 ? .96 : 1.05) : 1), .05, 1) * (1 + gauss() * .035 * (G.diff === 'easy' ? 1.6 : 1) * (H.carry ? 1.9 : 1) - (H.carry ? .01 : 0)); // a carry over water makes him a touch short and loose: usually across, sometimes in the drink
    let sd = lieS === 'rough' || lieS === 'bunker' ? .1 : .068; if (Math.random() < .12) sd *= 2.3; // the odd loose swing
    if (G.strokes === 0 && G.ball.y - H.pinV.y > 8) sd *= G.diff === 'easy' ? 2.1 : 1.3; // a tee high above the hole (#184: the raised tees): he looks down the drop and swings tight, so the drive is wilder than from level ground
    acc = gauss() * sd;
  }
  PAUL.lastSpot = { x: G.ball.x, z: G.ball.z, club: G.club };
  return { club: G.club, aim: G.aimYaw, power: clamp(power, .04, 1), acc };
}
function paulBegin(again) { // called after each of the player's shots; returns true when Paul takes over
  if (!G.vsPaul || G.pdone) return false;
  PAUL.react = !again && G.sim ? paulReaction(G.sim) : null; // his remark on the shot you just played
  PAUL.phase = 'cam'; PAUL.t = 0; PAUL.swingT = -1; PAUL.off = 2.6; PAUL.cheer = 0;
  paulSwapIn(); PAUL.plan = paulPlan(); const ball = G.ball.clone(); PAUL.yaw = G.aimYaw; paulSwapOut();
  PAUL.spot.copy(ball); PAUL.camFrom = { pos: cam.pos.clone(), yaw: cam.yaw, pitch: cam.pitch, roll: cam.roll }; PAUL.camTo = paulCamFor(ball, PAUL.yaw);
  G.state = 'paul'; touchMode('none'); $('msg').style.opacity = 0; G.msgT = 0;
  showMsg("Paul's turn", `${CLUBS[PAUL.plan.club].name} · ${Math.round(d2(ball, H.pinV))} yds to the pin`, 2.2);
  const line = PAUL.react || (G.pstrokes === 0 ? pick(PAUL_LINES.tee) : null);
  if (line) setTimeout(() => { if (G.state === 'paul') paulSay(line); }, 500);
  return true;
}
function paulReaction(s) { // Paul's remark on the shot you just hit (read from the finished simulation)
  const r = s.result, dPin = d2(G.ball, H.pinV);
  if (r === 'holed') return pick(PAUL_LINES.reactHoled);
  if (r === 'water') return pick(PAUL_LINES.reactWater);
  if (r === 'ob') return pick(PAUL_LINES.reactOb);
  if (s.tree) return pick(PAUL_LINES.reactTree);
  if (surfAt(G.ball.x, G.ball.z) === 'bunker') return pick(PAUL_LINES.reactSand);
  if (s.shank) return pick(PAUL_LINES.reactBad);
  if (dPin < 4) return pick(PAUL_LINES.reactGreat);
  const prog = G.shotStartDist ? G.shotStartDist - dPin : 0;
  return prog > G.shotStartDist * .35 || s.putt && dPin < 2 ? pick(PAUL_LINES.reactGood) : prog > G.shotStartDist * .1 ? pick(PAUL_LINES.reactOk) : pick(PAUL_LINES.reactBad);
}
function paulCamFor(ball, yaw) { // three-quarter view from in front of him, so you see his face and the swing
  const f = fwdOf(yaw), r = rightOf(yaw);
  const pos = ball.clone().addScaledVector(r, 2.5).addScaledVector(f, -1.5); pos.y = Math.max(heightAt(pos.x, pos.z), ball.y - BALL_R) + 1.35;
  const look = ball.clone().addScaledVector(r, -PAUL.STANCE * .6); look.y = heightAt(look.x, look.z) + .95;
  return { pos, yaw: yawTo(look.x - pos.x, look.z - pos.z), pitch: Math.atan2(look.y - pos.y, Math.hypot(look.x - pos.x, look.z - pos.z)) };
}
function updatePaul(dt) { // the camera work and phase changes while it is Paul's turn (his animation runs in paulFrame)
  PAUL.t += dt;
  if (PAUL.phase === 'cam') {
    const k = clamp(PAUL.t / 1.5, 0, 1), e = k * k * (3 - 2 * k), a = PAUL.camFrom, b = PAUL.camTo;
    cam.pos.lerpVectors(a.pos, b.pos, e); cam.pos.y += Math.sin(e * Math.PI) * 1.5; cam.yaw = a.yaw + wrap(b.yaw - a.yaw) * e; cam.pitch = lerp(a.pitch, b.pitch, e); cam.roll = lerp(a.roll, 0, e);
    PAUL.off = Math.max(PAUL.STANCE, PAUL.off - dt * 1.35);
    if (k >= 1 && PAUL.off <= PAUL.STANCE + .001 && PAUL.t > 1.7) { PAUL.phase = 'swing'; PAUL.swingT = 0; }
  } else if (PAUL.phase === 'swing') {
    cam.pos.lerp(PAUL.camTo.pos, Math.min(1, dt * 3)); cam.yaw = lerpAngle(cam.yaw, PAUL.camTo.yaw, dt * 3); cam.pitch = lerp(cam.pitch, PAUL.camTo.pitch, dt * 3);
  } else if (PAUL.phase === 'ro') {
    paulRunoverUpdate(dt);
  } else if (PAUL.phase === 'after') {
    lookAtSmooth(G.pball, dt, 2.5);
    if (PAUL.t > 2.6) paulFinish();
  }
}
function paulSkip() { // Space / tap: straight to his swing, or straight back to you
  if (PAUL.phase === 'cam') { PAUL.t = Math.max(PAUL.t, 1.8); PAUL.off = PAUL.STANCE; }
  else if (PAUL.phase === 'after') PAUL.t = Math.max(PAUL.t, 2.6);
}
function paulShoot() { // the moment his club meets the ball
  if (!PAUL.plan) return;
  paulSwapIn(); const p = PAUL.plan; G.club = p.club; G.aimYaw = p.aim; hit(p.power, p.acc); G.state = 'flight';
}
function paulBallStop(res) { // Paul's ball has stopped: apply penalties, tally, and hand the turn back
  const s = G.sim; s.result = res; const dPin = d2(G.ball, H.pinV);
  let kind = 'ok', title = '', sub = '';
  if (res === 'holed') { kind = 'holed'; sfx.cup(); G.pholed = true; G.pdone = true; title = holeScoreName(G.strokes - H.par, G.strokes); sub = `${G.strokes} stroke${G.strokes > 1 ? 's' : ''}`; }
  else if (res === 'water') { kind = 'water'; sfx.splash(); G.strokes++; dropFromWater(); title = 'Paul: splash!'; sub = 'Water hazard · +1 penalty stroke'; }
  else if (res === 'ob') { kind = 'ob'; G.strokes++; G.ball.copy(G.shotFrom); title = 'Paul: out of bounds'; sub = 'Stroke and distance · +1'; }
  else {
    const surf = surfAt(G.ball.x, G.ball.z);
    if (surf === 'bunker') kind = 'sand'; else if (s.shank || s.tree || (surf === 'rough' && s.carry > 60)) kind = 'bad'; else if (dPin < 6 || surf === 'green') kind = 'good';
    title = `Paul: ${Math.round(d2(G.ball, G.shotFrom))} yds`; sub = `On the ${SURF[surf] ? SURF[surf].label : surf} · ${Math.round(dPin)} to go`;
  }
  if (!G.pdone && G.strokes >= H.par + 6) { G.pdone = true; kind = 'ok'; title = 'Paul picks up'; sub = `Max ${H.par + 6} strokes on this hole`; }
  const res2 = PAUL.plan; paulSwapOut(); PAUL.plan = res2;
  if (!G.pdone && !famOn() && (kind === 'water' || kind === 'ob' || kind === 'sand' || kind === 'bad') && typeof paulRunoverStart === 'function') { // a bad shot: Daisy comes for him (js/paulrun.js)
    showMsg(title, sub, 1.6); paulRunoverStart(kind); return;
  }
  showMsg(title, sub, 2.4);
  PAUL.phase = 'after'; PAUL.t = 0; G.state = 'paul';
  const lines = { holed: PAUL_LINES.holed, water: PAUL_LINES.water, ob: PAUL_LINES.ob, sand: PAUL_LINES.sand, bad: PAUL_LINES.bad, good: PAUL_LINES.good, ok: PAUL_LINES.ok }[kind];
  setTimeout(() => { if (G.state === 'paul' || G.state === 'wait') paulSay(pick(lines)); }, 700);
  if (kind === 'holed' || kind === 'good') PAUL.cheer = 1.6;
}
function paulFinish() { // back to you (or Paul plays on if you are already finished)
  const youDone = G.holed || G.pickUp;
  if (!G.pdone && youDone) return void paulBegin(true);
  if (youDone) { G.state = 'wait'; G.waitT = 2.2; G.afterWait = holeDone; return; }
  walkToBall();
}
/* scorecard pieces */
const paulRel = () => { let s = 0; G.pscores.forEach((sc, i) => { if (sc != null) s += sc - curHoles()[i].par; }); return s; };
function paulCardCell(i, h) { const sc = G.pscores[i], rel = sc != null ? sc - h.par : null; return `<td class="${rel < 0 ? 'under' : rel > 0 ? 'over' : ''}">${sc ?? '–'}</td>`; }
function paulCardTotal() { let t = 0; G.pscores.forEach(s => { if (s != null) t += s; }); return `<td><b>${t}</b> (${relName(paulRel())})</td>`; }
/* Match play: each hole goes to whoever took fewer strokes (a tie halves it); the match is "N UP" for whoever has won more holes, and is over as soon as the lead is bigger than the holes left
   ("2 and 1"), or after the last hole. Pure function of the two score lists so it can be tested without playing. */
function matchState(sc = G.scores, ps = G.pscores, n = curHoles().length) {
  let up = 0, played = 0; const res = [];
  for (let i = 0; i < n; i++) {
    const a = sc[i], b = ps[i]; if (a == null || b == null) { res.push(null); continue; }
    played++; const r = a < b ? 'W' : a > b ? 'L' : 'H'; res.push(r); up += r === 'W' ? 1 : r === 'L' ? -1 : 0;
  }
  const remaining = n - played, lead = Math.abs(up), decided = lead > remaining, over = decided || remaining === 0, who = up > 0 ? 'You' : 'Paul';
  let label = up === 0 ? 'All square' : `${who} ${lead} UP`;
  if (!over && up !== 0 && lead === remaining) label += ' · dormie';
  const final = !over ? '' : up === 0 ? 'Match halved' : `${who} win${up > 0 ? '' : 's'} ${decided && remaining > 0 ? `${lead} and ${remaining}` : `${lead} up`}`;
  return { up, played, remaining, decided, over, res, label, final, result: !over ? null : up > 0 ? 'win' : up < 0 ? 'lose' : 'tie' };
}
const matchMark = r => r === 'W' ? 'You' : r === 'L' ? 'Paul' : r === 'H' ? '½' : '–';
/* The card's match line, plus (once) the hole-by-hole or final reaction: Paul's line, then Daisy's, and the stake. */
function paulMatchLine(last, ms = matchState()) {
  const mode = famOn() ? 'family' : 'classic';
  if (!last) {
    const r = ms.res[G.hole]; if (r) setTimeout(() => paulSay(pick(PAUL_LINES[r === 'W' ? 'holeWin' : r === 'L' ? 'holeLose' : 'holeHalve']), 3.2), 500);
    return `${ms.label}${ms.remaining ? ` · ${ms.remaining} to play` : ''}`;
  }
  const k = ms.result;
  setTimeout(() => paulSay(pick(MATCH_PAUL[mode][k]), 3.5), 500);
  setTimeout(() => say(pick(MATCH_DAISY[mode][k]), 3.2), 4300);
  let stake;
  if (mode === 'family') stake = k === 'win' ? 'Paul buys the lemonades. 🍋' : k === 'lose' ? 'You buy the lemonades. 🍋' : 'Lemonades for everyone. 🍋';
  else {
    const owe = k === 'lose' ? MATCH_ROUND : k === 'tie' ? MATCH_ROUND / 2 : 0;
    if (!G.stakeDone) { G.stakeDone = true; G.tab += owe; }
    stake = k === 'win' ? 'Paul buys the round. 🍹 Nothing added to your tab.' : k === 'lose' ? `Drinks are on you: +$${owe} on your bar tab. 🍹` : `Halved: you split the round, +$${owe} on your bar tab. 🍹`;
  }
  return `${k === 'win' ? '🏆 ' : ''}${ms.final}${k === 'win' ? '!' : '.'}<br><span class="sub" style="font:600 14px var(--body)">${stake}</span>`;
}

/* ---------- passenger toggle ---------- */
function setPax(who) {
  G.pax = who === 'paul' ? 'paul' : 'daisy'; try { localStorage.setItem('ccg-pax', G.pax); } catch (e) {}
  document.querySelectorAll('.paxBtn').forEach(b => { b.classList.toggle('on', b.dataset.pax === G.pax); b.setAttribute('aria-checked', b.dataset.pax === G.pax); });
  $('dPax').textContent = 'Passenger: ' + (G.pax === 'paul' ? 'Paul' : 'Daisy');
  if (G.pax === 'paul') { ensurePaulModel(); loadPaulVoice(); }
  if (G.state === 'drive') { bubble.until = 0; PAUL.pb.until = 0; setTimeout(() => { if (G.state === 'drive') say(G.pax === 'paul' ? pick(PAUL_RIDE.hello) : "Scoot over, I'll ride shotgun!", 2.4); }, 200); }
}
function setPartner(who) {
  G.vsPaul = who === 'paul';
  document.querySelectorAll('.partnerBtn').forEach(b => { b.classList.toggle('on', b.dataset.partner === who); b.setAttribute('aria-checked', b.dataset.partner === who); });
  if (G.vsPaul) { ensurePaulModel(); loadPaulVoice(); }
}
document.querySelectorAll('.partnerBtn').forEach(b => b.onclick = () => setPartner(b.dataset.partner));
document.querySelectorAll('.paxBtn').forEach(b => b.onclick = () => setPax(b.dataset.pax));
$('dPax').onclick = () => setPax(G.pax === 'paul' ? 'daisy' : 'paul');
setPax(G.pax); // reflect a remembered choice (this also starts loading his model if he is the saved passenger)

/* ---------- per-frame: where Paul is, how he moves, his ball, and his HUD ---------- */
function paulFrame(dt) {
  const now = performance.now() / 1000, inDrive = G.state === 'drive';
  const ctx = inDrive ? (G.pax === 'paul' ? 'ride' : 'none') : (G.vsPaul && H && G.state !== 'title' ? 'golf' : 'none');
  const hideDaisy = ctx === 'ride'; if (cart.girl.visible === hideDaisy) cart.girl.visible = !hideDaisy;
  syncRideLines();
  const u = paul.userData;
  if (ctx !== PAUL.ctx) { // moved between the cart seat, the course and nowhere
    PAUL.ctx = ctx; resetGuyJoints();
    if (ctx === 'ride') { cart.group.add(paul); paul.position.set(seatX(-1), 0, -.12); paul.rotation.set(0, 0, 0); }
    else { scene.add(paul); paul.rotation.set(0, 0, 0); }
    u.club.visible = ctx === 'golf';
  }
  paul.visible = ctx !== 'none';
  if (PAUL.glb) PAUL.glb.holder.visible = paul.visible;
  if (ctx === 'golf') {
    if (PAUL.phase === 'swing' && PAUL.swingT < 0 && !G.pturn) PAUL.swingT = 0;
    if (PAUL.swingT >= 0) {
      PAUL.swingT += dt;
      if (PAUL.phase === 'swing' && PAUL.swingT >= PAUL.IMPACT) { PAUL.phase = 'fly'; paulShoot(); }
      if (PAUL.swingT >= PAUL.SWING_END) PAUL.swingT = -1;
    }
    if (PAUL.cheer > 0 && PAUL.swingT < 0) PAUL.cheer -= dt;
    const f = fwdOf(PAUL.yaw), r = rightOf(PAUL.yaw);
    const walking = PAUL.phase === 'cam' && PAUL.off > PAUL.STANCE + .02;
    const addressing = PAUL.phase === 'cam' || PAUL.phase === 'swing';
    const mode = PAUL.swingT >= 0 ? 'swing' : walking ? 'walk' : addressing ? 'addr' : PAUL.cheer > 0 ? 'cheer' : 'idle';
    if (walking) PAUL.walkPh += dt * 7;
    const off = addressing || PAUL.phase === 'fly' || PAUL.phase === 'after' ? PAUL.off : Math.max(PAUL.off, 1.6);
    paul.position.copy(PAUL.spot).addScaledVector(r, -off); paul.position.y = heightAt(paul.position.x, paul.position.z);
    paul.rotation.y = Math.atan2(r.x, r.z); void f;
    if (PAUL.phase === 'ro') paulRunoverPose(dt, now); // Daisy is running him over (js/paulrun.js): it places and poses him
    else {
    u.club.visible = true;
    const T = guyTarget(mode, now); if (!u.gc) u.gc = Object.assign({}, T);
    const kk = 1 - Math.exp(-dt * (mode === 'swing' ? 30 : 9)); for (const k of PG_KEYS) u.gc[k] += (T[k] - u.gc[k]) * kk;
    applyGuyPose(u, u.gc);
    paulClubPose(mode, now); // club in his hands, both hands on the grip (stand-in)
    }
  } else if (ctx === 'ride') {
    u.club.visible = false; u.pelvis.rotation.set(0, 0, 0);
  }
  if (paul.visible) paulSyncGLB();
  if (paul.visible && ctx === 'golf') paulClubGLB(); // the same grip on the GLB's own arms
  daisySyncGLB(); cartSyncGLB(); mixAfterSync(); // props ride this frame's wrist
  // Paul's ball (orange, with a beacon over it); yours stays white
  const vs = G.vsPaul && H && G.state !== 'title' && G.state !== 'drive', mine = G.pturn ? PAUL.saved.ball : G.ball, his = G.pturn ? G.ball : G.pball;
  if (vs) {
    ballMesh.position.copy(mine); ballMesh.visible = !(G.pturn ? PAUL.saved.hidden : G.ballHidden);
    paulBallMesh.position.copy(his); paulBallMesh.visible = !G.pholed;
    if (paulBallMesh.visible && d2(mine, his) < .35 && !G.pturn) paulBallMesh.position.addScaledVector(rightOf(G.aimYaw), .3); // both on the tee
    paulBeacon.visible = paulBallMesh.visible && G.state !== 'flight'; paulBeacon.position.copy(paulBallMesh.position); paulBeacon.position.y += .75 + Math.sin(now * 3) * .06;
  } else { paulBallMesh.visible = false; paulBeacon.visible = false; }
}
function paulHud() {
  const vs = G.vsPaul && H && G.state !== 'title' && G.state !== 'drive';
  $('paulHud').style.display = vs ? '' : 'none';
  document.body.classList.toggle('paulTurn', !!vs && (G.state === 'paul' || G.pturn)); // his turn: the club / to-pin box (yours) is hidden
  if (vs) {
    $('pStrokes').textContent = G.pturn ? G.strokes : G.pstrokes; $('pTotal').textContent = relName(paulRel());
    $('matchStat').textContent = 'Match: ' + matchState().label;
    if (G.pturn) { $('strokes').textContent = PAUL.saved.strokes; $('clubName').textContent = 'Paul · ' + CLUBS[G.club].name; }
  }
  const now = performance.now() / 1000, bb = $('pbubble'), mk = $('pMark');
  if (vs && PAUL.pb.until > now && paul.visible) {
    const hp = new V3(); u_head().getWorldPosition(hp); hp.y += .45; const p = project(hp);
    if (!p.behind) { bb.classList.remove('hidden'); $('pbubbleText').textContent = PAUL.pb.text; bb.style.left = clamp(p.x, 130, innerWidth - 130) + 'px'; bb.style.top = clamp(p.y, 90, innerHeight - 20) + 'px'; }
    else if (cart.group.visible) bb.classList.add('hidden'); // behind you while Daisy's cart is on screen: his line would sit on top of her cart, so stay quiet
    else { bb.classList.remove('hidden'); $('pbubbleText').textContent = '(behind you!) ' + PAUL.pb.text; bb.style.left = innerWidth / 2 + 'px'; bb.style.top = Math.min(innerHeight * .3, 200) + 'px'; } // pinned near the top, clear of the bottom controls and Daisy's own bubble
  } else bb.classList.add('hidden');
  const showMark = vs && paulBallMesh.visible && G.state !== 'aim' && G.state !== 'chase' && G.state !== 'cart';
  if (showMark) { const p = project(paulBallMesh.position), dist = cam.pos.distanceTo(paulBallMesh.position); mk.style.display = (!p.behind && dist > 12) ? 'block' : 'none'; mk.style.left = p.x + 'px'; mk.style.top = (p.y - 6) + 'px'; }
  else mk.style.display = 'none';
  // while Paul rides, Daisy's bubble element speaks as him
  const who = document.querySelector('#bubble .who'); if (who) who.textContent = (typeof SIP !== 'undefined' && SIP.who) || (G.state === 'drive' && G.pax === 'paul' ? 'Paul · Passenger' : 'Daisy · Cart Girl'); // (island.js: Flo and Island Paul use the same bubble)
}
const u_head = () => paul.userData.head;
