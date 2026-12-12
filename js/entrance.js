'use strict';
// Daisy's title-screen entrance (#105): once the models are loaded and the title is idle, she drives up in her cart, honks, says a short recorded line
// and parks in the background. It never blocks the menu (the overlay is untouched; Quick round is tappable from the first frame), plays once per visit
// (page load), and any tap or key skips straight to the parked pose. Reduced motion: she is simply parked (no drive-in). Mute and the voice switch are
// respected by speak() / tone(). Family mode uses her Family line and outfit (famApply() has already swapped both). Only recorded clips are used.
// Loaded after family.js, before main.js; runs its own light rAF loop, and does nothing outside state 'title'.

const ENT = { leave: false, parkT: 0, hl: 0, scale: 1, warm: false, camT: null, played: false, state: 'wait', t: 0, wait: 0, start: null, spot: null, h0: 0, h1: 0, len: 1, said: false, honked: false, last: 0, shown: false, capUntil: 0 };
const ENT_LINE = { chaos: 'Cart girl at your service! What are we having?', family: 'Cart coming through!' }; // both are recorded Kokoro lines (tools/daisy_lines.json)
const ENT_MS = 3300; // drive-in time
{
  const cap = document.createElement('div'); cap.id = 'entCaption'; cap.className = 'hidden'; cap.setAttribute('aria-hidden', 'true');
  const st = document.createElement('style');
  st.textContent = `#entCaption { position: fixed; z-index: 4; max-width: min(220px, 56vw); padding: 6px 11px; background: #fff; color: #222; border-radius: 14px; font: 700 calc(14px * var(--ts, 1))/1.25 var(--body); box-shadow: 0 4px 14px rgba(0,0,0,.35); pointer-events: none; text-align: center; }
#entCaption::after { content: ""; position: absolute; border: 8px solid transparent; }
#entCaption.above { transform: translate(-50%, -100%); } #entCaption.above::after { left: 50%; bottom: -8px; margin-left: -8px; border-top-color: #fff; border-bottom: 0; }
#entCaption.below { transform: translate(-50%, 0); } #entCaption.below::after { left: 50%; top: -8px; margin-left: -8px; border-bottom-color: #fff; border-top: 0; }
#entCaption.right { transform: translate(0, -50%); } #entCaption.right::after { top: 50%; left: -8px; margin-top: -8px; border-right-color: #fff; border-left: 0; }
#entCaption.left { transform: translate(-100%, -50%); } #entCaption.left::after { top: 50%; right: -8px; margin-top: -8px; border-left-color: #fff; border-right: 0; }
#entCaption .who { display: block; font: 700 calc(10px * var(--ts, 1)) var(--display); color: var(--pink); letter-spacing: .6px; text-transform: uppercase; }`;
  document.head.appendChild(st); document.body.appendChild(cap);
}
const entEl = () => document.getElementById('entCaption');
const entLine = () => (famOn() ? ENT_LINE.family : ENT_LINE.chaos);
const entIdle = () => G.state === 'title' && LOAD.ready && FAMILY.chosen && $('modePick').classList.contains('hidden') && !sheetOpen() && !document.hidden;

