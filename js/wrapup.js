'use strict';
// End-of-round wrap-up (one screen): the score to par, praise for improvement (better than last time, firsts), New best and deltas, fairways, greens and putts.
// Loaded after progress.js. It wraps holeDone from the outside: progress.js has by then saved the new best and the stats, so this file snapshots what it
// needs BEFORE calling the original and rebuilds the last scorecard after. The counters (RW) are saved with the round so a resumed round keeps them.

let RW = rwNew();
function rwNew() { return { fw: 0, fwN: 0, gir: 0, girN: 0, putts: 0, holes: 0, bird: 0, firsts: [] }; }
function rwClean(o) { // a saved record that is shaped right, else null (a damaged one never throws)
  try {
    if (!o || typeof o !== 'object') return null; const r = rwNew(), n = k => (Number.isInteger(o[k]) && o[k] >= 0 && o[k] <= 999 ? o[k] : 0);
    for (const k of ['fw', 'fwN', 'gir', 'girN', 'putts', 'holes', 'bird']) r[k] = n(k);
    r.fw = Math.min(r.fw, r.fwN); r.gir = Math.min(r.gir, r.girN); r.firsts = Array.isArray(o.firsts) ? o.firsts.filter(x => typeof x === 'string' && x.length < 60).slice(0, 6) : [];
    return r;
  } catch (e) { return null; }
}
function rwRestore(o) { RW = rwClean(o) || rwNew(); RW.partial = !o; }

/* --- per shot: putts, and the first shot of a par 4 or 5 / the green in regulation (the same rules progress.js uses) --- */
let rwHole = { first: false, onGreen: false };
{
  const bs = ballStop; ballStop = function (res) {
    try {
      if (G.sim && !G.pturn && !G.range && !G.online && !G.quick && !G.secret && !G.volc) {
        const s = G.sim, surf = res === 'rest' ? surfAt(G.ball.x, G.ball.z) : res;
        if (s.putt) RW.putts++;
        if (!rwHole.first) { rwHole.first = true; if (H.par >= 4) { RW.fwN++; if (res === 'rest' && surf === 'fairway') RW.fw++; } }
        if (!rwHole.onGreen && (surf === 'green' || res === 'holed')) { rwHole.onGreen = true; if (G.strokes <= H.par - 2) RW.gir++; }
      }
    } catch (e) {}
    return bs.apply(this, arguments);
  };
  const sh = startHole; startHole = function () { rwHole = { first: false, onGreen: false }; return sh.apply(this, arguments); };
  const sg = startGame; startGame = function () { RW = rwNew(); return sg.apply(this, arguments); };
  const rs = roundSave; roundSave = function (over) { return rs.call(this, Object.assign({ rw: RW }, over || {})); };
}

/* --- per hole: first birdie / eagle / ace ever, and the totals --- */
const rwStat = k => (typeof PROG !== 'undefined' && PROG.stats && PROG.stats[k]) || 0;
function rwHoleStart() { return { bird: rwStat('birdies'), eag: rwStat('eagles'), ace: rwStat('aces'), fin: rwStat('finished'), best: null }; }

/* --- the words --- */
const rwPlural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
function rwPraise(info) { // the lines of praise, best first. Never scolds: a worse round just gets a warm line of its own
  const L = [], fam = famOn();
  for (const f of RW.firsts) L.push(`✨ ${f}`);
  if (info.prevRel != null) {
    const d = info.prevRel - info.rel; // strokes better than last time
    if (d > 0) L.push(`📈 ${d} better than last time!`);
    else if (d === 0) L.push(`Same as last time: steady. 👌`);
    else if (fam) L.push('A tricky one this time. Every round makes you better! 💛');
    else L.push(`${-d} off last time. Shake it off.`);
  } else if (info.first) L.push('🎉 Your first full round: well played!');
  if (info.rel < 0 && !RW.firsts.length) L.push(`Under par: ${relName(info.rel)}!`);
  if (RW.bird > 0 && !RW.firsts.length) L.push(`${rwPlural(RW.bird, 'birdie')} this round`);
  return L.slice(0, 4);
}
function rwStatCell(label, val) { return `<div class="rwCell"><b>${val}</b><span>${label}</span></div>`; }

