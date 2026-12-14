'use strict';
// Encounters with Daisy between shots: cart visits, chases and steals.

/* ---------------- Encounters with Daisy ---------------- */
function inBounds(p) { p.x = clamp(p.x, H.ob.minX + 4, H.ob.maxX - 4); p.z = clamp(p.z, H.ob.minZ + 4, H.ob.maxZ - 4); return p; }
function startEncounter(type, line) {
  const f = fwdOf(cam.yaw), r = rightOf(cam.yaw), side = Math.random() < .5 ? 1 : -1;
  const dry = p => { const s = surfAt(p.x, p.z); return s !== 'water' && s !== 'ob'; };
  let base = cam.pos.clone().setY(0);
  // the camera follows the ball in flight, so after a splash it can hang over the water: the player and Daisy start from the dry penalty drop (or the shot's start) instead
  if (type === 'bad' && !dry(base)) base = (dry(G.ball) ? G.ball : G.shotFrom).clone().setY(0);
  // Where she starts: the chase comes from far across the fairway (48 yd, as before); a drink order or a visit after a good shot starts only about 16 yd out, just past the edge of the view, so she
  // still drives up but it takes 2-3 s. Never on a green or tee box (daisyBad), the water or out of bounds. For those two the stop beside you is worked out first (at the nearest edge off a green or
  // tee box when you stand on one) and she comes in on a straight line to it that crosses none of those surfaces.
  const near = type !== 'bad', side0 = near ? 15 : 48, fwd0 = near ? 6 : 10, ok = p => !daisyBad(p.x, p.z) && dry(p);
  const at = (k, sc = 1) => inBounds(base.clone().addScaledVector(r, k * side0 * sc).addScaledVector(f, fwd0 * sc));
  let spawn = null, nearStop = null;
  if (near) {
    nearStop = inBounds(base.clone().addScaledVector(r, side * 4.5).addScaledVector(f, 3));
    if (surfAt(nearStop.x, nearStop.z) === 'water') nearStop = inBounds(base.clone().addScaledVector(f, -6));
    nearStop = inBounds(daisyOff(nearStop, null, 2.5)); // standing on the green or the tee (or by its edge): she parks at the nearest open spot off it
    const farStop = d2(nearStop, base) > 12, cen = farStop ? nearStop : base, dist = farStop ? 12 : 16; // (standing deep on a big green: her stop is a long way off, so she starts just beyond it instead of crossing the green)
    const a0 = Math.atan2(nearStop.x - base.x, nearStop.z - base.z), clear = (c) => { for (let k = 1; k <= 10; k++) { const x = c.x + (nearStop.x - c.x) * k / 10, z = c.z + (nearStop.z - c.z) * k / 10; if (daisyBad(x, z)) return false; } return true; };
    for (const rot of [0, .35, -.35, .7, -.7, 1.1, -1.1]) { const a = a0 + rot, c = inBounds(new V3(cen.x + Math.sin(a) * dist, 0, cen.z + Math.cos(a) * dist)); if (ok(c) && clear(c)) { spawn = c; break; } }
  }
  if (!spawn) {
    spawn = at(side);
    for (const k of [-side, side, -side * .6, side * .6, -side * .3, side * .3]) { if (ok(spawn)) break; spawn = at(k); }
    for (const sc of [.7, 1.3, .5]) { if (ok(spawn)) break; for (const k of [side, -side]) { const c = at(k, sc); if (ok(c)) { spawn = c; break; } } }
    for (let d = near ? 14 : 40; !ok(spawn) && d > 6; d -= near ? 3 : 8) spawn = inBounds(base.clone().addScaledVector(f, -d)); // still wet or on a green: back along the line of play
    if (!ok(spawn)) spawn = daisyOff(spawn, base);
  }
  seatGirl(); cart.pos.copy(spawn); cart.h = Math.atan2(base.x - spawn.x, base.z - spawn.z); cart.v = 0; cart.stall = 0;
  cart.group.visible = true; cart.active = true;
  const sideS = Math.sign((spawn.x - base.x) * r.x + (spawn.z - base.z) * r.z) || side;
  let stop = nearStop || inBounds(base.clone().addScaledVector(r, sideS * 22).addScaledVector(f, 8));
  if (!nearStop && surfAt(stop.x, stop.z) === 'water') stop = inBounds(base.clone().addScaledVector(f, -20));
  if (daisyBad(stop.x, stop.z)) stop = inBounds(daisyOff(stop, spawn));
  cart.target.copy(stop); cart.vmax = 10;
  G.enc = { type, phase: 'arrive', t: 0, line, stop, hide: 0, taunt: 4, lastKnown: new V3(), sees: true, searchA: 0 };
  if (type !== 'bad') { G.state = 'cart'; }
  else {
    G.state = 'chase'; player.pos.copy(base); player.yaw = cam.yaw; player.staminaMax = G.perks.sprint ? 5 : 2.5; player.stamina = player.staminaMax; if (G.perks.sprint) showMsg('Sports drink kicking in!', 'Your sprint lasts twice as long', 2); G.perks.sprint = false;
    G.enc.cfg = dset().chase; G.enc.autoYaw = player.yaw; G.enc.noTurn = 0; G.enc.glowT = 0; G.enc.glowTree = null;
    $('chaseHud').classList.remove('hidden'); $('chaseTitle').textContent = "Uh oh... here comes Daisy";
    $('chaseHelp').innerHTML = G.enc.cfg.glow ? "Run to the glowing tree and keep its trunk between you and Daisy, or steal her cart while it's slow (<kbd>E</kbd>)." : "Hide behind a tree trunk, or steal her cart while it's slow (<kbd>E</kbd>).";
    if (isTouch) $('chaseHelp').textContent = G.enc.cfg.glow ? "Run to the glowing tree and keep its trunk between you and Daisy, or tap STEAL to take her cart while it's slow." : "Hide behind a tree trunk, or tap STEAL to take her cart while it's slow."; $('stealPrompt').textContent = isTouch ? 'Tap STEAL to take the cart!' : 'Press E to steal the cart!'; touchMode('chase');
  }
}
function endEncounter(afterMsg) {
  const leaveTo = cart.pos.clone().addScaledVector(cartFwd(), 80);
  cart.target.copy(inBounds(leaveTo)); cart.vmax = 11; cart.active = 'leaving'; cart.leaveT = 6;
  $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden'); chaseGuideHide();
  const wasOrder = G.enc && G.enc.type === 'order'; G.enc = null; G.fovOverride = 0; void afterMsg; resetMix();
  if (wasOrder) { G.state = 'aim'; G.meter.phase = 0; if (G.savedAim) { G.aimYaw = G.savedAim.yaw; G.club = G.savedAim.club; } touchMode('aim'); return; }
  afterShot();
}
function afterShot() {
  if (G.range) { rangeReset(); return; }
  G.pickUp = !G.holed && G.strokes >= H.par + 6;
  if (G.vsPaul && !G.pdone && paulBegin()) return; // Paul plays his turn first
  afterShot2();
}
function afterShot2() {
  if (G.holed || G.pickUp) {
    if (G.pickUp) showMsg('Pick it up...', `Max ${H.par + 6} strokes on this hole`, 2.5);
    G.state = 'wait'; G.waitT = 2.2; G.afterWait = holeDone; return;
  }
  walkToBall();
}
function walkToBall() {
  const yaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z);
  const to = aimCamFor(G.ball, yaw);
  G.tween = { from: { pos: cam.pos.clone(), yaw: cam.yaw, pitch: cam.pitch, roll: cam.roll }, to, t: 0, dur: Math.min(2.2, .8 + cam.pos.distanceTo(to.pos) / 120) };
  G.state = 'walk'; G.aimYaw = yaw; touchMode('none');
}

