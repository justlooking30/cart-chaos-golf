'use strict';
// High-speed crashes in Free Drive: at about 60 mph or more a tree hit (or a hard landing) throws the passenger and the player out of the cart.
// A simple procedural ragdoll: each body is a point with a spin, thrown on an arc, bouncing and sliding on the ground. The limbs flail in the air
// and then settle into a sprawled, crumpled pose by easing the figure's own joints (the stand-in joints, which glbSync copies onto the GLB models).
// Slapstick only: dizzy stars, groans, bandages (damage mode); every body stays in one piece.

const EJECT_MPH = 60, EJ_G = 14, EJ_CENTER = .9;
const _ejQ = new THREE.Quaternion(), _ejQ2 = new THREE.Quaternion(), _ejA = new V3(), _ejB = new V3();
const _ejUp = new V3(0, 1, 0);
const ejR = (a, b) => a + Math.random() * (b - a);
const EJ_LINES = {
  daisy: ['Ugh... did we hit a tree? We hit a tree.', 'I think I left my stomach back there.', 'Everything hurts. Fun, though!', 'Owww. Okay. Okay! I am okay!', 'Why is the sky spinning?'],
  paul: ['Ow. That was rather more than I bargained for.', 'Right. Remind me to wear a helmet.', 'I am quite alright. I think. Ow.'],
  up: ['Okay, up we get. Brush it off!', 'Everybody in one piece? Great, back in the cart!', 'Dust off and back in. Nobody saw that.'],
};

function ejectCheck(vSigned, kind, vy) { // called from tree hits and hard landings; true if it threw everyone out
  if (G.state !== 'drive' || DRV.eject || DRV.boat || (DRV.ejectCd || 0) > 0) return false;
  if (typeof flightActive === 'function' && flightActive()) return false; // wings out (including the takeoff grace): flight.js decides about crashes
  if (Math.abs(vSigned) * 2.045 < EJECT_MPH) return false;
  if (kind === 'landing' && !(vy < -34)) return false; // only a real drop (a cliff-sized fall) throws you out: ordinary ramp jumps no longer end a boosted run
  ejectStart(vSigned, kind); return true;
}

function ejMake(fig, local, dir, sp, lateralSign) {
  const E = DRV.eject, p = new V3();
  cart.group.updateMatrixWorld(true);
  const cq = cart.group.getWorldQuaternion(new THREE.Quaternion());
  const scl = fig ? fig.userData.pelvis.scale.x : 1;
  if (fig) { fig.getWorldPosition(p); p.add(_ejA.set(0, EJ_CENTER * scl, 0).applyQuaternion(cq)); } else cart.group.localToWorld(p.set(local.x, local.y, local.z));
  const side = new V3(1, 0, 0).applyQuaternion(cq).multiplyScalar(lateralSign * ejR(1.5, 3.5));
  const v = dir.clone().multiplyScalar(sp * ejR(.4, .52)).add(side); v.y = ejR(5, 7);
  const b = { fig, who: fig ? (fig === cart.girl ? 'daisy' : 'paul') : 'player', p, v, q: cq.clone(), w: new V3(ejR(-7, 7), ejR(-4, 4), ejR(-7, 7)), scl,
    state: 'fly', landT: -1, bounces: 0, downT: -1, f: ejR(0, 6.28), f2: ejR(8, 12),
    lieYaw: ejR(0, 6.28), lieSign: Math.random() < .5 ? 1 : -1, lieTilt: ejR(-.3, .3), c: null };
  // the crumpled pose it settles into: limbs flung out and bent at awkward angles (cartoon contortions, nothing graphic)
  b.tgt = { ry: 0, py: 0, sx: ejR(-.9, .9), sy: ejR(-.8, .8), sz: ejR(-.7, .7), hx: ejR(-.7, .7), hy: ejR(-.9, .9), hz: ejR(-.9, .9),
    a0x: ejR(-2.7, 1.4), a0z: -ejR(.4, 1.7), e0x: -ejR(.1, 2.3), e0z: ejR(-.5, .5), a1x: ejR(-2.7, 1.4), a1z: ejR(.4, 1.7), e1x: -ejR(.1, 2.3), e1z: ejR(-.5, .5),
    l0h: ejR(-1.5, .7), l0k: ejR(.1, 1.8), l1h: ejR(-1.5, .7), l1k: ejR(.1, 1.8), ponyX: ejR(-.3, .9), ponyZ: ejR(-.6, .6), lz0: ejR(.1, .6), lz1: -ejR(.1, .6) };
  if (fig) { scene.add(fig); fig.userData.cur = fig.userData.cur || {}; }
  E.bodies.push(b); return b;
}

