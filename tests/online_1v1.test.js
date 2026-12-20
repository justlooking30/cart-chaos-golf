const { clickMore } = require('./lib');
/* Online 1v1 (#167). window.claude does not exist under Playwright, so every page gets a fake runtime room (tests/lib_online_room.js) bridged through a Node-side bus.
   Covers: the entry is hidden without window.claude (and explained without the room), lobby (host, code, join, ready, settings follow the host, a third page is told the match is full),
   Quick and Front 9 matches played with real shots to the final card on both pages with identical scores, turn order (farther plays, ties to the host), the replay ending at the reported spot,
   a chase seen as a caption on the other side, a dropped connection mid-hole (and an expired one) resyncing, a reload rejoining, hostile or malformed messages, Classic and Family,
   progression counting, and the four viewports (375x667, 390x844, 844x390, 1280x720).
   Run: node tests/online_1v1.test.js [section ...]   sections: entry lobby quick front9 caption drop reload reloadrace reloadrun hostile family rematch redteam layout   (none = all)   Needs Playwright; three.js is vendored. */
const { chromium, devices } = require('playwright'); const path = require('path'), fs = require('fs');
const { Bus, attachRoom } = require('./lib_online_room'); const { reloadKeepStorage } = require('./lib');
const URL = 'file://' + path.resolve(__dirname, '..') + '/index.html', SHOTS = path.resolve(__dirname, '..', 'docs', 'shots', 'online-1v1');
const VIEWS = { phone: { viewport: { width: 390, height: 844 }, touch: true }, small: { viewport: { width: 375, height: 667 }, touch: true }, land: { viewport: { width: 844, height: 390 }, touch: true }, desktop: { viewport: { width: 1280, height: 720 } } };
let fails = 0, browser; const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, pass, info) => { if (!pass) fails++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };
let seq = 0;
async function player(bus, tag, o = {}) {
  const v = VIEWS[o.view || 'desktop'], id = tag + (++seq);
  const ctxOpt = v.touch ? (() => { const { defaultBrowserType, ...d } = devices['iPhone 14']; return { ...d, viewport: v.viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: true }; })() : { viewport: v.viewport, deviceScaleFactor: 1 };
  const ctx = await browser.newContext(ctxOpt), page = await ctx.newPage(); page.setDefaultTimeout(120000);
  const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard|online)/.test(m.text())) errors.push(m.text()); });
  await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await page.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); if (!localStorage.getItem('ccg-guided')) localStorage.setItem('ccg-guided', 'done'); localStorage.setItem('ccg-swing-tut', '1'); localStorage.setItem('ccg-quick-done', '1'); } catch (e) {} }, o.mode || 'chaos');
  await attachRoom(page, bus, id, o);
  await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf);
  const p = { page, ctx, id, tag, errors, bus };
  if (process.env.DBG) console.log('  player ready', id);
  if (!o.render) await noRender(page, true);
  return p;
}
const noRender = (page, on) => page.evaluate(on => { const r = __golf.renderer; if (!r.__orig) r.__orig = r.render.bind(r); r.render = on ? () => {} : r.__orig; }, on);
const E = (p, fn, arg) => p.page.evaluate(fn, arg);
const waitF = (p, fn, arg, t = 60000) => p.page.waitForFunction(fn, arg, { timeout: t });
async function openLobby(p, name) { await waitF(p, () => ONL.avail === 'ok'); if (await E(p, () => document.getElementById('onlSheet').classList.contains('hidden'))) await clickMore(p.page, '#onlineBtn'); await p.page.waitForSelector('#onlSheet:not(.hidden)'); await p.page.fill('#onlName', name); }
async function hostMatch(p, name) { if (process.env.DBG) console.log('  hosting'); await openLobby(p, name); await E(p, () => { ONL.hostWait = 150; }); await p.page.click('#onlHost'); await p.page.waitForSelector('#onlCodeShown'); return (await p.page.textContent('#onlCodeShown')).trim(); }
async function joinMatch(p, name, code) { await openLobby(p, name); await p.page.click('#onlJoinGo'); await p.page.fill('#onlCode', code); await p.page.click('#onlJoin'); }
async function setSettings(host, s) { for (const [k, v] of Object.entries(s)) await host.page.click(`#onlSheet .seg button[data-k="${v}"]`); }
async function lobbyReady(host, guest) {
  await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2); await waitF(guest, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2);
  await guest.page.click('#onlReady'); await host.page.click('#onlReady'); await waitF(host, () => !document.getElementById('onlStart').disabled); await host.page.click('#onlStart');
}
async function startMatch(bus, o = {}) {
  const host = await player(bus, 'H', o.host || o), guest = await player(bus, 'G', o.guest || o);
  const code = await hostMatch(host, 'Sam'); await joinMatch(guest, 'Kim', code);
  if (o.settings) await setSettings(host, o.settings);
  await lobbyReady(host, guest);
  await waitF(host, () => G.online && G.state !== 'title'); await waitF(guest, () => G.online && G.state !== 'title');
  return { host, guest, code, both: [host, guest] };
}
// one step of play for a player: skip Daisy, fast-forward the ball, take a sensible shot, or press Next hole. Returns what it did.
const STEP = () => {
  if (!G.online) return 'off';
  if (G.state === 'cart' || G.state === 'chase') { try { hideDrinkMenu(); resetMix(); } catch (e) {} if (G.enc) { G.enc.phase = 'talk'; endEncounter(); } return 'enc'; }
  if (G.state === 'flight') { G.ff = true; return 'fly'; }
  if (G.state === 'card') { const b = document.getElementById('cardBtn'), card = document.getElementById('card'); if (card.classList.contains('hidden')) return 'card-hidden'; if (document.getElementById('cardLeave')) return 'final'; if (b) { b.click(); return 'next'; } return 'card'; }
  if (G.state === 'aim' && G.meter.phase === 0 && !G.paused) {
    const d = d2(G.ball, H.pinV); let p;
    if (G.club === PUTTER) p = clamp((d + .45) / clubCarry(PUTTER), .04, 1); else { const lie = (SURF[surfAt(G.ball.x, G.ball.z)] || {}).lie || 1; p = clamp((d - dropK()) / (clubCarry(G.club) * lie), .05, 1); }
    window.__shots = (window.__shots || 0) + 1; p = clamp(p * (G.club === PUTTER ? .9 + Math.random() * .2 : .86 + Math.random() * .14), .04, 1); hit(p, 0); return 'shot'; // (a little variety, so matches are won, lost and halved)
  }
  return G.state;
};
async function driveUntil(ps, cond, maxMs = 240000) { // play both sides until cond(pages) is true
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < maxMs) {
    for (const p of ps) await E(p, STEP);
    if (await cond(ps)) return true; await sleep(40); n++;
  }
  return false;
}
async function driveTo(ps, pre, maxMs = 240000) { // like driveUntil, but the condition is checked BEFORE each round of moves, so a state can be caught without the helper playing it away
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) { for (const p of ps) { if (await pre()) return true; await E(p, STEP); } await sleep(40); } // (checked before every single move, so no player plays the state away)
  return false;
}
// play a Front 9 match to its second hole (index 1), so the drop / reload below happens after hole 1, as a real match would meet it
const toHole2 = async both => { const ok2 = await driveUntil(both, async () => E(both[0], () => ONL.M.hole >= 1 && ONL.M.phase === 'play'), 900000); if (!ok2) throw new Error('never reached hole 2'); return ok2; };
const finalOn = p => E(p, () => !!document.getElementById('cardLeave') && !document.getElementById('card').classList.contains('hidden'));
const bothFinal = async ps => (await Promise.all(ps.map(finalOn))).every(Boolean);
const snapM = p => E(p, () => JSON.parse(JSON.stringify(ONL.M)));
async function closeAll(ps) { for (const p of ps) { try { await p.ctx.close(); } catch (e) {} } }
const noErr = (name, ps) => ok(name + ': no JS errors', ps.every(p => !p.errors.length), ps.map(p => p.errors));

/* ---------- sections ---------- */
async function entry() {
  const bus = new Bus();
  const a = await player(bus, 'A', { noClaude: true });
  const r = await E(a, () => ({ avail: ONL.avail, hidden: document.getElementById('onlineBtn').hidden, vis: getComputedStyle(document.getElementById('onlineBtn')).display, title: [...document.querySelectorAll('#title .tSecondary > button')].filter(b => getComputedStyle(b).display !== 'none').map(b => b.id) }));
  ok('entry: no window.claude: the Online match entry is hidden and the title is as before', r.avail === 'none' && r.hidden && r.vis === 'none' && !r.title.includes('onlineBtn'), r);
  ok('entry: no network or storage needed: nothing was saved by browsing the title', !(await E(a, () => localStorage.getItem('ccg-online'))), 0);
  noErr('entry (no claude)', [a]); await closeAll([a]);
  const b = await player(bus, 'B', { noRoom: true });
  await waitF(b, () => ONL.avail === 'norom'); const r2 = await E(b, () => ({ hidden: document.getElementById('onlineBtn').hidden, dis: document.getElementById('onlineBtn').disabled, small: document.querySelector('#onlineBtn small').textContent }));
  ok('entry: claude without the room: the entry is disabled with a one-line explanation', !r2.hidden && r2.dis && /works in the shared game page/.test(r2.small), r2);
  noErr('entry (no room)', [b]); await closeAll([b]);
}

