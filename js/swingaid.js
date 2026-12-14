'use strict';
// Swing feedback line, Easy aids (aim-snap, one-tap swing) and colour-blind-safe cues. Loads after range.js (DIFFS, setDiff) and before paul/caddy/guided/online so their swingPress wrappers sit outside this one.
const SA = { fb: true, snap: null, one: null, cbp: false, last: null, timer: 0 }; // snap / one: null = the default for this level, true / false = the player's own choice
try { SA.fb = localStorage.getItem('ccg-fb') !== 'off'; SA.cbp = localStorage.getItem('ccg-cbp') === 'on'; const s = localStorage.getItem('ccg-snap'), o = localStorage.getItem('ccg-onetap'); SA.snap = s === 'on' ? true : s === 'off' ? false : null; SA.one = o === 'on' ? true : o === 'off' ? false : null; } catch (e) {}
const saGuided = () => typeof GU !== 'undefined' && !!GU.on; // the guided first hole teaches the three-press meter and its own aim: the aids wait until it is done
const saAvail = () => !saGuided() && (G.diff === 'easy' || famOn()); // the aids exist on Easy and in Family mode only: Medium and Pro play is never changed
const snapOn = () => saAvail() && (SA.snap === null ? true : SA.snap); // default on for Easy and Family
const oneTapOn = () => saAvail() && (SA.one === null ? famOn() : SA.one); // default on in Family, available but off on Easy

/* ---- 1. After-swing feedback line ---- */
function saFeedback(shot) { // pure: the one short line for a finished shot (timing in words, the club, carry vs intended; the miss type on Medium and up, never in Family)
  const fam = shot.fam, early = shot.acc > 0, off = shot.err !== 0;
  let word;
  if (off) word = (early ? 'early' : 'late');
  else if (shot.power > 0 && shot.carry > shot.intended * 1.12 + 2) word = 'hard';
  else if (shot.carry < shot.intended * .85 - 2) word = 'soft';
  else word = 'spot';
  const mild = Math.abs(shot.err) < .5;
  let t;
  if (fam) t = { spot: 'Spot on, lovely!', early: 'A bit early, nice try!', late: 'A bit late, nice try!', hard: 'A bit strong, nice try!', soft: 'A bit gentle, nice try!' }[word];
  else t = { spot: 'Spot on', early: mild ? 'A bit early' : 'Too early', late: mild ? 'A bit late' : 'Too late', hard: 'Too hard', soft: 'Too soft' }[word];
  let miss = '';
  if (!fam && shot.diff !== 'easy' && off) miss = Math.abs(shot.err) >= .7 ? (early ? 'thin' : 'fat') : (early ? 'pull' : 'push');
  const u = shot.putt ? 'roll' : 'carry';
  return `${t} · ${shot.club}${miss ? ' · ' + miss : ''} · ${u} ${Math.round(shot.carry)} of ${Math.round(shot.intended)} yds`;
}
{
  const baseHit = hit;
  hit = function (power, acc) { // remember how the swing went (hit() clamps and may be called with NaN)
    try {
    const p = Number.isFinite(power) ? clamp(power, 0, 1.5) : 0, a = Number.isFinite(acc) ? clamp(acc, -1, 1) : 0, D = dset(), club = CLUBS[G.club];
    const err = Math.abs(a) < D.zone ? 0 : clamp(a / .25 * D.err, -1, 1);
    const lie = SURF[surfAt(G.ball.x, G.ball.z)]; const full = clubCarry(G.club) * ((lie && lie.lie) || 1);
    SA.last = { acc: a, err, power: p, club: club.name, putt: G.club === PUTTER, diff: G.diff, fam: famOn(), intended: Math.max(1, Math.min(d2(G.ball, H.pinV), full)), carry: 0 };
    } catch (e) { SA.last = null; }
    return baseHit.apply(this, arguments);
  };
  const baseStop = ballStop;
  ballStop = function (res) {
    const r = baseStop.apply(this, arguments), sh = SA.last, s = G.sim;
    try {
      if (sh && SA.fb && s && !G.range && !G.pturn && !G.online && G.state !== 'title') {
        sh.carry = s.putt || !s.landed ? d2(G.ball, G.shotFrom) : s.carry; sh.fam = famOn();
        saShow(saFeedback(sh));
      }
    } catch (e) {}
    SA.last = null; return r;
  };
}
function saShow(text) {
  const m = $('msg'); if (!m || !m.firstChild) return; // (no banner on screen: nothing to hang the line on)
  let el = m.querySelector('.shotFb'); if (el) el.remove();
  el = document.createElement('small'); el.className = 'shotFb'; el.setAttribute('role', 'status'); el.textContent = text; m.append(el);
  clearTimeout(SA.timer); SA.timer = setTimeout(() => { const e2 = document.querySelector('#msg .shotFb'); if (e2) e2.remove(); }, 2000);
}

