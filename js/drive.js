'use strict';
// Free Drive: cart physics with airtime, drinks on demand and the amphibious cart.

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
function startDrive() {
  audioInit(); G.state = 'drive'; G.enc = null; dmgReset();
  $('title').classList.add('hidden'); $('card').classList.add('hidden'); $('hud').classList.remove('hidden'); document.body.classList.add('driving');
  $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden');
  loadHole(2, { drive: true }); G.ballHidden = true;
  seatGirl(); cart.girl.position.set(-.3, 0, -.12); // Daisy rides shotgun
  cart.group.visible = true; cart.active = 'drive'; cart.pos.set(0, 0, 10); cart.h = 0; cart.v = 0; cart.vy = 0; cart.stall = 0;
  cart.pos.y = heightAt(0, 10); Object.assign(DRV, { air: 0, jumps: 0, talkT: 8, fast: 0, wet: 0, pitch: 0, roll: 0, dist: 0, boat: false, boatK: 0, catches: 0 }); endFishing();
  try { DRV.bestFish = JSON.parse(localStorage.getItem('ccg-best-fish') || 'null'); } catch (e) {}
  try { DRV.best = +localStorage.getItem('ccg-best-air') || 0; } catch (e) {}
  cam.pos.set(0, cart.pos.y + 4, 2); cam.roll = 0;
  scatterGrass(cart.pos); touchMode('drive');
  showMsg('Free Drive', 'W / S drive · A / D steer · Shift boost · C camera · Esc menu', 4);
  setTimeout(() => { if (G.state === 'drive') say("Scoot over, I'll ride shotgun. Let's go!", 2.6); }, 900);
}
function exitDrive() {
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
function updateDrive(dt) {
  dmgTick(dt);
  const k = keys, thr = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - joy.y;
  const steer = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) + joy.x;
  const boost = (k.ShiftLeft || k.ShiftRight) && thr > .15; // needs a clear throttle, so joystick noise can't toggle it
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
      cart.pos.addScaledVector(cartFwd(), cart.v * h);
      const lvl = waterLevelAt(cart.pos.x, cart.pos.z);
      if (lvl === null || heightAt(cart.pos.x, cart.pos.z) > lvl - .25) { leaveBoat(); continue; } // beached: back to a cart
      const swell = lvl + .3 + Math.sin(nowB * 1.3 + cart.pos.x * .08) * .12 + Math.sin(nowB * 2.1 + cart.pos.z * .11) * .07;
      cart.pos.y = lerp(cart.pos.y, swell, Math.min(1, h * 6)); cart.vy = 0; DRV.air = 0;
      DRV.pitch = lerp(DRV.pitch, Math.sin(nowB * 1.7 + px * .05) * .035 - clamp(cart.v / 70, -.05, .14), Math.min(1, h * 4));
      DRV.roll = lerp(DRV.roll, Math.sin(nowB * 1.3 + pz * .05) * .05 + steer * clamp(cart.v, 0, 30) * .004, Math.min(1, h * 4));
      continue;
    }
    if (onGround) {
      // no speed limit: the engine keeps pulling, only air drag holds you back
      if (thr > .1) cart.v += (boost ? 9 : 6.5) * thr * h;
      else if (thr < -.1) cart.v += (cart.v > .5 ? -15 : -5) * -thr * h;
      else cart.v -= Math.sign(cart.v) * Math.min(Math.abs(cart.v), 2.2 * h);
      cart.v = Math.max(cart.v, -9); cart.v -= cart.v * Math.abs(cart.v) * .0015 * h;
      const slope = (surfaceY(cart.pos.x + f.x, cart.pos.z + f.z, cart.pos.y) - surfaceY(cart.pos.x - f.x, cart.pos.z - f.z, cart.pos.y)) / 2;
      cart.v -= GRAV * slope * .85 * h; // gravity along the slope: hills slow you down going up, speed you up coming down
      const grip = clamp(Math.abs(cart.v) / 4, 0, 1) * Math.sign(cart.v || 1);
      cart.h = wrap(cart.h - steer * (1.7 - Math.min(.8, Math.abs(cart.v) / 30)) * grip * h);
    } else cart.h = wrap(cart.h - steer * .25 * h); // a little air control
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
  }
  if (!wasAir && DRV.air > 0) DRV.airStart = cart.pos.y;
  DRV.dist += Math.abs(cart.v) * dt;
  // trees and the course boundary
  for (const t of trees) {
    const dx = cart.pos.x - t.x, dz = cart.pos.z - t.z, d = Math.hypot(dx, dz), min = t.tr + 1.15;
    if (d < min && cart.pos.y - t.y < t.h * .5) {
      cart.pos.x = t.x + dx / d * min; cart.pos.z = t.z + dz / d * min;
      if (Math.abs(cart.v) > 4) { sfx.bonk(); camShake = .5; if (Math.random() < .7) say(pick(RIDE_LINES.bonk), 1.8, true); }
      if (Math.abs(cart.v) > 4) dmgCrash(Math.abs(cart.v));
      cart.v *= -.25;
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
  if (bubble.until > nowS || DRV.serveT > 0) { const u = cart.girl.userData; u.lookYaw = .85; u.lookPitch = .05; u.lookT = nowS; } // she turns to you when she talks
  DRV.serveT = (DRV.serveT || 0) - dt;
  poseGirl(cart.girl, 'ride', nowS, { air: DRV.air > .15, lat: clamp((cart.turnRate || 0) * Math.abs(cart.v) / 18, -1.5, 1.5), accel: thr * (DRV.air ? 0 : 1), bump: DRV.bump, serving: DRV.serveT > 0 });
  // Daisy's commentary
  DRV.fast = Math.abs(cart.v) > 30 ? DRV.fast + dt : 0;
  if (DRV.fast > 3) { DRV.fast = -6; say(pick(RIDE_LINES.fast), 2); }
  DRV.talkT -= dt; if (DRV.talkT < 0) { DRV.talkT = 14 + Math.random() * 10; if (bubble.until < performance.now() / 1000) say(pick(RIDE_LINES.idle), 2.8); }
  // camera
  const f = cartFwd();
  if (DRV.camMode === 'chase') {
    const want = cart.pos.clone().addScaledVector(f, -7.5); want.y = Math.max(cart.pos.y + 3.2, heightAt(want.x, want.z) + 1.6);
    cam.pos.lerp(want, Math.min(1, dt * 5));
    const look = cart.pos.clone().addScaledVector(f, 4); look.y += 1.2;
    const dx = look.x - cam.pos.x, dy = look.y - cam.pos.y, dz = look.z - cam.pos.z;
    cam.yaw = lerpAngle(cam.yaw, yawTo(dx, dz), dt * 8); cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); cam.roll = 0;
  } else {
    const seat = new V3(.3, 1.62, -.05).applyEuler(cart.group.rotation).add(cart.pos);
    cam.pos.copy(seat); cam.yaw = cart.h + Math.PI; cam.pitch = DRV.pitch * -1 - .06; cam.roll = -DRV.roll * .8;
  }
  if (camShake > 0) { cam.pos.y += (Math.random() - .5) * camShake * .4; cam.pos.x += (Math.random() - .5) * camShake * .3; camShake = Math.max(0, camShake - dt * 1.6); }
  // HUD
  $('dSpeed').textContent = Math.round(Math.abs(cart.v) * 2.045);
  $('dAir').textContent = DRV.air > .15 ? DRV.air.toFixed(1) + 's' : '–';
  $('dBest').textContent = DRV.best ? DRV.best.toFixed(1) + 's' : '–';
  $('dJumps').textContent = DRV.jumps; $('dFish').textContent = DRV.catches;
  DRV.boostVis = boost ? .25 : Math.max(0, (DRV.boostVis || 0) - dt); // hold the indicator briefly so it doesn't flicker
  $('dBoost').classList.toggle('on', DRV.boostVis > 0); $('tSprint').classList.toggle('on', !!keys.ShiftLeft);
}
let camShake = 0;
function landed(air, vy) {
  if (air < .25) return;
  dmgLand(vy);
  sfx.thud(); DRV.bump = clamp(-vy / 10, .2, 1); if (vy < -7) { sfx.bonk(); camShake = Math.min(1, -vy / 14); }
  DRV.jumps++;
  if (air > DRV.best) { DRV.best = air; try { localStorage.setItem('ccg-best-air', String(air)); } catch (e) {} if (air > .6) showMsg(`New best: ${air.toFixed(1)}s of air!`, '', 2); }
  else if (air > .9) showMsg(`BIG AIR! ${air.toFixed(1)}s`, '', 1.6);
  if (air > 1.1) say(pick(RIDE_LINES.big), 2.2); else if (air > .45 && Math.random() < .6) say(pick(RIDE_LINES.air), 1.8);
}

