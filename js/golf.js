'use strict';
// Game state, starting holes, aiming, the swing meter and ball flight.

/* ---------------- Game state ---------------- */
const G = {
  state: 'title', hole: 0, strokes: 0, scores: [], club: 0, aimYaw: Math.PI,
  ball: new V3(), shotFrom: new V3(), sim: null, meter: { phase: 0, v: 0, dir: 1, power: 0 },
  len: (() => { try { const v = localStorage.getItem('ccg-len'); return TITLE_LENS[v] ? v : TITLE_LENS[lenFromOld(v, 'parkland')] ? lenFromOld(v, 'parkland') : 'front9'; } catch (e) { return 'front9'; } })(), enc: null, tween: null, msgT: 0, pendingPenalty: 0, tab: 0, served: 0, perks: { sprint: false, steady: false }, drinksMenu: false,
};
let _courseSet = null; // G.course: the hole's style, derived (see audio.js); set by hand only for 'secret', and by the legacy lengths, the clubhouse simulator and the time trials. null gives control back
Object.defineProperty(G, 'course', { enumerable: true, configurable: true,
  get() { if (_courseSet === 'secret') return 'secret'; if (_courseSet && !NEW_LENS[G.len]) return _courseSet; return G.quick || G.len === 'quick' ? 'coast' : G.len === 'quickp' ? 'parkland' : styleOf(roundOff() + G.hole); },
  set(v) { _courseSet = v || null; } });
const cam = { pos: new V3(), yaw: Math.PI, pitch: -.15, roll: 0 };
const player = { pos: new V3(), yaw: 0, stamina: 2.5 };
const bubble = { text: '', until: 0, angry: false };

function showMsg(text, sub = '', secs = 2.6) { $('msg').innerHTML = text + (sub ? `<small>${sub}</small>` : ''); $('msg').style.opacity = 1; G.msgT = secs; }
function say(text, secs = 3, angry = false) { bubble.text = text; bubble.until = performance.now() / 1000 + secs; bubble.angry = angry; if (G.state === 'drive' && G.pax === 'paul' && (typeof paulOwnsLine !== 'function' || paulOwnsLine(text))) speakPaul(text); else speak(text, angry ? 'angry' : 'happy'); }
function relName(n) { if (n === 0) return 'E'; return n > 0 ? '+' + n : String(n); }
function totalRel() { let s = 0; const hs = curHoles(); G.scores.forEach((sc, i) => { if (hs[i] && sc != null) s += sc - hs[i].par; }); return s; } // (the scores of a longer round can outlive a change of round on the title)

