'use strict';
// Main loop and start-up. Loaded last.

/* ---------------- Main loop ---------------- */
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), .1);
  const t = clock.elapsedTime;
  if (flag) flag.rotation.y = Math.sin(t * 2) * .35;
  rippleTex.offset.set(t * .012, t * .007); oceanTex.offset.set(t * .004, t * .0025);
  if (H && H.coastal) { if (G.wantSurf && AC) { G.wantSurf = false; setSurf(true); } if (Math.random() < dt / 14) gull(); } grassWind.value = t;
  { // keep the sun's shadow box centred just ahead of the viewer
    const f = fwdOf(cam.yaw), cx = Math.round(cam.pos.x + f.x * 35), cz = Math.round(cam.pos.z + f.z * 35);
    sun.target.position.set(cx, 0, cz); sun.position.set(cx + SUN_DIR.x * 300, SUN_DIR.y * 300, cz + SUN_DIR.z * 300);
  }

  if (G.state === 'aim') {
    const turn = (keys.ArrowLeft || keys.KeyA ? 1 : 0) - (keys.ArrowRight || keys.KeyD ? 1 : 0);
    if (G.meter.phase === 0) G.aimYaw += turn * (keys.ShiftLeft ? .15 : .6) * dt;
    updateMeter(dt);
    const a = aimCamFor(G.ball, G.aimYaw); cam.pos.lerp(a.pos, Math.min(1, dt * 10)); cam.yaw = lerpAngle(cam.yaw, a.yaw, dt * 10); cam.pitch = lerp(cam.pitch, a.pitch, dt * 6); cam.roll = 0;
  } else if (G.state === 'flight') {
    const steps = 4; for (let i = 0; i < steps && G.state === 'flight'; i++) stepBall(dt * 1.3 / steps);
    if (G.state === 'flight') lookAtSmooth(G.ball, dt, 4);
  } else if (G.state === 'cart') {
    updateGoodEncounter(dt);
  } else if (G.state === 'chase') {
    updateChase(dt);
  } else if (G.state === 'walk') {
    const w = G.tween; w.t += dt; const k = clamp(w.t / w.dur, 0, 1); const e = k * k * (3 - 2 * k);
    cam.pos.lerpVectors(w.from.pos, w.to.pos, e); cam.pos.y += Math.sin(e * Math.PI) * 3;
    cam.yaw = w.from.yaw + wrap(w.to.yaw - w.from.yaw) * e; cam.pitch = lerp(w.from.pitch, w.to.pitch, e); cam.roll = lerp(w.from.roll, 0, e);
    if (k >= 1) enterAim();
  } else if (G.state === 'wait') {
    G.waitT -= dt; lookAtSmooth(H.pinV.clone().setY(H.pinV.y + 1), dt, 2); if (G.waitT <= 0) { G.state = 'idle'; G.afterWait(); }
  } else if (G.state === 'rwait') {
    rangeWait(dt);
  } else if (G.state === 'paul') {
    updatePaul(dt);
  } else if (G.state === 'drive') {
    updateDrive(dt);
  } else if (G.state === 'title') {
    cam.pos.set(Math.sin(t * .05) * 30, 14, -30); cam.yaw = Math.PI + Math.sin(t * .05) * .3; cam.pitch = -.12;
  }

  // keep the grass patch centred on whoever is moving
  if (H && G.state !== 'title') streamGrass(G.state === 'drive' ? cart.pos : G.state === 'chase' ? player.pos : cam.pos, Math.ceil(CLUMPS / 8));
  // a cart that is driving off after an encounter
  if (cart.active === 'leaving') {
    cartDrive(dt); poseGirl(cart.girl, 'sit', t); cart.leaveT -= dt;
    if (cart.leaveT <= 0 || d2(cart.pos, cart.target) < 3) { cart.active = false; cart.group.visible = false; }
  }
  // engine sound
  if (engGain && AC) {
    const vis = cart.group.visible; const dist = vis ? cam.pos.distanceTo(cart.pos) : 999;
    const vol = vis ? clamp(.12 - dist / 400, 0, .12) * (.4 + Math.abs(cart.v) / 12) * (G.state === 'drive' && DRV.air > 0 ? 1.3 : 1) : 0;
    engGain.gain.setTargetAtTime(vol, AC.currentTime, .1); engOsc.frequency.setTargetAtTime(55 + Math.abs(cart.v) * 9, AC.currentTime, .1);
  }

  // ball & aim guide
  ballMesh.position.copy(G.ball); ballMesh.visible = !!H && !G.ballHidden;
  const showAim = G.state === 'aim';
  aimRing.visible = showAim; aimDots.forEach(d => d.visible = showAim);
  if (showAim && H) {
    const club = CLUBS[G.club]; const lie = (SURF[surfAt(G.ball.x, G.ball.z)] || {}).lie || 1;
    const dist = G.club === PUTTER ? Math.min(d2(G.ball, H.pinV), club.carry) : club.carry * lie;
    const f = fwdOf(G.aimYaw);
    aimRing.position.copy(G.ball).addScaledVector(f, dist); aimRing.position.y = heightAt(aimRing.position.x, aimRing.position.z) + .08;
    const sc = G.club === PUTTER ? .15 : 1 + dist / 120; aimRing.scale.setScalar(sc);
    aimDots.forEach((d, i) => { d.position.copy(G.ball).addScaledVector(f, dist * (i + 1) / (aimDots.length + 1)); d.position.y = heightAt(d.position.x, d.position.z) + .07; d.scale.setScalar(G.club === PUTTER ? .2 : .6 + dist * (i + 1) / (aimDots.length + 1) / 60); });
  }

  if (H) worldUpdate(cam.pos, 6);
  popTick(dt, t);
  skyU.time.value = t; skyDome.position.copy(cam.pos);
  mixFollow(dt);
  { // a gentle zoom while Daisy mixes a drink for you on the course
    const fovT = G.state === 'cart' && G.enc && G.enc.phase === 'mix' ? 40 : 62;
    if (Math.abs(camera.fov - fovT) > .02) { camera.fov = lerp(camera.fov, fovT, Math.min(1, dt * 2.5)); camera.updateProjectionMatrix(); }
  }
  paulFrame(dt);
  camera.position.copy(cam.pos); camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
  dmgFrame(dt);
  if (G.range) rangeTick(dt);
  tracerUpdate(dt);
  updateHud(dt); paulHud();
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
loadHole(0); G.ball.set(0, heightAt(0, 0) + BALL_R, 0);
requestAnimationFrame(frame);
// debug/test hook
window.__golf = { G, cart, player, keys, hit, swingPress, cam, scene, renderer, W, WLV, worldUpdate, endlessLand };
