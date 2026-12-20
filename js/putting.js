'use strict';
// Putts and gimme, water relief choices, fairway yardage markers and the one club-advice chip. Loaded after progress.js; everything here wraps existing functions
// (as caddy.js and progress.js do), so the swing, the sim and online play are untouched.
//  - Putts are counted per hole (G.putts) and shown on the scorecard (not in Family) and in Stats. A gimme (a rest on the green inside GIMME_YD, about 2 ft) is automatic on Easy and in
//    Family, a Settings toggle (default off) on Normal and Pro. It counts one stroke and one putt and is marked "g" on the card. Not in Vs Paul or online (Paul and the other
//    player putt out, so the strokes stay comparable) nor on the range, the island or the Gardens.
//  - Water relief: after a splash the ball is placed at the default, "Drop near the splash", and a small panel offers "Other options" (Back on the line, Replay from last spot).
//    Each costs the same +1 penalty that ballStop already added. Family has the one choice. Vs Paul and online keep the old automatic drop (dropFromWater).
//  - Yardage markers: 100 / 150 / 200 yd to the green, on the fairway, built into holeGroup.
//  - Club advice: one small chip under the club name (the caddy's line is the other half). The Bag keeps its carry table.

const GIMME_YD = 2 / 3; // 2 ft
const PUT = { gimme: false };
try { PUT.gimme = localStorage.getItem('ccg-gimme') === '1'; } catch (e) {}
G.putts = 0; G.gimmeNow = false; G.holePutts = []; G.holeGimme = [];

const putSolo = () => !G.range && !G.pturn && !G.vsPaul && !G.online && !G.secret && !G.volc && !(H && (H.isle || H.drive));
function gimmeActive() { return putSolo() && (famOn() || G.diff === 'easy' || PUT.gimme); }
function gimmeMode() { return famOn() ? 'family' : G.diff === 'easy' ? 'auto' : PUT.gimme ? 'on' : 'off'; }

