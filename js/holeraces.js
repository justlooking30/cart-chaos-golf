'use strict';
// Hole-to-hole races for Time Trial, and the cleaner Free drive (picks a hole, shows the tee-to-green path as a light guide).
// Every path is built from the hole data (tee, fairway line, green), never from typed-in coordinates:
//   tee   = hole.tee, or the ball's start (0, 0) that every hole is laid out from (holes run toward +z)
//   gates = the fairway line (densified to a gate about every 85 yd), ending on the green
// A race is 1, 2 or 3 consecutive holes of one course: TRACKS['park-2-3'] = the Parkland holes 3, 4 and 5. Between holes the route runs from the
// green to the next tee (a short fade and a card, the clock waits). Each leg is driven on that hole's own free-drive ground.
// When the course lists change (the merge into one 18-hole course), only hrCourses() below needs to know: everything else works off its result.

const HR = { sel: { course: null, n: 1, start: 0 }, legs: {}, guide: null, free: null, transEl: null };
const HR_PER_GATE = 95, HR_START_AHEAD = 9;

/* ---------------- Courses and holes ---------------- */
function hrCourses() { // [{ key, name, holes }]: the courses the game has, as they are right now
  const out = [], seen = new Set(), add = (key, name, holes) => { if (Array.isArray(holes) && holes.length && !seen.has(holes)) { seen.add(holes); out.push({ key, name, holes }); } };
  add('park', 'Parkland', typeof HOLES !== 'undefined' ? HOLES : null);
  add('coast', 'Coastal', typeof COAST_HOLES !== 'undefined' ? COAST_HOLES : null);
  return out;
}
const hrCourse = key => hrCourses().find(c => c.key === key) || hrCourses()[0];
const hrDist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function hrLeg(ck, idx) { // the tee-to-green path of one hole, from its data (cached)
  const k = ck + ':' + idx; if (HR.legs[k]) return HR.legs[k];
  const c = hrCourse(ck), h = c.holes[idx], tee = h.tee ? [h.tee[0], h.tee[1]] : [0, 0], gc = [h.green[0], h.green[1]];
  let pts = (h.fairway || []).map(p => [p[0], p[1]]).filter(p => hrDist(p, tee) > 38 && hrDist(p, gc) > 22); pts.push(gc);
  const gates = []; let prev = tee;
  for (const p of pts) { const L = hrDist(prev, p), n = Math.max(1, Math.ceil(L / HR_PER_GATE)); for (let i = 1; i <= n; i++) gates.push([+(prev[0] + (p[0] - prev[0]) * i / n).toFixed(1), +(prev[1] + (p[1] - prev[1]) * i / n).toFixed(1)]); prev = p; }
  const d0 = hrDist(gates[0], tee) || 1, start = [+(tee[0] + (gates[0][0] - tee[0]) / d0 * HR_START_AHEAD).toFixed(1), +(tee[1] + (gates[0][1] - tee[1]) / d0 * HR_START_AHEAD).toFixed(1)];
  let len = 0; for (let i = 0, p = tee; i < gates.length; i++) { len += hrDist(p, gates[i]); p = gates[i]; }
  return (HR.legs[k] = { course: ck, hole: idx, name: h.name, par: h.par, tee, start, green: gc, gates, r: Math.max(9, Math.min(h.green[2] || 12, 14) * .75), yards: Math.round(len) });
}
function hrIsLand(x, z) { return heightAt(x, z) > H.seaY + .35 && !/^(water|ob)$/.test(surfAt(x, z)); }
const hrTrunk = (x, z) => (H.plant || []).some(([px, pz]) => Math.hypot(x - px, z - pz) < 9); // hand-planted trees (a grove that splits a fairway)
const hrOpen = (x, z) => hrIsLand(x, z) && !hrTrunk(x, z);
function hrDry(a, b) { const L = hrDist(a, b), n = Math.max(2, Math.ceil(L / 3)); for (let i = 0; i <= n; i++) { const u = i / n; if (!hrOpen(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)) return false; } return true; }
function hrSnapLeg(leg) { // the loaded ground has the last word: a gate in water moves to dry land, and a stretch across water gets a gate that goes round it
  if (leg.snapped === H.hrKey) return; leg.snapped = H.hrKey; leg.gates = leg.gates0 || (leg.gates0 = leg.gates.map(g => g.slice()));
  const gates = leg.gates.map(g => {
    if (hrOpen(g[0], g[1])) return g;
    for (let r = 3; r <= 45; r += 3) for (let a = 0; a < 16; a++) { const x = g[0] + Math.cos(a / 16 * 6.283) * r, z = g[1] + Math.sin(a / 16 * 6.283) * r; if (hrOpen(x, z)) return [+x.toFixed(1), +z.toFixed(1)]; }
    return g; });
  const out = []; let prev = leg.tee;
  for (const g of gates) {
    if (!hrDry(prev, g)) { const mx = (prev[0] + g[0]) / 2, mz = (prev[1] + g[1]) / 2, L = hrDist(prev, g) || 1, px = -(g[1] - prev[1]) / L, pz = (g[0] - prev[0]) / L; let found = null;
      for (let d = 14; d <= 110 && !found; d += 8) for (const sg of [1, -1]) { const w = [+(mx + px * d * sg).toFixed(1), +(mz + pz * d * sg).toFixed(1)]; if (hrOpen(w[0], w[1]) && hrDry(prev, w) && hrDry(w, g)) { found = w; break; } }
      if (found) out.push(found); }
    out.push(g); prev = g;
  }
  leg.gates = out; let len = 0; for (let i = 0, q = leg.tee; i < out.length; i++) { len += hrDist(q, out[i]); q = out[i]; } leg.yards = Math.round(len);
}
function hrBuildTracks() { // one race per course, start hole and length; the old fixed routes are gone
  for (const k of Object.keys(TRACKS)) delete TRACKS[k];
  for (const c of hrCourses()) for (let n = 1; n <= 3; n++) for (let s = 0; s + n <= c.holes.length; s++) {
    const legs = []; for (let i = 0; i < n; i++) legs.push(hrLeg(c.key, s + i));
    const nums = legs.map(l => l.hole + 1), yards = legs.reduce((a, l) => a + l.yards, 0);
    TRACKS[`${c.key}-${s}-${n}`] = { course: c.key, courseName: c.name, startHole: s, n, legs, yards, board: `${c.key}-${s}-${n}`,
      name: n === 1 ? `Hole ${nums[0]}: ${legs[0].name}` : `Holes ${nums.join(' → ')}`,
      desc: legs.map(l => `${l.hole + 1}. ${l.name} (par ${l.par})`).join(' · ') + ` · about ${yards} yd` };
  }
}
const hrRaceId = (ck, s, n) => `${ck}-${s}-${n}`;
function hrRandomRace(except) { const ks = Object.keys(TRACKS).filter(k => k !== except); return ks[Math.floor(Math.random() * ks.length)] || except; }