function phoneAimShift() { // #180: the portrait-phone buttons moved up to make room for the meter under them: look down a little so the ball stays clear of them
  try { if (G.range || (H && H.isle) || !document.body.classList.contains('touch')) return 0; /* (the secret island keeps its own camLift and its own meter solver) */ if (innerHeight <= 520 && innerWidth > innerHeight) return 46 * 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight; /* landscape phone: the meter (with its first-swing tip) now runs along the bottom */ if (innerWidth > 520 || innerHeight < innerWidth) return 0; return Math.min((parseFloat(getComputedStyle(document.body).getPropertyValue('--mh')) || 80) * .97, innerHeight * .14) * 2 * Math.tan(camera.fov * Math.PI / 360) / innerHeight; } catch (e) { return 0; }
}
function aimCamFor(ballPos, yaw) {
  const f = fwdOf(yaw), p = ballPos.clone().addScaledVector(f, -3); p.y = Math.max(heightAt(p.x, p.z), ballPos.y - BALL_R) + 1.8;
  const ahead = ballPos.clone().addScaledVector(f, 11.5);
  const lift = H && H.camLift && (H.isle || Math.hypot(ballPos.x, ballPos.z) < 20) ? H.camLift : 0; // (the secret island keeps its lift on every shot: it keeps the ball clear of the controls) // a tee shot over a view: raise the camera's gaze to show it
  return { pos: p, yaw, pitch: Math.atan2(heightAt(ahead.x, ahead.z) - p.y, 11.5) + lift - phoneAimShift() };
}
const dropK = () => Math.max(0, G.ball.y - H.pinV.y) * 1.1; // shooting down to the green carries farther: play it shorter by about the drop
const rollAllow = i => 1 - .08 * (1 - CLUBS[i].spin); // the share of the distance a club must carry: a long club runs on (8% allowed), a spinning wedge hardly at all
function autoClub() { // the shortest club whose carry (with the lie, the wind, the drop to a low green and its own roll allowance) reaches the pin (#178: a 9 iron at 144 y for a 152 y hole started the newcomer short)
  const d = Math.max(20, d2(G.ball, H.pinV) - dropK()); const s = surfAt(G.ball.x, G.ball.z);
  if (s === 'green' || (s === 'fringe' && d < 30)) return PUTTER;
  const lie = SURF[s] ? SURF[s].lie || 1 : 1;
  const yw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); // a tailwind / headwind changes which club reaches
  // water in front: the ball must CARRY it all the way to the pin, so no 8% grace and the club's carry (not its roll) counts
  const wf = waterAhead(G.ball, H.pin[0], H.pin[1], d + 20), need = wf ? Math.max(d2(G.ball, H.pinV) - 3, wf + 4) : d; // (the drop to a low green doesn't shorten a water carry: club for the full distance)
  let best = 0; for (let i = 0; i < PUTTER; i++) { const c = clubCarry(i) * lie; if (c + windDrift(i, c, yw).along >= (wf ? need : d * rollAllow(i))) best = i; } // (a spinning short iron or wedge rolls out less, so it has to carry nearer the whole way: the 8% roll allowance shrinks with the club's spin)
  if (wf && clubCarry(0) * lie + windDrift(0, clubCarry(0) * lie, yw).along < need) best = 0; // nothing reaches: the longest club
  return best;
}

function startGame(notQuick) {
  if (G.len === 'quick' && notQuick !== true) { startQuick(); return; } // the Round selector on the title screen: Quick is the Warm-Up hole
  G.quick = false;
  document.body.classList.remove('driving'); cart.active = false; cart.group.visible = false; seatGirl();
  audioInit(); roundClear(); G.course = null; G.hole = 0; G.scores = []; startHole();
  $('title').classList.add('hidden'); $('hud').classList.remove('hidden');
}
function startHole() {
  dmgBetweenHoles();
  loadHole(G.hole); holeEnv(G.course, NEW_LENS[G.len] && G.course === 'coast' ? roundOff() + G.hole - HOLES.length : G.hole); G.strokes = 0; G.ballHidden = false; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.club = 0;
  G.aimYaw = yawTo((H.aim || H.fairway[0])[0], (H.aim || H.fairway[0])[1]);
  Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); cam.roll = 0;
  paulHoleInit();
  showMsg(`Hole ${holeNo()}: ${H.name}`, `Par ${H.par} · ${H.length} yds` + (H.tag ? `<br>${H.tag}` : ''), 3);
  enterAim();
}
function canopyBlocks(a, bx, bz) { // does a tree crown sit across the straight line from a to (bx,bz)?
  const dx = bx - a.x, dz = bz - a.z, L2 = dx * dx + dz * dz || 1;
  return trees.some(t => { const u = ((t.x - a.x) * dx + (t.z - a.z) * dz) / L2; return u > .03 && u < .97 && Math.hypot(a.x + dx * u - t.x, a.z + dz * u - t.z) < t.cr * .8; });
}
function smartAim() { // aim at the pin, or down the fairway if trees are in the way (doglegs), or the sea (a cliffside bay, unless the hole is a planned carry)
  const toPin = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z), wet = (x, z) => H.coastal && !H.carry && waterBetween(G.ball, { x, z });
  if (!canopyBlocks(G.ball, H.pin[0], H.pin[1]) && !wet(H.pin[0], H.pin[1])) return toPin;
  const dBall = d2(G.ball, H.pinV); let best = null, bestD = 1e9;
  for (const [x, z] of H.fairway) { const dp = Math.hypot(x - H.pin[0], z - H.pin[1]); if (dp < dBall - 10 && dp < bestD && !canopyBlocks(G.ball, x, z) && !wet(x, z)) { best = [x, z]; bestD = dp; } }
  return best ? yawTo(best[0] - G.ball.x, best[1] - G.ball.z) : toPin;
}
function freeFromTrunk(b) { // a ball that rolled to rest against a trunk (inside its radius) would hit it again on every swing: a free drop just clear of the tree
  for (const t of trees) { const dx = b.x - t.x, dz = b.z - t.z, dd = Math.hypot(dx, dz); if (dd < t.tr + 1.2) { const u = dd > .01 ? 1 / dd : 1, nx = t.x + (dd > .01 ? dx : 1) * u * (t.tr + 2.2), nz = t.z + (dd > .01 ? dz : 0) * u * (t.tr + 2.2); if (surfAt(nx, nz) !== 'water' && surfAt(nx, nz) !== 'ob') { b.x = nx; b.z = nz; b.y = heightAt(nx, nz) + BALL_R; } } }
}
function enterAim() {
  if (!G.range) freeFromTrunk(G.ball);
  scatterGrass(G.ball);
  G.state = 'aim'; G.meter.phase = 0; G.meter.v = 0;
  if (!G.range) G.club = autoClub();
  if (G.club === PUTTER) G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z);
  else if (G.strokes > 0) G.aimYaw = smartAim();
  bubble.until = 0;
  touchMode('aim');
  roundSave(); // the start of a shot: a reload or a lost connection can resume from here
}

