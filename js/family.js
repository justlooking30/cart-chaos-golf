'use strict';
// Family / Classic golf: swaps Daisy's lines, text and outfit when the game mode changes (the mode itself lives in js/adult.js; the flags it flips are ADULT.*, famOn()).
// What Family mode turns off elsewhere: the bad-shot chase (golf.js ballStop, paul.js paulBallStop), ejections and crash gags (ADULT.crashes), alcohol and cigars (ADULT.alcohol).

const FAM_KEEP = new WeakMap(); // object -> { key: its Full chaos value }: kept per object, since several objects share keys like 'desc' and 'line'
function famSwap(obj, key, famVal) { let k = FAM_KEEP.get(obj); if (!k) FAM_KEEP.set(obj, k = {}); if (!(key in k)) k[key] = obj[key]; obj[key] = k[key]; if (famOn() && famVal !== undefined) obj[key] = famVal; }
// Family mode has no bar: the running total of what she has served is the "Snack tab"
const tabName = lower => famOn() ? (lower ? 'your snack tab' : 'Snack tab') : (lower ? 'your tab' : 'Bar tab');
function famApply() {
  { const a = $('tabLbl'), b = $('menuTab'); if (a) a.textContent = tabName(); if (b) b.textContent = tabName(true); }
  document.body.classList.toggle('family', famOn());
  for (const k of Object.keys(FAMILY_LINES)) famSwap(LINES, k, FAMILY_LINES[k]);
  famSwap(FOOTLONG, 'desc', FAMILY_FOOTLONG.desc); famSwap(FOOTLONG, 'line', FAMILY_FOOTLONG.line);
  famSwap(MIX_LINES, 'greet', FAMILY_MIX.greet);
  const sp = DRINK_POOL.find(d => d.name === 'Sports drink'); if (sp) { famSwap(sp, 'desc', FAMILY_SPORTS); famSwap(sp, 'line', 'Sports drink! Cold and fruity.'); }
  const vt = DRINK_POOL.find(d => d.name === 'Virgin Transfusion' || d.name === FAMILY_VIRGIN.name); if (vt) { famSwap(vt, 'name', FAMILY_VIRGIN.name); famSwap(vt, 'desc', FAMILY_VIRGIN.desc); famSwap(vt, 'line', FAMILY_VIRGIN.line); }
  const pt = $('premiseText'); if (pt) pt.textContent = pt.dataset[famOn() ? 'family' : 'chaos'];
  const hf = $('helpFam'); if (hf) hf.hidden = !famOn();
  if (famOn() && typeof ensureFamilyModel === 'function') ensureFamilyModel();
  else if (!famOn() && typeof ensureDaisyModel === 'function') ensureDaisyModel(); // Family loads her everyday outfit last: make sure it is on its way when Classic is picked
  if (typeof daisyOutfit === 'function') daisyOutfit();
}
// The drink menu's "goes on your tab" wording is fixed up after every showDrinkMenu (whichever code path built the text), so it can never lag behind the mode
{
  const show = showDrinkMenu;
  showDrinkMenu = function () {
    show(); const sub = document.querySelector('#drinkMenu .sub'); if (!sub) return;
    const w = document.createTreeWalker(sub, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeValue = n.nodeValue.replace(/your (snack )?tab/, tabName(true));
  };
}
// first launch: nothing stored yet, so ask before the first game
{
  const pick = m => { setMode(m, true); $('modePick').classList.add('hidden'); try { const b = $('quickBtn'); if (b && b.focus) b.focus({ preventScroll: true }); } catch (e) {} };
  $('pickChaos').onclick = () => pick('chaos'); $('pickFamily').onclick = () => pick('family');
  // red team: until a mode is chosen the game defaults to Classic content, so nothing behind the choice may start (Space / Enter used to start a Classic round under the dialog, and Tab could reach the buttons behind it)
  const pickOpen = () => !$('modePick').classList.contains('hidden');
  const pickLock = () => { for (const c of $('title').children) if (c.id !== 'modePick') { if (pickOpen()) c.setAttribute('inert', ''); else c.removeAttribute('inert'); } };
  addEventListener('keydown', e => {
    if (!pickOpen() || e.target && e.target.closest && e.target.closest('#modePick')) return;
    e.preventDefault(); e.stopImmediatePropagation(); try { $('pickFamily').focus({ preventScroll: true }); } catch (x) {} // the safe choice takes the focus: Enter then picks Family, never Classic by accident
  }, true);
  new MutationObserver(pickLock).observe($('modePick'), { attributes: true, attributeFilter: ['class'] });
  const showPick = () => { if (FAMILY.chosen) $('modePick').classList.add('hidden'); else $('modePick').classList.remove('hidden'); pickLock(); };
  showPick();
}
famApply();
