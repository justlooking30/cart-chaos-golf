'use strict';
// HUD cleanup for Free Drive and Time Trial (touch and desktop): keep the road and horizon clear.
// Loaded after challenges.js and before main.js. Self-contained and additive: it re-arranges the existing HUD nodes, wraps a few global
// functions (see "Hooks" in the commit), and puts its rules in css/hudclean.css. Nothing here runs outside state 'drive' except the Settings row.
//
// Hooks (globals reassigned here; each calls the original): say, showMsg, openDrinks, showDrinkMenu, chToast, chToastTick, chHoldActive, chTick,
// chRefreshQuick, chEjectEnd, chPanelRender, chPanelOpen, navMap (stubbed: the mini-map is gone).
// Test hook: window.HC (HC.reset() forgets shown toasts / first-time hints).

const HC = { quiet: false, seen: 0, queue: [], shown: new Set(), toastUntil: 0, act: 0, refMph: 0, jumps: 0, prevState: '', replayUntil: 0, noteUntil: 0, hintUntil: 0, legendUntil: 0, legendOn: false, askSaid: false, lastNon: 0, tab: 'goals', prevAir: false, prevNitroOn: false, firstDrive: false };
const hcLS = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};
const hcNow = () => performance.now() / 1000;
const hcMph = () => Math.abs(cart.v) * 2.045;
HC.quiet = hcLS.get('ccg-quiet') === '1';
HC.reset = () => { HC.shown.clear(); HC.queue.length = 0; HC.toastUntil = 0; HC.lastNon = 0; hcLS.set('ccg-hc-hint1', ''); hcLS.set('ccg-hc-keys1', ''); };

/* ---------------- DOM: move existing nodes into a few tidy containers ---------------- */
const hcMk = (tag, id, cls) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; return e; };
{
  const hud = $('hud');
  const TL = hcMk('div', 'hcTL'), SLOT = hcMk('div', 'hcSlot'), BAR = hcMk('div', 'hcBar'), NOTE = hcMk('div', 'hcNote'), HINT = hcMk('div', 'hcHint'), LEG = hcMk('div', 'hcLegend');
  NOTE.setAttribute('role', 'status'); NOTE.setAttribute('aria-live', 'polite'); HINT.textContent = 'Stick = drive · BOOST = go faster';
  LEG.innerHTML = '<kbd>W</kbd><kbd>S</kbd> drive · <kbd>A</kbd><kbd>D</kbd> steer · <kbd>Shift</kbd> boost · <kbd>C</kbd> camera · <kbd>F</kbd> fish (in a boat) · <kbd>N</kbd> nitro · <kbd>H</kbd> horn · <kbd>K</kbd> radio · <kbd>G</kbd> goals · <kbd>O</kbd> drink (when stopped) · <kbd>Esc</kbd> exit';
  hud.append(TL, BAR, NOTE, HINT, LEG); // attach first so getElementById still finds the nodes we move
  const dh = $('driveHud'), more = $('dMore'), btns = dh.querySelector('.dBtns');
  // speed strip, time-trial text and the toast / bubble slot share one column at the top left
  TL.append(dh, chEl('chTT'), chEl('chHint'), SLOT); SLOT.append(chEl('chToast'), $('bubble'));
  // one Menu button: Camera, Passenger, Goals (already added by challenges.js), Radio, Horn, Exit
  more.innerHTML = '☰ Menu<i class="hcDot"></i>'; more.setAttribute('aria-label', 'Menu'); more.title = 'Menu';
  const goals = $('dChal'); if (goals) { goals.innerHTML = '🏆 Goals<i class="hcDot"></i>'; }
  $('dCam').textContent = '📷 Camera'; $('dMenu').textContent = '⏏ Exit to title';
  const radio = chEl('chBtnRadio'), horn = chEl('chBtnHorn'); btns.insertBefore(radio, $('dMenu')); btns.insertBefore(horn, $('dMenu'));
  BAR.append(more, btns, chEl('chBtnReplay'));
  // nitro: the old button becomes a thin bar under the mph (its tap target stays 44 px tall)
  const nit = chEl('chBtnNitro'); nit.innerHTML = '<span class="hcIc">⚡</span><span class="hcTrack"><i class="fill"></i></span>'; nit.setAttribute('aria-label', 'Nitro burst'); dh.querySelector('.dRow').after(nit);
  const boost = $('dBoost'); dh.querySelector('.dRow').after(boost); // the BOOST tag shows only while boosting (desktop and phone)
  // desktop: key legend for 10 s on the first Free Drive, then behind a "?" button
  const q = hcMk('button', 'hcLegendBtn'); q.type = 'button'; q.textContent = '?'; q.setAttribute('aria-label', 'Show controls'); q.title = 'Controls'; dh.append(q);
  q.onclick = e => { e.stopPropagation(); HC.legendOn = !HC.legendOn; HC.legendUntil = 0; LEG.classList.toggle('on', HC.legendOn); };
  // Menu popover open / close (replaces the older dots popover in ui.js)
  more.onclick = e => { e.stopPropagation(); BAR.classList.toggle('open'); };
  btns.addEventListener('click', e => { if (e.target.closest('button')) BAR.classList.remove('open'); });
  addEventListener('pointerdown', e => { if (BAR.classList.contains('open') && !BAR.contains(e.target)) BAR.classList.remove('open'); }, true);
  // Settings: Quiet Daisy
  const row = hcMk('div', null, 'voiceRow'); row.innerHTML = '<span>Quiet Daisy (fewer lines while driving)</span> <button type="button" id="quietBtn" role="switch" aria-checked="false">Off</button>';
  $('setSound').append(row); // inside the Sound section of the scrolling list (it used to sit outside the list, above Done)
  const qb = $('quietBtn'), syncQ = () => { qb.textContent = HC.quiet ? 'On' : 'Off'; qb.classList.toggle('on', HC.quiet); qb.setAttribute('aria-checked', HC.quiet); };
  qb.onclick = () => { HC.quiet = !HC.quiet; hcLS.set('ccg-quiet', HC.quiet ? '1' : '0'); syncQ(); }; syncQ();
  // unseen unlocks: a red dot on Menu (and on Goals inside it) until the Goals panel is opened
  const n0 = CHAL.filter(c => chDone(c.id)).length, s = hcLS.get('ccg-hc-seen'); HC.seen = s === null ? n0 : +s || 0; if (s === null) hcLS.set('ccg-hc-seen', String(n0));
}
const hcDone = () => CHAL.filter(c => chDone(c.id)).length;

