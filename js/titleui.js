'use strict';
// Title screen (#84): keeps the one-line "Round options" summary current. The option buttons themselves are handled in ui.js.
{
  const sum = () => {
    const t = c => { const b = document.querySelector(c + '.on'); return b ? b.textContent.trim() : ''; };
    $('optSummary').textContent = [t('.lenBtn'), t('.diffBtn'), t('.partnerBtn')].filter(Boolean).join(' · ');
  };
  document.querySelectorAll('.lenBtn, .diffBtn, .partnerBtn').forEach(b => b.addEventListener('click', () => setTimeout(sum, 0)));
  sum();
}
