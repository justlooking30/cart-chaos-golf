'use strict';
// Vs Paul: when PAUL hits a bad shot (water, out of bounds, sand, rough, shank or tree: the same classes ballStop treats as bad for you),
// Daisy comes for HIM. Spectator camera, a short scripted chase, then either WHAM (about 70%: +1 stroke, she helps him up and drives
// him to his ball) or he hides behind a tree (about 30%: no penalty). About 8-12 s, skippable with Space / Enter / Esc or a tap.
// Hooks in other files: paulBallStop() calls paulRunoverStart(), updatePaul() calls paulRunoverUpdate(), paulFrame() calls paulRunoverPose().

const RO_LINES = {
  warn: ['Paul! Bad shot!'],
  flee: ['Whoa!', 'Daisy, wait!'],
  wham: ['Ow! Fair enough.', 'Ow. I walked into that one.'],
  thanks: ['Thanks, Daisy. I think.', 'Cheers. Ow.'],
  hid: ['Ha! Not today.', 'Phew. That was close.'],
  here: ['Here we are! Try the fairway this time.'], // Daisy; reuses HELP_LINES.arrive when a clip exists
};
const RO = { e: null, stars: null };
const roHeading = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const roGround = p => heightAt(p.x, p.z);
const roOk = p => { const s = surfAt(p.x, p.z); return s !== 'water' && s !== 'ob'; }; // where PAUL can stand and run (he may cross a green or a tee box)
const roCartOk = p => !daisyBad(p.x, p.z); // where her CART may start or park: dry, in bounds and not a green or a tee box

function roStarSprites() {
  if (RO.stars) return RO.stars;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  x.translate(32, 32); x.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 28, a = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(Math.cos(a) * r, Math.sin(a) * r); } x.closePath();
  x.fillStyle = '#ffd83a'; x.fill(); x.lineWidth = 4; x.strokeStyle = '#fff6b0'; x.stroke();
  const tex = new THREE.CanvasTexture(c), g = new THREE.Group();
  for (let i = 0; i < 5; i++) g.add(new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false })));
  g.visible = false; scene.add(g); RO.stars = g; return g;
}

function paulRunoverStart(kind) {
  const P = paul.position.clone(), e = RO.e = { kind, phase: 'warn', t: 0, T: 0, skip: false, pos: P.clone(), vel: new V3(), heading: 0, speed: 0, pitch: 0, roll: 0, pose: 'startle', k: 0, applied: false, fx: 0 };
  PAUL.phase = 'ro'; PAUL.swingT = -1; PAUL.cheer = 0; G.state = 'paul'; touchMode('none');
  // where Daisy comes from: about 24 m away, on dry in-bounds ground
  let spawn = null; const base = Math.random() * Math.PI * 2;
  for (let i = 0; i < 12 && !spawn; i++) { const a = base + i * Math.PI / 6, p = inBounds(P.clone().add(new V3(Math.sin(a) * 24, 0, Math.cos(a) * 24))); if (roCartOk(p) && d2(p, P) > 16) spawn = p; }
  spawn = spawn || inBounds(P.clone().add(new V3(28, 0, 0)));
  seatGirl(); cart.pos.copy(spawn); cart.h = roHeading(spawn, P); cart.v = 0; cart.stall = 0; cart.target.copy(P); cart.vmax = 9; cart.group.visible = true; cart.active = true; cart.girl.visible = true; placeCart();
  e.heading = roHeading(P, spawn); // he turns to face her
  const away = P.clone().sub(spawn).setY(0).normalize(); e.away = away;
  // a tree to run to: ahead of him (away from the cart) and close
  let tree = null, bd = 1e9;
  for (const t of trees) { if (t.tr < .3) continue; const v = new V3(t.x - P.x, 0, t.z - P.z), d = v.length(); if (d < 4 || d > 15 || v.normalize().dot(away) < .25 || d2(t, spawn) < d + 12) continue; if (d < bd) { bd = d; tree = t; } }
  const wantEsc = window.__roEscape != null ? !!window.__roEscape : Math.random() < .3;
  e.escape = !!tree && wantEsc; e.tree = tree;
  if (e.escape) e.goal = new V3(tree.x, 0, tree.z);
  else { // run for it: toward a tree if there is one, otherwise straight away, steering clear of the water
    let g = P.clone().addScaledVector(away, 30);
    for (const rot of [0, .7, -.7, 1.4, -1.4]) { const d = away.clone().applyAxisAngle(new V3(0, 1, 0), rot), q = inBounds(P.clone().addScaledVector(d, 30)); if (roOk(P.clone().addScaledVector(d, 10)) && roOk(P.clone().addScaledVector(d, 20)) && roOk(q)) { g = q; break; } }
    e.goal = tree ? new V3(tree.x, 0, tree.z) : g;
  }
  e.fadeBack = false; $('fade').style.opacity = 0;
  say(pick(RO_LINES.warn), 2.2, true); sfx.horn();
  roCam(0, true);
}

