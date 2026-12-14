'use strict';
// Scorecard, keyboard/mouse/touch input and the HUD.

/* ---------------- Scorecard ---------------- */
function holeDone() {
  G.scores[G.hole] = Math.min(G.strokes, curHoles()[G.hole].par + 6);
  if (G.quick) return quickDone();
  if (G.vsPaul) G.pscores[G.hole] = Math.min(G.pstrokes, curHoles()[G.hole].par + 6);
  const ms = G.vsPaul ? matchState() : null, lastHole = G.hole === curHoles().length - 1, last = lastHole || !!(ms && ms.over); // a match can finish early ("2 and 1")
  if (last) roundClear(); else roundSave({ hole: G.hole + 1, strokes: 0, ball: null }); // between holes: resume at the next tee
  G.state = 'card'; touchMode('none');
  let rows = '', tp = 0, ts = 0, hp = 0, hs = 0, hn = 0; const n18 = curHoles().length === 18, halves = []; // Full 18: Out and In sit under the 18 holes with Total, all three pinned at the bottom of the card (css: tr.foot)
  const half = lab => { halves.push(`<tr class="half foot f${halves.length ? 1 : 2}"><td><b>${lab}</b></td><td>${hp}</td><td><b>${hn ? hs : '–'}</b></td>${G.vsPaul ? '<td></td><td></td>' : ''}</tr>`); hp = hs = hn = 0; };
  curHoles().forEach((h, i) => { const sc = G.scores[i]; tp += h.par; hp += h.par; if (sc != null) { ts += sc; hs += sc; hn++; } const rel = sc != null ? sc - h.par : null;
    rows += `<tr><td>${holeNo(i)}. ${h.name}</td><td>${h.par}</td><td class="${rel < 0 ? 'under' : rel > 0 ? 'over' : ''}">${sc ?? '–'}</td>${G.vsPaul ? paulCardCell(i, h) + `<td class="mres">${matchMark(ms.res[i])}</td>` : ''}</tr>`;
    if (n18 && i === 8) half('Out'); if (n18 && i === 17) { half('In'); rows += halves.join(''); } });
  const rel = totalRel();
  let verdict = '';
  if (last) verdict = rel <= -1 ? 'Daisy wants your autograph. 💖' : rel <= 2 ? 'Solid round. Daisy saved you a cold one. 🍹' : rel <= 8 ? 'Daisy has your cart number memorised. 🛺' : 'Daisy has been banned from the course for vehicular golf rage. 😬';
  $('cardBody').innerHTML = `<h2>${last ? (lastHole ? 'Round complete!' : 'Match over!') : `Hole ${holeNo()} done`}</h2>
    <div class="cardScroll"><table class="sc${curHoles().length > 4 ? ' dense' : ''}"><tr><th>Hole</th><th>Par</th><th>${G.vsPaul ? 'You' : 'Score'}</th>${G.vsPaul ? '<th>Paul</th><th>Won</th>' : ''}</tr>${rows}
    <tr${n18 ? ' class="foot"' : ''}><td><b>Total</b></td><td>${tp}</td><td><b>${ts}</b> (${relName(rel)})</td>${G.vsPaul ? paulCardTotal() + `<td>${ms.label}</td>` : ''}</tr></table>
    ${G.vsPaul ? `<p class="match" style="font:700 18px var(--display);margin:4px 0">${paulMatchLine(last, ms)}</p>` : ''}
    <p class="sub">${tabName()}: <b style="color:var(--gold)">${tabText()}</b>${G.served ? " · Daisy says thanks, and it's all on the house!" : ''}</p>
    ${last ? `<p>${verdict}</p>` : ''}</div>
    <button class="go" id="cardBtn">${last ? 'Play again' : 'Next hole'}</button>`;
  $('card').classList.remove('hidden');
  $('cardBtn').onclick = () => { $('card').classList.add('hidden'); if (last) { G.hole = 0; G.scores = []; } else G.hole++; startHole(); };
}