/* ---------------- The ground for a hole (Free Drive terrain, any hole of any course) ---------------- */
function hrLoadWorld(ck, idx) {
  const h = hrCourse(ck).holes[idx], keep = HOLES[0]; HOLES[0] = h; // loadHole() takes a Free Drive hole from HOLES: lend it this one for the call
  try { loadHole(0, { drive: true }); } finally { HOLES[0] = keep; }
  if (HR.prevCourse == null) HR.prevCourse = G.course; // (the course you picked on the title screen comes back when you leave the drive)
  H.hrKey = ck + ':' + idx; G.course = ck === 'coast' ? 'coast' : 'parkland'; hrSnapLeg(hrLeg(ck, idx));
  hrShowCourse();
}
function hrShowCourse() { document.querySelectorAll('.courseBtn').forEach(o => { const on = o.dataset.course === G.course; o.classList.toggle('on', on); o.setAttribute('aria-checked', on); }); }
{ const baseExit = exitDrive; exitDrive = function () { const r = baseExit.apply(this, arguments); if (HR.prevCourse != null) { G.course = HR.prevCourse; HR.prevCourse = null; hrShowCourse(); } return r; }; } // leaving Free Drive or a trial puts your course choice back
function hrEnsureWorld(ck, idx) { if (!(H && H.drive && !H.isle && H.hrKey === ck + ':' + idx)) { hrLoadWorld(ck, idx); return true; } return false; }
function hrFreeSpawn() { // Free drive: on the tee of the chosen hole, pointing down it, with the light guide
  const f = HR.free; if (!f) return; const leg = hrLeg(f.course, f.hole); ttPlaceAtLeg(leg); hrGuideBuild(leg);
}

