'use strict';
// Shot feedback (#47): a one-time swing-meter tutorial, a follow camera that keeps the ball and its landing spot in view,
// a live carry readout, and a water-aware auto-club (carry, not total, when there's water in front). Loaded after wind.js.

/* ---------------- Swing-meter tutorial: shown on the very first swing, once (localStorage, in try/catch) ---------------- */
const TUT_KEY = 'ccg-swing-tut';
let tutSeen = false; try { tutSeen = localStorage.getItem(TUT_KEY) === '1'; } catch (e) {}
const tutEl = document.createElement('div'); tutEl.id = 'swingTut'; tutEl.setAttribute('role', 'note');
const tutTap = () => (isTouch ? 'Tap SWING' : 'Press Space');
tutEl.innerHTML = `<b>Your first swing</b><ol><li data-p="0">${tutTap()} to start the needle</li><li data-p="1">${isTouch ? 'Tap' : 'Press'} again to lock POWER</li><li data-p="2">${isTouch ? 'Tap' : 'Press'} in the WHITE zone to keep it straight</li></ol>`;
$('meterWrap').append(tutEl); // below the bar and its caption, so it never sits over the ball (css/golfmenu.css shows only the current step)
function swingTutUpdate() { // called every frame from updateHud
  const show = !tutSeen && G.state === 'aim' && !G.pturn;
  tutEl.style.display = show ? 'block' : 'none'; if (!show) return;
  tutEl.querySelectorAll('li').forEach(li => li.classList.toggle('on', +li.dataset.p === G.meter.phase));
}
function swingTutDone() { if (tutSeen || G.pturn) return; tutSeen = true; try { localStorage.setItem(TUT_KEY, '1'); } catch (e) {} }

/* ---------------- Landing prediction, marker and carry readout ---------------- */
function predictLanding(s, from) { // same air physics as stepBall (no trees): where does this shot first touch the ground?
  const p = G.ball.clone(), v = s.vel.clone(), side = s.side, wa = windAccel(), dt = 1 / 30;
  for (let i = 0; i < 600; i++) {
    v.x += (side.x + wa.x) * dt; v.z += (side.z + wa.z) * dt; v.y += (side.y - GRAV) * dt; p.addScaledVector(v, dt);
    const gy = heightAt(p.x, p.z) + BALL_R; if (p.y <= gy && v.y < 0) { p.y = gy; return p; }
  } return null;
}
const landMark = new THREE.Mesh(new THREE.RingGeometry(1.2, 1.7, 28), new THREE.MeshBasicMaterial({ color: 0xfff1a8, transparent: true, opacity: .75, depthWrite: false, depthTest: false }));
landMark.rotation.x = -Math.PI / 2; landMark.renderOrder = 6; landMark.visible = false; scene.add(landMark);
const carryEl = document.createElement('div'); carryEl.id = 'carryRead'; carryEl.setAttribute('aria-live', 'off'); $('hud').appendChild(carryEl);
function shotFeelUpdate() { // HUD side: marker + readout, every frame
  swingTutUpdate();
  const s = G.sim, fly = G.state === 'flight' && s && !s.putt;
  if (fly && (s.pred === undefined || (s.tree && !s.predTree))) { s.predTree = s.tree; s.pred = predictLanding(s, G.shotFrom); }
  const showL = fly && s.pred && !s.landed;
  landMark.visible = !!showL; if (showL) { landMark.position.set(s.pred.x, s.pred.y + .15, s.pred.z); landMark.scale.setScalar(1 + .06 * d2(cam.pos, s.pred) / 10); }
  if (G.state === 'flight' && s && !s.putt) { const c = s.landed ? s.carry : d2(G.ball, G.shotFrom); carryEl.textContent = 'Carry ' + Math.round(c) + ' yd' + (s.pred && !s.landed ? ' · lands ~' + Math.round(d2(s.pred, G.shotFrom)) : ''); carryEl.classList.add('on'); }
  else carryEl.classList.remove('on');
}

/* ---------------- Follow camera: trails the ball and looks between it and where it will land ---------------- */
function flightCam(dt) {
  const s = G.sim; let b = G.ball; if (!s) return lookAtSmooth(b, dt, 4);
  if (reduceMotion()) { b = b.clone(); if (G.shotFrom) b.y = G.shotFrom.y + (b.y - G.shotFrom.y) * .3; } // reduce motion: the camera follows only 30% of the ball's height (less bob up and down with the arc) and eases slowly
  if (s.pred === undefined || (s.tree && !s.predTree)) { s.predTree = s.tree; s.pred = predictLanding(s, G.shotFrom); }
  const L = s.pred && !s.landed ? s.pred : b, ahead = L.clone().sub(G.shotFrom).setY(0), len = ahead.length();
  if (s.putt || len < 6) return lookAtSmooth(b, dt, 4);
  ahead.divideScalar(len); const out = d2(b, G.shotFrom);
  if (out < 18) return lookAtSmooth(b.clone().addScaledVector(ahead, 10), dt, 4); // the first moments: stay on the tee, looking down the shot
  const trail = b.clone().addScaledVector(ahead, -15); trail.y = Math.max(heightAt(trail.x, trail.z) + 2.4, b.y + 3.2);
  cam.pos.lerp(trail, Math.min(1, dt * calmRate(2.2)));
  const k = s.landed ? 0 : clamp(d2(b, L) / (len + 1), 0, 1) * .6, look = b.clone().lerp(L, k);
  lookAtSmooth(look, dt, 5);
}

/* ---------------- Water-aware auto-club ---------------- */
function waterAhead(from, toX, toZ, maxD) { // is there water on the line from `from` to (toX,toZ) within maxD yards? returns the far edge distance, or 0
  const dx = toX - from.x, dz = toZ - from.z, L = Math.hypot(dx, dz) || 1; let last = 0;
  for (let d = 4; d <= Math.min(L, maxD); d += 2) if (surfAt(from.x + dx / L * d, from.z + dz / L * d) === 'water') last = d;
  return last ? last + 2 : 0;
}