/* --- swing meter: needle goes up for power, then back down through the accuracy zone --- */
const METER_MIN = -.25;
const meterX = v => ((v - METER_MIN) / (1 - METER_MIN)) * 100;
function swingPress() {
  if (G.state !== 'aim') return;
  const m = G.meter;
  if (m.phase === 0) { m.phase = 1; m.v = 0; m.dir = 1; sfx.meter(); }
  else if (m.phase === 1) { m.phase = 2; m.power = Math.max(.05, m.v); sfx.meter(); }
  else if (m.phase === 2) { hit(m.power, m.v); }
}
function updateMeter(dt) {
  const m = G.meter;
  const steady = (G.perks.steady ? .7 : 1) * dset().meter;
  if (m.phase === 1) { m.v += m.dir * dt * .95 * steady; if (m.v >= 1) { m.v = 1; m.dir = -1; } if (m.v <= 0 && m.dir < 0) { m.phase = 0; m.v = 0; } }
  else if (m.phase === 2) { m.v -= dt * 1.25 * steady; if (m.v <= METER_MIN) { showMsg('Too late!', 'Tap SWING while the needle is in the white zone', 2.2); hit(m.power, METER_MIN); } }
}

function spinOf(club, lieS, power, err, shank) { // backspin 0..1 of a shot: the club's own spin, cut by the lie (rough and sand kill it), scaled by power and by contact (a mishit or shank has little). Deterministic: no randomness.
  if (!club.spin || shank) return 0;
  return club.spin * (SPIN_LIE[lieS] == null ? 1 : SPIN_LIE[lieS]) * (.55 + .45 * clamp(power, 0, 1)) * (1 - .5 * Math.abs(err));
}

