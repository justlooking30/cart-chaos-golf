'use strict';
// Clubhouse interior, walking (#210): the lobby is a room you walk around in first person. WASD or the arrow keys move (arrows left and right turn), drag the mouse or a finger to look,
// the phone's stick moves. Walls, counters, sofas, benches, the bar, the pro shop counter and the bay nets are solid (circle against boxes and circles, sliding along them), and the
// room's bounds can never be left. Walking up to a bay, the pro shop, the scoreboard, the bar, the sauna door or the front door shows an "Enter / Use" prompt (button, or E / Enter) that
// starts what the nav buttons start (ciGoTo / ciLeave). The ciNav buttons stay as shortcuts. Loaded after clubhouse_interior.js; nothing here touches how a course round plays.
// All coordinates are Blender-plane metres like the model (x east, y north, the front door on the south wall y = -5, the bays on the north wall); yaw 0 faces north, +yaw turns right.
// Test hooks: window.__ciWalk { CW, COLLIDERS, ZONES, hits(x, y), move(dx, dy), zoneAt(x, y), step(dt, input), place(x, y, yaw), path(x0, y0, x1, y1) }.

const CW_R = .28, CW_EYE = 1.65, CW_BOUNDS = { x0: -7.7, x1: 7.7, y0: -4.7, y1: 4.5 };
const CW = { active: false, x: 0, y: -4.1, yaw: 0, pitch: 0, bob: 0, vx: 0, vy: 0, zone: null, moved: 0, idle: 0, look: null, near: 0 };
// solid things: boxes {x0, x1, y0, y1} and circles {x, y, r}. The numbers mirror tools/build_clubhouse_interior.py.
const CW_COLLIDERS = [
  { n: 'wall north', x0: -8.2, x1: 8.2, y0: 4.5, y1: 5.2 }, { n: 'wall south', x0: -8.2, x1: 8.2, y0: -5.2, y1: -4.9 },
  { n: 'wall east', x0: 7.95, x1: 8.2, y0: -5.2, y1: 5.2 }, { n: 'wall west', x0: -8.2, x1: -7.25, y0: -5.2, y1: 5.2 },
  { n: 'pro shop counter', x0: -5.2, x1: -4.0, y0: -3.15, y1: 1.35 }, { n: 'pro shop return', x0: -7.3, x1: -4.5, y0: -3.7, y1: -2.5 },
  { n: 'trophy cabinet', x0: -7.9, x1: -7.2, y0: -4.9, y1: -3.9 },
  { n: 'bay divider', x0: -.7, x1: .7, y0: 1.38, y1: 5 }, { n: 'bay 1 west wall', x0: -7.3, x1: -7.0, y0: 1.38, y1: 5 }, { n: 'bay 2 east wall', x0: 7.0, x1: 7.3, y0: 1.38, y1: 5 },
  { n: 'bay 1 net', x0: -6.9, x1: -6.65, y0: 1.5, y1: 4.5 }, { n: 'bay 1 net east', x0: -1.15, x1: -.9, y0: 1.5, y1: 4.5 }, { n: 'bay 2 net west', x0: .9, x1: 1.15, y0: 1.5, y1: 4.5 }, { n: 'bay 2 net', x0: 6.65, x1: 6.9, y0: 1.5, y1: 4.5 },
  { n: 'sofa west', x0: -2.45, x1: -1.38, y0: -3.45, y1: -.98 }, { n: 'sofa east', x0: 1.38, x1: 2.45, y0: -3.45, y1: -.98 }, { n: 'coffee table', x0: -.6, x1: .6, y0: -2.8, y1: -1.6 },
  { n: 'bar', x0: 3.62, x1: 8, y0: -5, y1: -2.84 }, { n: 'towel bench', x0: 7.25, x1: 8, y0: .85, y1: 2.35 },
  { n: 'bay 1 ball tower', x0: -5.6, x1: -5.0, y0: 1.65, y1: 2.15 }, { n: 'bay 2 ball tower', x0: 2.2, x1: 2.8, y0: 1.65, y1: 2.15 },
  { n: 'bay 1 radar', x0: -4.15, x1: -3.65, y0: 1.2, y1: 1.5 }, { n: 'bay 2 radar', x0: 3.65, x1: 4.15, y0: 1.2, y1: 1.5 },
  { x: -6.1, y: 2.9, r: .26, n: 'bay 1 stool' }, { x: 1.7, y: 2.9, r: .26, n: 'bay 2 stool' }, { x: -2.6, y: 1.95, r: .24, n: 'bay 1 monitor' }, { x: 5.2, y: 1.95, r: .24, n: 'bay 2 monitor' },
  { x: -7.3, y: 4.2, r: .32, n: 'plant a' }, { x: 7.35, y: -1.5, r: .32, n: 'plant b' }, { x: 7.35, y: 4.3, r: .3, n: 'plant c' }, { x: 3.0, y: -4.4, r: .22, n: 'golf bag' },
];
for (const x of [4.25, 5.1, 5.95, 6.8, 7.45]) CW_COLLIDERS.push({ x, y: -2.5, r: .24, n: 'bar stool' });
// where the prompt shows: first match wins. "spot" is where you are put back when you step out of that place.
const CW_ZONES = [
  { id: 'door', label: 'Leave the clubhouse', x0: -1.5, x1: 1.5, y0: -4.8, y1: -3.55, spot: { x: 0, y: -3.7, yaw: 0 } },
  { id: 'bar', label: 'Order at the bar', x0: 3.3, x1: 7.9, y0: -2.84, y1: -1.2, spot: { x: 5.6, y: -2.0, yaw: Math.PI } },
  { id: 'sauna', label: 'Open the sauna door', x0: 6.3, x1: 7.9, y0: -1.1, y1: .85, spot: { x: 6.9, y: -.1, yaw: Math.PI / 2 } },
  { id: 'scores', label: 'Read the scoreboard', x0: 5.4, x1: 7.9, y0: 2.2, y1: 4.5, spot: { x: 6.3, y: 2.9, yaw: Math.PI / 2 } },
  { id: 'shop', label: 'Browse the pro shop', x0: -4.0, x1: -2.5, y0: -3.6, y1: 1.5, spot: { x: -3.3, y: -1, yaw: -Math.PI / 2 } },
  { id: 'bay1', label: 'Enter Bay 1', x0: -7.1, x1: -.7, y0: 1.38, y1: 4.5, spot: { x: -3.9, y: .95, yaw: 0 } },
  { id: 'bay2', label: 'Enter Bay 2', x0: .7, x1: 7.1, y0: 1.38, y1: 4.5, spot: { x: 3.9, y: .95, yaw: 0 } },
];
const cwHitC = (c, x, y, r) => c.r != null ? Math.hypot(x - c.x, y - c.y) < c.r + r : (x > c.x0 - r && x < c.x1 + r && y > c.y0 - r && y < c.y1 + r && Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.y0 - y, 0, y - c.y1)) < r);
const cwHits = (x, y, r = CW_R) => CW_COLLIDERS.find(c => cwHitC(c, x, y, r)) || null;
const cwInBounds = (x, y) => x >= CW_BOUNDS.x0 && x <= CW_BOUNDS.x1 && y >= CW_BOUNDS.y0 && y <= CW_BOUNDS.y1;
function cwPush(x, y) { // move a point out of whatever it overlaps (a few passes, nearest way out)
  for (let k = 0; k < 6; k++) {
    let moved = false;
    for (const c of CW_COLLIDERS) {
      if (!cwHitC(c, x, y, CW_R)) continue; moved = true;
      if (c.r != null) { const d = Math.hypot(x - c.x, y - c.y) || .001, o = c.r + CW_R + .001; x = c.x + (x - c.x) / d * o; y = c.y + (y - c.y) / d * o; }
      else {
        const nx = Math.max(c.x0, Math.min(c.x1, x)), ny = Math.max(c.y0, Math.min(c.y1, y)), dx = x - nx, dy = y - ny, d = Math.hypot(dx, dy);
        if (d > 1e-6) { x = nx + dx / d * (CW_R + .001); y = ny + dy / d * (CW_R + .001); } // outside the box: radially out of the corner or face
        else { const l = x - c.x0, r = c.x1 - x, b = y - c.y0, t = c.y1 - y, m = Math.min(l, r, b, t); if (m === l) x = c.x0 - CW_R - .001; else if (m === r) x = c.x1 + CW_R + .001; else if (m === b) y = c.y0 - CW_R - .001; else y = c.y1 + CW_R + .001; }
      }
    }
    if (!moved) break;
  }
  return [Math.max(CW_BOUNDS.x0, Math.min(CW_BOUNDS.x1, x)), Math.max(CW_BOUNDS.y0, Math.min(CW_BOUNDS.y1, y))];
}
function cwMove(dx, dy) { // one step with sliding; returns false if nothing moved. Steps longer than 8 cm are split so nothing is tunnelled through
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .08)); let any = false;
  for (let i = 0; i < n; i++) {
    const x0 = CW.x, y0 = CW.y; let nx = x0 + dx / n, ny = y0 + dy / n;
    if (cwHits(nx, ny)) { if (!cwHits(nx, y0)) ny = y0; else if (!cwHits(x0, ny)) nx = x0; else { nx = x0; ny = y0; } }
    nx = Math.max(CW_BOUNDS.x0, Math.min(CW_BOUNDS.x1, nx)); ny = Math.max(CW_BOUNDS.y0, Math.min(CW_BOUNDS.y1, ny));
    if (cwHits(nx, ny)) { nx = x0; ny = y0; }
    if (nx !== x0 || ny !== y0) any = true; CW.x = nx; CW.y = ny;
  }
  return any;
}
const cwZoneAt = (x, y) => CW_ZONES.find(z => x >= z.x0 && x <= z.x1 && y >= z.y0 && y <= z.y1) || null;
function cwPlace(x, y, yaw) { const p = cwPush(x, y); CW.x = p[0]; CW.y = p[1]; if (yaw != null) CW.yaw = yaw; CW.pitch = 0; CW.zone = null; }