/* ---------------- The light guide: pale chevrons from the tee to the green, a ring on the green ---------------- */
function hrGuideClear() { if (HR.guide) { scene.remove(HR.guide); HR.guide.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); HR.guide = null; } }
function hrGuideBuild(leg) {
  hrGuideClear(); const g = new THREE.Group(), pts = [leg.tee, ...leg.gates], samples = [];
  for (let i = 0; i + 1 < pts.length; i++) { const a = pts[i], b = pts[i + 1], L = hrDist(a, b), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); for (let d = i ? 0 : 12; d < L - 4; d += 9) samples.push([a[0] + (b[0] - a[0]) * d / L, a[1] + (b[1] - a[1]) * d / L, yaw]); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 1.6, -1.5, 0, -1.1, 0, 0, -.3, 0, 0, 1.6, 0, 0, -.3, 1.5, 0, -1.1]), 3));
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .8, depthWrite: false, side: THREE.DoubleSide });
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, samples.length)); im.frustumCulled = false; im.renderOrder = 2;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new V3(), sc = new V3(2.2, 1, 2.2);
  samples.forEach(([x, z, yaw], i) => { e.set(0, yaw, 0); q.setFromEuler(e); p.set(x, Math.max(heightAt(x, z), H.seaY) + .22, z); m.compose(p, q, sc); im.setMatrixAt(i, m); }); im.count = samples.length; g.add(im);
  const ring = (x, z, r0, r1, col, op) => { const mesh = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide })); mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, heightAt(x, z) + .3, z); mesh.renderOrder = 2; g.add(mesh); };
  ring(leg.tee[0], leg.tee[1], 2.6, 3.4, 0xffffff, .5); ring(leg.green[0], leg.green[1], leg.r * 1.05, leg.r * 1.05 + .9, 0xffe58a, .6);
  scene.add(g); HR.guide = g;
}

/* ---------------- Between holes: green to the next tee ---------------- */
function hrTransEl() {
  if (HR.transEl) return HR.transEl; const el = document.createElement('div'); el.id = 'hrTrans'; el.setAttribute('role', 'status'); document.body.appendChild(el); HR.transEl = el; return el;
}
function hrTransHide() { if (HR.transEl) HR.transEl.classList.remove('on'); const f = document.getElementById('fade'); if (f && HR.fading) { f.style.opacity = 0; HR.fading = false; } }
function hrLegDone() { // the green of one hole reached, another to go
  const t = TT.run, tr = TRACKS[t.track], a = tr.legs[t.leg], b = tr.legs[t.leg + 1]; cart.v = 0; chFanfare();
  t.trans = { k: 0, loaded: false, faded: false, from: a, to: b, at: t.t };
  const el = hrTransEl(); el.textContent = '';
  const mk = (cls, txt) => { const d = document.createElement('div'); d.className = cls; d.textContent = txt; el.appendChild(d); };
  mk('hrA', `🏁 Hole ${a.hole + 1} done · ${chFmt(t.t)}`); mk('hrB', `Next tee: Hole ${b.hole + 1}`); mk('hrC', `${b.name} · par ${b.par} · about ${b.yards} yd`);
  el.classList.add('on'); const f = document.getElementById('fade'); f.style.opacity = 1; HR.fading = true;
}
function hrTransTick(dt) {
  const t = TT.run, T = t.trans; T.k += dt; cart.v = 0; const f = document.getElementById('fade');
  if (!T.loaded && T.k >= .5) { // the screen is dark: change the ground, set the next leg up
    T.loaded = true; const tr = TRACKS[t.track]; ttClear(); hrEnsureWorld(T.to.course, T.to.hole); t.leg++; t.next = 0; t.last = null; ttBuild(t.track, t.leg); ttPlaceAtLeg(tr.legs[t.leg]);
    NAV.yaw = cart.h; showMsg(`Hole ${T.to.hole + 1}`, T.to.name, 2);
  }
  if (T.loaded && !T.faded && T.k >= 1.7) { T.faded = true; f.style.opacity = 0; HR.fading = false; HR.transEl.classList.remove('on'); }
  if (T.k >= 2.2) { t.trans = null; tone(660, .12, 'square', .1); tone(990, .25, 'square', .12, 0, .1); }
}
function hrGateLabel(t, g) { // the HUD line: the green you are going for
  const tr = TRACKS[t.track], leg = tr.legs[t.leg], pre = tr.n > 1 ? `Hole ${leg.hole + 1} · ` : '';
  return pre + (t.leg === tr.n - 1 ? 'FINISH ' : 'GREEN ');
}
function hrSplitsText(track, splits) { // one split per hole
  const tr = TRACKS[track]; return tr.legs.map((l, i) => splits[i] != null ? `${tr.n > 1 ? `<b>Hole ${l.hole + 1}</b> ` : ''}${i === tr.n - 1 ? 'FINISH' : 'GREEN'} ${chFmt(splits[i])}` : null).filter(Boolean).join('<br>');
}
/* Where the arrow points. The leg's fairway points are hidden route points: never checkpoints, only a silent guide. The arrow aims at the green gate when a straight run to it is dry and clear;
   otherwise at the farthest hidden point ahead that is, so The Leap's inlet or a pond in the fairway is steered round. */
