'use strict';
// Free Drive: cart physics with airtime and jumps.

/* ---------------- Free drive: Daisy's cart, real suspension-free arcade physics with airtime ---------------- */
const DRV = { camMode: 'chase', air: 0, best: 0, jumps: 0, talkT: 8, fast: 0, wet: 0, pitch: 0, roll: 0, dist: 0, boat: false, boatK: 0, boatCount: 0, catches: 0, bestFish: null, fish: { phase: 'idle', t: 0 } };
const RIDE_LINES = {
  air: ['Wheee!', 'Do that again!', 'Hold onto your visor!', "I'm NOT paid enough for this!", 'Best. Shift. Ever.', 'We have LIFT-OFF!'],
  big: ['That was HUGE!', 'Okay, I screamed. Do it again!', 'We were flying!!'],
  bonk: ['Watch the trees!!', 'My poor cart!', 'Ow! Tree!'],
  fast: ['Easy, speed racer!', 'Who took the speed limit off this thing?!', "I can't feel my face!", 'We are going WAY too fast!'],
  boat: ['Wait... the cart FLOATS?!', 'I did NOT know it could do that!', 'Anchors aweigh!', 'Ahoy, captain!'],
  land: ['Back on dry land!', 'Wheels down!'],
  bite: ["Ooh! Something's biting!", 'Bite! Bite! Get it!'],
  catchBig: ["Now THAT's a fish!", "We're eating good tonight!", "I'm telling everyone at the clubhouse!"],
  catchSmall: ['Aww, he is tiny. Cute though!', 'A fish is a fish!'],
  junk: ["Another one of your golf balls, huh?", 'Gross. Toss it back.'],
  snap: ['Aww, you yanked too hard!', 'Snap! There goes the line.'],
  escape: ['The one that got away...', 'Darn, he spat the hook!'],
  wet: ['My shoes are soaked!', 'Not the pond!!'],
  idle: ['The ocean is just past the beach. Drive in, I dare you!', 'Jump the gap on the broken bridge over the pond!', 'That high bridge out west just... ends. Want to try it?', 'Nice day for a ride, huh?', "Drinks are in the back if you want one.", 'Try the big hills out past the rough!', 'Hit the humps on the fairway fast to catch air!', 'Floor it, I dare you.'],
};
function startDrive(w) { // w = { course, hole }: the hole to drive on (js/holeraces.js); none = the old open hill country
  if (!(w && w.course)) w = null;
  audioInit(); G.state = 'drive'; G.enc = null; dmgReset();
  $('title').classList.add('hidden'); $('card').classList.add('hidden'); $('hud').classList.remove('hidden'); document.body.classList.add('driving');
  $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden');
  if (w) hrLoadWorld(w.course, w.hole); else loadHole(2, { drive: true }); G.ballHidden = true;
  seatGirl(); cart.girl.position.set(seatX(-1), 0, -.12); // Daisy rides shotgun (or Paul, see paulFrame)
  cart.group.visible = true; cart.active = 'drive'; cart.pos.set(0, 0, 10); cart.h = 0; cart.v = 0; cart.vy = 0; cart.stall = 0;
  cart.pos.y = heightAt(0, 10); flightReset(); Object.assign(DRV, { eject: null, ejectCd: 0, air: 0, jumps: 0, talkT: 8, fast: 0, wet: 0, pitch: 0, roll: 0, dist: 0, boat: false, boatK: 0, catches: 0 }); endFishing();
  try { const f = JSON.parse(localStorage.getItem('ccg-best-fish') || 'null'); DRV.bestFish = f && typeof f.name === 'string' && typeof f.wt === 'number' && isFinite(f.wt) && f.wt > 0 && f.wt < 1000 ? { name: f.name.replace(/[^A-Za-z '-]/g, '').slice(0, 30), wt: f.wt } : null; } catch (e) { DRV.bestFish = null; } // saved data is untrusted: showMsg() takes HTML, so the name keeps letters only
  try { DRV.best = +localStorage.getItem('ccg-best-air') || 0; } catch (e) {}
  cam.pos.set(0, cart.pos.y + 4, 2); cam.roll = 0;
  scatterGrass(cart.pos); touchMode('drive');
  if (w) { HR.free = { course: w.course, hole: w.hole }; hrFreeSpawn(); } // on the tee, pointing down the hole, with the light guide
  showMsg('Free Drive', 'W / S drive · A / D steer · Shift boost · C camera · Esc menu', 4);
  setTimeout(() => { if (G.state === 'drive') say(G.pax === 'paul' ? "Room for one more? Let's roll." : "Scoot over, I'll ride shotgun. Let's go!", 2.6); }, 900);
}
function exitDrive() {
  flightReset(); $('dSpeed').style.color = '';
  if (DRV.eject) { ejectRestore(false); $('fade').style.opacity = 0; cam.roll = 0; }
  dmgReset();
  endFishing(); DRV.boat = false; DRV.boatK = 0; updateBoatLook(0);
  G.state = 'title'; document.body.classList.remove('driving'); cart.group.visible = false; cart.active = false; cart.v = 0; seatGirl();
  $('hud').classList.add('hidden'); $('title').classList.remove('hidden'); touchMode('none'); bubble.until = 0;
  loadHole(0); G.ballHidden = false; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); grass.count = CLUMPS; scatterGrass(new V3(1e5, 0, 1e5));
}
function cartGround(x, z) { // ground (or bridge deck) under the four wheels
  const f = cartFwd(), lx = f.z, lz = -f.x, ry = cart.pos.y, hs = (a, b) => surfaceY(a, b, ry);
  const hF = hs(x + f.x * .9, z + f.z * .9), hB = hs(x - f.x * .9, z - f.z * .9), hL = hs(x + lx * .65, z + lz * .65), hR = hs(x - lx * .65, z - lz * .65);
  return { y: (hF + hB + hL + hR) / 4, pitch: -Math.atan2(hF - hB, 1.8), roll: Math.atan2(hL - hR, 1.3) };
}
/* Speed rules: without boost the cart tops out at 30 mph (slopes and ramps may carry it to about 32); boost removes the limit (and 120 mph with boost grows wings, see flight.js) */
const DRV_CAP = 30 / 2.045, DRV_SLOPE_MAX = 32 / 2.045;
function updateDrive(dt) {
  dmgTick(dt);
  if (chHoldActive()) { chHoldStep(dt); return; } // the goals panel, a replay or a results screen has the game paused (challenges.js)
  if (DRV.eject) { DRV.ejectCd = 0; updateEject(dt); return; } // thrown out of the cart: see eject.js
  DRV.ejectCd = Math.max(0, (DRV.ejectCd || 0) - dt);
  // touch joystick: a firm push forward (40% of the stick's travel) is full throttle, and a mostly-forward push has a wide steering dead
  // zone, so finger wobble no longer bleeds throttle and drags the cart off line (that kept touch play well under the keyboard's top speed)
  const jy = -joy.y, jThr = Math.abs(jy) < .1 ? 0 : Math.sign(jy) * clamp((Math.abs(jy) - .1) / .3, 0, 1);
  const jDead = .15 + .2 * clamp(jy, 0, 1), jSteer = Math.abs(joy.x) < jDead ? 0 : Math.sign(joy.x) * (Math.abs(joy.x) - jDead) / (1 - jDead);
  const parked = (MIX.stand && (MIX.active || MIX.holding || SERVE.on)) || siFrozen() || SIP.foot; // parked while she is out of the cart (or you are on foot on the secret island) (or the secret island's welcome scene is playing)
  const k = keys, thr = parked ? 0 : clamp((k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) + jThr, -1, 1);
  const steer = clamp((k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + jSteer, -1, 1);
  const boost = (k.ShiftLeft || k.ShiftRight) && thr > .15 && !siBoostBlocked(); // needs a clear throttle, so joystick noise can't toggle it (island.js: no boost on the secret island until the hole is done)
  if (flightUpdate(dt, boost)) return; // wings out: flight.js flies the cart
  const fast = boost || (typeof CH !== 'undefined' && CH.nitroOn > 0); // boost (or a nitro burst) lifts the 30 mph limit
  const fishing = DRV.fish.phase !== 'idle';
  if (fishing && (Math.abs(thr) > .1 || Math.abs(steer) > .1) && DRV.fish.phase !== 'reel') endFishing('Reeled in.');
  const wasAir = DRV.air > 0, steps = clamp(Math.ceil(Math.abs(cart.v) * dt / .6), 4, 24), h = dt / steps; DRV.hPrev = cart.h;
  const nowB = performance.now() / 1000;
  for (let n = 0; n < steps; n++) {
    const onGround = DRV.air === 0, f = cartFwd();
    if (DRV.boat) { // ---- boat: thrust, water drag, a rudder, riding the swell ----
      if (fishing) cart.v *= Math.pow(.2, h);
      else if (thr > .1) cart.v += (boost ? 8 : 5.5) * thr * h; else if (thr < -.1) cart.v -= 6 * -thr * h;
      cart.v -= (cart.v * Math.abs(cart.v) * .004 + cart.v * (Math.abs(thr) > .1 ? .2 : .75)) * h; // the boat slows quickly when you cut the motor
      cart.h = wrap(cart.h - steer * 1.25 * clamp(Math.abs(cart.v) / 3, .35, 1) * Math.sign(cart.v || 1) * h);
      if (n === steps - 1) trackTurn(DRV.hPrev ?? cart.h, dt);
      const px = cart.pos.x, pz = cart.pos.z;
      cart.pos.addScaledVector(cartFwd(), cart.v * h); siReef(h); // (island.js: a current turns boats back from the secret island)
      driveSolidHit(solidCart()); // boulders and sea stacks (solid.js)
      const lvl = waterLevelAt(cart.pos.x, cart.pos.z);
      if (lvl === null || heightAt(cart.pos.x, cart.pos.z) > lvl - .25) { leaveBoat(); continue; } // beached: back to a cart
      const swell = lvl + .3 + Math.sin(nowB * 1.3 + cart.pos.x * .08) * .12 + Math.sin(nowB * 2.1 + cart.pos.z * .11) * .07;
      cart.pos.y = lerp(cart.pos.y, swell, Math.min(1, h * 6)); cart.vy = 0; DRV.air = 0;
      DRV.pitch = lerp(DRV.pitch, Math.sin(nowB * 1.7 + px * .05) * .035 - clamp(cart.v / 70, -.05, .14), Math.min(1, h * 4));
      DRV.roll = lerp(DRV.roll, Math.sin(nowB * 1.3 + pz * .05) * .05 + steer * clamp(cart.v, 0, 30) * .004, Math.min(1, h * 4));
      continue;
    }
    if (onGround) {
      if (thr > .1) { const nv = cart.v + (boost ? (cart.v > 30 ? 13 : 9) : 6.5) * thr * h; cart.v = fast ? nv : Math.min(nv, Math.max(cart.v, DRV_CAP)); } // the engine stops pulling at 30 mph unless boosting
      else if (thr < -.1) cart.v += (cart.v > .5 ? -15 : -5) * -thr * h;
      else cart.v -= Math.sign(cart.v) * Math.min(Math.abs(cart.v), 2.2 * h);
      cart.v = Math.max(cart.v, -9); cart.v -= cart.v * Math.abs(cart.v) * (boost ? .001 : .0015) * h; // boost also cheats the air a little, so the 120 mph takeoff speed comes quickly
      const slope = (surfaceY(cart.pos.x + f.x, cart.pos.z + f.z, cart.pos.y) - surfaceY(cart.pos.x - f.x, cart.pos.z - f.z, cart.pos.y)) / 2;
      { const dvS = -GRAV * slope * .85 * h; if (!(!fast && dvS > 0 && cart.v + dvS > DRV_SLOPE_MAX)) cart.v += dvS; } // gravity along the slope: hills slow you down going up and speed you up coming down (about 32 mph at most without boost)
      if (!fast && Math.abs(cart.v) > DRV_CAP) cart.v -= Math.sign(cart.v) * (Math.abs(cart.v) - DRV_CAP) * Math.min(1, h * 2.2); // ease back to the limit, never a snap
      const grip = clamp(Math.abs(cart.v) / 4, 0, 1) * Math.sign(cart.v || 1);
      cart.h = wrap(cart.h - steer * (1.7 - Math.min(.8, Math.abs(cart.v) / 30)) * grip * h);
    } else { cart.h = wrap(cart.h - steer * .25 * h); if (boost && thr > .1 && cart.v > 0) cart.v += 7 * thr * h; } // a little air control; boost keeps pushing in the air, so ramps do not cost the run to 120 mph
    if (n === steps - 1) trackTurn(DRV.hPrev ?? cart.h, dt);
    cart.pos.addScaledVector(cartFwd(), cart.v * h);
    // vertical: the cart only follows the ground while the ground can hold it; over a crest it flies
    const g = cartGround(cart.pos.x, cart.pos.z);
    cart.vy -= GRAV * 1.15 * h;
    const yNext = cart.pos.y + cart.vy * h;
    const lvl = waterLevelAt(cart.pos.x, cart.pos.z);
    if (lvl !== null && g.y < lvl - .35 && yNext <= lvl + .3) { enterBoat(DRV.air > .2 ? cart.vy : 0); continue; } // into deep water: it floats!
    if (yNext <= g.y) {
      if (DRV.air > 0) landed(DRV.air, cart.vy);
      cart.vy = clamp((g.y - cart.pos.y) / h, -40, 40); cart.pos.y = g.y; DRV.air = 0;
      DRV.pitch = lerp(DRV.pitch, g.pitch, Math.min(1, h * 14)); DRV.roll = lerp(DRV.roll, g.roll, Math.min(1, h * 14));
    } else {
      cart.pos.y = yNext; DRV.air += h;
      DRV.pitch = lerp(DRV.pitch, clamp(-Math.atan2(cart.vy, Math.max(4, Math.abs(cart.v))) * .7, -.5, .5), Math.min(1, h * 2.5));
    }
    driveSolidHit(solidCart()); // every fixed structure (solid.js), checked in every sub-step (after the height is settled) so even 120 mph cannot tunnel through a rail
  }
  if (!wasAir && DRV.air > 0) DRV.airStart = cart.pos.y;
  DRV.dist += Math.abs(cart.v) * dt;
  // trees and the course boundary
  for (const t of trees) {
    const dx = cart.pos.x - t.x, dz = cart.pos.z - t.z, d = Math.hypot(dx, dz), min = t.tr + 1.15;
    if (d < min && !t.boxed && cart.pos.y - t.y < t.h * .5) {
      cart.pos.x = t.x + dx / d * min; cart.pos.z = t.z + dz / d * min;
      driveTreeHit();
    }
  }
  worldTreeCollide(); // no boundary in free drive: the land goes on for ever
  // shallows: wading slows you down until it's deep enough to float
  const s = surfAt(cart.pos.x, cart.pos.z);
  if (!DRV.boat && s === 'water' && DRV.air === 0) cart.v *= Math.pow(.5, dt);
  updateBoatLook(dt); updateFishing(dt);
  cart.group.position.copy(cart.pos); cart.group.rotation.set(DRV.pitch, cart.h, DRV.roll);
  cart.wheels.forEach(w => w.rotation.x += cart.v * dt / .3);
  const nowS = performance.now() / 1000; DRV.bump = Math.max(0, (DRV.bump || 0) - dt * 2.5);
  if (bubble.until > nowS || DRV.serveT > 0) { const u = paxFig().userData; u.lookYaw = .85; u.lookPitch = .05; u.lookT = nowS; } // she turns to you when she talks
  DRV.serveT = (DRV.serveT || 0) - dt;
  if (SERVE.on) serveUpdate(dt, !!keys.Enter); // she is out of the cart, carrying your drink to you (Enter skips the walk)
  else if (MIX.active) updateMix(dt, { lookYaw: .85 }); // she makes your drink from the passenger seat, reaching back to the station
  else poseGirl(paxFig(), 'ride', nowS, { air: DRV.air > .15, lat: clamp((cart.turnRate || 0) * Math.abs(cart.v) / 18, -1.5, 1.5), accel: thr * (DRV.air ? 0 : 1), bump: DRV.bump, serving: DRV.serveT > 0 });
  if (MIX.holding && !MIX.active && DRV.serveT <= 0 && !SERVE.on) clearMix();
  // Daisy's commentary
  DRV.fast = Math.abs(cart.v) > 30 ? DRV.fast + dt : 0;
  if (DRV.fast > 3) { DRV.fast = -6; if (!SI.on) say(pick(RIDE_LINES.fast), 2); } // (no ride quips on the secret island: Flo and Island Paul do the talking there)
  DRV.talkT -= dt; if (DRV.talkT < 0) { DRV.talkT = 14 + Math.random() * 10; if (!SI.on && bubble.until < performance.now() / 1000) say(pick(RIDE_LINES.idle), 2.8); }
  // camera
  const f = cartFwd();
  // while Daisy mixes and the cart is slow, the chase camera swings round to her side for a closer look
  DRV.mixCam = lerp(DRV.mixCam || 0, (MIX.active || MIX.holding) && Math.abs(cart.v) < 4 && DRV.air === 0 ? 1 : 0, Math.min(1, dt * 1.6));
  if (DRV.camMode === 'chase') {
    const mc = DRV.mixCam, ang = -mc * 1.05, bk = 7.5 - mc * 4.2; // swing toward the driver's side, where she faces while she works
    const back = new V3(-Math.sin(ang), 0, -Math.cos(ang)).applyAxisAngle(_ikY, cart.h);
    const want = cart.pos.clone().addScaledVector(back, bk); want.y = Math.max(cart.pos.y + 3.2 - mc * 1.4, heightAt(want.x, want.z) + 1.6);
    cam.pos.lerp(want, Math.min(1, dt * 5));
    const look = cart.pos.clone().addScaledVector(f, 4); look.y += 1.2;
    if (mc > .01) { const pp = new V3(), pr = MIX.props.cup.visible ? MIX.props.cup : MIX.props.cigar.visible ? MIX.props.cigar : cart.girl.userData.head; pr.getWorldPosition(pp); look.lerp(pp, mc); }
    const dx = look.x - cam.pos.x, dy = look.y - cam.pos.y, dz = look.z - cam.pos.z;
    cam.yaw = lerpAngle(cam.yaw, yawTo(dx, dz), dt * 8); cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); cam.roll = 0;
  } else {
    const seat = new V3(.3, 1.62, -.05).applyEuler(cart.group.rotation).add(cart.pos);
    cam.pos.copy(seat); cam.yaw = cart.h + Math.PI; cam.pitch = DRV.pitch * -1 - .06; cam.roll = -DRV.roll * .8;
  }
  if (camShake > 0) { cam.pos.y += (Math.random() - .5) * camShake * .4 * shakeK(); cam.pos.x += (Math.random() - .5) * camShake * .3 * shakeK(); camShake = Math.max(0, camShake - dt * 1.6); }
  // HUD
  $('dSpeed').textContent = Math.round(Math.abs(cart.v) * 2.045);
  $('dAir').textContent = DRV.air > .15 ? DRV.air.toFixed(1) + 's' : '–';
  $('dBest').textContent = DRV.best ? DRV.best.toFixed(1) + 's' : '–';
  $('dJumps').textContent = DRV.jumps; $('dFish').textContent = DRV.catches;
  DRV.boostVis = boost ? .25 : Math.max(0, (DRV.boostVis || 0) - dt); // hold the indicator briefly so it doesn't flicker
  $('dSpeed').style.color = DRV.boostVis > 0 ? '#ffd24a' : ''; // gold while boosting
  $('dBoost').classList.toggle('on', DRV.boostVis > 0); $('tSprint').classList.toggle('on', !!keys.ShiftLeft);
}
let camShake = 0;
function driveTreeHit() { // the cart meets a tree: a proper bounce, a shake, and a message so a hard stop is never silent
  const sp = Math.abs(cart.v), now = performance.now() / 1000, v0 = cart.v;
  if (ejectCheck(v0, 'tree')) return; // 60 mph or more: everyone is thrown out
  if (sp > 4) {
    sfx.bonk(); camShake = Math.max(camShake, clamp(sp / 20, .5, 1.5)); dmgCrash(sp);
    if (sp > 8 && now - (DRV.crashMsgT || 0) > 1.5) { DRV.crashMsgT = now; showMsg('BONK! 🌳', `${Math.round(sp * 2.045)} mph into a tree · press S to back out`, 2); }
    if (Math.random() < .7) say(pick(RIDE_LINES.bonk), 1.8, true);
  }
  cart.v *= sp > 10 ? -.4 : -.25;
}
function landed(air, vy) {
  if (air < .25) return;
  if (ejectCheck(cart.v, 'landing', vy)) return;
  dmgLand(vy);
  sfx.thud(); DRV.bump = clamp(-vy / 10, .2, 1); if (vy < -7) { sfx.bonk(); camShake = Math.min(1, -vy / 14); }
  DRV.jumps++;
  if (air > DRV.best) { DRV.best = air; try { localStorage.setItem('ccg-best-air', String(air)); } catch (e) {} if (air > .6) showMsg(`New best: ${air.toFixed(1)}s of air!`, '', 2); }
  else if (air > .9) showMsg(`BIG AIR! ${air.toFixed(1)}s`, '', 1.6);
  if (air > 1.1) say(pick(RIDE_LINES.big), 2.2); else if (air > .45 && Math.random() < .6) say(pick(RIDE_LINES.air), 1.8);
}