/* ---------------- Short messages: one small line near the bottom ---------------- */
function hcNote(text, sub, secs) {
  const el = $('hcNote'); let line = String(text || '').replace(/<[^>]*>/g, '');
  if (/^EJECTED/i.test(line)) line = '💥 Ejected' + (sub ? ' · ' + String(sub).split(' · ')[0] : '');
  else if (sub && (line + ' · ' + sub).length <= 52) line += ' · ' + sub;
  $('hcHint').classList.remove('on'); HC.hintUntil = 0; // the banner and the first-drive hint share the bottom: the banner wins
  el.textContent = line; el.classList.toggle('on', !!line); HC.noteUntil = hcNow() + Math.min(secs || 2.2, 2.4);
}
{
  const base = showMsg;
  showMsg = function (text, sub = '', secs) {
    if (G.state !== 'drive') return base(text, sub, secs);
    if (text === 'Free Drive') return; // the one-line first-drive hint replaces this intro
    base(text, sub, secs); // keeps ui.js's phone wording for the sub line, then moves it out of the centre
    const m = $('msg'), t = m.firstChild ? m.firstChild.textContent : '', s = m.querySelector('small'); const sb = s ? s.textContent : '';
    m.innerHTML = ''; m.style.opacity = 0; G.msgT = 0; hcNote(t, sb, secs);
  };
}

