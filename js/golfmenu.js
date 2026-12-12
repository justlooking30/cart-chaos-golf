'use strict';
// Golf-round controls (#138): a Menu button + Esc menu (Resume / Restart hole / Quit to title) that really pauses the game, cancelling a started swing
// (Cancel button on touch, Esc or right-click on desktop) and the first-swing tutorial / drink button placement. Loaded after bag.js, before main.js.
// The island, the secret course, the range, Free Drive and Time Trial keep their own menus: nothing here shows in those.

const GM = { open: false, armed: false };
const golfRound = () => !(typeof CLUBI !== 'undefined' && CLUBI.on) && !SI.on && !G.secret && !G.volc && !G.range && ['aim', 'flight', 'cart', 'chase', 'walk', 'wait', 'idle', 'paul', 'onl'].includes(G.state) && !$('hud').classList.contains('hidden');
const gmModalUp = () => G.drinksMenu || (typeof MIX !== 'undefined' && MIX.asking) || !$('card').classList.contains('hidden') || !$('premise').classList.contains('hidden');

const gmBtn = document.createElement('button'); gmBtn.id = 'golfMenuBtn'; gmBtn.type = 'button'; gmBtn.className = 'hidden';
gmBtn.setAttribute('aria-label', 'Menu'); gmBtn.setAttribute('aria-haspopup', 'dialog'); gmBtn.innerHTML = '<span aria-hidden="true">☰</span> Menu';
$('hud').appendChild(gmBtn);
const gmEl = document.createElement('div'); gmEl.id = 'golfMenu'; gmEl.className = 'overlay hidden'; gmEl.setAttribute('role', 'dialog'); gmEl.setAttribute('aria-modal', 'true'); gmEl.setAttribute('aria-label', 'Paused');
gmEl.innerHTML = '<div class="panel"><h2>Paused</h2><p class="sub" id="gmSub"></p>' +
  '<button class="go" id="gmResume" type="button">Resume <kbd>Esc</kbd></button>' +
  '<button class="go alt" id="gmRestart" type="button">Restart hole</button>' +
  '<button class="go alt" id="gmKick" type="button" hidden>Remove player</button>' +
  '<button class="go alt" id="gmQuit" type="button">Quit to title</button></div>';
document.body.appendChild(gmEl);

function golfMenuOpen() {
  if (GM.open || !golfRound()) return;
  GM.open = true; G.paused = true; GM.armed = false;
  for (const k in keys) keys[k] = false; joyReset(); drag = null; // nothing stays held while paused
  if (typeof bagOpen !== 'undefined' && bagOpen) bagToggle(false);
  $('gmSub').textContent = G.quick ? 'Quick round' : `Hole ${G.hole + 1} · ${G.strokes} stroke${G.strokes === 1 ? '' : 's'}${G.vsPaul ? ' · match vs Paul' : ''}`;
  gmEl.classList.remove('hidden'); $('gmQuit').textContent = G.online ? 'Leave match' : 'Quit to title'; $('gmRestart').hidden = !!G.online; $('gmKick').hidden = !(G.online && typeof ONL !== 'undefined' && ONL.role === 'host' && !!ONL.opp); // (an online match cannot be restarted or saved: leaving ends it)
  if (G.online) $('gmSub').textContent = `Online match · Hole ${G.hole + 1}`; $('gmResume').focus({ preventScroll: true });
}
function golfMenuClose() {
  if (!GM.open) return; GM.open = false; G.paused = false; GM.armed = false; gmEl.classList.add('hidden');
  for (const k in keys) keys[k] = false;
}
function golfCleanup() { // whatever the round had going on (encounter, flight, drink, cart) is dropped
  G.holed = false; G.pickUp = false; G.sim = null; G.enc = null; G.drinksMenu = false; G.pturn = false;
  try { hideDrinkMenu(); resetMix(); } catch (e) {}
  tracerKill(); chaseGuideHide(); dmgReset(); bubble.until = 0; PAUL.phase = ''; PAUL.pb.until = 0;
  $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden'); $('fade').style.opacity = 0; $('msg').style.opacity = 0; G.msgT = 0;
  cart.group.visible = false; cart.active = false; cart.v = 0; seatGirl(); G.fovOverride = 0;
}
function golfRestartHole() {
  golfMenuClose(); golfCleanup(); G.ballHidden = false; startHole();
}
function golfQuit() { // same tidy-up as the scorecard's Back to title; an unfinished full round stays saved so the title offers "Resume round"
  golfMenuClose(); golfCleanup(); $('meterWrap').classList.add('hidden'); backToTitle();
}
gmBtn.addEventListener('click', e => { e.stopPropagation(); golfMenuOpen(); });
$('gmKick').onclick = () => { golfMenuClose(); onlKick(); }; $('gmResume').onclick = golfMenuClose; $('gmRestart').onclick = golfRestartHole;
$('gmQuit').onclick = () => {
  const risky = G.strokes > 0 || G.quick || G.online; // one tap more if something would be lost / left half way
  if (risky && !GM.armed) { GM.armed = true; $('gmQuit').textContent = G.online ? 'Tap again to leave the match' : G.quick ? 'Tap again to quit (not saved)' : 'Tap again · round is saved'; return; }
  golfQuit();
};