function hrNavTarget(t, g) {
  const T = NAV.tgt = NAV.tgt && NAV.tgt.run === t ? NAV.tgt : { run: t, leg: -1, k: 0, at: -1e9, x: g.x, z: g.z };
  if (T.leg !== t.leg) { T.leg = t.leg; T.k = 0; T.at = -1e9; }
  if (Math.abs(t.t - T.at) < .25) return T; T.at = t.t; // (twice a second of RACE time, not wall time: the same drive picks the same targets every run)
  const pts = [...ttLeg(t).gates.slice(0, -1), [g.x, g.z]], c = [cart.pos.x, cart.pos.z];
  // a hidden point is passed when the cart is within 16 yd of it, or has gone beyond the line across the route at it (so circling a point that is hard to hit never holds the arrow there)
  while (T.k < pts.length - 1) { const a = pts[T.k], b = pts[T.k + 1], d = hrDist(c, a); if (d < 16 || (d < 70 && (c[0] - a[0]) * (b[0] - a[0]) + (c[1] - a[1]) * (b[1] - a[1]) > 0)) T.k++; else break; }
  let pick = null; for (let i = pts.length - 1; i >= T.k && !pick; i--) if (hrDry(c, pts[i])) pick = pts[i];
  if (!pick) pick = pts[T.k]; T.x = pick[0]; T.z = pick[1]; return T;
}

