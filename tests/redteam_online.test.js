const { clickMore } = require('./lib');
/* Red team: Online 1v1 (#167), attacked as a hostile opponent or a third page. Local only: the room is the fake from tests/lib_online_room.js bridged in Node.
   Every check states the SAFE behaviour; a FAIL is a finding (see docs/security/REDTEAM.md, section "Online 1v1").
   Run: node tests/redteam_online.test.js [A|B]   (A: names, forged host, impersonated guest, flood, forged result; B: a Family player vs a Classic one) */
const { chromium } = require('playwright'); const path = require('path');
const { Bus, attachRoom } = require('./lib_online_room');
const URL = 'file://' + path.resolve(__dirname, '..') + '/index.html';
let fails = 0, browser; const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, pass, info) => { if (!pass) fails++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : '  ' + JSON.stringify(info).slice(0, 300))); };
let seq = 0;
async function player(bus, tag, o = {}) {
  const id = tag + (++seq), ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 }), page = await ctx.newPage(); page.setDefaultTimeout(120000);
  const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard|online)/.test(m.text())) errors.push(m.text()); });
  await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await page.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-guided', 'done'); localStorage.setItem('ccg-swing-tut', '1'); localStorage.setItem('ccg-quick-done', '1'); } catch (e) {} }, o.mode || 'chaos');
  await attachRoom(page, bus, id, o); await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf);
  await page.evaluate(() => { const r = __golf.renderer; r.__orig = r.render.bind(r); r.render = () => {}; });
  return { page, ctx, id, errors };
}
const E = (p, fn, arg) => p.page.evaluate(fn, arg), waitF = (p, fn, arg, t = 60000) => p.page.waitForFunction(fn, arg, { timeout: t });
async function openLobby(p, name) { await waitF(p, () => ONL.avail === 'ok'); await clickMore(p.page, '#onlineBtn'); await p.page.waitForSelector('#onlSheet:not(.hidden)'); await p.page.fill('#onlName', name); }
async function startMatch(bus, hostName, guestName, o = {}) {
  const host = await player(bus, 'H', o.host || {}), guest = await player(bus, 'G', o.guest || {});
  await openLobby(host, hostName); await E(host, () => { ONL.hostWait = 150; }); await host.page.click('#onlHost'); await host.page.waitForSelector('#onlCodeShown');
  const code = (await host.page.textContent('#onlCodeShown')).trim();
  await openLobby(guest, guestName); await guest.page.click('#onlJoinGo'); await guest.page.fill('#onlCode', code); await guest.page.click('#onlJoin');
  await waitF(host, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2); await waitF(guest, () => document.querySelectorAll('#onlPlayers .onlPlayer:not(.empty)').length === 2);
  await host.page.click('#onlSheet .seg button[data-k="quick"]'); // a one-hole match
  await guest.page.click('#onlReady'); await host.page.click('#onlReady'); await waitF(host, () => !document.getElementById('onlStart').disabled); await host.page.click('#onlStart');
  await waitF(host, () => G.online && G.state !== 'title'); await waitF(guest, () => G.online && G.state !== 'title');
  return { host, guest, code };
}
// a third page that is in the room as a peer: it can set any presence and emit anything (the room only tells receivers which peer sent it)
async function rogue(bus, code, presence, pre) {
  const x = await player(bus, 'X', {}); await x.page.evaluate(async code => { const r = await claude.use('room'); window.__room = await r.join('ccg-match-' + code.toLowerCase()); }, code);
  if (pre) pre(bus.rooms.get('ccg-match-' + code.toLowerCase()).get(x.id).peer); await x.page.evaluate(pres => window.__room.presence(pres), presence);
  x.send = (topic, msg) => x.page.evaluate(([t, m]) => window.__room.emit(t, m), [topic, msg]); return x;
}
const snap = p => E(p, () => JSON.parse(JSON.stringify(ONL.M)));