/* ---------------- Drinks on demand ---------------- */
const DRINKS = [
  { name: 'Ice water', price: 0, desc: 'On the house.', line: "Ice water, coming right up. Hydration first, hon!" },
  { name: 'Fresh lemonade', price: 4, desc: 'Squeezed this morning.', line: 'One lemonade! Fresh squeezed, just for you.' },
  { name: 'Iced tea', price: 4, desc: 'Sweet or unsweet, your call.', line: "Iced tea! I made it sweet. You're welcome." },
  { name: 'Half & half', price: 5, desc: 'Half iced tea, half lemonade.', line: 'Half tea, half lemonade. A classic choice.' },
  { name: 'Sports drink', price: 4, desc: 'Your sprint lasts twice as long in your next chase.', perk: 'sprint', line: "Sports drink! You'll need it if you keep hitting it into the trees." },
  { name: 'Cold brew', price: 5, desc: 'Steady hands: the swing meter moves slower on your next shot.', perk: 'steady', line: 'Cold brew, extra strong. Steady hands now!' },
  { name: 'Beer', price: 7, desc: 'Ice cold, from the bottom of the cooler.', line: 'One cold beer. Pace yourself, champ!' },
  { name: 'Hard seltzer', price: 7, desc: 'Lime, naturally.', line: 'Lime seltzer! Ooh, fancy.' },
  { name: 'Hot dog', price: 6, desc: "Not a drink, but she's got them.", line: "A hot dog! Mustard's already on it." },
];
function showDrinkMenu() {
  const list = $('drinkList'); list.textContent = '';
  DRINKS.forEach((d, i) => {
    const b = document.createElement('button'); b.type = 'button';
    const nm = document.createElement('b'); nm.textContent = `${i + 1}. ${d.name}`;
    const pr = document.createElement('span'); pr.className = 'price'; pr.textContent = d.price ? '$' + d.price : 'free';
    const ef = document.createElement('span'); ef.className = 'eff'; ef.textContent = d.desc;
    b.append(pr, nm, ef); b.onclick = () => chooseDrink(d); list.appendChild(b);
  });
  $('drinkMenu').classList.remove('hidden'); G.drinksMenu = true;
}
function hideDrinkMenu() { $('drinkMenu').classList.add('hidden'); G.drinksMenu = false; }
function openDrinks() {
  if (G.drinksMenu) return;
  if (G.state === 'drive') { say(pick(["Thirsty? I've got the cooler right here.", 'What can I get you, driver?']), 60); showDrinkMenu(); return; }
  if (G.state !== 'aim' || G.meter.phase !== 0) return;
  G.savedAim = { yaw: G.aimYaw, club: G.club };
  startEncounter('order', pick(['What can I get you, hon?', 'Somebody order a drink? What sounds good?', 'Cart girl at your service! What are we having?']));
}
function chooseDrink(d) {
  hideDrinkMenu(); dmgDrink(d); G.tab += d.price; if (d.perk) G.perks[d.perk] = true; sfx.cheer();
  if (G.state === 'drive') { say(d.line, 3); DRV.serveT = 2.4; showMsg(d.name + (d.price ? ` · $${d.price}` : ' · free'), d.perk ? d.desc : '', 2.4); return; }
  if (G.enc && G.enc.type === 'order') { G.enc.phase = 'serve'; G.enc.t = 0; say(d.line, 3); showMsg(d.name + (d.price ? ` · $${d.price}` : ' · free'), d.perk ? d.desc : '', 2.6); }
}
function cancelDrinks() {
  hideDrinkMenu(); say(pick(['No worries! Holler if you change your mind.', "Okay! I'll be around."]), 2.2);
  if (G.enc && G.enc.type === 'order') { G.enc.phase = 'serve'; G.enc.t = 2.2; }
}