function updateGoodEncounter(dt) {
  const e = G.enc; e.t += dt; const head = playerEye();
  if (e.phase.startsWith('rd_')) { updateRide(dt); return; }
  if (e.phase === 'arrive') {
    cartDrive(dt, { arrive: true }); girlHeadLookAt(head); poseGirl(cart.girl, 'sit', e.t);
    if (e.skip) { e.skip = false; cart.pos.set(e.stop.x, heightAt(e.stop.x, e.stop.z), e.stop.z); cart.v = 0; } // a tap while she drives up: she is already here
    if (d2(cart.pos, e.stop) < 1 || e.t > 9) { e.phase = e.type === 'order' ? 'menu' : 'talk'; e.t = 0; say(e.line, e.type === 'order' ? 60 : 3.4); sfx.horn(); if (e.type === 'order') showDrinkMenu(); }
  } else if (e.phase === 'menu') {
    cart.v = 0; cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos); girlHeadLookAt(head); poseGirl(cart.girl, 'drive', e.t);
  } else if (e.phase === 'mix') { // Daisy makes it at the back of the cart
    cart.v = 0; cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos); girlHeadLookAt(head);
    updateMix(dt);
  } else if (e.phase === 'serve') {
    cart.v = 0; cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos); girlHeadLookAt(head);
    if (e.foot === undefined) e.foot = serveBegin(e.rideBack ? null : cam.pos.clone()); if (e.foot) e.skip = false; // riding along, you sit in the passenger seat: she walks round to your window // a made drink goes to you on foot, see serveBegin in drinks.js
    if (e.foot) { if (!serveUpdate(dt, e.skip) && !cigarOfferGate(e)) { if (e.rideBack) resumeRide(); else endEncounter(); } }
    else {
    poseGirl(cart.girl, e.t < 2.2 ? 'serve' : 'wave', e.t);
    if (e.t >= 2.2 && MIX.holding) clearMix(); // handed over
    if (e.t > 3.2) { poseGirl(cart.girl, 'sit', 0); if (!cigarOfferGate(e)) { if (e.rideBack) resumeRide(); else endEncounter(); } }
    }
  } else if (e.phase === 'talk') {
    cart.v = 0; cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos); girlHeadLookAt(head); poseGirl(cart.girl, 'wave', e.t);
    if (e.t > 3.4 || e.skip) { poseGirl(cart.girl, 'sit', 0); if (!startRide()) endEncounter(); }
  }
  if (e.phase === 'mix' && (MIX.props.cup.visible || MIX.props.cigar.visible)) { // keep her hands and the drink in view
    const hp = new V3(); cart.girl.userData.head.getWorldPosition(hp);
    const prop = MIX.props.cup.visible ? MIX.props.cup : MIX.props.cigar, pp = new V3(); prop.getWorldPosition(pp);
    // step round to where she faces: beside the cart, looking at her hands and the station
    const f = MIX.stand ? new V3(.5, 0, -.87) : mixFacing().addScaledVector(mixSide(MIX.front), .55).normalize(), // standing at the back: from behind her and a little to the side
       want = cart.girl.position.clone().addScaledVector(f, 2.6).add(new V3(0, 1.75, 0)).applyAxisAngle(_ikY, cart.h).add(cart.pos); // eye height, not looking down on her from above
    want.y = Math.max(want.y, heightAt(want.x, want.z) + 1.6); cam.pos.lerp(want, Math.min(1, dt * 1.4));
    lookAtSmooth(pp.lerp(hp, .3), dt, 2.6);
  } else if (e.rideBack && e.phase === 'menu') { cam.pos.copy(rideSeatCam()); cam.yaw = cart.h + Math.PI; cam.pitch = -.08; cam.roll = 0; } // ordering from the passenger seat
  else if (e.rideBack && SERVE.on) { cam.pos.copy(rideSeatCam()); lookAtSmooth(cart.girl.position.clone().add(new V3(0, 1.3, 0)), dt, 3); } // riding along: she walks up to your window
  else if (e.foot && SERVE.on) { G.fovOverride = 0; cam.pos.y = lerp(cam.pos.y, heightAt(cam.pos.x, cam.pos.z) + 1.7, Math.min(1, dt * 3)); lookAtSmooth(cart.girl.position.clone().add(new V3(0, DAISY_H * .88, 0)), dt, 2.5); } // you stand to take it: eye level, looking at her face (it used to stay at the mix camera's height and look down on her)
  else if (e.phase === 'talk' || e.phase === 'serve' || e.phase === 'menu') lookAtDaisy(dt);
  else { G.fovOverride = 0; lookAtSmooth(cart.pos.clone().add(new V3(0, 1.5, 0)), dt, 2.5); }
}
/* ---------------- Look at Daisy when she talks to you: ease the camera to her upper body, hold, and let go if you move it yourself ---------------- */
function daisyHeadPos() { const hp = new V3(); cart.girl.userData.head.getWorldPosition(hp); return hp; }
addEventListener('pointermove', ev => { const e = G.enc; if (e && ev.buttons && Math.abs(ev.movementX) + Math.abs(ev.movementY) > 2) e.lookFree = true; });
function lookFreed(e) { // any drag, joystick or arrow-key look cancels the pull for the rest of this phase
  if (e._lp !== e.phase) { e._lp = e.phase; e.lookFree = false; }
  if (Math.abs(joy.x) + Math.abs(joy.y) > .15 || keys.ArrowLeft || keys.ArrowRight) e.lookFree = true;
  return !!e.lookFree;
}
function lookAtDaisy(dt) {
  const e = G.enc; if (!e || lookFreed(e)) { G.fovOverride = 0; return; }
  const hp = daisyHeadPos(); hp.y -= .3; // aim a little below the face so her upper body is framed
  lookAtSmooth(hp, dt, 5); G.fovOverride = 42;
}