async function A(bus) {
  console.log('A. match with hostile nicknames, then a third page, a flood and a forged result');
  const BIDI = '‮Kim‬', HTML = '<h1>BIG</h1>';
  const { host, guest, code } = await startMatch(bus, HTML, BIDI);
  const all = [host, guest];
  // names: the opponent's nickname reaches showMsg(), which takes HTML
  await E(host, () => onlSend('cue', { k: 'chase' })); await sleep(500);
  const cap = await E(guest, () => ({ html: document.getElementById('msg').innerHTML, state: G.state, nm: ONL.M.nm.h }));
  ok('a nickname with markup is shown as text on the other screen (no <h1> in the caption)', !/<h1/i.test(cap.html), cap);
  const gm = await snap(host); ok('a bidi-override nickname is cleaned before it is shown', !/[‪-‮​-‏]/.test(gm.nm.g), gm.nm);

  const gid = await E(guest, () => ONL.gid), hostSid = await E(host, () => ONL.sid), guestSid = await E(guest, () => ONL.sid);
  const M0 = await snap(guest);
  // forged host: any peer that says it is the host is believed (presence is self-asserted)
  const x1 = await rogue(bus, code, { sid: 'rogue-h', role: 'host', gid: 'rogue-h', name: 'Evil', at: 1, ready: true, fam: false, rm: false, g: gid, e: M0.e, sq: M0.seq + 1 });
  await sleep(400);
  const forged = JSON.parse(JSON.stringify(M0)); forged.seq = M0.seq + 5; forged.phase = 'over'; forged.why = 'left'; forged.sc.h = [9]; forged.sc.g = [1]; forged.done = { h: true, g: true };
  await x1.send('state', { v: 1, s: 'rogue-h', q: 1, c: code, r: 'h', m: forged }); await sleep(600);
  const M1 = await snap(guest); ok('a third page posing as the host cannot rewrite the guest\'s match record', M1.seq === M0.seq && M1.phase === 'play', { seq: [M0.seq, M1.seq], phase: M1.phase });
  await x1.ctx.close(); await sleep(300);

  // impersonated guest: the guest's id is public in presence, so a third page can copy it and play as the guest
  const x2 = await rogue(bus, code, { sid: 'rogue-g', role: 'guest', gid, name: 'Evil', at: Date.now() + 5e6, ready: true, fam: false, rm: false });
  await sleep(400); await E(host, () => { ONL.M.turn = 'g'; });
  const pin = await E(host, () => onlHolesOf(ONL.M.set)[0].pin);
  await x2.send('shot', { v: 1, s: 'rogue-g', q: 1, c: code, r: 'g', hole: 0, n: 0, club: 0, res: 'holed', st: 1, yaw: 0, pw: 1, ac: 0, from: [0, 0], to: pin, end: pin, land: null }); await sleep(600);
  const H1 = await snap(host); ok('a third page copying the guest\'s id cannot play the guest\'s shots', !H1.done.g && H1.st.g === 0, { done: H1.done, st: H1.st });
  await x2.ctx.close(); await sleep(300);
  await E(host, () => { Object.assign(ONL.M, { turn: 'g' }); ONL.M.done.g = false; ONL.M.st.g = 0; ONL.M.ball.g = [0, 0]; ONL.M.phase = 'play'; });

  // flood: a guest that spams `sync` makes the host broadcast the whole record every time
  bus.log.length = 0;
  await E(guest, () => { for (let i = 0; i < 200; i++) { ONL.lastSync = 0; onlSend('sync', { e: 0, seq: 0 }); } }); await sleep(800);
  const states = bus.log.filter(l => l.topic === 'state').length; ok('200 sync requests in a row do not produce 200 state broadcasts', states <= 6, { states });

  // forged result by the real guest: a hole in one from the tee, and a shot from where the ball is not
  await E(host, () => { ONL.M.turn = 'g'; });
  await E(guest, ([pin]) => { onlSend('shot', { hole: 0, n: 0, club: 0, res: 'holed', st: 1, yaw: 0, pw: 1, ac: 0, from: [400, 400], to: pin, end: pin, land: null }); }, [pin]); await sleep(600);
  const H2 = await snap(host); ok('a shot that starts where the ball is not, and ends in the cup, 400 yards away, is rejected', !H2.done.g, { done: H2.done, ball: H2.ball.g, st: H2.st });
  ok('no JS errors on either page', all.every(p => !p.errors.length), all.map(p => p.errors));
  for (const p of all) await p.ctx.close();
}

async function Bfam(bus) {
  console.log('B. a Family player against a Classic opponent');
  const { host, guest } = await startMatch(bus, 'Sam', 'Kim', { host: { mode: 'chaos' }, guest: { mode: 'family' } });
  await E(host, () => { onlSend('cue', { k: 'runover', hole: 0, st: 1 }); onlSend('cue', { k: 'chase' }); }); await sleep(700);
  const g = await E(guest, () => ({ fam: famOn(), cap: ONL.cap.text, msg: document.getElementById('msg').textContent, hud: document.getElementById('oTurn').textContent }));
  ok('a Family screen never shows "run over" or "chasing" wording sent by a Classic peer', g.fam && !/run over|chas/i.test(g.cap + g.msg + g.hud), g);
  ok('no JS errors', [host, guest].every(p => !p.errors.length), [host.errors, guest.errors]);
  for (const p of [host, guest]) await p.ctx.close();
}


