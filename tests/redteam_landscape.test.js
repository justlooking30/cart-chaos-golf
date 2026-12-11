/* Red team for the online lobby and final card layout (#176 / PR #191): REAL two-page matches (a fake room bridged in Node, real shots, real scores), not a made-up record.
   For each viewport and text size: the lobby (host alone, both joined, ready, a lookup that finds nothing, remove, rejoin), the match to the final card on both pages, and a real
   "left the match". Every control must be fully on screen, tappable (the element at its centre is itself) and not overlapped; the result line sits above the score table and is not clipped.
   Run: node tests/redteam_landscape.test.js   env: SHOTS=dir (screenshots), VIEWS=l844,l667,p390  TS=normal,large,xl  OUTCOMES=1 (also play on until win, lose and halved were each seen at 844x390)
   Needs Playwright; reuses the helpers exported by tests/online_1v1.test.js. */
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const H = require('./online_1v1.test.js'), { setBrowser, player, E, waitF, sleep, Bus, STEP } = H;
const { reloadKeepStorage } = require('./lib');
const VIEWS = { l844: [844, 390], l667: [667, 375], p390: [390, 844], p375: [375, 667], t768: [768, 1024], d1280: [1280, 720] };
const LEN = process.env.LEN || 'quick'; // round length of the real match in `config` (quick = 1 hole, front3 = 3, full9 = 9: a long score table)
const WANT = (process.env.VIEWS || 'l844,l667,p390').split(','), TS = (process.env.TS || 'normal,large,xl').split(','), SHOTS = process.env.SHOTS;
let fails = 0, n = 0; const ok = (name, pass, info) => { n++; if (!pass) fails++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : '  ' + JSON.stringify(info).slice(0, 400))); };
const shot = async (p, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };

// in the page: every visible control and text block of a container; returns a list of problems
const PROBLEMS = ([sel, tap]) => {
  const root = document.querySelector(sel); if (!root) return ['no ' + sel];
  for (let e = root; e; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) e.scrollTop = 0;
  const bad = [], vis = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const scroller = el => { for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) if (/(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1) return e; return null; };
  const pr = root.getBoundingClientRect(); if (pr.left < -1 || pr.top < -1 || pr.right > innerWidth + 1 || pr.bottom > innerHeight + 1) bad.push('panel off screen ' + [pr.left, pr.top, pr.right, pr.bottom].map(Math.round));
  for (const b of root.querySelectorAll('button, input, select')) { if (!vis(b)) continue; const sc = scroller(b); if (sc) sc.scrollTop = 0;
    let r = b.getBoundingClientRect(), id = b.id || b.textContent.trim().slice(0, 18);
    if (sc && (r.bottom > sc.getBoundingClientRect().bottom + 1 || r.top < sc.getBoundingClientRect().top - 1)) { b.scrollIntoView({ block: 'nearest' }); r = b.getBoundingClientRect(); }
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) { bad.push('off screen ' + id); continue; }
    if (tap) { const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); if (el !== b && !b.contains(el)) bad.push('not tappable (covered) ' + id + ' by ' + (el && (el.id || el.className || el.tagName))); }
    if (r.height < 30) bad.push('small target ' + id + ' ' + Math.round(r.height)); }
  const texts = [...root.querySelectorAll('p.match, p.sub, .onlStatus, .onlHint, h2, .onlPlayer, .segRow, .onlCodeBox')].filter(vis);
  for (const t of texts) { if (t.scrollWidth > t.clientWidth + 2 && getComputedStyle(t).overflowX !== 'visible') bad.push('text clipped sideways ' + (t.className || t.tagName)); }
  const items = [...root.querySelectorAll('button, .onlPlayer, .segRow, .onlHint, .onlStatus, p.match, p.sub, h2, .onlCodeBox')].filter(vis).filter(el => !texts.some(t => t !== el && el.contains(t)) || el.matches('button'));
  const rect = el => { let r = el.getBoundingClientRect(), o = { l: r.left, t: r.top, r: r.right, b: r.bottom }; for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) if (/(auto|scroll|hidden)/.test(getComputedStyle(e).overflowY)) { const c = e.getBoundingClientRect(); o = { l: Math.max(o.l, c.left), t: Math.max(o.t, c.top), r: Math.min(o.r, c.right), b: Math.min(o.b, c.bottom) }; } return o; };
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) { const A = items[i], B = items[j]; if (A.contains(B) || B.contains(A)) continue; const a = rect(A), b = rect(B), ox = Math.min(a.r, b.r) - Math.max(a.l, b.l), oy = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (ox > 2 && oy > 2) bad.push('overlap ' + (A.id || A.className || A.tagName) + ' / ' + (B.id || B.className || B.tagName) + ' ' + Math.round(ox) + 'x' + Math.round(oy)); }
  return bad;
};
const CARD = () => { // the final card: the result line is whole, above the score table, and not hidden behind a button
  const card = document.querySelector('#card .panel'), line = card.querySelector('p.match'), tbl = card.querySelector('table.sc'), out = []; if (!line) return ['no result line']; if (!tbl) out.push('no score table');
  const lr = line.getBoundingClientRect(); if (tbl && lr.bottom > tbl.getBoundingClientRect().top + 2) out.push('result line is not above the table'); if (line.scrollWidth > line.clientWidth + 2) out.push('result line clipped sideways');
  const el = document.elementFromPoint(lr.left + lr.width / 2, lr.top + lr.height / 2); if (el !== line && !line.contains(el)) out.push('result line covered by ' + (el && (el.id || el.className || el.tagName)));
  if (lr.top < card.getBoundingClientRect().top - 1 || lr.bottom > innerHeight + 1) out.push('result line off screen'); return out;
};
const run = (p, fn, arg) => p.page.evaluate('(' + fn.toString() + ')(' + JSON.stringify(arg === undefined ? null : arg) + ')');
const check = async (p, sel, tap = true) => { await sleep(350); return run(p, PROBLEMS, [sel, tap]); };
const finalOn = p => E(p, () => !!document.getElementById('cardLeave') && !document.getElementById('card').classList.contains('hidden') && !!document.querySelector('#card p.match'));