function rwBuild(info) {
  const body = document.getElementById('cardBody'), btn = document.getElementById('cardBtn'); if (!body || !btn) return;
  const fam = famOn(), partial = !!RW.partial, cells = [];
  if (!partial && RW.fwN) cells.push(rwStatCell('Fairways', `${RW.fw}/${RW.fwN}`));
  if (!partial && RW.girN) cells.push(rwStatCell('Greens', `${RW.gir}/${RW.girN}`));
  if (!partial && RW.putts > 0) cells.push(rwStatCell('Putts', RW.putts)); // (only when putts were counted)
  const praise = rwPraise(info);
  const head = document.createElement('div'); head.className = 'rwWrap';
  head.innerHTML = `<div class="rwScore"><b>${info.strokes}</b> <span>${relName(info.rel)}</span></div>` +
    (praise.length ? `<ul class="rwPraise">${praise.map(p => `<li>${p}</li>`).join('')}</ul>` : '') +
    (cells.length ? `<div class="rwStats">${cells.join('')}</div>` : '');
  const h2 = body.querySelector('h2'); if (h2 && fam) h2.textContent = 'Great round!'; const sc = body.querySelector('.cardScroll'); if (sc) sc.prepend(head); else if (h2) h2.after(head); else body.prepend(head); // (inside the scrolling part: the card's own pinned rows keep the room they had)
  // Family mode: the verdict line is always kind (the Classic ones tease about Daisy's cart)
  if (fam) { const v = [...body.querySelectorAll('.cardScroll > p')].find(p => !p.classList.contains('sub') && !p.classList.contains('match')); const t = info.rel < 0 ? 'Wow, under par! Daisy is so proud of you. 🌟' : info.rel <= 3 ? 'What a lovely round. Daisy saved you a snack. 🍎' : 'You finished the whole round and that is what counts. Daisy is proud of you. 💛'; if (v) v.textContent = t; else { const p = document.createElement('p'); p.textContent = t; (body.querySelector('.cardScroll') || body).appendChild(p); } }
  btn.textContent = 'Play again'; const go = btn.onclick; btn.onclick = function () { RW = rwNew(); return go && go.apply(this, arguments); }; // (a new round starts its counters from nothing)
}

/* --- the wrapper: snapshot, run the original (and progress.js), then build --- */
{
  const hd = holeDone; holeDone = function () {
    let snap = null, prevRel = null, key = null;
    try {
      const last = G.hole === curHoles().length - 1; snap = rwHoleStart();
      const sc = Math.min(G.strokes, curHoles()[G.hole].par + 6), par = curHoles()[G.hole].par, rel = sc - par;
      if (!G.quick && !G.range && !G.online) {
        RW.holes++;
        if (rel === -1 && sc > 1) { RW.bird++; if (snap.bird === 0 && snap.eag === 0 && snap.ace === 0) RW.firsts.push('First birdie ever!'); }
        else if (sc === 1) { if (snap.ace === 0) RW.firsts.push('First hole in one ever!!'); }
        else if (rel <= -2) { if (snap.eag === 0) RW.firsts.push('First eagle ever!'); }
      }
      const n = curHoles().length; for (let i = PROG.recent.length - 1; i >= 0; i--) if (PROG.recent[i].n === n) { prevRel = PROG.recent[i].r; break; }
      key = typeof progBestKey === 'function' && typeof progLenKey === 'function' ? progBestKey(progLenKey(), G.diff) : null;
      snap.prevBest = key && PROG.bests[key] ? PROG.bests[key].s : null; snap.last = last;
    } catch (e) { snap = null; }
    const r = hd.apply(this, arguments);
    try {
      if (snap && !G.quick && snap.last && !G.range && !G.online && !G.secret && !G.volc && document.getElementById('cardBody')) {
        const hs = curHoles(); let rel = 0, strokes = 0; G.scores.forEach((sc, i) => { if (hs[i]) { rel += sc - hs[i].par; strokes += sc; } });
        rwBuild({ rel, strokes, prevRel, first: rwStat('finished') > 0 && snap.fin === 0 });
      }
    } catch (e) { console.error('wrapup', e); }
    return r;
  };
}
function rwMid(strokes) { rwHole = { first: strokes > 0, onGreen: strokes > 0 && surfAt(G.ball.x, G.ball.z) === 'green' }; } // a hole resumed half way: its first shot is already counted
syncResume();