/* ---------------- Input and the per-frame step ---------------- */
const cwPhone = () => typeof isTouch !== 'undefined' && isTouch;
function cwInput() { // forward, strafe, turn from the keys and the stick
  const k = typeof keys !== 'undefined' ? keys : {}, j = typeof joy !== 'undefined' ? joy : { x: 0, y: 0 };
  const f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) - j.y, s = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0) + j.x, t = (k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0);
  return { f: Math.max(-1, Math.min(1, f)), s: Math.max(-1, Math.min(1, s)), t, run: !!(k.ShiftLeft || k.ShiftRight) };
}
function cwStep(dt, inp) {
  inp = inp || cwInput(); dt = Math.min(dt, .1);
  CW.yaw += inp.t * 1.9 * dt; const sp = (inp.run ? 3.4 : 2.2) * dt, mag = Math.hypot(inp.f, inp.s), sc = mag > 1 ? 1 / mag : 1; // (diagonals are no faster)
  const fx = Math.sin(CW.yaw), fy = Math.cos(CW.yaw), rx = Math.cos(CW.yaw), ry = -Math.sin(CW.yaw), f = inp.f * sc, s = inp.s * sc;
  const moved = (f || s) ? cwMove((fx * f + rx * s) * sp, (fy * f + ry * s) * sp) : false;
  if (moved) { CW.bob += dt * (inp.run ? 9 : 6.5); CW.moved += sp; CW.idle = 0; } else CW.idle += dt;
  CW.zone = cwZoneAt(CW.x, CW.y);
}
function cwPose() {
  const bob = CW.moved > 0 && !(typeof reduceMotion === 'function' && reduceMotion()) ? Math.sin(CW.bob) * .018 : 0, y = CW_EYE + bob, cp = Math.cos(CW.pitch);
  const pos = B(CW.x, CW.y, y), look = B(CW.x + Math.sin(CW.yaw) * cp * 3, CW.y + Math.cos(CW.yaw) * cp * 3, y + Math.sin(CW.pitch) * 3);
  const a = innerWidth / innerHeight, rad = d => d * Math.PI / 180, vfov = Math.min(80, 2 * Math.atan(Math.tan(rad(82) / 2) / a) * 180 / Math.PI);
  return { pos, look, fov: vfov };
}
const cwWalking = () => CLUBI.on && CLUBI.mode === 'lobby' && CLUBI.ready && CW.active;

