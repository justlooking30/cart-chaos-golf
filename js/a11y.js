'use strict';
// Accessibility helpers (#140): dialogs take focus when they open and give it back when they close, Tab stays inside an open dialog,
// the scorecard gets its heading as a name, and pinch zoom is allowed while a title sheet is open (never during play).
{
  const DLG = '#modePick, #settingsSheet, #helpSheet, #aboutSheet, #moreSheet, #ttSheet, #lbSheet, #premise, #card, #drinkMenu, #cigarAsk, #golfMenu, #progSheet';
  const FOCUSABLE = 'button:not([disabled]):not([hidden]), a[href], summary, select:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';
  const shown = el => !!el && !el.hidden && !el.classList.contains('hidden') && el.getClientRects().length > 0;
  const inDlg = el => !!(el && el.closest && el.closest(DLG));
  let trigger = null; const openers = new Map();
  addEventListener('click', e => { const b = e.target && e.target.closest && e.target.closest('button, a, summary'); if (b && !inDlg(b)) trigger = b; }, true);
  addEventListener('keydown', e => { if (e.code === 'Enter' || e.code === 'Space') { const a = document.activeElement; if (a && !inDlg(a)) trigger = a; } }, true);
  const vp = document.querySelector('meta[name=viewport]'), VP_LOCK = vp && vp.content;
  const zoomOK = on => { if (vp && VP_LOCK) vp.content = on ? VP_LOCK.replace('maximum-scale=1', 'maximum-scale=4').replace('user-scalable=no', 'user-scalable=yes') : VP_LOCK; };
  const sheetUp = () => !!document.querySelector('#title .sheet:not(.hidden)');
  const onOpen = d => {
    openers.set(d.id, trigger && trigger.isConnected ? trigger : null);
    if (d.id === 'card') { const h = d.querySelector('h2'); if (h) d.setAttribute('aria-label', h.textContent.trim()); }
    if (!d.contains(document.activeElement)) { const f = d.querySelector(FOCUSABLE); if (f) f.focus({ preventScroll: true }); }
    if (d.classList.contains('sheet')) zoomOK(true);
  };
  const onClose = d => {
    const o = openers.get(d.id); openers.delete(d.id);
    if (d.classList.contains('sheet') && !sheetUp()) zoomOK(false);
    const a = document.activeElement;
    if ((!a || a === document.body || d.contains(a)) && o && o.isConnected && shown(o)) o.focus({ preventScroll: true });
  };
  const state = new WeakMap();
  const mo = new MutationObserver(list => { for (const m of list) { const d = m.target, up = shown(d); if (state.get(d) === up) continue; state.set(d, up); (up ? onOpen : onClose)(d); } });
  // js/golfmenu.js builds #golfMenu when it runs (it may load after this file), so attach again once every script has run
  const watch = () => document.querySelectorAll(DLG).forEach(d => { if (state.has(d)) return; state.set(d, shown(d)); mo.observe(d, { attributes: true, attributeFilter: ['class', 'hidden'] }); });
  watch(); addEventListener('load', watch);
  // Tab / Shift+Tab wrap inside the dialog that is open
  addEventListener('keydown', e => {
    if (e.code !== 'Tab') return;
    const d = [...document.querySelectorAll(DLG)].reverse().find(shown); if (!d) return;
    const f = [...d.querySelectorAll(FOCUSABLE)].filter(x => x.getClientRects().length); if (!f.length) return;
    const a = document.activeElement;
    if (!d.contains(a)) { e.preventDefault(); f[0].focus(); }
    else if (e.shiftKey && a === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }, true);
}

// Portrait phones: the swing meter docks under the corner cards, whose height varies (text size, wind / break lines, Bag and Menu buttons, putting gardens),
// so the meter moves down whenever those cards would reach it. It never moves up from where the stylesheet put it.
{
  const mw = document.getElementById('meterWrap'), portrait = matchMedia('(orientation: portrait) and (max-width: 520px)');
  const fit = () => {
    if (!mw) return;
    mw.style.removeProperty('top');
    if (!document.body.classList.contains('touch') || !portrait.matches || mw.getBoundingClientRect().top > innerHeight / 2 || document.body.classList.contains('ranging') || document.body.classList.contains('driving') || !mw.getClientRects().length) return;
    let need = 0; for (const id of ['tl', 'tr', 'bagBtn', 'golfMenuBtn']) { const e = document.getElementById(id); if (e && e.getClientRects().length) need = Math.max(need, e.getBoundingClientRect().bottom); }
    if (need + 8 > mw.getBoundingClientRect().top) mw.style.setProperty('top', Math.ceil(need + 8) + 'px');
  };
  setInterval(fit, 400); addEventListener('resize', fit);
}

// The Stats sheet redraws its whole panel on every tab press, which drops keyboard focus: put it back on the active tab
{
  const ps = document.getElementById('progSheet'), pan = ps && ps.querySelector('.panel');
  if (pan) new MutationObserver(() => { if (ps.classList.contains('hidden')) return; const a = document.activeElement; if (a && a !== document.body && ps.contains(a)) return;
    const b = pan.querySelector('.progTabs button.on') || pan.querySelector('button'); if (b) b.focus({ preventScroll: true }); }).observe(pan, { childList: true });
}