function ejectStart(vSigned, kind) {
  endFishing();
  const sp = Math.abs(vSigned), dir = cartFwd().multiplyScalar(Math.sign(vSigned) || 1);
  const E = DRV.eject = { t: 0, phase: 'fly', kind, sp, bodies: [], crashPos: cart.pos.clone(), crashH: cart.h, said: 0, fade: 0, allDownT: -1, view: { yaw: cam.yaw, pitch: cam.pitch, roll: 0, wy: ejR(.6, 1.2) * (Math.random() < .5 ? 1 : -1) } };
  const pax = paxFig();
  ejMake(pax, null, dir, sp, -1);
  E.pax = E.bodies[0]; E.pl = ejMake(null, { x: .3, y: 1.25, z: -.1 }, dir, sp, 1);
  cart.v = -Math.sign(vSigned) * Math.min(4, sp * .12); // the empty cart bounces back and rolls to a stop
  camShake = 1.4; sfx.bonk(); sfx.splat();
  showMsg('EJECTED! 💥', `${Math.round(sp * 2.045)} mph · everyone out`, 2.4);
  if (DMG.on) {
    const sev = clamp(40 + (sp - 26) * 1.6, 45, 85);
    dmgCartHit(clamp(30 + (sp - 26) * 1.2, 30, 70)); dmgHurt('player', sev, true);
    if (G.pax === 'paul') dmgScream('player', 'yeowch', .2); else dmgHurt('daisy', sev * .95, true);
  } else { tone(180, .35, 'sawtooth', .18, 70); }
  say(pick(['AAAAAH!', 'WHOOOA!', 'Aaaaaaaah!']), 1.6, true);
}

function ejStep(b, dt) {
  const E = DRV.eject, sub = 2, h = dt / sub;
  for (let s = 0; s < sub; s++) {
    const air = b.state === 'fly';
    if (air) b.v.y -= EJ_G * h;
    b.p.addScaledVector(b.v, h);
    if (b.w.lengthSq() > 1e-6 && b.state !== 'down') { _ejQ.setFromAxisAngle(_ejA.copy(b.w).normalize(), b.w.length() * h); b.q.premultiply(_ejQ).normalize(); }
    for (const t of trees) { // trunks stop them dead
      const dx = b.p.x - t.x, dz = b.p.z - t.z, d = Math.hypot(dx, dz), min = t.tr + .45;
      if (d < min && b.p.y - t.y < t.h * .5) { b.p.x = t.x + dx / d * min; b.p.z = t.z + dz / d * min; const vn = (b.v.x * dx + b.v.z * dz) / d; if (vn < 0) { b.v.x -= dx / d * vn * 1.3; b.v.z -= dz / d * vn * 1.3; } b.v.x *= .5; b.v.z *= .5; }
    }
    const gy = heightAt(b.p.x, b.p.z), rad = b.state === 'down' ? .22 : .5;
    if (b.p.y <= gy + rad) {
      b.p.y = gy + rad;
      if (b.v.y < -2) { b.v.y *= -.32; b.v.x *= .72; b.v.z *= .72; b.w.multiplyScalar(.6); b.bounces++; sfx.thud(); if (b.landT < 0) { b.landT = E.t; if (b.who === 'player') camShake = Math.max(camShake, .9); } }
      else { b.v.y = 0; if (b.landT < 0) b.landT = E.t; }
      if (b.state === 'fly') b.state = 'slide';
      const k = Math.exp(-3.4 * h); b.v.x *= k; b.v.z *= k; b.w.multiplyScalar(Math.exp(-1.8 * h));
      if (b.state === 'slide' && Math.hypot(b.v.x, b.v.z) < .9 && Math.abs(b.v.y) < 1) { b.state = 'down'; b.downT = E.t; b.v.set(0, 0, 0); b.w.set(0, 0, 0); b.lieFrom = b.q.clone(); b.lieK = 0; }
    }
  }
  if (b.state === 'slide' && E.t - b.landT > 2.5) { b.state = 'down'; b.downT = E.t; b.v.set(0, 0, 0); b.w.set(0, 0, 0); b.lieFrom = b.q.clone(); b.lieK = 0; } // never slide for ever
  if (b.state === 'down') { // roll onto the back or front, flat on the grass
    b.lieK = Math.min(1, (b.lieK || 0) + dt * 2.2);
    _ejQ.setFromAxisAngle(_ejUp, b.lieYaw); _ejQ2.setFromAxisAngle(_ejA.set(1, 0, 0), b.lieSign * 1.45); _ejQ.multiply(_ejQ2); _ejQ2.setFromAxisAngle(_ejB.set(0, 0, 1), b.lieTilt); _ejQ.multiply(_ejQ2);
    b.qLie = b.qLie || _ejQ.clone(); b.q.copy(b.lieFrom).slerp(b.qLie, b.lieK * b.lieK * (3 - 2 * b.lieK));
    const gy = heightAt(b.p.x, b.p.z); b.p.y += (gy + .22 - b.p.y) * Math.min(1, dt * 8);
  }
}