// ---- round 2: the head with identity pinned to the runtime's peer / by ----
const pinned = p => E(p, () => ONL.opp && { peer: ONL.opp.peer, by: ONL.opp.by });
async function C(bus) {
  console.log('C. after pinning: spoofing, hostile host, shots inside the limits, payloads, soak');
  const { host, guest, code } = await startMatch(bus, 'Sam', 'Kim'); const all = [host, guest];
  const gid = await E(guest, () => ONL.gid), hsid = await E(host, () => ONL.sid), hgid = await E(host, () => ONL.gid);
  const M0 = await snap(guest), pin = await E(host, () => onlHolesOf(ONL.M.set)[0].pin);
  // copy everything the real host says about itself, join later, and speak
  const x = await rogue(bus, code, { sid: hsid, role: 'host', gid: hgid, name: 'Sam', at: 1, ready: true, fam: false, rm: false, g: gid, e: M0.e, sq: M0.seq + 9 });
  const forged = JSON.parse(JSON.stringify(M0)); forged.seq += 9; forged.sc.g = [9]; forged.done = { h: true, g: true }; forged.phase = 'over';
  await x.send('state', { v: 1, s: hsid, q: 5, c: code, r: 'h', m: forged }); await sleep(500);
  ok('a late joiner copying the host\'s whole presence still cannot speak as the host', (await snap(guest)).seq === M0.seq, {});
  const x2 = await rogue(bus, code, { sid: 'x2', role: 'guest', gid, name: 'Kim', at: 1, ready: true, fam: false, rm: false }); await E(host, () => { ONL.M.turn = 'g'; });
  await x2.send('shot', { v: 1, s: 'x2', q: 1, c: code, r: 'g', hole: 0, n: 0, club: 0, res: 'rest', st: 1, yaw: 0, pw: 1, ac: 0, from: [0, 0], to: [0, 200], end: [0, 200], land: null }); await sleep(500);
  ok('a late joiner copying the guest\'s id cannot play the guest\'s shot', (await snap(host)).st.g === 0, {});
  await x.ctx.close(); await x2.ctx.close();

  // a hostile HOST (the real pinned peer) writing the guest's own result
  await E(host, () => { ONL.M.done.g = true; ONL.M.st.g = 9; ONL.M.sc.g[0] = 9; ONL.M.seq += 1; onlSend('state', { m: ONL.M }); }); await sleep(600);
  const Mg = await snap(guest); ok('a host cannot rewrite the guest\'s own strokes and result (the guest knows its own count)', Mg.st.g === 0 && !Mg.done.g, { st: Mg.st, done: Mg.done });
  await E(host, () => { ONL.M.done.g = false; ONL.M.st.g = 0; ONL.M.sc.g[0] = null; ONL.M.seq += 1; ONL.M.turn = 'g'; onlSend('state', { m: ONL.M }); }); await sleep(500);

  // shots just inside the limits: the real guest, a hole in one from the tee of a 352-yard par 4, with almost no power
  await E(host, () => { ONL.M.turn = 'g'; });
  await E(guest, ([pin]) => { onlSend('shot', { hole: 0, n: 0, club: 0, res: 'holed', st: 1, yaw: 0, pw: 0.05, ac: 0, from: [0, 0], to: pin, end: pin, land: null }); }, [pin]); await sleep(600);
  const H = await snap(host); ok('a hole in one with a 5% swing from the tee of a par 4 is rejected (reach must scale with the reported power)', !H.done.g, { done: H.done, pin });
  await E(host, () => { ONL.M.done.g = false; ONL.M.st.g = 0; ONL.M.ball.g = [0, 0]; ONL.M.turn = 'g'; });

  // payloads that reach the handler from the pinned peer: very deep and very large
  const pr = await pinned(guest);
  const t0 = Date.now(); const r = await E(guest, ([pr]) => { const t = performance.now(); let deep = {}, c = deep; for (let i = 0; i < 100000; i++) { c.a = {}; c = c.a; } const big = { v: 1, c: ONL.code, q: 9e8, m: 'x'.repeat(3e6) };
    for (const d of [Object.assign({ v: 1, c: ONL.code, q: 9e8 - 1 }, { m: deep }), big]) { try { onlRecv('state', { data: d, peer: pr.peer, by: pr.by }); } catch (e) { return 'threw ' + e.message; } } return Math.round(performance.now() - t); }, [pr]);
  ok('a 100 000-level and a 3 MB payload from the pinned peer are dropped quickly without throwing', typeof r === 'number' && r < 1500, { r });
  // epoch and sequence edges from the pinned host
  const e0 = await E(guest, () => ONL.M.e);
  await E(guest, () => { for (const [e, sq] of [[1e9, 1e9], [-1, 5], [NaN, 1], [ONL.M.e + 4, 3], [ONL.M.e, 1e9]]) { const m = JSON.parse(JSON.stringify(ONL.M)); m.e = e; m.seq = sq; ONL.lastQ[ONL.opp.peer] = (ONL.lastQ[ONL.opp.peer] || 0) + 1; onlRecv('state', { data: { v: 1, c: ONL.code, q: ONL.lastQ[ONL.opp.peer] + 1, m }, peer: ONL.opp.peer, by: ONL.opp.by }); } }); await sleep(300);
  ok('far-ahead, negative and NaN epochs and sequences are ignored', (await E(guest, () => ONL.M.e)) === e0, {});

  // soak: floods and presence churn for a while, then check what grew
  const x3 = await rogue(bus, code, { sid: 'churn', role: 'guest', gid: 'churn', name: 'Churn', at: 1, ready: false, fam: false, rm: false });
  const h0 = await E(host, () => performance.memory ? performance.memory.usedJSHeapSize : 0);
  for (let i = 0; i < 25; i++) {
    await E(guest, () => { for (let j = 0; j < 60; j++) { ONL.lastSync = 0; onlSend('sync', { e: 0, seq: 0 }); onlSend('cue', { k: 'cheer' }); } });
    await x3.page.evaluate(async i => { for (let j = 0; j < 20; j++) await window.__room.presence({ sid: 's' + i + '-' + j, name: 'N' + j, at: j }); }, i); await sleep(120);
  }
  const g = await E(host, () => ({ seen: Object.keys(ONL.seen).length, rate: Object.keys(ONL.rate).length, lastQ: Object.keys(ONL.lastQ).length, q2: ONL.q2.length, heap: performance.memory ? performance.memory.usedJSHeapSize : 0, flood: ONL.flood, st: G.state }));
  ok('after 25 rounds of floods and presence churn the per-peer tables are bounded and the host still plays', g.seen <= 41 && g.rate <= 3 && g.lastQ <= 3 && g.q2 <= 6 && (!h0 || g.heap < h0 + 60e6), { g, h0 });
  ok('no JS errors (round 2)', all.every(p => !p.errors.length), all.map(p => p.errors));
  for (const p of [...all, x3]) await p.ctx.close();
}
async function Dnullby() {
  console.log('D. the null-`by` path (a page without the user capability): a copied guest id during a blip');
  const bus = new Bus(), push = bus.push.bind(bus); bus.push = (id, evt) => { if (evt.t === 'peers') evt = Object.assign({}, evt, { peers: evt.peers.map(p => Object.assign({}, p, { by: null })) }); if (evt.t === 'msg') evt = Object.assign({}, evt, { msg: Object.assign({}, evt.msg, { by: null }) }); push(id, evt); };
  const { host, guest, code } = await startMatch(bus, 'Sam', 'Kim'); const gid = await E(guest, () => ONL.gid);
  bus.setDown(guest.id, true, true); await sleep(800);           // the real guest drops out of the room for a moment
  const x = await rogue(bus, code, { sid: 'x', role: 'guest', gid, name: 'Kim', at: 1, ready: true, fam: false, rm: false }); await sleep(600);
  await E(host, () => { ONL.M.turn = 'g'; });
  await x.send('shot', { v: 1, s: 'x', q: 1, c: code, r: 'g', hole: 0, n: 0, club: 0, res: 'rest', st: 1, yaw: 0, pw: 1, ac: 0, from: [0, 0], to: [0, 150], end: [0, 150], land: null }); await sleep(500);
  ok('without `by`, a third page copying the guest\'s id during a reconnect blip does not take the guest\'s seat mid-match', (await snap(host)).st.g === 0, { st: (await snap(host)).st });
  for (const p of [host, guest, x]) await p.ctx.close();
}

