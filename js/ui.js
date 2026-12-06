'use strict';
// Scorecard, keyboard/mouse/touch input and the HUD.

/* ---------------- Scorecard ---------------- */
function holeDone() {
  G.scores[G.hole] = Math.min(G.strokes, curHoles()[G.hole].par + 6);
  if (G.vsPaul) G.pscores[G.hole] = Math.min(G.pstrokes, curHoles()[G.hole].par + 6);
  G.state = 'card'; touchMode('none');
  const last = G.hole === curHoles().length - 1;
  let rows = '', tp = 0, ts = 0;
  curHoles().forEach((h, i) => { const sc = G.scores[i]; tp += h.par; if (sc != null) ts += sc; const rel = sc != null ? sc - h.par : null;
    rows += `<tr><td>${i + 1}. ${h.name}</td><td>${h.par}</td><td class="${rel < 0 ? 'under' : rel > 0 ? 'over' : ''}">${sc ?? '–'}</td>${G.vsPaul ? paulCardCell(i, h) : ''}</tr>`; });
  const rel = totalRel();
  let verdict = '';
  if (last) verdict = rel <= -1 ? 'Daisy wants your autograph. 💖' : rel <= 2 ? 'Solid round. Daisy saved you a cold one. 🍹' : rel <= 8 ? 'Daisy has your cart number memorised. 🛺' : 'Daisy has been banned from the course for vehicular golf rage. 😬';
  $('cardBody').innerHTML = `<h2>${last ? 'Round complete!' : `Hole ${G.hole + 1} done`}</h2>
    <table class="sc"><tr><th>Hole</th><th>Par</th><th>${G.vsPaul ? 'You' : 'Score'}</th>${G.vsPaul ? '<th>Paul</th>' : ''}</tr>${rows}
    <tr><td><b>Total</b></td><td>${tp}</td><td><b>${ts}</b> (${relName(rel)})</td>${G.vsPaul ? paulCardTotal() : ''}</tr></table>
    ${G.vsPaul ? `<p class="match" style="font:700 18px var(--display);margin:4px 0">${paulMatchLine(last)}</p>` : ''}
    <p class="sub">Bar tab: <b style="color:var(--gold)">$${G.tab}</b>${G.tab ? ' · Daisy says thanks for the business!' : ''}</p>
    ${last ? `<p>${verdict}</p>` : ''}
    <button class="go" id="cardBtn">${last ? 'Play again' : 'Next hole'}</button>`;
  $('card').classList.remove('hidden');
  $('cardBtn').onclick = () => { $('card').classList.add('hidden'); if (last) { G.hole = 0; G.scores = []; } else G.hole++; startHole(); };
}