function hit(power, acc) {
  power = Number.isFinite(power) ? clamp(power, 0, 1.5) : 0; acc = Number.isFinite(acc) ? clamp(acc, -1, 1) : 0; if (!Number.isFinite(G.aimYaw)) G.aimYaw = 0; // red team: a shot can only be as wild as the swing meter can make it (a NaN or Infinity here put the ball into a flight that never ends)
  swingTutDone();
  G.meter.phase = 0; G.perks.steady = false;
  const D = dset(), err = Math.abs(acc) < D.zone ? 0 : clamp(acc / .25 * D.err, -1, 1); // + = early (hook left), - = late (slice right)
  const club = CLUBS[G.club];
  const lieS = surfAt(G.ball.x, G.ball.z);
  G.shotFrom.copy(G.ball); G.shotStartDist = d2(G.ball, H.pinV); G.strokes++;
  const sim = { spin: 0, mode: 'air', vel: new V3(), side: new V3(), putt: false, shank: Math.abs(err) > D.shank, tree: false, carry: 0, err, landed: false, hitTrees: new Set(), t: 0 };
  const yaw = G.aimYaw + err * (club.loft ? .05 : .12);
  const dir = fwdOf(yaw);
  if (G.club === PUTTER) {
    const dist = clubCarry(G.club) * power; const dec = SURF[lieS].decel || 6;
    sim.mode = 'roll'; sim.putt = true; sim.vel.copy(dir).multiplyScalar(Math.sqrt(2 * dec * dist)); sfx.putt();
  } else {
    let lie = (SURF[lieS] && SURF[lieS].lie) || 1; if (lieS === 'bunker' && club.name === 'Sand Wedge') lie = .92;
    let carry = clubCarry(G.club) * power * lie; if (sim.shank) carry *= .5;
    sim.spin = spinOf(club, lieS, power, err, sim.shank) * (G.pturn ? .5 : 1); sim.dir = dir.clone(); sim.fmax = 0; sim.back = 0; // (Paul's contact is less crisp: half the spin)
    const th = (club.loft + sim.spin * 3) * Math.PI / 180; const v = Math.sqrt(carry * GRAV / Math.sin(2 * th)); // spin lifts the ball: a slightly higher, steeper flight with the same carry (the launch is re-solved for the same range)
    sim.vel.copy(dir).multiplyScalar(v * Math.cos(th)); sim.vel.y = v * Math.sin(th);
    const t = 2 * v * Math.sin(th) / GRAV;
    sim.side.copy(rightOf(yaw)).multiplyScalar(t > 1e-3 ? -err * 2 * .24 * D.curve * carry / (t * t) : 0); // (a zero-power swing has no flight time: 0 / 0 made the whole ball velocity NaN)
    sfx.thwack();
  }
  G.sim = sim; G.state = 'flight'; G.flightT = 0; G.ff = false; touchMode('none'); tracerBegin();
}