/* ---------------- Putt counting and the gimme ---------------- */
{
  const bh = hit;
  hit = function () {
    const putter = G.club === PUTTER && G.state === 'aim' && !G.pturn && !G.range;
    const r = bh.apply(this, arguments);
    if (putter && G.state === 'flight') G.putts++;
    return r;
  };
  const bs = ballStop;
  ballStop = function (res) {
    if (res === 'rest' && G.sim && !G.pickUp && gimmeActive() && surfAt(G.ball.x, G.ball.z) === 'green' && d2(G.ball, H.pinV) <= GIMME_YD) {
      G.strokes++; G.putts++; G.gimmeNow = true; // the conceded putt: one stroke
      try { if (typeof RW !== 'undefined') RW.putts++; } catch (e) {} // (the end-of-round wrap-up, js/wrapup.js, counts putts too: it sees the gimme as one)
      G.shotFrom.copy(G.ball); G.shotStartDist = d2(G.ball, H.pinV); G.sim.putt = true; // (the stats read this shot as a tap-in, not as the putt before it)
      const r = bs.call(this, 'holed');
      showMsg(holeScoreName(G.strokes - H.par, G.strokes), 'Gimme! Inside 2 ft · counts as 1 stroke', 3);
      return r;
    }
    return bs.apply(this, arguments);
  };
  const sh = startHole;
  startHole = function () {
    if (!G.scores.length) { G.holePutts = []; G.holeGimme = []; }
    G.putts = 0; G.gimmeNow = false; reliefClear();
    return sh.apply(this, arguments);
  };
  const rr = resumeRound;
  resumeRound = function () { G.holePutts = []; G.holeGimme = []; return rr.apply(this, arguments); };
  const hd = holeDone;
  holeDone = function () {
    const hole = G.hole; G.holePutts[hole] = G.putts; G.holeGimme[hole] = !!G.gimmeNow;
    reliefClear();
    const r = hd.apply(this, arguments);
    try { puttCard(); } catch (e) { console.error('scorecard', e); }
    try { if (progActive()) { progStat('putts', G.putts); progStat('puttHoles'); if (G.putts === 1) progStat('onePutts'); if (G.gimmeNow) progStat('gimmes'); progSave(); } } catch (e) {}
    return r;
  };
}
function puttCard() { // the Putts column (not in Family) and a legend for the gimme mark
  if (famOn() || G.vsPaul) return; // (a match card already has Paul and Won columns)
  const body = $('cardBody'), tbl = body && body.querySelector('table.sc'); if (!tbl) return;
  const rows = [...tbl.querySelectorAll('tr')], holes = curHoles(); let gm = false;
  const sum = (a, b) => { let t = 0, n = 0; for (let i = a; i < Math.min(b, holes.length); i++) if (G.holePutts[i] != null && G.scores[i] != null) { t += G.holePutts[i]; n++; } return n ? t : '–'; }; // Out = holes 1-9, In = 10-18, Total = all (a half with no hole played shows a dash)
  if (G.quick) { const p = document.createElement('p'); p.className = 'sub'; p.textContent = `Putts: ${G.putts}${G.gimmeNow ? ' (one was a gimme)' : ''}`; const b = $('cardBtn'); if (b) b.parentNode.insertBefore(p, b); return; }
  rows.forEach((tr, k) => {
    const cells = tr.children; if (cells.length < 3) return;
    const c = document.createElement(k === 0 ? 'th' : 'td');
    if (k === 0) { c.textContent = 'Putts'; c.className = 'pt'; }
    else if (k <= holes.length) { const p = G.holePutts[k - 1]; c.className = 'pt'; if (p == null || G.scores[k - 1] == null) c.textContent = '–'; else { c.textContent = p; if (G.holeGimme[k - 1]) { gm = true; const s = document.createElement('sup'); s.className = 'gm'; s.title = 'Gimme'; s.textContent = 'g'; c.append(s); } } }
    else { const lab = (cells[0].textContent || '').trim(); c.className = 'pt'; c.append(Object.assign(document.createElement('b'), { textContent: lab === 'Out' ? sum(0, 9) : lab === 'In' ? sum(9, 18) : sum(0, holes.length) })); }
    cells[2].after(c);
  });
  if (gm) { const p = document.createElement('p'); p.className = 'sub puttLegend'; p.textContent = 'g = gimme: a putt inside about 2 ft, counted as one stroke'; tbl.parentNode.insertBefore(p, tbl.nextSibling); }
}
{ // Stats pane: putts per hole, one-putts and gimmes
  const sp = progStatsPane;
  progStatsPane = function () {
    const pane = sp.apply(this, arguments);
    try {
      const S = PROG.stats, rows = pane.querySelector('.progRows'); if (!rows) return pane;
      const add = (k, v) => { const r = progEl('div', 'progRow'); r.append(progEl('span', null, k), progEl('b', null, v)); rows.insertBefore(r, rows.children[Math.min(rows.children.length, 12)]); };
      add('Gimmes', S.gimmes || 0); add('One-putts', S.puttHoles ? `${S.onePutts || 0} of ${S.puttHoles}` : '–'); add('Putts per hole', S.puttHoles ? (S.putts / S.puttHoles).toFixed(2) : '–');
    } catch (e) {}
    return pane;
  };
}
{ // the Settings toggle
  const b = typeof $ === 'function' ? document.getElementById('gimmeBtn') : null;
  const sync = () => { if (!b) return; b.textContent = PUT.gimme ? 'On' : 'Off'; b.classList.toggle('on', PUT.gimme); b.setAttribute('aria-checked', PUT.gimme); };
  if (b) b.onclick = () => { PUT.gimme = !PUT.gimme; try { localStorage.setItem('ccg-gimme', PUT.gimme ? '1' : '0'); } catch (e) {} sync(); };
  sync();
}

