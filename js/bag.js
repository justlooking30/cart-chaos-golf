'use strict';
// Club bag view (#107): while aiming, open the bag (B key, or the Bag button in the club card) to see every club's carry (difficulty and lie scaled),
// the wind-adjusted "plays like" yardage to the pin and which club reaches it; on the green it gives a putt-break read from the green's tilt.
// bagInfo() and puttRead() are pure reads of the game state (tested in tests/club_bag.js); the rest is a small DOM panel. Loaded after flag.js.

const BAG_FT = 3; // feet per yard
const lieOf = s => (SURF[s] && SURF[s].lie) || 1;
function puttRead() { // from the existing green tilt (wind.js puttBreak): how far it breaks, which way, and whether it runs downhill or uphill
  const d = d2(G.ball, H.pinV), yaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z), b = puttBreak(d, yaw);
  const ft = Math.abs(b.cross) * BAG_FT, side = b.cross > 0 ? 'right' : 'left', along = b.along * BAG_FT;
  const dir = ft < .4 ? 'none' : side, slope = Math.abs(along) < .4 ? 'level' : along > 0 ? 'downhill' : 'uphill';
  const mag = ft < 1.5 ? 'slightly' : ft < 4 ? '' : 'strongly';
  const brk = dir === 'none' ? 'Dead straight' : `Breaks ~${ft < 10 ? ft.toFixed(1) : Math.round(ft)} ft ${dir}`;
  const sl = slope === 'level' ? '' : `${Math.abs(along) < 1 ? 'slightly ' : ''}${slope}`;
  return { d, ft, dir, slope, aim: dir === 'none' ? 0 : ft * .9, aimSide: dir === 'left' ? 'right' : 'left', text: brk + (sl ? ', ' + sl : ''), mag };
}
function bagInfo() { // everything the panel shows, from the current ball, pin, lie, difficulty and wind
  const surf = surfAt(G.ball.x, G.ball.z), lie = lieOf(surf), d = d2(G.ball, H.pinV), drop = dropK(), yaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z);
  const need = Math.max(20, d - drop), rec = autoClub(), clubs = [];
  for (let i = 0; i < PUTTER; i++) { const carry = clubCarry(i) * lie, wd = windDrift(i, carry, yaw); clubs.push({ i, name: CLUBS[i].name, carry, windCarry: carry + wd.along, cross: wd.cross, reaches: carry + wd.along >= need }); }
  const rc = rec === PUTTER ? null : clubs[rec], wd = rc ? windDrift(rec, Math.min(need, rc.carry), yaw) : { along: 0, cross: 0 };
  const w = windOf();
  return { surf, lie, d, drop, need, playsLike: need - wd.along, rec, selected: G.club, clubs, wind: { mph: w.mph, along: wd.along, cross: wd.cross }, putt: rec === PUTTER || G.club === PUTTER ? puttRead() : null };
}
const SHORT = ['Dr', '3W', 'Hy', '5i', '6i', '7i', '8i', '9i', 'PW', 'GW', 'SW'];