/* ---------------- Resume a round: the state is saved at the start of each shot ---------------- */
const ROUND_KEY = 'ccg-round';
function roundSave(over) { // course, hole, strokes, scores, level, partner (+ ball, tab, Paul's card); never throws
  try {
    if (G.quick || G.range || G.pturn || G.online || G.state === 'title' || G.state === 'drive' || (typeof TT !== 'undefined' && TT.run) || (typeof CLUBI !== 'undefined' && CLUBI.on)) return; // (online matches, Time Trial and the other modes are never saved)
    const o = Object.assign({ v: 1, mode: famOn() ? 'family' : 'chaos', rw: typeof RW !== 'undefined' ? RW : null, len: G.len, course: G.course, hole: G.hole, strokes: G.strokes, scores: G.scores.slice(), diff: G.diff, vsPaul: !!G.vsPaul, tab: G.tab || 0, served: G.served || 0, sv: 2,
      ball: [G.ball.x, G.ball.z], pscores: G.pscores.slice(), pstrokes: G.pstrokes, pball: [G.pball.x, G.pball.z], pdone: !!G.pdone }, over || {});
    localStorage.setItem(ROUND_KEY, JSON.stringify(o));
  } catch (e) {}
  syncResume();
}
function roundClear() { try { localStorage.removeItem(ROUND_KEY); } catch (e) {} syncResume(); }
function roundLoad() { // a saved round that is still valid, else null
  try {
    const o = JSON.parse(localStorage.getItem(ROUND_KEY) || 'null'); if (!o || o.v !== 1) return null;
    if (!ROUND_LENS[o.len] || o.len === 'quick' || (o.course != null && o.course !== 'coast' && o.course !== 'parkland')) return null; // (an old save has a course and a length: it becomes a round of the one course, see lenFromOld)
    o.len = lenFromOld(o.len, o.course); const hs = allHoles().slice(roundOff(o.len), roundOff(o.len) + roundCount(o.len));
    if (!hs.length || !Number.isInteger(o.hole) || o.hole < 0 || o.hole >= Math.min(hs.length, roundCount(o.len)) || !Array.isArray(o.scores) || !Object.prototype.hasOwnProperty.call(DIFFS, o.diff)) return null;
    if (!Number.isInteger(o.strokes) || o.strokes < 0 || o.scores.some(s => s != null && !Number.isFinite(s))) return null;
    // red team: a hand-edited save must not carry more scores than holes (the scorecard indexes the hole list), absurd strokes or tab, or a ball far outside the world
    const sc = v => v == null || (Number.isInteger(v) && v >= 1 && v <= 40);
    if (o.strokes > 60 || o.scores.length > hs.length || !o.scores.every(sc)) return null;
    if (o.tab != null && !(typeof o.tab === 'number' && isFinite(o.tab) && o.tab >= 0 && o.tab < 1e6)) o.tab = 0;
    if (o.sv !== 2) { o.tab = 0; o.served = 0; } // a save from before food and drink were on the house: its tab was drink money, which no longer exists
    if (!(Number.isInteger(o.served) && o.served >= 0 && o.served < 1e4)) o.served = 0;
    const xy = v => Array.isArray(v) && v.length >= 2 && v.slice(0, 2).every(n => typeof n === 'number' && isFinite(n) && Math.abs(n) < 4000);
    if (o.ball != null && !xy(o.ball)) o.ball = null; if (o.pball != null && !xy(o.pball)) o.pball = null;
    if (o.pscores != null && !(Array.isArray(o.pscores) && o.pscores.length <= hs.length && o.pscores.every(sc))) o.pscores = []; if (!(Number.isInteger(o.pstrokes) && o.pstrokes >= 0 && o.pstrokes <= 60)) o.pstrokes = 0;
    if (o.mode !== 'family' && o.mode !== 'chaos') o.mode = 'chaos';
    if (typeof rwClean === 'function') o.rw = rwClean(o.rw); else o.rw = null;
    return o;
  } catch (e) { return null; }
}
function syncResume() {
  const b = $('resumeBtn'); if (!b) return; const o = roundLoad(), row = $('resumeRow');
  b.hidden = !o; if (row) row.hidden = !o; { const m = document.querySelector('#title .tmain'); if (m) m.classList.toggle('hasResume', !!o); } if (o) b.textContent = `Continue hole ${roundOff(o.len) + o.hole + 1}`; // (the whole "Continue" row, button and discard link, is #resumeRow in index.html: move that one element to move it)
  const d = $('resumeDiscard'); if (d) { d.textContent = 'Discard'; d.dataset.armed = ''; }
}
function discardRound() { // two taps: the first asks, the second throws the saved round away
  const d = $('resumeDiscard'); if (d && d.dataset.armed !== '1') { d.dataset.armed = '1'; d.textContent = 'Sure?'; return; }
  roundClear();
}
function resumeRound() {
  const o = roundLoad(); if (!o) { syncResume(); return; }
  G.quick = false; audioInit(); document.body.classList.remove('driving'); cart.active = false; cart.group.visible = false; seatGirl();
  G.len = o.len; G.course = null; syncLen(); // (the saved round's own length, already moved to the one course by roundLoad; the title's remembered choice is left alone)
  if (o.mode === 'family' && !famOn()) setMode('family', true); // a round saved in Family mode never resumes as Classic; a Classic save resumed while Family is on stays Family (the safer of the two)
  if (typeof rwRestore === 'function') rwRestore(o.rw);
  setDiff(o.diff); setPartner(o.vsPaul ? 'paul' : 'solo'); G.tab = Math.max(0, +o.tab || 0); G.served = Math.max(0, o.served | 0);
  G.hole = o.hole; G.scores = o.scores.slice(); startHole();
  if (o.vsPaul) { G.pscores = Array.isArray(o.pscores) ? o.pscores.slice() : []; G.pstrokes = o.pstrokes | 0; G.pdone = !!o.pdone; }
  if (Array.isArray(o.ball) && Number.isFinite(o.ball[0]) && Number.isFinite(o.ball[1]) && (o.strokes > 0 || o.ball[0] || o.ball[1])) {
    G.strokes = o.strokes; if (typeof rwMid === 'function') rwMid(o.strokes); G.ball.set(o.ball[0], heightAt(o.ball[0], o.ball[1]) + BALL_R, o.ball[1]); enterAim(); Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); cam.roll = 0;
    if (o.vsPaul && o.pball && Number.isFinite(o.pball[0])) { G.pball.set(o.pball[0], heightAt(o.pball[0], o.pball[1]) + BALL_R, o.pball[1]); PAUL.spot.copy(G.pball); }
  }
  $('title').classList.add('hidden'); $('hud').classList.remove('hidden'); roundSave();
}
$('resumeBtn').onclick = resumeRound; $('resumeDiscard').onclick = discardRound; syncResume();