/* ---------------- Water relief ---------------- */
const RELIEF = { pending: false, opts: null, kind: 'splash', open: false };
const reliefEligible = () => putSolo() && !G.pturn && H && !H.drive;
function reliefOk(x, z, allowGT) { // dry, in bounds, not on a green or tee (unless allowed), clear of trunks and solids, with dry ground a yard around it
  const s = surfAt(x, z); if (s === 'water' || s === 'ob') return false; if (!allowGT && (s === 'green' || s === 'tee')) return false;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = surfAt(x + dx, z + dz); if (n === 'water' || n === 'ob') return false; }
  for (const t of trees) if (Math.hypot(x - t.x, z - t.z) < t.tr + 1.4) return false;
  return !(typeof solidClear === 'function' && solidClear(x, z, false) < .8);
}
function reliefSplash(entry, from) { // the nearest dry spot to the splash, on the shooter's side of the water and no nearer the pin
  if (H.drops) { let best = H.drops[0]; for (const q of H.drops) if (Math.hypot(q[0] - entry.x, q[1] - entry.z) < Math.hypot(best[0] - entry.x, best[1] - entry.z)) best = q; return { x: best[0], z: best[1] }; } // a hole with a fair drop spot (Cliffside's Mussel Cove)
  const dFrom = d2(entry, from), dPin = Math.hypot(entry.x - H.pin[0], entry.z - H.pin[1]);
  for (const strict of [true, false]) for (let r = 1.5; r <= 36; r += 1.5) {
    let best = null, bd = 1e9;
    for (let a = 0; a < 24; a++) {
      const x = entry.x + Math.cos(a / 24 * 6.2832) * r, z = entry.z + Math.sin(a / 24 * 6.2832) * r;
      if (!reliefOk(x, z, false) || (strict && surfAt(x, z) === 'bunker')) continue;
      if (Math.hypot(x - from.x, z - from.z) > dFrom + 2 || Math.hypot(x - H.pin[0], z - H.pin[1]) < dPin - 1) continue;
      const d = Math.hypot(x - from.x, z - from.z); if (d < bd) { bd = d; best = { x, z }; }
    }
    if (best) return best;
  }
  return null;
}
function reliefLine(entry, from) { // back on the line from the pin through the splash: the first dry spot walking back toward where it was hit from
  const dx = from.x - entry.x, dz = from.z - entry.z, L = Math.hypot(dx, dz); if (L < 1) return null; const ux = dx / L, uz = dz / L;
  for (let d = 0; d < L; d += 1) { const x = entry.x + ux * d, z = entry.z + uz * d; if (reliefOk(x, z, false)) { const x2 = x + ux * 2, z2 = z + uz * 2; return d + 2 < L && reliefOk(x2, z2, false) ? { x: x2, z: z2 } : { x, z }; } }
  return null;
}
function reliefOptions(entry, from) { // the three choices as { x, z } spots; the splash drop is always there (falling back to the line, then the last spot)
  const replay = { x: from.x, z: from.z }, line = H.drops ? null : reliefLine(entry, from), splash = reliefSplash(entry, from) || line || replay;
  const far = (a, b) => !b || Math.hypot(a.x - b.x, a.z - b.z) > 2.5;
  return { splash, line: line && far(line, splash) ? line : null, replay: far(replay, splash) && (!line || far(replay, line)) ? replay : null, back: { line: line ? d2(entry, line) : 0, replay: d2(entry, replay) } };
}
{
  const bd = dropFromWater;
  dropFromWater = function () {
    if (!reliefEligible()) { RELIEF.pending = false; return bd.apply(this, arguments); }
    const entry = G.ball.clone(), from = G.shotFrom.clone(), o = reliefOptions(entry, from);
    RELIEF.opts = o; RELIEF.pending = true; RELIEF.kind = 'splash'; RELIEF.open = false;
    G.ball.set(o.splash.x, heightAt(o.splash.x, o.splash.z) + BALL_R, o.splash.z);
  };
  const ea = enterAim;
  enterAim = function () { const r = ea.apply(this, arguments); reliefRender(); return r; };
}
const reliefEl = document.createElement('div'); reliefEl.id = 'reliefBar'; reliefEl.className = 'hidden'; reliefEl.setAttribute('role', 'group'); reliefEl.setAttribute('aria-label', 'Water relief'); $('hud').appendChild(reliefEl);
reliefEl.addEventListener('pointerdown', e => e.stopPropagation()); reliefEl.addEventListener('click', e => e.stopPropagation());
function reliefClear() { RELIEF.pending = false; RELIEF.opts = null; RELIEF.open = false; reliefEl.classList.add('hidden'); reliefEl.textContent = ''; reliefEl.dataset.k = ''; }
function reliefRender() {
  const o = RELIEF.opts, show = RELIEF.pending && o && G.state === 'aim' && G.meter.phase === 0 && !G.pturn;
  if (!show) { if (!reliefEl.classList.contains('hidden')) { reliefEl.classList.add('hidden'); reliefEl.dataset.k = ''; } return; }
  const fam = famOn(), more = !fam && (o.line || o.replay), k = [RELIEF.kind, RELIEF.open, fam, !!o.line, !!o.replay].join();
  reliefEl.classList.remove('hidden'); if (reliefEl.dataset.k === k) return; reliefEl.dataset.k = k; reliefEl.textContent = '';
  const mk = (cls, txt, fn, pressed) => { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = txt; if (pressed != null) b.setAttribute('aria-pressed', pressed); b.onclick = e => { e.stopPropagation(); b.blur(); fn(); }; return b; };
  const h = document.createElement('div'); h.className = 'rHead'; h.textContent = 'Splash! +1 penalty'; reliefEl.append(h);
  reliefEl.append(mk('rMain' + (RELIEF.kind === 'splash' ? ' sel' : ''), RELIEF.kind === 'splash' ? 'Drop near the splash ✓' : 'Drop near the splash', () => reliefPick('splash'), RELIEF.kind === 'splash'));
  if (more) {
    if (!RELIEF.open) reliefEl.append(mk('rOther', 'Other options', () => { RELIEF.open = true; reliefRender(); }));
    else {
      if (o.line) reliefEl.append(mk('rAlt' + (RELIEF.kind === 'line' ? ' sel' : ''), `Back on the line · ${Math.round(o.back.line)} yd back`, () => reliefPick('line'), RELIEF.kind === 'line'));
      if (o.replay) reliefEl.append(mk('rAlt' + (RELIEF.kind === 'replay' ? ' sel' : ''), `Replay from last spot · stroke and distance · ${Math.round(o.back.replay)} yd back`, () => reliefPick('replay'), RELIEF.kind === 'replay'));
    }
  }
}
function reliefPick(kind) { // move the ball to that spot and re-aim from it (the penalty was added at the splash and is the same for each)
  const o = RELIEF.opts; if (!o || !o[kind] || G.state !== 'aim' || G.meter.phase !== 0) return false;
  const p = o[kind]; G.ball.set(p.x, heightAt(p.x, p.z) + BALL_R, p.z); RELIEF.kind = kind;
  freeFromTrunk(G.ball); scatterGrass(G.ball); G.club = autoClub(); G.aimYaw = G.club === PUTTER ? yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z) : smartAim();
  Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); cam.roll = 0; bubble.until = 0; reliefRender(); roundSave();
  return true;
}

