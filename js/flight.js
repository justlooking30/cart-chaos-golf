'use strict';
// Cart flight: boost past 120 mph in Free Drive and the cart unfolds wings from its roof and flies.
// Arcade flight (no stalls that kill you): up/down pitch, left/right bank, boost adds thrust and a little lift, no boost glides down slowly.
// Landing folds the wings away; a fast nose-dive into the ground or a tree throws everyone out (eject.js). drive.js calls flightUpdate().
// Controls: forward (W / up arrow / stick up) climbs and back (S / down arrow / stick down) dives, like the throttle direction on the ground, so the
// forward input held for takeoff simply climbs out. Near the ground the cart flares by itself unless you are actively pushing the nose down, and the physics runs in small
// substeps so a slow phone frame rate (big dt) cannot change the outcome.

const FLY_MPH = 120, FL_STEP = 1 / 60, FL = {
  on: false, k: 0, s: 0, p: 0, r: 0, vy: 0, grace: 0, air: 0, hold: 0, sayT: 4, edgeT: 0, t: 0, trailI: 0,
  center: [110, 300], radius: 950, maxAlt: 120,
};
const FLY_LINES = {
  daisy: ["WE'RE FLYING?!", 'I did NOT sign up for this!', 'Wheeee! The ocean looks tiny!', 'Is this legal?! Never mind, do not answer that!', 'Please land it nicely!', 'My visor! Hold onto my visor!'],
  paul: ['I say, this is rather splendid.', 'Steady on! Oh, this is marvellous.', 'Remarkable. Positively remarkable.', 'Do mind the pigeons.'],
  land: ['Wheels down! That was incredible!', 'Back on the ground! My legs are shaking!'],
  landPaul: ['Smooth landing, old chap.', 'Splendid. Absolutely splendid.'],
};

/* ---------------- The wings: two swept wings and a small tail fin, white and gold, attached to the cart group ---------------- */
const flWhite = new THREE.MeshStandardMaterial({ color: 0xf6f3ea, roughness: .35, metalness: .05, side: THREE.DoubleSide });
const flGold = new THREE.MeshStandardMaterial({ color: 0xe8b43a, roughness: .28, metalness: .65, side: THREE.DoubleSide });
const flWings = (() => {
  const root = new THREE.Group(); root.visible = false; root.position.set(0, 2.18, .05);
  const shape = new THREE.Shape(); // top view: x outward, y = -z (the leading edge is at the front)
  [[0, -.8], [3.7, .4], [3.7, 1.05], [0, .9]].forEach(([x, y], i) => (i ? shape.lineTo(x, y) : shape.moveTo(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: .07, bevelEnabled: false }); geo.rotateX(-Math.PI / 2); geo.translate(0, -.035, 0);
  const pivots = [];
  for (const side of [-1, 1]) {
    const pv = new THREE.Group(); pv.position.x = side * .45; const w = new THREE.Group(); w.scale.x = side; // mirrored
    const wing = new THREE.Mesh(geo, flWhite); wing.castShadow = true; w.add(wing);
    const lead = new THREE.Mesh(new THREE.BoxGeometry(3.8, .1, .1), flGold); lead.position.set(1.87, 0, -.2); lead.rotation.y = Math.atan2(1.2, 3.7) * -1; w.add(lead);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, .62), flGold); tip.position.set(3.7, 0, -.3); w.add(tip);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.9, .075, .1), flGold); stripe.position.set(1.7, 0, .52); stripe.rotation.y = Math.atan2(.1, 3.2); w.add(stripe);
    pv.add(w); pv.userData = { side, w }; root.add(pv); pivots.push(pv);
  }
  // a little tail fin at the back of the roof
  const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .2, 0, 0, -1, 0, .8, -.7, 0, .8, -.25], 3)); fg.setIndex([0, 1, 2, 0, 2, 3]); fg.computeVertexNormals();
  const fin = new THREE.Mesh(fg, flWhite); fin.position.set(0, .02, -.95); root.add(fin);
  fin.userData = {};
  root.userData = { pivots, fin }; cart.group.add(root); return root;
})();
/* Depth precision and water shimmer from the air: the camera's near plane (0.05) leaves almost no depth resolution a few hundred metres out, so coplanar water layers
   (ocean, foam, wet sand) z-fight as the cart moves, and the ocean's fine ripple normal map sparkles when seen from high up. While flying the near plane grows with the
   altitude (so the depth buffer reaches further) and the ripples fade; both go back to normal on the ground. */