const roSpeaker = { last: 0 };
function roPaulSay(arr, secs = 2.2) { paulSay(pick(arr), secs); }

function roCam(dt, snap) { // spectator view: from behind and above Paul, framing him and whoever is coming for him
  const e = RO.e, A = e.pos, B = e.focusB || cart.pos;
  const d = B.clone().sub(A).setY(0), L = d.length(), dir = L > .1 ? d.divideScalar(L) : new V3(0, 0, 1), side = new V3(-dir.z, 0, dir.x);
  const back = Math.max(5.2, L * .42 + 3.4), want = A.clone().addScaledVector(dir, -back).addScaledVector(side, 2.6);
  want.y = Math.max(roGround(want) + 1.2, roGround(A) + 2.5 + L * .08);
  const mid = A.clone().lerp(B, .45); mid.y = roGround(mid) + 1.1;
  const k = snap ? 1 : Math.min(1, dt * 2.4);
  cam.pos.lerp(want, k); cam.roll = 0;
  const dx = mid.x - cam.pos.x, dy = mid.y - cam.pos.y, dz = mid.z - cam.pos.z, yaw = yawTo(dx, dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
  if (snap) { cam.yaw = yaw; cam.pitch = pitch; } else { cam.yaw = lerpAngle(cam.yaw, yaw, dt * 4); cam.pitch = lerp(cam.pitch, clamp(pitch, -1, 1), dt * 4); }
}

function roPaulMove(dt, goal, speed) { // run toward the goal, around trunks and not into the water
  const e = RO.e, to = goal.clone().sub(e.pos).setY(0), dd = to.length();
  e.speed = lerp(e.speed, speed, Math.min(1, dt * 6));
  if (dd > .05) { const want = Math.atan2(to.x, to.z); e.heading = lerpAngle(e.heading, want, dt * 9); }
  const prev = e.pos.clone(), f = new V3(Math.sin(e.heading), 0, Math.cos(e.heading));
  e.pos.addScaledVector(f, Math.min(e.speed * dt, dd > .05 ? 99 : 0)); inBounds(e.pos);
  if (!roOk(e.pos)) e.pos.copy(prev);
  for (const t of trees) { const dx = e.pos.x - t.x, dz = e.pos.z - t.z, d = Math.hypot(dx, dz), min = t.tr + .5; if (d < min && d > .001) { e.pos.x = t.x + dx / d * min; e.pos.z = t.z + dz / d * min; } }
  e.pos.y = roGround(e.pos);
}

function roApplyPenalty() {
  const e = RO.e; if (e.applied) return; e.applied = true;
  G.pstrokes += 1; if (!G.pdone && G.pstrokes >= H.par + 6) G.pdone = true; // the same +1 you get; the scorecard and match line read pstrokes
}

function roWham() {
  const e = RO.e, f = cartFwd();
  e.phase = 'wham'; e.t = 0; e.pose = 'limp'; e.speed = 0;
  e.vel.copy(f).multiplyScalar(Math.max(Math.abs(cart.v), 7) * .5).setY(5.6); e.heading = Math.atan2(f.x, f.z); e.pitch = -.1; e.roll = 0; e.bounce = 0;
  cart.stall = 1.8; cart.v *= .15; sfx.splat(); $('flash').style.opacity = .6 * flashK(); setTimeout(() => $('flash').style.opacity = 0, 260);
  roPaulSay(RO_LINES.wham, 2.6); roApplyPenalty();
  showMsg('WHAM! 🛺💥', `Daisy ran Paul over · +1 stroke (Paul ${G.pstrokes})`, 2.6);
  e.focusB = cart.pos;
}

function roEnd(msgTitle, msgSub) {
  const e = RO.e; $('fade').style.opacity = 0; cam.roll = 0;
  paul.rotation.order = 'XYZ'; paul.rotation.x = 0; paul.rotation.z = 0; RO.stars && (RO.stars.visible = false);
  const r = rightOf(PAUL.yaw); PAUL.off = 1.6; PAUL.spot.copy(e.pos).addScaledVector(r, PAUL.off); // stand where he is now; the normal idle pose takes over
  PAUL.phase = 'after'; PAUL.t = 1.0; PAUL.cheer = e.escape ? 1.3 : 0; RO.e = null;
  if (msgTitle) showMsg(msgTitle, msgSub || '', 2.4);
}

function paulRunoverUpdate(dt) {
  const e = RO.e; if (!e) { PAUL.phase = 'after'; PAUL.t = 1; return; }
  e.t += dt; e.T += dt;
  const g = cart.girl, u = g.userData, head = new V3(); paul.userData.head.getWorldPosition(head);
  if (e.skip && e.phase !== 'fade' && e.phase !== 'out') { // jump to the end: the same outcome, with a quick fade
    if (!e.escape) roApplyPenalty();
    e.phase = 'fade'; e.t = 0; e.skipped = true; $('fade').style.opacity = 1; cart.group.visible = false; cart.active = false; cart.v = 0; seatGirl(); g.visible = true;
  }
  if (e.phase === 'warn') { // she rolls in, shaking her fist; he spins round to face her
    cartDrive(dt, { onBonk: () => { cart.stall = 1; sfx.bonk(); } }); cart.target.copy(e.pos); girlHeadLookAt(head); poseGirl(g, 'shake', e.t);
    e.heading = lerpAngle(e.heading, roHeading(e.pos, cart.pos), dt * 8); e.pose = 'startle'; e.focusB = cart.pos;
    if (e.t > 1.1) { e.phase = 'chase'; e.t = 0; e.pose = 'run'; cart.vmax = e.escape ? 8 : 14; sfx.horn(); roPaulSay(RO_LINES.flee, 1.8); say(pick(LINES.chase), 1.6, true); }
  } else if (e.phase === 'chase') {
    roPaulMove(dt, e.goal, 6.6); cart.target.copy(e.pos); e.focusB = cart.pos;
    cartDrive(dt, { onBonk: () => { cart.stall = 1.2; sfx.bonk(); } }); girlHeadLookAt(head); poseGirl(g, 'sit', e.t);
    const dist = d2(cart.pos, e.pos);
    if (e.escape) { if (d2(e.pos, e.goal) < e.tree.tr + .9) { e.phase = 'hide'; e.t = 0; e.pose = 'crouch'; e.speed = 0; e.lastKnown = e.pos.clone(); const away = e.pos.clone().sub(cart.pos).setY(0).normalize(); e.pos.set(e.tree.x, 0, e.tree.z).addScaledVector(away, e.tree.tr + .55); e.pos.y = roGround(e.pos); } }
    else if ((dist < 1.7 && Math.abs(cart.v) > 3) || e.t > 4.6) { if (dist > 2.5) { cart.pos.copy(daisyOff(e.pos.clone().addScaledVector(new V3(Math.sin(e.heading), 0, Math.cos(e.heading)), -2), cart.pos)); cart.h = e.heading; cart.v = 11; placeCart(); } roWham(); }
  } else if (e.phase === 'hide') { // behind the trunk: she loses him
    cart.vmax = 6; cart.target.copy(e.lastKnown); cartDrive(dt, { onBonk: () => { cart.stall = 1; sfx.bonk(); } }); girlHeadLookAt(e.pos.clone().setY(1.4)); poseGirl(g, 'sit', e.t); e.focusB = cart.pos;
    if (!e.said1 && e.t > .6) { e.said1 = true; say(pick(LINES.lost), 2, true); }
    if (e.t > 1.7) { say(pick(LINES.hid), 2, true); roPaulSay(RO_LINES.hid, 2.2); sfx.cheer(); cart.target.copy(cart.pos).addScaledVector(cartFwd(), 80); cart.vmax = 11; cart.active = 'leaving'; cart.leaveT = 6; roEnd('Paul escaped! 🌳', 'Daisy lost him behind a tree. No penalty.'); return; }
  } else if (e.phase === 'wham') { // thrown, a bounce, and a crumpled heap
    e.vel.y -= 17 * dt; e.pos.addScaledVector(e.vel, dt); inBounds(e.pos);
    const gy = roGround(e.pos) + .1;
    if (e.pos.y <= gy) { e.pos.y = gy; if (e.vel.y < -2 && e.bounce < 2) { e.vel.y *= -.28; e.vel.x *= .55; e.vel.z *= .55; e.bounce++; } else { e.vel.y = 0; e.vel.x *= Math.pow(.02, dt); e.vel.z *= Math.pow(.02, dt); } }
    e.pitch = lerp(e.pitch, 1.5, Math.min(1, dt * (e.pos.y > gy + .1 ? 4 : 9))); e.roll = e.pos.y > gy + .2 ? e.roll + dt * 9 : lerp(e.roll % (Math.PI * 2) > Math.PI ? e.roll - Math.PI * 2 : e.roll, 0, Math.min(1, dt * 8));
    cartDrive(dt); cart.target.copy(cart.pos); girlHeadLookAt(e.pos.clone().setY(.4)); poseGirl(g, 'shake', e.t); e.focusB = cart.pos;
    e.fx = 1;
    if (e.t > 1.5) { e.phase = 'out'; e.t = 0; e.roll = 0; // Daisy climbs out
      const wp = new V3(); g.getWorldPosition(wp); cart.group.remove(g); scene.add(g); g.position.copy(wp); g.rotation.set(0, cart.h, 0); e.outFrom = wp;
      e.exitSpot = cart.pos.clone().add(new V3(1.15 * Math.cos(cart.h), 0, -1.15 * Math.sin(cart.h))); e.exitSpot.y = roGround(e.exitSpot);
      let dir = e.exitSpot.clone().sub(e.pos).setY(0); if (dir.length() < 1.5) dir.set(1, 0, 0); dir.normalize(); e.faceYaw = Math.atan2(-dir.x, -dir.z);
      e.stand = e.pos.clone().addScaledVector(dir, 1.1); e.stand.y = roGround(e.stand); say(pick(HELP_LINES.out), 2.2); }
  } else if (e.phase === 'out' || e.phase === 'walk' || e.phase === 'reach' || e.phase === 'pull') {
    cart.stall = 1; cart.v *= Math.pow(.05, dt); cartDrive(dt);
    const place = p => g.position.set(p.x, roGround(p), p.z), face = (yaw, r) => { g.rotation.y = lerpAngle(g.rotation.y, yaw, dt * r); };
    if (e.phase === 'out') {
      const k = huEase(clamp(e.t / .8, 0, 1)); g.position.lerpVectors(e.outFrom, e.exitSpot, k); g.position.y += Math.sin(k * Math.PI) * .18;
      face(Math.atan2(e.stand.x - e.exitSpot.x, e.stand.z - e.exitSpot.z), 5); poseGirl(g, 'stand', e.t, { lean: .25 * Math.sin(k * Math.PI) });
      if (e.t > .8) { e.phase = 'walk'; e.t = 0; }
    } else if (e.phase === 'walk') {
      const to = e.stand.clone().sub(g.position).setY(0), dd = to.length();
      if (dd > .12 && e.t < 3) { g.position.addScaledVector(to.normalize(), Math.min(dd, 3.2 * dt)); place(g.position); face(Math.atan2(to.x, to.z), 9); poseGirl(g, 'walk', e.t); }
      else { place(e.stand); face(e.faceYaw, 10); poseGirl(g, 'stand', e.t); if (Math.abs(wrap(g.rotation.y - e.faceYaw)) < .2 || e.t > 3.2) { g.rotation.y = e.faceYaw; e.phase = 'reach'; e.t = 0; say(pick(HELP_LINES.reach), 2.2); } }
    } else if (e.phase === 'reach') { place(e.stand); face(e.faceYaw, 10); poseGirl(g, 'reachdown', e.t); if (e.t > .7) { e.phase = 'pull'; e.t = 0; } }
    else { const k = huEase(clamp(e.t / 1.2, 0, 1)); e.k = k; place(e.stand); face(e.faceYaw, 10); poseGirl(g, 'pullup', e.t, { k });
      if (e.t > 1.2) { e.phase = 'fade'; e.t = 0; e.k = 1; $('fade').style.opacity = 1; roPaulSay(RO_LINES.thanks, 2); } }
    e.pose = e.phase === 'pull' ? 'rise' : 'limp'; e.focusB = g.position;
    if (e.phase === 'pull') { e.pitch = lerp(1.5, 0, huEase(clamp(e.t / 1, 0, 1))); e.pos.y = roGround(e.pos) + lerp(.1, 0, e.k); }
  } else if (e.phase === 'fade') { // short version of the ride: black, then Daisy is parked beside his ball
    if (e.t > .42 && !e.moved) {
      e.moved = true; e.pose = 'idle'; e.pitch = 0; e.fx = 0; RO.stars && (RO.stars.visible = false);
      const ball = G.pball.clone(), toPin = yawTo(H.pin[0] - ball.x, H.pin[1] - ball.z), f = fwdOf(toPin), r = rightOf(toPin);
      let spot = null; for (const [a, b] of [[-2.5, 3.2], [-2.5, -3.2], [-4, 0], [0, 4.5], [0, -4.5]]) { const p = ball.clone().addScaledVector(f, a).addScaledVector(r, b); p.y = 0; if (roCartOk(p) && d2(inBounds(p.clone()), p) < .01 && ![...trees, ...H.farTrees].some(t => Math.hypot(t.x - p.x, t.z - p.z) < t.tr + 1.8)) { spot = p; break; } }
      e.pos.copy(ball).addScaledVector(r, -2.4); inBounds(e.pos); if (!roOk(e.pos)) e.pos.copy(ball); e.pos.y = roGround(e.pos); e.heading = toPin; PAUL.yaw = toPin; e.pitch = 0;
      if (e.skipped) { e.phase = 'finish'; e.t = 0; $('fade').style.opacity = 0; return; }
      cart.v = 0; cart.stall = 0; seatGirl(); poseGirl(g, 'sit', 0);
      // (his ball may be on a green or a tee: then she parks at the nearest edge off it)
      cart.pos.copy(spot || daisyOff(ball.clone().addScaledVector(r, 3.5), ball)); cart.h = roHeading(cart.pos, e.pos) + Math.PI * .5; cart.group.visible = true; cart.active = true; placeCart();
      e.focusB = cart.pos; roCam(0, true);
    }
    if (e.moved) { poseGirl(g, 'wave', e.t); girlHeadLookAt(e.pos.clone().setY(1.5)); }
    if (e.t > .5 && e.moved && !e.faded) { e.faded = true; $('fade').style.opacity = 0; say(pick(HELP_LINES.arrive), 2.6); }
    if (e.t > 2.0 && e.moved) { cart.target.copy(cart.pos).addScaledVector(cartFwd(), 80); cart.vmax = 11; cart.active = 'leaving'; cart.leaveT = 6; roEnd(`Paul's back on his feet`, `+1 stroke · Paul ${G.pstrokes}`); return; }
  } else if (e.phase === 'finish') { cart.active = false; if (e.escape) roEnd('Paul escaped! 🌳', 'No penalty.'); else roEnd(`Paul's back on his feet`, `+1 stroke · Paul ${G.pstrokes}`); return; }
  roCam(dt, false);
}

/* Paul's own body during the sequence (called from paulFrame instead of the golf pose): position, tilt and joints */
const RO_POSES = {
  startle: { sx: -.05, hy: 0, a0x: -2.4, a1x: -2.4, a0z: .35, a1z: -.35, e0x: -.5, e1x: -.5, l0k: .3, l1k: .3, py: -.02 },
  crouch: { sx: .75, hx: .3, py: -.2, l0h: -.95, l1h: -.95, l0k: 1.7, l1k: 1.7, a0x: -1.1, a1x: -1.1, a0z: .15, a1z: -.15, e0x: -1.2, e1x: -1.2 },
  limp: { sx: .1, hx: .4, a0x: -.4, a1x: -.4, a0z: -1.25, a1z: 1.25, e0x: -.3, e1x: -.3, l0h: .15, l1h: -.1, l0k: .3, l1k: .15, lz: .3 },
  rise: { sx: .5, hx: .15, py: -.1, a0x: -.8, a1x: -.8, a0z: .2, a1z: -.2, e0x: -.4, e1x: -.4, l0h: -.45, l1h: -.45, l0k: .8, l1k: .8, lz: .1 },
};
function paulRunoverPose(dt, now) {
  const e = RO.e, u = paul.userData; if (!e) return;
  paulGrip.on = false; u.club.visible = false; u.arms.forEach(a => { a.sh.scale.setScalar(1); a.hand.scale.setScalar(1); });
  const T = Object.assign({}, PG_IDLE);
  if (e.pose === 'run') { const ph = now * 11.5, s = Math.sin(ph);
    Object.assign(T, { l0h: s * .9 - .1, l1h: -s * .9 - .1, l0k: .3 + Math.max(0, -s) * 1.5, l1k: .3 + Math.max(0, s) * 1.5, a0x: -s * .9, a1x: s * .9, a0z: -.12, a1z: .12, e0x: -1.4, e1x: -1.4, sx: .25, sy: s * .15, hy: -s * .08, py: Math.abs(Math.cos(ph)) * .05 - .03 }); }
  else if (RO_POSES[e.pose]) Object.assign(T, RO_POSES[e.pose]);
  if (e.pose === 'limp') { T.hy = Math.sin(now * 2) * .15; }
  if (!u.gc) u.gc = Object.assign({}, T);
  const kk = 1 - Math.exp(-dt * (e.pose === 'run' ? 26 : e.phase === 'wham' ? 16 : 10)); for (const k of PG_KEYS) u.gc[k] += (T[k] - u.gc[k]) * kk;
  applyGuyPose(u, u.gc);
  paul.position.copy(e.pos); paul.rotation.order = 'YXZ'; paul.rotation.set(e.pitch, e.heading, e.phase === 'wham' ? Math.sin(e.roll) * .5 : 0);
  // stars circling his head while he is down
  const st = roStarSprites(), down = e.fx > 0 && (e.phase === 'wham' || e.phase === 'out' || e.phase === 'walk' || e.phase === 'reach' || (e.phase === 'pull' && e.t < .6));
  st.visible = down;
  if (down) { const c = new V3(); u.head.getWorldPosition(c); c.y += .3; st.children.forEach((s, i) => { const a = now * 4 + i * 1.2566; s.position.set(c.x + Math.cos(a) * .32, c.y + Math.sin(now * 3 + i) * .05, c.z + Math.sin(a) * .32); s.scale.setScalar(.2 + .04 * Math.sin(now * 9 + i)); }); }
}

/* Space / Enter / Esc or a tap skips it */
addEventListener('keydown', ev => { if (G.state !== 'paul' || PAUL.phase !== 'ro' || ev.repeat || !['Space', 'Enter', 'Escape'].includes(ev.code)) return; ev.preventDefault(); ev.stopPropagation(); if (RO.e) RO.e.skip = true; }, true);
addEventListener('pointerup', ev => { if (G.state === 'paul' && PAUL.phase === 'ro' && RO.e && ev.target === renderer.domElement) RO.e.skip = true; });