/* ---------------- Ride with Daisy: after a good shot she drives you to your ball from the passenger seat ---------------- */
const RIDE_CHAT = ['Nice day for a ride, huh?', 'Hold on, here we go!', "I know a shortcut. Okay, I don't.", 'Beep beep! Coming through!', "You're doing great, hon."];
const rideSeatCam = () => new V3(seatX(-1), 1.55, -.05).applyEuler(cart.group.rotation).add(cart.pos);
function startRide() { // from the end of her congratulation: returns false when the ball is a short walk away, on the green, or the round is ending
  const e = G.enc;
  if (e.type !== 'good' || G.range || G.holed || G.pickUp || (G.sim && G.sim.putt) || autoClub() === PUTTER || G.pturn) return false;
  if (d2(cart.pos, G.ball) < 25) return false;
  e.skip = false; e.rdSkip = false; e.rideBack = false; e.ride = huRideSpot(); e.camFrom = cam.pos.clone(); e.t = 0;
  if (!e.ride) { e.phase = 'rd_fade'; $('fade').style.opacity = 1; return true; } // too far or the way is blocked: fade over to the ball
  e.phase = 'rd_board'; say(pick(HELP_LINES.hop), 2.4); return true;
}
function resumeRide() { // after a drink ordered on the way
  const e = G.enc; e.rideBack = false; e.type = 'good'; cart.stall = 0;
  e.phase = e.rdPhase === 'rd_arrive' ? 'rd_arrive' : 'rd_board'; e.t = 0; e.camFrom = cam.pos.clone(); cart.vmax = 10;
}
function rideOrder() { // the drink button or O while riding: park, open the menu, then carry on
  const e = G.enc; e.rideBack = true; e.rdPhase = e.phase; e.type = 'order'; e.phase = 'menu'; e.t = 0; cart.target.copy(cart.pos);
  say(pick(['What can I get you, hon?', 'Thirsty? Let me pull over.']), 60); showDrinkMenu();
}
const rideActive = () => G.state === 'cart' && G.enc && G.enc.type === 'good' && /^rd_(board|ride|arrive)$/.test(G.enc.phase);
function rideHudUpdate() { if (rideActive() && !G.drinksMenu) $('drinkBtn').classList.remove('hidden'); }
function updateRide(dt) {
  const e = G.enc, g = cart.girl;
  if (e.phase !== 'rd_fade' && (e.skip || e.rdSkip)) { e.skip = e.rdSkip = false; e.phase = 'rd_fade'; e.t = 0; $('fade').style.opacity = 1; }
  if (e.phase === 'rd_board') { // you slide into the passenger seat
    const k = huEase(clamp(e.t / 1, 0, 1)); cart.v = 0; cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos); poseGirl(g, 'sit', e.t);
    cam.pos.lerpVectors(e.camFrom, rideSeatCam(), k); cam.yaw = lerpAngle(cam.yaw, cart.h + Math.PI, dt * 4); cam.pitch = lerp(cam.pitch, -.06, dt * 4); cam.roll = 0;
    if (e.t > 1) { e.phase = 'rd_ride'; e.t = 0; cart.stall = 0; cart.target.copy(e.ride); cart.vmax = clamp(d2(cart.pos, e.ride) / 5, 8, 16); e.still = 0; e.chat = 2; }
  } else if (e.phase === 'rd_ride' || e.phase === 'rd_arrive') {
    cartDrive(dt, { arrive: true, onBonk: () => { cart.stall = 1; sfx.bonk(); } });
    girlHeadLookAt(cart.pos.clone().addScaledVector(cartFwd(), 10).setY(cart.pos.y + 1.4)); poseGirl(g, 'drive', e.t);
    cam.pos.copy(rideSeatCam()); cam.yaw = cart.h + Math.PI; cam.pitch = -.08; cam.roll = 0;
    if (e.phase === 'rd_ride') {
      const dist = d2(cart.pos, e.ride); e.still = Math.abs(cart.v) < .4 ? e.still + dt : 0;
      e.chat -= dt; if (e.chat < 0) { e.chat = 4.5; say(pick(RIDE_CHAT), 2.4); }
      if (dist < 1.4 && Math.abs(cart.v) < 2) { e.phase = 'rd_arrive'; e.t = 0; cart.target.copy(cart.pos); say(pick(HELP_LINES.arrive), 3); }
      else if (e.t > 20 || e.still > 4) { e.phase = 'rd_fade'; e.t = 0; $('fade').style.opacity = 1; }
    } else if (e.t > 1.4) { poseGirl(g, 'sit', 0); endEncounter(); } // you hop out and walk up to your ball
  } else if (e.phase === 'rd_fade') {
    cart.v *= Math.pow(.05, dt); cartDrive(dt); cam.roll = 0;
    if (e.t > .45) {
      poseGirl(g, 'sit', 0); endEncounter();
      if (G.state === 'walk' && G.tween) { Object.assign(cam, { pos: G.tween.to.pos.clone(), yaw: G.tween.to.yaw, pitch: G.tween.to.pitch, roll: 0 }); G.tween.t = G.tween.dur; }
      $('fade').style.opacity = 0;
    }
  }
}
addEventListener('keydown', e => { // Space, Enter or Esc skips the ride (capture phase, ahead of the general key handler)
  if (!rideActive() || e.repeat || !['Space', 'Enter', 'Escape'].includes(e.code) || G.drinksMenu) return;
  e.preventDefault(); e.stopPropagation(); G.enc.rdSkip = true;
}, true);
addEventListener('pointerup', e => { if (rideActive() && !G.drinksMenu && e.target === renderer.domElement) G.enc.rdSkip = true; });

function playerEye() { return G.state === 'chase' ? player.pos.clone().setY(heightAt(player.pos.x, player.pos.z) + 1.75) : cam.pos.clone(); }

function losBlocked(a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
  for (const t of [...trees, ...H.farTrees]) {
    const u = ((t.x - a.x) * dx + (t.z - a.z) * dz) / L2; if (u <= 0 || u >= 1) continue;
    if (Math.hypot(a.x + dx * u - t.x, a.z + dz * u - t.z) < t.tr + .6) return t;
  }
  return null;
}

function movePlayer(dt, driving) {
  const k = keys;
  const turn = (k.ArrowLeft ? 1 : 0) - (k.ArrowRight ? 1 : 0);
  player.yaw += turn * 2.4 * dt;
  const fw = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - joy.y;
  const st = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + joy.x;
  if (driving) { // you're driving her cart
    cart.h = wrap(cart.h + (-st) * 1.9 * dt * Math.sign(cart.v || 1));
    cart.v += clamp((fw > 0 ? 13 : fw < 0 ? -5 : 0) - cart.v, -12 * dt, 7 * dt);
    cart.pos.addScaledVector(cartFwd(), cart.v * dt); inBounds(cart.pos);
    for (const t of trees) { const dx = cart.pos.x - t.x, dz = cart.pos.z - t.z, d = Math.hypot(dx, dz), min = t.tr + 1.1; if (d < min && !t.boxed) { cart.pos.x = t.x + dx / d * min; cart.pos.z = t.z + dz / d * min; if (Math.abs(cart.v) > 5) sfx.bonk(); cart.v *= .3; } }
    { const sh = solidCart(); if (sh && sh.into > 5) sfx.bonk(); } // fixed structures (solid.js)
    placeCart(); cart.wheels.forEach(w => w.rotation.x += cart.v * dt / .3);
    const seat = cart.pos.clone().add(new V3(.33, 0, -.12).applyAxisAngle(new V3(0, 1, 0), cart.h));
    player.pos.copy(seat);
    return;
  }
  const sprint = (k.ShiftLeft || k.ShiftRight) && player.stamina > 0 && fw > 0;
  const speed = (sprint ? 10 : 6.5) * dmgLimpK();
  if (sprint) player.stamina = Math.max(0, player.stamina - dt); else player.stamina = Math.min(player.staminaMax || 2.5, player.stamina + dt * .45);
  const f = fwdOf(player.yaw), r = rightOf(player.yaw);
  const mv = new V3().addScaledVector(f, fw).addScaledVector(r, st); if (mv.lengthSq() > 1) mv.normalize();
  const prevP = player.pos.clone(); player.pos.addScaledVector(mv, speed * dt); inBounds(player.pos);
  if (surfAt(player.pos.x, player.pos.z) === 'water') player.pos.copy(prevP);
  for (const t of trees) { const dx = player.pos.x - t.x, dz = player.pos.z - t.z, d = Math.hypot(dx, dz), min = t.tr + .45; if (d < min) { player.pos.x = t.x + dx / d * min; player.pos.z = t.z + dz / d * min; } }
  player.bob = (player.bob || 0) + mv.length() * speed * dt;
}