/* ---------------- Menus ---------------- */
{
  const css = document.createElement('style');
  css.textContent = `
#hrTrans { position: fixed; inset: 0; z-index: 60; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 6px; text-align: center; color: #fff; padding: 0 20px; pointer-events: none; font-family: var(--display, system-ui); text-shadow: 0 2px 8px rgba(0,0,0,.7); }
#hrTrans.on { display: flex; } #hrTrans .hrA { font-weight: 800; font-size: calc(18px * var(--ts, 1)); color: #7dffb0; } #hrTrans .hrB { font-weight: 900; font-size: calc(30px * var(--ts, 1)); color: #ffd24a; } #hrTrans .hrC { font-weight: 700; font-size: calc(16px * var(--ts, 1)); opacity: .9; }
.hrPanel { max-width: 560px; padding: 14px 16px 12px; max-height: 94vh; max-height: 94dvh; overflow-y: auto; overscroll-behavior: contain; }
.hrPanel h2 { margin: 0 0 4px; } .hrPanel .sub { margin: 0 0 8px; }
.hrRow { display: flex; align-items: center; gap: 8px; margin: 6px 0; flex-wrap: wrap; } .hrRow > label { font: 800 calc(13px * var(--ts, 1)) var(--display, system-ui); opacity: .85; min-width: 74px; }
.hrSeg { display: flex; gap: 6px; flex: 1 1 auto; } .hrSeg button, .hrNums button { min-height: 44px; font: 800 calc(16px * var(--ts, 1)) var(--display, system-ui); color: #fff; background: rgba(255,255,255,.1); border: 1px solid rgba(255,255,255,.3); border-radius: 12px; cursor: pointer; touch-action: manipulation; }
.hrSeg button { flex: 1; padding: 0 10px; } .hrSeg button.on, .hrNums button.on { background: #ffd24a; color: #2b1300; border-color: #ffd24a; }
.hrNums { display: flex; flex-wrap: wrap; gap: 6px; flex: 1 1 100%; } .hrNums button { width: 44px; padding: 0; }
.hrCard { background: rgba(255,255,255,.07); border: 1px solid rgba(255,255,255,.18); border-radius: 14px; padding: 10px 12px; margin: 8px 0; display: flex; flex-direction: column; gap: 3px; }
.hrCard b { font: 800 calc(19px * var(--ts, 1)) var(--display, system-ui); color: #ffd24a; } .hrCard .d { font-size: calc(12.5px * var(--ts, 1)); opacity: .85; line-height: 1.3; } .hrCard .best { font: 800 calc(15px * var(--ts, 1)) var(--display, system-ui); }
.hrCard ol { margin: 0; padding: 0; list-style: none; font-size: calc(13px * var(--ts, 1)); } .hrCard li { display: flex; justify-content: space-between; gap: 8px; opacity: .9; } .hrCard li.me { color: #ffd24a; font-weight: 800; }
.hrGo { display: flex; gap: 8px; } .hrGo button { min-height: 50px; font: 900 calc(19px * var(--ts, 1)) var(--display, system-ui); border: 0; border-radius: 999px; cursor: pointer; touch-action: manipulation; padding: 8px 14px; }
.hrGo .st { flex: 1 1 auto; color: #2b1300; background: #ffd24a; box-shadow: 0 4px 0 #b8860b; } .hrGo .rnd { flex: 0 0 auto; color: #fff; background: rgba(255,255,255,.14); border: 1px solid rgba(255,255,255,.3); font-size: calc(16px * var(--ts, 1)); }
.hrList { display: grid; grid-template-columns: 1fr; gap: 6px; margin: 6px 0; } .hrList button { min-height: 52px; text-align: left; display: flex; flex-direction: column; justify-content: center; gap: 1px; padding: 6px 12px; color: #fff; background: rgba(255,255,255,.09); border: 1px solid rgba(255,255,255,.22); border-radius: 12px; cursor: pointer; touch-action: manipulation; font: 800 calc(15px * var(--ts, 1)) var(--display, system-ui); }
.hrList button small { font-weight: 600; opacity: .8; font-size: calc(12px * var(--ts, 1)); } .hrList button.on { border-color: #ffd24a; background: rgba(255,210,74,.18); }
@media (max-height: 500px) { .hrPanel { padding: 8px 12px 8px; } .hrPanel h2 { font-size: 20px; margin-bottom: 2px; } .hrPanel .sub { display: none; } .hrRow { margin: 3px 0; } .hrCard { margin: 4px 0; padding: 6px 10px; } .hrCard .d { display: none; } .hrGo button { min-height: 42px; } .hrList { grid-template-columns: 1fr 1fr; } .hrSeg button, .hrNums button { min-height: 38px; } }
`;
  document.head.appendChild(css);
}
const hrEl = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
function hrSelValid() { // keep the selection on a race that exists
  const cs = hrCourses(), S = HR.sel; if (!cs.some(c => c.key === S.course)) S.course = cs[0].key; const c = hrCourse(S.course);
  S.n = Math.min(Math.max(1, S.n | 0), Math.min(3, c.holes.length)); S.start = Math.min(Math.max(0, S.start | 0), c.holes.length - S.n);
}
function hrSelector(box, redraw) { // course tabs, 1/2/3 holes, the start hole: shared by the Time Trial menu and the leaderboard
  hrSelValid(); const S = HR.sel, cs = hrCourses(), c = hrCourse(S.course);
  if (cs.length > 1) { const r = hrEl('div', 'hrRow'), seg = hrEl('div', 'hrSeg'); seg.setAttribute('role', 'tablist'); seg.setAttribute('aria-label', 'Course');
    for (const k of cs) { const b = hrEl('button', k.key === S.course ? 'on' : '', k.name); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k.key === S.course); b.dataset.course = k.key; b.onclick = () => { S.course = k.key; S.start = 0; redraw(); }; seg.appendChild(b); }
    r.append(seg); box.appendChild(r); }
  { const r = hrEl('div', 'hrRow'), seg = hrEl('div', 'hrSeg'); r.appendChild(hrEl('label', '', 'Holes')); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Holes in the race');
    for (let n = 1; n <= Math.min(3, c.holes.length); n++) { const b = hrEl('button', n === S.n ? 'on' : '', String(n)); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', n === S.n); b.dataset.n = n; b.onclick = () => { S.n = n; redraw(); }; seg.appendChild(b); }
    r.appendChild(seg); box.appendChild(r); }
  { const r = hrEl('div', 'hrRow'), nums = hrEl('div', 'hrNums'); r.appendChild(hrEl('label', '', 'Start at hole')); nums.setAttribute('role', 'radiogroup'); nums.setAttribute('aria-label', 'Start hole');
    for (let s = 0; s + S.n <= c.holes.length; s++) { const b = hrEl('button', s === S.start ? 'on' : '', String(s + 1)); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', s === S.start); b.dataset.start = s; b.setAttribute('aria-label', `Start at hole ${s + 1}, ${c.holes[s].name}`); b.onclick = () => { S.start = s; redraw(); }; nums.appendChild(b); }
    r.appendChild(nums); box.appendChild(r); }
  return TRACKS[hrRaceId(S.course, S.start, S.n)];
}
function ttPickRender() {
  const panel = chEl('ttSheet').firstElementChild; panel.textContent = ''; panel.className = 'panel hrPanel';
  panel.append(hrEl('h2', '', '⏱ Time Trial'), hrEl('p', 'sub', 'Drive from the tee to the green. Pick a race of 1 to 3 holes.'));
  const tr = hrSelector(panel, ttPickRender), id = hrRaceId(HR.sel.course, HR.sel.start, HR.sel.n), card = hrEl('div', 'hrCard'), best = chBoard(id)[0];
  card.append(hrEl('b', '', tr.name), hrEl('span', 'd', tr.desc), hrEl('div', 'best', best ? 'Your best ' + chFmt(best.t) : 'No time yet'));
  const ol = hrEl('ol'), rows = chBoard(id).slice(0, 3); rows.forEach((r, i) => { const li = hrEl('li', 'me'); li.append(hrEl('span', '', `${i + 1}. ${r.name || '—'}`), hrEl('span', '', chFmt(r.t))); ol.appendChild(li); }); if (rows.length) card.appendChild(ol);
  const go = hrEl('div', 'hrGo'), st = hrEl('button', 'st', 'Start ▶'), rnd = hrEl('button', 'rnd', '🎲 Random'); st.type = rnd.type = 'button'; st.id = 'hrStart'; rnd.id = 'hrRandom';
  st.onclick = () => ttStartFromTitle(id); rnd.onclick = () => ttStartFromTitle(hrRandomRace()); go.append(st, rnd);
  const close = hrEl('button', 'go alt sheetClose', 'Back'); close.type = 'button'; close.onclick = ttPickClose; panel.append(card, go, close);
}
function ttPickOpen() { ttPickRender(); chEl('ttSheet').classList.remove('hidden'); chEl('ttNew').hidden = true; try { localStorage.setItem('ccg-tt-seen', '1'); } catch (e) {} }
function ttPickClose() { chEl('ttSheet').classList.add('hidden'); }
function ttStartFromTitle(track) { // Free Drive straight into the race: flyover, then 3-2-1
  const tr = TRACKS[track]; if (!tr) return; ttPickClose(); if (typeof lbClose === 'function') lbClose();
  startDrive({ course: tr.course, hole: tr.legs[0].hole }); ttStart(track);
}
function chSharedRefreshPicker() { if (!chEl('ttSheet').classList.contains('hidden')) ttPickRender(); }
chEl('ttBtn').onclick = ttPickOpen;
addEventListener('keydown', e => { if (e.code === 'Escape' && !chEl('ttSheet').classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); ttPickClose(); } }, true);