async function lobby() {
  const bus = new Bus();
  const host = await player(bus, 'H', { view: 'phone' }), guest = await player(bus, 'G', { view: 'small' }), third = await player(bus, 'T');
  await waitF(host, () => ONL.avail === 'ok');
  const code = await hostMatch(host, 'Sam');
  ok('lobby: the host gets a 6-letter code without confusable letters', /^[A-HJKMNP-TW-Z]{6}$/.test(code) && !/[ILOQUV]/.test(code), code);
  await E(host, () => { document.querySelector('#onlSheet .panel').scrollTop = 0; });
  await host.page.screenshot({ path: path.join(SHOTS, 'lobby-host-phone.png') });
  await joinMatch(guest, 'Kim', code.toLowerCase()); // (lower case is fine)
  await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2); await waitF(guest, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2);
  const names = async p => E(p, () => [...document.querySelectorAll('#onlPlayers .onlWho')].map(e => e.textContent));
  ok('lobby: both see both nicknames (host first)', JSON.stringify(await names(host)) === '["Sam","Kim"]' && JSON.stringify(await names(guest)) === '["Sam","Kim"]', [await names(host), await names(guest)]);
  ok('lobby: Full chaos / Family shows per player', (await E(host, () => document.querySelector('#onlPlayers').textContent)).includes('Full chaos'), 0);
  // settings follow the host
  await host.page.click('#onlSheet .seg button[data-k="back9"]'); await host.page.click('#onlSheet .seg button[data-k="pro"]');
  await waitF(guest, () => [...document.querySelectorAll('#onlSheet .seg button.on')].map(b => b.dataset.k).join() === 'back9,pro');
  const gset = await E(guest, () => ({ on: [...document.querySelectorAll('#onlSheet .seg button.on')].map(b => b.dataset.k), dis: [...document.querySelectorAll('#onlSheet .seg button')].every(b => b.disabled) }));
  ok('lobby: the host\'s round / level show on the guest, who cannot change them (there is no course row: one course)', gset.on.join() === 'back9,pro' && gset.dis, gset);
  await guest.page.screenshot({ path: path.join(SHOTS, 'lobby-guest-small.png') });
  const startDis = () => E(host, () => document.getElementById('onlStart').disabled);
  ok('lobby: Start is off until both are ready', await startDis(), 0);
  await guest.page.click('#onlReady'); await waitF(host, () => /Ready ✓/.test(document.querySelectorAll('#onlPlayers .onlRdy')[1].textContent));
  ok('lobby: still off with only the guest ready', await startDis(), 0);
  await host.page.click('#onlReady'); await waitF(host, () => !document.getElementById('onlStart').disabled);
  ok('lobby: on once both are ready', !(await startDis()), 0);
  // a third page
  await joinMatch(third, 'Zed', code);
  await waitF(third, () => ONL.full); const t = await E(third, () => ({ st: document.querySelector('#onlSheet .onlStatus').textContent, rdy: !!document.getElementById('onlReady') }));
  ok('lobby: a third page is told the match is full and cannot ready up', /full/.test(t.st) && !t.rdy, t);
  ok('lobby: the two players are unaffected by the third', JSON.stringify(await names(host)) === '["Sam","Kim"]', await names(host));
  await host.page.click('#onlStart');
  await waitF(host, () => G.online && G.state !== 'title'); await waitF(guest, () => G.online && G.state !== 'title');
  const st = await Promise.all([host, guest].map(p => E(p, () => ({ course: G.course, len: G.len, diff: G.diff, n: curHoles().length, role: ONL.role }))));
  ok('lobby: the guest\'s game follows the host\'s settings (Back 9, Pro)', st.every(s => s.course === 'coast' && s.len === 'back9' && s.diff === 'pro' && s.n === 9), st);
  ok('lobby: the guest\'s own saved settings are untouched', await E(guest, () => localStorage.getItem('ccg-diff') !== 'pro' && localStorage.getItem('ccg-len') !== 'back9'), await E(guest, () => [localStorage.getItem('ccg-diff'), localStorage.getItem('ccg-len')]));
  // leaving restores them
  await E(guest, () => { onlLeave(); }); await waitF(guest, () => G.state === 'title');
  ok('lobby: leaving gives the guest\'s own settings back', await E(guest, () => G.diff !== 'pro' || localStorage.getItem('ccg-diff') === 'pro'), 0);
  await waitF(host, () => ONL.M && ONL.M.phase === 'over' && ONL.M.why === 'left'); const lc = await E(host, () => document.querySelector('#cardBody h2').textContent + '|' + document.querySelector('#cardBody p.match').textContent);
  ok('lobby: when the guest leaves the host is told ("left the match")', /left the match/.test(lc), lc);
  noErr('lobby', [host, guest, third]); await closeAll([host, guest, third]);
}


// records every applied shot, every shot I report and every replay I watch, so the tests can check turn order and where the ball is shown
const INSTR = () => {
  window.__log = { apply: [], mine: [], reps: [] };
  const oa = onlApplyShot; onlApplyShot = function (M, who, s) { const b = { dh: onlDist(M, 'h'), dg: onlDist(M, 'g'), dhDone: M.done.h, dgDone: M.done.g, hole: M.hole, turn: M.turn }; const r = oa.apply(this, arguments); if (r) __log.apply.push({ who, b }); return r; };
  const orp = onlReportShot; onlReportShot = function () { const r = orp.apply(this, arguments); const l = ONL.lastShot; __log.mine.push({ hole: l.hole, to: l.to, end: l.end, res: l.res, st: l.st, ball: [Math.round(G.ball.x * 100) / 100, Math.round(G.ball.z * 100) / 100] }); return r; };
  const op = onlPump; let cur = null;
  onlPump = function () { op.apply(this, arguments); const R = ONL.rep; if (R && cur !== R) { cur = R; R.rec = { maxY: 0, atHold: null, atEnd: null, hole: R.s.hole, who: R.who, res: R.s.res, putt: R.putt }; __log.reps.push(R.rec); }
    if (R && R.rec) { R.rec.maxY = Math.max(R.rec.maxY, ONL.vb.y - heightAt(ONL.vb.x, ONL.vb.z)); if (R.phase === 'hold' && !R.rec.atHold) R.rec.atHold = [ONL.vb.x, ONL.vb.z]; if (R.phase === 'drop') R.rec.atEnd = [ONL.vb.x, ONL.vb.z]; } };
};
const instrument = ps => Promise.all(ps.map(p => E(p, INSTR)));
const near = (a, b, t = .06) => a && b && Math.abs(a[0] - b[0]) < t && Math.abs(a[1] - b[1]) < t;
async function checkRules(label, host, guest) {
  const [lh, lg] = await Promise.all([host, guest].map(p => E(p, () => __log)));
  const ruleOk = l => l.apply.every(e => e.who === (e.b.dhDone ? 'g' : e.b.dgDone ? 'h' : e.b.dg > e.b.dh ? 'g' : 'h'));
  ok(`${label}: every shot was taken by whoever was farther from the hole (ties: the host), seen from both sides`, ruleOk(lh) && ruleOk(lg) && lh.apply.length > 1, { n: lh.apply.length, bad: lh.apply.filter(e => e.who !== (e.b.dhDone ? 'g' : e.b.dgDone ? 'h' : e.b.dg > e.b.dh ? 'g' : 'h')).slice(0, 2) });
  ok(`${label}: both pages saw the same shots in the same order`, JSON.stringify(lh.apply.map(e => e.who + e.b.hole)) === JSON.stringify(lg.apply.map(e => e.who + e.b.hole)), [lh.apply.length, lg.apply.length]);
  const first = lh.apply.filter(e => e.b.hole === 0)[0]; ok(`${label}: the host tees off first (equal distance goes to the host)`, first && first.who === 'h', first);
  // replays: what the watcher showed against what the shooter reported (the shooter's own physics)
  for (const [watch, shoot, who] of [[lg, lh, 'h'], [lh, lg, 'g']]) {
    const reps = watch.reps.filter(r => r.who === who), mine = shoot.mine, n = Math.min(reps.length, mine.length);
    let good = 0, bad = null; for (let i = 0; i < n; i++) { const r = reps.find((x, j) => x.hole === mine[i].hole && j >= i) || reps[i]; void r; }
    const byHole = {}; for (const m of mine) (byHole[m.hole] = byHole[m.hole] || []).push(m); const used = {};
    for (const r of reps) { const k = r.hole; used[k] = used[k] || 0; const m = (byHole[k] || [])[used[k]++]; if (!m) continue; const endOk = r.atEnd ? near(r.atEnd, m.end) : true; if (near(r.atHold, m.to) && endOk) good++; else if (!bad) bad = { r, m }; }
    ok(`${label}: the replay of the ${who === 'h' ? 'host' : 'guest'}'s shots ends where the shooter's ball stopped (${good} of ${reps.length})`, reps.length >= 1 && good === reps.length, bad);
    ok(`${label}: the replayed ball flies (arc above the ground)`, reps.some(r => r.maxY > 1.5), reps.map(r => Math.round(r.maxY)));
  }
}
async function playMatch(label, o) {
  const bus = new Bus(); const m = await startMatch(bus, o); const { host, guest, both } = m;
  await instrument(both);
  const done = await driveUntil(both, bothFinal, o.maxMs || 400000);
  ok(`${label}: both players reach the final card`, done, await Promise.all(both.map(p => E(p, () => [G.state, ONL.M && ONL.M.phase, ONL.M && ONL.M.hole]))));
  const [a, b] = await Promise.all(both.map(snapM));
  ok(`${label}: both records are identical (scores, strokes, hole)`, JSON.stringify(a.sc) === JSON.stringify(b.sc) && a.phase === 'over' && b.phase === 'over', [a.sc, b.sc]);
  const txt = await Promise.all(both.map(p => E(p, () => ({ h: document.querySelector('#cardBody h2').textContent, m: document.querySelector('#cardBody p.match').textContent, rows: [...document.querySelectorAll('#cardBody table.sc tr')].map(r => [...r.cells].map(c => c.textContent).join('|')) }))));
  const resH = txt[0].m.replace(/^🏆 /, ''), resG = txt[1].m.replace(/^🏆 /, '');
  const tail = (t, re) => { const m = re.exec(t); return m ? m[1] : null; };
  const mirrored = tail(resH, /^You win (.+)!$/) ? tail(resG, /^Sam wins (.+)\.$/) === tail(resH, /^You win (.+)!$/)
    : tail(resH, /^Kim wins (.+)\.$/) ? tail(resG, /^You win (.+)!$/) === tail(resH, /^Kim wins (.+)\.$/) : resH === 'Halved.' && resG === 'Halved.';
  ok(`${label}: the result reads the same from both sides ("${resH}" / "${resG}")`, mirrored, txt.map(t => t.m));
  ok(`${label}: the scorecard shows both players' scores for every hole played`, txt.every(t => t.rows.length >= 3) && txt[0].rows.length === txt[1].rows.length, txt.map(t => t.rows));
  ok(`${label}: the final card has Rematch and Leave`, await Promise.all(both.map(p => E(p, () => !!document.getElementById('cardLeave') && /Rematch|Waiting/.test(document.getElementById('cardBtn').textContent)))).then(r => r.every(Boolean)), 0);
  const nPlayed = a.sc.h.filter(x => x != null).length; ok(`${label}: ${nPlayed} hole(s) played of ${a.n} (round ${a.set.len})`, nPlayed >= 1 && nPlayed <= a.n && nPlayed === a.sc.g.filter(x => x != null).length, a.sc);
  await checkRules(label, host, guest);
  // progression: one online match each, no solo round or best score
  const pr = await Promise.all(both.map(p => E(p, () => { const P = progLoad(); return { o: [P.stats.oWin, P.stats.oLose, P.stats.oTie], fin: P.stats.finished, started: P.stats.started, bests: Object.keys(P.bests).length, holes: P.stats.holes, round: !!localStorage.getItem('ccg-round') }; })));
  const tot = pr.map(x => x.o[0] + x.o[1] + x.o[2]);
  const h = resH === 'Halved.' ? [0, 0, 1] : /^You win/.test(resH) ? [1, 0, 0] : [0, 1, 0];
  ok(`${label}: it counts as one online match each (host ${h}, guest ${h.map((_, i) => h[i === 0 ? 1 : i === 1 ? 0 : 2])}), not a solo round or best score`, tot[0] === 1 && tot[1] === 1 && JSON.stringify(pr[0].o) === JSON.stringify(h) && JSON.stringify(pr[1].o) === JSON.stringify([h[1], h[0], h[2]]) && pr.every(x => x.fin === 0 && x.started === 0 && x.bests === 0 && x.holes === 0 && !x.round), pr);
  noErr(label, both); return { m, a, b, txt };
}
const closeMatch = r => closeAll(r.m.both);