// ---- round 3: P1 (subtler host rewrites), P2 (shots inside the reach formula), P4 (removed peers returning, codes) ----
async function Eround3() {
  console.log('E. P1 / P2 / P4 variations on the round 3 head');
  const bus = new Bus(), byMap = {}, push = bus.push.bind(bus);
  bus.push = (id, evt) => { // lets a test give a page the runtime user id of another (the same player on a new peer label)
    if (evt.t === 'peers') evt = Object.assign({}, evt, { peers: evt.peers.map(p => byMap[p.peer] !== undefined ? Object.assign({}, p, { by: byMap[p.peer] }) : p) });
    if (evt.t === 'msg' && evt.msg && byMap[evt.msg.peer] !== undefined) evt = Object.assign({}, evt, { msg: Object.assign({}, evt.msg, { by: byMap[evt.msg.peer] }) });
    push(id, evt); };
  const { host, guest, code } = await startMatch(bus, 'Sam', 'Kim'); const all = [host, guest];
  ok('the match code is 6 letters from the allowed alphabet', /^[A-Z]{6}$/.test(code) && await E(host, () => { for (let i = 0; i < 3000; i++) if (!onlCodeIn(onlNewCode())) return false; return true; }), { code });
  const M0 = await snap(guest), pin = await E(host, () => onlHolesOf(ONL.M.set)[0].pin), set0 = M0.set;
  const send = (rec) => E(host, rec => { onlSend('state', { m: rec }); }, rec);
  // P1a: a new epoch (a "rematch") that is not an empty match: the guest's own result must not be rewritable by bumping e
  const f1 = JSON.parse(JSON.stringify(M0)); f1.e = M0.e + 1; f1.seq = 1; f1.st.g = 7; f1.sc.g = [9]; f1.done.g = true; await send(f1); await sleep(600);
  const G1 = await snap(guest); ok('P1a: a record with a new epoch that already carries the guest\'s strokes and scores is not adopted', G1.e === M0.e && !G1.done.g && G1.st.g === 0, { e: G1.e, st: G1.st, done: G1.done });
  // P1b: same epoch, the match settings swapped under the guest
  const f2 = JSON.parse(JSON.stringify(M0)); f2.seq = M0.seq + 1; f2.set = { course: M0.set.course === 'coast' ? 'parkland' : 'coast', len: 'full9', diff: 'pro' }; f2.n = 9; await send(f2); await sleep(600);
  const G2 = await snap(guest); ok('P1b: a same-epoch record cannot change the course, round length or level mid-match', JSON.stringify(G2.set) === JSON.stringify(set0), { set: G2.set });
  // P1c: the host adds a score for a hole the guest has not played, and flips the guest's ball
  const f3 = JSON.parse(JSON.stringify(await snap(guest))); f3.seq += 1; f3.ball.g = [150, 150]; await send(f3); await sleep(600);
  const G3 = await snap(guest); ok('P1c: a record that moves the guest\'s own ball while the strokes are unchanged is refused', onlDistArr(G3.ball.g, [150, 150]) > 5, { ball: G3.ball.g });
  // P2: shots inside the new reach: the cheapest ace the formula allows
  const reach = await E(guest, () => ({ c: CLUBS.map(c => c.carry), pin: onlHolesOf(ONL.M.set)[0].pin }));
  const d = Math.hypot(pin[0], pin[1]), best = Math.max(...reach.c) * 1.3 + 15;
  await E(host, () => { ONL.M.turn = 'g'; ONL.M.ball.g = [0, 0]; ONL.M.st.g = 0; ONL.M.done.g = false; });
  await E(guest, ([pin]) => { onlSend('shot', { hole: 0, n: 0, club: 0, res: 'holed', st: 1, yaw: 0, pw: 1, ac: 0, from: [0, 0], to: pin, end: pin, land: null }); }, [pin]); await sleep(600);
  const H1 = await snap(host); ok('P2a: a full-power driver "hole in one" from the tee (' + Math.round(d) + ' yd to the pin, reach ' + Math.round(best) + ') is not accepted', !H1.done.g, { dist: d, reach: best });
  await E(host, () => { ONL.M.done.g = false; ONL.M.st.g = 0; ONL.M.ball.g = [0, 0]; ONL.M.turn = 'g'; });
  const bearing = Math.atan2(pin[0], pin[1]);
  await E(guest, ([pin]) => { onlSend('shot', { hole: 0, n: 0, club: 0, res: 'rest', st: 1, yaw: 0, pw: 1, ac: 0, from: [0, 0], to: [pin[0], 200], end: [pin[0], 200], land: null }); }, [pin]); await sleep(500); // (yawTo(dx, dz) = atan2(-dx, -dz): a shot along +z has yaw about PI, so yaw 0 is the real "aimed away")
  const H2 = await snap(host); ok('P2b: a shot whose reported aim (yaw 0, the opposite of the way the ball went) points away from where the ball went is not accepted', H2.st.g === 0, { st: H2.st.g, bearing });
  await E(host, () => { ONL.M.done.g = false; ONL.M.st.g = 0; ONL.M.ball.g = [0, 0]; ONL.M.turn = 'g'; });
  await E(guest, () => { for (let i = 0; i < 3; i++) onlSend('shot', { hole: 0, n: i, club: 7, res: 'rest', st: i + 1, yaw: 0, pw: 1, ac: 0, from: [0, 0], to: [0, 0], end: [0, 0], land: null }); }); await sleep(500);
  const H3 = await snap(host); ok('P2c: repeated zero-length shots cannot burn or skip strokes (n must follow the record)', H3.st.g <= 1, { st: H3.st.g });

  // P4: remove a player, then let the same player (same by) come back on a new peer label
  const gby = await E(guest, () => ONL.opp ? ONL.role : ''), guestBy = 'u-' + guest.id, hostLobby = await Promise.resolve(true);
  void gby; void hostLobby;
  await E(host, () => onlKick()); await sleep(900);
  const hs = await E(host, () => ({ opp: !!ONL.opp, phase: ONL.M && ONL.M.phase, why: ONL.M && ONL.M.why }));
  ok('P4a: removing the guest ends the match for the host and clears the seat', !hs.opp, hs);
  const x = await rogue(bus, code, { sid: 'again', role: 'guest', gid: 'new-gid', name: 'Kim', at: 1, ready: true, fam: false, rm: false }, lbl => { byMap[lbl] = guestBy; }); await sleep(700);
  const seat = await E(host, () => ONL.opp && { peer: ONL.opp.peer, by: ONL.opp.by });
  ok('P4b: the removed player (same runtime user id) coming back on a new peer label does not get the seat', !seat, seat);
  const y = await rogue(bus, code, { sid: 'newcomer', role: 'guest', gid: 'g2', name: 'Pat', at: 1, ready: true, fam: false, rm: false }); await sleep(700);
  const seat2 = await E(host, () => ONL.opp && ONL.opp.by);
  ok('P4c: a different player can still take the free seat afterwards', seat2 === 'u-' + y.id, { seat2 });
  ok('no JS errors (round 3)', all.every(p => !p.errors.length), all.map(p => p.errors));
  for (const p of [...all, x, y]) await p.ctx.close();
}
const onlDistArr = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

