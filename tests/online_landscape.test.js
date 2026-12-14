const { clickMore } = require('./lib');
/* Online lobby and final card layout (#176): nothing overlaps, clips or leaves the screen in portrait or landscape, at Normal / Large / XL text.
   Lobby: host and guest views (waiting, joined, ready). Final card: win, lose, halved and "left the match", host and guest (forced states, layout only).
   Run: node tests/online_landscape.test.js   env: SHOTS=dir (write screenshots, name prefix PFX), ONLY=view:ts */
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const { setBrowser, player, E, waitF, sleep, Bus } = require('./online_1v1.test.js'); const { reloadKeepStorage } = require('./lib');
const VIEWS = { p375: [375, 667], p390: [390, 844], l667: [667, 375], l844: [844, 390], t1024: [1024, 1366], d1280: [1280, 720] };
const TS = ['normal', 'large', 'xl'], SHOT = process.env.SHOTS, PFX = process.env.PFX || '';
let fails = 0, n = 0;
const ok = (name, pass, info) => { n++; if (!pass) fails++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };
const mk = async (bus, tag, vw, ts, extra) => {
  const [w, h] = VIEWS[vw]; const touch = w < 900 || h < 500;
  const p = await player(bus, tag, { ...extra, view: vw === 'd1280' ? 'desktop' : 'phone' }); // (phones and the tablet are touch devices: body.touch layout)
  await p.page.setViewportSize({ width: w, height: h });
  if (ts !== 'normal') { await E(p, t => localStorage.setItem('ccg-textsize', t), ts); await reloadKeepStorage(p.page); await waitF(p, () => window.__golf); }
  void touch; return p;
};
// rect checks inside a container: every visible control / text block lies inside the panel, none overlaps another, no text is clipped by a scroller that cannot scroll
const CHECK = ([sel, mode]) => { // sel: panel selector; mode 'top' = scrolled to the top, the sticky button block is left out of the overlap test
  const panel = document.querySelector(sel); for (let e = panel; e; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) e.scrollTop = mode === 'top' ? 0 : 1e6;
  const pr = panel.getBoundingClientRect(), bad = [];
  const vis = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const scrollers = []; for (let e = panel; e; e = e.parentElement) { if (/(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1) scrollers.push(e); }
  if (pr.left < -1 || pr.top < -1 || pr.right > innerWidth + 1 || pr.bottom > innerHeight + 1) bad.push('panel off screen ' + [pr.left, pr.top, pr.right, pr.bottom, innerWidth, innerHeight].map(Math.round));
  // atoms: buttons, inputs, and leaf text elements
  const atoms = [...panel.querySelectorAll('button, input, h2, .onlPlayer, .segRow, .onlHint, .onlStatus, .onlCodeBox, p.match, p.sub, table.sc, .onlCode')].filter(vis);
  const isIn = (a, b) => a !== b && b.contains(a);
  const leaves = atoms.filter(a => !atoms.some(b => isIn(b, a)) || a.matches('button, input'));
  // visible rect of an atom = its rect clipped by any scroll container ancestors inside the panel
  const clip = (el, r) => { let x = { l: r.left, t: r.top, r: r.right, b: r.bottom }; for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) { if (/(auto|scroll|hidden)/.test(getComputedStyle(e).overflowY)) { const c = e.getBoundingClientRect(); x = { l: Math.max(x.l, c.left), t: Math.max(x.t, c.top), r: Math.min(x.r, c.right), b: Math.min(x.b, c.bottom) }; } } return x; };
  const info = leaves.filter(el => !(mode === 'top' && el.closest('.onlFoot'))).map(el => ({ el, id: el.id || el.className || el.tagName, r: el.getBoundingClientRect() }));
  for (const a of info) {
    const v = clip(a.el, a.r); const full = a.r.height, vis2 = Math.max(0, v.b - v.t);
    // the element must be fully visible unless it sits inside a scroller that can scroll to it (scrollable content is allowed to be partly below)
    const sc = [...(function* () { for (let e = a.el.parentElement; e && e !== document.body; e = e.parentElement) if (/(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1) yield e; })()];
    if (vis2 < full - 1 && !sc.length) bad.push('clipped ' + a.id + ' ' + Math.round(vis2) + '/' + Math.round(full));
    if (a.el.scrollWidth > a.el.clientWidth + 2 && a.el.matches('button, h2, .onlHint, .onlStatus, p.match, p.sub') && getComputedStyle(a.el).overflowX !== 'visible') bad.push('hclip ' + a.id);
  }
  for (let i = 0; i < info.length; i++) for (let j = i + 1; j < info.length; j++) {
    const A = info[i], B = info[j]; if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
    const va = clip(A.el, A.r), vb = clip(B.el, B.r); const ox = Math.min(va.r, vb.r) - Math.max(va.l, vb.l), oy = Math.min(va.b, vb.b) - Math.max(va.t, vb.t);
    if (ox > 2 && oy > 2) bad.push('overlap ' + A.id + ' / ' + B.id + ' ' + Math.round(ox) + 'x' + Math.round(oy));
  }
  // the essential bits are present
  return bad;
};
const chk = async (p, sel) => { await sleep(450); return [...await E(p, CHECK, [sel, 'bottom']), ...await E(p, CHECK, [sel, 'top'])]; };
// first view (nothing scrolled): on a short landscape screen the Course / Round / Level rows, both players and every button are whole in the panel, with no scrolling to find them (#176)
const FIT = () => { const panel = document.querySelector('#onlSheet .panel'); panel.scrollTop = 0; const pr = panel.getBoundingClientRect(), cut = [], bot = Math.min(pr.bottom, innerHeight) - 2;
  for (const el of panel.querySelectorAll('.segRow, .onlPlayer, .onlFoot button, .onlStatus:not(:empty), .onlHint')) { const r = el.getBoundingClientRect(); if (r.width < 2) continue; if (r.bottom > bot || r.top < pr.top - 1) cut.push((el.id || el.className || el.textContent).toString().slice(0, 16) + ' ' + Math.round(r.top) + '-' + Math.round(r.bottom) + ' of ' + Math.round(bot)); }
  return cut; };
const shot = async (p, name) => { if (SHOT) { fs.mkdirSync(SHOT, { recursive: true }); await p.page.screenshot({ path: path.join(SHOT, PFX + name + '.png') }); } };

async function lobbyCase(vw, ts) {
  const bus = new Bus(), host = await mk(bus, 'H', vw, ts), guest = await mk(bus, 'G', vw, ts, { mode: 'family' });
  const label = `lobby ${vw} ${ts}`;
  await waitF(host, () => ONL.avail === 'ok'); await clickMore(host.page, '#onlineBtn'); await E(host, () => { ONL.hostWait = 150; }); await host.page.click('#onlHost');
  await waitF(host, () => document.getElementById('onlCodeShown')); const code = await E(host, () => ONL.code);
  let bad = await chk(host, '#onlSheet .panel'); ok(`${label}: host alone has no overlap or clipping`, !bad.length, bad); await shot(host, `lobby-host-alone-${vw}-${ts}`);
  await waitF(guest, () => ONL.avail === 'ok'); await clickMore(guest.page, '#onlineBtn'); await guest.page.click('#onlJoinGo'); await guest.page.fill('#onlCode', code); await guest.page.click('#onlJoin');
  await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2); await waitF(guest, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2);
  for (const [who, p] of [['host', host], ['guest', guest]]) {
    bad = await chk(p, '#onlSheet .panel'); ok(`${label}: ${who} with both players (not ready) has no overlap or clipping`, !bad.length, bad);
    const must = await E(p, () => { const sh = document.querySelector('#onlSheet'); const vis = s => { const e = sh.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }; return ['#onlPlayers', '#onlReady', '#onlClose', '.onlHint', '.onlRdy', '.seg'].filter(s => !vis(s)); });
    ok(`${label}: ${who} sees the player list, status, hint, settings and buttons`, !must.length, must);
  }
  if (VIEWS[vw][1] <= 520) for (const [who, p] of [['host', host], ['guest', guest]]) { const cut = await E(p, FIT); ok(`${label}: ${who} first view (nothing scrolled) shows both players, Course, Round, Level and every button whole`, !cut.length, cut); }
  await shot(host, `lobby-host-${vw}-${ts}`); await shot(guest, `lobby-guest-${vw}-${ts}`);
  await guest.page.click('#onlReady'); await host.page.click('#onlReady'); await waitF(host, () => !document.getElementById('onlStart').disabled);
  for (const [who, p] of [['host', host], ['guest', guest]]) { bad = await chk(p, '#onlSheet .panel'); ok(`${label}: ${who} both ready has no overlap or clipping`, !bad.length, bad); }
  await shot(host, `lobby-host-ready-${vw}-${ts}`);
  for (const p of [host, guest]) { await p.ctx.close(); }
}

