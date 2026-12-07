'use strict';
// Optional Caddy mode (Settings, off by default; works in Classic / Full chaos and in Family). Daisy loads your golf bag onto the back of her cart at the
// start of a round, hands you the right club before each shot (autoClub() picks it) with a short line, wipes it with a towel after the shot and puts it back
// in the bag. Any tap or key skips her animations. The chase after a bad shot (Classic) and the ride after a good one are untouched: she is still Daisy.
// Beats run while G.state is 'aim' (loading and handing over, at the start of every shot) or 'caddy' (cleaning the last club of a hole, before the hole ends).

const CADDY = { on: false, loaded: false, pending: null, beat: null, stats: { loaded: 0, handed: 0, cleaned: 0, skips: 0 }, last: null, bag: null };
try { CADDY.on = localStorage.getItem('ccg-caddy') === '1'; } catch (e) {}

/* Recorded lines (see tools/daisy_lines.json): one per club so every spoken line has a Kokoro clip; the yardage goes on screen. */
const CADDY_LINES = {
  load: ["Let me load your bag, hon. I'm your caddy today!", "Bag's on the cart. Let's play some golf!"],
  club: {
    'Driver': 'Driver for this one, hon. Give it a ride!', '3 Wood': 'Three wood. Nice and smooth, hon.', 'Hybrid': 'Hybrid, hon. Easy does it.',
    '5 Iron': 'Five iron for this one, hon.', '6 Iron': 'Six iron. You got this!', '7 Iron': 'Seven iron, hon. Nice and easy.',
    '8 Iron': 'Eight iron for you, hon.', '9 Iron': 'Nine iron. Right at the pin!', 'Pitching Wedge': 'Pitching wedge, hon. Soft hands!',
    'Gap Wedge': 'Gap wedge. Just a little one.', 'Sand Wedge': 'Sand wedge for this one, hon.', 'Putter': 'Putter, hon. Read the break!',
  },
  clean: ['Let me wipe that down for you.', 'Nice and shiny again!'],
};

const caddyBusy = () => !!CADDY.beat;
const caddyDry = p => { const s = surfAt(p.x, p.z); return s !== 'water' && s !== 'ob'; };

/* ---------------- The bag: a visible leather golf bag with clubs, a towel and a pocket, standing on the back of the cart ---------------- */
CADDY.bag = (() => {
  const g = new THREE.Group(), leather = M(0x2b3a55, { roughness: .6 }), trim = M(0xc8372d, { roughness: .5 }), steel = M(0xcfd3d8, { roughness: .25, metalness: 1 }), dark = M(0x1c1c1c, { roughness: .6 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(.13, .115, .86, 20), leather); body.position.y = .02; g.add(body);
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(.145, .145, .07, 20), trim); rim.position.y = .47; g.add(rim);
  const pocket = new THREE.Mesh(new THREE.BoxGeometry(.2, .3, .06), trim); pocket.position.set(0, -.12, .135); g.add(pocket);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .05, 20), dark); base.position.y = -.43; g.add(base);
  const strap = new THREE.Mesh(new THREE.BoxGeometry(.03, .6, .02), dark); strap.position.set(.1, .0, -.12); strap.rotation.z = .12; g.add(strap);
  for (let i = 0; i < 7; i++) { // shafts and heads sticking out of the top
    const a = i / 7 * Math.PI * 2, rr = .06 + (i % 2) * .02, len = .38 + (i % 3) * .06;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.007, .007, len, 6), steel); shaft.position.set(Math.cos(a) * rr, .5 + len / 2 - .02, Math.sin(a) * rr); shaft.rotation.set(Math.sin(a) * .06, 0, -Math.cos(a) * .06); g.add(shaft);
    const head = i < 3 ? new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), i === 0 ? dark : steel) : new THREE.Mesh(new THREE.BoxGeometry(.075, .045, .018), steel);
    if (i < 3) head.scale.set(1, .75, .85); head.position.set(Math.cos(a) * rr, .5 + len, Math.sin(a) * rr); g.add(head);
  }
  const towel = new THREE.Mesh(new THREE.BoxGeometry(.13, .22, .012), M(0xffffff, { roughness: .95 })); towel.position.set(-.12, .26, .02); towel.rotation.set(0, 1.2, .08); g.add(towel);
  g.userData.top = new V3(0, .5, 0); g.visible = false; g.rotation.order = 'YXZ';
  return g;
})();
const CADDY_SLOT = { pos: new V3(0, .86, -1.46), rotX: -.3, scale: 1.3 }; // on the back of the cart, leaning away from the drinks cabinet
function caddyBagStow() { const b = CADDY.bag; cart.group.add(b); b.position.copy(CADDY_SLOT.pos); b.rotation.set(CADDY_SLOT.rotX, 0, 0); b.scale.setScalar(CADDY_SLOT.scale); }
caddyBagStow();

