// "Adult content" settings: alcohol & cigars on the drinks cart, and crashes (high-speed ejection plus damage and injuries). Both default to ON.
// Game mode: "chaos" (the full game) or "family" (Family / Classic golf: no run-over chase, no ejections or crash gags, no alcohol or cigars, a gentler Daisy).
// ADULT always holds the values in force right now. Chaos keeps its own saved choices (ADULT_PREF); Family has its own (ADULT_FAM, both Off to start), so going
// back and forth never loses either set.

const ADULT = { alcohol: true, crashes: true };
const ADULT_PREF = { alcohol: true, crashes: true }, ADULT_FAM = { alcohol: false, crashes: false };
const FAMILY = { on: false, chosen: false, unlocked: false }; // unlocked: the grown-up check was passed (stays until Settings closes)
const famOn = () => FAMILY.on;
try {
  ADULT_PREF.alcohol = localStorage.getItem('ccg-adult-alc') !== '0'; ADULT_PREF.crashes = localStorage.getItem('ccg-adult-crash') !== '0';
  ADULT_FAM.alcohol = localStorage.getItem('ccg-fam-alc') === '1'; ADULT_FAM.crashes = localStorage.getItem('ccg-fam-crash') === '1';
  const m = localStorage.getItem('ccg-mode'); FAMILY.on = m === 'family'; FAMILY.chosen = m === 'family' || m === 'chaos';
} catch (e) {}
function adultSync() { const src = FAMILY.on ? ADULT_FAM : ADULT_PREF; ADULT.alcohol = src.alcohol; ADULT.crashes = src.crashes; }
adultSync();

// pushes the settings into the places that care. Called when a toggle changes, and once the damage UI exists (damage.js builds it lazily).
function adultApply() {
  if (!ADULT.crashes && typeof DMG !== 'undefined' && DMG.on) { DMG.on = false; if (typeof dmgReset === 'function') dmgReset(); } // damage mode is forced off (the stored preference stays, for when crashes are back on)
  if (ADULT.crashes && typeof DMG !== 'undefined' && !DMG.on) { try { DMG.on = localStorage.getItem('ccg-damage') === '1'; } catch (e) {} if (DMG.on && typeof dmgReset === 'function') dmgReset(); }
  const dt = document.getElementById('dmgToggle');
  if (dt) { dt.disabled = !ADULT.crashes; dt.title = ADULT.crashes ? '' : 'Turn Crashes back on in Settings to use this'; dt.style.opacity = ADULT.crashes ? '' : '.45'; if (typeof DMG !== 'undefined') { dt.textContent = 'Damage & injuries: ' + (DMG.on ? 'On' : 'Off'); dt.classList.toggle('dmgOn', DMG.on); dt.setAttribute('aria-checked', DMG.on); } }
  for (const [id, on] of [['alcBtn', ADULT.alcohol], ['crashBtn', ADULT.crashes]]) { const b = document.getElementById(id); if (b) { b.textContent = on ? 'On' : 'Off'; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.classList.toggle('locked', locked()); } }
  document.querySelectorAll('.modeBtn').forEach(b => { const on = (b.dataset.mode === 'family') === FAMILY.on; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); b.classList.toggle('locked', locked() && b.dataset.mode === 'chaos'); });
  const gate = document.getElementById('parentGate'); if (gate) { gate.hidden = !FAMILY.on; gate.classList.toggle('open', FAMILY.unlocked); const h = document.getElementById('parentHold'); if (h) { h.textContent = FAMILY.unlocked ? 'Unlocked for now ✓' : 'Grown-up check: hold for 3 seconds'; h.classList.toggle('open', FAMILY.unlocked); } }
}
const locked = () => FAMILY.on && !FAMILY.unlocked; // Family mode: the adult toggles and the way back to Full chaos wait for the grown-up check
function gateHint(on) { const h = document.getElementById('gateHint'); if (h) h.textContent = on ? 'Ask a grown-up: hold the check button below for 3 seconds first.' : ''; }
function adultSet(key, on) {
  if (locked()) { gateHint(true); return; }
  (FAMILY.on ? ADULT_FAM : ADULT_PREF)[key] = on; adultSync();
  try { localStorage.setItem(key === 'alcohol' ? (FAMILY.on ? 'ccg-fam-alc' : 'ccg-adult-alc') : (FAMILY.on ? 'ccg-fam-crash' : 'ccg-adult-crash'), on ? '1' : '0'); } catch (e) {} // full key names, so the privacy-list test can see them
  adultApply();
}
/* Mode switch. Going to Family is free; coming back to Full chaos needs the grown-up check (the hold button, 3 seconds). */
function setMode(mode, force) {
  const fam = mode === 'family';
  if (!fam && FAMILY.on && locked() && !force) { gateHint(true); return false; }
  FAMILY.on = fam; FAMILY.chosen = true; if (fam) FAMILY.unlocked = false; else gateHint(false);
  try { localStorage.setItem('ccg-mode', fam ? 'family' : 'chaos'); } catch (e) {}
  adultSync(); adultApply(); if (typeof famApply === 'function') famApply();
  return true;
}
function parentLock() { FAMILY.unlocked = false; gateHint(false); adultApply(); }
document.querySelectorAll('.modeBtn').forEach(b => b.onclick = () => setMode(b.dataset.mode));
/* The hold button: 3 seconds of pointer (or Space / Enter) held down unlocks; letting go early resets it. */
{
  const hold = document.getElementById('parentHold'), HOLD_MS = 3000; let t0 = 0, raf = 0, timer = 0;
  const done = at => t0 && (at || performance.now()) - t0 >= HOLD_MS - 20; // measured against the clock too: a slow device can run the timer late, and a long hold must still count
  const stop = at => { const ok = done(at); t0 = 0; clearTimeout(timer); cancelAnimationFrame(raf); hold.style.setProperty('--hold', 0); hold.classList.remove('holding'); if (ok) { FAMILY.unlocked = true; gateHint(false); adultApply(); } };
  const bar = () => { if (!t0) return; hold.style.setProperty('--hold', Math.min(1, (performance.now() - t0) / HOLD_MS)); if (done()) stop(); else raf = requestAnimationFrame(bar); };
  const start = at => { if (t0 || FAMILY.unlocked) return; t0 = at || performance.now(); hold.classList.add('holding'); bar(); timer = setTimeout(() => { if (done()) stop(); }, HOLD_MS); };
  hold.addEventListener('pointerdown', e => { e.preventDefault(); start(e.timeStamp); });
  hold.addEventListener('pointerup', e => stop(e.timeStamp)); // the release is judged by when it happened, not when a busy page got to it
  ['pointerleave', 'pointercancel', 'blur'].forEach(ev => hold.addEventListener(ev, () => { t0 = 0; stop(); })); // leaving or losing focus cancels; only a release after the full time unlocks
  hold.addEventListener('keydown', e => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) { e.preventDefault(); e.stopPropagation(); start(e.timeStamp); } });
  hold.addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'Enter') stop(e.timeStamp); });
  hold.addEventListener('contextmenu', e => e.preventDefault());
}
document.getElementById('alcBtn').onclick = () => adultSet('alcohol', !ADULT.alcohol);
document.getElementById('crashBtn').onclick = () => adultSet('crashes', !ADULT.crashes);
adultApply();

