'use strict';
// "Adult content" settings: alcohol & cigars on the drinks cart, and crashes (high-speed ejection plus damage and injuries). Both default to ON.

const ADULT = { alcohol: true, crashes: true };
try { ADULT.alcohol = localStorage.getItem('ccg-adult-alc') !== '0'; ADULT.crashes = localStorage.getItem('ccg-adult-crash') !== '0'; } catch (e) {}

// pushes the settings into the places that care. Called when a toggle changes, and once the damage UI exists (damage.js builds it lazily).
function adultApply() {
  if (!ADULT.crashes && typeof DMG !== 'undefined' && DMG.on) { DMG.on = false; if (typeof dmgReset === 'function') dmgReset(); } // damage mode is forced off (the stored preference stays, for when crashes are back on)
  if (ADULT.crashes && typeof DMG !== 'undefined' && !DMG.on) { try { DMG.on = localStorage.getItem('ccg-damage') === '1'; } catch (e) {} if (DMG.on && typeof dmgReset === 'function') dmgReset(); }
  const dt = document.getElementById('dmgToggle');
  if (dt) { dt.disabled = !ADULT.crashes; dt.title = ADULT.crashes ? '' : 'Turn Crashes back on in Settings to use this'; dt.style.opacity = ADULT.crashes ? '' : '.45'; if (typeof DMG !== 'undefined') { dt.textContent = 'Damage & injuries: ' + (DMG.on ? 'On' : 'Off'); dt.classList.toggle('dmgOn', DMG.on); dt.setAttribute('aria-checked', DMG.on); } }
  for (const [id, on] of [['alcBtn', ADULT.alcohol], ['crashBtn', ADULT.crashes]]) { const b = document.getElementById(id); if (b) { b.textContent = on ? 'On' : 'Off'; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); } }
}
function adultSet(key, on) {
  ADULT[key] = on; try { localStorage.setItem(key === 'alcohol' ? 'ccg-adult-alc' : 'ccg-adult-crash', on ? '1' : '0'); } catch (e) {}
  adultApply();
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
