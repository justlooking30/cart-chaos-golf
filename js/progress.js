'use strict';
// Golf progression (#145): personal bests, career stats, golf goals with cosmetic unlocks and a handicap. Everything is stored on this device
// in one localStorage record, 'ccg-progress'. The record is versioned and each section is checked on its own, so a damaged section resets alone and
// nothing here can throw into the game. The game's own files only call small guarded hooks (progTracerRGB in range.js, progFlagCol in flag.js,
// progEvent in encounters.js, progHas in challenges.js); everything else wraps existing functions, as family.js does. Loaded after caddy.js.

const PROG_KEY = 'ccg-progress', PROG_VERSION = 1;
const PROG_STATS0 = { started: 0, finished: 0, relSum: 0, relRounds: 0, holes: 0, birdies: 0, eagles: 0, aces: 0, longDrive: 0, longPutt: 0, fwAtt: 0, fwHit: 0, girAtt: 0, girHit: 0,
  water: 0, chased: 0, escaped: 0, runover: 0, stolen: 0, drinks: 0, mWin: 0, mLose: 0, mTie: 0, oWin: 0, oLose: 0, oTie: 0, daily: 0, bestStreak: 0, holeouts: 0 };
const PROG_MAXKEYS = 300;

/* ---------------- Cosmetic catalogue (cosmetics only: nothing changes how the game plays) ---------------- */
const PROG_BALLS = [{ id: 'white', name: 'White', hex: 0xffffff }, { id: 'sun', name: 'Sunny', hex: 0xffd23a, goal: 'birdie' }, { id: 'rose', name: 'Rose', hex: 0xff7ab8, goal: 'holeout' },
  { id: 'sky', name: 'Sky', hex: 0x6ec6ff, goal: 'putt30' }, { id: 'lime', name: 'Lime', hex: 0xa6e22e, goal: 'dry' }];
const PROG_TRACERS = [{ id: 'fire', name: 'Fire' }, { id: 'green', name: 'Green', w: [.25, 1, .35], goal: 'beatpaul' }, { id: 'cyan', name: 'Cyan', w: [.2, .85, 1], goal: 'drive' },
  { id: 'gold', name: 'Gold', w: [1, .85, .2], goal: 'nowham' }, { id: 'magenta', name: 'Magenta', w: [1, .25, .85], goal: 'escape3' }];
const PROG_FLAGS = [{ id: 'std', name: 'Course colours' }, { id: 'gold', name: 'Golden flag', hex: 0xffc800, goal: 'under' }];
PAINTS.push({ name: 'Teal', hex: 0x1fa6a0, golf: 'daily5' }, { name: 'Getaway Gold', hex: 0xd9a521, golf: 'steal' }, { name: 'Plum', hex: 0x7b3fa0, golf: 'rounds3' }); // shared with the Free Drive paint shop (challenges.js)

/* ---------------- Goals. modes: 'c' Classic only, 'f' Family only, absent = both (the chase goals cannot happen in Family, where Daisy never chases) ---------------- */
const PROG_GOALS = [
  { id: 'birdie', icon: '🐦', name: 'First birdie', how: 'Score a birdie or better on any hole.', unlock: 'Sunny ball', kind: 'ball' },
  { id: 'under', icon: '🏆', name: 'Under par', how: 'Finish a full round under par.', unlock: 'Golden flag', kind: 'flag' },
  { id: 'putt30', icon: '🎯', name: 'Long putt', how: 'Hole a putt from 30 ft or more.', unlock: 'Sky ball', kind: 'ball' },
  { id: 'beatpaul', icon: '🤝', name: 'Beat Paul', how: 'Win a Vs Paul match.', unlock: 'Green tracer', kind: 'tracer' },
  { id: 'holeout', icon: '🪄', name: 'Hole out', how: 'Hole out from off the green.', unlock: 'Rose ball', kind: 'ball' },
  { id: 'daily5', icon: '📅', name: 'Daily regular', how: 'Play five Daily Challenges.', unlock: 'Teal cart paint', kind: 'paint', n: 5 },
  { id: 'drive', icon: '🚀', name: 'Big hitter', how: 'Hit a drive 250 yds or more.', unlock: 'Cyan tracer', kind: 'tracer', n: 250 },
  { id: 'nowham', icon: '🛡️', name: 'Untouched', how: 'Finish a full round without being run over.', unlock: 'Gold tracer', kind: 'tracer', modes: 'c' },
  { id: 'escape3', icon: '🌳', name: 'Great escape', how: 'Escape three chases in one round.', unlock: 'Magenta tracer', kind: 'tracer', modes: 'c', n: 3 },
  { id: 'steal', icon: '🛺', name: 'Cart thief', how: "Steal Daisy's cart.", unlock: 'Getaway Gold cart paint', kind: 'paint', modes: 'c' },
  { id: 'dry', icon: '💧', name: 'Dry round', how: 'Finish a full round without a ball in the water.', unlock: 'Lime ball', kind: 'ball', modes: 'f' },
  { id: 'rounds3', icon: '⛳', name: 'Regular', how: 'Finish three full rounds.', unlock: 'Plum cart paint', kind: 'paint', modes: 'f', n: 3 },
];
const progGoalsNow = () => PROG_GOALS.filter(g => !g.modes || g.modes === (famOn() ? 'f' : 'c'));