// where on the screen the cart parks: the roomiest free area around the title panel (left / right gap, or the strip under it)
const entY0 = () => heightAt(0, 12); // the tee-box height: a flat plane near the action keeps the maths stable on this hilly, coastal hole
function entGroundAt(sx, sy) { // screen point -> where its ray meets that plane
  const vw = innerWidth, vh = innerHeight, o = camera.position.clone(), d = new V3(sx / vw * 2 - 1, 1 - sy / vh * 2, .5).unproject(camera).sub(o).normalize();
  if (d.y > -.02) return null; const t = (entY0() - o.y) / d.y; return o.clone().addScaledVector(d, t);
}
const entPanel = () => (document.querySelector('#title .tmain') || document.body).getBoundingClientRect();
const entFacing = (q, sx) => wrap(Math.atan2(camera.position.x - q.x, camera.position.z - q.z) + (sx < innerWidth * .5 ? .75 : -.75)); // three-quarter view towards the camera
function entRect(q, h, sc) { // the screen box of the cart as drawn (visible meshes only: it carries hidden props and spare parts) if parked at q, heading h, scale sc
  cart.group.visible = true; cart.group.scale.setScalar(sc); cart.pos.set(q.x, heightAt(q.x, q.z), q.z); cart.h = h; placeCart(); cart.group.updateMatrixWorld(true);
  const bx = new THREE.Box3(); cart.group.traverseVisible(o => { if (o.isMesh) bx.expandByObject(o); }); if (bx.isEmpty()) return null;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const x of [bx.min.x, bx.max.x]) for (const y of [bx.min.y, bx.max.y]) for (const z of [bx.min.z, bx.max.z]) { const p = project(new V3(x, y, z)); x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  return { x0, x1, y0, y1 };
}
function entCover(r) { // pixels of that box hidden behind the menu panel, and cut off by the screen edge
  const vw = innerWidth, vh = innerHeight, pn = entPanel(), a = (u0, u1, v0, v1) => Math.max(0, Math.min(r.x1, u1) - Math.max(r.x0, u0)) * Math.max(0, Math.min(r.y1, v1) - Math.max(r.y0, v0));
  return { under: a(pn.left - 3, pn.right + 3, pn.top - 3, pn.bottom + 3), off: (r.x1 - r.x0) * (r.y1 - r.y0) - a(0, vw, 0, vh) };
}
function entFitAt(fx, fy) { // try a screen point for the wheels: nudge the cart in from the edges, lift it off the bottom, squeeze it (to 0.6x) if the free area is still too small
  const vw = innerWidth, vh = innerHeight, pn = entPanel(); let sc = 1, q = null, r = null, h = 0;
  for (let i = 0; i < 14; i++) {
    const g = entGroundAt(fx, fy); if (!g) { q = null; break; } g.y = heightAt(g.x, g.z); q = g; h = entFacing(q, fx); r = entRect(q, h, sc); if (!r) { q = null; break; }
    if (r.y1 > vh - 4) { fy -= (r.y1 - (vh - 4)) + 1; continue; } // the near wheels hang below the edge: move her away from the camera a little
    if (r.x0 < 3) { fx += (3 - r.x0) + 1; continue; } if (r.x1 > vw - 3) { fx -= (r.x1 - (vw - 3)) + 1; continue; }
    const cv = entCover(r); if (cv.under > 1) { const free = Math.max(20, (vh - 4) - (pn.bottom + 4)); sc *= clamp(free / (r.y1 - r.y0) * .97, .6, .95); continue; }
    break;
  }
  const cv = r ? entCover(r) : { under: 1e9, off: 1e9 };
  return { q, fx, fy, sc, h, r, covered: !r || cv.under > 1 || cv.off > 1, area: r ? (r.x1 - r.x0) * (r.y1 - r.y0) : 0 };
}
function entPickSpot() {
  const vw = innerWidth, vh = innerHeight, p = entPanel();
  // candidate screen points for the cart's WHEELS (its feet): a side gap, or the strip under the panel
  const cands = [ { x: p.left * .42, y: vh * .8 }, { x: vw - (vw - p.right) * .42, y: vh * .8 }, { x: vw / 2, y: vh - 6 } ];
  camera.updateMatrixWorld(true);
  const y0 = entY0();
  const bad = q => { const hy = heightAt(q.x, q.z); return trees.some(t => Math.hypot(q.x - t.x, q.z - t.z) < t.tr + 3) || surfAt(q.x, q.z) === 'water' || hy < y0 - 2 || hy > y0 + 5; };
  let best = null; // fit each candidate, then take the one that is dry and level, not covered or cropped, and shows the biggest cart (the sea is on one side of this hole)
  for (const k of cands) { const f = entFitAt(k.x, k.y); if (!f.q) continue; const c = (bad(f.q) ? 1e9 : 0) + (f.covered ? 1e6 : 0) - f.area; if (!best || c < best.c) best = { f, c, k }; }
  const f = best ? best.f : null; let spot = f ? f.q : (entGroundAt(vw / 2, vh - 6) || new V3(-8, y0, 14));
  for (let k = 0; k < 12 && bad(spot); k++) { spot.x *= .78; spot.z += 1.5; } // still no good: slide toward the tee until it is level, dry ground
  spot.y = heightAt(spot.x, spot.z);
  const sx = f ? f.fx : vw / 2, sy = f ? f.fy : vh - 6;
  // she starts off screen on the same side, level with the spot
  const sideX = sx < vw * .5 ? -.35 * vw : 1.35 * vw, start = entGroundAt(sideX, sy) || spot.clone().add(new V3(-40, 0, 0));
  start.y = heightAt(start.x, start.z);
  return { spot, start, sx, sy, scale: f ? f.sc : 1, covered: f ? f.covered : false };
}
function entFit(pick) { // apply the fitted pose chosen by entPickSpot
  ENT.scale = pick.scale; ENT.covered = pick.covered; ENT.h1 = entFacing(ENT.spot, ENT.sx); cart.group.scale.setScalar(ENT.scale);
}
function entPark() { // the final pose: parked three-quarters on to the camera, Daisy seated and looking at it
  const s = ENT.spot; cart.pos.copy(s); cart.v = 0; cart.h = ENT.h1; placeCart(); cart.wheels.forEach(w => { w.rotation.z = 0; });
  poseGirl(cart.girl, 'sit', performance.now() / 1000); if (cart.wheelMesh) cart.wheelMesh.rotation.z = 0;
}
function entSay() {
  if (ENT.said) return; ENT.said = true; const line = entLine();
  speak(line, 'happy'); // respects Mute and the voice switch; a recorded clip (or silence if audio is still locked)
  const el = entEl(); el.innerHTML = ''; const w = document.createElement('span'); w.className = 'who'; w.textContent = 'Daisy'; el.append(w, line.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').trim());
  el.classList.remove('hidden'); ENT.capUntil = performance.now() / 1000 + 3.5;
}
function entWarm() { // compile the cart's shaders and upload its textures before she first draws: otherwise the first drive-in frames stall for ~100-240 ms
  if (ENT.warm) return; ENT.warm = true;
  try {
    renderer.compile(scene, camera); // walks every object, visible or not
    cart.group.traverse(o => { for (const m of (o.material ? [].concat(o.material) : [])) for (const k in m) { const v = m[k]; if (v && v.isTexture) renderer.initTexture(v); } });
  } catch (e) { console.warn('entrance warm-up skipped:', e && e.message); }
}
function entUnscale() { ENT.scale = 1; cart.group.scale.setScalar(1); } // the cart is shared with every game mode: always give it back at full size
function entBegin() {
  ENT.camT = clock.elapsedTime; // hold the slow title orbit still, so the parked cart stays where it was put
  seatGirl(); cart.group.visible = true; cart.active = false; cart.girl.visible = true; // seated and shown first, so the fit below measures the cart as it will be drawn
  const pick = entPickSpot(); ENT.spot = pick.spot; ENT.start = pick.start; ENT.sx = pick.sx; ENT.sy = pick.sy;
  ENT.h0 = Math.atan2(ENT.spot.x - ENT.start.x, ENT.spot.z - ENT.start.z);
  ENT.len = Math.hypot(ENT.spot.x - ENT.start.x, ENT.spot.z - ENT.start.z);
  ENT.played = true; ENT.t = 0; ENT.said = false; ENT.honked = false;
  seatGirl(); cart.group.visible = true; cart.active = false; cart.girl.visible = true; ENT.shown = true; entFit(pick); ENT.leave = ENT.scale < .7 || ENT.covered; ENT.parkT = 0; // a cart squeezed to a speck (tiny phones: the strip under the menu is too short) drives off after the line instead of parking as a dot
  if (reduceMotion()) { ENT.state = 'park'; entPark(); entSay(); return; } // reduced motion: a static pose, no drive-in
  ENT.state = 'drive'; cart.pos.copy(ENT.start); cart.h = ENT.h0; placeCart();
}
function entReplace() { // the title scene changed course while she is parked: park her again on the new ground
  if (ENT.state !== 'park' || !ENT.shown) return;
  const pick = entPickSpot(); ENT.spot = pick.spot; ENT.start = pick.start; ENT.sx = pick.sx; ENT.sy = pick.sy; entFit(pick); entPark();
}
function entFinishLeave() { cart.group.visible = false; cart.v = 0; entUnscale(); ENT.shown = false; ENT.state = 'done'; entEl().classList.add('hidden'); }
function entEnd(hide) { // leaving the title (or skipping): stop the voice and the caption
  ENT.state = 'done'; entEl().classList.add('hidden'); try { stopClip(); if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {}
  if (hide && ENT.shown) { cart.group.visible = false; cart.v = 0; ENT.shown = false; }
  if (hide || G.state !== 'title') entUnscale();
}
function entSkip(hide) {
  if (ENT.state === 'leave') { entFinishLeave(); return; } // any tap or key: jump to the parked pose (or hide the cart if a game mode is starting)
  if (ENT.state === 'drive') { ENT.state = 'park'; entPark(); entEl().classList.add('hidden'); try { stopClip(); if (window.speechSynthesis) speechSynthesis.cancel(); } catch (e) {} ENT.said = true; }
  if (hide) entEnd(true);
}
function entLoop(now) {
  requestAnimationFrame(entLoop);
  const dt = Math.min(.1, (now - (ENT.last || now)) / 1000); ENT.last = now; const t = now / 1000;
  if (ENT.state === 'done') return;
  if (G.state !== 'title') { ENT.camT = null; entUnscale(); if (ENT.shown && !cart.active) { cart.group.visible = false; cart.v = 0; } if (ENT.state !== 'wait') entEnd(false); else ENT.state = 'done'; ENT.shown = false; return; }
  if (ENT.state === 'wait') {
    if (ENT.played || !entIdle()) { ENT.wait = 0; return; }
    if (!ENT.warm) entWarm(); // while the title is idle, so the stall lands before anything moves
    ENT.wait += dt; if (ENT.wait > .6) entBegin(); return;
  }
  if (ENT.state === 'drive') {
    ENT.t += dt; const k = clamp(ENT.t / (ENT_MS / 1000), 0, 1), e = 1 - Math.pow(1 - k, 3), h0 = cart.h;
    cart.pos.lerpVectors(ENT.start, ENT.spot, e); cart.pos.y = heightAt(cart.pos.x, cart.pos.z);
    const sm = clamp((k - .62) / .38, 0, 1); cart.h = wrap(ENT.h0 + wrap(ENT.h1 - ENT.h0) * sm * sm * (3 - 2 * sm)); // turn in to the parked heading over the last third
    cart.v = (1 - k) * (ENT.len / (ENT_MS / 1000)) * 3; placeCart(); cart.wheels.forEach(w => { w.rotation.x += cart.v * dt / .3; }); trackTurn(h0, dt);
    poseGirl(cart.girl, 'sit', t);
    if (!ENT.honked && k > .55) { ENT.honked = true; sfx.horn(); setTimeout(() => { if (G.state === 'title') sfx.horn(); }, 260); }
    if (k >= 1) {
      if (ENT.leave) { ENT.state = 'leave'; ENT.t = 0; ENT.hl = cart.h; entSay(); } // no room to park clear of the menu (#177): she drives through and straight back out, never sitting parked over or behind the panel
      else { ENT.state = 'park'; cart.v = 0; entPark(); entSay(); }
    }
  } else if (ENT.state === 'park') {
    if (t - (ENT.poseT || 0) > .08) { ENT.poseT = t; poseGirl(cart.girl, 'sit', t); const u = cart.girl.userData; if (u) { u.lookYaw = .3 * Math.sin(t * .8); u.lookPitch = 0; u.lookT = t; } } // a gentle idle at ~12 Hz keeps the parked cart cheap (Low quality)
    if (ENT.capUntil && t > ENT.capUntil) { ENT.capUntil = 0; entEl().classList.add('hidden'); }
    if (ENT.leave) { if (!ENT.parkT) ENT.parkT = t; if (t - ENT.parkT > 3.8) { if (reduceMotion()) entFinishLeave(); else { ENT.state = 'leave'; ENT.t = 0; ENT.hl = cart.h; } } }
  } else if (ENT.state === 'leave') { // too small to sit parked: she drives back off the way she came
    ENT.t += dt; const k = clamp(ENT.t / 1.8, 0, 1), h0 = cart.h, want = Math.atan2(ENT.start.x - ENT.spot.x, ENT.start.z - ENT.spot.z);
    cart.h = wrap(ENT.hl + wrap(want - ENT.hl) * clamp(k * 3, 0, 1)); cart.pos.lerpVectors(ENT.spot, ENT.start, k * k); cart.pos.y = heightAt(cart.pos.x, cart.pos.z);
    cart.v = k * 8; placeCart(); cart.wheels.forEach(w => { w.rotation.x += cart.v * dt / .3; }); trackTurn(h0, dt); poseGirl(cart.girl, 'sit', t);
    if (k >= 1) entFinishLeave();
  }
  // the caption stays beside the cart and clear of the menu panel: above, below, to the right or to the left, whichever fits
  const el = entEl(); if (!el.classList.contains('hidden') && ENT.spot) {
    const vw = innerWidth, vh = innerHeight, pn = (document.querySelector('#title .tmain') || document.body).getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
    const foot = project(cart.pos), top = project(new V3(cart.pos.x, cart.pos.y + 2.6, cart.pos.z)), cx = foot.x, cy = (foot.y + top.y) / 2, ch = Math.abs(foot.y - top.y) + 6, cw = ch * 1.3;
    const opts = [['above', cx - w / 2, top.y - h - 8], ['below', cx - w / 2, foot.y + 10], ['right', cx + cw / 2 + 10, cy - h / 2], ['left', cx - cw / 2 - 10 - w, cy - h / 2]];
    const fits = o => o[1] >= 4 && o[2] >= 4 && o[1] + w <= vw - 4 && o[2] + h <= vh - 4 && !(o[1] < pn.right + 2 && o[1] + w > pn.left - 2 && o[2] < pn.bottom + 2 && o[2] + h > pn.top - 2);
    const pick = opts.find(fits); if (!pick) { el.classList.add('hidden'); return; } // no clear room (tiny landscape): the voice carries it, nothing covers the menu
    const dx = pick[1] < 4 ? 4 - pick[1] : Math.min(0, vw - 4 - (pick[1] + w)), side = pick[0] === 'right' || pick[0] === 'left';
    el.className = pick[0]; const ax = side ? (pick[0] === 'right' ? pick[1] : pick[1] + w) : pick[1] + w / 2 + dx, ay = side ? pick[2] + h / 2 : pick[0] === 'above' ? pick[2] + h : pick[2];
    el.style.left = ax + 'px'; el.style.top = ay + 'px';
  }
}
// any tap or key skips; starting a game mode also hides her (Free drive and Time Trial place the cart themselves)
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, e => {
  if (ENT.state === 'wait' || ENT.state === 'done') return;
  const b = e.target && e.target.closest ? e.target.closest('#quickBtn, #startBtn, #resumeBtn, #rangeBtn') : null;
  if (e.target && e.target.closest && e.target.closest('#title .tmain .go')) entUnscale(); // starting any mode (Free drive and Time Trial included) gets the cart at full size
  entSkip(!!b || (ev === 'keydown' && (e.code === 'Space' || e.code === 'Enter')));
}, true));
requestAnimationFrame(entLoop);
window.ENT = ENT;
