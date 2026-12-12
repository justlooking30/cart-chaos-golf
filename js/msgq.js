/* Shared message layer (#165). Loaded last, so it wraps the callers that already exist: no message wording changes and no caller edits.
   Every on-screen message belongs to a kind with a priority. Two rules keep the screen readable:
   1. Critical and ordinary banners (showMsg: penalties, hole results, "Too late!", chase and steal lines, ...) and speech lines (say()) are never delayed.
      Low-priority toasts (goal unlocked, achievements, "New best") wait in a queue until the screen is calm: not mid-swing, not in flight, not in an
      encounter or chase, no speech line and no banner showing, no boosting or fishing. They show one at a time, never twice, and never get lost.
   2. A solver runs a few times a second and after every message call. Visible message boxes are ranked (priority table below); a lower-ranked box that
      would overlap a higher-ranked one, or a touch control, is held back (invisible, not removed) until the way is clear, then returns. So the same slot
      never shows two messages at once. Speech bubbles stay tied to their speaker: they are only ever held, never moved.
   Test hook: window.MQ (MQ.log, MQ.pending(), MQ.calm()). */
const MQ = (() => {
  // priority (higher wins a clash): banners 90, speech 70, tips 50, toasts 30
  const ELS = [['#msg', 90, 'banner'], ['#hcNote', 90, 'banner'], ['#bubble', 70, 'speech'], ['#pbubble', 70, 'speech'], ['#ciBubble', 70, 'speech'], ['#ciLaunch', 60, 'tip'], ['#gdBubble', 70, 'speech'], ['#guideTip', 55, 'tip'], ['#swingTut', 50, 'tip'], ['#fishCoach', 50, 'tip'],
    ['#flyHint', 45, 'tip'], ['#hcHint', 40, 'tip'], ['#chToast', 30, 'toast'], ['#progToast', 30, 'toast']];
  const CTL = ['#touch .tbtn', '#joyBase']; // never held; messages give way to them
  const Q = [], M = { HOLE_SECS: 2, holeAt: -99, log: [], queue: Q, lastShown: {}, active: null }, now = () => performance.now() / 1000;
  const shown = el => { for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || n.hidden || n.classList.contains('hidden') || (n !== el && +cs.opacity < .05) || (n === el && !el.dataset.mqHold && +cs.opacity < .05)) return false; } return true; };
  const box = el => { const r = el.getBoundingClientRect(); return r.width < 2 || r.height < 2 ? null : r; };
  const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const named = (sel, pr) => [...document.querySelectorAll(sel)].map(e => ({ e, pr })).filter(o => o.e.dataset.mqHold ? true : shown(o.e));
  function live(pr) { // true when a visible, not held box of at least this rank exists
    for (const [s, p] of ELS) if (p >= pr) for (const e of document.querySelectorAll(s)) if (!e.dataset.mqHold && shown(e) && box(e)) return true; return false;
  }
  function solve() {
    const obs = []; for (const s of CTL) for (const e of document.querySelectorAll(s)) if (shown(e)) { const r = box(e); if (r) obs.push(r); }
    const els = []; for (const [s, p, k] of ELS) for (const o of named(s, p)) els.push({ ...o, k });
    els.sort((a, b) => b.pr - a.pr); const ok = [...obs];
    for (const o of els) {
      const r = box(o.e); if (!r) continue; // a banner (90) is never held; anything lower gives way to a higher box or a touch control it overlaps
      if (o.pr < 90 && ok.some(q => hit(r, q))) { if (!o.e.dataset.mqHold) { o.e.dataset.mqHold = '1'; M.log.push({ t: now(), act: 'hold', id: o.e.id }); } }
      else { if (o.e.dataset.mqHold) { delete o.e.dataset.mqHold; M.log.push({ t: now(), act: 'release', id: o.e.id }); } ok.push(r); }
    }
  }
  const bub = () => (typeof bubble !== 'undefined' && bubble.until > now()) || (typeof PAUL !== 'undefined' && PAUL.pb && PAUL.pb.until > now());
  M.calm = () => { try {
    if (!['aim', 'drive', 'title', 'card', 'idle', 'wait', 'club', 'clubwait'].includes(G.state)) return false; // not in flight, an encounter or a chase
    if (G.meter && G.meter.phase > 0) return false; // not mid-swing
    if (bub() || live(70)) return false; // no speech line or banner on screen
    const fh = document.getElementById('flyHint'); if (fh && !fh.dataset.mqHold && shown(fh)) return false; // the short flight hint finishes first (the other tips are persistent: the solver keeps clear of them)
    if (G.state === 'drive') { if ((DRV.air || 0) > .15 || DRV.eject || (typeof FL !== 'undefined' && FL.on) || (CH.nitroOn > 0) || (DRV.boostVis > 0) || (DRV.fish && DRV.fish.phase !== 'idle') || CH.hold || CH.panelOpen || G.drinksMenu) return false; }
    return true; } catch (e) { return true; } };
  M.holeBanner = () => { const m = document.getElementById('msg'); return !!m && /^Hole \d+: /.test(m.textContent) && shown(m) && G.msgT > 0; }; // the hole-name banner is up (the guided hole's prompt waits for it to fade)
  M.pending = () => Q.length + (M.active ? 1 : 0) + (typeof HC !== 'undefined' && HC.queue ? HC.queue.length + (HC.toastUntil ? 1 : 0) : 0);
  M.toast = (key, run, dur = 4) => { // low-priority: queue, never twice in a row, one at a time
    if (Q.some(q => q.key === key) || (M.active && M.active.key === key) || now() - (M.lastShown[key] || -99) < 8) { M.log.push({ t: now(), act: 'dup', key }); return; }
    Q.push({ key, run, dur, t: now() }); M.log.push({ t: now(), act: 'queue', key });
  };
  function pump() {
    if (M.active && now() < M.active.end) return; M.active = null;
    if (!Q.length) return;
    const q = Q[0], waited = now() - q.t;
    if (!(M.calm() || (waited > 40 && !live(70)))) return; // calm, or after 40 s the first moment no banner or speech is up
    Q.shift(); M.active = { key: q.key, end: now() + q.dur }; M.lastShown[q.key] = now(); M.log.push({ t: now(), act: 'show', key: q.key }); try { q.run(); } catch (e) { console.error('msgq', e); }
    setTimeout(solve, 0);
  }
  // the wrapped callers
  const low = text => /^New best\b/.test(String(text).replace(/<[^>]*>/g, ''));
  if (typeof showMsg === 'function') { const base = showMsg; showMsg = function (text, sub = '', secs) {
    if (low(text)) { M.toast('msg:' + text, () => base(text, sub, secs), secs || 2.6); return; }
    if (/^Hole \d+: /.test(String(text))) { secs = Math.min(secs || 2, M.HOLE_SECS); M.holeAt = now(); } // the hole-name banner covers the aim line and the flag: it is up for about 2 s on every hole (#178)
    base(text, sub, secs); solve(); }; }
  if (typeof say === 'function') { const base = say; say = function () { base.apply(this, arguments); solve(); }; }
  if (typeof progToast === 'function') { const base = progToast; progToast = function (title, sub) { M.toast('prog:' + title, () => base(title, sub), 3.8); }; }
  if (typeof chToast === 'function') { const base = chToast; // in Free Drive the HUD's own toast queue (hudclean.js) already queues, de-duplicates and waits for fishing / air / boost: it stays the queue, and only its release is gated by calm() below
    chToast = function (title, sub) { if (G.state === 'drive' && typeof HC !== 'undefined') base(title, sub); else M.toast('ch:' + title, () => base(title, sub), 3.2); }; }
  if (typeof chToastTick === 'function' && typeof HC !== 'undefined') { const base = chToastTick; chToastTick = function (dt) { if (HC.queue.length && !HC.toastUntil && !M.calm()) return; base(dt); }; }
  const st = document.createElement('style'); st.textContent = '[data-mq-hold]{visibility:hidden !important;pointer-events:none !important}'; document.head.appendChild(st);
  setInterval(() => { try { pump(); } catch (e) {} }, 100);
  (function loop() { try { solve(); } catch (e) {} requestAnimationFrame(loop); })(); // every frame: a bubble follows its speaker, so a clash can appear between two ticks
  return M;
})();