/* ---------------- Fairway yardage markers ---------------- */
const MARKER_YDS = [100, 150, 200], MARKER_COL = { 100: 0xf2f2f2, 150: 0xd9342b, 200: 0x2f6fd0 };
function markerSpots() { // { yd, x, z, d } for each of 100 / 150 / 200 that has a fairway spot that far from the green (a short hole has fewer)
  const out = [], g = H.green, fw = H.fw || 14, path = [[0, 0], ...H.fairway]; if (!g || H.isle || H.drive || H.range) return out;
  const taken = [];
  for (const yd of MARKER_YDS) {
    let best = null, bs = 1e9;
    for (let k = 0; k < path.length - 1; k++) {
      const [ax, az] = path[k], [bx, bz] = path[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < .1) continue; const nx = -(bz - az) / L, nz = (bx - ax) / L;
      for (let u = 0; u <= L; u += .5) for (const off of [.5, -.5, .3, -.3, 0]) {
        const x = ax + (bx - ax) * u / L + nx * off * fw, z = az + (bz - az) * u / L + nz * off * fw, d = Math.hypot(x - g[0], z - g[1]), e = Math.abs(d - yd);
        if (e > 1.2 || surfAt(x, z) !== 'fairway' || !markerClear(x, z)) continue;
        const sc = e + Math.abs(off) * .05; if (sc < bs) { bs = sc; best = { yd, x, z, d }; }
      }
    }
    if (best && !taken.some(t => Math.hypot(t.x - best.x, t.z - best.z) < 12)) { out.push(best); taken.push(best); }
  }
  return out;
}
function markerClear(x, z) { // nothing else on that spot (a trunk, a solid) and flat dry ground around it
  for (const t of trees) if (Math.hypot(x - t.x, z - t.z) < t.tr + 1.5) return false;
  if (typeof solidClear === 'function' && solidClear(x, z, true) < 1) return false;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (surfAt(x + dx, z + dz) !== 'fairway') return false;
  return true;
}
function markerBuild(spots) { // a short post with a coloured cap and a yardage plate facing the tee, like the red tee markers: small, solid colours, no outline
  const grp = new THREE.Group(), post = M(0x6b4a2b, { roughness: .8 });
  for (const s of spots) {
    const y = heightAt(s.x, s.z), cap = M(MARKER_COL[s.yd], { roughness: .4 }), m = new THREE.Group();
    const p = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, .7, 10), post); p.position.y = .35; p.castShadow = true; m.add(p);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .05, 20), cap); disc.position.y = .74; m.add(disc);
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; const c = cv.getContext('2d');
    c.fillStyle = '#' + MARKER_COL[s.yd].toString(16).padStart(6, '0'); c.fillRect(0, 0, 128, 64); c.fillStyle = s.yd === 100 ? '#222' : '#fff'; c.font = '800 44px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(s.yd), 64, 34);
    const tex = new THREE.CanvasTexture(cv); tex.encoding = THREE.sRGBEncoding;
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(.6, .3), new THREE.MeshBasicMaterial({ map: tex })); plate.position.set(0, 1.0, 0); plate.rotation.y = Math.PI; m.add(plate); // faces back toward the tee (-z of the hole direction after the yaw below)
    const f = new THREE.Vector2(H.green[0] - s.x, H.green[1] - s.z); m.rotation.y = Math.atan2(f.x, f.y); // local +z toward the green; the plate faces local -z, back at the player
    m.position.set(s.x, y, s.z); m.userData.yd = s.yd; grp.add(m);
  }
  return grp;
}
{
  const lh = loadHole;
  loadHole = function (i, opts = {}) {
    const r = lh.apply(this, arguments);
    try {
      H.markers = []; if (!opts.range && !opts.isle && !opts.drive && !H.isle && !H.drive && holeGroup) {
        H.markers = markerSpots();
        if (H.markers.length) { // (three.js draws its object ids from Math.random: keep that off the game's own random stream, so a seeded simulation plays the same shots with or without markers)
          const mr = Math.random; let q = 12345; Math.random = () => (q = (q * 1664525 + 1013904223) >>> 0) / 4294967296;
          try { const g = markerBuild(H.markers); g.name = 'yardMarkers'; holeGroup.add(g); } finally { Math.random = mr; }
        }
      }
    } catch (e) { console.error('markers', e); H.markers = []; }
    return r;
  };
}

