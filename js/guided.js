'use strict';
// Guided first hole (#146): the first five minutes. After the Family / Classic choice on a brand-new install the title shows one big
// "Play your first hole" button (and a small "Skip to menu" link) instead of the full menu. The guided hole is the quick round's Warm-Up
// hole with short one-line prompts that appear at the right moment, never block play and vanish as soon as the player does the thing.
// In Classic the player meets both sides of Daisy (a good-shot visit, and a gentle first chase with coaching, or a labelled "Practice a
// chase" after holing out); in Family the pep talk and ride are explained instead. It ends with a "You're ready" card.
// Storage: localStorage 'ccg-guided' = 'pending' (set by the first-launch mode choice) or 'done'. Existing installs and tests never get 'pending',
// so they see the normal title. To skip the offer in a test, set ccg-guided to 'done'. Settings > "Replay tutorial" runs it again any time.
// Loaded after main.js; wraps holeDone, startEncounter, startHelpUp and backToTitle rather than editing them.

const GKEY = 'ccg-guided';
const GU = { on: false, skipped: false, did: {}, metGood: false, metBad: false, chased: false, practiced: false, aim0: 0, club0: 0, t0: 0 };
const gGet = () => { try { return localStorage.getItem(GKEY); } catch (e) { return null; } };
const gSet = v => { try { localStorage.setItem(GKEY, v); } catch (e) {} };
const G_DEFAULT_KEYS = /^ccg-(mode|guided|hc-seen|diff|pax|daisy-voice|tracer|textsize|quality|autolow|voice)$/; // keys the game writes (or the player sets) before any real play
// a returning player: any saved data from an earlier visit (read before the first-launch choice is made)
const G_RETURNING = (() => { try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^ccg-/.test(k) && !G_DEFAULT_KEYS.test(k)) return true; } } catch (e) {} return false; })();

/* ---------------- The first-launch offer ---------------- */
const gOfferShown = () => document.body.classList.contains('gOffer');
function guidedOfferShow() { document.body.classList.add('gOffer'); $('guidedOffer').hidden = false; try { $('guidedGo').focus({ preventScroll: true }); } catch (e) {} }
function guidedOfferHide() { document.body.classList.remove('gOffer'); $('guidedOffer').hidden = true; }
$('guidedGo').onclick = () => guidedStart();
$('guidedSkipMenu').onclick = () => { gSet('done'); guidedOfferHide(); try { $('quickBtn').focus({ preventScroll: true }); } catch (e) {} };
['pickChaos', 'pickFamily'].forEach(id => $(id).addEventListener('click', () => { if (!G_RETURNING && gGet() !== 'done') { gSet('pending'); guidedOfferShow(); } }));
if (FAMILY.chosen && gGet() === 'pending') guidedOfferShow();
addEventListener('keydown', e => { // Space / Enter on the offer starts the guided hole (the title's own handler would start a full round)
  if (!gOfferShown() || G.state !== 'title' || sheetOpen() || e.repeat || !(e.code === 'Space' || e.code === 'Enter')) return;
  if (e.target && /^(BUTTON|A|SELECT)$/.test(e.target.tagName)) return;
  e.preventDefault(); e.stopPropagation(); guidedStart();
}, true);
{ const rb = $('replayGuided'); if (rb) rb.onclick = () => { closeSheets(); guidedStart(); }; }

