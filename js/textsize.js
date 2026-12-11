'use strict';
// Text size setting (Normal / Large / Extra large): sets the --ts CSS variable that css/style.css and css/hudclean.css multiply their font sizes by.
const TEXT_SIZES = { normal: 1, large: 1.15, xl: 1.3 };
function setTextSize(key, save = true) {
  if (!Object.prototype.hasOwnProperty.call(TEXT_SIZES, key)) key = 'normal';
  document.documentElement.style.setProperty('--ts', TEXT_SIZES[key]); document.documentElement.dataset.textSize = key;
  document.querySelectorAll('.tsBtn').forEach(b => { const on = b.dataset.ts === key; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  if (typeof sheetMoreAll === 'function') requestAnimationFrame(sheetMoreAll); // the list grows with the text: refresh the "more below" fade
  if (save) { try { localStorage.setItem('ccg-textsize', key); } catch (e) {} }
}
{
  let k = 'normal'; try { k = localStorage.getItem('ccg-textsize') || 'normal'; } catch (e) {}
  document.querySelectorAll('.tsBtn').forEach(b => { b.onclick = () => setTextSize(b.dataset.ts); });
  setTextSize(k, false);
}