/* Props in her hands: the club being handed over or wiped, and the towel. Both live in the scene and follow her hand. */
const CADDY_PROPS = (() => {
  const club = new THREE.Group(), steel = M(0xdfe3e8, { roughness: .2, metalness: 1 }), dark = M(0x222222, { roughness: .5 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.009, .009, .95, 8), steel); shaft.position.y = .475; club.add(shaft);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, .25, 8), dark); grip.position.y = .82; club.add(grip);
  const head = new THREE.Mesh(new THREE.BoxGeometry(.09, .05, .03), steel); head.position.set(0, .0, .03); club.add(head); club.userData.head = head;
  const towel = new THREE.Mesh(new THREE.BoxGeometry(.16, .015, .13), M(0xffffff, { roughness: .95 }));
  club.visible = towel.visible = false; scene.add(club); scene.add(towel);
  return { club, towel, head };
})();
function caddyClubLook(i) { // a wood is chunky, an iron thin, a putter long and flat
  const n = CLUBS[i].name, h = CADDY_PROPS.head;
  if (/Driver|Wood|Hybrid/.test(n)) h.scale.set(.95, 1.3, 1.5); else if (n === 'Putter') h.scale.set(1.1, .7, 1.1); else h.scale.set(.85, .9, .5);
}

/* ---------------- Beat machine ---------------- */
const CADDY_DUR = { load: 2.6, clean: 1.9, stow: .7, hand: 2.2 };
const caddyEase = k => k * k * (3 - 2 * k);
function caddyPark() { // where her cart stops: ahead of the camera and to one side, broadside, far enough in that she and the bag fit the screen on a phone too
  const f = fwdOf(cam.yaw), r = rightOf(cam.yaw), asp = innerWidth / Math.max(1, innerHeight), depth = clamp(3.7 / asp + 1, 5.5, 12), lat = clamp(depth * .6 * asp - 1.6, 0, 2.6);
  for (const side of [1, -1]) {
    const p = cam.pos.clone().setY(0).addScaledVector(f, depth).addScaledVector(r, side * lat); const q = p.clone().addScaledVector(r, side * 1.4);
    if (caddyDry(p) && caddyDry(q) && Math.abs(heightAt(p.x, p.z) - heightAt(cam.pos.x, cam.pos.z)) < 6) return { p, side, r };
  }
  return null;
}
function caddyBegin(state, steps, done) {
  const spot = caddyPark(), b = CADDY.beat = { state, steps, i: 0, t: 0, done, spot, skip: false, line: null };
  if (!spot) { b.skip = true; return; } // nowhere dry for a cart: the beat is done at once (the counters still advance)
  const { p, side, r } = spot, away = p.clone().addScaledVector(r, side * 16); // she drives in from the side and parks broadside, facing the player's left or right
  seatGirl(); cart.group.visible = true; cart.active = 'caddy'; cart.pos.set(away.x, heightAt(away.x, away.z), away.z); cart.h = Math.atan2(-side * r.x, -side * r.z); cart.v = 0; cart.stall = 0;
  cart.target.copy(p); cart.vmax = 11; b.arrive = true; b.stopH = Math.atan2(-side * r.x, -side * r.z);
}
function caddyEnd(aborted) {
  const b = CADDY.beat; if (!b) return; CADDY.beat = null;
  CADDY_PROPS.club.visible = CADDY_PROPS.towel.visible = false;
  // anything not yet done counts as done (a skip is not a way to leave a club dirty or unhanded)
  for (let i = b.i; i < b.steps.length; i++) caddyStepDone(b.steps[i], true);
  if (CADDY.loaded) caddyBagStow();
  if (!aborted && cart.group.visible && b.spot) { // she drives off to the side
    cart.target.copy(cart.pos).addScaledVector(b.spot.r, b.spot.side * 60); cart.vmax = 12; cart.active = 'leaving'; cart.leaveT = 2.2; poseGirl(cart.girl, 'sit', 0);
  } else if (aborted || !b.spot) { if (cart.active === 'caddy') { cart.active = false; cart.group.visible = false; } }
  if (!aborted && b.done) b.done();
}
function caddyStepDone(k, skipped) {
  if (k === 'load') { if (!CADDY.loaded) { CADDY.loaded = true; CADDY.stats.loaded++; } }
  else if (k === 'clean') { if (CADDY.pending != null && !CADDY.cleanedNow) { CADDY.stats.cleaned++; CADDY.last = { cleaned: CLUBS[CADDY.pending].name }; CADDY.pending = null; CADDY.cleanedNow = true; } }
  else if (k === 'hand') { if (CADDY.handNow == null) { CADDY.handNow = true; CADDY.stats.handed++; CADDY.pending = G.club; CADDY.last = { handed: CLUBS[G.club].name }; } }
  void skipped;
}
function caddySkip() { const b = CADDY.beat; if (!b) return; CADDY.stats.skips++; caddyEnd(false); }
function caddyEnter() { CADDY.cleanedNow = false; CADDY.handNow = null; }

