'use strict';
// Main loop and start-up. Loaded last.

/* ---------------- Main loop ---------------- */
const clock = new THREE.Clock();
/* WebGL context loss (iOS and Android drop it under memory pressure or when the GPU resets): stop drawing, tell the player, and carry on when it comes back.
   three.js r128 rebuilds its own GPU state on 'webglcontextrestored' (programs, textures, buffers re-upload on the next render); the game state is untouched. */
const GFX = { lost: false, lostCount: 0, restoredCount: 0, msg: null };
{
  const m = GFX.msg = document.createElement('div'); m.id = 'glLost'; m.setAttribute('role', 'status'); m.setAttribute('aria-live', 'polite'); m.hidden = true; m.textContent = 'Restoring graphics…';
  m.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:100;padding:14px 22px;border-radius:14px;background:rgba(20,48,28,.92);color:#f3ead0;font:700 18px Georgia,serif;box-shadow:0 6px 24px rgba(0,0,0,.45);pointer-events:none';
  document.body.appendChild(m);
  const cv = renderer.domElement;
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); GFX.lost = true; GFX.lostCount++; m.hidden = false; }, false);
  cv.addEventListener('webglcontextrestored', () => {
    try { renderer.shadowMap.needsUpdate = true; } catch (err) {}
    GFX.lost = false; GFX.restoredCount++; m.hidden = true; clock.getDelta(); // no time jump after the pause
  }, false);
}
/* Low and Lowest draw at most 30 frames a second (saves battery and heat on phones). frameDue(now) says whether a frame should be drawn at this requestAnimationFrame time;
   it keeps a steady 30 even when the display runs at 60 or 120 Hz, and skipped frames keep the clock running, so no game time is lost.
   The physics step is fixed whatever the frame rate: the ball's flight runs in 1/60 s ticks (flightTicks), and the cart and the chase are split into steps of about 1/60 s (physSub). */