/* ---------------- Input ---------------- */
const keys = {};
const joy = { x: 0, y: 0, id: null, ox: 0, oy: 0 };
addEventListener('keydown', e => {
  if (e.repeat && e.code === 'Space') { e.preventDefault(); return; }
  keys[e.code] = true; audioInit();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (G.state === 'title' && e.target && /^(BUTTON|SELECT)$/.test(e.target.tagName)) return; // let focused buttons handle their own keys
  if (G.state === 'title' && (e.code === 'Space' || e.code === 'Enter')) { startGame(); return; }
  if (G.state === 'card' && (e.code === 'Space' || e.code === 'Enter')) { $('cardBtn').click(); return; }
  if (e.code === 'Space') { if (G.state === 'aim') swingPress(); else if (G.state === 'cart' && G.enc && G.enc.phase === 'talk') G.enc.skip = true; }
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
  if (e.code === 'KeyM') { muted = !muted; if (master) master.gain.value = muted ? 0 : .5; if (muted) stopClip(); if (muted && window.speechSynthesis) speechSynthesis.cancel(); showMsg(muted ? 'Muted' : 'Sound on', '', 1.2); }
  if (G.state === 'drive') { if (e.code === 'KeyF' && !e.repeat) fishPress(); if (e.code === 'KeyC') DRV.camMode = DRV.camMode === 'chase' ? 'seat' : 'chase'; if (e.code === 'Escape') exitDrive(); }
  if (G.range && e.code === 'Escape') exitRange();
  if (e.code === 'KeyV') { voiceOn = !voiceOn; if (!voiceOn) stopClip(); if (!voiceOn && window.speechSynthesis) speechSynthesis.cancel(); showMsg(voiceOn ? "Daisy's voice on" : "Daisy's voice off", '', 1.2); }
});
addEventListener('keyup', e => { keys[e.code] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

let drag = null;
renderer.domElement.addEventListener('pointerdown', e => { audioInit(); drag = { x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId }; });
addEventListener('pointermove', e => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
  if (G.state === 'aim' && G.meter.phase === 0) G.aimYaw -= dx * .003;
  else if (G.state === 'chase' && G.enc && G.enc.phase !== 'steal' && G.enc.phase !== 'splat') { player.yaw -= dx * .005; cam.pitch = clamp(cam.pitch - dy * .004, -1.1, 1.1); }
});
addEventListener('pointerup', e => {
  if (drag && e.pointerId === drag.id && drag.moved < 8 && !isTouch) { if (G.state === 'aim') swingPress(); else if (G.state === 'cart' && G.enc && G.enc.phase === 'talk') G.enc.skip = true; else if (G.state === 'chase') helpUpPress('Tap'); }
  if (drag && e.pointerId === drag.id) drag = null;
});
$('helpPrompt').onclick = () => helpUpPress('Tap'); $('helpSkip').onclick = () => helpUpPress('Escape');
$('startBtn').onclick = startGame;
document.querySelectorAll('.courseBtn').forEach(b => b.onclick = () => { G.course = b.dataset.course; document.querySelectorAll('.courseBtn').forEach(o => { o.classList.toggle('on', o === b); o.setAttribute('aria-checked', o === b); }); });
$('driveBtn').onclick = startDrive; $('rangeBtn').onclick = () => startRange(); // startRange is in range.js, which loads later
$('drinkBtn').onclick = () => openDrinks(); $('drinkCancel').onclick = () => cancelDrinks();
$('cigYes').onclick = () => answerCigar(true); $('cigNo').onclick = () => answerCigar(false);
$('dMenu').onclick = exitDrive; $('dCam').onclick = () => { DRV.camMode = DRV.camMode === 'chase' ? 'seat' : 'chase'; };
$('voiceSel').addEventListener('change', e => { voice = voices.find(v => v.name === e.target.value) || voice; try { localStorage.setItem('ccg-voice', voice.name); } catch (err) {} speak(pick(LINES.good)); });
$('voiceTest').onclick = () => setDaisyVoice(daisyVoice, true);
document.querySelectorAll('.vbtn').forEach(b => b.onclick = () => setDaisyVoice(b.dataset.v, true));
setDaisyVoice(daisyVoice, false);
addEventListener('keydown', e => { if (e.target && e.target.id === 'voiceSel') e.stopPropagation(); }, true);

// touch controls
const isTouch = matchMedia('(pointer: coarse)').matches;
document.querySelectorAll('.tbtn').forEach(b => {
  const k = b.dataset.key;
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); e.stopPropagation(); audioInit(); keys[k] = true;
    if (k === 'Space') { if (G.state === 'aim') swingPress(); else if (G.state === 'cart' && G.enc) G.enc.skip = true; }
    if (k === 'KeyQ' && G.state === 'aim' && G.meter.phase === 0) G.club = (G.club + 1) % CLUBS.length;
    if (k === 'KeyF' && G.state === 'drive') fishPress();
  });
  // keep the press until the finger actually lifts; sliding a little off the button no longer releases it
  b.addEventListener('pointerdown', e => { try { b.setPointerCapture(e.pointerId); } catch (err) {} });
  const up = () => { keys[k] = false; }; b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('lostpointercapture', up);
});
const jz = $('joyZone'), knob = $('joyKnob');
jz.addEventListener('pointerdown', e => { e.preventDefault(); joy.id = e.pointerId; joy.ox = e.clientX; joy.oy = e.clientY; knob.style.display = 'block'; knob.style.left = e.clientX + 'px'; knob.style.top = (e.clientY - (innerHeight - jz.offsetHeight)) + 'px'; jz.setPointerCapture(e.pointerId); });
jz.addEventListener('pointermove', e => { if (e.pointerId !== joy.id) return; const dx = e.clientX - joy.ox, dy = e.clientY - joy.oy, L = Math.hypot(dx, dy), m = Math.min(L, 50); joy.x = L ? dx / L * m / 50 : 0; joy.y = L ? dy / L * m / 50 : 0; knob.style.transform = `translate(${joy.x * 30}px, ${joy.y * 30}px)`; });
const joyEnd = e => { if (e.pointerId !== joy.id) return; joy.id = null; joy.x = joy.y = 0; knob.style.display = 'none'; knob.style.transform = ''; };
jz.addEventListener('pointerup', joyEnd); jz.addEventListener('pointercancel', joyEnd);
function touchMode(mode) {
  if (!isTouch) return; $('touch').classList.toggle('hidden', mode === 'none');
  const show = (id, on) => $(id).classList.toggle('hidden', !on);
  ['tAimL', 'tAimR', 'tClub', 'tSwing'].forEach(id => show(id, mode === 'aim'));
  ['joyZone', 'tSprint'].forEach(id => show(id, mode === 'chase' || mode === 'drive'));
  show('tSteal', mode === 'chase'); show('tFish', mode === 'drive');
  $('tSprint').textContent = mode === 'drive' ? 'BOOST' : 'SPRINT';
}

