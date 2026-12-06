'use strict';
// The amphibious cart (pontoons, outboard, wake) and fishing from the boat.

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
  const now = performance.now() / 1000; // a shoreline wobble can flip in and out of boat mode: only announce it once in a while
  if (now - (DRV.boatMsgT || -99) > 8) { DRV.boatMsgT = now; showMsg('Boat mode!', 'F to fish · drive back onto land to roll out', 2.5); }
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

/* ---------------- Fishing from the boat ---------------- */
const FISH_OCEAN = [['Mackerel', .5, 2.5, .2, 5], ['Rockfish', 1, 6, .35, 5], ['Striped bass', 4, 30, .6, 3], ['Lingcod', 5, 40, .7, 2], ['Halibut', 8, 60, .8, 1.2], ['Leopard shark', 10, 40, .85, .8], ['Old boot', 1, 3, .05, 1, 'junk'], ['Lost golf ball', .1, .1, .02, 1.2, 'junk']];
const FISH_POND = [['Bluegill', .3, 1.2, .15, 5], ['Largemouth bass', 1, 8, .5, 3], ['Channel catfish', 2, 15, .6, 2], ['Carp', 3, 25, .65, 1.5], ['Lost golf ball', .1, .1, .02, 3, 'junk']];
const rod = new THREE.Group(); rod.position.set(.62, 1.05, .1); rod.rotation.set(-.9, 0, -.55); rod.visible = false; cart.group.add(rod);
{ const pole = new THREE.Mesh(new THREE.CylinderGeometry(.012, .025, 2.6, 8), M(0x2b2b2b, { roughness: .4 })); pole.position.y = 1.3; rod.add(pole);
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .06, 16), M(0xaaaaaa, { metalness: .7, roughness: .3 })); reel.rotation.z = Math.PI / 2; reel.position.y = .35; rod.add(reel); }
const rodTip = new THREE.Object3D(); rodTip.position.y = 2.6; rod.add(rodTip);
const bobber = new THREE.Group(); bobber.visible = false; scene.add(bobber);
{ const top = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0xe8262e, { roughness: .4 })); bobber.add(top);
  const bot = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(0xf8f8f8, { roughness: .4 })); bobber.add(bot); }
const lineGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12 * 3), 3));
const fishLine = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xeeeeee, transparent: true, opacity: .8 })); fishLine.frustumCulled = false; fishLine.visible = false; scene.add(fishLine);
const caughtFish = new THREE.Group(); caughtFish.visible = false; scene.add(caughtFish);
{ const body = new THREE.Mesh(new THREE.SphereGeometry(.18, 20, 12), M(0x8a9aa0, { roughness: .35, metalness: .3 })); body.scale.set(.45, .8, 2); caughtFish.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(.16, .25, 3), M(0x6f7f86, { roughness: .4 })); tail.rotation.x = -Math.PI / 2; tail.position.z = -.42; tail.scale.set(.3, 1, 1); caughtFish.add(tail); caughtFish.userData.body = body; }
function fishPress() {
  const F = DRV.fish;
  if (!DRV.boat) { showMsg('Drive into the water first', 'Deep water turns the cart into a boat', 1.6); return; }
  if (F.phase === 'idle') {
    if (Math.abs(cart.v) > 7) { showMsg('Slow down to cast', 'Let off the throttle for a moment', 1.4); return; }
    const side = new V3(Math.cos(cart.h), 0, -Math.sin(cart.h)); // cart's left, the driver's side
    const tgt = cart.pos.clone().addScaledVector(cartFwd(), 7 + Math.random() * 6).addScaledVector(side, 4 + Math.random() * 4);
    Object.assign(F, { phase: 'cast', t: 0, target: tgt, inOcean: H.coastal && coastX(cart.pos.z) - cart.pos.x < 3 }); rod.visible = true; tone(500, .25, 'triangle', .08, 700);
  } else if (F.phase === 'wait' || F.phase === 'cast') endFishing('Reeled in.');
  else if (F.phase === 'bite') {
    const pool = F.inOcean ? FISH_OCEAN : FISH_POND, tot = pool.reduce((a, f) => a + f[4], 0); let q = Math.random() * tot, sp = pool[0];
    for (const f of pool) { q -= f[4]; if (q <= 0) { sp = f; break; } }
    const wt = sp[1] + (sp[2] - sp[1]) * Math.random() ** 3;
    Object.assign(F, { phase: 'reel', t: 0, fish: { name: sp[0], wt, power: sp[3], junk: sp[5] === 'junk' }, dist: 10 + wt * .6, ten: .35, slack: 0 });
    sfx.thwack(); showMsg('Fish on!', 'Hold F to reel. Let go before the line gets too tight!', 2);
  }
}
function endFishing(msg) {
  const F = DRV.fish; if (F.phase === 'idle') return;
  F.phase = 'idle'; rod.visible = false; bobber.visible = false; fishLine.visible = false; $('fishHud').classList.add('hidden');
  if (msg) showMsg(msg, '', 1.2);
}
function updateFishing(dt) {
  const F = DRV.fish, now = performance.now() / 1000;
  if (F.showT > 0) { F.showT -= dt; const tip = new V3(); rodTip.getWorldPosition(tip); caughtFish.position.copy(tip).add(new V3(0, -.6, 0)); caughtFish.rotation.set(0, now * 2, Math.sin(now * 14) * .4); if (F.showT <= 0) { caughtFish.visible = false; rod.visible = false; } }
  if (F.phase === 'idle') return;
  F.t += dt;
  const tip = new V3(); rodTip.getWorldPosition(tip);
  const lvl = waterLevelAt(F.target.x, F.target.z) ?? cart.pos.y;
  let bob = F.target.clone(); bob.y = lvl + .05 + Math.sin(now * 2.4) * .03;
  if (F.phase === 'cast') { // the bobber flies out in an arc
    const a = clamp(F.t / .7, 0, 1); bob = tip.clone().lerp(bob, a); bob.y += Math.sin(a * Math.PI) * 3;
    if (a >= 1) { F.phase = 'wait'; F.t = 0; F.waitFor = 2.5 + Math.random() * 5.5; sfx.putt(); }
  } else if (F.phase === 'wait') {
    if (F.t > F.waitFor) { F.phase = 'bite'; F.t = 0; tone(300, .15, 'square', .12); tone(240, .2, 'square', .12, 0, .15); say(pick(RIDE_LINES.bite), 1.6); }
  } else if (F.phase === 'bite') {
    bob.y -= .2 + Math.abs(Math.sin(now * 18)) * .1; // the bobber dunks under
    if (F.t > 1.3) { endFishing(); say(pick(RIDE_LINES.escape), 2); showMsg('Too slow!', 'It stole the bait.', 1.6); }
  } else if (F.phase === 'reel') { // keep the line tight but not too tight
    const reeling = keys.KeyF, p = F.fish.power, surge = Math.sin(now * (2 + p * 3)) > .85 ? p * 1.4 : 0;
    const gain = (reeling ? .5 + p * .55 : -.7) + surge; F.ten += (gain > 0 ? gain * chRodK() : gain) * dt; F.ten = Math.max(0, F.ten); // chRodK: the Pro Rod unlock
    F.dist += (reeling ? -(2.6 - p * 1.1) : p * .9) * dt;
    F.slack = F.ten < .08 ? F.slack + dt : 0;
    bob = cart.pos.clone().lerp(F.target, clamp(F.dist / (10 + F.fish.wt * .6), .05, 1.2)); bob.y = lvl - .05 + Math.sin(now * 9) * .06 * p;
    if (F.ten >= 1) { endFishing(); sfx.bonk(); say(pick(RIDE_LINES.snap), 2); showMsg('SNAP!', 'The line broke. Ease off when it turns red.', 2); }
    else if (F.slack > 2.2 || F.dist > 30) { endFishing(); say(pick(RIDE_LINES.escape), 2); showMsg('It got away!', 'Keep some tension on the line.', 2); }
    else if (F.dist <= 0) caught(F.fish);
    $('tenFill').style.width = clamp(F.ten, 0, 1) * 100 + '%'; $('reelFill').style.width = clamp(1 - F.dist / (10 + F.fish.wt * .6), 0, 1) * 100 + '%';
  }
  if (F.phase === 'idle') return;
  bobber.visible = true; bobber.position.copy(bob);
  // the line, with a little sag
  const pa = lineGeo.attributes.position; for (let i = 0; i < 12; i++) { const a = i / 11, p = tip.clone().lerp(bob, a); p.y -= Math.sin(a * Math.PI) * (F.phase === 'reel' ? .3 * (1 - F.ten) : .8); pa.setXYZ(i, p.x, p.y, p.z); }
  pa.needsUpdate = true; fishLine.visible = true;
  $('fishHud').classList.remove('hidden');
  $('fishTitle').textContent = F.phase === 'reel' ? `Reeling... ${F.fish.junk ? 'feels light' : F.fish.power > .6 ? 'it is a big one!' : 'fighting!'}` : F.phase === 'bite' ? 'BITE! Press F!' : 'Waiting for a bite...';
  $('fishHelp').textContent = F.phase === 'reel' ? 'Hold F to reel in · let go when tension (yellow) gets into the red' : F.phase === 'bite' ? '' : 'Press F to reel in';
}
function caught(fish) {
  endFishing(); DRV.catches++; sfx.cheer();
  const lb = fish.junk ? '' : `${fish.wt.toFixed(1)} lb `;
  if (!fish.junk && fish.wt > (DRV.bestFish ? DRV.bestFish.wt : 0)) { DRV.bestFish = { name: fish.name, wt: fish.wt }; try { localStorage.setItem('ccg-best-fish', JSON.stringify(DRV.bestFish)); } catch (e) {} }
  showMsg(`You caught a ${lb}${fish.name}!`, DRV.bestFish ? `Biggest so far: ${DRV.bestFish.wt.toFixed(1)} lb ${DRV.bestFish.name}` : '', 3);
  say(pick(fish.junk ? RIDE_LINES.junk : fish.wt > 8 ? RIDE_LINES.catchBig : RIDE_LINES.catchSmall), 2.4);
  rod.visible = true; caughtFish.visible = true; const sz = fish.junk ? .5 : clamp(.6 + fish.wt / 25, .6, 2.6); caughtFish.scale.setScalar(sz);
  caughtFish.userData.body.material.color.set(fish.junk ? 0x5a4a3a : fish.name.includes('shark') ? 0x9aa3a8 : fish.name.includes('bass') ? 0x7f8f6a : 0x8a9aa0);
  DRV.fish.showT = 2.4;
}