function caddyStepStart(k) {
  const b = CADDY.beat;
  if (k === 'load') { say(pick(CADDY_LINES.load), 2.6); b.bagFrom = cam.pos.clone().setY(0).addScaledVector(fwdOf(cam.yaw), 2.2).addScaledVector(rightOf(cam.yaw), 1.1); b.bagFrom.y = heightAt(b.bagFrom.x, b.bagFrom.z) + .5; scene.add(CADDY.bag); CADDY.bag.visible = true; }
  else if (k === 'clean') { caddyClubLook(CADDY.pending); say(pick(CADDY_LINES.clean), 2); }
  else if (k === 'hand') {
    const c = CLUBS[G.club], yds = Math.round(Math.max(0, d2(G.ball, H.pinV) - dropK()));
    caddyClubLook(G.club); if (CADDY_LINES.club[c.name]) say(CADDY_LINES.club[c.name], 2.6);
    showMsg(c.name, G.club === PUTTER ? 'Read the break' : `${yds} yds to the pin`, 2.4);
  }
}
function caddyTick(dt) {
  if (G.state === 'title') { CADDY.loaded = false; CADDY.pending = null; if (CADDY.beat) caddyEnd(true); }
  const bag = CADDY.bag; if (!CADDY.on) { bag.visible = false; if (CADDY.beat) caddyEnd(true); return; }
  const b = CADDY.beat; if (!b) { if (!bag.visible && CADDY.loaded) bag.visible = true; return; }
  b.total = (b.total || 0) + dt; if (G.state !== b.state || G.range) { caddyEnd(true); return; }
  if (b.total > 14) { caddyEnd(false); return; } // safety: a beat never holds the round
  if (b.skip) { caddyEnd(false); return; }
  const g = cart.girl, head = cam.pos.clone();
  if (b.arrive) { // drive in, then stop and face the camera side-on
    cartDrive(dt, { arrive: true }); girlHeadLookAt(head); poseGirl(g, 'sit', b.t); b.t += dt;
    if (d2(cart.pos, cart.target) < 1.3 || b.t > 4) { b.arrive = false; b.t = 0; cart.v = 0; cart.pos.set(b.spot.p.x, heightAt(b.spot.p.x, b.spot.p.z), b.spot.p.z); cart.h = b.stopH; cart.target.copy(cart.pos); caddyStepStart(b.steps[0]); }
    return;
  }
  const k = b.steps[b.i]; b.t += dt; const d = CADDY_DUR[k], u = clamp(b.t / d, 0, 1);
  cart.v = 0; cart.h = b.stopH; placeCart(); girlHeadLookAt(head);
  const hand = i => { const v = new V3(); g.userData.arms[i].hand.getWorldPosition(v); return v; }, bagTop = () => { const v = CADDY.bag.userData.top.clone(); CADDY.bag.localToWorld(v); return v; };
  const P = CADDY_PROPS;
  if (k === 'load') {
    poseGirl(g, 'serve', b.t); // she lifts it up and in
    const to = cart.group.localToWorld(CADDY_SLOT.pos.clone()), e = caddyEase(u);
    bag.position.lerpVectors(b.bagFrom, to, e); bag.position.y += Math.sin(e * Math.PI) * .6; bag.rotation.set(CADDY_SLOT.rotX * e, cart.h * e, 0); bag.visible = true;
    if (u >= 1) { caddyStepDone('load'); bag.rotation.order = 'YXZ'; caddyBagStow(); }
  } else if (k === 'clean') {
    poseGirl(g, 'wipe', b.t); const h0 = hand(0), h1 = hand(1), mid = h0.clone().add(h1).multiplyScalar(.5);
    if (CADDY.pending != null) { P.club.visible = P.towel.visible = true; P.club.position.copy(mid).add(new V3(0, -.35, 0)); P.club.rotation.set(.3, cart.h, .1); P.towel.position.copy(h1).add(new V3(0, .02, 0)); P.towel.rotation.set(0, cart.h + Math.sin(b.t * 11) * .3, 0); }
  } else if (k === 'stow') {
    poseGirl(g, 'wipe', 1.5 + b.t * .1); P.towel.visible = false; const e = caddyEase(u), mid = hand(0).clone().add(hand(1)).multiplyScalar(.5).add(new V3(0, -.35, 0));
    P.club.visible = true; P.club.position.lerpVectors(mid, bagTop().add(new V3(0, -.4, 0)), e); P.club.rotation.set(.3 * (1 - e), cart.h, .1 * (1 - e)); if (u > .85) P.club.visible = false;
  } else if (k === 'hand') {
    poseGirl(g, 'serve', b.t); P.towel.visible = false; const arm = g.userData.holdArm != null ? g.userData.holdArm : 1, e = caddyEase(clamp(b.t / .6, 0, 1));
    const h = hand(arm); P.club.visible = true; P.club.position.lerpVectors(bagTop().add(new V3(0, -.3, 0)), h.clone().add(new V3(0, -.3, 0)), e); P.club.rotation.set(.15, cart.h + Math.PI / 2, .25 * e);
  }
  if (u >= 1) {
    caddyStepDone(k, false); b.i++; b.t = 0;
    if (b.i >= b.steps.length) { caddyEnd(false); return; }
    caddyStepStart(b.steps[b.i]);
  }
}