const FL_NEAR0 = camera.near;
function flAir(alt) { // alt: metres above the ground or the sea, or -1 for "not flying"
  const seat = DRV.camMode !== 'chase', want = alt < 0 ? FL_NEAR0 : clamp(FL_NEAR0 + alt * .03, FL_NEAR0, seat ? .3 : 3), rip = alt < 0 ? 1 : lerp(1, .3, clamp((alt - 15) / 80, 0, 1));
  if (Math.abs(camera.near - want) > .01 * want) { camera.near = want; camera.updateProjectionMatrix(); }
  oceanRipple(rip);
}
function flWingAnim(dt) {
  const target = FL.on ? 1 : 0; FL.k += clamp(target - FL.k, -dt / .5, dt / .7); const k = FL.k; flWings.visible = k > .01; if (!flWings.visible) return;
  const eu = 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2), ef = k * k * (3 - 2 * k); // unfold overshoots a little; fold eases out
  const want = k >= 1 ? 1 : target ? eu : ef; FL.e = FL.e === undefined || k <= 0 ? want : FL.e + clamp(want - FL.e, -8 * dt, 8 * dt); // slew-limited: reversing mid-way between the two curves never jumps
  const e = Math.max(0, FL.e), flut = Math.sin(FL.t * 15) * .025 * (FL.on ? 1 : 0);
  for (const pv of flWings.userData.pivots) { const s = pv.userData.side; pv.scale.set(Math.max(.02, e), 1, 1); pv.rotation.set(0, s * (1 - e) * .95, -s * ((1 - e) * 1.5 + .07 + flut)); }
  flWings.userData.fin.scale.set(1, Math.max(.02, e), Math.max(.2, e));
}
/* wingtip streaks */
const flTrail = (() => {
  const n = 70, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 15); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: .6, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; pts.visible = false; scene.add(pts); return { pts, life: new Float32Array(n), n };
})();
function flTrailTick(dt, emit) {
  const T = flTrail, P = T.pts.geometry.attributes.position, C = T.pts.geometry.attributes.color; T.pts.visible = emit || T.life.some(l => l > 0);
  if (emit) for (const side of [-1, 1]) { const i = FL.trailI = (FL.trailI + 1) % T.n, p = new THREE.Vector3(side * 3.6, 2.2, -.5); cart.group.localToWorld(p); P.setXYZ(i, p.x, p.y, p.z); T.life[i] = 1; C.setXYZ(i, 1, .85 + Math.random() * .15, .55 + Math.random() * .4); }
  for (let i = 0; i < T.n; i++) { if (T.life[i] <= 0) { P.setXYZ(i, 0, -999, 0); continue; } T.life[i] -= dt * 1.8; const l = Math.max(0, T.life[i]); C.setXYZ(i, C.getX(i) * (1 - dt * 1.5), C.getY(i) * (1 - dt * 1.5), C.getZ(i) * (1 - dt * 1.5)); void l; }
  P.needsUpdate = true; C.needsUpdate = true;
}