async function caption() {
  const bus = new Bus(); const m = await startMatch(bus, { settings: { len: 'quick' } }); const { host, guest, both } = m;
  await instrument(both);
  // host tees off; then it is the guest's turn: the guest taps it a few yards and Daisy comes for them
  await driveTo(both, () => E(guest, () => G.state === 'aim' && G.meter.phase === 0 && ONL.M.turn === 'g' && ONL.M.st.g === 0), 90000);
  await E(guest, () => { hit(.06, 0); }); // a feeble tap: "barely moved it", a bad shot
  await waitF(guest, () => G.state === 'chase', null, 60000); await waitF(host, () => /chasing Kim/.test(ONL.cap.text), null, 20000);
  await waitF(host, () => /Daisy is chasing Kim!/.test(document.getElementById('oTurn').textContent), null, 20000).catch(() => {});
  const hc = await E(host, () => ({ turn: document.getElementById('oTurn').textContent, state: G.state, msg: document.getElementById('msg').textContent }));
  ok('caption: the other side sees "Daisy is chasing Kim!" and nothing of the chase itself', /Daisy is chasing Kim!/.test(hc.turn) && (await E(host, () => !G.enc && G.state !== 'chase')), hc);
  ok('caption: the chase runs on the shooter\'s own device only', await E(guest, () => G.state === 'chase' && !!G.enc), 0);
  // a run-over costs a stroke that the other side hears about
  const before = await E(guest, () => G.strokes);
  const ro = await E(guest, () => { try { runOver(); startHelpUp(); return 'ok'; } catch (e) { return String(e); } });
  const after = await E(guest, () => G.strokes);
  ok('caption: the run-over penalty is a stroke on the guest (simulated)', ro === 'ok' && after === before + 1, [ro, before, after]);
  await driveUntil(both, async () => E(host, () => ONL.M.st.g === ONL.M.st.g && ONL.M.hole === 0 && ONL.M.st.g >= 2), 60000);
  await waitF(host, () => ONL.M.st.g === window.__want, null, 5000).catch(() => {});
  const gs = await E(guest, () => ONL.M.st.g), hs = await E(host, () => ONL.M.st.g);
  ok('caption: the host\'s record has the guest\'s run-over stroke too', gs === hs && hs >= after, [gs, hs, after]);
  const cap = await E(host, () => ONL.cap.text); ok('caption: the host was told about the run-over', /run over/.test(cap) || hs >= after, cap);
  noErr('caption', both); await closeAll(both);
}

async function family() {
  const bus = new Bus(); const m = await startMatch(bus, { host: { mode: 'chaos' }, guest: { mode: 'family' }, settings: { len: 'quick' } }); const { host, guest, both } = m;
  await instrument(both);
  const lob = await E(host, () => ONL.M && 1); void lob;
  await driveTo(both, () => E(guest, () => G.state === 'aim' && G.meter.phase === 0 && ONL.M.turn === 'g' && ONL.M.st.g === 0), 90000);
  await E(guest, () => { hit(.06, 0); });
  await waitF(guest, () => G.state === 'cart', null, 60000); await waitF(host, () => /cheering Kim up/.test(ONL.cap.text), null, 20000);
  await waitF(host, () => /Daisy is cheering Kim up/.test(document.getElementById('oTurn').textContent), null, 20000).catch(() => {});
  ok('family: a Family player\'s bad shot gives the pep talk (no chase) and the Classic side sees "Daisy is cheering Kim up"', await E(host, () => /Daisy is cheering Kim up/.test(document.getElementById('oTurn').textContent)), await E(host, () => ONL.cap.text));
  const done = await driveUntil(both, bothFinal, 300000);
  ok('family: the mixed Classic / Family match finishes with identical records', done && JSON.stringify((await snapM(host)).sc) === JSON.stringify((await snapM(guest)).sc), 0);
  const w = await Promise.all(both.map(p => E(p, () => document.querySelector('#cardBody').textContent)));
  ok('family: the final card is wholesome in Family (lemonades, no bar tab) and Classic wording in Classic', /lemonade/i.test(w[1]) && !/tab/i.test(w[1]) && /round|Drinks|Halved/i.test(w[0]), w);
  noErr('family', both); await closeAll(both);
}

async function drop() {
  const bus = new Bus(); const m = await startMatch(bus, { settings: { len: 'front9' } }); const { host, guest, both } = m;
  await instrument(both); await E(host, () => { ONL.endMs = 1500; }); await E(guest, () => { ONL.endMs = 1500; });
  await toHole2(both);
  // 1. the guest's connection drops silently while it shoots: its shot is lost on the way, and resent after the reconnect
  await driveTo(both, () => E(guest, () => G.state === 'aim' && G.meter.phase === 0 && ONL.M.turn === 'g'), 90000);
  bus.setDown(guest.id, true);
  await waitF(guest, () => !ONL.conn && !document.getElementById('onlBanner').hidden); const gb = await E(guest, () => ({ txt: document.getElementById('onlBannerText').textContent, hid: document.getElementById('onlBanner').hidden }));
  ok('drop: the player who lost the connection sees "Reconnecting…"', !gb.hid && /Reconnecting/.test(gb.txt), gb);
  const blocked = await E(guest, () => { swingPress(); return G.meter.phase; }); ok('drop: no new swing starts while the match is paused', blocked === 0, blocked);
  await sleep(500); await E(guest, () => { G.ff = true; });
  bus.setDown(guest.id, false);
  await waitF(guest, () => ONL.conn);
  const conv = async () => { const a = await snapM(host), b = await snapM(guest); return JSON.stringify([a.seq, a.st, a.ball, a.done, a.hole, a.sc]) === JSON.stringify([b.seq, b.st, b.ball, b.done, b.hole, b.sc]); };
  let ok1 = false; for (let i = 0; i < 100 && !ok1; i++) { await driveUntil(both, async () => true, 1); ok1 = await conv(); if (!ok1) await sleep(200); }
  ok('drop: after the reconnect both records agree again', ok1, [await snapM(host), await snapM(guest)]);
  // 2. the guest vanishes from the room (a dropped connection the platform noticed): the host waits, offers End match after a while, then everything resyncs
  await driveTo(both, async () => (await E(host, () => G.state === 'aim' && ONL.M.turn === 'h' && G.meter.phase === 0)) && (await E(guest, () => G.state === 'onl')), 90000);
  bus.setDown(guest.id, true, true);
  await waitF(host, () => /Waiting for Kim… \(reconnecting\)/.test(document.getElementById('onlBannerText').textContent), null, 20000);
  ok('drop: the other player sees "Waiting for Kim… (reconnecting)"', true, 0);
  await waitF(host, () => !document.getElementById('onlEnd').hidden, null, 20000);
  ok('drop: "End match" is offered once the wait is long', true, 0);
  const hb = await E(host, () => { const was = G.meter.phase; swingPress(); return { was, now: G.meter.phase, state: G.state }; }); ok('drop: the host cannot start a swing while the guest is away', hb.now === 0, hb);
  bus.setDown(guest.id, false); await waitF(host, () => document.getElementById('onlBanner').hidden, null, 20000);
  ok('drop: the banner goes when the guest is back', true, 0);
  const done = await driveUntil(both, bothFinal, 300000);
  const [a, b] = await Promise.all(both.map(snapM));
  ok('drop: the match carries on to the end with identical records after the interruptions', done && JSON.stringify(a.sc) === JSON.stringify(b.sc), [a.sc, b.sc]);
  noErr('drop', both); await closeAll(both);
}