function ejPlaceFig(b) { // figure origin (the feet) from the body centre and its orientation
  const f = b.fig; if (!f) return;
  _ejA.set(0, EJ_CENTER * b.scl, 0).applyQuaternion(b.q); f.position.copy(b.p).sub(_ejA); f.quaternion.copy(b.q);
}
function ejPose(b, t) { // flailing in the air, settling into the sprawl on the ground (writes the joints and the pose state poseGirl eases from)
  const u = b.fig.userData, T = b.tgt, ph = t * b.f2 + b.f;
  const fl = { ry: 0, py: 0, sx: -.3 + Math.sin(ph * .7) * .25, sy: Math.sin(ph * .5) * .4, sz: Math.sin(ph * .6 + 1) * .3, hx: Math.sin(ph * .9) * .5, hy: Math.sin(ph * .6) * .6, hz: Math.sin(ph * 1.1) * .5,
    a0x: -1.2 + Math.sin(ph) * 1.6, a0z: -1.0 - Math.sin(ph * .7 + 1) * .4, e0x: -.8 + Math.sin(ph + 1) * .6, e0z: 0,
    a1x: -1.2 + Math.sin(ph + 2.4) * 1.6, a1z: 1.0 + Math.sin(ph * .7 + 3) * .4, e1x: -.8 + Math.sin(ph + 3.4) * .6, e1z: 0,
    l0h: Math.sin(ph * .9) * .9, l0k: .6 + Math.sin(ph * .9 + 1.5) * .5, l1h: -Math.sin(ph * .9) * .9, l1k: .6 - Math.sin(ph * .9 + 1.5) * .5, ponyX: .35 + Math.sin(ph) * .5, ponyZ: Math.sin(ph * 1.3) * .6, lz0: .15, lz1: -.15 };
  const k0 = b.landT < 0 ? 0 : clamp((t - b.landT) / .5, 0, 1), k = k0 * k0 * (3 - 2 * k0), tw = b.downT < 0 ? 0 : Math.max(0, 1 - (t - b.downT) / 3) * .12; // a little twitching as they settle
  const c = b.c || (b.c = {});
  for (const key in fl) c[key] = fl[key] + (T[key] - fl[key]) * k;
  c.a0x += Math.sin(t * 9) * tw; c.a1x += Math.sin(t * 8 + 1) * tw; c.l0k += Math.sin(t * 7) * tw; c.hz += Math.sin(t * 6) * tw;
  ejApply(u, c);
  for (const key of POSE_KEYS) if (c[key] != null) u.cur[key] = c[key]; // so poseGirl can ease from here when they get up
}
function ejApply(u, c) {
  u.pelvis.position.y = c.py; u.pelvis.rotation.set(0, 0, 0); u.spine.rotation.set(c.sx, c.sy, c.sz); u.head.rotation.set(c.hx, c.hy, c.hz);
  const [A0, A1] = u.arms, [L0, L1] = u.legs;
  A0.sh.rotation.set(c.a0x, 0, c.a0z); A0.elbow.rotation.set(c.e0x, 0, c.e0z); A1.sh.rotation.set(c.a1x, 0, c.a1z); A1.elbow.rotation.set(c.e1x, 0, c.e1z);
  A0.cup.visible = A1.cup.visible = false;
  L0.hip.rotation.order = L1.hip.rotation.order = 'YXZ'; L0.hip.rotation.set(c.l0h, 0, c.lz0); L0.knee.rotation.x = c.l0k; L1.hip.rotation.set(c.l1h, 0, c.lz1); L1.knee.rotation.x = c.l1k;
  if (u.pony) u.pony.rotation.set(c.ponyX, 0, c.ponyZ);
}