/* ---------------- The prompt ---------------- */
(function () {
  const b = document.createElement('button'); b.id = 'ciUse'; b.type = 'button'; b.hidden = true; b.innerHTML = '<span id="ciUseTxt"></span> <kbd>E</kbd>'; ciEl('ciUI').appendChild(b);
  b.onclick = () => cwUse();
})();
function cwUse() {
  const z = CW.zone; if (!cwWalking() || !z) return;
  const sp = z.spot; cwPlace(sp.x, sp.y, sp.yaw);
  if (z.id === 'door') { ciLeave(); return; }
  ciGoTo(z.id);
}
function cwPrompt() {
  const b = ciEl('ciUse'), z = cwWalking() && ciEl('ciPanel').classList.contains('hidden') ? CW.zone : null;
  if (!z) { if (!b.hidden) b.hidden = true; return; }
  if (b.dataset.z !== z.id) { b.dataset.z = z.id; ciEl('ciUseTxt').textContent = z.label; b.setAttribute('aria-label', z.label); }
  if (b.hidden) b.hidden = false;
}
function cwTick(dt) {
  if (!cwWalking()) { if (CW.wasWalking) { CW.wasWalking = false; cwPrompt(); } return; }
  CW.wasWalking = true; if (ciEl('ciPanel').classList.contains('hidden')) cwStep(dt); cwPrompt();
}