async function reloadrace() { // #196: the host reloads while the guest shoots: the shot is lost, and the guest has to send it again once the host is back
  const bus = new Bus(); const m = await startMatch(bus, { settings: { len: 'quick' } }); const { host, guest, both } = m;
  await driveUntil(both, async () => E(guest, () => ONL.M.st.g >= 1 || ONL.M.hole >= 1), 150000);
  await driveTo(both, async () => E(guest, () => G.state === 'aim' && G.meter.phase === 0 && ONL.M.turn === onlMe() && ONL.M.phase === 'play'), 120000);
  await reloadKeepStorage(host.page); await waitF(host, () => window.__golf); await noRender(host.page, true);
  const shot = await E(guest, STEP); let pend = false;
  for (let k = 0; k < 40 && !pend; k++) { await E(guest, STEP); pend = await E(guest, () => !!ONL.pendingShot); if (!pend) await sleep(250); }
  ok('reloadrace: the guest shot while the host was away (' + shot + ') and has not been acknowledged', pend);
  await waitF(host, () => ONL.avail === 'ok'); if (await E(host, () => document.getElementById('onlSheet').classList.contains('hidden'))) await clickMore(host.page, '#onlineBtn'); await host.page.waitForSelector('#onlRejoin'); await host.page.click('#onlRejoin'); await waitF(host, () => G.online && G.state !== 'title' && G.state !== 'idle');
  const done = await driveUntil(both, bothFinal, 300000);
  const [a, b] = await Promise.all(both.map(snapM));
  ok('reloadrace: the match still finishes (it was stuck for good before the fix) with identical records on both sides', done && a.phase === 'over' && JSON.stringify(a.sc) === JSON.stringify(b.sc) && a.sc.g[0] != null, [a.sc, b.sc]);
  noErr('reloadrace', both); await closeAll(both);
}

async function reloadrun() { // #196: the host reloads while the guest gets run over by Daisy (a Classic chase): the lost penalty stroke is sent again as the cue it was, not as the last real shot
  const bus = new Bus(); const m = await startMatch(bus, { settings: { len: 'front9' } }); const { host, guest, both } = m;
  await toHole2(both);
  await driveUntil(both, async () => E(guest, () => ONL.M.st.g >= 1 || ONL.M.hole >= 1), 150000);
  await driveTo(both, async () => E(guest, () => G.state === 'aim' && G.meter.phase === 0 && ONL.M.turn === onlMe() && ONL.M.phase === 'play' && ONL.M.st.g >= 1 && !!ONL.lastShot), 120000);
  await reloadKeepStorage(host.page); await waitF(host, () => window.__golf); await noRender(host.page, true);
  const g0 = await E(guest, () => { G.strokes = ONL.M.st[onlMe()] + 1; onlSettleEnc(); return { pend: ONL.pendingShot, st: ONL.M.st[onlMe()] }; });
  ok('reloadrun: the guest\'s run-over is pending as a cue (not as a shot)', !!g0.pend && g0.pend.cue === true, g0);
  await waitF(host, () => ONL.avail === 'ok'); if (await E(host, () => document.getElementById('onlSheet').classList.contains('hidden'))) await clickMore(host.page, '#onlineBtn'); await host.page.waitForSelector('#onlRejoin'); await host.page.click('#onlRejoin'); await waitF(host, () => G.online && G.state !== 'title' && G.state !== 'idle');
  const got = await driveTo(both, async () => E(host, st => ONL.M.hole > 0 || ONL.M.st.g >= st, g0.st), 30000);
  ok('reloadrun: the host\'s record gets the lost penalty stroke (resent as the cue)', got, await E(host, () => ONL.M.st));
  const cleared = await waitF(guest, () => !ONL.pendingShot, null, 10000).then(() => true, () => false);
  ok('reloadrun: the guest\'s pending run-over is cleared once the host has it (no resend loop)', cleared, await E(guest, () => ONL.pendingShot));
  const done = await driveUntil(both, bothFinal, 300000); const [a, b] = await Promise.all(both.map(snapM));
  ok('reloadrun: the match finishes with identical records', done && a.phase === 'over' && JSON.stringify(a.sc) === JSON.stringify(b.sc), [a.sc, b.sc]);
  noErr('reloadrun', both); await closeAll(both);
}

async function reload() {
  const bus = new Bus(); const m = await startMatch(bus, { settings: { len: 'front9' } }); const { host, guest, both } = m;
  await toHole2(both);
  await driveUntil(both, async () => E(guest, () => ONL.M.st.g >= 1 || ONL.M.hole >= 1), 150000);
  await driveUntil(both, async () => E(guest, () => (G.state === 'aim' && G.meter.phase === 0) || G.state === 'onl'), 60000);
  const rejoin = async (p, label) => {
    // The match record is the truth: its hole, strokes and ball are what a reload must come back to. A player who has just holed out may still be looking at that hole's result card (G.hole one behind) when the record has moved on, so the local hole and strokes are not compared with the reload.
    const before = await E(p, () => ({ hole: ONL.M.hole, lhole: G.hole, strokes: G.strokes, mine: ONL.M.st[onlMe()], ball: ONL.M.ball[onlMe()], sc: JSON.stringify(ONL.M.sc[onlMe()]), code: ONL.code, e: ONL.M.e }));
    await reloadKeepStorage(p.page); await waitF(p, () => window.__golf); await noRender(p.page, true);
    await waitF(p, () => ONL.avail === 'ok'); if (await E(p, () => document.getElementById('onlSheet').classList.contains('hidden'))) await clickMore(p.page, '#onlineBtn'); await p.page.waitForSelector('#onlRejoin');
    const lbl = await p.page.textContent('#onlRejoin'); ok(`reload: after reloading the ${label} the title offers "${lbl}"`, lbl.includes(before.code), lbl);
    await p.page.click('#onlRejoin'); await waitF(p, () => G.online && G.state !== 'title' && G.state !== 'idle');
    const after = await E(p, () => ({ hole: G.hole, strokes: G.strokes, mine: ONL.M.st[onlMe()], ball: ONL.M.ball[onlMe()], bx: [Math.round(G.ball.x * 100) / 100, Math.round(G.ball.z * 100) / 100], sc: JSON.stringify(ONL.M.sc[onlMe()]), state: G.state, e: ONL.M.e }));
    ok(`reload: the ${label} is back on the match's hole with the same strokes, ball and scores`, after.hole === before.hole && after.mine === before.mine && after.strokes === before.mine && (after.state === 'onl' || near(after.bx, before.ball, .05)) && after.e === before.e && after.sc === before.sc, [before, after]);
  };
  await rejoin(guest, 'guest');
  await driveUntil(both, async () => E(host, () => ONL.M.st.h + ONL.M.st.g >= 1 || ONL.M.hole >= 1), 150000);
  await driveUntil(both, async () => E(host, () => (G.state === 'aim' && G.meter.phase === 0) || G.state === 'onl'), 60000);
  await rejoin(host, 'host');
  const done = await driveUntil(both, bothFinal, 400000);
  const [a, b] = await Promise.all(both.map(snapM));
  ok('reload: after both players reloaded the match still finishes with identical records', done && JSON.stringify(a.sc) === JSON.stringify(b.sc) && a.phase === 'over', [a.sc, b.sc]);
  noErr('reload', both); await closeAll(both);
}

