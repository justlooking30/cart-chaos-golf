'use strict';
// Encounters with Daisy between shots: cart visits, chases and steals.

/* ---------------- Encounters with Daisy ---------------- */
function inBounds(p) { p.x = clamp(p.x, H.ob.minX + 4, H.ob.maxX - 4); p.z = clamp(p.z, H.ob.minZ + 4, H.ob.maxZ - 4); return p; }
function startEncounter(type, line) {
  const f = fwdOf(cam.yaw), r = rightOf(cam.yaw), side = Math.random() < .5 ? 1 : -1;
  const base = cam.pos.clone().setY(0);
  let spawn = inBounds(base.clone().addScaledVector(r, side * 48).addScaledVector(f, 10));
  if (surfAt(spawn.x, spawn.z) === 'water' || surfAt(spawn.x, spawn.z) === 'ob') spawn = inBounds(base.clone().addScaledVector(r, -side * 48).addScaledVector(f, 10));
  seatGirl(); cart.pos.copy(spawn); cart.h = Math.atan2(base.x - spawn.x, base.z - spawn.z); cart.v = 0; cart.stall = 0;
  cart.group.visible = true; cart.active = true;
  const sideS = Math.sign((spawn.x - base.x) * r.x + (spawn.z - base.z) * r.z) || side;
  let stop = inBounds(base.clone().addScaledVector(r, sideS * (type !== 'bad' ? 4.5 : 22)).addScaledVector(f, type !== 'bad' ? 3 : 8));
  if (surfAt(stop.x, stop.z) === 'water') stop = inBounds(base.clone().addScaledVector(f, type !== 'bad' ? -6 : -20));
  cart.target.copy(stop); cart.vmax = 10;
  G.enc = { type, phase: 'arrive', t: 0, line, stop, hide: 0, taunt: 4, lastKnown: new V3(), sees: true, searchA: 0 };
  if (type !== 'bad') { G.state = 'cart'; }
  else {
    G.state = 'chase'; player.pos.copy(base); player.yaw = cam.yaw; player.staminaMax = G.perks.sprint ? 5 : 2.5; player.stamina = player.staminaMax; if (G.perks.sprint) showMsg('Sports drink kicking in!', 'Your sprint lasts twice as long', 2); G.perks.sprint = false;
    $('chaseHud').classList.remove('hidden'); $('chaseTitle').textContent = "Uh oh... here comes Daisy"; $('chaseHelp').innerHTML = "Hide behind a tree trunk, or steal her cart while it's slow (<kbd>E</kbd>)."; touchMode('chase');
  }
}
function endEncounter(afterMsg) {
  const leaveTo = cart.pos.clone().addScaledVector(cartFwd(), 80);
  cart.target.copy(inBounds(leaveTo)); cart.vmax = 11; cart.active = 'leaving'; cart.leaveT = 6;
  $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden');
  const wasOrder = G.enc && G.enc.type === 'order'; G.enc = null; void afterMsg; resetMix();
  if (wasOrder) { G.state = 'aim'; G.meter.phase = 0; if (G.savedAim) { G.aimYaw = G.savedAim.yaw; G.club = G.savedAim.club; } touchMode('aim'); return; }
  afterShot();
}
function afterShot() {
  if (G.range) { rangeReset(); return; }
  G.pickUp = !G.holed && G.strokes >= H.par + 6;
  if (G.holed || G.pickUp) {
    if (G.pickUp) showMsg('Pick it up...', `Max ${H.par + 6} strokes on this hole`, 2.5);
    G.state = 'wait'; G.waitT = 2.2; G.afterWait = popHoleHook; return;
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
  if (e.phase === 'arrive') {
    cartDrive(dt, { arrive: true }); girlHeadLookAt(head); poseGirl(cart.girl, 'sit', e.t);
    if (d2(cart.pos, e.stop) < 1 || e.t > 9) { e.phase = e.type === 'order' ? 'menu' : 'talk'; e.t = 0; say(e.line, e.type === 'order' ? 60 : 3.4); sfx.horn(); if (e.type === 'order') showDrinkMenu(); }
  } else if (e.phase === 'menu') {
    cart.v = 0; cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos); girlHeadLookAt(head); poseGirl(cart.girl, 'drive', e.t);
  } else if (e.phase === 'mix') { // Daisy makes it at the back of the cart
    cart.v = 0; cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos); girlHeadLookAt(head);
    updateMix(dt);
  } else if (e.phase === 'serve') {
    cart.v = 0; cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos); girlHeadLookAt(head); poseGirl(cart.girl, e.t < 2.2 ? 'serve' : 'wave', e.t);
    if (e.t >= 2.2 && MIX.holding) clearMix(); // handed over
    if (e.t > 3.2) { poseGirl(cart.girl, 'sit', 0); endEncounter(); }
  } else if (e.phase === 'talk') {
    cart.v = 0; cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos); girlHeadLookAt(head); poseGirl(cart.girl, 'wave', e.t);
    if (e.t > 3.4 || e.skip) { poseGirl(cart.girl, 'sit', 0); endEncounter(); }
  }
  if (e.phase === 'mix' && (MIX.props.cup.visible || MIX.props.cigar.visible)) { // keep her hands and the drink in view
    const hp = new V3(); cart.girl.userData.head.getWorldPosition(hp);
    const prop = MIX.props.cup.visible ? MIX.props.cup : MIX.props.cigar, pp = new V3(); prop.getWorldPosition(pp);
    // step round to where she faces: beside the cart, looking at her hands and the station
    const f = mixFacing().addScaledVector(mixSide(MIX.front), .55).normalize(), want = cart.girl.position.clone().addScaledVector(f, 2.9).add(new V3(0, 2.1, 0)).applyAxisAngle(_ikY, cart.h).add(cart.pos);
    want.y = Math.max(want.y, heightAt(want.x, want.z) + 1.4); cam.pos.lerp(want, Math.min(1, dt * 1.4));
    lookAtSmooth(pp.lerp(hp, .3), dt, 2.6);
  } else lookAtSmooth(cart.pos.clone().add(new V3(0, 1.5, 0)), dt, 2.5);
}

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
    for (const t of trees) { const dx = cart.pos.x - t.x, dz = cart.pos.z - t.z, d = Math.hypot(dx, dz), min = t.tr + 1.1; if (d < min) { cart.pos.x = t.x + dx / d * min; cart.pos.z = t.z + dz / d * min; if (Math.abs(cart.v) > 5) sfx.bonk(); cart.v *= .3; } }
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

