'use strict';
// Wind and putting break (#44). A gentle per-hole wind (0-12 mph, seeded per hole) pushes the ball in the air; each green has a subtle tilt
// that bends putts, shown by a few small arrows on the green. Loaded after paul.js; golf.js / paul.js call these at run time.
//   H.wind = { mph, yaw, x, z }  x,z = unit vector the wind blows TOWARD      H.tilt = { x, z, g }  unit downhill direction + slope (rise/run)
const WIND_ACC = .07;                         // yd/s^2 of push per mph, on Normal / Pro (Easy is lighter)
const WIND_EASY = .5, TILT_EASY = .6;         // Easy scales
const windScale = () => (G.diff === 'easy' ? WIND_EASY : 1);
const tiltScale = () => (G.diff === 'easy' ? TILT_EASY : 1);
const CALM = { mph: 0, yaw: 0, x: 0, z: 0 };
const windOf = () => (H && H.wind) || CALM;
function holeEnv(courseKey, hole) { // call after loadHole(): seeds wind and green tilt for this hole (same every visit)
  let s = 7919; for (const c of String(courseKey) + ':' + hole) s = (s * 31 + c.charCodeAt(0)) | 0;
  const r = rng(Math.abs(s) + (H.seed || 0) * 131);
  const mph = Math.max(H.minWind || 0, Math.round(12 * Math.pow(r(), 1.15))), yaw = r() * Math.PI * 2, f = fwdOf(yaw);
  H.wind = { mph, yaw, x: f.x, z: f.z };
  const ta = r() * Math.PI * 2; H.tilt = { x: Math.cos(ta), z: Math.sin(ta), g: .012 + r() * .03 }; // 1.2% - 4.2% slope
}
function windAccel(out = new V3()) { const w = windOf(); return out.set(w.x, 0, w.z).multiplyScalar(w.mph * WIND_ACC * windScale()); }
function tiltAccel(out = new V3()) { const t = H && H.tilt; return t ? out.set(t.x, 0, t.z).multiplyScalar(t.g * GRAV * .7 * tiltScale()) : out.set(0, 0, 0); }
function flightTime(club, carry) { const th = club.loft * Math.PI / 180; return 2 * Math.sqrt(carry * GRAV / Math.sin(2 * th)) * Math.sin(th) / GRAV; }
// expected wind effect in yards on a full shot of `carry` with club i aimed along `yaw`: along = longer(+)/shorter(-), cross = drift to the player's right(+)
function windDrift(i, carry, yaw) {
  if (i === PUTTER) return { along: 0, cross: 0 };
  const a = windAccel(), t = flightTime(CLUBS[i], carry), f = fwdOf(yaw), rt = rightOf(yaw);
  return { along: .5 * t * t * (a.x * f.x + a.z * f.z), cross: .5 * t * t * (a.x * rt.x + a.z * rt.z) };
}
// the break of a putt of length d from the ball, aimed along yaw: a dry run of the real roll physics (rollPhys, the same slope + tilt + friction stepBall uses) at the speed that would just
// reach the pin on a flat green. Returns the lateral miss (cross, right +) and how far long (+) or short (-) it finishes, in yards. Cached per (ball, pin, aim, difficulty).
let _pbKey = '', _pbVal = null;
function puttBreak(d, yaw) {
  const x0 = G.ball.x, z0 = G.ball.z, key = [x0.toFixed(2), z0.toFixed(2), d.toFixed(2), yaw.toFixed(3), G.diff, H.name, H.tilt ? H.tilt.x + ',' + H.tilt.z + ',' + H.tilt.g : 0, heightAt(x0 + 1, z0 + 1).toFixed(3)].join();
  if (key === _pbKey) return _pbVal;
  const f = fwdOf(yaw), rt = rightOf(yaw), s0 = surfAt(x0, z0), dec0 = (SURF[s0] && SURF[s0].decel) || 6, sp0 = Math.sqrt(2 * dec0 * d), dt = 1 / 60;
  let x = x0, z = z0, vx = f.x * sp0, vz = f.z * sp0;
  for (let t = 0; t < 30; t += dt) {
    const surf = surfAt(x, z); if (surf === 'water' || surf === 'ob') break;
    const P = rollPhys(x, z, surf); vx += P.ax * dt; vz += P.az * dt;
    const sp = Math.hypot(vx, vz), ns = Math.max(0, sp - P.dec * dt); if (ns <= .05 && P.slopeA < P.dec) break;
    if (sp > 0) { vx *= ns / sp; vz *= ns / sp; } x += vx * dt; z += vz * dt;
  }
  const dx = x - x0, dz = z - z0; _pbKey = key; return (_pbVal = { along: dx * f.x + dz * f.z - d, cross: dx * rt.x + dz * rt.z });
}