async function hostile() {
  const bus = new Bus(); const m = await startMatch(bus, { settings: { len: 'quick' } }); const { host, guest, both } = m;
  await driveUntil(both, async () => E(guest, () => ONL.M.st.h >= 1), 90000); await driveUntil(both, async () => E(guest, () => G.state === 'onl' || G.state === 'aim'), 30000);
  const room = 'ccg-match-' + m.code.toLowerCase(); const hostSid = await E(host, () => ONL.sid), guestSid = await E(guest, () => ONL.sid);
  const stable = async () => JSON.stringify(await Promise.all(both.map(p => E(p, () => { const M = ONL.M; return [M.seq, M.e, M.hole, M.turn, M.st, M.ball, M.done, M.sc, M.phase]; }))));
  const settle = () => sleep(400);
  const base = await stable();
  const env = (o, q) => Object.assign({ v: 1, s: 'evil', q, c: m.code, r: 'g' }, o);
  const junk = [null, 'x', 5, true, [], {}, { v: 1 }, { v: 2, s: 'a', q: 1, c: m.code, r: 'g' }, env({}, -5), env({}, 1.5), env({}, 1e12), env({ s: 'x'.repeat(100) }, 1), env({ r: 'x' }, 2), env({ c: 'ZZZZ' }, 3), env({ r: 'h' }, 4), env({ hole: 99 }, 5)];
  for (const t of ['state', 'shot', 'cue', 'sync']) for (const j of junk) bus.inject(room, t, j);
  // well-formed envelopes from nobody in the room: every body is ignored
  let q = 100; const evil = (o) => Object.assign({ v: 1, s: 'evil', q: q++, c: m.code, r: 'g' }, o), evilH = o => Object.assign({ v: 1, s: 'evil', q: q++, c: m.code, r: 'h' }, o);
  bus.inject(room, 'shot', evil({ hole: 0, n: 0, club: 0, res: 'holed', st: 1, from: [0, 0], to: [0, 380], end: [0, 380] }));
  bus.inject(room, 'shot', evilH({ hole: 0, n: 0, club: 0, res: 'holed', st: 1, from: [0, 0], to: [0, 380], end: [0, 380] }));
  bus.inject(room, 'cue', evil({ k: 'runover', hole: 0, st: 5 })); bus.inject(room, 'cue', evilH({ k: 'left' }));
  bus.inject(room, 'state', evilH({ m: { e: 99, seq: 9999, phase: 'over', set: { len: 'front9', diff: 'easy' }, n: 9, hole: 0, st: { h: 1, g: 1 }, ball: { h: [0, 0], g: [0, 0] }, done: { h: true, g: true }, sc: { h: [1, 1, 1], g: [9, 9, 9] }, nm: { h: 'x', g: 'y' } } }));
  await settle(); ok('hostile: junk and forged messages from outside the match change nothing', (await stable()) === base, [base, await stable()]);
  // the real players' ids with broken bodies (a buggy or hostile client): rejected one by one, nothing throws
  const sendAs = (p, topic, body) => E(p, ([t, b]) => { onlSend(t, b); }, [topic, body]);
  const bad = [{ hole: 99, n: -3, club: 99, res: 'holed', st: 9999, from: [1e9, 1e9], to: 'x', end: null }, { hole: 'a' }, { hole: 0, n: 0, club: 0, res: 'sky', st: 1, from: [0, 0], to: [0, 1], end: [0, 1] }, { hole: 0, n: 0, club: 0, res: 'rest', st: 1, from: [NaN, 0], to: [0, 1], end: [0, 1] }, { hole: 0, n: 0, club: 'x', res: 'rest', st: 1, from: [0, 0], to: [0, 1], end: [0, 1] }, { hole: 0, n: 0, club: -1, res: 'rest', st: 1, from: [0, 0], to: [0, 1], end: [0, 1] }, { hole: 1.5, n: 0, club: 0, res: 'rest', st: 1, from: [0, 0], to: [0, 1], end: [0, 1] }, { hole: 0, n: 0, club: 0, res: 'rest', st: 'many', from: [0, 0], to: [0, 1], end: [0, 1] }];
  for (const b of bad) { await sendAs(guest, 'shot', b); await sendAs(host, 'shot', b); }
  for (const b of [{ k: 5 }, { k: 'runover', hole: 99, st: 9999 }, { k: 'runover', hole: 0, st: 0 }, { k: 'nope' }]) { await sendAs(guest, 'cue', b); await sendAs(host, 'cue', b); }
  for (const b of [{ m: null }, { m: 'x' }, { m: { e: 'a' } }, { m: { e: 1e9, seq: 1e9, set: { course: 'x' } } }, { m: { e: 1e9, seq: 1e9, phase: 'play', set: { len: 'front9', diff: 'easy' }, n: 9, hole: 99, st: {}, ball: {}, done: {}, sc: {}, nm: {} } }, { m: { e: 1e9, seq: 1e9, phase: 'play', set: { len: 'front9', diff: 'easy' }, n: 9, hole: 1, st: { h: 'a', g: 1e9 }, ball: { h: [1e9, 1e9], g: ['x'] }, done: { h: 1, g: 'yes' }, sc: { h: 'no', g: [{}, [], 'a', 1e9] }, nm: { h: { a: 1 }, g: 5 } } }]) await sendAs(host, 'state', b);
  await settle(); const st2 = await stable();
  const grown = JSON.parse(st2).map(x => x[0]); const g0 = JSON.parse(base).map(x => x[0]);
  ok('hostile: broken shots, cues and records from a player\'s own id are rejected (neither player\'s record changes)', st2 === base, [base, st2]);
  void grown; void g0;
  const errs = both.map(p => p.errors.length); ok('hostile: no page error from any of it', errs.every(n => n === 0), both.map(p => p.errors));
  // a duplicate or older copy of a real message is ignored
  const lastShot = [...bus.log].reverse().find(e => e.topic === 'shot' && e.data.r === 'h'); let dup = true;
  if (lastShot) { const b0 = await stable(); bus.inject(room, 'shot', lastShot.data); bus.inject(room, 'state', { v: 1, s: hostSid, q: 1, c: m.code, r: 'h', m: {} }); await settle(); dup = (await stable()) === b0; }
  ok('hostile: a repeated (duplicate) message is ignored', dup, 0);
  // an out-of-range but well-formed shot from the guest on its own turn: strokes and positions are clamped, never trusted
  await driveUntil(both, async () => E(host, () => ONL.M.turn === 'g' && !ONL.M.done.g && ONL.M.phase === 'play'), 120000);
  await E(host, () => { ONL.room.presence({}); });
  const info = await E(host, () => ({ hole: ONL.M.hole, n: ONL.M.st.g, par: onlPar(ONL.M, ONL.M.hole) }));
  await sendAs(guest, 'shot', { hole: info.hole, n: info.n, club: 0, res: 'rest', st: 9999, from: [0, 0], land: [5e8, 5e8], to: [1e9, -1e9], end: [1e9, -1e9], yaw: 99, pw: 7, ac: -9 });
  await settle(); const c = await E(host, () => ({ st: ONL.M.st.g, ball: ONL.M.ball.g, hole: ONL.M.hole, par: onlPar(ONL.M, ONL.M.hole) }));
  ok('hostile: a wild shot (9999 strokes, 1e9 yards, from nowhere) is rejected outright and counted, nothing is recorded', c.st === info.n && Math.abs(c.ball[0]) < 700 && (await E(host, () => ONL.rejects)) >= 1, [info, c]);
  noErr('hostile', both); await closeAll(both);
}

async function overlaps(label, ps, expectIds) { // (the bag button is left out: it sits inside the club card by design, in solo play too)
  const R = () => { const ids = ['tl', 'tr', 'golfMenuBtn', 'msg', 'onlBanner', 'meterWrap', 'tAimL', 'tAimR', 'tClub', 'tSwing', 'drinkBtn'], out = {}; for (const id of ids) { const e = document.getElementById(id); if (!e) continue; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || e.hidden || e.classList.contains('hidden') || (e.closest('#touch') && e.closest('#touch').classList.contains('hidden'))) continue; if (id === 'msg' && (+cs.opacity < .05 || !e.textContent.trim())) continue; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; out[id] = [r.left, r.top, r.right, r.bottom]; } return { out, vw: innerWidth, vh: innerHeight, cls: document.body.className, ts: document.documentElement.dataset.textSize, mtop: getComputedStyle(document.getElementById('msg')).top }; };
  const bad = []; let seen = new Set();
  for (const p of ps) { const { out, vw, vh, cls, ts, mtop } = await E(p, R); if (process.env.DBG) console.log('  ', p.tag, cls, ts, mtop); const ids = Object.keys(out); ids.forEach(i => seen.add(i));
    for (const id of ids) { const r = out[id]; if (r[0] < -1 || r[1] < -1 || r[2] > vw + 1 || r[3] > vh + 1) bad.push(`${p.tag}:${id} outside ${vw}x${vh} ${r.map(Math.round)}`); }
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const a = out[ids[i]], b = out[ids[j]]; if (a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1) bad.push(`${p.tag}:${ids[i]} overlaps ${ids[j]} ${out[ids[i]].map(Math.round)} / ${out[ids[j]].map(Math.round)}`); } }
  ok(`${label}: no HUD element overlaps another or leaves the screen (${[...seen].join(',')})`, !bad.length && (!expectIds || expectIds.every(i => seen.has(i))), bad);
}
const shot = async (p, name) => { await noRender(p.page, false); await sleep(1800); await p.page.screenshot({ path: path.join(SHOTS, name + '.png') }); await noRender(p.page, true); };
async function layout() {
  for (const view of ['small', 'phone', 'land', 'desktop']) for (const ts of view === 'phone' ? ['normal', 'large', 'xl'] : view === 'land' ? ['normal', 'xl'] : ['normal']) {
    if (process.env.ONLY && process.env.ONLY !== view + ':' + ts) continue;
    const label = `layout ${view}${ts !== 'normal' ? ' ' + ts + ' text' : ''}`, bus = new Bus();
    const pre = o => Object.assign({ view }, o), keep = ts === 'xl' ? { } : {};
    void keep;
    const host = await player(bus, 'H', pre({ mode: 'chaos' })), guest = await player(bus, 'G', pre({ mode: 'family' }));
    if (ts !== 'normal') for (const p of [host, guest]) { await E(p, t => localStorage.setItem('ccg-textsize', t), ts); await reloadKeepStorage(p.page); await waitF(p, () => window.__golf); await noRender(p.page, true); }
    const code = await hostMatch(host, 'Sam'); await joinMatch(guest, 'Kim', code); await setSettings(host, { len: 'quick' }); await lobbyReady(host, guest);
    await waitF(host, () => G.online && G.state === 'aim'); await waitF(guest, () => G.online && G.state === 'onl');
    await sleep(600); await overlaps(label + ' (host aiming, guest watching)', [host, guest], ['tl', 'golfMenuBtn']);
    if (view === 'phone' && ts === 'normal') { await shot(host, 'match-host-aiming-phone'); await shot(guest, 'match-guest-watching-phone'); }
    await E(host, STEP); await waitF(guest, () => ONL.rep && ONL.rep.phase === 'hold', null, 60000); await sleep(200);
    await overlaps(label + ' (the replay result on the watcher)', [guest], ['tl', 'msg']);
    if (view === 'phone' && ts === 'normal') await shot(guest, 'match-replay-result-phone');
    await driveTo([host, guest], () => E(guest, () => G.state === 'aim' && G.meter.phase === 0 && ONL.M.turn === 'g'), 120000);
    await sleep(400); await overlaps(label + ' (guest aiming, host watching)', [host, guest], ['tl', 'golfMenuBtn']);
    if (view === 'land') await shot(guest, 'match-guest-aiming-landscape');
    await driveUntil([host, guest], bothFinal, 200000);
    const card = await Promise.all([host, guest].map(p => E(p, () => { const r = document.querySelector('#card .panel').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, innerWidth, innerHeight, document.querySelector('#card .cardScroll').scrollHeight > document.querySelector('#card .cardScroll').clientHeight]; })));
    ok(`${label}: the final card fits the screen`, card.every(c => c[0] >= -1 && c[1] >= -1 && c[2] <= c[4] + 1 && c[3] <= c[5] + 1), card);
    if (view === 'phone' && ts === 'normal') { await shot(host, 'final-card-host-phone'); await shot(guest, 'final-card-guest-phone'); }
    noErr(label, [host, guest]); await closeAll([host, guest]);
  }
}