/* ---------------- One place for club advice: a small chip under the club name ---------------- */
const chipEl = document.createElement('div'); chipEl.id = 'clubChip'; chipEl.className = 'sub hidden'; $('tr').appendChild(chipEl);
function clubChipUpdate() {
  const on = !bagOpen && G.state === 'aim' && !G.range && !G.pturn && !!H && !H.drive && G.meter.phase === 0, rec = on ? autoClub() : -1;
  const txt = !on || rec === PUTTER ? '' : `Advice: ${CLUBS[rec].name}${rec === G.club ? ' ✓' : ''}`;
  if (chipEl.dataset.t !== txt) { chipEl.dataset.t = txt; chipEl.textContent = ''; if (txt) { const l = document.createElement('span'); l.className = 'advLbl'; l.textContent = 'Advice: '; const c = document.createElement('span'), nm = txt.slice(8), sh = nm.replace(/^(\w)\w* Wedge/, '$1W'); c.className = 'advClub'; c.textContent = nm; if (sh !== nm) { c.dataset.short = sh; chipEl.dataset.sh = sh; } else delete chipEl.dataset.sh; chipEl.append(l, c); } } // (the label is its own span so a very short screen can drop the word and keep the club: css/golfmenu.css)
  chipEl.classList.toggle('hidden', !txt);
  chipEl.classList.toggle('diff', !!txt && rec !== G.club);
}
{
  const uh = updateHud;
  updateHud = function () { const r = uh.apply(this, arguments); try { clubChipUpdate(); if (RELIEF.pending) { if (G.state === 'aim' && G.meter.phase > 0) reliefClear(); else reliefRender(); } } catch (e) {} return r; };
}