/* ---- cancel a started swing: only while the needle is still in the power phase ---- */
const swingCancelable = () => G.state === 'aim' && G.meter.phase === 1 && !G.paused;
function swingCancel() {
  if (!swingCancelable()) return false;
  G.meter.phase = 0; G.meter.v = 0; sfx.meter(); showMsg('Swing cancelled', '', 1.1); return true;
}
$('tClub').addEventListener('pointerdown', () => { swingCancel(); }); // the CLUB button turns into CANCEL while the needle runs (the club cannot change then anyway)
renderer.domElement.addEventListener('contextmenu', e => { if (G.state === 'aim') { e.preventDefault(); swingCancel(); } });
addEventListener('pointerup', e => { if (e.pointerType === 'mouse' && e.button > 0) { drag = null; e.stopImmediatePropagation(); } }, true); // only the main button swings

addEventListener('keydown', e => {
  if (G.paused) { // paused: Esc resumes, every other key is the menu's (Tab / Enter / Space on a focused button) and never reaches the game
    if (e.code === 'Escape' && !e.repeat) golfMenuClose();
    e.stopImmediatePropagation(); return;
  }
  if (e.code !== 'Escape' || e.repeat) return;
  if (swingCancel()) { e.stopImmediatePropagation(); return; }
  if (golfRound() && G.state !== 'chase' && !gmModalUp() && !sheetOpen()) { e.stopImmediatePropagation(); e.preventDefault(); golfMenuOpen(); }
}, true);

/* ---- per frame (after the HUD): Menu button, the CANCEL label and the swing hint ---- */
{
  const baseHud = updateHud, club = $('tClub');
  updateHud = function (dt) {
    baseHud(dt);
    const show = golfRound() && !GM.open; gmBtn.classList.toggle('hidden', !show);
    if (show) { const r = $('tl').getBoundingClientRect(); gmBtn.style.top = Math.round(r.bottom + 8) + 'px'; } // just under the score card, whatever its height
    if (isTouch && bagOpen) $('drinkBtn').classList.add('hidden'); // the open bag panel has the room; the drink button waits
    const c = swingCancelable() && isTouch; club.classList.toggle('cancel', c);
    const t = c ? 'CANCEL' : 'CLUB'; if (club.textContent !== t) { club.textContent = t; club.setAttribute('aria-label', c ? 'Cancel the swing' : 'Change club'); }
    if (G.state === 'aim' && G.meter.phase === 1) { const h = $('meterHelp'); h.innerHTML = isTouch ? 'Tap SWING again to set POWER · CANCEL to redo' : 'Press again to set POWER · <kbd>Esc</kbd> or right-click to cancel'; }
  };
}
window.GOLFMENU = { open: golfMenuOpen, close: golfMenuClose, cancel: swingCancel };