const CHASE_FOV = { arrive: 46, hunt: 52 }; // normal field of view is 62: a tighter lens frames Daisy and her cart bigger in both Classic and Family
function updateChase(dt) {
  dmgTick(dt);
  const e = G.enc;
  if (e.phase === 'hunt') { // slow motion as the cart bears down on you
    const dx = player.pos.x - cart.pos.x, dz = player.pos.z - cart.pos.z, d = Math.hypot(dx, dz) || 1, cf = cartFwd();
    const slow = d < 4.8 && cart.v > 5 && (cf.x * dx + cf.z * dz) / d > .85 && !e.noSlow;
    if (slow && !e.slow) { tone(200, .7, 'triangle', .16, -130); noise(.5, .08, 900); }
    e.slow = slow; G.fovOverride = slow ? 46 : CHASE_FOV.hunt; if (slow) dt *= .3;
  } else if (e.slow) { e.slow = false; G.fovOverride = 0; }
  else if (e.phase === 'arrive' || e.phase === 'warn') G.fovOverride = CHASE_FOV.arrive; // zoom in so Daisy isn't a dot at the far side of the fairway
  else if (e.phase === 'steal') G.fovOverride = 0;
  e.t += dt;
  if (e.hu) { updateHelpUp(dt); return; }
  const driving = e.phase === 'steal';
  if (e.phase !== 'splat' && e.phase !== 'done') movePlayer(dt, driving);
  const eye = playerEye();
  if (e.phase === 'arrive') {
    cartDrive(dt, { arrive: true }); girlHeadLookAt(eye); poseGirl(cart.girl, 'sit', e.t);
    if (d2(cart.pos, e.stop) < 1.2 || e.t > 8) { e.phase = 'warn'; e.t = 0; say(e.line, Math.min(3.2, e.cfg.warn), true); }
  } else if (e.phase === 'warn') {
    cart.v = 0; girlHeadLookAt(eye); poseGirl(cart.girl, 'shake', e.t); cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos);
    $('chaseTitle').textContent = 'RUN!';
    if (e.t > e.cfg.warn) { e.phase = 'hunt'; e.t = 0; sfx.horn(); e.lastKnown.copy(player.pos); }
  } else if (e.phase === 'hunt') {
    const blocker = losBlocked(cart.pos, player.pos);
    const dist = d2(cart.pos, player.pos);
    const sees = !blocker || dist < e.cfg.see;
    if (sees) {
      const c = e.cfg; e.lastKnown.copy(player.pos); cart.target.copy(huntTarget(player.pos));
      cart.vmax = c.slowR && dist < c.slowR ? lerp(c.slowV, c.speed, clamp((dist - 2) / (c.slowR - 2), 0, 1)) : c.speed; // she eases off as she closes in: a window to grab the cart
      if (!e.sees) say(pick(LINES.chase), 1.8, true);
    } else {
      if (e.sees) say(pick(LINES.lost), 2, true);
      cart.vmax = e.cfg.lost;
      if (d2(cart.pos, e.lastKnown) < 3) { e.searchA += dt; cart.target.set(e.lastKnown.x + Math.cos(e.searchA) * 9, 0, e.lastKnown.z + Math.sin(e.searchA) * 9); }
      else cart.target.copy(e.lastKnown);
    }
    e.sees = sees;
    const nearTree = trees.some(t => !t.solid && Math.hypot(t.x - player.pos.x, t.z - player.pos.z) < e.cfg.tree);
    if (!sees && nearTree) e.hide += dt * e.cfg.fill; else e.hide = Math.max(0, e.hide - dt * 1.2);
    $('chaseTitle').textContent = sees ? 'RUN!' : (nearTree ? 'Stay hidden...' : 'Find cover!');
    e.taunt -= dt; if (e.taunt < 0 && sees) { e.taunt = 3.5 + Math.random() * 2; say(pick(LINES.chase), 1.8, true); if (Math.random() < .5) sfx.horn(); }
    cartDrive(dt, { onBonk: () => { cart.stall = 1.8; sfx.bonk(); say(pick(LINES.bonk), 1.8, true); } });
    huntUnstick(e, dt);
    girlHeadLookAt(eye); poseGirl(cart.girl, 'sit', e.t);
    const canSteal = dist < e.cfg.steal && Math.abs(cart.v) < e.cfg.stealV;
    $('stealPrompt').classList.toggle('hidden', !canSteal);
    $('tSteal').classList.toggle('on', canSteal);
    $('stealWhy').textContent = canSteal ? '' : dist >= e.cfg.steal ? 'Get closer' : 'Her cart is too fast'; // why STEAL is faded (phones)
    if (canSteal && keys.KeyE) startSteal();
    else if (dist < 1.6 && Math.abs(cart.v) > 3.2) runOver();
    else if (e.hide >= 2.6) { // escaped by hiding
      say(pick(LINES.hid), 2.5); showMsg('You escaped! 🌳', 'She lost you behind the tree. No penalty.', 3); sfx.cheer(); if (typeof progEvent === 'function') progEvent('escape'); endChase();
    }
  } else if (e.phase === 'steal') {
    e.t2 -= dt; const g = cart.girl;
    const toCart = cart.pos.clone().sub(g.position).setY(0); const dd = toCart.length();
    if (dd > 1.5) g.position.addScaledVector(toCart.normalize(), 5.4 * dt);
    g.position.y = heightAt(g.position.x, g.position.z);
    g.rotation.y = Math.atan2(toCart.x, toCart.z); poseGirl(g, 'run', e.t);
    e.taunt -= dt; if (e.taunt < 0) { e.taunt = 2.4; say(pick(LINES.steal), 2, true); }
    $('chaseTitle').textContent = `Joyride! ${Math.max(0, e.t2).toFixed(1)}s`;
    if (e.t2 <= 0) {
      showMsg('Grand Theft Golf Cart! 🛺', 'You got away clean. No penalty.', 3); sfx.cheer();
      // park the cart, give it back
      cart.v = 0; seatGirl(); placeCart(); endChase(); // she catches up and climbs back in
    }
  } else if (e.phase === 'splat') {
    updateSplat(dt); return;
  }
  // first-person camera on foot or in the cart
  const bob = driving ? 0 : calmLift(Math.sin((player.bob || 0) * 1.6) * .05);
  cam.pos.set(player.pos.x, heightAt(player.pos.x, player.pos.z) + (driving ? 1.6 : 1.75) + bob, player.pos.z);
  if (driving) { player.yaw = lerpAngle(player.yaw, cart.h + Math.PI, dt * 5); }
  cam.yaw = player.yaw; cam.roll = 0;
  if (e.phase === 'arrive' || e.phase === 'warn') chaseTurnToDaisy(dt); // the cart is off to one side: swing round to show her
}
/* Water between two points (the cart can't cross it: cartDrive pushes it back, so a hunt across an inlet used to stall for ever). */
function waterBetween(a, b) {
  const L = d2(a, b), n = Math.max(1, Math.ceil(L / 2));
  for (let k = 1; k < n; k++) { const s = surfAt(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n); if (s === 'water') return true; }
  return false;
}
/* Where Daisy should drive to reach `goal`: straight at it, or, if water is in the way, through the hole's land route (The Leap's path round the inlet). */
function huntTarget(goal) {
  if (!waterBetween(cart.pos, goal)) return goal;
  let best = null, bd = 1e9;
  for (const [x, z] of H.route || []) {
    const w = new V3(x, 0, z); if (d2(w, cart.pos) < 6 || waterBetween(cart.pos, w)) continue;
    const c = d2(w, cart.pos) + d2(w, goal) * (waterBetween(w, goal) ? 1.6 : 1); if (c < bd) { bd = c; best = w; }
  }
  return best || goal;
}
/* Safety net for a hunt that makes no progress (stuck behind water, a cliff edge or a tree): after a few seconds, put her on dry land close to you and let her drive in. */
function huntUnstick(e, dt) {
  const dist = d2(cart.pos, player.pos);
  if (e.bestD === undefined || dist < e.bestD - 1.5) { e.bestD = dist; e.noProg = 0; return; }
  e.noProg = (e.noProg || 0) + dt; if (e.noProg < 4 || dist < 8) return;
  for (let r = 14; r <= 26; r += 4) for (let k = 0; k < 16; k++) {
    const a = player.yaw + Math.PI + k * .39 * (k % 2 ? 1 : -1), p = new V3(player.pos.x + Math.sin(a) * r, 0, player.pos.z + Math.cos(a) * r), s = surfAt(p.x, p.z);
    if (s === 'water' || s === 'ob' || waterBetween(p, player.pos) || trees.some(t => Math.hypot(t.x - p.x, t.z - p.z) < t.tr + 3)) continue;
    cart.pos.set(p.x, heightAt(p.x, p.z), p.z); cart.h = Math.atan2(player.pos.x - p.x, player.pos.z - p.z); cart.v = 0; cart.stall = 0; placeCart();
    e.bestD = d2(cart.pos, player.pos); e.noProg = 0; return;
  }
  e.noProg = 0;
}
/* ---------------- Chase guidance: turn toward Daisy, an edge arrow while she is off-screen, a glowing hiding tree on Easy ---------------- */
function chaseTurnToDaisy(dt) {
  const e = G.enc; dt = calmRate(dt); // reduce motion: the swing round to show her is slower
  if (Math.abs(wrap(player.yaw - e.autoYaw)) > .004 || keys.ArrowLeft || keys.ArrowRight) e.noTurn = .8; // you are steering yourself: don't fight it
  e.noTurn = Math.max(0, e.noTurn - dt);
  if (e.noTurn <= 0 && e.t > .25) {
    const want = yawTo(cart.pos.x - player.pos.x, cart.pos.z - player.pos.z), off = wrap(want - player.yaw);
    if (Math.abs(off) > .22) { // ease in and out; stop once she is nearly centred
      const k = 1 - Math.exp(-dt * 3.2); player.yaw += clamp(off * k, -3 * dt, 3 * dt) + (Math.abs(off) > .6 ? Math.sign(off) * Math.min(Math.abs(off), .5 * dt) : 0);
      cam.pitch = lerp(cam.pitch, -.04, Math.min(1, dt * 3));
    }
  }
  e.autoYaw = player.yaw;
}
let chArrow = null, chGlow = null;
function chaseArrowEl() {
  if (chArrow) return chArrow;
  chArrow = document.createElement('div'); chArrow.setAttribute('aria-hidden', 'true');
  chArrow.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:8;pointer-events:none;display:none';
  chArrow.innerHTML = '<div data-a style="position:absolute;left:-32px;top:-32px;width:64px;height:64px"><svg viewBox="-32 -32 64 64" width="64" height="64" style="filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))"><path d="M28 0 L-14 -22 L-5 0 L-14 22 Z" fill="#ff3b4e" stroke="#fff" stroke-width="3.5" stroke-linejoin="round"/></svg></div>'
    + '<div data-l style="position:absolute;left:-60px;top:-11px;width:120px;text-align:center;font:700 15px/1.1 system-ui,sans-serif;color:#fff;text-shadow:0 2px 4px #000,0 0 6px #000;white-space:nowrap"></div>';
  document.body.appendChild(chArrow); return chArrow;
}
function chaseGlowMesh() {
  if (chGlow) return chGlow;
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, opacity: .3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const cg = new THREE.CylinderGeometry(1, 1, 1, 28, 6, true), cc = [], cp = cg.attributes.position; // a column of light that fades out toward the top
  for (let i = 0; i < cp.count; i++) { const k = Math.pow(1 - (cp.getY(i) + .5), 1.6); cc.push(.35 * k, 1 * k, .5 * k); }
  cg.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3));
  const col = new THREE.Mesh(cg, mat); col.position.y = .5; g.add(col);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.82, 1, 40), new THREE.MeshBasicMaterial({ color: 0xc8ffd2, transparent: true, opacity: .5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = .12; g.add(ring);
  g.userData = { col, ring }; g.visible = false; scene.add(g); chGlow = g; return g;
}
function chaseGuideHide() { if (chArrow) chArrow.style.display = 'none'; if (chGlow) chGlow.visible = false; }
const _cgv = new V3();
function chaseGuideUpdate(dt) { // called each frame once the camera is placed
  const e = G.enc, on = G.state === 'chase' && e && e.cfg && (e.phase === 'arrive' || e.phase === 'warn' || e.phase === 'hunt') && !e.hu;
  if (!on) { chaseGuideHide(); return; }
  // arrow to Daisy while she is off-screen
  const el = chaseArrowEl(); camera.updateMatrixWorld(true);
  _cgv.copy(cart.pos); _cgv.y += 1.4; const v = _cgv.clone().project(camera), onScreen = v.z < 1 && Math.abs(v.x) < .9 && Math.abs(v.y) < .85;
  if (onScreen) el.style.display = 'none';
  else {
    const c = _cgv.clone().applyMatrix4(camera.matrixWorldInverse); let dx = c.x, dy = -c.y; const L = Math.hypot(dx, dy);
    if (L < 1e-3) { dx = 1; dy = 0; } else { dx /= L; dy /= L; }
    if (c.z > 0 && Math.abs(dx) < .15) dx = dx < 0 ? -.15 : .15; // directly behind: pick a side
    const W = innerWidth, Hh = innerHeight, mx = W / 2 - 56, my = Hh / 2 - 96, t = Math.min(mx / Math.max(1e-3, Math.abs(dx)), my / Math.max(1e-3, Math.abs(dy)));
    const px = W / 2 + dx * t, py = Hh / 2 + dy * t, pulse = 1 + Math.sin(performance.now() / 160) * .08;
    el.style.display = 'block'; el.style.left = px + 'px'; el.style.top = py + 'px';
    const a = el.firstChild; a.style.transform = `rotate(${Math.atan2(dy, dx)}rad) scale(${pulse})`;
    const lab = el.lastChild; lab.textContent = 'DAISY · ' + Math.round(d2(cart.pos, player.pos)) + ' yd';
    lab.style.left = (-60 - dx * 62) + 'px'; lab.style.top = (-11 - dy * 50) + 'px';
  }
  // a softly glowing nearest tree (Easy)
  const gm = chaseGlowMesh();
  if (e.cfg.glow && e.phase !== 'steal') {
    e.glowT -= dt;
    if (e.glowT <= 0 || !e.glowTree) {
      e.glowT = .4; let best = null, bd = 1e9;
      for (const t of trees) { if (t.tr < .3 || t.solid) continue; const d = Math.hypot(t.x - player.pos.x, t.z - player.pos.z) - (t === e.glowTree ? 3 : 0); if (d < bd) { bd = d; best = t; } }
      e.glowTree = best;
    }
    const t = e.glowTree;
    if (t) {
      const r = t.tr + 1.1, gy = heightAt(t.x, t.z), pulse = .5 + .5 * Math.sin(performance.now() / 380);
      gm.position.set(t.x, gy, t.z); gm.userData.col.scale.set(r, Math.max(6, t.h * 1.1), r); gm.userData.ring.scale.set(r + 1.6, r + 1.6, 1);
      gm.userData.col.material.opacity = .22 + .2 * pulse; gm.userData.ring.material.opacity = .3 + .35 * pulse; gm.visible = true;
    } else gm.visible = false;
  } else gm.visible = false;
}
function lerpAngle(a, b, t) { return a + wrap(b - a) * clamp(t, 0, 1); }

function startSteal() {
  const e = G.enc; e.phase = 'steal'; e.t2 = 5; e.taunt = 0; sfx.horn();
  $('stealPrompt').classList.add('hidden');
  // Daisy hops out
  const gpos = cart.pos.clone().addScaledVector(rightOf(cart.h + Math.PI), -1.6);
  cart.group.remove(cart.girl); scene.add(cart.girl); cart.girl.position.copy(gpos.setY(heightAt(gpos.x, gpos.z)));
  cart.v = 0; player.yaw = cart.h + Math.PI;
  showMsg('You stole her cart!', 'W to floor it, A/D to steer', 2); $('chaseHelp').textContent = 'W to floor it, A/D to steer. Keep away from her!';
}
/* ---------------- Getting run over: impact, a cartoon knock-back, landing on your back, tweety birds ---------------- */
const KO = { g: 21, vf: 9, vy: 7.2 };
function runOverSfx() { sfx.splat(); tone(70, .35, 'sine', .6, -40); noise(.18, .9, 300); tone(420, .5, 'square', .1, 500, .12); tone(300, .25, 'triangle', .18, 300, .38); }
function koFlash() { if (reduceMotion()) return; const f = $('flash'); f.style.transition = 'opacity .06s'; f.style.background = 'radial-gradient(circle at 50% 50%, #fff 0%, #fff6c8 45%, rgba(255,120,60,.55) 100%)'; f.style.opacity = .9;
  setTimeout(() => { f.style.transition = 'opacity .5s'; f.style.opacity = 0; }, 90); const reset = () => { if (+getComputedStyle(f).opacity > .02) return setTimeout(reset, 300); f.style.background = ''; f.style.transition = ''; }; setTimeout(reset, 800); }
function runOver() {
  const e = G.enc; e.phase = 'splat'; e.sp = 0; e.skipReq = false; e.slow = false; G.fovOverride = 0; cart.stall = 99; dmgRunOver(); runOverSfx(); say(pick(LINES.splat), 2.6); koFlash();
  showMsg('WHAM! 💥', '', 1.1);
  $('stealPrompt').classList.add('hidden'); $('chaseHud').classList.add('hidden'); chaseGuideHide(); touchMode('none');
  // the knock-back path: thrown forward along the cart's heading and a little sideways, landing on your back
  const cf = cartFwd().setY(0).normalize(), cr = new V3(cf.z, 0, -cf.x), p0 = cam.pos.clone(), gy = heightAt(p0.x, p0.z);
  let best = null;
  for (const k of [1, .7, .45, .25]) for (const sd of (Math.random() < .5 ? [1, -1] : [-1, 1])) {
    const fw = KO.vf * k, sw = 2.3 * k * sd, T = (KO.vy + Math.sqrt(KO.vy * KO.vy + 2 * KO.g * Math.max(.5, p0.y - gy - .3))) / KO.g;
    const q = p0.clone().addScaledVector(cf, fw * T / 1).addScaledVector(cr, sw * 1); q.y = 0; const sf = surfAt(q.x, q.z);
    const qb = inBounds(q.clone()); if (Math.abs(qb.x - q.x) > .01 || Math.abs(qb.z - q.z) > .01 || sf === 'water' || sf === 'ob') continue;
    if ([...trees, ...H.farTrees].some(t => Math.hypot(t.x - q.x, t.z - q.z) < t.tr + 1.2)) continue;
    best = { k, sd, T, q, fw, sw }; break; }
  if (!best) { const T = .4; best = { k: 0, sd: 1, T, q: p0.clone().setY(0), fw: 0, sw: 0 }; }
  e.ko = Object.assign(best, { p0, cf, cr, gy, spin: best.sd, pitch0: cam.pitch, yaw0: cam.yaw });
  e.ko.land = best.q.clone(); e.ko.slide = cf.clone().multiplyScalar(.5 * best.k + .01); e.ko.landed = false;
}
const koEase = k => 1 - Math.pow(1 - clamp(k, 0, 1), 2.4);
function koPos(sp) { // eye position along the knock-back path
  const K = e0 => e0, ko = G.enc.ko, T = ko.T;
  if (sp < T) { const u = sp / T; return new V3(ko.p0.x + (ko.land.x - ko.p0.x) * u, ko.p0.y + KO.vy * sp - .5 * KO.g * sp * sp, ko.p0.z + (ko.land.z - ko.p0.z) * u); }
  const t = sp - T, sl = 1 - Math.exp(-t * 5), x = ko.land.x + ko.slide.x * sl, z = ko.land.z + ko.slide.z * sl;
  const hop = t < .5 ? Math.abs(Math.sin(t / .5 * Math.PI)) * .35 * (1 - t / .5) : 0;
  return new V3(x, heightAt(x, z) + .3 + hop, z);
}
function updateSplat(dt) {
  noCups(); const e = G.enc, ko = e.ko; e.sp += dt; e.t2 = 0; cart.v *= Math.pow(.2, dt * .25); cartDrive(dt);
  const sp = e.sp, T = ko.T, after = sp - T;
  const P = koPos(sp); const gnd = heightAt(P.x, P.z); if (P.y < gnd + .3) P.y = gnd + .3;
  // camera orientation: keep looking back at the cart while tumbling, then settle on your back looking at the sky
  const u = clamp(sp / T, 0, 1), tum = koEase(u);
  const rollEnd = ko.spin * (Math.PI * 2 + .35);
  cam.roll = sp < T ? rollEnd * tum : lerp(rollEnd, rollEnd, 1);
  const pitchGoal = sp < T ? lerp(ko.pitch0, 1.25, tum) : lerp(1.25, 1.0, clamp(after / .8, 0, 1));
  cam.pitch = pitchGoal; cam.yaw = lerpAngle(cam.yaw, ko.yaw0 + Math.sin(sp * 3) * .05, Math.min(1, dt * 4));
  // shake: strong on impact, thump on landing
  let sh = shakeK() * (.16 * Math.exp(-sp * 6) + (after > 0 ? .1 * Math.exp(-after * 8) : 0));
  cam.pos.set(P.x + (Math.random() - .5) * sh, P.y + (Math.random() - .5) * sh, P.z + (Math.random() - .5) * sh);
  const fovT = sp < .2 ? lerp(88, 62, sp / .2) : 62; if (Math.abs(camera.fov - fovT) > .05) { camera.fov = fovT; camera.updateProjectionMatrix(); }
  if (after > 0 && !ko.landed) { ko.landed = true; tone(60, .25, 'sine', .5, -25); noise(.14, .6, 250); showMsg('You got run over!', 'You lose your turn (+1 stroke).', 2.6); }
  if (after > 0.35 && after < 0.4 && !ko.sfx2) { ko.sfx2 = true; tone(520, .12, 'sine', .12, 200); tone(660, .12, 'sine', .12, 200, .12); }
  roStars(true, sp - .2);
  if (e.skipReq || after > 1.9) { cam.pos.copy(koPos(T + 1.9)); cam.roll = wrap(cam.roll); player.pos.set(cam.pos.x, 0, cam.pos.z); startHelpUp(); }
}
/* tweety birds and stars circling your head while you lie there */
let roStarEl = null;
function roStars(on, t) {
  if (!roStarEl) { roStarEl = document.createElement('div'); roStarEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:12;overflow:hidden;transition:opacity .3s;opacity:0';
    for (let i = 0; i < 6; i++) { const s = document.createElement('span'); s.textContent = i % 2 ? '🐦' : '⭐'; s.style.cssText = 'position:absolute;font-size:min(7vw,38px);text-shadow:0 2px 4px rgba(0,0,0,.4)'; roStarEl.appendChild(s); } document.body.appendChild(roStarEl); }
  roStarEl.style.opacity = on && t > 0 ? 1 : 0;
  if (on && t > 0) [...roStarEl.children].forEach((s, i) => { const a = t * 3.2 + i / 6 * Math.PI * 2, rx = Math.min(innerWidth * .2, 220), ry = Math.min(innerHeight * .06, 46);
    s.style.left = (innerWidth / 2 + Math.cos(a) * rx - 18) + 'px'; s.style.top = (innerHeight * .2 + Math.sin(a) * ry) + 'px'; s.style.transform = `scale(${.8 + .25 * Math.sin(a)}) rotate(${Math.cos(a * 2) * 25}deg)`; s.style.zIndex = Math.sin(a) > 0 ? 1 : 0; });
}
function endChase() { cam.roll = 0; endEncounter(); }

/* ---------------- After the splat: Daisy helps you up and drives you to your ball ---------------- */
const HELP_LINES = {
  out: ['Oh no, are you okay?', 'Oh no! Are you alive down there?'],
  walk: ['Okay, maybe that was a bit much...', 'Okay, that one might have been my fault.'],
  reach: ['Up you get, champ.', "Here, take my hand. I don't bite. Much."],
  hop: ["Hop in, I'll give you a ride."],
  ride: ["Hang on, I know exactly where your ball is."],
  arrive: ['Here we are. Try to keep this one on the fairway!'],
};
const huEase = k => k * k * (3 - 2 * k);
const huLocal = (lx, lz, h) => new V3(lx * Math.cos(h) + lz * Math.sin(h), 0, -lx * Math.sin(h) + lz * Math.cos(h)); // cart-local offset on the ground plane
function huSay(text, secs = 2.8) { if (G.enc) G.enc.sayQ = { text, secs, wait: 0 }; } // waits for any clip still playing, so lines are not cut off
function huFlush(dt) {
  const e = G.enc, q = e.sayQ; if (!q) return; q.wait += dt;
  const busy = clipAudio && !clipAudio.ended && !clipAudio.paused && !clipAudio.error;
  if (!busy || q.wait > 2.5) { e.sayQ = null; say(q.text, q.secs); }
}
function helpUpPress(code) {
  const e = G.enc; if (!e) return;
  if (e.phase === 'hu_reach' && e.handOut && code !== 'Escape') e.grab = true;
  else if (code !== 'Tap' && (e.hu || e.phase === 'splat')) e.skipReq = true;
}
function huRideSpot() { // a clear spot just beside the ball, or null if the ride is too long or the way is blocked
  const toPin = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z), f = fwdOf(toPin), r = rightOf(toPin);
  for (const [a, b] of [[-3, 2.8], [-3, -2.8], [-5, 0], [0, 4], [0, -4], [3, 3]]) {
    const p = G.ball.clone().addScaledVector(f, a).addScaledVector(r, b); p.y = 0;
    const q = inBounds(p.clone()), sf = surfAt(p.x, p.z);
    if (Math.abs(q.x - p.x) > .01 || Math.abs(q.z - p.z) > .01 || sf === 'water' || sf === 'ob' || sf === 'green' || sf === 'tee') continue; // (never a green or a tee box for her cart)
    if ([...trees, ...H.farTrees].some(t => Math.hypot(t.x - p.x, t.z - p.z) < t.tr + 1.8)) continue;
    return d2(cart.pos, p) > 150 ? null : p;
  }
  return null;
}
function startHelpUp() {
  const e = G.enc; G.strokes += 1; // the run-over penalty, applied exactly once
  roStars(false); if (e.skipReq) { e.hu = true; e.huT = 0; huFinish(true); return; } // skipped during the splat: fade straight to the ball
  Object.assign(e, { hu: true, phase: 'hu_out', t: 0, huT: 0, sayQ: null, handOut: false, grab: false, finishing: false, skipReq: false });
  touchMode('none'); $('helpHud').classList.remove('hidden'); $('helpPrompt').classList.add('hidden');
  const L = player.pos.clone(); L.y = heightAt(L.x, L.z); e.lie = L;
  // she steps out on the driver's side, then walks to a spot over you on the cart's side
  const wp = new V3(); cart.girl.getWorldPosition(wp);
  cart.group.remove(cart.girl); scene.add(cart.girl); cart.girl.position.copy(wp); cart.girl.rotation.set(0, cart.h, 0);
  e.outFrom = wp; e.exitSpot = cart.pos.clone().add(huLocal(1.15, -.12, cart.h)); e.exitSpot.y = heightAt(e.exitSpot.x, e.exitSpot.z);
  let dir = e.exitSpot.clone().sub(L).setY(0); if (dir.length() < 1.5) dir = huLocal(1, 0, cart.h); dir.normalize();
  const th = Math.atan2(-dir.x, -dir.z); // she faces you
  e.faceYaw = th;
  e.stand = L.clone().addScaledVector(dir, 1.3).addScaledVector(new V3(Math.cos(th), 0, -Math.sin(th)), .19); e.stand.y = heightAt(e.stand.x, e.stand.z);
  e.ride = null; huSay(pick(HELP_LINES.out), 2.4);
}
function huFinish(fade) {
  const e = G.enc; if (!e || e.finishing) return; e.finishing = true;
  const go = () => {
    roStars(false); if (G.enc !== e) return;
    cart.v = 0; cart.stall = 0; seatGirl(); placeCart(); e.hu = false; cam.roll = 0;
    $('helpHud').classList.add('hidden'); $('helpPrompt').classList.add('hidden'); bubble.until = 0;
    endChase(); // sends the cart on its way and walks you to your ball
    $('fade').style.opacity = 0;
  };
  if (fade) { $('fade').style.opacity = 1; setTimeout(go, 380); } else go();
}
function noCups() { // poseGirl leaves cup.visible = undefined, which three.js draws: keep her hands empty while she helps you up
  const u = cart.girl && cart.girl.userData; if (u && u.arms) u.arms.forEach(a => { a.cup.visible = false; });
}
const HU_EYE = 1.45; // camera height above the ground while Daisy helps you up
function updateHelpUp(dt) { _updateHelpUp(dt); noCups(); }
function _updateHelpUp(dt) {
  const e = G.enc, g = cart.girl, u = g.userData;
  e.huT += dt; huFlush(dt); roStars(e.phase === 'hu_out' || e.phase === 'hu_walk', e.phase === 'hu_out' ? 1.7 + e.t : e.phase === 'hu_walk' ? 2.8 + e.t : 0);
  if (e.finishing) return;
  if (e.skipReq || e.huT > 80) { huFinish(true); return; }
  const ph = e.phase, gnd = heightAt(e.lie.x, e.lie.z), head = new V3(), hand = new V3();
  const place = (p) => { g.position.set(p.x, heightAt(p.x, p.z), p.z); };
  const face = (yaw, r) => { g.rotation.y = lerpAngle(g.rotation.y, yaw, dt * r); };
  const lying = (roll) => { cam.pos.set(e.lie.x, lerp(cam.pos.y, gnd + HU_EYE, dt * 5), e.lie.z); cam.roll = lerp(cam.roll, roll * .5, dt * 3); }; // eye level (not a worm's-eye view from the grass); a gentle tilt keeps the woozy feel
  const lookFace = (rate = 3.5) => { u.head.getWorldPosition(head); u.arms[0].hand.getWorldPosition(hand); lookAtSmooth(ph === 'hu_reach' ? head.clone().lerp(hand, .2) : head, dt, rate); };
  if (ph !== 'hu_ride') { cart.stall = 1; cart.v *= Math.pow(.05, dt); cartDrive(dt); } // the cart sits parked
  if (ph === 'hu_out') { // climbs out of the cart
    const k = huEase(clamp(e.t / 1.1, 0, 1));
    g.position.lerpVectors(e.outFrom, e.exitSpot, k); g.position.y += Math.sin(k * Math.PI) * .18;
    face(Math.atan2(e.stand.x - e.exitSpot.x, e.stand.z - e.exitSpot.z), 4);
    poseGirl(g, 'stand', e.t, { lean: .25 * Math.sin(k * Math.PI) }); lying(.5); lookFace(2);
    if (e.t > 1.1) { e.phase = 'hu_walk'; e.t = 0; huSay(pick(HELP_LINES.walk), 2.8); }
  } else if (ph === 'hu_walk') {
    const to = e.stand.clone().sub(g.position).setY(0), dd = to.length();
    if (dd > .12 && e.t < 11) { g.position.addScaledVector(to.normalize(), Math.min(dd, 1.7 * dt)); place(g.position); face(Math.atan2(to.x, to.z), 8); poseGirl(g, 'walk', e.t); }
    else { place(e.stand); face(e.faceYaw, 8); poseGirl(g, 'stand', e.t); if (Math.abs(wrap(g.rotation.y - e.faceYaw)) < .15 || e.t > 13) { g.rotation.y = e.faceYaw; e.phase = 'hu_reach'; e.t = 0; huSay(pick(HELP_LINES.reach), 2.8); } }
    lying(.4); lookFace(2.5);
  } else if (ph === 'hu_reach') {
    place(e.stand); face(e.faceYaw, 8); poseGirl(g, 'reachdown', e.t);
    if (e.t > .9 && !e.handOut) { e.handOut = true; e.handT = e.t; $('helpPrompt').classList.remove('hidden'); }
    lying(.3); lookFace(4);
    if ((e.handOut && (e.grab || e.t - e.handT > 3)) || e.t > 9) { e.phase = 'hu_pull'; e.t = 0; $('helpPrompt').classList.add('hidden'); }
  } else if (ph === 'hu_pull') {
    const k = huEase(clamp(e.t / 1.9, 0, 1));
    place(e.stand); face(e.faceYaw, 8); poseGirl(g, 'pullup', e.t, { k });
    cam.pos.set(e.lie.x, lerp(gnd + HU_EYE, gnd + 1.75, k), e.lie.z); cam.roll = lerp(cam.roll, 0, dt * 4); lookFace(3.5);
    if (e.t > 1.9) { e.phase = 'hu_hop'; e.t = 0; cam.roll = 0; huSay(pick(HELP_LINES.hop), 3); }
  } else if (ph === 'hu_hop') {
    place(e.stand); face(e.faceYaw, 8); poseGirl(g, 'beckon', e.t);
    cam.pos.set(e.lie.x, gnd + 1.75, e.lie.z); cam.roll = 0; lookFace(3.5);
    if (e.t > 2.8 || (e.t > 1 && !e.sayQ && bubble.until < performance.now() / 1000 - .2)) { e.phase = 'hu_back'; e.t = 0; e.ride = huRideSpot(); }
  } else if (ph === 'hu_back') { // you both walk to the cart: you to the passenger side, her to the driver's side
    const pDoor = cart.pos.clone().add(huLocal(-1.3, -.05, cart.h)), dDoor = cart.pos.clone().add(huLocal(1.15, -.12, cart.h));
    const gt = dDoor.clone().sub(g.position).setY(0), gd = gt.length();
    if (gd > .15) { g.position.addScaledVector(gt.normalize(), Math.min(gd, 1.9 * dt)); place(g.position); face(Math.atan2(gt.x, gt.z), 8); poseGirl(g, 'walk', e.t); }
    else { place(dDoor); face(cart.h, 8); poseGirl(g, 'stand', e.t); }
    const pt = pDoor.clone().sub(e.lie).setY(0), pd = pt.length();
    if (pd > .15) { e.lie.addScaledVector(pt.normalize(), Math.min(pd, 2.3 * dt)); e.bob = (e.bob || 0) + dt * 7; }
    e.lie.y = heightAt(e.lie.x, e.lie.z); player.pos.copy(e.lie);
    cam.pos.set(e.lie.x, e.lie.y + 1.75 + Math.sin(e.bob || 0) * .04, e.lie.z); cam.roll = 0;
    lookAtSmooth(cart.pos.clone().add(new V3(0, 1.3, 0)), dt, 3);
    if ((gd <= .15 && pd <= .15) || e.t > 10) { e.phase = 'hu_board'; e.t = 0; e.camFrom = cam.pos.clone(); }
  } else if (ph === 'hu_board') { // she slides into the driver's seat, you slide in beside her
    const k = huEase(clamp(e.t / 1, 0, 1));
    if (g.parent !== cart.group) { // switch her into the cart's frame, keeping her where she stands
      cart.group.updateMatrixWorld(true); const lp = cart.group.worldToLocal(g.position.clone()); scene.remove(g); cart.group.add(g); g.position.copy(lp); g.rotation.set(0, wrap(g.rotation.y - cart.h), 0); e.gLocal = lp.clone();
    }
    g.position.lerpVectors(e.gLocal, new V3(.3, 0, -.12), k); g.position.y += Math.sin(k * Math.PI) * .12; g.rotation.y = lerp(g.rotation.y, 0, dt * 8);
    poseGirl(g, 'sit', e.t);
    const seat = new V3(-.3, 1.55, -.05).applyEuler(cart.group.rotation).add(cart.pos);
    cam.pos.lerpVectors(e.camFrom, seat, k); cam.yaw = lerpAngle(cam.yaw, cart.h + Math.PI, dt * 4); cam.pitch = lerp(cam.pitch, -.06, dt * 4); cam.roll = 0;
    if (e.t > 1) {
      seatGirl(); // she is buckled in
      if (!e.ride) { huFinish(true); return; } // too far or blocked: skip the drive with a short fade
      player.pos.copy(cart.pos); cart.stall = 0; cart.target.copy(e.ride); cart.vmax = 10; e.phase = 'hu_ride'; e.t = 0; e.still = 0; huSay(pick(HELP_LINES.ride), 3);
    }
  } else if (ph === 'hu_ride') { // she drives you to your ball
    cartDrive(dt, { arrive: true, onBonk: () => { cart.stall = 1; sfx.bonk(); } });
    const dist = d2(cart.pos, e.ride);
    girlHeadLookAt(cart.pos.clone().addScaledVector(cartFwd(), 10).setY(cart.pos.y + 1.4)); poseGirl(g, 'drive', e.t);
    player.pos.copy(cart.pos);
    const seat = new V3(-.3, 1.55, -.05).applyEuler(cart.group.rotation).add(cart.pos);
    cam.pos.copy(seat); cam.yaw = cart.h + Math.PI; cam.pitch = -.08; cam.roll = 0;
    rideGlance(e, dt);
    e.still = Math.abs(cart.v) < .4 ? e.still + dt : 0;
    if (dist < 1.4 && Math.abs(cart.v) < 2) { e.phase = 'hu_arrive'; e.t = 0; cart.target.copy(cart.pos); huSay(pick(HELP_LINES.arrive), 3); }
    else if (e.t > 28 || e.still > 4) huFinish(true);
  } else if (ph === 'hu_arrive') {
    girlHeadLookAt(cam.pos); poseGirl(g, 'drive', e.t);
    cam.pos.copy(new V3(-.3, 1.55, -.05).applyEuler(cart.group.rotation).add(cart.pos)); cam.roll = 0;
    cam.yaw = cart.h + Math.PI; cam.pitch = -.08; rideGlance(e, dt);
    if (e.t > 1.4) huFinish(false); // you hop out and walk up to your ball
  } else huFinish(true);
}