/* ---------------- The saved record ---------------- */
const progNum = (v, d = 0) => (typeof v === 'number' && isFinite(v) && v >= 0 && v < 1e9 ? v : d);
const progTs = v => (typeof v === 'number' && isFinite(v) && (v === 0 || (v >= 1e12 && v <= 4e12)) ? v : 0); // a Date.now() timestamp (milliseconds), or 0 when missing or implausible
const progInt = v => typeof v === 'number' && Number.isInteger(v);
const progObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const PROG_SECTIONS = { // each takes whatever was saved and returns a clean section (a bad or missing one comes back as the default, the others are untouched)
  bests(o) { // keyed `len|difficulty` (len: front9, back9, full18, and the old 3-hole rounds front3 / coast3). Records from the two-course days (`course|len|difficulty`) are moved over, none dropped: Parkland Full 9 -> front9, Cliffside Full 9 -> back9, Parkland Front 3 -> front3, Cliffside Front 3 -> coast3 (the better one if both exist)
    const r = {}; if (!progObj(o)) return r; let n = 0;
    for (const k0 of Object.keys(o)) {
      const v = o[k0]; if (n >= PROG_MAXKEYS) break; const m = /^(coast|parkland)\|(front3|full9)\|([a-z]{3,8})$/.exec(k0), k = m ? (m[2] === 'full9' ? (m[1] === 'coast' ? 'back9' : 'front9') : (m[1] === 'coast' ? 'coast3' : 'front3')) + '|' + m[3] : k0;
      if (/^(front3|coast3|front9|back9|full18)\|[a-z]{3,8}$/.test(k) && progObj(v) && progInt(v.s) && v.s > 0 && v.s < 999 && progInt(v.r) && Math.abs(v.r) < 999 && !(r[k] && r[k].s <= v.s)) { if (!r[k]) n++; r[k] = { s: v.s, r: v.r, at: progTs(v.at) }; }
    } return r; },
  holes(o) { const r = {}; if (!progObj(o)) return r; let n = 0; for (const k of Object.keys(o)) { const v = o[k]; if (n >= PROG_MAXKEYS) break; if (/^[a-z]{3,12}\|[^|]{1,40}\|[a-z]{3,8}$/.test(k) && progObj(v) && progInt(v.s) && v.s > 0 && v.s < 999) { r[k] = { s: v.s, at: progTs(v.at) }; n++; } } return r; },
  stats(o) { const r = Object.assign({}, PROG_STATS0); if (!progObj(o)) return r; for (const k of Object.keys(PROG_STATS0)) { if (k === 'relSum') r[k] = typeof o[k] === 'number' && isFinite(o[k]) && Math.abs(o[k]) < 1e6 ? o[k] : 0; else r[k] = progNum(o[k], 0); } return r; },
  goals(o) { const r = {}; if (!progObj(o)) return r; for (const g of PROG_GOALS) if (progTs(o[g.id]) > 0) r[g.id] = o[g.id]; return r; },
  sim(o) { // clubhouse simulator bests (#185): kept apart from the course bests
    const r = { range: { best: 0, shots: 0 }, long: { best: 0, n: 0 }, ctp: {}, holes: {}, plays: 0, relax: 0, sauna: { visits: 0, best: 0, hot: 0 } }; if (!progObj(o)) return r;
    const n = (v, max) => (typeof v === 'number' && isFinite(v) && v >= 0 && v <= max ? Math.round(v) : 0);
    if (progObj(o.range)) { r.range.best = n(o.range.best, 999); r.range.shots = n(o.range.shots, 1e7); } if (progObj(o.long)) { r.long.best = n(o.long.best, 999); r.long.n = n(o.long.n, 1e7); }
    for (const [sec, max] of [['ctp', 99999], ['holes', 99]]) { if (!progObj(o[sec])) continue; let c = 0; for (const k of Object.keys(o[sec])) { if (c >= 60) break; if (/^(coast|parkland)\|\d{1,2}$/.test(k) && n(o[sec][k], max) > 0) { r[sec][k] = n(o[sec][k], max); c++; } } }
    r.plays = n(o.plays, 1e7); r.relax = Math.min(3, n(o.relax, 3)); if (progObj(o.sauna)) { r.sauna.visits = n(o.sauna.visits, 1e7); r.sauna.best = n(o.sauna.best, 1e5); r.sauna.hot = n(o.sauna.hot, 1e7); }
    return r;
  },
  recent(o) { if (!Array.isArray(o)) return []; return o.filter(v => progObj(v) && progInt(v.r) && Math.abs(v.r) < 200 && progInt(v.n) && v.n >= 1 && v.n <= 36).slice(-10).map(v => ({ r: v.r, n: v.n, at: progTs(v.at) })); },
  days(o) { if (!Array.isArray(o)) return []; return o.filter(v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)).slice(-400); },
  sel(o) { const r = { ball: 'white', tracer: 'fire', flag: 'std' }; if (!progObj(o)) return r; for (const [k, L] of [['ball', PROG_BALLS], ['tracer', PROG_TRACERS], ['flag', PROG_FLAGS]]) if (typeof o[k] === 'string' && L.some(x => x.id === o[k])) r[k] = o[k]; return r; },
};
function progLoad() {
  let raw = null; try { raw = JSON.parse(localStorage.getItem(PROG_KEY) || 'null'); } catch (e) { raw = null; }
  if (!progObj(raw) || raw.v !== PROG_VERSION) raw = {};
  const P = { v: PROG_VERSION }; for (const k of Object.keys(PROG_SECTIONS)) P[k] = PROG_SECTIONS[k](raw[k]); return P;
}
let PROG = progLoad();
function progSave() { try { localStorage.setItem(PROG_KEY, JSON.stringify(PROG)); } catch (e) {} }
function progReload() { PROG = progLoad(); progApply(); progTitleRefresh(); } // (tests, and a record changed in another tab)
const progHas = goalId => !!PROG.goals[goalId];