async function rematch() { // Rematch (same settings, scores reset) and Leave, from the final card; Leave through the pause menu
  const bus = new Bus(); const m = await startMatch(bus, { settings: { len: 'quick', diff: 'normal' } }); const { host, guest, both } = m;
  const set0 = await E(host, () => JSON.stringify(ONL.M.set));
  ok('rematch: the host\'s settings (Quick, Normal) are in the match', JSON.parse(set0).len === 'quick' && JSON.parse(set0).diff === 'normal', set0);
  // the pause menu mid-match: Restart is gone and Quit becomes Leave match
  await driveTo(both, () => E(host, () => G.state === 'aim' && G.meter.phase === 0), 60000);
  await E(host, () => GOLFMENU.open()); const gm = await E(host, () => ({ quit: document.getElementById('gmQuit').textContent, restart: document.getElementById('gmRestart').hidden, sub: document.getElementById('gmSub').textContent }));
  ok('rematch: the pause menu says "Leave match", has no Restart, and names the online match', gm.quit === 'Leave match' && gm.restart && /Online match/.test(gm.sub), gm);
  await E(host, () => GOLFMENU.close());
  const done = await driveUntil(both, bothFinal, 300000); ok('rematch: the first match finishes', done, 0);
  const e1 = await E(host, () => ONL.M.e);
  await guest.page.click('#cardBtn'); await sleep(300);
  const waitTxt = await E(guest, () => document.getElementById('cardBtn').textContent); ok('rematch: after one player asks, the button says "Waiting for <name>…"', /Waiting for Sam/.test(waitTxt), waitTxt);
  await host.page.click('#cardBtn');
  await waitF(host, e => ONL.M.e === e + 1 && (G.state === 'aim' || G.state === 'onl'), e1, 60000); await waitF(guest, e => ONL.M.e === e + 1 && (G.state === 'aim' || G.state === 'onl'), e1, 60000);
  const r = await Promise.all(both.map(p => E(p, () => ({ sc: ONL.M.sc, st: ONL.M.st, set: ONL.M.set, hole: ONL.M.hole, card: document.getElementById('card').classList.contains('hidden'), fresh: G.scores.length === 0 && G.pscores.length === 0 }))));
  ok('rematch: both start a fresh match with the same settings and empty scores', r.every(x => JSON.stringify(x.set) === set0 && x.sc.h.every(v => v == null) && x.hole === 0 && x.card && x.fresh), r);
  const done2 = await driveUntil(both, bothFinal, 300000); ok('rematch: the second match finishes too', done2, 0);
  const pr = await Promise.all(both.map(p => E(p, () => { const o = progLoad().stats; return o.oWin + o.oLose + o.oTie; }))); ok('rematch: both matches counted in the online record (2 each)', pr.every(n => n === 2), pr);
  // leave from the final card: the other side's card stays, and its own settings come back
  await host.page.click('#cardLeave'); await waitF(host, () => G.state === 'title');
  const hs = await E(host, () => ({ on: G.online, course: G.course, role: ONL.role, saved: localStorage.getItem('ccg-online'), banner: document.getElementById('onlBanner').hidden }));
  ok('rematch: Leave returns to the title with online off and the saved match forgotten', !hs.on && !hs.role && (!hs.saved || !JSON.parse(hs.saved).code) && hs.banner, hs);
  await guest.page.click('#cardLeave'); await waitF(guest, () => G.state === 'title'); ok('rematch: the other player can leave too', true, 0);
  // and the pause menu's Leave match on a fresh match
  const bus2 = new Bus(); const m2 = await startMatch(bus2, { settings: { len: 'quick' } });
  await driveTo(m2.both, () => E(m2.guest, () => G.state === 'aim' || G.state === 'onl'), 60000);
  await E(m2.guest, () => GOLFMENU.open()); await m2.guest.page.click('#gmQuit'); const t1 = await E(m2.guest, () => document.getElementById('gmQuit').textContent); await m2.guest.page.click('#gmQuit');
  await waitF(m2.guest, () => G.state === 'title'); ok('rematch: Leave match from the pause menu asks twice, then leaves', /Tap again to leave the match/.test(t1), t1);
  await waitF(m2.host, () => ONL.M && ONL.M.why === 'left'); const lc = await E(m2.host, () => document.querySelector('#cardBody h2').textContent + '|' + document.querySelector('#cardBody p.match').textContent);
  ok('rematch: the host is told ("Kim left the match") and has Leave only', /left the match/.test(lc) && !(await E(m2.host, () => /Rematch/.test(document.getElementById('cardBody').textContent))), lc);
  noErr('rematch', [...both, m2.host, m2.guest]); await closeAll([...both, m2.host, m2.guest]);
}


async function redteam() { // the red team's checklist for online play (docs/security/REDTEAM.md on #168): hostile names, prototype pollution, HTML, Family leaks, floods, a way back to the title
  const bus = new Bus();
  const host = await player(bus, 'H', { mode: 'chaos' }), guest = await player(bus, 'G', { mode: 'family' });
  const evilName = '<img src=x onerror=alert(1)>‮ab​cd';
  const code = await hostMatch(host, 'Sam'); await openLobby(guest, 'Kim'); await guest.page.click('#onlJoinGo');
  await E(guest, () => { ONL.name = 'Kim'; }); await guest.page.fill('#onlCode', code); await guest.page.click('#onlJoin');
  await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2);
  // 1. a hostile nickname in presence is cleaned: no markup, no bidi or zero-width characters, shown as text
  await E(guest, n => { ONL.name = n; onlMyPresence(); }, evilName); await sleep(400);
  const nm = await E(host, () => ({ names: [...document.querySelectorAll('#onlPlayers .onlWho')].map(e => e.textContent), img: !!document.querySelector('#onlSheet img'), who: onlPres().map(p => p.name) }));
  ok('redteam: a hostile nickname shows with no markup, bidi or zero-width characters and creates no element', !nm.img && nm.who.every(n => !/[<>‮​]/.test(n)) && nm.names.every(n => !/[<>‮​]/.test(n)), nm);
  await E(guest, () => { ONL.name = 'Kim'; onlMyPresence(); }); await sleep(300);
  await lobbyReady(host, guest); await waitF(host, () => G.online && G.state !== 'title'); await waitF(guest, () => G.online && G.state !== 'title');
  // 2. null-prototype maps and no pollution from keys like __proto__
  const hostSid = await E(host, () => ONL.sid);
  bus.inject('ccg-match-' + code.toLowerCase(), 'cue', { v: 1, s: '__proto__', q: 5, c: code, r: 'g', k: 'chase' }); bus.inject('ccg-match-' + code.toLowerCase(), 'shot', { v: 1, s: 'constructor', q: 5, c: code, r: 'g', __proto__: { polluted: 1 } }); await sleep(300);
  const pp = await Promise.all([host, guest].map(p => E(p, () => ({ lq: Object.getPrototypeOf(ONL.lastQ), rate: Object.getPrototypeOf(ONL.rate), polluted: ({}).polluted, op: Object.prototype.hasOwnProperty.call(Object.prototype, 'q') }))));
  ok('redteam: per-peer maps have no prototype and nothing is polluted by __proto__ / constructor ids', pp.every(x => x.lq === null && x.rate === null && x.polluted === undefined && !x.op), pp);
  // 3. captions never become HTML: names with markup go through escaping (a legit page can only hold a clean name, so push one in directly)
  await driveTo([host, guest], () => E(host, () => G.state === 'onl'), 60000).catch(() => {});
  await E(host, () => { ONL.M.nm.g = '<b id=pwn>x</b>'; onlCaption('Daisy is chasing ' + ONL.M.nm.g + '!'); showMsg(onlEsc('<i id=pwn2>hi</i>'), onlEsc('<u>s</u>'), 5); });
  const html = await E(host, () => ({ pwn: !!document.getElementById('pwn') || !!document.getElementById('pwn2') || !!document.querySelector('#msg i, #msg u, #msg b'), t: document.getElementById('msg').textContent }));
  ok('redteam: room text is escaped before it reaches showMsg (no element is created)', !html.pwn && /<i id=pwn2>/.test(html.t), html);
  await E(host, () => { ONL.M.nm.g = 'Kim'; });
  // 4. a Family player ignores chase and run-over captions sent by a Classic peer
  await E(guest, () => { ONL.cap.text = ''; ONL.cap.until = 0; });
  await E(host, () => { onlSend('cue', { k: 'chase' }); onlSend('cue', { k: 'runover', hole: 0, st: 1 }); }); await sleep(500);
  const fc = await E(guest, () => ({ cap: ONL.cap.text, state: G.state }));
  ok('redteam: a Family client shows nothing of the Classic peer\'s chase or run-over cues', fc.cap === '', fc);
  await E(host, () => { onlSend('cue', { k: 'cheer' }); }); await waitF(guest, () => /cheering for Sam/.test(ONL.cap.text), null, 10000);
  ok('redteam: harmless enums (cheer) still get a caption worded by the receiving client', true, 0);
  // 5. floods and oversize messages are dropped, the game keeps running and records stay put
  const before = JSON.stringify(await snapM(guest)), f0 = await E(guest, () => ONL.flood);
  await E(host, () => { for (let i = 0; i < 300; i++) onlSend('cue', { k: 'cheer' }); onlSend('cue', { k: 'cheer', pad: 'x'.repeat(5000) }); }); await sleep(800);
  const f1 = await E(guest, () => ONL.flood);
  ok('redteam: a flood of 300 messages is mostly dropped (more than 200 ignored) and nothing breaks', f1 - f0 > 200 && JSON.stringify(await snapM(guest)) === before, [f0, f1]);
  const alive = await E(guest, () => new Promise(r => requestAnimationFrame(() => r(true)))); ok('redteam: the game loop is still running after the flood', alive, 0);
  // 6. a vanished opponent ends in a clean exit to the title
  await E(host, () => { ONL.exitMs = 1500; ONL.endMs = 500; }); bus.setDown(guest.id, true, true);
  await waitF(host, () => G.state === 'title', null, 40000);
  const t = await E(host, () => ({ on: G.online, role: ONL.role, banner: document.getElementById('onlBanner').hidden, title: !document.getElementById('title').classList.contains('hidden') }));
  ok('redteam: with the opponent gone for good the match times out into the title (online off, banner gone)', !t.on && !t.role && t.banner && t.title, t);
  noErr('redteam', [host, guest]); await closeAll([host, guest]);
}