async function Ffresh() {
  console.log('F. fresh variations on the final head');
  const bus = new Bus(); const { host, guest, code } = await startMatch(bus, 'Sam', 'Kim'); const all = [host, guest];
  const M0 = await snap(guest), pin = await E(host, () => onlHolesOf(ONL.M.set)[0].pin);
  const reset = () => E(host, () => { ONL.M.done.g = false; ONL.M.st.g = 0; ONL.M.ball.g = [0, 0]; ONL.M.turn = 'g'; });
  const shot = (yaw, to, extra) => E(guest, ([yaw, to, extra]) => { onlSend('shot', Object.assign({ hole: 0, n: 0, club: 0, res: 'rest', st: 1, yaw, pw: 1, ac: 0, from: [0, 0], to, end: to, land: null }, extra || {})); }, [yaw, to, extra]);
  await reset(); await shot(Math.PI, [0, 150]); await sleep(500); ok('F1 (control): an honest shot, aimed along +z (yaw PI), is accepted', (await snap(host)).st.g === 1, {});
  const edge = async (dy, want, label) => { await reset(); await shot(Math.PI + dy, [0, 150]); await sleep(450); const st = (await snap(host)).st.g; ok(label, (st === 1) === want, { st }); };
  await edge(0.7, true, 'F2a: a slice or hook 0.7 rad off the bearing is accepted'); await edge(0.95, false, 'F2b: 0.95 rad off the bearing is rejected'); await edge(-0.95, false, 'F2c: -0.95 rad off the bearing is rejected');
  await reset(); await shot(null, [0, 150]); await sleep(450); ok('F2d: a missing or non-numeric yaw does not make a long shot valid', (await snap(host)).st.g === 0, {});
  // a new epoch that skips ahead (hole 1, host score for me) must not be adopted either
  const f = JSON.parse(JSON.stringify(M0)); f.e = M0.e + 1; f.seq = 1; f.hole = M0.n > 1 ? 1 : 0; f.sc.g = [M0.set.len === 'quick' ? 8 : 9]; f.sc.h = [3]; await E(host, f => onlSend('state', { m: f }), f); await sleep(600);
  const G1 = await snap(guest); ok('F3: a new-epoch record that already holds finished scores is not adopted', G1.e === M0.e, { e: G1.e, sc: G1.sc });
  // (the honest rematch path, an empty new epoch right after a finished match, is covered by tests/online_1v1.test.js)
  // prototype keys inside payloads from the pinned peer
  const before = await E(guest, () => Object.getPrototypeOf(ONL.M) === Object.prototype);
  await E(host, () => { const m = JSON.parse(JSON.stringify(ONL.M)); const evil = JSON.parse('{"__proto__":{"polluted":1},"constructor":{"prototype":{"p2":1}}}'); m.seq += 1; m.nm = Object.assign(JSON.parse('{"__proto__":{"x":1}}'), m.nm); onlSend('state', { m: Object.assign(m, evil), x: evil }); onlSend('shot', JSON.parse('{"__proto__":{"polluted":1},"hole":0,"n":0,"club":0,"res":"rest","st":1,"yaw":3.14,"pw":1,"ac":0,"from":[0,0],"to":[0,10],"end":[0,10]}')); }); await sleep(600);
  const pol = await E(guest, () => ({ obj: ({}).polluted === 1 || ({}).p2 === 1, mproto: Object.getPrototypeOf(ONL.M) === Object.prototype })); ok('F5: __proto__ and constructor keys in a state or shot do not pollute anything', !pol.obj && pol.mproto && before, pol);
  ok('no JS errors (final)', all.every(p => !p.errors.length), all.map(p => p.errors));
  for (const p of all) await p.ctx.close();
}

