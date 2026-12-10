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
async function openLobby(p, name) { await waitF(p, () => ONL.avail === 'ok'); await p.page.click('#onlineBtn'); await p.page.waitForSelector('#onlSheet:not(.hidden)'); await p.page.fill('#onlName', name); }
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
async function rogue(bus, code, presence) {
  const x = await player(bus, 'X', {}); await x.page.evaluate(async ([code, pres]) => { const r = await claude.use('room'); window.__room = await r.join('ccg-match-' + code.toLowerCase()); await window.__room.presence(pres); }, [code, presence]);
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

(async () => {
  browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const only = process.argv[2];
  if (!only || only === 'A') await A(new Bus());
  if (!only || only === 'B') await Bfam(new Bus());
  await browser.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