const FPSCAP = { on: !!LOWQ, hz: 30, last: -1e9, drawn: 0 };
function frameDue(now) {
  if (!FPSCAP.on) return true;
  const gap = 1000 / FPSCAP.hz;
  if (now - FPSCAP.last < gap - 3) return false; // (3 ms of slack, so a 60 Hz display still lands on every second vsync)
  FPSCAP.last = FPSCAP.last > 0 && now - FPSCAP.last < gap * 2 ? FPSCAP.last + gap : now; FPSCAP.drawn++; return true;
}
const PHYS_DT = 1 / 60;
function physSub(dt, fn) { // run fn in equal steps of about 1/60 s (only when the cap is on and a frame is long, so High is unchanged)
  const n = FPSCAP.on ? Math.min(6, Math.max(1, Math.round(dt / PHYS_DT))) : 1;
  const st = G.state, en = G.enc; for (let i = 0; i < n && G.state === st && G.enc === en; i++) fn(dt / n); // (a step that ends the state or the encounter ends the frame's loop)
}
function flightTicks(dt) { // the ball's flight in fixed 1/60 s ticks of 4 sub-steps (20 when fast-forwarding), whatever the frame rate
  G.flAcc = Math.min((G.flAcc || 0) + dt, .25); const per = G.ff ? 20 : 4; let n = 0;
  while (G.flAcc >= PHYS_DT - 1e-9 && n++ < 15 && G.state === 'flight') { G.flAcc -= PHYS_DT; for (let i = 0; i < per && G.state === 'flight'; i++) stepBall(PHYS_DT * 1.3 / 4); }
  return n;
}
function frame(now) { // (a real requestAnimationFrame always passes its timestamp; a test pump that calls frame() with none is never skipped)
  if (now !== undefined && !frameDue(now)) { requestAnimationFrame(frame); return; }
  if (GFX.lost || renderer.getContext().isContextLost()) { requestAnimationFrame(frame); return; } // paused while the GPU context is gone (isContextLost() is true a moment before the async 'webglcontextlost' event)
  // one bad frame must never end the loop: an exception here would freeze the game for good, so the next frame is always queued
  try { frameStep(); } catch (e) { if (!frame.err) frame.err = 0; if (frame.err++ < 5) console.error('frame', e); }
  requestAnimationFrame(frame);
}
/* The walk from the ball to the next shot (G.tween): an eased glide with a lift in the middle. Reduce motion: no lift. Returns the progress, 0..1. */
function walkCamStep(dt) {
  const w = G.tween; w.t += dt; const k = clamp(w.t / w.dur, 0, 1), e = k * k * (3 - 2 * k);
  cam.pos.lerpVectors(w.from.pos, w.to.pos, e); cam.pos.y += calmLift(Math.sin(e * Math.PI) * 3);
  cam.yaw = w.from.yaw + wrap(w.to.yaw - w.from.yaw) * e; cam.pitch = lerp(w.from.pitch, w.to.pitch, e); cam.roll = lerp(w.from.roll, 0, e);
  return k;
}
function frameStep() {
  const dt = Math.min(clock.getDelta(), .1);
  const t = clock.elapsedTime;
  if (G.paused) { renderer.render(scene, camera); return; } // the golf Menu (js/golfmenu.js) is open: nothing moves, nothing times out
  stateWatchdog(dt); sanityGuard();
  if (!LOAD.finished && G.state !== 'title') LOAD.finish(); // someone started a mode while the models were still loading: don't keep the screen up
  flagUpdate(t);
  surfUpdate(t); gullUpdate(t);
  rippleTex.offset.set(t * .012, t * .007); oceanU.uTime.value = t;
  if (H && H.coastal) { if (G.wantSurf && AC) { G.wantSurf = false; setSurf(true); } if (Math.random() < dt / 14) gull(); }
  { // the sun's shadow box: a fixed 104 x 104 yd box (a bigger map than before, see scene.js) centred just ahead of the viewer. Its size never changes, so nothing pops when the cart comes into view; the centre snaps to whole shadow texels, so the shadow never crawls or shimmers as the cart or camera moves.
    const f = fwdOf(cam.yaw); let cx = cam.pos.x + f.x * 35, cz = cam.pos.z + f.z * 35;
    const ts = 2 * SHADOW_HALF / sun.shadow.mapSize.x, lf = SUN_DIR.clone().negate(), lr = new V3().crossVectors(lf, new V3(0, 1, 0)).normalize(), lu = new V3().crossVectors(lr, lf); // the light's own right and up axes
    const u = cx * lr.x + cz * lr.z, v = cx * lu.x + cz * lu.z, du = Math.round(u / ts) * ts - u, dv = Math.round(v / ts) * ts - v; cx += lr.x * du + lu.x * dv; cz += lr.z * du + lu.z * dv;
    sun.target.position.set(cx, 0, cz); sun.position.set(cx + SUN_DIR.x * 300, SUN_DIR.y * 300, cz + SUN_DIR.z * 300);
  }

  if (G.state === 'aim') {
    const turn = (keys.ArrowLeft || keys.KeyA ? 1 : 0) - (keys.ArrowRight || keys.KeyD ? 1 : 0);
    if (G.meter.phase === 0) G.aimYaw += turn * (keys.ShiftLeft ? .15 : .6) * dt;
    updateMeter(dt);
    const a = aimCamFor(G.ball, G.aimYaw); cam.pos.lerp(a.pos, Math.min(1, dt * 10)); cam.yaw = lerpAngle(cam.yaw, a.yaw, dt * 10); cam.pitch = lerp(cam.pitch, a.pitch, dt * 6); cam.roll = 0;
  } else if (G.state === 'flight') {
    G.flightT = (G.flightT || 0) + dt; // real seconds in the air: a tap or Space fast-forwards after 1 s (same physics, 5x the steps per frame)
    flightTicks(dt);
    if (G.state === 'flight') flightCam(dt);
  } else if (G.state === 'cart') {
    physSub(dt, updateGoodEncounter);
  } else if (G.state === 'chase') {
    physSub(dt, updateChase);
  } else if (G.state === 'walk') {
    if (walkCamStep(dt) >= 1) enterAim();
  } else if (G.state === 'wait') {
    G.waitT -= dt; lookAtSmooth(H.pinV.clone().setY(H.pinV.y + 1), dt, 2); if (G.waitT <= 0) { G.state = 'idle'; G.afterWait(); }
  } else if (G.state === 'rwait') {
    rangeWait(dt);
  } else if (G.state === 'paul') {
    updatePaul(dt);
  } else if (G.state === 'drive') {
    physSub(dt, updateDrive);
  } else if (G.state === 'race') {
    raceFrame(dt); // Cart Race (js/race.js)
  } else if (G.state === 'title') {
    const ct = reduceMotion() ? 0 : typeof ENT !== 'undefined' && ENT.camT != null ? ENT.camT : t; // reduce motion: the title camera does not sweep // Daisy's entrance (js/entrance.js) holds the camera still while she is parked
    if (!clubTitleCam(ct)) { cam.pos.set(Math.sin(ct * .05) * 30, 14, -30); cam.yaw = Math.PI + Math.sin(ct * .05) * .3; cam.pitch = -.12; } // (Cliffside's first hole shows its clubhouse from in front of the tee)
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
  aimRing.visible = showAim;
  if (showAim && H) {
    const club = CLUBS[G.club]; const lie = (SURF[surfAt(G.ball.x, G.ball.z)] || {}).lie || 1;
    const dist = G.club === PUTTER ? Math.min(d2(G.ball, H.pinV), clubCarry(G.club)) : clubCarry(G.club) * lie;
    const f = fwdOf(G.aimYaw);
    aimRing.position.copy(G.ball).addScaledVector(f, dist); aimRing.position.y = heightAt(aimRing.position.x, aimRing.position.z) + .08;
    const sc = G.club === PUTTER ? .15 : 1 + dist / 120; aimRing.scale.setScalar(sc);
  }
  aimGuideUpdate(showAim && !!H); breakHintUpdate();

  if (H) worldUpdate(cam.pos, 6);
  skyU.time.value = t; skyDome.position.copy(cam.pos);
  mixFollow(dt);
  { // a gentle zoom while Daisy mixes a drink for you on the course
    clubUpdate(); const fovT = G.fovOverride || (G.state === 'cart' && G.enc && G.enc.phase === 'mix' && !reduceMotion() ? 40 : 62);
    if (Math.abs(camera.fov - fovT) > .02) { camera.fov = lerp(camera.fov, fovT, Math.min(1, dt * calmRate(2.5))); camera.updateProjectionMatrix(); }
  }
  chTick(dt);
  siTick(dt); onlTick(dt);
  paulFrame(dt); caddyTick(dt);
  if (famOn() && (G.state === 'cart' || (G.state === 'drive' && (MIX.active || MIX.holding || SERVE.on)))) { // Family mode: eye-level cameras while she serves or gives a ride; never looking up from the ground or from low behind her
    cam.pos.y = Math.max(cam.pos.y, heightAt(cam.pos.x, cam.pos.z) + 1.6); cam.pitch = Math.min(cam.pitch, .04);
  }
  camera.position.copy(cam.pos); camera.rotation.set(cam.pitch, cam.yaw, cam.roll);
  chaseGuideUpdate(dt);
  dmgFrame(dt);
  if (G.range) rangeTick(dt);
  tracerUpdate(dt);
  updateHud(dt); rideHudUpdate(); paulHud();
  updateGrassLight(camera);
  renderer.render(scene, camera);
}

/* ---------------- Safety net: no state may hold the game for ever ---------------- */
/* Times are simulation seconds (dt is capped per frame), so a slow machine is not mistaken for a stuck game. A state that outlives its
   limit is pushed on to where it was heading: back to aiming, or the end of the encounter. */
/* Red team: a NaN or Infinity anywhere in the cart, ball or camera spreads to every later frame (and to the audio graph, which throws on non-finite values), and the world is not
   meant to be driven 200 km out. Whatever the cause, put the thing back at a known place the next frame. */
const SANE = { lim: 2e5, warned: 0, ball: null, yaw: 0 };
function sanityGuard() {
  const bad = v => !Number.isFinite(v) || Math.abs(v) > SANE.lim, v3 = o => bad(o.x) || bad(o.y) || bad(o.z);
  let hit = '';
  if (cart.active && (v3(cart.pos) || bad(cart.v) || bad(cart.h) || bad(cart.vy))) { hit = 'cart'; cart.pos.set(0, heightAt(0, 10), 10); cart.v = 0; cart.vy = 0; cart.h = 0; if (typeof DRV !== 'undefined') { DRV.pitch = 0; DRV.roll = 0; } if (typeof FL !== 'undefined' && FL.on && typeof flightReset === 'function') flightReset(); cart.group.position.copy(cart.pos); cart.group.rotation.set(0, 0, 0); }
  else if (G.state === 'flight' && v3(G.ball)) { hit = 'ball'; G.ball.copy(G.shotFrom || H.teeV || G.ball.set(0, 0, 0)); if (G.sim) ballStop('rest'); else enterAim(); }
  // aiming (and every other state that is not the ball in flight): the ball and the aim direction go back to the last good values
  if (G.state !== 'flight') { if (v3(G.ball) || !Number.isFinite(G.aimYaw)) { hit = hit || 'aim'; if (SANE.ball) G.ball.copy(SANE.ball); else G.ball.set(0, 0, 0); G.aimYaw = Number.isFinite(SANE.yaw) ? SANE.yaw : 0; } else { if (!SANE.ball) SANE.ball = new V3(); SANE.ball.copy(G.ball); SANE.yaw = G.aimYaw; } }
  if (v3(cam.pos) || bad(cam.yaw) || bad(cam.pitch) || bad(cam.roll)) { hit = hit || 'camera'; cam.pos.set(cart.pos.x, cart.pos.y + 4, cart.pos.z + 6); cam.yaw = 0; cam.pitch = -.2; cam.roll = 0; }
  if (hit && SANE.warned++ < 5) console.warn('non-finite ' + hit + ' state - reset');
}
const STUCK = { state: '', phase: '', t: 0 };
function stateWatchdog(dt) {
  const e = G.enc, phase = e ? e.phase : '';
  if (G.state !== STUCK.state || phase !== STUCK.phase) { STUCK.state = G.state; STUCK.phase = phase; STUCK.t = 0; return; }
  STUCK.t += dt;
  const limit = { walk: 12, idle: 6, wait: 10, rwait: 10, flight: 70, cart: phase === 'menu' || MIX.asking ? 1e9 : phase === 'mix' ? 60 : 30 }[G.state];
  if (!limit || STUCK.t < limit) return;
  console.warn('stuck in', G.state, phase, '- recovering'); STUCK.t = 0;
  hideDrinkMenu(); resetMix();
  if (G.state === 'cart' && G.enc) { G.enc.phase = 'talk'; endEncounter(); return; }
  if (G.state === 'flight') { if (G.sim) ballStop('rest'); else enterAim(); return; }
  if (G.range) { rangeReset(); return; }
  if (G.holed || G.pickUp) { holeDone(); return; }
  cart.active = false; cart.group.visible = false; enterAim();
}

/* The mid-round scorecard compared the par of every hole with the score so far: show par for the holes played only. */
{
  const baseHoleDone = holeDone;
  holeDone = function () {
    baseHoleDone();
    try {
      let par = 0; curHoles().forEach((h, i) => { if (G.scores[i] != null) par += h.par; });
      const rows = $('cardBody').querySelectorAll('table.sc tr'), cells = rows.length ? rows[rows.length - 1].querySelectorAll('td') : [];
      if (cells.length > 1) cells[1].textContent = par;
    } catch (err) { console.error('scorecard', err); }
  };
}
syncResume(); // ui.js loads before range.js (DIFFS), so the title's Resume button is set here
/* Auto quality: if the first few seconds on the title screen average under ~20 fps, remember Low for the next start and drop the pixel ratio now. */
if (QUALITY === 'auto' && !LOWEST) { // (a first slow start drops to Low; a slow start on Low drops to Lowest)
  const qw = { n: 0, sum: 0, last: 0 };
  const watch = now => {
    if (qw.last && G.state === 'title') { qw.sum += now - qw.last; qw.n++; } qw.last = now;
    if (qw.n < 90) { if (now < 15000) requestAnimationFrame(watch); return; }
    if (qw.sum / qw.n > 50) { try { localStorage.setItem('ccg-autolow', LOWQ ? '2' : '1'); } catch (e) {} renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); FPSCAP.on = true; }
  };
  setTimeout(() => requestAnimationFrame(watch), 2000);
}
loadHole(0); G.ball.set(0, heightAt(0, 0) + BALL_R, 0);
/* The first frame compiles the shaders and uploads the textures, which holds the main thread for a while: let the loading screen say so (and paint) before it, and take it down after. */
if (window.BOOT) BOOT.set(.85, 'Painting the course…');
requestAnimationFrame(() => requestAnimationFrame(now => { frame(now); setTimeout(() => LOAD.start(), 0); })); // reveal the title; fetch the cart, Daisy and her voice in the background
setTimeout(() => LOAD.start(), 25000); // a hidden tab gets no animation frames: don't leave the models unrequested
// debug/test hook
window.__golf = { FPSCAP, GFX, G, cart, player, keys, caddy: CADDY, caddySet, hit, swingPress, cam, scene, renderer, W, WLV, worldUpdate, endlessLand };