function rideGlance(e, dt) { // while she talks in the driver's seat, glance toward her, then back to the road
  const talking = bubble.until > performance.now() / 1000 && cart.group.visible, free = lookFreed(e);
  e.glance = lerp(e.glance || 0, talking && !free ? 1 : 0, Math.min(1, dt * 4));
  if (e.glance < .01) return;
  const hp = daisyHeadPos(), want = yawTo(hp.x - cam.pos.x, hp.z - cam.pos.z), off = clamp(wrap(want - cam.yaw), -.9, .9);
  cam.yaw += off * .8 * e.glance; cam.pitch = lerp(cam.pitch, clamp(Math.atan2(hp.y - .25 - cam.pos.y, Math.hypot(hp.x - cam.pos.x, hp.z - cam.pos.z)), -.3, .3), e.glance * .8);
}
function lookAtSmooth(target, dt, rate) {
  const dx = target.x - cam.pos.x, dy = target.y - cam.pos.y, dz = target.z - cam.pos.z;
  const yaw = yawTo(dx, dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
  rate = calmRate(rate); // reduce motion: every look-at sweep eases more slowly
  cam.yaw = lerpAngle(cam.yaw, yaw, dt * rate); cam.pitch = lerp(cam.pitch, clamp(pitch, -1, 1), dt * rate);
}