/* Leaderboard sheet: the same picker, your times for the race it shows */
function lbRender() {
  const panel = chEl('lbSheet').firstElementChild; panel.textContent = ''; panel.className = 'panel hrPanel';
  panel.appendChild(hrEl('h2', '', '🏆 Leaderboard')); const id0 = hrSelector(panel, lbRender), id = hrRaceId(HR.sel.course, HR.sel.start, HR.sel.n);
  const body = hrEl('div', 'lbBody'); panel.append(hrEl('div', 'sub', id0.name)); panel.appendChild(body); chLbRender(body, id);
  const btns = hrEl('div', 'hrGo'), race = hrEl('button', 'st', '⏱ Race this'), back = hrEl('button', 'rnd', 'Back'); race.type = back.type = 'button'; race.onclick = () => { lbClose(); ttStartFromTitle(id); }; back.onclick = lbClose; btns.append(race, back); panel.appendChild(btns);
}
function lbOpen() { lbRender(); chEl('lbSheet').classList.remove('hidden'); }
function lbClose() { chEl('lbSheet').classList.add('hidden'); }
chEl('lbBtn').onclick = lbOpen;
addEventListener('keydown', e => { if (e.code === 'Escape' && !chEl('lbSheet').classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); lbClose(); } }, true);

/* Free drive: pick the hole to start at (untimed, no pressure) */
{
  const sh = document.createElement('div'); sh.id = 'fdSheet'; sh.className = 'overlay sheet hidden'; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-label', 'Free drive'); sh.innerHTML = '<div class="panel hrPanel"></div>';
  document.getElementById('ttSheet').after(sh);
}
function fdPickRender() {
  const panel = chEl('fdSheet').firstElementChild; panel.textContent = ''; hrSelValid(); const S = HR.sel, cs = hrCourses(), c = hrCourse(S.course);
  panel.append(hrEl('h2', '', 'Free drive'), hrEl('p', 'sub', 'No timer, no pressure. Pick a hole to drive; a light guide shows the way from tee to green.'));
  if (cs.length > 1) { const r = hrEl('div', 'hrRow'), seg = hrEl('div', 'hrSeg'); seg.setAttribute('role', 'tablist'); for (const k of cs) { const b = hrEl('button', k.key === S.course ? 'on' : '', k.name); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k.key === S.course); b.dataset.course = k.key; b.onclick = () => { S.course = k.key; fdPickRender(); }; seg.appendChild(b); } r.appendChild(seg); panel.appendChild(r); }
  const list = hrEl('div', 'hrList'); c.holes.forEach((h, i) => { const b = hrEl('button', i === (HR.free && HR.free.course === c.key ? HR.free.hole : -1) ? 'on' : ''); b.type = 'button'; b.dataset.hole = i; b.append(hrEl('span', '', `${i + 1}. ${h.name}`), hrEl('small', '', `Par ${h.par} · about ${hrLeg(c.key, i).yards} yd`)); b.onclick = () => fdStart(c.key, i); list.appendChild(b); });
  const close = hrEl('button', 'go alt sheetClose', 'Back'); close.type = 'button'; close.onclick = fdPickClose; panel.append(list, close);
}
function fdPickOpen() { fdPickRender(); chEl('fdSheet').classList.remove('hidden'); }
function fdPickClose() { chEl('fdSheet').classList.add('hidden'); }
function fdStart(ck, hole) { fdPickClose(); try { localStorage.setItem('ccg-fd-hole', JSON.stringify({ course: ck, hole })); } catch (e) {} if (G.state === 'drive') hrFreeSwitch(ck, hole); else startDrive({ course: ck, hole }); }
function hrFreeSwitch(ck, hole) { // already driving: move to another hole's tee
  if (TT.run) ttStop(); endFishing(); HR.free = { course: ck, hole }; hrEnsureWorld(ck, hole); DRV.boat = false; if (typeof updateBoatLook === 'function') updateBoatLook(0); hrFreeSpawn();
}
function hrFreeDefault() { // Free drive starts at once, on the hole you last picked (hole 3 the first time, as before); Menu > Change hole picks another
  let r = null; try { r = JSON.parse(localStorage.getItem('ccg-fd-hole') || 'null'); } catch (e) {}
  const c = r && hrCourses().find(c => c.key === r.course); return c && Number.isInteger(r.hole) && r.hole >= 0 && r.hole < c.holes.length ? { course: r.course, hole: r.hole } : { course: hrCourses()[0].key, hole: Math.min(2, hrCourses()[0].holes.length - 1) };
}
chEl('driveBtn').onclick = () => startDrive(hrFreeDefault());
addEventListener('keydown', e => { if (e.code === 'Escape' && !chEl('fdSheet').classList.contains('hidden')) { e.preventDefault(); e.stopPropagation(); fdPickClose(); } }, true);

hrBuildTracks();

/* A Menu entry while driving: jump to another hole's tee (ends a race in progress) */
{
  const btns = document.querySelector('#driveHud .dBtns'), menu = document.getElementById('dMenu');
  if (btns && menu) { const b = document.createElement('button'); b.type = 'button'; b.id = 'dHole'; b.textContent = '⛳ Change hole'; b.onclick = () => { const bar = document.getElementById('hcBar'); if (bar) bar.classList.remove('open'); fdPickOpen(); }; btns.insertBefore(b, menu); }
}