/* ---------------- Start / skip / finish ---------------- */
function guidedStart() {
  if (!LOAD.ready) { LOAD.gate(guidedStart); return; } // a tap before the models are in waits for them ("Getting Daisy ready…"), like every other mode
  audioInit(); guidedOfferHide();
  if (!G.quickPrev) G.quickPrev = { diff: G.diff, vsPaul: G.vsPaul };
  G.diff = 'easy'; G.vsPaul = false; G.quick = true;
  Object.assign(GU, { on: true, skipped: false, did: {}, metGood: false, metBad: false, chased: false, practiced: false, aim0: null, club0: null, t0: 0 });
  tutSeen = false; // the existing swing tutorial card (js/shotfeel.js) shows again for this hole
  $('title').classList.add('hidden'); $('premise').classList.add('hidden');
  quickBegin();
}
function guidedSkip() { // the hole carries on as an ordinary quick round
  if (!GU.on) return; GU.on = false; GU.skipped = true; gSet('done'); guidedHide();
}
function guidedFinish() {
  GU.on = false; gSet('done'); try { localStorage.setItem(QUICK_KEY, '1'); } catch (e) {} syncQuickBadge(); guidedHide();
  G.state = 'card'; touchMode('none');
  $('cardBody').innerHTML = `<h2>You're ready! ⛳</h2><p class="sub">Here is what is on the menu:</p>
    <ul class="gMenu"><li><b>Play a round</b><span>Three holes, your pick of course.</span></li>
    <li><b>Daily Challenge</b><span>One new cart race a day, same for everyone.</span></li>
    <li><b>Free Drive</b><span>Cruise Daisy's cart. No golf.</span></li>
    <li><b>Driving Range</b><span>Unlimited balls, any club.</span></li></ul>
    <p class="sub">Text size is in Settings and difficulty is in Round options on the title. You can replay this tutorial in Settings.</p>
    <button class="go" id="cardBtn">Go to the menu</button>`;
  $('card').classList.remove('hidden');
  $('cardBtn').onclick = () => { $('card').classList.add('hidden'); backToTitle(); };
}
function guidedPracticeCard() { // never hit a bad shot: offer to see Daisy's other side anyway (the chase in Classic, the pep talk and ride in Family)
  GU.practiced = true; G.state = 'card'; touchMode('none'); guidedHide(); const fam = famOn();
  $('cardBody').innerHTML = `<h2>One more thing</h2>` + (fam
    ? `<p>Hit a bad shot and Daisy cheers you up and drives you to your ball. Want to see it?</p><p class="sub">Nothing counts.</p><button class="go" id="cardBtn">See a pep talk</button><button class="go alt" id="cardTitle">No thanks</button>`
    : `<p>Hit a bad shot and Daisy chases you in her cart. Want to see how it works?</p><p class="sub">Nothing counts. She is slow and nobody gets hurt.</p><button class="go" id="cardBtn">Practice a chase</button><button class="go alt" id="cardTitle">No thanks</button>`);
  $('card').classList.remove('hidden');
  $('cardBtn').onclick = () => { $('card').classList.add('hidden'); GU.on = true; GU.chasePractice = true; G.state = 'idle'; if (fam) startEncounter('good', pick(LINES.bad)); else startEncounter('bad', pick(LINES.bad)); };
  $('cardTitle').onclick = () => { GU.metBad = true; guidedFinish(); };
}
{
  const baseDone = holeDone;
  holeDone = function () {
    if (!GU.on) return baseDone();
    G.scores[G.hole] = Math.min(G.strokes, curHoles()[G.hole].par + 6);
    if (!GU.metBad && !GU.practiced) return guidedPracticeCard();
    guidedFinish();
  };
  const baseEnc = startEncounter;
  startEncounter = function (type, line) {
    baseEnc(type, line);
    if (!GU.on || !G.enc) return;
    if (type === 'bad') {
      GU.metBad = true; G.enc.guided = 'chase';
      if (!GU.chased) { GU.chased = true; const c = G.enc.cfg; G.enc.cfg = Object.assign({}, c, { warn: Math.max(c.warn, 8), speed: Math.min(c.speed, 6.5), lost: 3.5, fill: Math.max(c.fill, 3), steal: 7, stealV: 7, slowR: 12, slowV: 3.6 }); } // the first chase is gentle
    } else if (famOn() && LINES.bad.includes(line)) { GU.metBad = true; G.enc.guided = 'pep'; }
    else { GU.metGood = true; G.enc.guided = 'good'; }
  };
  const baseSwing = swingPress;
  swingPress = function () { const first = GU.on && G.state === 'aim' && G.meter.phase === 0; if (first) { GU.swung = true; document.body.classList.remove('gStep'); } return baseSwing(); };
  const baseHole = startHole;
  startHole = function () { if (GU.on) { GU.did = {}; GU.aim0 = null; GU.t1 = GU.t2 = 0; GU.swung = false; } return baseHole.apply(this, arguments); }; // Restart hole: the coaching starts over
  const baseHelp = startHelpUp;
  startHelpUp = function () { const s = G.strokes; baseHelp(); if (GU.on) G.strokes = s; }; // a run-over in the guided hole costs no stroke
  const baseBack = backToTitle;
  backToTitle = function () { if (GU.on) { GU.on = false; gSet('done'); guidedHide(); } return baseBack(); }; // leaving the guided hole by any route counts as skipping it
}