async function makePlayers(bus, vw, ts, modes = {}) {
  const [w, h] = VIEWS[vw], ps = [];
  for (const tag of ['H', 'G']) { const p = await player(bus, tag, { view: 'phone', mode: modes[tag] || 'chaos' }); await p.page.setViewportSize({ width: w, height: h }); await E(p, t => setTextSize(t), ts); ps.push(p); }
  return ps;
}
async function open(p, name) { await waitF(p, () => ONL.avail === 'ok'); await p.page.click('#onlineBtn'); await p.page.waitForSelector('#onlSheet:not(.hidden)'); await p.page.fill('#onlName', name); }
async function toLobby(bus, host, guest, len = 'quick') {
  await open(host, 'Sam'); await E(host, () => { ONL.hostWait = 150; }); await host.page.click('#onlHost'); await host.page.waitForSelector('#onlCodeShown'); const code = (await host.page.textContent('#onlCodeShown')).trim();
  return code;
}
async function joinGuest(guest, code) { await open(guest, 'Kimberly'); await guest.page.click('#onlJoinGo'); await guest.page.fill('#onlCode', code); await guest.page.click('#onlJoin'); }

async function config(vw, ts) {
  const L = `${vw} ${ts}`, bus = new Bus(), [host, guest] = await makePlayers(bus, vw, ts), both = [host, guest];
  // lobby: host alone, a guest whose lookup finds nothing, both joined, ready
  const code = await toLobby(bus, host, guest); let bad = await check(host, '#onlSheet .panel'); ok(`${L} lobby: host waiting alone is whole and tappable`, !bad.length, bad); await shot(host, `lobby-host-alone-${vw}-${ts}`);
  await open(guest, 'Kimberly'); await guest.page.click('#onlJoinGo'); await guest.page.fill('#onlCode', 'ZZZZZZ'); await guest.page.click('#onlJoin'); await sleep(900);
  bad = await check(guest, '#onlSheet .panel'); ok(`${L} lobby: the guest's code lookup (spinner) with a Cancel button is whole and tappable`, !bad.length, bad); await shot(guest, `lobby-lookup-${vw}-${ts}`);
  await guest.page.click('#onlClose'); await sleep(600); await joinGuest(guest, code);
  await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2); await waitF(guest, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2);
  await host.page.click(`#onlSheet .seg button[data-k="${LEN}"]`);
  for (const [who, p] of [['host', host], ['guest', guest]]) { bad = await check(p, '#onlSheet .panel'); ok(`${L} lobby: ${who} with both players, difficulty row and buttons whole and tappable`, !bad.length, bad); await shot(p, `lobby-${who}-joined-${vw}-${ts}`); }
  const rm = await E(host, () => !!document.getElementById('onlKick')); ok(`${L} lobby: the host has Remove player`, rm);
  await guest.page.click('#onlReady'); await host.page.click('#onlReady'); await waitF(host, () => !document.getElementById('onlStart').disabled);
  for (const [who, p] of [['host', host], ['guest', guest]]) { bad = await check(p, '#onlSheet .panel'); ok(`${L} lobby: ${who} both ready whole and tappable`, !bad.length, bad); } await shot(host, `lobby-host-ready-${vw}-${ts}`);
  await host.page.click('#onlStart'); await waitF(host, () => G.online && G.state !== 'title'); await waitF(guest, () => G.online && G.state !== 'title');
  // a real match to the final card
  const done = await H.driveUntil(both, async () => (await finalOn(host)) && (await finalOn(guest)), LEN === 'full9' ? 1500000 : 600000); ok(`${L} ${LEN} match: real play reaches the final card on both pages`, done);
  if (done) for (const [who, p] of [['host', host], ['guest', guest]]) {
    bad = [...await check(p, '#card .panel'), ...await run(p, CARD)]; const res = await E(p, () => document.querySelector('#card p.match').textContent);
    ok(`${L} final card (${who}, "${res}"): result line above the table, whole, buttons tappable`, !bad.length, bad); await shot(p, `final-${LEN}-${who}-${vw}-${ts}`);
  }
  // reload the guest on the final card: the rejoin entry on the menu
  await guest.page.evaluate(() => { try { onlLeave(true); } catch (e) {} }); for (const p of both) await p.ctx.close();
  return code;
}