async function Gfive() {
  console.log('G. round 5: elevation allowance, unloaded hole, resync spam and forced rollback');
  const bus = new Bus(); const { host, guest, code } = await startMatch(bus, 'Sam', 'Kim'); const all = [host, guest];
  const pin = await E(host, () => onlHolesOf(ONL.M.set)[0].pin);
  // G1: the receiver is still on another hole (reading the card): the hole is "not loaded" and the allowance assumes a 20 m drop
  const r = await E(guest, ([pin]) => {
    const M = ONL.M, mk = (to, res) => ({ hole: 0, n: 0, club: 0, res, st: 1, yaw: Math.PI, pw: 1, ac: 0, from: [0, 0], to, end: to, land: null });
    const far = (g) => { const keep = G.hole; G.hole = g; let best = 0; for (let z = 100; z <= 700; z += 5) if (onlShotOk(M, 'h', mk([0, z], 'rest'))) best = z; const ace = onlShotOk(M, 'h', mk(pin, 'holed')); G.hole = keep; return { best, ace }; };
    return { loaded: far(0), lagging: far(M.n > 1 ? 1 : 5) };
  }, [pin]);
  ok('G1: while the receiver is on another hole (hole data not loaded) a full-power driver cannot ace the tee-to-pin hole or reach farther than when it is loaded', !r.lagging.ace && r.lagging.best <= r.loaded.best + 10, r);
  // G2: elevation: how far can a driver "go" if the reported landing spot is the lowest ground of the hole?
  const e = await E(guest, () => { const M = ONL.M; let lo = [0, 100], lh = 1e9; for (let x = -150; x <= 150; x += 10) for (let z = 60; z <= 420; z += 10) { const h = heightAt(x, z); if (h < lh) { lh = h; lo = [x, z]; } }
    const mk = to => ({ hole: 0, n: 0, club: 0, res: 'rest', st: 1, yaw: Math.atan2(-(to[0]), -(to[1])), pw: 1, ac: 0, from: [0, 0], to, end: to, land: null });
    const dir = Math.atan2(lo[0], lo[1]); let best = 0; for (let d = 100; d <= 700; d += 5) { const to = [Math.sin(dir) * d, Math.cos(dir) * d]; if (onlShotOk(M, 'h', mk(to))) best = d; }
    return { lowest: lo, drop: heightAt(0, 0) - lh, bestAlongThatLine: best, carry: CLUBS[0].carry * (DIFFS[M.set.diff] || DIFFS.easy).dist, loft: CLUBS[0].loft }; }); // (the carry is scaled by the level)
  ok('G2: a driver teleport along the steepest line stays within the 1.5 x carry + 10 cap (the elevation bonus is bounded)', e.bestAlongThatLine <= e.carry * 1.5 + 10 + 1, e);
  // G3: resync spam: 80 impossible shots in a burst from the guest
  await E(host, () => { ONL.M.turn = 'g'; ONL.M.ball.g = [0, 0]; ONL.M.st.g = 0; ONL.M.done.g = false; }); bus.log.length = 0;
  await E(guest, () => { for (let i = 0; i < 80; i++) onlSend('shot', { hole: 0, n: 0, club: 0, res: 'holed', st: 1, yaw: 0, pw: 1, ac: 0, from: [0, 0], to: [300, 300], end: [300, 300], land: null }); }); await sleep(900);
  const fromHost = bus.log.filter(l => l.from === host.id && (l.topic === 'cue' || l.topic === 'state')).length;
  ok('G3: 80 rejected shots in a burst do not make the host broadcast 80 resyncs and records (at most about 6)', fromHost <= 6, { fromHost });
  // G4: a hostile host rewinding the guest with a resync cue plus an older record
  await E(guest, () => { ONL.M.st.g = 3; ONL.M.done.g = true; ONL.M.sc.g[0] = 4; }); const seq = await E(guest, () => ONL.M.seq);
  await E(host, ([seq]) => { const m = JSON.parse(JSON.stringify(ONL.M)); m.st.g = 0; m.done.g = false; m.sc.g = m.sc.g.map(() => null); m.seq = seq + 1; onlSend('cue', { k: 'resync' }); onlSend('state', { m }); }, [seq]); await sleep(700);
  const g4 = await snap(guest); ok('G4: a resync cue from the host cannot undo a hole the guest has finished (no unacknowledged shot of its own)', g4.done.g === true && g4.st.g === 3, { st: g4.st, done: g4.done });
  ok('no JS errors (round 5)', all.every(p => !p.errors.length), all.map(p => p.errors));
  for (const p of all) await p.ctx.close();
}