// the drink menu: five items that always fit on a phone, so no scrolling
{
  const st = document.createElement('style'); st.id = 'menuStyle';
  st.textContent = `#drinkMenu .panel .sub small { display: block; opacity: .75; margin-top: 2px; }
#drinkMenu .drinkList { grid-template-columns: 1fr; margin: 8px 0; gap: 6px; }
body #drinkMenu .drinkList button { min-height: 52px; padding: 8px 12px; }
@media (max-height: 560px) {
  body #drinkMenu .drinkList, body.touch #drinkMenu .drinkList { grid-template-columns: 1fr 1fr; overflow: visible; flex: none; }
  body #drinkMenu .drinkList button:last-child, body.touch #drinkMenu .drinkList button:last-child { grid-column: 1 / -1; }
  body #drinkMenu .drinkList button, body.touch #drinkMenu .drinkList button { min-height: 44px; padding: 5px 12px; }
  body #drinkMenu .drinkList .eff, body.touch #drinkMenu .drinkList .eff { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  body #drinkMenu .panel .sub, body.touch #drinkMenu .panel .sub { margin: 0; }
  body #drinkMenu h2, body.touch #drinkMenu h2 { margin: 0 0 2px; }
  body #drinkMenu #drinkCancel, body.touch #drinkMenu #drinkCancel { padding-top: 8px; padding-bottom: 8px; margin-top: 2px; }
}
@media (max-height: 560px) and (max-width: 520px) { body #drinkMenu .drinkList, body.touch #drinkMenu .drinkList { grid-template-columns: 1fr; } }
.adultBox { margin: 10px 0 2px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 12px; background: rgba(255,255,255,.04); }
.adultBox > b { font-family: var(--display); display: block; margin-bottom: 2px; }
.adultBox .voiceRow { margin: 4px 0; }`;
  document.head.appendChild(st);
}