function stepBall(dt) {
  const s = G.sim, b = G.ball; tracerSample(b, s);
  if (s.mode === 'air') {
    s.vel.addScaledVector(s.side, dt); { const wa = windAccel(); s.vel.x += wa.x * dt; s.vel.z += wa.z * dt; } s.vel.y -= GRAV * dt; b.addScaledVector(s.vel, dt);
    for (const t of trees) { // trees knock the ball down
      if (s.hitTrees.has(t)) continue; const dd = Math.hypot(b.x - t.x, b.z - t.z);
      const ty = b.y - t.y;
      if ((dd < t.cr * .85 && ty > t.h * .45 && ty < t.h) || (dd < t.tr + .1 && ty < t.h * .45)) {
        s.hitTrees.add(t); s.tree = true; s.vel.x *= -.15; s.vel.z *= -.15; s.vel.y = Math.min(s.vel.y, 0) * .2; s.side.set(0, 0, 0); sfx.thud();
      }
    }
    const gy = heightAt(b.x, b.z) + BALL_R;
    if (b.y <= gy) {
      b.y = gy; const surf = surfAt(b.x, b.z);
      if (!s.landed) { s.landed = true; s.carry = d2(b, G.shotFrom); s.landSurf = surf; s.land = b.clone(); }
      s.side.set(0, 0, 0);
      if (surf === 'water') return ballStop('water');
      if (surf === 'ob') return ballStop('ob');
      const S = SURF[surf];
      const grip = (s.spin || 0) * (SPIN_LAND[surf] || 0); // backspin bites: less bounce, less skip forward
      if (Math.abs(s.vel.y) > 1.5 && S.rest > 0) { const k = S.keep * (1 - .65 * grip); s.vel.y = -s.vel.y * S.rest * (1 - .5 * grip); s.vel.x *= k; s.vel.z *= k; s.spin = (s.spin || 0) * (1 - .15 * (SPIN_LAND[surf] || 0)); sfx.land(); }
      else { if (Math.abs(s.vel.y) > 1.5) sfx.land(); s.vel.y = 0; s.mode = 'roll'; if (surf === 'bunker') { s.vel.set(0, 0, 0); } }
    }
  } else {
    const surf = surfAt(b.x, b.z);
    if (surf === 'water') return ballStop('water');
    if (surf === 'ob') return ballStop('ob');
    // slopes pull the ball downhill; friction slows it
    const P = rollPhys(b.x, b.z, surf), slopeA = P.slopeA; let dec = P.dec;
    s.vel.x += P.ax * dt; s.vel.z += P.az * dt;
    if (s.spin > .001 && s.dir) { // backspin on the ground: it grips (more friction), above a threshold it pulls the ball back toward the shooter, and it dies as the ball rolls (fast on rough and fringe)
      const sp0 = s.spin; dec *= 1 + .6 * sp0;
      if (sp0 > SPIN_PULL && surf !== 'rough' && surf !== 'fringe') { const ab = (sp0 - SPIN_PULL) * SPIN_ACC; s.vel.x -= s.dir.x * ab * dt; s.vel.z -= s.dir.z * ab * dt; }
      s.spin = sp0 * Math.exp(-(SPIN_DECAY[surf] || 99) * dt); if (s.spin < .02) s.spin = 0;
    }
    const sp = Math.hypot(s.vel.x, s.vel.z), ns = Math.max(0, sp - dec * dt);
    s.rollT = (s.rollT || 0) + dt;
    if ((ns <= .05 && slopeA < dec && !(s.spin > SPIN_PULL)) || s.rollT > 30) { s.vel.set(0, 0, 0); b.y = heightAt(b.x, b.z) + BALL_R; return ballStop('rest'); }
    if (sp > 0) s.vel.multiplyScalar(ns / sp); b.addScaledVector(s.vel, dt); b.y = heightAt(b.x, b.z) + BALL_R;
    if (s.dir && s.land) { const pd = (b.x - G.shotFrom.x) * s.dir.x + (b.z - G.shotFrom.z) * s.dir.z; s.fmax = Math.max(s.fmax || 0, pd); s.back = Math.max(0, s.fmax - pd); if (s.back >= SPIN_BACK_MAX * .55) s.spin = 0; if (s.back > SPIN_BACK_MAX) { const k = (s.back - SPIN_BACK_MAX); b.x += s.dir.x * k; b.z += s.dir.z * k; b.y = heightAt(b.x, b.z) + BALL_R; s.vel.set(0, 0, 0); s.back = SPIN_BACK_MAX; } } // how far it has spun back from its farthest point; capped
    const dc = d2(b, H.pinV);
    if (dc < .17) { if (ns < 3.6) return ballStop('holed'); s.vel.x += (Math.random() - .5) * 1.2; s.vel.z += (Math.random() - .5) * 1.2; s.vel.multiplyScalar(.7); }
  }
}

function rollPhys(x, z, surf) { // a rolling ball's acceleration (terrain slope + the green's tilt), slope strength and friction at (x, z). stepBall and the putt read (wind.js puttBreak) both use it, so a read can never disagree with the game.
  const hx = (heightAt(x + .25, z) - heightAt(x - .25, z)) * 2, hz = (heightAt(x, z + .25) - heightAt(x, z - .25)) * 2, ta = surf === 'green' ? tiltAccel() : null;
  return { ax: -hx * GRAV * .7 + (ta ? ta.x : 0), az: -hz * GRAV * .7 + (ta ? ta.z : 0), slopeA: Math.hypot(hx, hz) * GRAV * .7 + (ta ? ta.length() : 0), dec: SURF[surf].decel * (surf === 'rough' ? dset().roughDecel : 1) };
}

function dropFromWater() {
  // walk back from where the ball went in, toward where it was hit from, until we're on dry land
  const dir = G.shotFrom.clone().sub(G.ball).setY(0); const L = dir.length(); dir.normalize();
  const p = G.ball.clone();
  for (let d = 0; d < L; d += 1) { p.copy(G.ball).addScaledVector(dir, d); const s = surfAt(p.x, p.z); if (s !== 'water' && s !== 'ob') { p.addScaledVector(dir, 2); break; } }
  if (surfAt(p.x, p.z) === 'water') p.copy(G.shotFrom);
  if (H.drops) { let best = H.drops[0]; for (const q of H.drops) if (Math.hypot(q[0] - G.ball.x, q[1] - G.ball.z) < Math.hypot(best[0] - G.ball.x, best[1] - G.ball.z)) best = q; p.set(best[0], 0, best[1]); } // a hole with a fair drop spot (Cliffside's Mussel Cove: the near bank has no way round)
  G.ball.set(p.x, heightAt(p.x, p.z) + BALL_R, p.z);
}