/* ---------------- Toasts: top-left, 2 short lines, 2.5 s, queued, never while airborne or boosting, never repeated ---------------- */
{
  chToast = function (title, sub) {
    const m = /^Unlocked: (.+)!$/.exec(title);
    if (m) { const c = CHAL.find(x => x.unlock === m[1]); title = `🏆 ${m[1]} unlocked`; sub = c ? `${c.icon} ${c.name} · details in Goals` : ''; }
    if (HC.shown.has(title) || HC.queue.some(q => q[0] === title)) return; HC.queue.push([title, sub]);
  };
  const quiet = () => G.state === 'drive' && !DRV.eject && DRV.air < .15 && !(CH.nitroOn > 0) && !(DRV.boostVis > 0) && !(keys.ShiftLeft || keys.ShiftRight) && !CH.hold && !CH.panelOpen && !G.drinksMenu && DRV.fish.phase === 'idle' && !document.body.classList.contains('fcOn') && !(TT.run && TT.run.count > 0);
  chToastTick = function () {
    const el = chEl('chToast'), now = hcNow();
    if (G.state !== 'drive') { el.classList.remove('show'); HC.queue.length = 0; HC.toastUntil = 0; return; } // never on the title screen
    if (HC.toastUntil) { if (now >= HC.toastUntil) { HC.toastUntil = 0; el.classList.remove('show'); } return; }
    if (!HC.queue.length || !quiet()) return;
    const [t, s] = HC.queue.shift(); HC.shown.add(t); el.textContent = ''; el.append(t); if (s) { const sm = document.createElement('small'); sm.textContent = s; el.append(sm); }
    el.classList.add('show'); HC.toastUntil = now + 2.5; chFanfare();
  };
}

/* ---------------- Daisy: short lines, a fixed slot, fewer while moving, no questions while moving, Quiet toggle ---------------- */
const HC_CHATTER = new Set([...RIDE_LINES.idle, ...RIDE_LINES.fast, ...RIDE_LINES.land, ...RIDE_LINES.air, ...RIDE_LINES.boat, ...RIDE_LINES.wet, ...RIDE_LINES.junk, ...RIDE_LINES.escape, ...RIDE_LINES.catchSmall, 'Beep beep!', 'Move it, pigeons!', 'Honk honk!']);
function hcShort(t) { // the bubble shows a short version; the spoken line is untouched
  let s = String(t); if (s.length <= 46) return s;
  const first = s.match(/^.*?[.!?](\s|$)/); if (first && first[0].length >= 12 && first[0].length <= 52) return first[0].trim();
  s = s.slice(0, 44); return s.slice(0, s.lastIndexOf(' ') > 20 ? s.lastIndexOf(' ') : 44).replace(/[,;:\s]+$/, '') + '…';
}
{
  const base = say;
  say = function (text, secs = 3, angry = false) {
    if (G.state !== 'drive') return base(text, secs, angry);
    const mph = hcMph(), chatter = HC_CHATTER.has(text);
    if (/\?\s*$/.test(text) && mph > 3) return; // no questions while moving
    if (chatter && (mph > 15 || HC.quiet)) return; // essential reactions only when fast, or when Daisy is quiet
    if (chatter && hcNow() - HC.lastNon < 9) return; HC.lastNon = chatter ? hcNow() : HC.lastNon;
    base(text, Math.min(secs, MIX.asking ? secs : 3), angry); bubble.text = hcShort(text);
  };
  new MutationObserver(() => { const el = $('bubbleText'); if (/^\(behind you!\) /.test(el.textContent)) el.textContent = el.textContent.replace(/^\(behind you!\) /, ''); }).observe($('bubbleText'), { childList: true, characterData: true, subtree: true });
}

/* ---------------- Drinks: no button while fast or in a trial; the menu pauses the game ---------------- */
{
  const open = openDrinks;
  openDrinks = function () { if (G.state === 'drive' && (TT.run || hcMph() > 15)) return; open(); };
  const show = showDrinkMenu;
  showDrinkMenu = function () { show(); const drive = G.state === 'drive'; $('drinkCancel').textContent = drive ? '↩ Back to driving' : 'Never mind'; const sub = document.querySelector('#drinkMenu .sub'); if (sub) sub.textContent = drive ? `The game is paused. Members' privileges: it's all on the house.` : `Pick anything (or press its number). Members' privileges: it's all on the house.`; };
  const hold = chHoldActive; chHoldActive = function () { return hold() || (G.state === 'drive' && G.drinksMenu); };
}