function updateEject(dt) {
  const E = DRV.eject; E.t += dt;
  // the empty cart rolls to a stop where it crashed
  cart.v *= Math.exp(-dt * 2.2); cart.pos.addScaledVector(cartFwd(), cart.v * dt); cart.pos.y = heightAt(cart.pos.x, cart.pos.z);
  cart.group.position.copy(cart.pos); cart.group.rotation.set(lerp(cart.group.rotation.x, 0, dt * 4), cart.h, lerp(cart.group.rotation.z, 0, dt * 4)); cart.wheels.forEach(w => w.rotation.x += cart.v * dt / .3);
  $('dSpeed').textContent = Math.round(Math.abs(cart.v) * 2.045); $('dAir').textContent = '–';
  for (const b of E.bodies) { if (b.state !== 'up') ejStep(b, dt); }
  const pl = E.pl, px = E.pax;
  // ---- phases ----
  const allDown = E.bodies.every(b => b.state === 'down' || b.state === 'up');
  if (E.phase === 'fly' && (allDown || E.t > 5)) { E.phase = 'down'; E.allDownT = E.t; E.said = 0; for (const b of E.bodies) if (b.state !== 'down') { b.state = 'down'; b.downT = E.t; b.v.set(0, 0, 0); b.w.set(0, 0, 0); b.lieFrom = b.q.clone(); b.lieK = 0; if (b.landT < 0) b.landT = E.t; } }
  const td = E.t - E.allDownT;
  if (E.phase === 'down') {
    if (E.said === 0 && td > .7) { E.said = 1; say(pick(EJ_LINES[px.who === 'paul' ? 'paul' : 'daisy']), 2.6, true); if (!DMG.on) tone(220, .25, 'sine', .12, 150); }
    if (td > 3.4) { E.phase = 'getup'; E.upT = E.t; for (const b of E.bodies) { b.upFrom = b.q.clone(); b.upP = b.p.clone(); } }
  } else if (E.phase === 'getup') {
    const tu = E.t - E.upT, k0 = clamp(tu / 1.6, 0, 1), k = k0 * k0 * (3 - 2 * k0);
    if (E.said === 1 && tu > .9) { E.said = 2; say(pick(EJ_LINES.up), 2.4); }
    for (const b of E.bodies) {
      if (!b.fig) continue;
      const yaw = Math.atan2(b.v.x || Math.sin(b.lieYaw), b.v.z || Math.cos(b.lieYaw)); _ejQ.setFromAxisAngle(_ejUp, b.lieYaw + .0 * yaw);
      b.q.copy(b.upFrom).slerp(_ejQ, k); const gy = heightAt(b.upP.x, b.upP.z); b.p.set(b.upP.x, lerp(b.upP.y, gy + EJ_CENTER * b.scl, k), b.upP.z);
    }
    if (tu > 2.4) { E.phase = 'fade'; E.fadeT = E.t; $('fade').style.opacity = 1; }
  } else if (E.phase === 'fade') {
    if (E.t - E.fadeT > .5) { ejectRecover(); return; }
  }
  if (E.t > 22) { ejectRecover(); return; } // safety: never stay stuck
  // ---- figures ----
  for (const b of E.bodies) {
    if (!b.fig) continue;
    ejPlaceFig(b);
    if (E.phase === 'getup' && E.t - E.upT > .8) poseGirl(b.fig, 'stand', E.t, { lean: .3 }); else if (E.phase === 'getup' || E.phase === 'fade') { if (E.phase === 'fade') poseGirl(b.fig, 'stand', E.t, { lean: .1 }); else ejPose(b, E.t); } else ejPose(b, E.t);
  }
  // ---- camera: the player's own tumble, then lying in the grass, then up ----
  const V = E.view, gy = heightAt(pl.p.x, pl.p.z);
  if (E.phase === 'fly' && pl.state === 'fly') {
    cam.pos.copy(pl.p); V.yaw += V.wy * dt * 1.4; V.pitch = Math.sin(E.t * 2.6) * 1.0; V.roll += pl.w.z * dt * .5 + 2.2 * dt * Math.sign(V.wy);
    cam.yaw = V.yaw; cam.pitch = V.pitch; cam.roll = V.roll;
  } else {
    const look = px.fig ? _ejA.copy(px.p) : _ejA.copy(cart.pos); const dx = look.x - pl.p.x, dz = look.z - pl.p.z, ty = yawTo(dx, dz), tp = clamp(Math.atan2(look.y - pl.p.y, Math.hypot(dx, dz)), -.3, .5);
    if (E.phase === 'getup' || E.phase === 'fade') {
      const tu = Math.max(0, E.t - (E.upT || E.t)), k = clamp(tu / 1.4, 0, 1);
      cam.pos.set(pl.p.x, lerp(gy + .3, gy + 1.7, k), pl.p.z); cam.roll = lerp(cam.roll, 0, dt * 4); cam.pitch = lerp(cam.pitch, -.05, dt * 3);
    } else { cam.pos.set(pl.p.x, pl.p.y + .1, pl.p.z); cam.roll = lerp(cam.roll % (Math.PI * 2), pl.lieSign * 1.0, dt * 3); cam.pitch = lerp(cam.pitch, tp + .12, dt * 2.5); }
    cam.yaw = lerpAngle(cam.yaw, ty, dt * 2.2); V.yaw = cam.yaw; V.roll = cam.roll;
  }
  if (camShake > 0) { cam.pos.y += (Math.random() - .5) * camShake * .4; cam.pos.x += (Math.random() - .5) * camShake * .3; camShake = Math.max(0, camShake - dt * 1.6); }
}

