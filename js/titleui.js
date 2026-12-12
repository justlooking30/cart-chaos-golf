'use strict';
// Title screen (#84, #177): keeps the Level summary and the big Play button current. The option buttons themselves are handled in ui.js (course, length) and paul.js (partner).
{
  const sum = () => {
    const t = c => { const b = document.querySelector(c + '.on'); return b ? b.textContent.trim() : ''; };
    $('optSummary').textContent = t('.diffBtn');
    syncLen();
  };
  // the partner is remembered (ccg-partner) like the level (ccg-diff) and the length (ccg-len)
  try { if (localStorage.getItem('ccg-partner') === 'paul') setPartner('paul'); } catch (e) {}
  document.querySelectorAll('.partnerBtn').forEach(b => b.addEventListener('click', () => { try { localStorage.setItem('ccg-partner', b.dataset.partner === 'paul' ? 'paul' : 'solo'); } catch (e) {} }));
  document.querySelectorAll('.lenBtn, .courseBtn, .diffBtn, .partnerBtn').forEach(b => b.addEventListener('click', () => setTimeout(sum, 0)));
  sum();
}