/* ---------------- Round on the title screen: Quick (the Warm-Up hole), Front 9, Back 9 or Full 18 of the one course; remembered (ccg-len) ---------------- */
/* The big title button follows the player's last choice ("Play: Full 18 · vs Paul"); Quick round stays one tap away under it.
   Until the player has made a choice (no saved round) the big button is still the simple Quick round (#177). */
const pickedBefore = () => { try { return !!localStorage.getItem('ccg-len'); } catch (e) { return false; } };
/* time hints ("about 10 min") for the round buttons, from the number of holes: about 2 min for the one short hole, about 2.8 min a hole after that, in steps of 5.
   Every element with class timeHint and a data-len gets its text here, wherever the title layout puts it. */
function timeHint(holes) { const m = holes <= 1 ? 2 : Math.max(5, Math.round(holes * 2.8 / 5) * 5); return `about ${m} min`; }
function syncTimeHints() { // the hint is the button's data-hint (drawn by CSS, so the button's own text stays its name); the tooltip says it too
  document.querySelectorAll('.timeHint[data-len]').forEach(e => { const p = e.parentNode, h = timeHint(e.dataset.len === 'quick' ? 1 : roundCount(e.dataset.len)); if (p && p.dataset) { p.dataset.hint = h; p.title = (p.dataset.base || (p.dataset.base = p.title)) + ', ' + h; } });
}
function syncLen() {
  syncTimeHints();
  document.querySelectorAll('.lenBtn').forEach(b => { const on = b.dataset.len === G.len; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  const n = G.len === 'quick' ? 1 : roundCount(), len = ROUND_NAMES[G.len] || 'Front 9', lvl = { easy: 'Easy', normal: 'Normal', pro: 'Pro' }[G.diff] || 'Easy'; // (DIFFS is defined later, in range.js)
  const s = $('startBtn');
  if (s) {
    s.firstChild.textContent = `Play: ${len}${G.vsPaul ? ' · vs Paul' : ''}`;
    const sm = s.querySelector('small'); if (sm) sm.textContent = `${n} hole${n === 1 ? '' : 's'} · ${lvl} level`;
    s.hidden = G.len === 'quick'; // the big Quick round button already is this choice
  }
  const m = document.querySelector('#title .tmain'); if (m) m.dataset.primary = G.len !== 'quick' && pickedBefore() ? 'play' : 'quick';
}
function titleScene() { // the title backdrop: the first hole of the chosen round (Parkland's first for Front 9 and Full 18, Cliffside's first for Back 9)
  loadHole(0); G.ballHidden = false; G.strokes = 0; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); grass.count = CLUMPS; scatterGrass(new V3(1e5, 0, 1e5));
  if (typeof entReplace === 'function') entReplace();
}
function setLen(len) {
  if (!TITLE_LENS[len]) len = 'front9'; const was = curHoles()[0]; G.len = len; G.course = null; try { localStorage.setItem('ccg-len', len); } catch (e) {} syncLen();
  if (G.state === 'title' && !G.secret && !G.volc && curHoles()[0] !== was) titleScene();
}
document.querySelectorAll('.lenBtn').forEach(b => b.onclick = () => setLen(b.dataset.len));

/* ---------------- Quick round: one easy hole, solo, for new players ---------------- */
const QUICK_KEY = 'ccg-quick-done';
function quickDoneBefore() { try { return !!localStorage.getItem(QUICK_KEY); } catch (e) { return false; } }
function syncQuickBadge() { $('quickBadge').hidden = quickDoneBefore(); }
function quickRestore() { // (G.len is the title's choice and is never changed by a quick round)
  // the quick round borrows the level and partner; give the player's own choices back
  if (G.quickPrev) { G.diff = G.quickPrev.diff; G.vsPaul = G.quickPrev.vsPaul; G.quickPrev = null; }
  G.quick = false;
}
function startQuick() {
  audioInit(); if (!G.quickPrev) G.quickPrev = { diff: G.diff, vsPaul: G.vsPaul };
  G.diff = 'easy'; G.vsPaul = false; G.quick = true; // the first hole of either course; not The Leap
  $('title').classList.add('hidden');
  if (quickDoneBefore()) { quickBegin(); return; }
  $('premise').classList.remove('hidden'); $('premiseGo').focus({ preventScroll: true });
}
function quickBegin() {
  $('premise').classList.add('hidden');
  document.body.classList.remove('driving'); cart.active = false; cart.group.visible = false; seatGirl();
  G.hole = 0; G.scores = []; startHole(); $('hud').classList.remove('hidden');
}
function backToTitle() {
  $('card').classList.add('hidden'); quickRestore();
  G.course = null; syncLen(); // (Time Trial, Daily or a resumed round may have set it by hand)
  G.enc = null; G.sim = null; tracerKill(); chaseGuideHide(); dmgReset();
  G.state = 'title'; cart.group.visible = false; cart.active = false; cart.v = 0; seatGirl(); bubble.until = 0;
  $('hud').classList.add('hidden'); $('title').classList.remove('hidden'); $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden'); touchMode('none');
  G.course = null; loadHole(0); G.ballHidden = false; G.strokes = 0; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); grass.count = CLUMPS; scatterGrass(new V3(1e5, 0, 1e5));
  syncQuickBadge(); syncResume();
}
function quickDone() {
  const h = curHoles()[G.hole], sc = G.scores[G.hole], rel = sc - h.par;
  G.state = 'card'; touchMode('none'); try { localStorage.setItem(QUICK_KEY, '1'); } catch (e) {}
  const verdict = rel <= -1 ? 'Daisy wants your autograph. 💖' : rel <= 1 ? 'Nice start. Daisy saved you a cold one. 🍹' : 'You survived Daisy. That counts. 🛺';
  $('cardBody').innerHTML = `<h2>Quick round done!</h2>
    <table class="sc"><tr><th>Hole</th><th>Par</th><th>Score</th></tr>
    <tr><td>1. ${h.name}</td><td>${h.par}</td><td class="${rel < 0 ? 'under' : rel > 0 ? 'over' : ''}">${sc}</td></tr>
    <tr><td><b>Total</b></td><td>${h.par}</td><td><b>${sc}</b> (${relName(rel)})</td></tr></table>
    <p>${verdict}</p>
    <p class="sub">Ready for more? Play your round (Front 9, Back 9 or Full 18), on the level you choose.</p>
    <button class="go" id="cardBtn">Play full round</button><button class="go alt" id="cardTitle">Back to title</button>`;
  $('card').classList.remove('hidden');
  $('cardBtn').onclick = () => { $('card').classList.add('hidden'); quickRestore(); startGame(true); };
  $('cardTitle').onclick = backToTitle;
}
$('quickBtn').onclick = startQuick; $('premiseGo').onclick = quickBegin; syncQuickBadge();