/* ---------------- Amphibious cart: pontoons, outboard, wake ---------------- */
const boatParts = new THREE.Group(); cart.group.add(boatParts); boatParts.scale.set(1, .001, 1); boatParts.visible = false;
{
  const hullM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0xf2f2ee).convertSRGBToLinear(), roughness: .3, clearcoat: .8 }), stripeM = M(0xff5fa2, { roughness: .5 });
  for (const sx of [-.72, .72]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, 2.6, 24), hullM); tube.rotation.x = Math.PI / 2; tube.position.set(sx, .22, 0); boatParts.add(tube);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(.26, .7, 24), hullM); nose.rotation.x = Math.PI / 2; nose.position.set(sx, .22, 1.65); boatParts.add(nose);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.265, .265, .12, 24), stripeM); band.rotation.x = Math.PI / 2; band.position.set(sx, .22, .9); boatParts.add(band);
  }
  const motor = new THREE.Group(); motor.position.set(0, .55, -1.45); boatParts.add(motor);
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(.34, .42, .4), M(0x222222, { roughness: .4, metalness: .3 })); cowl.position.y = .2; motor.add(cowl);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .7, 12), M(0x555555, { metalness: .6, roughness: .4 })); shaft.position.y = -.3; motor.add(shaft);
  const prop = new THREE.Mesh(new THREE.BoxGeometry(.28, .04, .06), M(0x888888, { metalness: .8, roughness: .3 })); prop.position.set(0, -.62, -.04); motor.add(prop);
  boatParts.userData.prop = prop;
  shadowy(boatParts);
}
const wakeGeo = new THREE.CircleGeometry(1, 20); wakeGeo.rotateX(-Math.PI / 2);
const wakes = Array.from({ length: 40 }, () => { const m = new THREE.Mesh(wakeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; scene.add(m); return { m, t: 9 }; });
let wakeI = 0, wakeT = 0;
function waterLevelAt(x, z) { // the water surface here, or null on dry land
  if (H.coastal && coastX(z) - x < 3) return H.seaY;
  for (let p = 0; p < H.water.length; p++) { const [px, pz, pr] = H.water[p]; if (Math.hypot(x - px, z - pz) < pr * 1.35 && surfAt(x, z) === 'water') return H.waterLevels[p]; }
  return null;
}
function enterBoat(vy) {
  DRV.boat = true; DRV.air = 0; cart.vy = 0; cart.v *= .65; sfx.splash(); if (vy < -6) { camShake = .6; sfx.splash(); }
  say(DRV.boatCount++ < 1 ? RIDE_LINES.boat[0] : pick(RIDE_LINES.boat), 2.4);
  showMsg('Boat mode!', 'F to fish · drive back onto land to roll out', 2.2);
}
function leaveBoat() {
  DRV.boat = false; endFishing(); cart.pos.y = heightAt(cart.pos.x, cart.pos.z); say(pick(RIDE_LINES.land), 1.6);
}
function updateBoatLook(dt) {
  DRV.boatK = clamp((DRV.boatK || 0) + (DRV.boat ? dt : -dt) * 2.2, 0, 1);
  const k = sstep(0, 1, DRV.boatK);
  boatParts.visible = k > .01; boatParts.scale.set(1, Math.max(.001, k), 1);
  boatParts.userData.prop.rotation.z += cart.v * dt * 3;
  cart.wheels.forEach((w, i) => { w.position.y = .3 + k * .32; w.scale.setScalar(1 - k * .3); });
  // white foam behind the boat
  wakeT -= dt;
  if (DRV.boat && Math.abs(cart.v) > 2 && wakeT <= 0) {
    wakeT = .07; const w = wakes[wakeI++ % wakes.length], back = cart.pos.clone().addScaledVector(cartFwd(), -1.8);
    w.m.position.set(back.x, H ? waterLevelAt(back.x, back.z) ?? cart.pos.y : 0, back.z); w.m.position.y += .04; w.t = 0; w.m.visible = true;
  }
  for (const w of wakes) if (w.m.visible) { w.t += dt; const a = w.t / 1.8; if (a >= 1) { w.m.visible = false; continue; } w.m.scale.setScalar(.5 + a * 2.2); w.m.material.opacity = .55 * (1 - a); }
}