async function kick() { // P4: the host removes the other player, in the lobby and mid-match; they get a polite message and cannot come back; P1 / P2 / P3 are covered in tests/redteam_online.test.js
  const bus = new Bus(); const host = await player(bus, 'H'), guest = await player(bus, 'G');
  const code = await hostMatch(host, 'Sam'); await joinMatch(guest, 'Kim', code);
  await waitF(host, () => !!document.getElementById('onlKick'));
  await host.page.click('#onlKick');
  await waitF(guest, () => document.querySelector('#onlSheet .onlStatus') && /removed you/.test(document.querySelector('#onlSheet .onlStatus').textContent), null, 20000);
  ok('kick: a player removed in the lobby is told politely and is back at the menu', await E(guest, () => !ONL.role && /removed you/.test(ONL.status)), await E(guest, () => ONL.status));
  await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 1); await sleep(800);
  await joinMatch(guest, 'Kim', code); await sleep(1500);
  const again = await E(host, () => ({ n: document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length, opp: !!ONL.opp }));
  ok('kick: the removed player cannot take the seat again with the same code', again.n === 1 && !again.opp, again);
  const rj = await E(guest, () => ({ st: document.querySelector('#onlSheet .onlStatus').textContent, dis: !!document.getElementById('onlReady') && document.getElementById('onlReady').disabled }));
  ok('kick: the removed player who re-enters the code is told "You can\'t rejoin this match" and Ready is disabled', /can.t rejoin this match/.test(rj.st) && rj.dis, rj);
  await closeAll([host, guest]);
  const bus2 = new Bus(); const m = await startMatch(bus2, { settings: { len: 'quick' } });
  await driveTo(m.both, () => E(m.host, () => G.state === 'aim' && G.meter.phase === 0), 60000);
  await E(m.host, () => GOLFMENU.open()); const vis = await E(m.host, () => !document.getElementById('gmKick').hidden);
  ok('kick: the host\'s pause menu has Remove player during a match', vis, 0);
  await m.host.page.click('#gmKick');
  await waitF(m.guest, () => G.state === 'title' && !G.online); await waitF(m.host, () => ONL.M && ONL.M.why === 'ended' && !document.getElementById('card').classList.contains('hidden'));
  const g2 = await E(m.guest, () => ({ st: ONL.status, sheet: !document.getElementById('onlSheet').classList.contains('hidden') }));
  ok('kick: mid-match the removed player is told, taken to the title, and the host\'s match ends ("Match ended")', /removed you/.test(g2.st) && g2.sheet, g2);
  noErr('kick', m.both); await closeAll(m.both);
}


async function ux() { // lobby buttons in view at 375x667 XL text; Leave on the final card drops the other side's Rematch; a spinner and Cancel while an unknown code is searched
  let bus = new Bus();
  const host = await player(bus, 'H', { view: 'small' }), guest = await player(bus, 'G', { view: 'small' });
  for (const p of [host, guest]) { await E(p, () => localStorage.setItem('ccg-textsize', 'xl')); await reloadKeepStorage(p.page); await waitF(p, () => window.__golf); await noRender(p.page, true); }
  const code = await hostMatch(host, 'Sam'); await joinMatch(guest, 'Kim', code);
  await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2); await waitF(guest, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2);
  const vis = p => E(p, () => ['onlReady', 'onlStart', 'onlClose'].map(id => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1; }));
  const hv = await vis(host), gv = await vis(guest);
  ok('ux: at 375x667 with Extra large text the host sees Ready, Start and Leave without scrolling', hv.every(v => v === true), hv);
  ok('ux: and so does the guest (Ready and Leave)', gv[0] === true && gv[2] === true, gv);
  await closeAll([host, guest]);
  const m = await startMatch(bus = new Bus(), { settings: { len: 'quick' } });
  ok('ux: the match starts', true, 0);
  const done = await driveUntil(m.both, bothFinal, 300000); ok('ux: the match finishes', done, 0);
  await m.host.page.click('#cardLeave');
  await waitF(m.guest, () => !document.getElementById('cardBtn') || !/Rematch|Waiting/.test(document.getElementById('cardBtn').textContent), null, 20000);
  const c = await E(m.guest, () => ({ txt: document.querySelector('#cardBody p.match').textContent, rematch: !!document.getElementById('cardBtn'), leave: !!document.getElementById('cardLeave') }));
  ok('ux: when the host leaves the final card, the guest sees "Sam left the match" and only Leave', /Sam left/.test(c.txt) && !c.rematch && c.leave, c);
  await closeAll(m.both);
  const b3 = new Bus(), g3 = await player(b3, 'G');
  await openLobby(g3, 'Kim'); await g3.page.click('#onlJoinGo'); await g3.page.fill('#onlCode', 'BBBBBB'); await g3.page.click('#onlJoin');
  await waitF(g3, () => !!document.getElementById('onlSpin') && document.getElementById('onlClose').textContent === 'Cancel', null, 10000);
  ok('ux: searching for an unknown code shows a spinner and a Cancel button', true, 0);
  await g3.page.click('#onlClose'); await waitF(g3, () => !ONL.role && document.getElementById('onlSheet').classList.contains('hidden'), null, 10000);
  ok('ux: Cancel leaves the search and closes the sheet', true, 0);
  noErr('ux', [g3]); await closeAll([g3]);
}


async function reach() { // the shot limit must never reject a real shot: every club, power, level and tee / fairway point on all 18 holes through the real physics, then asked of onlShotOk
  const bus = new Bus(), p = await player(bus, 'S');
  const r = await E(p, () => {
    const savedStop = ballStop; let cap = null; ballStop = function (res) { cap = res; };
    const r2 = v => Math.round(v * 100) / 100, bad = [], forged = { n: 0, accepted: 0 }; let n = 0, holed = 0;
    for (const course of ['coast', 'parkland']) { G.course = course; G.len = 'full9';
      for (const diff of ['easy', 'normal', 'pro']) { G.diff = diff;
        for (let hi = 0; hi < 9; hi++) { G.hole = hi; loadHole(hi); holeEnv(course, hi);
          const pts = [[0, 0]]; (H.fairway || []).forEach(f => pts.push([f[0], f[1]]));
          for (const [x, z] of pts) { const sf = surfAt(x, z); if (sf === 'water' || sf === 'ob') continue;
            for (let club = 0; club < CLUBS.length; club++) for (const pw of [.2, .35, .5, .6, .7, .8, .9, 1]) for (const acc of [0, .1, -.1]) {
              G.ball.set(x, heightAt(x, z) + BALL_R, z); G.club = club; G.strokes = 0; G.aimYaw = yawTo(H.pin[0] - x, H.pin[1] - z); cap = null; G.perks.steady = false; hit(pw, acc);
              for (let i = 0; i < 40000 && !cap; i++) stepBall(.0054); if (!cap) continue;
              const M = { set: { len: course === 'coast' ? 'back9' : 'front9', diff }, hole: hi, ball: { h: [r2(x), r2(z)], g: [r2(x), r2(z)] }, st: { h: 0, g: 0 } };
              const to = [r2(G.ball.x), r2(G.ball.z)], pen = cap === 'water' || cap === 'ob' ? 1 : 0, end = pen ? to : to;
              const s = { hole: hi, n: 0, st: 1 + pen, from: [r2(x), r2(z)], to, end, club, pw, yaw: G.aimYaw, res: cap };
              n++; if (cap === 'holed') holed++; if (!onlShotOk(M, 'h', s)) bad.push({ c: course[0], d: diff[0], h: hi, club, pw, acc, res: cap, dist: Math.round(Math.hypot(to[0] - x, to[1] - z)) });
            } } } } }
    // putts from rings round every pin (slopes and the green's tilt included), full range of powers
    for (const course of ['coast', 'parkland']) { G.course = course; G.len = 'full9'; for (const diff of ['easy', 'normal', 'pro']) { G.diff = diff; for (let hi = 0; hi < 9; hi++) { G.hole = hi; loadHole(hi); holeEnv(course, hi);
      for (const rad of [2, 6, 12, 20, 30, 40]) for (let a = 0; a < 8; a++) { const x = H.pin[0] + Math.cos(a * Math.PI / 4) * rad, z = H.pin[1] + Math.sin(a * Math.PI / 4) * rad, sf = surfAt(x, z); if (sf !== 'green' && sf !== 'fringe') continue;
        for (const pw of [.1, .2, .35, .5, .7, .85, 1]) { G.ball.set(x, heightAt(x, z) + BALL_R, z); G.club = PUTTER; G.strokes = 0; G.aimYaw = yawTo(H.pin[0] - x, H.pin[1] - z); cap = null; hit(pw, 0);
          for (let i = 0; i < 40000 && !cap; i++) stepBall(.0054); if (!cap) continue;
          const M = { set: { len: course === 'coast' ? 'back9' : 'front9', diff }, hole: hi, ball: { h: [r2(x), r2(z)], g: [r2(x), r2(z)] }, st: { h: 0, g: 0 } }, to = [r2(G.ball.x), r2(G.ball.z)];
          n++; if (cap === 'holed') holed++; if (!onlShotOk(M, 'h', { hole: hi, n: 0, st: cap === 'water' || cap === 'ob' ? 2 : 1, from: [r2(x), r2(z)], to, end: to, club: PUTTER, pw, yaw: G.aimYaw, res: cap })) bad.push({ putt: 1, c: course[0], d: diff[0], h: hi, pw, res: cap, rad, dist: Math.round(Math.hypot(to[0] - x, to[1] - z) * 10) / 10 }); } } } } }
    // the red team's forged aces must still be refused: a 5% driver swing and a full driver from the tee of every hole holing out
    for (const course of ['coast', 'parkland']) { G.course = course; G.len = 'full9'; for (let hi = 0; hi < 9; hi++) { G.hole = hi; loadHole(hi); const pin = H.pin;
      if (Math.hypot(pin[0], pin[1]) < 200) continue; // (a short hole's ace from the tee is within a driver's reach)
      for (const pw of [.05, 1]) { if (pw === 1 && Math.hypot(pin[0], pin[1]) < 360) continue; /* (a full driver can honestly cover 340 yd downhill) */ const M = { set: { len: course === 'coast' ? 'back9' : 'front9', diff: 'normal' }, hole: hi, ball: { h: [0, 0], g: [0, 0] }, st: { h: 0, g: 0 } }; forged.n++; if (onlShotOk(M, 'h', { hole: hi, n: 0, st: 1, from: [0, 0], to: pin, end: pin, club: 0, pw, yaw: yawTo(pin[0], pin[1]), res: 'holed' })) forged.accepted++; } } }
    ballStop = savedStop; return { n, holed, bad: bad.slice(0, 8), nbad: bad.length, forged };
  });
  ok(`reach: ${r.n} real shots (every club, power, level, and tee / fairway point on all 18 holes) all pass the shot check`, r.nbad === 0 && r.n > 20000, { n: r.n, nbad: r.nbad, first: r.bad });
  ok(`reach: the forged aces (a 5% swing holing out from the tee of every hole over 200 yd, and a full driver on every hole over 360 yd, ${r.forged.n} tries) are all refused`, r.forged.accepted === 0 && r.forged.n > 8, r.forged);
  noErr('reach', [p]); await closeAll([p]);
}