/* ---------------- HUD ---------------- */
{
  const row = document.createElement('div'); row.className = 'sub'; row.id = 'windRow';
  row.innerHTML = 'Wind <span id="windArrow" aria-hidden="true">↑</span> <b id="windMph">0</b> mph';
  $('lie').after(row); const br = document.createElement('div'); br.className = 'sub'; br.id = 'breakRow'; br.style.display = 'none'; row.after(br);
}
function windHudUpdate(breakTxt) {
  const w = windOf(), row = $('windRow'); row.style.display = G.range ? 'none' : ''; $('breakRow').style.display = breakTxt ? 'block' : 'none'; if (breakTxt) $('breakRow').textContent = breakTxt;
  if (!w.mph) { $('windMph').textContent = '0'; $('windArrow').style.opacity = .25; return; }
  const yaw = G.state === 'aim' || G.state === 'flight' ? G.aimYaw : yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z), f = fwdOf(yaw), rt = rightOf(yaw);
  const ang = Math.atan2(w.x * rt.x + w.z * rt.z, w.x * f.x + w.z * f.z); // 0 = blowing toward the target, clockwise positive = toward your right
  $('windArrow').style.opacity = 1; $('windArrow').style.transform = `rotate(${ang}rad)`; $('windMph').textContent = w.mph;
  row.title = (G.diff === 'easy' ? 'Wind (lighter on Easy)' : 'Wind') + ': arrow shows which way it blows relative to your aim';
}

/* ---------------- Putting break hint: small arrows along the line to the pin, pointing downhill ---------------- */
const BREAK_N = 6;
const breakTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.moveTo(32, 4); x.lineTo(52, 40); x.lineTo(38, 36); x.lineTo(38, 60); x.lineTo(26, 60); x.lineTo(26, 36); x.lineTo(12, 40); x.closePath(); x.fill(); return new THREE.CanvasTexture(c); })();
const breakGroup = new THREE.Group(); breakGroup.visible = false; scene.add(breakGroup);
const breakArrows = [];
for (let i = 0; i < BREAK_N; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: breakTex, color: 0xfff1a8, transparent: true, opacity: .5, depthWrite: false }));
  m.rotation.order = 'YXZ'; m.rotation.x = -Math.PI / 2; m.renderOrder = 5; breakGroup.add(m); breakArrows.push(m);
}
function breakHintUpdate() {
  const on = G.state === 'aim' && H && !G.range && G.club === PUTTER && G.meter.phase === 0 && surfAt(G.ball.x, G.ball.z) === 'green';
  breakGroup.visible = !!on; if (!on) return;
  const px = H.pin[0] - G.ball.x, pz = H.pin[1] - G.ball.z, L = Math.hypot(px, pz);
  breakArrows.forEach((m, i) => {
    const u = (i + .8) / (BREAK_N + .4), x = G.ball.x + px * u, z = G.ball.z + pz * u, P = rollPhys(x, z, 'green'), mag = Math.hypot(P.ax, P.az) || 1e-6; // each arrow points the way the ball is pulled right there (slope + tilt)
    const strength = clamp(mag / (GRAV * .7 * .02), .25, 1.2);
    m.position.set(x, heightAt(x, z) + .07, z); m.rotation.y = Math.atan2(-P.ax / mag, -P.az / mag); m.scale.setScalar(.35 + .55 * strength); m.material.opacity = L < 1.5 ? 0 : .28 + .3 * strength;
  });
}
function breakWord() { // short text for the Lie line: "breaks left 1.4 ft" over the putt (or '' when it's dead flat)
  if (!H) return '';
  const d = d2(G.ball, H.pinV), b = puttBreak(d, yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z)), ft = Math.abs(b.cross) * 3;
  return ft < .4 ? 'flat' : `breaks ${b.cross > 0 ? 'right' : 'left'} ~${ft.toFixed(1)} ft`;
}
