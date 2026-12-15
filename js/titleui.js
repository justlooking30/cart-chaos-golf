'use strict';
// Title screen (#84, #177): keeps the Level summary and the big Play button current. The option buttons themselves are handled in ui.js (round) and paul.js (partner).
{
  const sum = () => {
    syncLen();
  };
  // the partner is remembered (ccg-partner) like the level (ccg-diff) and the length (ccg-len)
  try { if (localStorage.getItem('ccg-partner') === 'paul') setPartner('paul'); } catch (e) {}
  document.querySelectorAll('.partnerBtn').forEach(b => b.addEventListener('click', () => { try { localStorage.setItem('ccg-partner', b.dataset.partner === 'paul' ? 'paul' : 'solo'); } catch (e) {} }));
  document.querySelectorAll('.lenBtn, .diffBtn, .partnerBtn').forEach(b => b.addEventListener('click', () => setTimeout(sum, 0)));
  sum();
}

// Round options: a button under Play opens (and closes) the Round, Partner and Level choices
{
  const btn = $('optBtn'), box = $('tOptions');
  const setOpen = on => { box.hidden = !on; btn.setAttribute('aria-expanded', on); const i = btn.querySelector('i'); if (i) i.textContent = on ? '▴' : '▾'; };
  btn.onclick = () => setOpen(box.hidden);
}
// More ways to play: choosing a mode closes the sheet behind it
document.querySelectorAll('#moreList button').forEach(b => b.addEventListener('click', () => setTimeout(() => $('moreSheet').classList.add('hidden'), 0)));