function updateChase(dt) {
  dmgTick(dt);
  const e = G.enc; e.t += dt;
  const driving = e.phase === 'steal';
  if (e.phase !== 'splat' && e.phase !== 'done') movePlayer(dt, driving);
  const eye = playerEye();
  if (e.phase === 'arrive') {
    cartDrive(dt, { arrive: true }); girlHeadLookAt(eye); poseGirl(cart.girl, 'sit', e.t);
    if (d2(cart.pos, e.stop) < 1.2 || e.t > 8) { e.phase = 'warn'; e.t = 0; say(e.line, 2.2, true); }
  } else if (e.phase === 'warn') {
    cart.v = 0; girlHeadLookAt(eye); poseGirl(cart.girl, 'shake', e.t); cartDrive(dt, { arrive: true }); cart.target.copy(cart.pos);
    $('chaseTitle').textContent = 'RUN!';
    if (e.t > 2.2) { e.phase = 'hunt'; e.t = 0; sfx.horn(); e.lastKnown.copy(player.pos); }
  } else if (e.phase === 'hunt') {
    const blocker = losBlocked(cart.pos, player.pos);
    const dist = d2(cart.pos, player.pos);
    const sees = !blocker || dist < 3.5;
    if (sees) {
      e.lastKnown.copy(player.pos); cart.target.copy(player.pos); cart.vmax = 12.5;
      if (!e.sees) say(pick(LINES.chase), 1.8, true);
    } else {
      if (e.sees) say(pick(LINES.lost), 2, true);
      cart.vmax = 5;
      if (d2(cart.pos, e.lastKnown) < 3) { e.searchA += dt; cart.target.set(e.lastKnown.x + Math.cos(e.searchA) * 9, 0, e.lastKnown.z + Math.sin(e.searchA) * 9); }
      else cart.target.copy(e.lastKnown);
    }
    e.sees = sees;
    const nearTree = trees.some(t => Math.hypot(t.x - player.pos.x, t.z - player.pos.z) < 3.5);
    if (!sees && nearTree) e.hide += dt; else e.hide = Math.max(0, e.hide - dt * 1.2);
    $('chaseTitle').textContent = sees ? 'RUN!' : (nearTree ? 'Stay hidden...' : 'Find cover!');
    e.taunt -= dt; if (e.taunt < 0 && sees) { e.taunt = 3.5 + Math.random() * 2; say(pick(LINES.chase), 1.8, true); if (Math.random() < .5) sfx.horn(); }
    cartDrive(dt, { onBonk: () => { cart.stall = 1.8; sfx.bonk(); say(pick(LINES.bonk), 1.8, true); } });
    girlHeadLookAt(eye); poseGirl(cart.girl, 'sit', e.t);
    const canSteal = dist < 2.8 && Math.abs(cart.v) < 4.5;
    $('stealPrompt').classList.toggle('hidden', !canSteal);
    $('tSteal').classList.toggle('on', canSteal);
    if (canSteal && keys.KeyE) startSteal();
    else if (dist < 1.6 && Math.abs(cart.v) > 3.2) runOver();
    else if (e.hide >= 2.6) { // escaped by hiding
      say(pick(LINES.hid), 2.5); showMsg('You escaped! 🌳', 'She lost you behind the tree. No penalty.', 3); sfx.cheer(); endChase();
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
    e.t2 -= dt; cart.v *= Math.pow(.2, dt); cartDrive(dt);
    cam.pos.y = lerp(cam.pos.y, heightAt(cam.pos.x, cam.pos.z) + .25, dt * 4); cam.roll = lerp(cam.roll, 1.3, dt * 3); cam.pitch = lerp(cam.pitch, .5, dt * 2);
    if (e.t2 <= 0) { G.strokes += 1; endChase(); }
    return;
  }
  // first-person camera on foot or in the cart
  const bob = driving ? 0 : Math.sin((player.bob || 0) * 1.6) * .05;
  cam.pos.set(player.pos.x, heightAt(player.pos.x, player.pos.z) + (driving ? 1.6 : 1.75) + bob, player.pos.z);
  if (driving) { player.yaw = lerpAngle(player.yaw, cart.h + Math.PI, dt * 5); }
  cam.yaw = player.yaw; cam.roll = 0;
  if (e.phase === 'arrive' || e.phase === 'warn') { /* let player look freely */ }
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
function runOver() {
  const e = G.enc; e.phase = 'splat'; e.t2 = 2.6; dmgRunOver(); sfx.splat(); say(pick(LINES.splat), 2.6);
  $('flash').style.opacity = .7; setTimeout(() => $('flash').style.opacity = 0, 300);
  showMsg('SPLAT! 🛺💥', 'You got run over. You lose your turn (+1 stroke).', 3);
  $('stealPrompt').classList.add('hidden'); $('chaseHud').classList.add('hidden');
}
function endChase() { cam.roll = 0; endEncounter(); }

function lookAtSmooth(target, dt, rate) {
  const dx = target.x - cam.pos.x, dy = target.y - cam.pos.y, dz = target.z - cam.pos.z;
  const yaw = yawTo(dx, dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
  cam.yaw = lerpAngle(cam.yaw, yaw, dt * rate); cam.pitch = lerp(cam.pitch, clamp(pitch, -1, 1), dt * rate);
}