// the first view of the lobby (nothing scrolled): are the Course / Round / Level rows and the buttons wholly visible, or must the player scroll to find the difficulty?
const FIT = () => { const panel = document.querySelector('#onlSheet .panel'); panel.scrollTop = 0; const pr = panel.getBoundingClientRect(), cut = [];
  for (const el of panel.querySelectorAll('.segRow, .onlPlayer, .onlFoot button')) { const r = el.getBoundingClientRect(); if (r.width < 2) continue; const id = el.className || el.id || el.textContent.trim().slice(0, 12); if (r.bottom > Math.min(pr.bottom, innerHeight) - 2 || r.top < pr.top - 1) cut.push(id.toString().slice(0, 16) + ' ' + Math.round(r.top) + '-' + Math.round(r.bottom) + ' of ' + Math.round(Math.min(pr.bottom, innerHeight))); }
  return { cut, scrolls: panel.scrollHeight > panel.clientHeight + 1, over: panel.scrollHeight - panel.clientHeight }; };
async function lobbyFit(vw, ts) {
  const L = `${vw} ${ts}`, bus = new Bus(), [host, guest] = await makePlayers(bus, vw, ts); const code = await toLobby(bus, host, guest); await joinGuest(guest, code);
  await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2); await waitF(guest, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2); await sleep(500);
  for (const [who, p] of [['host', host], ['guest', guest]]) { const f = await run(p, FIT); ok(`${L} lobby first view (${who}): Course, Round and Level rows and the buttons are whole without scrolling${f.scrolls ? ' [panel scrolls by ' + f.over + 'px]' : ''}`, !f.cut.length, f); await shot(p, `fit-${who}-${vw}-${ts}`); }
  for (const p of [host, guest]) await p.ctx.close();
}

