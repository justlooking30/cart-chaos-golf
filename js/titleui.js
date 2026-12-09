'use strict';
// Title screen (#84): keeps the one-line "Round options" summary current. The option buttons themselves are handled in ui.js.
{
  const sum = () => {
    const t = c => { const b = document.querySelector(c + '.on'); return b ? b.textContent.trim() : ''; };
    $('optSummary').textContent = [t('.lenBtn'), t('.courseBtn'), t('.diffBtn'), t('.partnerBtn')].filter(Boolean).join(' · ');
  };
  document.querySelectorAll('.lenBtn, .courseBtn, .diffBtn, .partnerBtn').forEach(b => b.addEventListener('click', () => setTimeout(sum, 0)));
  sum();
}