function ejectRestore(placeCart) { // everyone back in their seats (also used when leaving Free Drive mid-crash)
  const E = DRV.eject; if (!E) return;
  if (placeCart) {
    const pl = E.pl; let np = new V3(pl.p.x, 0, pl.p.z); const s = surfAt(np.x, np.z);
    if (s === 'water' || s === 'ob' || waterLevelAt(np.x, np.z) !== null) np.copy(E.crashPos);
    for (let i = 0; i < 4; i++) for (const t of trees) { const dx = np.x - t.x, dz = np.z - t.z, d = Math.hypot(dx, dz), min = t.tr + 1.6; if (d < min) { np.x = t.x + (dx / (d || 1)) * min; np.z = t.z + (dz / (d || 1)) * min; } }
    cart.pos.set(np.x, heightAt(np.x, np.z), np.z); cart.h = E.crashH; cart.v = 0; cart.vy = 0; cart.stall = 0; DRV.air = 0; DRV.pitch = 0; DRV.roll = 0;
    cart.group.position.copy(cart.pos); cart.group.rotation.set(0, cart.h, 0);
  }
  for (const b of E.bodies) {
    const f = b.fig; if (!f) continue;
    f.quaternion.identity(); f.rotation.set(0, 0, 0);
    if (f === cart.girl) { seatGirl(); f.position.set(seatX(-1), 0, -.12); } else { cart.group.add(f); f.position.set(seatX(-1), 0, -.12); f.rotation.set(0, 0, 0); }
    f.userData.cur = null; f.userData.lastT = 0;
  }
  DRV.eject = null; DRV.ejectCd = 4;
}
function ejectRecover() {
  ejectRestore(true);
  cam.roll = 0; cam.pitch = -.15; const back = new V3(-Math.sin(cart.h), 0, -Math.cos(cart.h)); cam.pos.copy(cart.pos).addScaledVector(back, 7.5); cam.pos.y = cart.pos.y + 3.2; cam.yaw = cart.h + Math.PI;
  $('fade').style.opacity = 0; DRV.talkT = 6; bubble.until = 0; showMsg('Back on the road', 'Everyone is in one piece. Mostly.', 2);
}