/* ---------------- Per round and per hole bookkeeping (not saved) ---------------- */
let PR = { water: 0, runover: 0, escapes: 0, partial: false, last: false }, PH = { first: false, onGreen: false, gir: false }, progInHole = false, progNewly = [];
const progActive = () => (G.course === 'coast' || G.course === 'parkland') && !G.range && !G.volc && !G.secret && !G.online && !(typeof CLUBI !== 'undefined' && CLUBI.on); // (the clubhouse simulator has its own bests; an online match is not a solo round: it only counts as a match, see progOnlineMatch)
function progOnlineMatch(kind) { try { progStat(kind === 'win' ? 'oWin' : kind === 'lose' ? 'oLose' : 'oTie'); progSave(); } catch (e) {} } // online.js: one finished 1 v 1 match
const progStat = (k, n = 1) => { PROG.stats[k] = progNum(PROG.stats[k], 0) + n; };
const progMax = (k, v) => { if (v > PROG.stats[k]) PROG.stats[k] = v; };
const progRel = v => (v > 0 ? '+' : v < 0 ? '−' : '') + (v === 0 ? 'E' : Math.abs(v));

function progToast(title, sub) {
  let el = document.getElementById('progToast'); if (!el) { el = document.createElement('div'); el.id = 'progToast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
  el.textContent = ''; const b = document.createElement('b'); b.textContent = title; el.appendChild(b); if (sub) { const s = document.createElement('small'); s.textContent = sub; el.appendChild(s); }
  el.classList.add('show'); clearTimeout(progToast.t); progToast.t = setTimeout(() => el.classList.remove('show'), 3600);
}
function progGoal(id) { // a goal reached: saved once, announced once
  const g = progGoalsNow().find(x => x.id === id); if (!g || PROG.goals[id]) return false;
  PROG.goals[id] = Date.now(); progNewly.push(g); progSave(); progToast(`${g.icon} Goal: ${g.name}`, `Unlocked: ${g.unlock}`); progTitleRefresh(); return true;
}
function progGoalProgress(g) { // [done, of] for the goals that count something
  const S = PROG.stats; if (progHas(g.id)) return null;
  if (g.id === 'daily5') return [Math.min(5, S.daily), 5]; if (g.id === 'rounds3') return [Math.min(3, S.finished), 3]; if (g.id === 'drive') return [Math.min(250, Math.round(S.longDrive)), 250]; if (g.id === 'escape3') return [Math.min(3, PR.escapes), 3];
  return null;
}

/* ---------------- Handicap: the average score to par over the last (up to) eight full rounds, scaled to 18 holes ---------------- */
function progHandicap() {
  const r = PROG.recent.slice(-8); if (!r.length) return null; const holes = r.reduce((a, v) => a + v.n, 0), rel = r.reduce((a, v) => a + v.r, 0);
  return { value: Math.round(rel / holes * 18 * 10) / 10, rounds: r.length };
}
function progLevel(h) { const v = h.value; return v < 0 ? 'Scratch Star' : v < 4 ? 'Course Ace' : v < 10 ? 'Club Regular' : v < 18 ? 'Weekend Golfer' : v < 27 ? 'Cart Cadet' : 'Rookie'; }
const progHcText = h => (h.value > 0 ? '' : h.value < 0 ? '+' : '') + Math.abs(h.value).toFixed(1).replace(/\.0$/, '');

/* ---------------- Bests ---------------- */
const progCourseKey = () => G.course === 'parkland' ? 'parkland' : 'coast';
const progLenName = len => ({ front9: 'Front 9', back9: 'Back 9', full18: 'Full 18', front3: 'Front 3', coast3: 'Cliffside first 3' })[len] || len; // bests are keyed by the title's round length (G.len), never by how many scores a round happened to have
const progBestKey = (len, diff) => `${len}|${diff}`;
const progLenKey = () => NEW_LENS[G.len] ? G.len : G.len === 'full9' ? (G.course === 'coast' ? 'back9' : 'front9') : (G.course === 'coast' ? 'coast3' : 'front3'); // the round's key in PROG.bests
const progCourseName = c => c === 'parkland' ? 'Parkland' : 'Cliffside';
const PROG_LEN_ORDER = ['front3', 'coast3', 'front9', 'back9', 'full18'];
function progBestFor(diff) { // every round with a record at this difficulty, shortest first
  return Object.keys(PROG.bests).map(k => k.split('|')).filter(p => p[1] === diff).map(p => ({ len: p[0], b: PROG.bests[p.join('|')] })).sort((a, b) => PROG_LEN_ORDER.indexOf(a.len) - PROG_LEN_ORDER.indexOf(b.len));
}
function progRoundDone(n, rel, strokes) { // a full round on the course: the best, the stats, the handicap record. Returns what the scorecard should say.
  const key = progBestKey(progLenKey(), G.diff), prev = PROG.bests[key], isNew = !prev || strokes < prev.s;
  if (isNew) PROG.bests[key] = { s: strokes, r: rel, at: Date.now() };
  progStat('finished'); PROG.stats.relSum += rel; progStat('relRounds'); PROG.recent.push({ r: rel, n, at: Date.now() }); PROG.recent = PROG.recent.slice(-10);
  return { key, isNew, prev };
}

/* ---------------- Applying cosmetics ---------------- */
const progSelItem = (list, id) => list.find(x => x.id === id) || list[0];
const progUnlocked = x => !x.goal || progHas(x.goal);
function progApply() {
  try {
    const b = progSelItem(PROG_BALLS, PROG.sel.ball); ballMesh.material.color.setHex(progUnlocked(b) ? b.hex : 0xffffff);
  } catch (e) {}
}
function progTracerRGB(t, k) { // range.js tracer colour: null keeps the fire ramp
  const x = progSelItem(PROG_TRACERS, PROG.sel.tracer); if (!x.w || !progUnlocked(x)) return null;
  const m = .7 + .3 * t; return [k * x.w[0] * m, k * x.w[1] * m, k * x.w[2] * m];
}
function progFlagCol() { const f = progSelItem(PROG_FLAGS, PROG.sel.flag); return f.hex && progUnlocked(f) ? f.hex : null; } // flag.js buildPin

/* ---------------- Events: wrappers around the game's own functions ---------------- */
function progShot(res) { // before ballStop: the shot that just finished
  if (!progActive() || G.pturn || !G.sim) return;
  const s = G.sim, surfAtStop = res === 'rest' ? surfAt(G.ball.x, G.ball.z) : res;
  if (res === 'water') { progStat('water'); PR.water++; }
  if (res === 'rest' || res === 'holed') { const dist = d2(G.ball, G.shotFrom) ; if (G.club === 0 && !s.putt) { progMax('longDrive', dist); if (dist >= 250) progGoal('drive'); } }
  if (!PH.first) { PH.first = true; if (H.par >= 4) { progStat('fwAtt'); if (res === 'rest' && surfAtStop === 'fairway') progStat('fwHit'); } }
  if (!PH.onGreen && (surfAtStop === 'green' || res === 'holed')) { PH.onGreen = true; if (G.strokes <= H.par - 2) PH.gir = true; }
  if (res === 'holed') {
    const ft = G.shotStartDist * 3, from = surfAt(G.shotFrom.x, G.shotFrom.z);
    if (s.putt) { progMax('longPutt', ft); if (ft >= 30) progGoal('putt30'); }
    if (from !== 'green' && !(s.putt && from === 'fringe')) { progStat('holeouts'); progGoal('holeout'); }
  }
  progSave();
}
function progHoleDone() { // after holeDone built the card
  const hs = curHoles(), h = hs[G.hole], sc = G.scores[G.hole]; if (!h || sc == null) return;
  const rel = sc - h.par, course = progCourseKey(); let holeBest = null;
  progStat('holes'); progStat('girAtt'); if (PH.gir) progStat('girHit');
  if (sc === 1) progStat('aces'); if (rel <= -2) progStat('eagles'); else if (rel === -1 && sc > 1) progStat('birdies');
  if (rel <= -1) progGoal('birdie');
  if (!G.quick) { const k = `${course}|${h.name}|${G.diff}`, prev = PROG.holes[k]; if (!prev || sc < prev.s) { PROG.holes[k] = { s: sc, at: Date.now() }; if (prev) holeBest = { s: sc, prev: prev.s }; } }
  return { holeBest };
}
function progRoundEnd() { // the last hole of a full round has just been scored
  const hs = curHoles(), n = G.scores.length; let rel = 0, strokes = 0; G.scores.forEach((sc, i) => { rel += sc - hs[i].par; strokes += sc; });
  const ms = G.vsPaul ? matchState() : null;
  if (ms) { progStat(ms.result === 'win' ? 'mWin' : ms.result === 'lose' ? 'mLose' : 'mTie'); if (ms.result === 'win') progGoal('beatpaul'); }
  if (ms && ms.remaining !== 0) return null; // a match that ended early (2 and 1) counts as a match, but is not a full round
  const out = progRoundDone(n, rel, strokes);
  if (rel < 0) progGoal('under'); if (!PR.partial && !PR.runover) progGoal('nowham'); if (!PR.partial && !PR.water) progGoal('dry'); if (PROG.stats.finished >= 3) progGoal('rounds3');
  out.rel = rel; out.strokes = strokes; out.n = n; return out;
}
function progCardNote(hole, round) { // a short block on the scorecard, above the button
  const btn = document.getElementById('cardBtn'), body = document.getElementById('cardBody'); if (!btn || !body) return;
  const lines = [];
  if (round && round.isNew) lines.push(`<b class="progNew">🏅 New best!</b> ${progLenName(progLenKey())}, ${G.diff === 'easy' ? 'Easy' : G.diff === 'pro' ? 'Pro' : 'Normal'}: ${round.strokes} (${progRel(round.rel)})${round.prev ? `, was ${round.prev.s}` : ''}`);
  else if (round) { const b = PROG.bests[round.key]; if (b) lines.push(`Your best here: ${b.s} (${progRel(b.r)})`); }
  if (hole && hole.holeBest) lines.push(`<b class="progNew">⭐ Hole best!</b> ${hole.holeBest.s} strokes, was ${hole.holeBest.prev}`);
  if (round) { const h = progHandicap(); if (h) lines.push(`Handicap <b>${progHcText(h)}</b> · ${progLevel(h)}`); }
  for (const g of progNewly) lines.push(`${g.icon} <b>Goal:</b> ${g.name} · unlocked ${g.unlock}`); progNewly = [];
  if (!lines.length) return;
  const d = document.createElement('div'); d.className = 'progCard'; d.innerHTML = lines.map(l => `<div>${l}</div>`).join(''); btn.parentNode.insertBefore(d, btn);
}
{
  const hd = holeDone; holeDone = function () {
    progInHole = true; PR.last = false; try { hd.apply(this, arguments); } finally { progInHole = false; }
    try {
      if (!progActive()) return;
      const hole = progHoleDone(); let round = null; if (PR.last && !G.quick) round = progRoundEnd();
      progSave(); progCardNote(hole, round); progTitleRefresh(); PH = { first: false, onGreen: false, gir: false };
    } catch (e) { console.error('progress', e); }
  };
  const rc = roundClear; roundClear = function () { if (progInHole) PR.last = true; return rc.apply(this, arguments); };
  const sh = startHole; startHole = function () { PH = { first: false, onGreen: false, gir: false }; return sh.apply(this, arguments); };
  const sg = startGame; startGame = function () { PR = { water: 0, runover: 0, escapes: 0, partial: false, last: false }; if (!G.range) { progStat('started'); progSave(); } return sg.apply(this, arguments); };
  const rr = resumeRound; resumeRound = function () { PR = { water: 0, runover: 0, escapes: 0, partial: true, last: false }; return rr.apply(this, arguments); }; // the earlier holes are not known: no no-hazard goals for this round
  const bs = ballStop; ballStop = function (res) { try { progShot(res); } catch (e) {} return bs.apply(this, arguments); };
  const se = startEncounter; startEncounter = function (type) { try { if (type === 'bad' && progActive() && !famOn()) { progStat('chased'); progSave(); } } catch (e) {} return se.apply(this, arguments); };
  const ro = runOver; runOver = function () { try { if (progActive()) { progStat('runover'); PR.runover++; progSave(); } } catch (e) {} return ro.apply(this, arguments); };
  const ss = startSteal; startSteal = function () { try { if (progActive()) { progStat('stolen'); progSave(); progGoal('steal'); } } catch (e) {} return ss.apply(this, arguments); };
  const cd = chooseDrink; chooseDrink = function () { try { progStat('drinks'); progSave(); } catch (e) {} return cd.apply(this, arguments); };
  if (typeof dailyFinish === 'function') { const df = dailyFinish; dailyFinish = function () { try { progDaily(DailyCore.dayKey()); } catch (e) {} return df.apply(this, arguments); }; }
  const sm = setMode; setMode = function () { const r = sm.apply(this, arguments); progTitleRefresh(); return r; };
}
function progEvent(name) { // called by encounters.js when she loses you behind a tree
  if (name !== 'escape' || !progActive() || famOn()) return;
  progStat('escaped'); PR.escapes++; if (PR.escapes >= 3) progGoal('escape3'); progSave();
}
function progDaily(key) { // a finished Daily Challenge run (every run counts as played, once per run)
  progStat('daily'); if (!PROG.days.includes(key)) PROG.days.push(key); PROG.days = PROG.days.slice(-400);
  const st = progStreak(); progMax('bestStreak', st.best); if (PROG.stats.daily >= 5) progGoal('daily5'); progSave();
}
function progStreak(today) { // consecutive UTC days with a Daily Challenge; the current streak still counts if you have not played yet today
  const days = [...new Set(PROG.days)].sort(), t = today || DailyCore.dayKey(), ms = d => Date.parse(d + 'T00:00:00Z'), D = 86400000;
  let best = 0, run = 0, prev = null; for (const d of days) { run = prev !== null && ms(d) - prev === D ? run + 1 : 1; prev = ms(d); if (run > best) best = run; }
  const last = days.length ? ms(days[days.length - 1]) : null, cur = last !== null && ms(t) - last <= D ? run : 0;
  return { current: cur, best: Math.max(best, PROG.stats.bestStreak) };
}

/* ---------------- Title screen: one line (opens the Stats & goals sheet) and the bests under the course picker ---------------- */
function progTitleRefresh() {
  try {
    const b = document.getElementById('progLine'); if (b) {
      const h = progHandicap(), goals = progGoalsNow(), n = goals.filter(g => progHas(g.id)).length;
      b.textContent = (h ? `⛳ Handicap ${progHcText(h)} · ` : '⛳ ') + `Goals ${n}/${goals.length} · Stats ▸`;
    }
    const p = document.getElementById('progBests'); if (p) {
      const rows = progBestFor(G.diff), dn = G.diff === 'easy' ? 'Easy' : G.diff === 'pro' ? 'Pro' : 'Normal';
      p.textContent = rows.length ? `Your best · ${dn}: ` + rows.map(r => `${progLenName(r.len)} ${r.b.s} (${progRel(r.b.r)})`).join(' · ') : `No rounds yet (${dn})`;
    }
  } catch (e) {}
}

/* ---------------- The Stats & goals sheet ---------------- */
const progEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
let progTab = 'goals';
function progGoalCard(g) { // the same look as the Free Drive Goals cards (hcGoal)
  const done = progHas(g.id), pr = progGoalProgress(g), b = progEl('button', 'hcGoal' + (done ? ' ok' : '')); b.type = 'button'; b.style.setProperty('--p', done ? 100 : pr ? pr[0] / pr[1] * 100 : 0);
  const line = progEl('span', 'hcLine'); line.append(progEl('span', 'ic', g.icon), progEl('span', 'nm', g.name), progEl('span', 'pg', done ? 'Done ✓' : pr ? `${pr[0]} / ${pr[1]}` : 'Not yet'));
  const det = progEl('span', 'hcDet'); const how = progEl('b', null, g.how); how.style.display = 'inline'; det.append(how, document.createElement('br'), document.createTextNode('Unlocks ' + g.unlock));
  b.append(line, det); b.setAttribute('aria-expanded', 'false'); b.onclick = () => { const o = b.classList.toggle('open'); b.setAttribute('aria-expanded', o); }; return b;
}
function progRows(pairs) { const t = progEl('div', 'progRows'); for (const [k, v] of pairs) { const r = progEl('div', 'progRow'); r.append(progEl('span', null, k), progEl('b', null, v)); t.append(r); } return t; }
function progStatsPane() {
  const S = PROG.stats, pane = progEl('div', 'progPane'), st = progStreak(), snack = famOn();
  const avg = S.relRounds ? (S.relSum / S.relRounds) : null, h = progHandicap();
  const rows = [['Handicap', h ? `${progHcText(h)} · ${progLevel(h)}${h.rounds < 3 ? ' (early days)' : ''}` : 'Finish a round to get one'], ['Rounds played / finished', `${S.started} / ${S.finished}`], ['Average score to par', avg == null ? '–' : progRel(Math.round(avg * 10) / 10) + ' per round'],
    ['Holes played', S.holes], ['Birdies', S.birdies], ['Eagles', S.eagles], ['Holes in one', S.aces], ['Longest drive', S.longDrive ? Math.round(S.longDrive) + ' yds' : '–'], ['Longest putt holed', S.longPutt ? Math.round(S.longPutt) + ' ft' : '–'],
    ['Fairways hit', S.fwAtt ? `${S.fwHit} of ${S.fwAtt}` : '–'], ['Greens in regulation', S.girAtt ? `${S.girHit} of ${S.girAtt}` : '–'], ['Holed from off the green', S.holeouts], ['Balls in the water', S.water]];
  if (!snack || S.chased || S.runover || S.stolen) rows.push(['Chased by Daisy', S.chased], ['Escaped', S.escaped], ['Run over', S.runover], ['Carts stolen', S.stolen]);
  rows.push([snack ? 'Snacks ordered' : 'Drinks ordered', S.drinks], ['Match record vs Paul', `${S.mWin}–${S.mLose}–${S.mTie}`], ['Online matches (won–lost–halved)', `${S.oWin}–${S.oLose}–${S.oTie}`], ['Daily challenges played', S.daily], ['Daily streak', `${st.current} (best ${st.best})`]);
  pane.append(progRows(rows)); return pane;
}
function progBestsPane() {
  const pane = progEl('div', 'progPane'), keys = Object.keys(PROG.bests).sort(), hk = Object.keys(PROG.holes).sort(), dn = d => ({ easy: 'Easy', normal: 'Normal', pro: 'Pro' })[d] || d;
  pane.append(progEl('h3', null, 'Best rounds'));
  pane.append(keys.length ? progRows(keys.map(k => { const [n, d] = k.split('|'), b = PROG.bests[k]; return [`${progLenName(n)} · ${dn(d)}`, `${b.s} (${progRel(b.r)})`]; })) : progEl('p', 'progNone', 'Finish a full round to set your first best.'));
  { const S = PROG.sim, sr = [['Driving range · longest carry', S.range.best ? S.range.best + ' yds' : '–'], ['Long drive · best', S.long.best ? S.long.best + ' yds' : '–']];
    for (const k of Object.keys(S.ctp).sort()) { const [c, i] = k.split('|'), hs = c === 'coast' ? COAST_HOLES : HOLES; sr.push([`Closest to the pin · ${progCourseName(c)} ${+i + 1} ${hs[+i] ? hs[+i].name : ''}`, S.ctp[k] + ' ft']); }
    for (const k of Object.keys(S.holes).sort()) { const [c, i] = k.split('|'), hs = c === 'coast' ? COAST_HOLES : HOLES; sr.push([`Simulator hole · ${progCourseName(c)} ${+i + 1} ${hs[+i] ? hs[+i].name : ''}`, S.holes[k] + ' strokes']); }
    sr.push(['Simulator games played', S.plays], ['Sauna visits', S.sauna.visits]);
    pane.append(progEl('h3', null, 'Clubhouse simulator')); pane.append(progRows(sr)); }
  pane.append(progEl('h3', null, 'Best holes'));
  pane.append(hk.length ? progRows(hk.map(k => { const [c, nm, d] = k.split('|'); return [`${nm} · ${progCourseName(c)} · ${dn(d)}`, `${PROG.holes[k].s}`]; })) : progEl('p', 'progNone', 'Your best score on each hole shows up here.'));
  return pane;
}
function progExtrasPane() {
  const pane = progEl('div', 'progPane'), famG = id => { const g = PROG_GOALS.find(x => x.id === id); return !g || progHas(id) || !g.modes || g.modes === (famOn() ? 'f' : 'c'); };
  const group = (title, list, key, swatch) => {
    pane.append(progEl('h3', null, title)); const row = progEl('div', 'progSws');
    for (const x of list) {
      if (!famG(x.goal)) continue; const ok = progUnlocked(x), b = progEl('button', 'pSw' + (PROG.sel[key] === x.id ? ' on' : '') + (ok ? '' : ' lock')); b.type = 'button'; b.disabled = !ok; b.setAttribute('aria-pressed', PROG.sel[key] === x.id);
      const g = PROG_GOALS.find(y => y.id === x.goal); b.title = ok ? x.name : `${x.name}: ${g.name}`; b.setAttribute('aria-label', b.title); const sw = progEl('i'); sw.style.background = swatch(x); b.append(sw, progEl('span', null, ok ? x.name : '🔒 ' + g.name));
      b.onclick = () => { PROG.sel[key] = x.id; progSave(); progApply(); progRender(); }; row.append(b);
    }
    pane.append(row);
  };
  const hex = h => '#' + h.toString(16).padStart(6, '0');
  group('Ball', PROG_BALLS, 'ball', x => hex(x.hex)); group('Shot tracer', PROG_TRACERS, 'tracer', x => x.w ? `rgb(${x.w.map(v => Math.round(v * 255)).join(',')})` : 'linear-gradient(90deg,#c46a1a,#ffd34a)'); group('Flag', PROG_FLAGS, 'flag', x => x.hex ? hex(x.hex) : 'linear-gradient(90deg,#ffb000,#ff2a3a)');
  pane.append(progEl('h3', null, 'Cart paint'));
  const note = progEl('p', 'progNone', 'Cart paints (Teal, Getaway Gold, Plum) are chosen in the Free Drive Goals panel, under Cart, with the other paints.'); pane.append(note);
  return pane;
}
function progRender() {
  const sheet = document.getElementById('progSheet'); if (!sheet) return; const panel = sheet.querySelector('.panel'); panel.textContent = '';
  const goals = progGoalsNow(), n = goals.filter(g => progHas(g.id)).length, h = progHandicap();
  panel.append(progEl('h2', null, '📊 Stats & goals'));
  panel.append(progEl('p', 'sub progSum', (h ? `Handicap ${progHcText(h)} · ${progLevel(h)} · ` : '') + `Goals ${n}/${goals.length}`));
  const tabs = progEl('div', 'progTabs'); tabs.setAttribute('role', 'tablist');
  for (const [k, l] of [['goals', 'Goals'], ['stats', 'Stats'], ['bests', 'Bests'], ['extras', 'Extras']]) { const b = progEl('button', progTab === k ? 'on' : '', l); b.type = 'button'; b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', progTab === k); b.onclick = () => { progTab = k; progRender(); }; tabs.append(b); }
  panel.append(tabs);
  if (progTab === 'goals') { const grid = progEl('div', 'hcGoals progGoals'); goals.forEach(g => grid.append(progGoalCard(g))); const pane = progEl('div', 'progPane'); pane.append(grid); panel.append(pane); }
  else panel.append(progTab === 'stats' ? progStatsPane() : progTab === 'bests' ? progBestsPane() : progExtrasPane());
  const done = progEl('button', 'go alt sheetClose', 'Done'); done.type = 'button'; done.dataset.close = 'progSheet'; done.onclick = () => closeSheets(); panel.append(done);
}
{
  const open = document.getElementById('progLine'); if (open) open.onclick = () => { progReload(); progTab = 'goals'; progRender(); openSheet('progSheet'); };
  document.querySelectorAll('.lenBtn, .diffBtn').forEach(b => b.addEventListener('click', () => setTimeout(progTitleRefresh, 0)));
  setInterval(progTitleRefresh, 4000); document.addEventListener('visibilitychange', progTitleRefresh);
  addEventListener('storage', e => { if (e.key === PROG_KEY) progReload(); });
  progApply(); progTitleRefresh();
}

/* ---------------- A Golf section in the Free Drive Goals panel (hudclean.js builds it from CHAL; this adds the golf goals below) ---------------- */
{
  const render = chPanelRender; chPanelRender = function () {
    render();
    try { const grid = chEl('chPanel').querySelector('.hcGoals'); if (!grid) return; const goals = progGoalsNow(); const hd = progEl('h3', 'progHead', `⛳ Golf goals ${goals.filter(g => progHas(g.id)).length}/${goals.length}`); hd.style.gridColumn = '1 / -1'; grid.append(hd); goals.forEach(g => grid.append(progGoalCard(g))); } catch (e) { console.error('golf goals', e); }
  };
}