/* ---------------- Look: drag the mouse or a finger on the room ---------------- */
{
  const cv = renderer.domElement; let drag = null;
  cv.addEventListener('pointerdown', e => { if (!cwWalking()) return; drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; });
  addEventListener('pointermove', e => { if (!drag || e.pointerId !== drag.id || !cwWalking()) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; CW.yaw += dx * .0048; CW.pitch = Math.max(-.7, Math.min(.7, CW.pitch - dy * .0036)); });
  const end = e => { if (drag && e.pointerId === drag.id) drag = null; };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);
  addEventListener('keydown', e => {
    if (!cwWalking() || e.repeat) return;
    if ((e.code === 'KeyE' || e.code === 'Enter') && !(e.target && /^(BUTTON|SELECT|INPUT|A)$/.test(e.target.tagName)) && CW.zone) { e.preventDefault(); e.stopImmediatePropagation(); cwUse(); }
  }, true);
}

/* ---------------- Hooks into clubhouse_interior.js (its functions are rebound, so every internal call goes through these) ---------------- */
{
  const basePose = ciPose; ciPose = function (view) { return view === 'lobby' && cwWalking() ? cwPose() : basePose.apply(this, arguments); };
  const baseLobby = ciLobby; ciLobby = function (first) {
    baseLobby.apply(this, arguments);
    if (!CLUBI.ready) return; CW.active = true; document.body.classList.add('clubwalk');
    if (first) { cwPlace(0, -4.05, 0); CW.moved = 0; CLUBI.camState.pos.copy(cwPose().pos); CLUBI.camState.look.copy(cwPose().look); }
    if (cwPhone()) touchMode('drive'); // the stick (the BOOST button is hidden by css while walking)
  };
  const baseGoTo = ciGoTo; ciGoTo = function (what) { if (CLUBI.on && CW.active) cwLeave(what); return baseGoTo.apply(this, arguments); };
  const baseLeave = ciLeave; ciLeave = function () { cwLeave(); return baseLeave.apply(this, arguments); };
  function cwLeave(what) { // the nav buttons work from anywhere: put the walker at that place's spot so Back returns there
    const z = CW_ZONES.find(q => q.id === what); if (z && !(CW.zone && CW.zone.id === what)) cwPlace(z.spot.x, z.spot.y, z.spot.yaw);
    CW.active = false; CW.zone = null; document.body.classList.remove('clubwalk'); ciEl('ciUse').hidden = true; if (typeof joyReset === 'function') joyReset();
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) if (typeof keys !== 'undefined') keys[k] = false;
    if (cwPhone() && what) touchMode('none');
  }
  const baseCam = ciCamStep; ciCamStep = function (dt) { try { cwTick(dt); } catch (e) { console.error('clubhouse walk', e); } return baseCam.apply(this, arguments); };
}

/* A route from A to B on a 10 cm grid (breadth-first, circle clearance), for the tests and for anything that wants to walk you somewhere. Returns a list of [x, y] or null. */
function cwPath(x0, y0, x1, y1) {
  const S = .1, W = Math.round((CW_BOUNDS.x1 - CW_BOUNDS.x0) / S) + 1, H = Math.round((CW_BOUNDS.y1 - CW_BOUNDS.y0) / S) + 1, id = (i, j) => j * W + i, px = i => CW_BOUNDS.x0 + i * S, py = j => CW_BOUNDS.y0 + j * S;
  const si = Math.round((x0 - CW_BOUNDS.x0) / S), sj = Math.round((y0 - CW_BOUNDS.y0) / S), gi = Math.round((x1 - CW_BOUNDS.x0) / S), gj = Math.round((y1 - CW_BOUNDS.y0) / S);
  const prev = new Int32Array(W * H).fill(-2), q = [id(si, sj)]; prev[q[0]] = -1;
  for (let h = 0; h < q.length; h++) {
    const c = q[h], ci = c % W, cj = (c / W) | 0; if (ci === gi && cj === gj) break;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= W || nj >= H) continue; const n = id(ni, nj); if (prev[n] !== -2) continue;
      if (cwHits(px(ni), py(nj), CW_R + .03)) continue; prev[n] = c; q.push(n);
    }
  }
  const g = id(gi, gj); if (prev[g] === -2) return null; const out = []; for (let c = g; c !== -1; c = prev[c]) out.push([px(c % W), py((c / W) | 0)]); return out.reverse();
}
if (window.__ci) Object.assign(window.__ci, { go: ciGoTo, leave: ciLeave, pose: ciPose, enter: ciEnter });
window.__ciWalk = { CW, COLLIDERS: CW_COLLIDERS, ZONES: CW_ZONES, BOUNDS: CW_BOUNDS, R: CW_R, hits: cwHits, move: cwMove, zoneAt: cwZoneAt, step: cwStep, place: cwPlace, path: cwPath, pose: cwPose, use: cwUse, push: cwPush };