/* ---------------- Input ---------------- */
function syncMute() { const b = $('muteBtn'); b.textContent = muted ? 'Off' : 'On'; b.classList.toggle('on', !muted); b.setAttribute('aria-checked', !muted); }
function toggleMute() { muted = !muted; audioApplyVol(); if (muted) stopClip(); if (muted && window.speechSynthesis) speechSynthesis.cancel(); showMsg(muted ? 'Muted' : 'Sound on', '', 1.2); syncMute(); }
/* a fade at the foot of a scrolling sheet (Settings, Help, About) while more rows are below, so nothing is clipped under Done without notice (#177) */
function sheetMore(sheet) { const p = sheet.querySelector('.panel'), b = sheet.querySelector('.sheetBody'); if (p && b) p.classList.toggle('moreBelow', b.scrollHeight - b.scrollTop - b.clientHeight > 4); }
function sheetMoreAll() { document.querySelectorAll('#title .sheet:not(.hidden)').forEach(sheetMore); }
document.querySelectorAll('#title .sheet .sheetBody').forEach(b => b.addEventListener('scroll', () => sheetMore(b.closest('.sheet')), { passive: true }));
addEventListener('resize', sheetMoreAll);
function openSheet(id) { $(id).classList.remove('hidden'); const b = $(id).querySelector('button'); if (b) b.focus({ preventScroll: true }); sheetMore($(id)); }
function closeSheets() { document.querySelectorAll('#title .sheet').forEach(s => s.classList.add('hidden')); if (typeof parentLock === 'function') parentLock(); }
const sheetOpen = () => !!document.querySelector('#title .sheet:not(.hidden)');
const keys = {};
const joy = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
addEventListener('keydown', e => {
  if (e.repeat && e.code === 'Space') { e.preventDefault(); return; }
  keys[e.code] = true; audioInit();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (G.state === 'title' && sheetOpen()) { if (e.code === 'Escape') closeSheets(); return; }
  if (G.state === 'title' && e.target && /^(BUTTON|SELECT)$/.test(e.target.tagName)) return; // let focused buttons handle their own keys
  if (!$('premise').classList.contains('hidden')) { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); quickBegin(); } return; }
  if (G.state === 'title' && (e.code === 'Space' || e.code === 'Enter')) { startGame(); return; }
  if (G.state === 'card' && (e.code === 'Space' || e.code === 'Enter')) { $('cardBtn').click(); return; }
  if (e.code === 'Space') { if (G.state === 'aim') swingPress(); else skipTap(); }
  if (G.state === 'chase' && (e.code === 'Space' || e.code === 'Escape')) helpUpPress(e.code);
  if (G.state === 'aim' && G.meter.phase === 0) {
    if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'KeyQ') G.club = (G.club + CLUBS.length - 1) % CLUBS.length;
    if (e.code === 'ArrowDown' || e.code === 'KeyS') G.club = (G.club + 1) % CLUBS.length;
  }
  if (G.drinksMenu) {
    const n = parseInt(e.key, 10), idx = n === 0 ? 9 : n - 1; if (!isNaN(n) && idx < DRINKS.length) chooseDrink(DRINKS[idx]);
    if (e.code === 'Escape') cancelDrinks();
    if (e.code === 'ArrowDown' || e.code === 'ArrowUp') { const bs = [...$('drinkList').querySelectorAll('button')], at = bs.indexOf(document.activeElement); bs[(at + (e.code === 'ArrowDown' ? 1 : bs.length - 1) + (at < 0 && e.code === 'ArrowUp' ? 1 : 0)) % bs.length].focus(); }
    return;
  }
  if (MIX.asking && (e.code === 'KeyY' || e.code === 'KeyN')) { answerCigar(e.code === 'KeyY'); return; }
  if (e.code === 'KeyO') openDrinks();
  if (e.code === 'KeyM') toggleMute();
  if (G.state === 'drive') { if (e.code === 'KeyF' && !e.repeat) fishPress(); if (e.code === 'KeyC') DRV.camMode = DRV.camMode === 'chase' ? 'seat' : 'chase'; if (e.code === 'Escape' && !e.repeat) $('driveHud').classList.toggle('open'); } // Esc opens or closes the Menu; leaving Free Drive is only ever the Menu's Exit to title
  if (G.range && e.code === 'Escape') exitRange();
  if (e.code === 'KeyV') { voiceOn = !voiceOn; if (!voiceOn) stopClip(); if (!voiceOn && window.speechSynthesis) speechSynthesis.cancel(); showMsg(voiceOn ? "Daisy's voice on" : "Daisy's voice off", '', 1.2); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

/* Space or a tap skips a wait: Daisy driving up or talking, the walk to the ball, Paul's turn, and (after 1 s) the ball's flight, which fast-forwards */
function skipTap() {
  const e = G.enc;
  if (G.state === 'flight') { if (G.flightT >= 1) G.ff = true; }
  else if (G.state === 'cart' && e && (e.phase === 'talk' || e.phase === 'arrive')) e.skip = true;
  else if (G.state === 'walk' && G.tween) G.tween.t = G.tween.dur;
  else if (G.state === 'wait') G.waitT = Math.min(G.waitT, .1);
  else if (G.state === 'paul') paulSkip();
  else if (G.state === 'onl') onlSkip();
  else if (SERVE.on) SERVE.skipReq = true;
}
let drag = null;
renderer.domElement.addEventListener('pointerdown', e => { audioInit(); drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }; });
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (G.state === 'aim' && G.meter.phase === 0) G.aimYaw -= dx * .003;
  else if (G.state === 'chase' && G.enc && G.enc.phase !== 'steal' && G.enc.phase !== 'splat') { player.yaw -= dx * .005; cam.pitch = clamp(cam.pitch - dy * .004, -1.1, 1.1); }
});
addEventListener('pointerup', e => {
  if (drag && e.pointerId === drag.id && drag.moved < 8) { if (G.state === 'chase') { if (!isTouch) helpUpPress('Tap'); } else if (G.state === 'aim') { if (!isTouch) swingPress(); } else skipTap(); }
  if (drag && e.pointerId === drag.id) drag = null;
});
$('helpPrompt').onclick = () => helpUpPress('Tap'); $('helpSkip').onclick = () => helpUpPress('Escape');
$('startBtn').onclick = () => startGame(); syncLen();
document.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openSheet(b.dataset.open));
document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheets);
document.querySelectorAll('#title .sheet').forEach(s => s.addEventListener('pointerdown', e => { if (e.target === s) closeSheets(); }));
$('muteBtn').onclick = toggleMute; syncMute();
$('driveBtn').onclick = startDrive; $('rangeBtn').onclick = () => startRange(); // startRange is in range.js, which loads later
$('drinkBtn').onclick = () => openDrinks(); $('drinkCancel').onclick = () => cancelDrinks();
$('cigYes').onclick = () => answerCigar(true); $('cigNo').onclick = () => answerCigar(false);
$('dMenu').onclick = exitDrive; $('dCam').onclick = () => { DRV.camMode = DRV.camMode === 'chase' ? 'seat' : 'chase'; };
$('voiceSel').addEventListener('change', e => { voice = voices.find(v => v.name === e.target.value) || voice; try { localStorage.setItem('ccg-voice', voice.name); } catch (err) {} speak(pick(LINES.good)); });
$('voiceTest').onclick = () => setDaisyVoice(daisyVoice, true);
document.querySelectorAll('.vbtn').forEach(b => b.onclick = () => setDaisyVoice(b.dataset.v, true));
setDaisyVoice(daisyVoice, false);
document.querySelectorAll('.qBtn').forEach(b => {
  const on = b.dataset.q === QUALITY; b.classList.toggle('on', on); b.setAttribute('aria-checked', on);
  b.onclick = () => { if (b.dataset.q === QUALITY) return; try { localStorage.setItem('ccg-quality', b.dataset.q); localStorage.removeItem('ccg-autolow'); } catch (e) {} location.reload(); };
});
document.querySelectorAll('.rmBtn').forEach(b => { // Reduce motion: Auto follows the OS, On / Off override it (read live by reduceMotion(), so no reload)
  const sync = () => { const m = motionPref(); document.querySelectorAll('.rmBtn').forEach(x => { const on = x.dataset.rm === m; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); };
  b.onclick = () => { try { if (b.dataset.rm === 'auto') localStorage.removeItem('ccg-motion'); else localStorage.setItem('ccg-motion', b.dataset.rm); } catch (e) {} sync(); };
  sync();
});
addEventListener('keydown', e => { if (e.target && e.target.id === 'voiceSel') e.stopPropagation(); }, true);

// touch controls
const isTouch = matchMedia('(pointer: coarse)').matches;
document.querySelectorAll('.tbtn').forEach(b => {
  const k = b.dataset.key;
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); audioInit(); keys[k] = true;
    if (k === 'Space') { if (G.state === 'aim') swingPress(); else skipTap(); }
    if (k === 'KeyQ' && G.state === 'aim' && G.meter.phase === 0) G.club = (G.club + 1) % CLUBS.length;
    if (k === 'KeyF' && G.state === 'drive') fishPress();
  });
  // keep the press until the finger actually lifts; sliding a little off the button no longer releases it
  b.addEventListener('pointerdown', e => { b._t = (b._t || 0) + 1; try { b.setPointerCapture(e.pointerId); } catch (err) {} });
  const up = () => { const t = b._t; requestAnimationFrame(() => requestAnimationFrame(() => { if (b._t === t) keys[k] = false; })); }; /* held for at least a frame so a quick tap is never missed */ b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
});
const jz = $('joyZone'), jb = $('joyBase'), knob = $('joyKnob'), JR = 46, JDEAD = .12;
function joyMove(e) {
  const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy, L = Math.hypot(dx, dy), m = Math.min(L, JR);
  const v = m / JR, s = v < JDEAD ? 0 : (v - JDEAD) / (1 - JDEAD);
  joy.x = L ? dx / L * s : 0; joy.y = L ? dy / L * s : 0;
  knob.style.transform = L ? `translate(${dx / L * m}px, ${dy / L * m}px)` : '';
}
function joyReset() { joy.id = null; joy.x = joy.y = 0; knob.style.transform = ''; jb.classList.remove('act'); jb.style.left = jb.style.bottom = ''; }
jz.addEventListener('pointerdown', e => {
  e.preventDefault(); if (joy.id !== null) return; audioInit();
  const r = jb.getBoundingClientRect(); let cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  if (Math.hypot(e.clientX - cx, e.clientY - cy) > r.width * .85) { // touched away from the ring: it floats under the finger
    const z = jz.getBoundingClientRect(); cx = clamp(e.clientX, z.left + r.width / 2, z.right - r.width / 2); cy = clamp(e.clientY, z.top + r.height / 2, z.bottom - r.height / 2);
    jb.style.left = (cx - r.width / 2 - z.left) + 'px'; jb.style.bottom = (z.bottom - cy - r.height / 2) + 'px';
  }
  joy.id = e.pointerId; joy.ox = cx; joy.oy = cy; jb.classList.add('act'); try { jz.setPointerCapture(e.pointerId); } catch (err) {} joyMove(e);
});
jz.addEventListener('pointermove', e => { if (e.pointerId === joy.id) joyMove(e); });
const joyEnd = e => { if (e.pointerId === joy.id) joyReset(); };
jz.addEventListener('pointerup', joyEnd); jz.addEventListener('pointercancel', joyEnd); jz.addEventListener('lostpointercapture', joyEnd);
function touchMode(mode) {
  if (!isTouch) return; $('touch').classList.toggle('hidden', mode === 'none');
  const show = (id, on) => $(id).classList.toggle('hidden', !on);
  ['tAimL', 'tAimR', 'tClub', 'tSwing'].forEach(id => show(id, mode === 'aim'));
  ['joyZone', 'tSprint'].forEach(id => show(id, mode === 'chase' || mode === 'drive'));
  show('tSteal', mode === 'chase'); show('stealWhy', mode === 'chase'); if (mode !== 'chase') $('stealWhy').textContent = ''; show('tFish', false); // FISH is shown by updateHud only while the cart is a boat
  $('tSprint').textContent = mode === 'drive' ? 'BOOST' : 'SPRINT'; $('tSprint').setAttribute('aria-label', mode === 'drive' ? 'Boost' : 'Sprint');
  if (mode !== 'chase' && mode !== 'drive') joyReset();
  for (const k of ['ArrowLeft', 'ArrowRight', 'KeyQ', 'Space', 'ShiftLeft', 'KeyF', 'KeyE']) keys[k] = false; // a button hidden mid-press never gets its pointerup
}
if (isTouch) {
  document.body.classList.add('touch');
  // no page zoom, scroll or pull-to-refresh during play; the title / drinks / scorecard panels still scroll
  addEventListener('gesturestart', e => { if (!sheetOpen()) e.preventDefault(); }); // pinch zoom is allowed on the title sheets only (js/a11y.js unlocks the viewport meta while one is open)
  addEventListener('touchmove', e => { if (sheetOpen() && e.target.closest && e.target.closest('.panel')) return; if (e.touches.length > 1 || !e.target.closest || !e.target.closest('.panel')) e.preventDefault(); }, { passive: false });
  addEventListener('contextmenu', e => e.preventDefault());
  // a clicked HUD button keeps keyboard focus, so a later Space or Enter would press it again: drop the focus after each click
  addEventListener('click', e => { const bt = e.target && e.target.closest && e.target.closest('#hud button'); if (bt) bt.blur(); });
  $('drinkBtn').textContent = '🍹'; $('drinkBtn').setAttribute('aria-label', 'Order a drink');
  // free drive: Camera / Passenger / Menu sit in a popover behind the dots button
  const dh = $('driveHud'); $('dMore').onclick = e => { e.stopPropagation(); dh.classList.toggle('open'); };
  dh.querySelectorAll('.dBtns button').forEach(b => b.addEventListener('click', () => dh.classList.remove('open')));
  addEventListener('pointerdown', e => { if (dh.classList.contains('open') && !dh.contains(e.target)) dh.classList.remove('open'); }, true);
  // driving range: the stats and Menu sit in a popover behind the dots button
  const rh = $('rangeHud'); $('rMore').onclick = e => { e.stopPropagation(); rh.classList.toggle('open'); };
  $('rMenu').addEventListener('click', () => rh.classList.remove('open'));
  addEventListener('pointerdown', e => { if (rh.classList.contains('open') && !rh.contains(e.target)) rh.classList.remove('open'); }, true);
  new MutationObserver(() => document.body.classList.toggle('rPopOpen', rh.classList.contains('open'))).observe(rh, { attributes: true, attributeFilter: ['class'] }); // the drink button hides while the popover is open (css)
  const TSUB = { 'W / S drive · A / D steer · Shift boost · C camera · Esc menu': 'Joystick to drive and steer · BOOST for speed · Dots button for Camera / Menu',
    'Unlimited balls · up/down picks a club · Esc for the menu': 'Unlimited balls · CLUB picks a club · Menu to leave', 'Press R (or Repair) to fix the cart': 'Tap Repair to fix the cart', 'W to floor it, A/D to steer': 'Stick up to floor it, left / right to steer' };
  const showMsg0 = showMsg; showMsg = (text, sub = '', secs) => showMsg0(text, TSUB[sub] || sub, text === 'Free Drive' ? 3 : secs); // the drive intro clears after ~3 s
  const ch = $('chaseHelp'), fixCh = () => { const t = ch.textContent; let n = t;
    if (/^Run to the glowing tree/.test(t)) n = 'Hide behind the glowing tree · or tap STEAL';
    else if (/^Hide behind/.test(t)) n = 'Hide behind a tree · or tap STEAL';
    else if (/^W to floor/.test(t)) n = 'Stick up to floor it, left / right to steer. Keep away from her!';
    if (n !== t) ch.textContent = n; };
  new MutationObserver(fixCh).observe(ch, { childList: true, characterData: true, subtree: true }); fixCh();
  const hp = $('helpPrompt'); if (hp) hp.textContent = 'Tap to take her hand';
  const hs = $('helpSkip'); if (hs) hs.textContent = 'Skip';
}