/* ---- 2. Easy aids ---- */
{
  const baseAim = enterAim;
  enterAim = function () {
    baseAim.apply(this, arguments);
    if (snapOn() && !G.range && !G.pturn && G.state === 'aim' && G.club !== PUTTER && !(G.strokes === 0 && H.aim)) { const y = smartAim(); if (Number.isFinite(y)) G.aimYaw = y; } // a new shot starts aimed at the flag (or round the trees); the designed tee line of a dogleg stays
  };
  const baseSwing = swingPress;
  swingPress = function () {
    const m = G.meter;
    if (G.state === 'aim' && oneTapOn() && !G.range && m.phase === 1) { // one tap sets power; the accuracy is automatic
      m.phase = 2; m.power = Math.max(.05, m.v); sfx.meter(); return hit(m.power, 0);
    }
    return baseSwing.apply(this, arguments);
  };
}

/* ---- 3. Colour-blind palette (tracer and ball markers) ---- */
function cbpTracerRGB(t, k) { return SA.cbp ? [k * (.1 + .85 * t), k * (.45 + .45 * t), k * (.8 - .55 * t)] : null; } // Okabe-Ito blue -> yellow: still told apart with any colour vision
function saApplyCbp() { document.body.classList.toggle('cbp', SA.cbp); const p = $('pMark'); if (p) p.textContent = SA.cbp ? '◆ Paul' : '▼ Paul'; } // (a different SHAPE as well as colour)

/* ---- Settings rows ---- */
function saSync() {
  document.body.classList.toggle('cbp', SA.cbp); document.body.classList.toggle('oneTapOn', oneTapOn());
  const set = (id, on, off) => { const b = $(id); if (!b) return; b.textContent = on ? 'On' : 'Off'; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); if (off !== undefined) { b.disabled = off; b.setAttribute('aria-disabled', off); } };
  set('fbBtn', SA.fb); set('snapBtn', snapOn(), !saAvail()); set('oneTapBtn', oneTapOn(), !saAvail()); set('cbpBtn', SA.cbp);
  const note = $('saNote'); if (note) note.textContent = saAvail() ? '' : 'Aim-snap and one-tap swing are for Easy and Family mode. They are off on Medium and Pro.';
}
function saStore(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
$('fbBtn').onclick = () => { SA.fb = !SA.fb; saStore('ccg-fb', SA.fb ? 'on' : 'off'); if (!SA.fb) { const e = document.querySelector('#msg .shotFb'); if (e) e.remove(); } saSync(); };
$('snapBtn').onclick = () => { SA.snap = !snapOn(); saStore('ccg-snap', SA.snap ? 'on' : 'off'); saSync(); };
$('oneTapBtn').onclick = () => { SA.one = !oneTapOn(); saStore('ccg-onetap', SA.one ? 'on' : 'off'); saSync(); };
$('cbpBtn').onclick = () => { SA.cbp = !SA.cbp; saStore('ccg-cbp', SA.cbp ? 'on' : 'off'); saApplyCbp(); saSync(); };
{
  const bd = setDiff; setDiff = function () { const r = bd.apply(this, arguments); saSync(); return r; };
  const bm = setMode; setMode = function () { const r = bm.apply(this, arguments); saSync(); return r; };
  const bs = openSheet; openSheet = function () { saSync(); return bs.apply(this, arguments); };
}
saApplyCbp(); saSync();