/* ---------------- Deploying, flying, landing ---------------- */
/* Flight control hint (#138): shown for about 8 s on each of the first few flights (a 3 s toast is too easy to miss), then only the usual toast. Controls are unchanged: forward = climb. */
const FLH = { t: 0, key: 'ccg-fly-hints', max: 3, ms: 8000 }, flyHintEl = document.createElement('div'); flyHintEl.id = 'flyHint'; flyHintEl.setAttribute('role', 'status'); $('hud').appendChild(flyHintEl);
function flyHintHide() { clearTimeout(FLH.t); flyHintEl.classList.remove('on'); }
function flyHintShow() {
  let n = 0; try { n = +localStorage.getItem(FLH.key) || 0; } catch (e) {}
  if (n >= FLH.max) return; try { localStorage.setItem(FLH.key, String(n + 1)); } catch (e) {}
  flyHintEl.innerHTML = isTouch ? '<b>Stick forward = climb</b> · back = dive · left / right = steer · BOOST = speed' : '<b><kbd>W</kbd> / <kbd>↑</kbd> climb</b> · <kbd>S</kbd> / <kbd>↓</kbd> dive · <kbd>A</kbd> <kbd>D</kbd> steer · <kbd>Shift</kbd> boost';
  flyHintEl.classList.add('on'); clearTimeout(FLH.t); FLH.t = setTimeout(flyHintHide, FLH.ms);
}
function flightReset() { flyHintHide(); flAir(-1); FL.on = false; FL.k = 0; FL.e = 0; FL.hold = 0; flWings.visible = false; flTrail.pts.visible = false; flTrail.life.fill(0); }
function flightActive() { return FL.on; }
function flightUpdate(dt, boost) { // called from updateDrive each frame; true when flight ran this frame (the caller then returns)
  FL.t += dt; flWingAnim(dt);
  if (!FL.on) {
    if (camera.near !== FL_NEAR0 || oceanU.uRip.value !== 1) flAir(-1);
    flTrailTick(dt, false);
    if (!DRV.boat && !DRV.eject && boost && cart.v * 2.045 >= FLY_MPH && G.state === 'drive') { FL.hold += dt; if (FL.hold > .12) flightStart(); } else FL.hold = 0;
    return false;
  }
  // in the air BOOST alone is thrust (no throttle needed). Substeps of at most 1/60 s: a 10 fps phone flies exactly like a 60 fps desktop
  const n = Math.max(1, Math.ceil(dt / FL_STEP - 1e-6)), h = dt / n;
  for (let i = 0; i < n && FL.on && !DRV.eject && !DRV.boat; i++) flightStep(h, !!(keys.ShiftLeft || keys.ShiftRight), i === n - 1 ? dt : 0);
  return true;
}
function flightStart() {
  Object.assign(FL, { on: true, hold: 0, s: Math.abs(cart.v), p: .34, r: 0, grace: 2.2, air: 0, sayT: 2.2, edgeT: 0, }); FL.vy = Math.max(14, FL.s * Math.sin(FL.p)); // an immediate climb impulse
  cart.pos.y += 1.6; // and a lift, so the wheels are clear of the ground within a few frames
  endFishing(); DRV.air = 1; cart.vy = 0; camShake = Math.max(camShake, .5);
  noise(.9, .3, 2600); tone(260, .8, 'sawtooth', .05, 900); tone(520, .5, 'triangle', .06, 700, .1);
  showMsg('WINGS! 🪽', isTouch ? 'Flying! Stick forward to climb, back to dive · BOOST for speed' : 'Flying! W / ↑ climb · S / ↓ dive · A D steer · Shift boost', 3);
  flyHintShow();
  setTimeout(() => { if (FL.on) say(pick(FLY_LINES[G.pax === 'paul' ? 'paul' : 'daisy']), 2.6); }, 700);
}
function flFold(how, vyHit) { // wings away: how = 'land' | 'water' | 'crash'
  flyHintHide(); FL.on = false; DRV.air = 0; cart.vy = 0; flTrailTick(0, false); flAir(-1);
  if (how === 'crash') { FL.k = 0; FL.e = 0; flWings.visible = false; } // thrown out: they are gone in a flash
  DRV.pitch = -FL.p * .8; DRV.roll = FL.r * .9; void vyHit;
}
function flTreeHit() { // course trees, then the endless country's instanced ones; first one the cart is inside
  const x = cart.pos.x, y = cart.pos.y, z = cart.pos.z, rad = 1.3;
  for (const t of trees) { const dx = x - t.x, dz = z - t.z, d = Math.hypot(dx, dz); if (d < t.tr + rad && y - t.y < t.h) return { x: t.x, z: t.z, d, min: t.tr + rad }; }
  const lv = WLV[0], ci = Math.floor(x / lv.size), cj = Math.floor(z / lv.size);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ck = W.maps[0].get((ci + di) + ',' + (cj + dj)); if (!ck || !ck.trees) continue; for (const [tx, tz, ty, tr, th] of ck.trees) { const dx = x - tx, dz = z - tz, d = Math.hypot(dx, dz); if (d < tr + rad && y - ty < th) return { x: tx, z: tz, d, min: tr + rad }; } }
  return null;
}
/* The flight chase camera sits behind and above the cart, so at low altitude over a forest it ended up inside a canopy. If it, or its view of the cart, goes through a tree's crown, pull it toward the cart until it is clear. */
function flCamInTree(p) {
  const hit = (tx, tz, ty, cr, th) => { const d = Math.hypot(p.x - tx, p.z - tz); return d < cr + .6 && p.y > ty + th * .2 && p.y < ty + th + .6; };
  for (const t of trees) if (hit(t.x, t.z, t.y, t.cr, t.h)) return true;
  const lv = WLV[0], ci = Math.floor(p.x / lv.size), cj = Math.floor(p.z / lv.size);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ck = W.maps[0].get((ci + di) + ',' + (cj + dj)); if (!ck || !ck.trees) continue; for (const [tx, tz, ty, tr, th] of ck.trees) if (hit(tx, tz, ty, Math.max(3.5, tr * 6), th)) return true; }
  return false;
}
const _flP = new V3();
function flCamBlocked(target) { // the camera or the view of the cart (up to 85% of the way to it) passes through a crown
  for (let k = 0; k <= 4; k++) { _flP.lerpVectors(cam.pos, target, k * .2125); if (flCamInTree(_flP)) return true; }
  return false;
}
function flCamClearTrees(target) {
  const y0 = cam.pos.y;
  for (let i = 0; i < 6 && flCamBlocked(target) && cam.pos.y < y0 + 15; i++) cam.pos.y += 2.5; // first rise over the canopy
  for (let i = 0; i < 4 && flCamBlocked(target); i++) cam.pos.lerp(target, .3); // still blocked (cart deep in a forest): close in on it
}
function flightStep(dt, boost, frameDt = dt) { // physics for one substep; frameDt (the whole frame, on its last substep) drives the camera, HUD and talk
  const k = keys, F = FL, now = performance.now() / 1000;
  let pu = (k.ArrowUp || k.KeyW ? 1 : 0) - (k.ArrowDown || k.KeyS ? 1 : 0) - joy.y; // forward (W / up / stick up) = nose up, back (S / down / stick down) = nose down; joy.y is negative when pushed forward
  const br = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0) + joy.x;
  if (F.grace > 0) F.grace -= dt; F.air += dt;
  // attitude
  // the stick sets the nose angle (a light push is a shallow descent, a full push a steep dive); hands off trims to a gentle glide
  // (a gentle climb on boost), and for the first 3 s a climb-out so a takeoff always gets clear
  if (Math.abs(pu) > .12) F.p += (clamp(pu, -1, 1) * (pu < 0 ? 1 : .85) - F.p) * Math.min(1, dt * 2.2); else F.p += ((F.air < 3 ? .24 : boost ? .09 : -.14) - F.p) * Math.min(1, dt * .9);
  F.p = clamp(F.p, -1.0, 1.0);
  { // ground proximity: unless you are pushing the nose down, the cart flares near the ground so letting go always means a landing, never a crash
    const a0 = cart.pos.y - heightAt(cart.pos.x, cart.pos.z), lim = -.1 - .4 * clamp((a0 - 4) / 26, 0, 1);
    if (pu > -.12 && F.vy < 0 && F.p < lim) F.p += (lim - F.p) * Math.min(1, dt * 3);
  }
  F.r += (clamp(br, -1, 1) * .95 - F.r) * Math.min(1, dt * 3.5);
  cart.h = wrap(cart.h - F.r * 1.05 * clamp(F.s / 40, .55, 1.2) * dt);
  // speed: boost pushes, a climb costs speed and a dive gains it, otherwise drag
  F.s += ((boost ? 30 : -2) - Math.sin(F.p) * 8 - F.s * F.s * .0012) * dt; F.s = clamp(F.s, 22, 95);
  const sink = boost ? 1.2 : lerp(4.5, 1.6, clamp((F.s - 22) / 40, 0, 1)); // gliding sinks slowly, slower the faster you are
  F.vy += (F.s * Math.sin(F.p) - sink - F.vy) * Math.min(1, dt * 3);
  const hs = F.s * Math.cos(F.p), f = cartFwd();
  cart.pos.x += f.x * hs * dt; cart.pos.z += f.z * hs * dt; cart.pos.y += F.vy * dt; cart.v = F.s;
  // soft edge of the world: turn back toward the course, with a hint
  { const dx = F.center[0] - cart.pos.x, dz = F.center[1] - cart.pos.z, d = Math.hypot(dx, dz), e0 = F.radius * .85;
    if (d > e0) { const kk = clamp((d - e0) / (F.radius - e0), 0, 1.4); cart.h = lerpAngle(cart.h, Math.atan2(dx, dz), Math.min(1, dt * (.5 + 2.5 * kk))); F.edgeT -= dt; if (F.edgeT <= 0) { F.edgeT = 6; showMsg('Edge of the world', 'Turning you back toward the course', 2.2); } } }
  siFlightStep(dt); // island.js: the volcano is solid, and the lagoon island is a landing
  // the ceiling: about 120 m above the ground
  let gY = heightAt(cart.pos.x, cart.pos.z); const alt = cart.pos.y - gY;
  if (alt > F.maxAlt) { cart.pos.y = gY + F.maxAlt; F.vy = Math.min(F.vy, -1); F.p = Math.min(F.p, 0); }
  // trees
  const th = flTreeHit();
  if (th) {
    const mph = F.s * 2.045; cart.pos.x = th.x + (cart.pos.x - th.x) / (th.d || 1) * th.min; cart.pos.z = th.z + (cart.pos.z - th.z) / (th.d || 1) * th.min;
    if (F.grace > 0 || F.air < 1) { F.vy = Math.max(F.vy, 4); /* just after takeoff: slide past the trunk, climbing, no harm done */ }
    else if (mph >= 60 && (typeof ADULT === 'undefined' || ADULT.crashes)) { flFold('crash'); if (ejectCheck(F.s, 'tree')) return; } else { /* slower, or Crashes off in Settings: just a bonk */ F.s *= .55; F.vy = Math.max(F.vy, 2); camShake = Math.max(camShake, .6); sfx.bonk(); }
  }
  { const sh = solidCart({ speed: F.s }); if (sh && sh.into > 1) { // a fixed structure (solid.js): the same as a tree
    const mph = F.s * 2.045; F.vy = Math.max(F.vy, 2);
    if (F.grace <= 0 && F.air >= 1 && mph >= 60 && (typeof ADULT === 'undefined' || ADULT.crashes)) { flFold('crash'); if (ejectCheck(F.s, 'tree')) return; }
    F.s *= .55; camShake = Math.max(camShake, .6); if (performance.now() / 1000 - SOLID.hitT > .3) { SOLID.hitT = performance.now() / 1000; sfx.bonk(); } } }
  // touching down
  gY = heightAt(cart.pos.x, cart.pos.z);
  if (cart.pos.y - gY < .8 && (F.grace > 0 || F.air < 1 || F.vy >= 0)) { cart.pos.y = gY + .9; F.vy = Math.max(F.vy, 3); } // takeoff: a bump or rising hillside bounces you up, it never lands or ejects you
  else if (cart.pos.y - gY < .7) { // (only after more than a second in the air, and descending)
    const mph = F.s * 2.045, descent = Math.max(0, -F.vy), steep = F.p < -.45 && descent > 34, lvl = waterLevelAt(cart.pos.x, cart.pos.z);
    if (lvl !== null && gY < lvl) { // over water: you land as the boat
      flFold('water'); cart.pos.y = lvl; enterBoat(F.vy); cart.v = hs * .65; return;
    }
    if (mph >= 60 && steep && (typeof ADULT === 'undefined' || ADULT.crashes)) { flFold('crash'); if (ejectCheck(F.s, 'landing', F.vy)) return; } // only a hard nose-dive into the ground (nose 26°+ down, falling 76 mph+) throws you out
    if (descent > 14) dmgLand(F.vy); // a heavy landing can dent the cart (damage mode only), but you keep driving
    flFold('land'); cart.pos.y = gY; cart.v = hs; if (descent > 9) { camShake = Math.max(camShake, clamp(descent / 14, .3, 1)); sfx.thud(); }
    sfx.thud(); say(pick(FLY_LINES[G.pax === 'paul' ? 'landPaul' : 'land']), 2.2); showMsg('Touchdown!', '', 1.2); return;
  }
  // the cart, the passenger and the speech
  cart.group.position.copy(cart.pos); cart.group.rotation.set(-F.p, cart.h, F.r * .9);
  if (!frameDt) return; dt = frameDt;
  F.sayT -= dt; if (F.sayT <= 0) { F.sayT = 7 + Math.random() * 4; if (bubble.until < now) say(pick(FLY_LINES[G.pax === 'paul' ? 'paul' : 'daisy']), 2.6); }
  const nowS = now; poseGirl(paxFig(), 'ride', nowS, { air: true, lat: F.r * 1.3, accel: 0, bump: 0 }); if (MIX.active) updateMix(dt, { lookYaw: .85 });
  flTrailTick(dt, F.s > 30);
  // HUD
  DRV.boostVis = boost ? .25 : Math.max(0, (DRV.boostVis || 0) - dt);
  $('dSpeed').textContent = Math.round(F.s * 2.045); $('dSpeed').style.color = DRV.boostVis > 0 ? '#ffd24a' : ''; $('dAir').textContent = Math.round(cart.pos.y - gY) + ' m';
  $('dBoost').classList.toggle('on', DRV.boostVis > 0); $('tSprint').classList.toggle('on', !!keys.ShiftLeft);
  flAir(Math.max(0, cart.pos.y - Math.max(gY, H.coastal ? H.seaY : -1e9)));
  // camera: behind and above, or the seat
  if (DRV.camMode === 'chase') {
    const back = 11 + F.s * .05, want = cart.pos.clone().addScaledVector(f, -back); want.y += 3.6 - F.p * 4; cam.pos.lerp(want, Math.min(1, dt * 3.5)); cam.pos.y = Math.max(cam.pos.y, heightAt(cam.pos.x, cam.pos.z) + 1.5);
    flCamClearTrees(cart.pos);
    const look = cart.pos.clone().addScaledVector(f, 7); look.y += F.p * 4 + .6; const dx = look.x - cam.pos.x, dy = look.y - cam.pos.y, dz = look.z - cam.pos.z;
    cam.yaw = lerpAngle(cam.yaw, yawTo(dx, dz), Math.min(1, dt * 6)); cam.pitch = lerp(cam.pitch, Math.atan2(dy, Math.hypot(dx, dz)), Math.min(1, dt * 6)); cam.roll = lerp(cam.roll, F.r * .3, Math.min(1, dt * 4));
  } else { const seat = new V3(.3, 1.62, -.05).applyEuler(cart.group.rotation).add(cart.pos); cam.pos.copy(seat); cam.yaw = cart.h + Math.PI; cam.pitch = F.p * .7 - .06; cam.roll = -F.r * .5; }
  if (camShake > 0) { cam.pos.y += (Math.random() - .5) * camShake * .4 * shakeK(); camShake = Math.max(0, camShake - dt * 1.6); }
}