/* ---------------- Crash replay: a 5 s pill after a crash ---------------- */
{
  const rq = chRefreshQuick; chRefreshQuick = function () { rq(); const r = chEl('chBtnReplay'); if (hcNow() > HC.replayUntil) r.hidden = true; };
  const ee = chEjectEnd; chEjectEnd = function () { ee(); HC.replayUntil = hcNow() + 5; chRefreshQuick(); };
}

/* ---------------- Mini-map removed ---------------- */
if (typeof navMap === "function") navMap = function () {}; // guarded: another branch deletes navMap

/* ---------------- Goals panel: one-line cards (icon, name, progress), details on tap, tabs for the rest ---------------- */
function hcProgress(c) {
  if (chDone(c.id)) return { txt: 'Done ✓', p: 100 };
  const b = CHS.best, f = (v, max, fmt) => ({ txt: `${fmt(v)} / ${fmt(max)}`, p: Math.min(100, v / max * 100) });
  if (c.id === 'bigair') return { txt: `${(b.air || 0).toFixed(1)} / 3 s`, p: Math.min(100, (b.air || 0) / 3 * 100) };
  if (c.id === 'tonup') return { txt: `${b.mph || 0} / 100 mph`, p: Math.min(100, (b.mph || 0) / 100 * 100) };
  if (c.id === 'stunt') { const n = Math.min(3, CH.jumpTimes.filter(t => CH.clock - t <= 20).length); return { txt: `${n} / 3 jumps`, p: n / 3 * 100 }; }
  return { txt: 'Not yet', p: 0 };
}
{
  const render = chPanelRender;
  chPanelRender = function () {
    render();
    try {
      const box = chEl('chPanel').querySelector('.chBox'), kids = [...box.children], head = kids[0], rows = kids.filter(k => k.classList.contains('chRow'));
      const iF = kids.findIndex(k => k.tagName === 'H3'), iT = kids.findIndex((k, i) => i > 0 && k.tagName === 'H2');
      const feats = kids.slice(iF, iT), trials = kids.slice(iT);
      head.className = 'hcHead'; head.firstElementChild.innerHTML = `🏆 Goals <span style="font-size:13px;opacity:.7">${hcDone()}/${CHAL.length}</span>`;
      const close = head.querySelector('#chClose'); close.textContent = '↩ Back to driving';
      const tabs = hcMk('div', null, 'hcTabs'); [['goals', 'Goals'], ['feat', 'Cart'], ['tt', 'Trials']].forEach(([k, l]) => { const b = hcMk('button'); b.type = 'button'; b.textContent = l; b.className = HC.tab === k ? 'on' : ''; b.onclick = () => { HC.tab = k; apply(); }; tabs.append(b); });
      head.insertBefore(tabs, close);
      const stats = hcMk('div', null, 'hcStats'); stats.textContent = `Best air ${(Math.max(DRV.best || 0, CHS.best.air || 0)).toFixed(1)}s · ${DRV.jumps} jumps · top speed ${CHS.best.mph || 0} mph`;
      const grid = hcMk('div', null, 'hcGoals'); const gp = hcMk('div', null, 'hcPane'), fp = hcMk('div', null, 'hcPane'), tp = hcMk('div', null, 'hcPane');
      CHAL.forEach(c0 => {
        const c = c0.view ? Object.assign({}, c0, c0.view()) : c0, pr = hcProgress(c);
        const b = hcMk('button', null, 'hcGoal' + (chDone(c.id) ? ' ok' : '')); b.type = 'button'; b.style.setProperty('--p', pr.p + '%');
        b.innerHTML = `<span class="hcLine"><span class="ic">${c.icon}</span><span class="nm">${c.name}</span><span class="pg">${pr.txt}</span></span><span class="hcDet"><b style="display:inline">${c.how}</b>${c.unlock ? `<br>Unlocks ${c.unlock}: ${c.blurb}` : ''}</span>`;
        b.setAttribute('aria-expanded', 'false'); b.onclick = () => { const o = b.classList.toggle('open'); b.setAttribute('aria-expanded', o); }; grid.append(b);
      });
      gp.append(stats, grid); fp.append(...feats); tp.append(...trials); rows.forEach(r => r.remove());
      box.append(gp, fp, tp);
      function apply() { gp.hidden = HC.tab !== 'goals'; fp.hidden = HC.tab !== 'feat'; tp.hidden = HC.tab !== 'tt'; tabs.querySelectorAll('button').forEach((b, i) => b.classList.toggle('on', ['goals', 'feat', 'tt'][i] === HC.tab)); }
      apply();
    } catch (e) { console.error('goals layout', e); }
  };
  const po = chPanelOpen; chPanelOpen = function () { HC.tab = 'goals'; po(); HC.seen = hcDone(); hcLS.set('ccg-hc-seen', String(HC.seen)); };
}