async function finalCase(vw, ts) {
  const p = await mk(new Bus(), 'H', vw, ts);
  for (const LEN of (process.env.LENS || 'full9').split(',')) for (const kind of ['win', 'lose', 'tie', 'left']) for (const role of ['host', 'guest']) {
    const label = `final ${vw} ${ts} ${LEN} ${role} ${kind}`;
    const bad = await (async () => {
      await E(p, ([kind, role, LEN]) => { // layout only: draw the final card from a made-up record (an 18-hole-free quick match of 3 holes)
        G.online = true; document.getElementById('title') && document.getElementById('title').classList.add('hidden');
        const me = role === 'host' ? 'h' : 'g', op = me === 'h' ? 'g' : 'h';
        ONL.role = role; ONL.code = 'ABCDEF'; ONL.rm = false;
        const N = ROUND_LENS[LEN], fill = a => Array.from({ length: N }, (_, i) => a[i % a.length]); const sc = { win: [fill([3, 4]), fill([5, 6])], lose: [fill([6, 6]), fill([4, 4])], tie: [fill([4]), fill([4])], left: [fill([4]).map((v, i) => i ? null : v), fill([5]).map((v, i) => i ? null : v)] }[kind];
        const nm = { h: role === 'host' ? 'Sam' : 'Kimberly', g: role === 'host' ? 'Kimberly' : 'Sam' };
        
        ONL.M = { e: 1, seq: 1, phase: 'over', why: kind === 'left' ? 'left' : '', set: { course: 'parkland', len: LEN, diff: 'normal' }, n: ROUND_LENS[LEN], hole: ROUND_LENS[LEN] - 1, turn: 'h', st: { h: 0, g: 0 }, ball: { h: [0, 0], g: [0, 0] }, done: { h: true, g: true }, sc: { [me]: sc[0], [op]: sc[1] }, nm };
        ONL.cardKey = ''; onlCard(true);
      }, [kind, role, LEN]).catch(e => { throw e; });
      return chk(p, '#card .panel');
    })();
    ok(`${label}: card text sits above its buttons, nothing overlaps or clips`, !bad.length, bad);
    const txt = await E(p, () => { const c = document.querySelector('#card .cardScroll'), b = document.querySelector('#card .panel .go'); const s = c.querySelector('p.match'); if (!s) return 'noline'; c.scrollTop = 0; const r = s.getBoundingClientRect(), br = b.getBoundingClientRect(), cr = c.getBoundingClientRect(); return (r.bottom <= cr.bottom + 1 && r.top >= cr.top - 1 && r.bottom <= br.top + 1) ? '' : 'result line not fully visible above the buttons ' + [r.top, r.bottom, cr.top, cr.bottom, br.top].map(Math.round); });
    ok(`${label}: the result line is visible without scrolling, above the buttons`, txt === '', txt);
    const fin = await E(p, () => { const pn = document.querySelector('#card .panel'), a = (getComputedStyle(pn).backgroundColor.match(/[\d.]+/g) || []).map(Number), sc = document.querySelector('#card .cardScroll'); sc.scrollTop = 0; const tot = [...sc.querySelectorAll('table.sc tr')].pop().cells[2].getBoundingClientRect(), c = sc.getBoundingClientRect(); return { alpha: a.length > 3 ? a[3] : 1, totalIn: tot.bottom <= c.bottom + 1 && tot.top >= c.top - 1, short: innerHeight <= 520 && innerWidth > innerHeight }; });
    ok(`${label}: the card is opaque (the message behind never shows through)`, fin.alpha >= .97, fin);
    if (fin.short) ok(`${label}: the Total row is in view without scrolling`, fin.totalIn, fin);
    if (['win', 'tie'].includes(kind) && role === 'guest' || kind === 'left' && role === 'host') await shot(p, `final-${LEN}-${kind}-${role}-${vw}-${ts}`);
  }
  await p.ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); setBrowser(b);
  for (const vw of Object.keys(VIEWS)) for (const ts of TS) {
    if (process.env.ONLY && process.env.ONLY !== vw + ':' + ts) continue;
    for (const f of [lobbyCase, finalCase]) { try { await f(vw, ts); } catch (e) { fails++; console.log('FAIL ' + f.name + ' ' + vw + ' ' + ts + ' threw ' + (e && e.stack || e)); } }
  }
  await b.close(); console.log(fails ? `${fails} FAILED of ${n}` : `all ${n} passed`); process.exit(fails ? 1 : 0);
})();