/* ---------------- Panel ---------------- */
let bagOpen = false, bagKey = '';
const bagEl = document.createElement('div'); bagEl.id = 'bagPanel'; bagEl.setAttribute('role', 'dialog'); bagEl.setAttribute('aria-label', 'Club bag'); bagEl.style.display = 'none'; $('hud').appendChild(bagEl);
const bagBtn = document.createElement('button'); bagBtn.id = 'bagBtn'; bagBtn.type = 'button'; bagBtn.setAttribute('aria-expanded', 'false'); bagBtn.innerHTML = 'Bag <kbd>B</kbd>'; $('tr').appendChild(bagBtn);
function bagToggle(on) { bagOpen = on === undefined ? !bagOpen : on; bagKey = ''; document.body.classList.toggle('bagOn', bagOpen); bagBtn.setAttribute('aria-expanded', bagOpen); bagBtn.classList.toggle('on', bagOpen); if (!bagOpen) bagEl.style.display = 'none'; }
bagBtn.addEventListener('click', e => { e.stopPropagation(); if (G.state === 'aim' && G.meter.phase === 0) bagToggle(); });
bagEl.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { G.club = +b.dataset.i; bagKey = ''; } else if (e.target.closest('.bagClose')) bagToggle(false); });
addEventListener('keydown', e => {
  if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === 'KeyB' && G.state === 'aim' && G.meter.phase === 0 && !G.pturn) bagToggle();
  else if (e.code === 'Escape' && bagOpen) { bagToggle(false); e.stopImmediatePropagation(); }
}, true);
const fmtYd = v => Math.round(v);
function bagRender(I) {
  const wind = I.wind, wtxt = wind.mph ? `Wind <span class="bagArrow" style="transform:rotate(${bagWindAngle()}rad)">↑</span> ${wind.mph} mph` + (Math.abs(wind.along) >= .5 ? ` · ${wind.along > 0 ? 'helps' : 'hurts'} ~${Math.abs(Math.round(wind.along))} yd` : '') + (Math.abs(wind.cross) >= .5 ? ` · pushes ${Math.abs(Math.round(wind.cross))} yd ${wind.cross > 0 ? 'right' : 'left'}` : '') : 'Calm';
  const pl = I.playsLike, diff = Math.round(pl) - Math.round(I.d);
  let h = `<div class="bagHead"><b>Bag</b><button type="button" class="bagClose" aria-label="Close bag">✕</button></div>`;
  if (I.putt) {
    const p = I.putt;
    h += `<div class="bagBig">${p.text}</div><div class="bagSub">${fmtYd(p.d * BAG_FT)} ft to the cup` + (p.dir !== 'none' ? ` · aim ~${p.aim.toFixed(1)} ft ${p.aimSide} of it` : '') + `</div>`;
  } else {
    h += `<div class="bagBig">Plays like <b>${fmtYd(pl)}</b> yd` + (diff ? ` <span class="bagSub">(pin ${fmtYd(I.d)}${I.drop > 1 ? ', drop −' + fmtYd(I.drop) : ''}${wind.along ? ', wind ' + (wind.along > 0 ? '−' : '+') + Math.abs(Math.round(wind.along)) : ''})</span>` : '') + `</div>`;
    h += `<div class="bagSub">Suggested: <b>${CLUBS[I.rec].name}</b></div><ul class="bagList">`;
    for (const c of I.clubs) h += `<li><button type="button" data-i="${c.i}" class="${c.i === I.selected ? 'sel' : ''}${c.i === I.rec ? ' rec' : ''}${c.reaches ? '' : ' short'}" aria-label="${c.name}, carries ${fmtYd(c.carry)} yards${c.i === I.rec ? ', suggested' : ''}${c.reaches ? '' : ', falls short'}"><span>${SHORT[c.i]}</span><b>${fmtYd(c.carry)}</b></button></li>`;
    h += `</ul>`;
  }
  h += `<div class="bagSub">${wtxt}${I.lie < 1 ? ` · ${SURF[I.surf].label} lie ×${I.lie}` : ''}</div>`;
  bagEl.innerHTML = h;
}
function bagWindAngle() { const w = windOf(), yaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z), f = fwdOf(yaw), r = rightOf(yaw); return Math.atan2(w.x * r.x + w.z * r.z, w.x * f.x + w.z * f.z).toFixed(3); }
function bagDrinkTop() { // the drink button hangs under the club card: slide it below the Bag button so they never overlap (it only moves when it sits up there)
  const dk = $('drinkBtn'); if (!dk || dk.classList.contains('hidden') || getComputedStyle(dk).display === 'none') return null;
  const r = dk.getBoundingClientRect(); if (!r.width || r.top > innerHeight / 2) return null;
  const want = Math.ceil($('tr').getBoundingClientRect().bottom + 6); if (Math.abs(r.top - want) > 1) dk.style.top = want + 'px';
  return dk.getBoundingClientRect();
}
function bagPlace() { // sit under the HUD cards (portrait / desktop) or under the top meter (landscape phone); never over the meter, cards or touch buttons
  const R = id => { const e = $(id); return e && e.offsetParent !== null || (e && getComputedStyle(e).position === 'fixed') ? e.getBoundingClientRect() : null; };
  const m = R('meterWrap'), tr = $('tr').getBoundingClientRect(), tl = $('tl').getBoundingClientRect(), drinkTop = bagDrinkTop(), topMeter = m && m.top < innerHeight / 2;
  const dmg = $('dmgHud'), dm = dmg && dmg.parentNode === $('hud') && getComputedStyle(dmg).display !== 'none' ? dmg.getBoundingClientRect() : null; // the damage strip (#114) lives top-left
  const pad = 8; let top, left, width, maxH;
  const landPhone = !m && document.body.classList.contains('touch') && innerHeight <= 520 && innerWidth > innerHeight; // landscape phone: the meter steps aside while the bag is open (css/golfmenu.css), so the bag takes the middle column between the two button clusters, top to bottom
  if (landPhone) { left = Math.ceil(tl.right) + pad; const rightEdge = tr.left - pad; width = Math.max(200, Math.min(300 * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ts')) || 1), rightEdge - left)); top = pad; maxH = innerHeight - 2 * pad; }
  else if (topMeter) { top = m.bottom + 6; left = m.left; width = m.width; maxH = innerHeight - top - pad; }
  else {
    width = Math.min(innerWidth - 2 * pad, 300 * (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ts')) || 1)); left = innerWidth - pad - width;
    top = Math.max(tr.bottom, tl.bottom, drinkTop ? drinkTop.bottom : 0) + 6; if (dm && dm.right > left - 4) top = Math.max(top, dm.bottom + 6); maxH = Math.min(m ? m.top : innerHeight, ...['tSwing', 'tClub', 'tAimR'].map(id => { const e = $(id), q = e && e.offsetParent !== null ? e.getBoundingClientRect() : null; return q && q.right > left ? q.top : innerHeight; })) - top - 8;
  }
  const s = bagEl.style; s.top = top + 'px'; s.left = Math.max(pad, left) + 'px'; s.width = width + 'px'; s.maxHeight = Math.max(80, maxH) + 'px';
}
function bagUpdate() { // every frame from updateHud
  const can = G.state === 'aim' && G.meter.phase === 0 && !G.pturn && !!H && !H.drive;
  bagBtn.style.display = can ? '' : 'none'; if (can) bagDrinkTop();
  if (!can) { if (bagOpen) bagToggle(false); bagEl.style.display = 'none'; return; } // swinging, walking, Paul's turn...: the bag closes
  if (!bagOpen) return;
  const I = bagInfo(), k = [G.club, I.rec, Math.round(I.playsLike), I.wind.mph, I.selected, G.diff, I.surf, I.putt ? I.putt.text : '', document.documentElement.style.getPropertyValue('--ts')].join();
  if (k !== bagKey) { bagKey = k; bagRender(I); }
  bagEl.style.display = 'block'; bagPlace();
}