async function Hfinal() {
  console.log('H. round 6: caps, putter, rewinds through the normal path, run-over cues');
  const bus = new Bus(); const { host, guest, code } = await startMatch(bus, 'Sam', 'Kim'); const all = [host, guest];
  const pin = await E(host, () => onlHolesOf(ONL.M.set)[0].pin);
  // H1: a putter "hole-out" from 60 yd (a full-power putt carries about 40 yd)
  const from = [pin[0], pin[1] - 60];
  await E(host, ([f]) => { ONL.M.turn = 'g'; ONL.M.ball.g = f; ONL.M.st.g = 1; ONL.M.done.g = false; }, [from]);
  await E(guest, ([f, pin]) => { onlSend('shot', { hole: 0, n: 1, club: PUTTER, res: 'holed', st: 2, yaw: Math.PI, pw: 1, ac: 0, from: f, to: pin, end: pin, land: null }); }, [from, pin]); await sleep(600);
  ok('H1: a full-power putt from 60 yd going straight in is rejected (the putter\'s nominal carry is 40)', !(await snap(host)).done.g, { putterCarry: await E(guest, () => CLUBS[PUTTER].carry) });
  await E(host, () => { ONL.M.turn = 'g'; ONL.M.ball.g = [0, 0]; ONL.M.st.g = 0; ONL.M.done.g = false; });
  // H2: rewinds of a finished guest through the normal state path (no resync cue)
  const base = await snap(guest); await E(guest, () => { ONL.M.st.g = 3; ONL.M.done.g = true; ONL.M.sc.g[0] = 4; ONL.M.ball.g = [5, 5]; });
  const variants = { 'fewer strokes': m => { m.st.g = 2; }, 'done flag cleared': m => { m.done.g = false; }, 'score erased': m => { m.sc.g[0] = null; }, 'score changed': m => { m.sc.g[0] = 2; }, 'ball moved': m => { m.ball.g = [40, 40]; }, 'match phase reopened': m => { m.phase = 'play'; m.why = ''; } };
  for (const [name, mut] of Object.entries(variants)) {
    await E(host, ([mutSrc]) => { const m = JSON.parse(JSON.stringify(ONL.M)); m.st.g = 3; m.done.g = true; m.sc.g[0] = 4; m.ball.g = [5, 5]; m.seq += 50; (new Function('m', mutSrc))(m); onlSend('state', { m }); }, [mut.toString().replace(/^m => /, '').replace(/^\{|\}$/g, '')]); await sleep(450);
    const g = await snap(guest); ok('H2: a normal state record with "' + name + '" does not rewind the guest\'s finished hole', g.st.g === 3 && g.done.g && g.sc.g[0] === 4 && onlDistArr(g.ball.g, [5, 5]) < 0.1, { st: g.st.g, done: g.done.g, sc: g.sc.g, ball: g.ball.g });
    await E(guest, () => { ONL.M.st.g = 3; ONL.M.done.g = true; ONL.M.sc.g[0] = 4; ONL.M.ball.g = [5, 5]; ONL.mismatch = false; });
  }
  // H3: resync cue followed by a rewind while the guest has NO unacknowledged shot; and with a stale pending shot
  await E(guest, () => { ONL.pendingShot = null; });
  await E(host, () => { const m = JSON.parse(JSON.stringify(ONL.M)); m.st.g = 0; m.done.g = false; m.sc.g = m.sc.g.map(() => null); m.seq += 90; onlSend('cue', { k: 'resync' }); onlSend('state', { m }); }); await sleep(600);
  const g3 = await snap(guest); ok('H3: resync cue plus an older record is refused when the guest has no unacknowledged shot', g3.st.g === 3 && g3.done.g, { st: g3.st.g, done: g3.done.g });
  // H4: run-over cues out of turn and in bulk
  await E(guest, () => { ONL.M.st.g = 0; ONL.M.done.g = false; ONL.M.sc.g[0] = null; ONL.M.ball.g = [0, 0]; }); await E(host, () => { ONL.M.st.g = 0; ONL.M.done.g = false; ONL.M.sc.g[0] = null; ONL.M.ball.g = [0, 0]; ONL.M.turn = 'h'; });
  await E(guest, () => { for (let i = 1; i <= 40; i++) onlSend('cue', { k: 'runover', hole: 0, st: i }); }); await sleep(900);
  const hs = await snap(host); ok('H4: 40 run-over cues from a guest cannot move anything but the guest\'s own stroke count, and never past the hole limit', hs.st.h === 0 && hs.st.g <= onlParMax(hs), { st: hs.st });
  ok('no JS errors (round 6)', all.every(p => !p.errors.length), all.map(p => p.errors));
  for (const p of all) await p.ctx.close();
}
const onlParMax = M => 4 + 8; // par + 8 is the largest stroke count a record can hold

// ---- reload races and the resend path (#196 / PR #200) ----
const H1v1 = require('./online_1v1.test.js'), { reloadKeepStorage } = require('./lib');
const lookTo = async (ps, cond, ms = 150000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await cond()) return true; for (const p of ps) await E(p, H1v1.STEP); await sleep(40); } return false; };
const finalCard = p => E(p, () => !!document.getElementById('cardLeave') && !document.getElementById('card').classList.contains('hidden'));
const bothFinalCard = async ps => (await Promise.all(ps.map(finalCard))).every(Boolean);
async function rejoin(p) { await p.page.evaluate(() => { const r = __golf.renderer; r.__orig = r.__orig || r.render.bind(r); r.render = () => {}; }); await waitF(p, () => window.__golf && ONL.avail === 'ok');
  if (await E(p, () => document.getElementById('onlSheet').classList.contains('hidden'))) await clickMore(p.page, '#onlineBtn'); await p.page.waitForSelector('#onlRejoin', { timeout: 20000 }); await p.page.click('#onlRejoin'); }
async function reloadAndRejoin(p) { await reloadKeepStorage(p.page); await rejoin(p); }
const recordsMatch = async ps => { const [a, b] = await Promise.all(ps.map(snap)); return a.phase === 'over' && JSON.stringify(a.sc) === JSON.stringify(b.sc) && JSON.stringify(a.st) === JSON.stringify(b.st); };
const finishAndCheck = async (L, ps) => { const done = await lookTo(ps, () => bothFinalCard(ps), 300000); ok(`${L}: the match still reaches the final card on both pages`, done); if (done) ok(`${L}: and the two records are identical`, await recordsMatch(ps), await Promise.all(ps.map(snap))); ok(`${L}: no JS errors`, ps.every(p => !p.errors.length), ps.map(p => p.errors)); };