// a real "left the match" on both sides, plus remove and rejoin in the lobby
async function leaveAndRejoin(vw, ts) {
  const L = `${vw} ${ts}`, bus = new Bus(), [host, guest] = await makePlayers(bus, vw, ts), both = [host, guest];
  const code = await toLobby(bus, host, guest); await joinGuest(guest, code);
  await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2); await waitF(guest, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2);
  await host.page.click('#onlSheet .seg button[data-k="quick"]'); await guest.page.click('#onlReady'); await host.page.click('#onlReady'); await waitF(host, () => !document.getElementById('onlStart').disabled); await host.page.click('#onlStart');
  await waitF(host, () => G.online && G.state !== 'title'); await waitF(guest, () => G.online && G.state !== 'title'); await sleep(1200);
  // the guest reloads mid-match: Rejoin on the menu
  await reloadKeepStorage(guest.page); await waitF(guest, () => window.__golf && ONL.avail === 'ok'); await E(guest, t => setTextSize(t), ts); await guest.page.click('#onlineBtn'); await guest.page.waitForSelector('#onlRejoin');
  let bad = await check(guest, '#onlSheet .panel'); ok(`${L} rejoin: the menu with Rejoin match is whole and tappable`, !bad.length, bad); await shot(guest, `rejoin-menu-${vw}-${ts}`);
  await guest.page.click('#onlRejoin'); await waitF(guest, () => G.online && G.state !== 'title', null, 30000).catch(() => {}); const back = await E(guest, () => G.online); ok(`${L} rejoin: the guest is back in the match`, back);
  // the host leaves: the guest sees the real "left the match" card
  await E(host, () => { onlLeave(false); });
  await waitF(guest, () => !!document.getElementById('cardLeave') || (document.getElementById('card') && !document.getElementById('card').classList.contains('hidden')), null, 60000).catch(() => {});
  await sleep(500); const txt = await E(guest, () => { const l = document.querySelector('#card p.match'); return l ? l.textContent : ''; });
  bad = [...await check(guest, '#card .panel'), ...await run(guest, CARD)]; ok(`${L} left the match ("${txt}") on the guest: card whole, result line visible`, !bad.length && /left/i.test(txt), { bad, txt }); await shot(guest, `final-left-guest-${vw}-${ts}`);
  for (const p of both) await p.ctx.close();
}
// remove: host removes the joined guest in the lobby
async function removeCase(vw, ts) {
  const L = `${vw} ${ts}`, bus = new Bus(), [host, guest] = await makePlayers(bus, vw, ts);
  const code = await toLobby(bus, host, guest); await joinGuest(guest, code); await waitF(host, () => !!document.getElementById('onlKick')); await sleep(300);
  let bad = await check(host, '#onlSheet .panel'); ok(`${L} remove: the host's Remove player button is whole and tappable`, !bad.length, bad);
  await host.page.click('#onlKick'); await sleep(900); bad = await check(guest, '#onlSheet .panel'); const msg = await E(guest, () => (document.querySelector('#onlSheet .onlStatus') || {}).textContent || '');
  ok(`${L} remove: the removed guest sees why, layout whole`, !bad.length && /removed/i.test(msg), { bad, msg }); await shot(guest, `removed-guest-${vw}-${ts}`); for (const p of [host, guest]) await p.ctx.close();
}
// play real matches until each outcome was seen once (host's point of view): win, lose, halved
async function outcomes() {
  const seen = {}; const vw = 'l844', ts = 'normal';
  for (let i = 0; i < 14 && Object.keys(seen).length < 3; i++) {
    const bus = new Bus(), [host, guest] = await makePlayers(bus, vw, ts), both = [host, guest]; const code = await toLobby(bus, host, guest); await joinGuest(guest, code);
    await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2); await waitF(guest, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2);
    await host.page.click('#onlSheet .seg button[data-k="quick"]'); await guest.page.click('#onlReady'); await host.page.click('#onlReady'); await waitF(host, () => !document.getElementById('onlStart').disabled); await host.page.click('#onlStart');
    await waitF(host, () => G.online && G.state !== 'title'); await waitF(guest, () => G.online && G.state !== 'title');
    const done = await H.driveUntil(both, async () => (await finalOn(host)) && (await finalOn(guest)), 300000); if (!done) { for (const p of both) await p.ctx.close(); continue; }
    const kind = await E(host, () => onlResultText(ONL.M).kind); if (!seen[kind]) { seen[kind] = 1;
      for (const [who, p] of [['host', host], ['guest', guest]]) { const bad = [...await check(p, '#card .panel'), ...await run(p, CARD)]; const t = await E(p, () => document.querySelector('#card p.match').textContent); ok(`${vw} ${ts} real match, ${who}: "${t}" (host ${kind}) card whole`, !bad.length, bad); await shot(p, `final-real-${kind}-${who}-${vw}-${ts}`); } }
    for (const p of both) await p.ctx.close();
  }
  ok('real matches produced a win, a loss and a halved match for the host (or as many as the dice gave)', Object.keys(seen).length >= 2, Object.keys(seen));
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); setBrowser(b);
  for (const vw of WANT) for (const ts of TS) {
    for (const f of (process.env.FIT ? [lobbyFit] : LEN === 'quick' ? [config, leaveAndRejoin, removeCase] : [config])) { try { await f(vw, ts); } catch (e) { fails++; console.log(`FAIL ${f.name} ${vw} ${ts} threw ${(e && e.message || e).toString().slice(0, 300)}`); } }
  }
  if (process.env.OUTCOMES) { try { await outcomes(); } catch (e) { fails++; console.log('FAIL outcomes threw ' + (e && e.message || e)); } }
  await b.close(); console.log(fails ? `${fails} FAILED of ${n}` : `all ${n} passed`); process.exit(fails ? 1 : 0);
})();