/* ---------------- Hooks into the round ---------------- */
{
  const baseEnterAim = enterAim;
  enterAim = function () {
    baseEnterAim();
    if (!CADDY.on || G.range || G.pturn || G.state !== 'aim' || CADDY.beat) return;
    caddyEnter(); const steps = [];
    if (!CADDY.loaded) steps.push('load');
    if (CADDY.pending != null) steps.push('clean', 'stow');
    steps.push('hand');
    caddyBegin('aim', steps, null);
  };
  const baseAfterShot2 = afterShot2;
  afterShot2 = function () { // the last club of a hole is wiped before the hole ends (the next shot's beat handles every other club)
    if (CADDY.on && !G.range && CADDY.pending != null && (G.holed || G.pickUp) && !CADDY.beat) { caddyEnter(); G.state = 'caddy'; caddyBegin('caddy', ['clean', 'stow'], baseAfterShot2); if (CADDY.beat && CADDY.beat.skip) { /* ends on the next tick */ } return; }
    baseAfterShot2();
  };
  const baseSwingPress = swingPress;
  swingPress = function () { if (G.state === 'aim' && caddyBusy()) { caddySkip(); return; } baseSwingPress(); }; // the tap that skips her is not a swing
  addEventListener('pointerup', e => { if (caddyBusy() && e.target === renderer.domElement) caddySkip(); });
  addEventListener('keydown', e => { if (caddyBusy() && !e.repeat && ['Space', 'Enter', 'Escape'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); caddySkip(); } }, true);
}

/* ---------------- Settings toggle ---------------- */
function caddySync() { const b = $('caddyBtn'); if (!b) return; b.textContent = CADDY.on ? 'On' : 'Off'; b.classList.toggle('on', CADDY.on); b.setAttribute('aria-checked', CADDY.on); }
function caddySet(on) {
  CADDY.on = !!on; try { localStorage.setItem('ccg-caddy', CADDY.on ? '1' : '0'); } catch (e) {}
  if (!CADDY.on) { if (CADDY.beat) caddyEnd(CADDY.beat.state !== 'caddy'); CADDY.loaded = false; CADDY.pending = null; CADDY.bag.visible = false; }
  caddySync();
}
$('caddyBtn').onclick = () => caddySet(!CADDY.on);
caddySync();