function holeScoreName(n, strokes) {
  if (strokes === 1) return 'HOLE IN ONE!';
  return ({ '-3': 'ALBATROSS!', '-2': 'EAGLE!', '-1': 'BIRDIE!', '0': 'Par', '1': 'Bogey', '2': 'Double bogey' })[n] || (n > 0 ? `+${n}` : `${n}`);
}

function ballStop(res) {
  const s = G.sim; G.sim.result = res; tracerEnd();
  if (G.pturn) return paulBallStop(res); // Paul's shot: no Daisy encounter
  if (G.range) return rangeBallStop(res);
  let good = true, great = false, title = '', sub = '';
  const surf = res === 'rest' ? surfAt(G.ball.x, G.ball.z) : res;
  const dPin = d2(G.ball, H.pinV);
  if (res === 'holed') { great = true; sfx.cup(); G.ballHidden = true; title = holeScoreName(G.strokes - H.par, G.strokes); sub = `${G.strokes} stroke${G.strokes > 1 ? 's' : ''}`; }
  else if (res === 'water') { good = false; sfx.splash(); G.strokes++; dropFromWater(); title = 'SPLASH! 💦'; sub = 'Water hazard · +1 penalty stroke'; }
  else if (res === 'ob') { good = false; G.strokes++; G.ball.copy(G.shotFrom); title = 'Out of bounds!'; sub = 'Stroke and distance · +1'; }
  else if (s.putt) { if (dPin > 3) { good = false; title = 'Yikes.'; sub = `Putt left ${dPin.toFixed(1)} yds away`; } else { title = 'Tap-in range'; sub = `${(dPin * 3).toFixed(0)} ft left`; } }
  else if (s.shank) { good = false; title = 'SHANK!'; sub = 'That one went sideways'; }
  else if (surf === 'bunker') { good = false; title = 'In the sand'; sub = 'Bunker'; }
  else if (s.tree) { good = false; title = 'Timber!'; sub = 'You hit a tree'; }
  else if (s.back >= 3 && surf === 'green') { great = dPin < 4; title = 'Spin! Checks up'; sub = `Backed up ${Math.round(s.back)} yd · ${dPin < 4 ? `${(dPin * 3).toFixed(0)} ft from the pin` : `${Math.round(dPin)} to go`}`; }
  else if (G.shotStartDist > 15 && dPin > G.shotStartDist * .8) { good = false; title = 'Barely moved it...'; sub = `${Math.round(d2(G.ball, G.shotFrom))} yds`; }
  else if (surf === 'rough' && s.carry > 60) { good = false; title = 'In the rough'; sub = `${Math.round(d2(G.ball, G.shotFrom))} yds`; }
  else if (dPin < 4) { great = true; title = 'Stuck it close!'; sub = `${(dPin * 3).toFixed(0)} ft from the pin`; }
  else { title = `${Math.round(d2(G.ball, G.shotFrom))} yds`; sub = `On the ${SURF[surf].label} · ${Math.round(dPin)} to go`; }
  showMsg(title, sub, 3);
  G.holed = res === 'holed';
  const tapIn = s.putt && good && !great && res !== 'holed'; // a putt that leaves a tap-in is no cause for a cart visit
  if (tapIn) { say(pick(['Nice lag!', 'Smooth roll, hon.', 'Tap it in!']), 2); afterShot(); }
  else if (good) { if (great) sfx.cheer(); startEncounter('good', pick(great ? LINES.great : LINES.good)); }
  else if (famOn()) startEncounter('good', pick(LINES.bad)); // Family mode: a friendly pep talk and a ride to the ball, no chase
  else startEncounter('bad', pick(LINES.bad));
}