async function Ireload() {
  console.log('I. reloads at other moments, and the resend path under attack');
  // I1: the guest reloads while its ball is in the air (the shot never gets reported)
  { const bus = new Bus(), { host, guest } = await startMatch(bus, 'Sam', 'Kim'); await H1v1.setBrowser; const ps = [host, guest];
    const air = await lookTo(ps, () => E(guest, () => G.state === 'flight'), 120000); ok('I1 setup: the guest is in flight', air);
    if (air) { await reloadAndRejoin(guest); await finishAndCheck('I1 guest reloads mid-flight', ps); }
    for (const p of ps) await p.ctx.close(); }
  // I2: the host reloads right as the guest's hole-out is reported (hole end)
  { const bus = new Bus(), { host, guest } = await startMatch(bus, 'Sam', 'Kim'); const ps = [host, guest];
    const holed = await lookTo(ps, () => E(guest, () => ONL.M.done.g || ONL.M.done.h || ONL.M.phase === 'over'), 200000); ok('I2 setup: a player has just holed out', holed);
    if (holed && !(await bothFinalCard(ps))) { await reloadAndRejoin(host); await finishAndCheck('I2 host reloads at hole end', ps); } else if (holed) ok('I2: (the match was already over when the reload came; covered by I4)', true);
    for (const p of ps) await p.ctx.close(); }
  // I3: both reload at the same moment, both aiming
  { const bus = new Bus(), { host, guest } = await startMatch(bus, 'Sam', 'Kim'); const ps = [host, guest];
    const mid = await lookTo(ps, () => E(guest, () => ONL.M.st.h >= 1 && ONL.M.st.g >= 1 && ONL.M.phase === 'play' && G.state === 'aim'), 200000); ok('I3 setup: both have played a shot', mid);
    if (mid) { await Promise.all([reloadKeepStorage(host.page), reloadKeepStorage(guest.page)]); await rejoin(host); await rejoin(guest); await finishAndCheck('I3 both reload together', ps); }
    for (const p of ps) await p.ctx.close(); }
  // I4: reloads at the final card, host then guest
  { const bus = new Bus(), { host, guest } = await startMatch(bus, 'Sam', 'Kim'); const ps = [host, guest];
    const fin = await lookTo(ps, () => bothFinalCard(ps), 300000); ok('I4 setup: both on the final card', fin);
    if (fin) { await reloadKeepStorage(host.page); await waitF(host, () => window.__golf && ONL.avail === 'ok'); await sleep(1500);
      const h = await E(host, () => ({ st: G.state, role: ONL.role, hasRejoin: !!document.querySelector('#onlRejoin'), saved: !!ONL.saved })); ok('I4: a reloaded host after the match is over is not stuck (title or a card, no half-restored match)', h.st === 'title' || h.st === 'card', h);
      await reloadKeepStorage(guest.page); await waitF(guest, () => window.__golf && ONL.avail === 'ok'); await sleep(1000); const g = await E(guest, () => ({ st: G.state })); ok('I4: and the guest as well', g.st === 'title' || g.st === 'card', g); }
    ok('I4: no JS errors', ps.every(p => !p.errors.length), ps.map(p => p.errors)); for (const p of ps) await p.ctx.close(); }

  // I5/I6: the resend path with the real pair; the host is made to lose the guest's shot (topic dropped), then a hostile "host" keeps saying "I lack your shot"
  { const bus = new Bus(), { host, guest, code } = await startMatch(bus, 'Sam', 'Kim'); const ps = [host, guest];
    const turn = await lookTo(ps, () => E(guest, () => G.state === 'aim' && G.meter.phase === 0 && ONL.M.turn === onlMe() && ONL.M.phase === 'play'), 150000); ok('I5 setup: it is the guest\'s turn', turn);
    if (turn) {
      bus.dropTopics.add('shot'); await E(guest, H1v1.STEP); let pend = false; for (let k = 0; k < 60 && !pend; k++) { pend = await E(guest, () => !!ONL.pendingShot); if (!pend) { await E(guest, H1v1.STEP); await sleep(150); } }
      ok('I5 setup: the guest has an unacknowledged shot (the host never got it)', pend);
      const gM = await snap(guest), hM = await snap(host), mine = gM.st.g; bus.log.length = 0;
      // a hostile or confused host: the same record number as the guest's, without the shot, 200 times in a burst
      await E(host, ([seq]) => { for (let i = 0; i < 200; i++) { const m = JSON.parse(JSON.stringify(ONL.M)); m.seq = seq; onlSend('state', { m }); } }, [gM.seq]); await sleep(3500);
      const resent = bus.log.filter(l => l.topic === 'shot' && l.from === guest.id).length; ok('I5: 200 "I lack your shot" records in a burst make the guest resend at most a few times (one per 1.5 s)', resent <= 4, { resent });
      // let the shot through: the host applies it once, and repeated resends of the same shot change nothing
      bus.dropTopics.delete('shot'); await E(guest, () => { ONL.lastShot && onlSend('shot', ONL.lastShot); }); await sleep(800);
      const h1 = await snap(host); ok('I5: the host applies the resent shot exactly once (strokes ' + h1.st.g + ' = the guest\'s ' + mine + ')', h1.st.g === mine && h1.seq > hM.seq, { h1: h1.st, gM: gM.st });
      const sent = bus.log.filter(l => l.topic === 'shot' && l.from === guest.id).map(l => l.data); const first = sent[0] || null;
      await E(guest, () => { for (let i = 0; i < 6; i++) { ONL.lastShot && onlSend('shot', ONL.lastShot); } }); await sleep(800);
      const h2 = await snap(host); ok('I6: replaying the same shot six more times does not add a stroke or move the ball', JSON.stringify(h2.st) === JSON.stringify(h1.st) && JSON.stringify(h2.ball) === JSON.stringify(h1.ball), { h1: h1.st, h2: h2.st });
      await E(guest, ([pin]) => { const o = ONL.lastShot; onlSend('shot', Object.assign({}, o, { res: 'holed', end: pin, to: pin, st: o.st })); onlSend('shot', Object.assign({}, o, { n: o.n + 1, st: o.st + 1 })); }, [await E(host, () => onlHolesOf(ONL.M.set)[0].pin)]); await sleep(800);
      const h3 = await snap(host); ok('I6: a changed copy of the shot (holed in the cup, or one stroke ahead) is not accepted in its place', !h3.done.g && h3.st.g === h1.st.g, { h1: h1.st, h3: h3.st, done: h3.done });
      void first; }
    ok('I5/I6: no JS errors', ps.every(p => !p.errors.length), ps.map(p => p.errors)); for (const p of ps) await p.ctx.close(); }
}

(async () => {
  browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const only = process.argv[2];
  if (!only || only === 'A') await A(new Bus());
  if (!only || only === 'B') await Bfam(new Bus());
  if (!only || only === 'C') await C(new Bus());
  if (!only || only === 'D') await Dnullby();
  if (!only || only === 'E') await Eround3();
  if (!only || only === 'F') await Ffresh();
  if (!only || only === 'G') await Gfive();
  if (!only || only === 'H') await Hfinal();
  if (!only || only === 'I') { H1v1.setBrowser(browser); await Ireload(); }
  await browser.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