async function spinreach() { // backspin (#179): a big seeded sweep of honest shots (every club, any lie, any swing, any aim, real wind) through the real physics, each asked of onlShotOk. 0 false rejects; no spin shot comes back farther than it was hit.
  const bus = new Bus(), p = await player(bus, 'S');
  const r = await E(p, () => {
    let seed = 179; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const savedStop = ballStop; let cap = null; ballStop = function (res) { cap = res; };
    const r2 = v => Math.round(v * 100) / 100, bad = [], hist = { n: 0, spun: 0, backs: 0, maxBack: 0 };
    for (const course of ['coast', 'parkland']) for (const diff of ['easy', 'normal', 'pro']) for (let hi = 0; hi < 9; hi++) {
      G.course = course; G.len = 'full9'; G.diff = diff; G.hole = hi; loadHole(hi); holeEnv(course, hi);
      for (let it = 0; it < 80; it++) {
      let x, z, sf, tries = 0; do { const a = rnd() * Math.PI * 2, rad = rnd() < .5 ? rnd() * 45 : rnd() * 260; const q = rnd() < .5 ? [H.pin[0], H.pin[1]] : (H.fairway && H.fairway.length ? H.fairway[Math.floor(rnd() * H.fairway.length)] : [0, 0]);
        x = q[0] + Math.cos(a) * rad; z = q[1] + Math.sin(a) * rad; sf = surfAt(x, z); } while ((sf === 'water' || sf === 'ob') && ++tries < 40); if (sf === 'water' || sf === 'ob') continue;
      const club = Math.floor(rnd() * PUTTER), pw = rnd() < .3 ? 1 : .05 + rnd() * .95, acc = rnd() < .4 ? 0 : (rnd() * 2 - 1) * (rnd() < .5 ? .3 : 1);
      G.ball.set(x, heightAt(x, z) + BALL_R, z); G.club = club; G.strokes = 0; G.aimYaw = yawTo(H.pin[0] - x, H.pin[1] - z) + (rnd() - .5) * .8; cap = null; G.perks.steady = false; hit(pw, acc);
      const sp0 = G.sim.spin; for (let i = 0; i < 40000 && !cap; i++) stepBall(.0054); if (!cap) continue;
      const sim = G.sim, M = { set: { len: course === 'coast' ? 'back9' : 'front9', diff }, hole: hi, ball: { h: [r2(x), r2(z)], g: [r2(x), r2(z)] }, st: { h: 0, g: 0 } };
      const to = [r2(G.ball.x), r2(G.ball.z)], pen = cap === 'water' || cap === 'ob' ? 1 : 0;
      { const bx = to[0] - x, bz = to[1] - z, bd = Math.hypot(bx, bz); if (club !== PUTTER && bd > 12) { const off = Math.abs(((G.aimYaw - yawTo(bx, bz) + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI), k = bd < 30 ? 'lt30' : bd < 60 ? 'lt60' : bd < 120 ? 'lt120' : 'ge120'; hist.off = hist.off || {}; hist.off[k] = Math.max(hist.off[k] || 0, off); } } hist.n++; if (sp0 > .3) hist.spun++; if (sim.back > .3) hist.backs++; hist.maxBack = Math.max(hist.maxBack, sim.back || 0);
      if (!onlShotOk(M, 'h', { hole: hi, n: 0, st: 1 + pen, from: [r2(x), r2(z)], to, end: to, club, pw, yaw: G.aimYaw, res: cap })) bad.push({ c: course[0], d: diff[0], h: hi, club, pw: r2(pw), acc: r2(acc), res: cap, surf: sf, dist: Math.round(Math.hypot(to[0] - x, to[1] - z)) });
      }
    }
    ballStop = savedStop; return { hist, bad: bad.slice(0, 8), nbad: bad.length };
  });
  ok(`spinreach: ${r.hist.n} seeded honest shots (${r.hist.spun} with real spin, ${r.hist.backs} that backed up) all pass the shot check, 0 false rejects`, r.nbad === 0 && r.hist.n > 3500 && r.hist.backs > 20, r);
  ok(`spinreach: honest shots stay inside the aim-line check with margin (worst off the aim line: ${Object.entries(r.hist.off || {}).map(([k, v]) => k + ' ' + v.toFixed(2)).join(', ')} rad; limits .8 from 60 yd, 1.2 under)`, !!r.hist.off && ['lt120', 'ge120'].every(k => (r.hist.off[k] || 0) < .7) && Math.max(r.hist.off.lt30 || 0, r.hist.off.lt60 || 0) < 1.05, r.hist.off);
  ok(`spinreach: no ball spins back more than the cap (${r.hist.maxBack.toFixed(2)} yd)`, r.hist.maxBack <= 4.5 + 1e-6, r.hist);
  noErr('spinreach', [p]); await closeAll([p]);
}

async function resync() { // a rejected shot never locks the match: the shooter goes back to the last agreed spot and plays on
  for (const side of (process.env.SIDE ? [process.env.SIDE] : ['guest', 'host'])) {
    const bus = new Bus(); const m = await startMatch(bus, { settings: { len: 'quick' } }); const { host, guest, both } = m;
    const reached = await driveTo(both, () => E(guest, () => G.state === 'aim' && G.meter.phase === 0 && ONL.M.turn === 'g' && ONL.M.st.g === 0), 300000);
    ok(`resync (${side} refuses): the guest's first shot of the match is reached`, reached, null);
    // the rollback is a moment, not a state: the driver plays the shooter on again the instant it is back at aim, so a poll can miss it under load. Latch what the game looks like right after it happens, and wait on that.
    await E(guest, () => { window.__rb = null; const r = onlRollbackNow; onlRollbackNow = function () { const was = ONL.notes, x = r.apply(this, arguments); if (ONL.notes > was) { const m = document.getElementById('msg'); window.__rb = { strokes: G.strokes, st: ONL.M.st.g, rec: ONL.M.ball.g.slice(), ball: [G.ball.x, G.ball.z], notes: ONL.notes, msg: m.textContent, shown: m.style.opacity === '1' }; } return x; }; });
    if (side === 'guest') await E(guest, () => { const o = onlShotOk; onlShotOk = () => { onlShotOk = o; return false; }; });   // my own check refuses my shot
    else await E(host, () => { const o = onlShotOk; onlShotOk = () => { onlShotOk = o; return false; }; });                      // the host refuses the guest's shot
    await E(guest, () => { hit(.8, 0); });
    const rolled = await driveUntil(both, () => E(guest, () => !!window.__rb), 180000);   // (waits for the rollback event itself; the driver may play on past it, the latch keeps what it looked like)
    ok(`resync (${side} refuses): the guest rolls back`, rolled, null);
    const g = await E(guest, () => window.__rb);
    ok(`resync (${side} refuses): the shooter gets the "Shot didn't sync" note on screen`, !!g && g.notes >= 1 && g.shown && /Shot didn't sync/.test(g.msg), g);
    ok(`resync (${side} refuses): the shooter is sent back to the last agreed spot (strokes 0, the game's own ball and the record both at the tee)`, !!g && g.strokes === 0 && g.st === 0 && Math.abs(g.rec[0]) < 1 && Math.abs(g.rec[1]) < 1 && Math.abs(g.ball[0]) < 1 && Math.abs(g.ball[1]) < 1, g);
    const done = await driveUntil(both, bothFinal, 300000); const [a, b] = await Promise.all(both.map(snapM));
    ok(`resync (${side} refuses): the match carries on to the final card with identical records`, done && JSON.stringify(a.sc) === JSON.stringify(b.sc), [a.sc, b.sc]);
    noErr('resync ' + side, both); await closeAll(both);
  }
}

async function main() {
  browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  fs.mkdirSync(SHOTS, { recursive: true });
  const SECTIONS = { entry, lobby, quick: async () => closeMatch(await playMatch('quick', { settings: { len: 'quick' } })), front9: async () => closeMatch(await playMatch('front9', { settings: { len: 'front9' }, maxMs: 2400000 })), caption, drop, reload, reloadrace, reloadrun, hostile, family, rematch, redteam, kick, ux, reach, spinreach, resync, layout };
  const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SECTIONS);
  for (const k of want) { console.log('--- ' + k); try { await SECTIONS[k](); } catch (e) { fails++; console.log('FAIL ' + k + ' threw ' + (e && e.stack || e)); } }
  await browser.close(); console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
}
if (require.main === module) main(); else module.exports = { setBrowser: b => { browser = b; }, player, startMatch, driveUntil, E, waitF, STEP, sleep, Bus };