/* ---------------- The prompt strip ---------------- */
const gTip = document.createElement('div'); gTip.id = 'guideTip'; gTip.hidden = true; gTip.setAttribute('role', 'status'); gTip.setAttribute('aria-live', 'polite');
gTip.innerHTML = '<div class="gBody"></div><button type="button" class="gSkip">Skip tutorial</button>';
document.body.appendChild(gTip);
const gBody = gTip.querySelector('.gBody'); let gHtml = '';
gTip.querySelector('.gSkip').onclick = guidedSkip;
function guidedHide() { document.body.classList.remove('gStep', 'gOn'); gTip.hidden = true; gHtml = ''; $('msg').style.top = ''; }
function gSet_(html) { if (html === gHtml) return; gHtml = html; gBody.innerHTML = html; gBody.hidden = !html; }
const K = s => `<kbd>${s}</kbd>`;
function gPhone() { return isTouch && innerWidth <= 520 && innerHeight > innerWidth; }
function gPlace() { // under the HUD cards (or at the left in short landscape) so it never covers the ball, the meter or the controls
  if (gPhone() && G.state === 'aim') { gTip.style.top = ''; $('msg').style.top = ''; gTip.classList.remove('land'); return; } // portrait phone: the step sits just above the meter at the bottom (css/golfmenu.css), nothing at the top
  const land = innerHeight <= 520 && innerWidth > innerHeight; let top = 8; const desk = !isTouch && !land; // desktop: the prompt sits at the left under the hole card, off the flag in the middle
  gTip.style.left = desk ? '10px' : ''; gTip.style.transform = desk ? 'none' : '';
  for (const id of land || desk ? ['tl', 'golfMenuBtn'] : ['tl', 'tr', 'chaseHud', 'bagBtn', 'drinkBtn', 'golfMenuBtn', 'meterWrap']) {
    const el = $(id); if (!el || el.classList.contains('hidden') || $('hud').classList.contains('hidden') || getComputedStyle(el).display === 'none') continue;
    const r = el.getBoundingClientRect(); if (r.height && r.top < innerHeight * .3) top = Math.max(top, r.bottom + 6);
  }
  gTip.style.top = top + 'px'; gTip.classList.toggle('land', land);
  $('msg').style.top = land ? '' : Math.max(top + gTip.offsetHeight + 8, innerHeight * .22) + 'px'; // the big banner (hole name, result) sits just under the prompt, not behind it
}
function gChaseHtml(e) {
  const c = e.cfg || {}, d = d2(cart.pos, player.pos); let st = '', ready = false;
  if (e.phase === 'hunt') { ready = d < c.steal && Math.abs(cart.v) < c.stealV; st = ready ? 'Ready now!' : d >= c.steal ? 'Not yet: she is too far. Let her come close.' : 'Not yet: she is too fast. Wait for her to slow down.'; }
  else if (e.phase === 'steal') st = 'You have her cart!';
  else st = 'Not yet: she has not started chasing.';
  const run = isTouch ? 'Use the stick to run and hold SPRINT.' : `${K('W')}${K('A')}${K('S')}${K('D')} run, hold ${K('Shift')} to sprint.`;
  const steal = isTouch ? 'Tap STEAL' : `Press ${K('E')}`;
  return `<b class="gH">Daisy is after you! Three ways out:</b><ul class="gChase"><li><i>Run</i> ${run}</li><li><i>Hide</i> Put a tree trunk between you and her until she loses you.</li>`
    + `<li class="${ready ? 'rdy' : ''}"><i>Steal</i> ${steal} when her cart slows down close to you. <em>${st}</em></li></ul>`;
}
function guidedText() { // what to say right now, '' for nothing
  const e = G.enc, s = G.state;
  if (s === 'aim') {
    if (G.pturn) return '';
    const now = performance.now(), m = G.meter, putt = G.club === PUTTER;
    if (GU.swung && m.phase === 0 && G.strokes === 0) { GU.swung = false; GU.did = {}; GU.aim0 = null; GU.t1 = 0; } // a cancelled swing: aim and club coaching comes back
    if (G.strokes === 0) {
      if (GU.aim0 === null || GU.aim0 === undefined) { GU.aim0 = G.aimYaw; GU.club0 = G.club; GU.t0 = now; }
      if (m.phase > 0) { GU.did.aim = GU.did.club = true; return ''; }
      if (Math.abs(wrap(G.aimYaw - GU.aim0)) > .04) { if (!GU.did.aim) GU.did.aim = true, GU.t1 = now; }
      if (G.club !== GU.club0) GU.did.club = true;
      if (!GU.did.aim && now - GU.t0 > 14000) GU.did.aim = true, GU.t1 = now;
      if (!GU.did.aim) return `<b>1. Aim</b> ${isTouch ? 'Drag on the screen, or hold ◀ ▶,' : `Drag, or press ${K('←')}${K('→')},`} to point at the flag.`;
      if (!GU.did.club && GU.t1 && now - GU.t1 > 9000) GU.did.club = true;
      if (!GU.did.club) return `<b>2. Club</b> Your club is already picked: <b>${CLUBS[G.club].name}</b>. ${isTouch ? 'Tap CLUB' : `Press ${K('↑')}${K('↓')}`} to change it, or just swing.`;
      return '';
    }
    if (m.phase > 0) { GU.did.res = GU.did.putt = true; return ''; }
    if (putt) { if (GU.did.putt) return ''; return `<b>On the green</b> Putter picked. The second tap sets how far it rolls: tap sooner for a softer putt.`; }
    if (!GU.did.res) { if (!GU.t2) GU.t2 = now; if (now - GU.t2 > 10000) GU.did.res = true; return `<b>Your result</b> <b>${Math.round(d2(G.ball, H.pinV))} yds</b> to the flag. Same again: aim, club, swing.`; }
    return '';
  }
  if (s === 'cart' && e && e.guided) {
    if (e.guided === 'pep') return e.phase.startsWith('rd_') ? 'Daisy is driving you to your ball. Tap to skip.' : '<b>Bad shot?</b> No chase in Family golf. Daisy cheers you up, then drives you to your ball.';
    if (e.guided === 'good') return e.phase.startsWith('rd_') ? 'Daisy is driving you to your ball. Tap to skip.' : `<b>Good shot!</b> A good shot brings Daisy over to cheer.${famOn() ? '' : ' A bad one brings her cart after you.'}`;
  }
  if (s === 'chase' && e && e.cfg) {
    if (e.phase === 'splat' || e.hu) return 'Run-overs cost no stroke in the tutorial.';
    if (e.phase === 'arrive' || e.phase === 'warn' || e.phase === 'hunt' || e.phase === 'steal') return gChaseHtml(e);
  }
  return '';
}
function guidedTick() {
  requestAnimationFrame(guidedTick);
  if (!GU.on) return;
  if (!G.quick || G.state === 'title') { GU.on = false; guidedHide(); return; }
  const live = ['aim', 'flight', 'cart', 'chase', 'walk', 'wait', 'idle'].includes(G.state);
  if (!live || $('hud').classList.contains('hidden')) { guidedHide(); return; }
  gTip.hidden = false; gSet_(MQ.holeBanner() ? '' : guidedText()); gPlace(); // only the current step plus Skip: the hole banner goes first, then the step; the meter's own hint lines step aside while a step shows
  document.body.classList.toggle('gOn', gPhone() && G.state === 'aim');
  document.body.classList.toggle('gStep', G.state === 'aim' && G.meter.phase === 0 && G.strokes === 0 && !(GU.did.aim && GU.did.club));
  if (G.state === 'chase' && G.enc && G.enc.phase === 'splat' || (G.enc && G.enc.hu)) { const m = $('msg'); if (/\+1 stroke/.test(m.innerHTML)) m.innerHTML = 'You got run over!<small>No penalty in the tutorial.</small>'; }
}
requestAnimationFrame(guidedTick);
window.__golf.guided = GU; window.__golf.guidedStart = guidedStart;