/* ---------------- HUD ---------------- */
const tmpV = new V3();
function project(p) { tmpV.copy(p).project(camera); return { x: (tmpV.x + 1) / 2 * innerWidth, y: (1 - tmpV.y) / 2 * innerHeight, behind: tmpV.z > 1 }; }
function updateHud(dt) {
  $('drinkBtn').classList.toggle('hidden', !((G.state === 'aim' && G.meter.phase === 0) || G.state === 'drive') || G.drinksMenu);
  $('tab').textContent = '$' + G.tab; $('perk').textContent = G.perks.steady ? ' · steady hands (coffee)' : G.perks.sprint ? ' · extra sprint (sports drink)' : '';
  if (!H) return;
  $('holeTitle').textContent = `Hole ${G.hole + 1} · ${H.name}`;
  $('holeSub').textContent = `Par ${H.par} · ${H.length} yds`;
  $('strokes').textContent = G.strokes; $('total').textContent = relName(totalRel());
  $('clubName').textContent = CLUBS[G.club].name + (G.club === PUTTER ? '' : ` · ${CLUBS[G.club].carry}y`);
  $('toPin').textContent = Math.round(d2(G.ball, H.pinV));
  const lie = surfAt(G.ball.x, G.ball.z); $('lie').textContent = 'Lie: ' + (SURF[lie] ? SURF[lie].label : lie);
  // meter
  const showMeter = G.state === 'aim';
  $('meterWrap').classList.toggle('hidden', !showMeter);
  if (showMeter) {
    const m = G.meter;
    $('meterHook').style.width = meterX(0) + '%';
    { const z = dset().zone; $('meterZone').style.left = meterX(-z) + '%'; $('meterZone').style.width = (meterX(z) - meterX(-z)) + '%'; }
    $('meterNeedle').style.left = `calc(${meterX(m.phase ? m.v : 0)}% - 2px)`;
    $('meterPow').style.display = m.phase === 2 ? 'block' : 'none'; $('meterPow').style.left = meterX(m.power) + '%';
    $('meterHelp').innerHTML = m.phase === 0 ? (isTouch ? '◀ ▶ aim · CLUB · tap SWING' : '<kbd>←</kbd><kbd>→</kbd> aim · <kbd>↑</kbd><kbd>↓</kbd> club · <kbd>Space</kbd> to swing')
      : m.phase === 1 ? 'Press again to set POWER' : 'Press again in the WHITE zone!';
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