/* ---------------- Per-frame: classes, fade, first-time hints, cigar question, replay pill ---------------- */
function hcTick(dt) {
  const b = document.body, now = hcNow(), drive = G.state === 'drive';
  if (drive && HC.prevState !== 'drive') hcEnter();
  if (!drive && HC.prevState === 'drive') { $('hcNote').classList.remove('on'); $('hcBar').classList.remove('open'); $('hcHint').classList.remove('on'); $('hcLegend').classList.remove('on'); HC.legendOn = false; }
  HC.prevState = G.state;
  if (!drive) return;
  const mph = hcMph(), air = DRV.air > .15, tt = !!TT.run, boosting = DRV.boostVis > 0 || CH.nitroOn > 0;
  b.classList.toggle('hcAir', air); b.classList.toggle('hcTT', tt); b.classList.toggle('hcNoDrink', tt || mph > 15);
  // the speed strip fades to ~40% after 3 s without a change, and comes back on boost, a jump, a change of speed or nitro
  if (Math.abs(mph - HC.refMph) >= 6 || boosting !== HC.prevNitroOn || air !== HC.prevAir || DRV.jumps !== HC.jumps) { HC.act = now; HC.refMph = mph; HC.prevAir = air; HC.prevNitroOn = boosting; HC.jumps = DRV.jumps; }
  $('driveHud').classList.toggle('hcDim', now - HC.act > 3 && !air && !boosting && !DRV.eject);
  // red dot: a new unlock since Goals was last opened
  const dot = hcDone() > HC.seen; document.querySelectorAll('.hcDot').forEach(d => d.classList.toggle('on', dot));
  // timers for the note, hint and legend
  if (HC.noteUntil && now > HC.noteUntil) { HC.noteUntil = 0; $('hcNote').classList.remove('on'); }
  if (HC.hintUntil && now > HC.hintUntil) { HC.hintUntil = 0; $('hcHint').classList.remove('on'); }
  if (HC.legendUntil && now > HC.legendUntil) { HC.legendUntil = 0; HC.legendOn = false; $('hcLegend').classList.remove('on'); }
  // a yes/no question (light the cigar?) waits until the cart has stopped
  if (MIX.asking) { const moving = mph > 3; $('cigarAsk').classList.toggle('hcWait', moving); if (!moving && !HC.askSaid) { HC.askSaid = true; say(MIX_LINES.cigarOffer, 30); } } else HC.askSaid = false;
  // the 5 s replay pill
  if (HC.replayUntil && now > HC.replayUntil) { HC.replayUntil = 0; chEl('chBtnReplay').hidden = true; }
  chEl('chBtnReplay').classList.toggle('hcOff', !!CH.hold);
}
function hcEnter() {
  HC.act = hcNow(); HC.refMph = 0; HC.jumps = DRV.jumps;
  setTimeout(() => { // first Free Drive only (a time trial started from the title does not use it up)
    if (G.state !== 'drive' || TT.run) return;
    if (document.body.classList.contains('touch')) { if (!hcLS.get('ccg-hc-hint1') && !$('hcNote').classList.contains('on')) { hcLS.set('ccg-hc-hint1', '1'); $('hcHint').classList.add('on'); HC.hintUntil = hcNow() + 3; } }
    else if (!hcLS.get('ccg-hc-keys1')) { hcLS.set('ccg-hc-keys1', '1'); HC.legendOn = true; HC.legendUntil = hcNow() + 10; $('hcLegend').classList.add('on'); }
  }, 700);
}
{ const t = chTick; chTick = function (dt) { t(dt); hcTick(dt); }; }