/* ---------------- HUD ---------------- */
const tmpV = new V3();
function project(p) { tmpV.copy(p).project(camera); return { x: (tmpV.x + 1) / 2 * innerWidth, y: (1 - tmpV.y) / 2 * innerHeight, behind: tmpV.z > 1 }; }
function updateHud(dt) {
  document.body.classList.toggle('chasing', G.state === 'chase'); document.body.classList.toggle('boat', G.state === 'drive' && !!DRV.boat); if (G.range) $('rClub').textContent = $('clubName').textContent;
  if (isTouch) $('tFish').classList.toggle('hidden', !(G.state === 'drive' && DRV.boat));
  if (isTouch) $('tSteal').classList.toggle('ready', !$('stealPrompt').classList.contains('hidden'));
  $('drinkBtn').classList.toggle('moving', isTouch && drinkMoving()); // dimmed while the cart moves: it opens only when stopped
  $('drinkBtn').classList.toggle('hidden', !((G.state === 'aim' && G.meter.phase === 0) || G.state === 'drive') || G.drinksMenu);
  $('tab').textContent = tabText(); $('perk').textContent = G.perks.steady ? ' · steady hands (coffee)' : G.perks.sprint ? ' · extra sprint (sports drink)' : '';
  { const ff = G.state === 'flight' && G.flightT >= 1 && !G.ff; $('ffHint').classList.toggle('hidden', !ff); if (ff) $('ffHint').textContent = isTouch ? 'Tap to fast-forward' : 'Space or click to fast-forward'; }
  if (!H) return;
  $('holeTitle').textContent = `Hole ${holeNo()}${curHoles().length > 3 ? ' of ' + (G.len === 'full18' || G.len === 'back9' ? 18 : curHoles().length) : ''} · ${H.name}`; // (a 9-hole round shows the count)
  $('holeSub').textContent = `Par ${H.par} · ${H.length} yds`;
  $('strokes').textContent = Math.min(G.strokes, H.par + 6); $('total').textContent = relName(totalRel()); // the scorecard counts at most par + 6 a hole: show the same number
  $('clubName').textContent = CLUBS[G.club].name + (G.club === PUTTER ? '' : ` · ${Math.round(clubCarry(G.club))}y`);
  $('toPin').textContent = Math.round(d2(G.ball, H.pinV));
  const lie = surfAt(G.ball.x, G.ball.z); $('lie').textContent = 'Lie: ' + (SURF[lie] ? SURF[lie].label : lie); shotFeelUpdate(); bagUpdate(); windHudUpdate(lie === 'green' && G.state === 'aim' && !G.range ? 'Putt ' + breakWord() : '');
  // meter
  const showMeter = G.state === 'aim';
  $('meterWrap').classList.toggle('hidden', !showMeter);
  if (showMeter) {
    const m = G.meter;
    $('meterHook').style.width = meterX(0) + '%';
    { const z = dset().zone; $('meterZone').style.left = meterX(-z) + '%'; $('meterZone').style.width = (meterX(z) - meterX(-z)) + '%'; }
    $('meterNeedle').style.left = `calc(${meterX(m.phase ? m.v : 0)}% - 2px)`;
    $('meterPow').style.display = m.phase === 2 ? 'block' : 'none'; $('meterPow').style.left = meterX(m.power) + '%';
    $('meterHelp').innerHTML = m.phase === 0 ? (isTouch ? 'Drag or ◀ ▶ to aim · CLUB · tap SWING' : '<kbd>←</kbd><kbd>→</kbd> aim · <kbd>↑</kbd><kbd>↓</kbd> club · <kbd>Space</kbd> to swing')
      : m.phase === 1 ? (isTouch ? 'Tap SWING again to set POWER' : 'Press again to set POWER') + (oneTapOn() ? ' · accuracy is automatic' : '') : (isTouch ? 'Tap SWING in the WHITE ✓ zone!' : 'Press again in the WHITE ✓ zone!');
  }
  // ball marker
  const mk = $('ballMark');
  if ((G.state === 'flight' || G.state === 'walk' || G.state === 'cart') && !G.ballHidden) {
    const p = project(G.ball); const dist = cam.pos.distanceTo(G.ball);
    mk.style.display = (!p.behind && dist > 12) ? 'block' : 'none'; mk.style.left = p.x + 'px'; mk.style.top = (p.y - 6) + 'px'; mk.textContent = '▼';
  } else mk.style.display = 'none';
  // speech bubble
  const now = performance.now() / 1000; const bb = $('bubble');
  if (bubble.until > now && cart.group.visible) {
    const hp = new V3(); cart.girl.userData.head.getWorldPosition(hp); hp.y += .45;
    const p = project(hp);
    if (!p.behind) {
      bb.classList.remove('hidden'); bb.classList.toggle('angry', bubble.angry); $('bubbleText').textContent = bubble.text;
      bb.style.left = clamp(p.x, 130, innerWidth - 130) + 'px'; bb.style.top = clamp(p.y, 90, innerHeight - 20) + 'px';
    } else { // she's behind you: pin to the bottom edge
      bb.classList.remove('hidden'); bb.classList.toggle('angry', bubble.angry); $('bubbleText').textContent = '(behind you!) ' + bubble.text;
      bb.style.left = innerWidth / 2 + 'px'; bb.style.top = (innerHeight - 140) + 'px';
    }
  } else bb.classList.add('hidden');
  // chase bars
  if (G.enc && G.state === 'chase') { $('hideFill').style.width = clamp(G.enc.hide / 2.6, 0, 1) * 100 + '%'; $('stamFill').style.width = (player.stamina / (player.staminaMax || 2.5) * 100) + '%'; }
  if (G.msgT > 0) { G.msgT -= dt; if (G.msgT <= 0) $('msg').style.opacity = 0; }
}
