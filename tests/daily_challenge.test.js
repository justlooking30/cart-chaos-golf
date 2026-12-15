const { clickMore } = require('./lib');
/* Daily Challenge (issue #106): seed determinism, date rollover, board save and name filter, finished vs quit, offline local best, title button.
   Run: node tests/daily_challenge.test.js [GAME_ROOT]. Needs Playwright; three.js comes from vendor/three. */
const assert = require('assert'); const { chromium, devices } = require('playwright'); const path = require('path');
const { threePath } = require('./three_path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const DC = require(path.join(root, 'js/dailycore.js')), NF = require(path.join(root, 'js/namefilter.js'));
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };

// ---- unit: seed, rollover, rows, write rule (no browser) ----
console.log('unit');
const TR = ['park-0-1', 'park-3-2', 'coast-0-3']; // (the real list is every race in TRACKS; three stand in for it here)
check(JSON.stringify(DC.challenge('2026-12-07', TR)) === JSON.stringify(DC.challenge('2026-12-07', TR)), 'the same day and tracks always give the same challenge');
check(DC.challenge('2026-12-07', TR).seed === DC.seedOf('2026-12-07'), 'the seed is the hash of the day key');
const days = Array.from({ length: 30 }, (_, i) => DC.dayKey(new Date(Date.UTC(2026, 11, 1 + i)))), picks = days.map(d => DC.challenge(d, TR).track);
check(new Set(picks).size === TR.length, 'over 30 days every track comes up (' + picks.join(',').replace(/park-0-1/g, 'A').replace(/park-3-2/g, 'B').replace(/coast-0-3/g, 'C').replace(/,/g, '') + ')');
check(DC.challenge('2026-12-07', TR).track === DC.challenge('2026-12-07', TR).track && DC.challenge('2026-12-07', ['a', 'b', 'c']).track !== undefined, 'works with any track list');
check(DC.dayKey(new Date('2026-12-07T23:59:59.999Z')) === '2026-12-07' && DC.dayKey(new Date('2026-12-08T00:00:00.000Z')) === '2026-12-08', 'the day rolls over at 00:00 UTC');
check(DC.dayKey(new Date('2026-12-07T23:30:00-08:00')) === '2026-12-08', 'the day key is UTC whatever the local time zone');
let st = {}; for (let i = 1; i <= 9; i++) st = DC.withBest(st, '2026-12-0' + i, 5000 + i);
check(Object.keys(st).length === 7 && !st['2026-12-01'] && st['2026-12-09'] === 5009, 'local bests keep the last 7 days');
{ const D = '2026-12-05'; // (local bests are keyed by day: withBest ignores anything that is not a YYYY-MM-DD key)
  check(DC.withBest({ [D]: 5000 }, D, 6000)[D] === 5000 && DC.withBest({ [D]: 5000 }, D, 4000)[D] === 4000 && DC.withBest({ [D]: 5000 }, D, 5000)[D] === 5000, 'a local best only ever improves');
  check(DC.withBest({}, D, 6000)[D] === 6000 && DC.withBest({ [D]: 'x' }, D, 6000)[D] === 6000 && DC.withBest({ [D]: -4 }, D, 6000)[D] === 6000, 'the first run, or one after a damaged saved value, becomes the best');
  const junk = [NaN, Infinity, -Infinity, -1, 0, '4000', null, undefined, {}, [4000]]; check(junk.every(v => DC.withBest({ [D]: 5000 }, D, v)[D] === 5000 && !(D in DC.withBest({}, D, v))), 'a time that is not a number, or not above zero, is never stored and never replaces a best');
  check(Object.keys(DC.withBest({}, 'a', 4000)).length === 0 && Object.keys(DC.withBest({}, '__proto__', 4000)).length === 0 && !('x' in DC.withBest(JSON.parse('{"__proto__":{"x":1},"constructor":5,"2026-12-01":7000}'), D, 6000)), 'a key that is not a day, or a prototype key in a saved best, is ignored'); }
const docs = { u1: { name: 'Cassidy', ms: 90000 }, u2: { name: 'b1tch', ms: 80000 }, u3: { name: 'Ok Name', ms: 'x' }, u4: { name: 'Zed Park', ms: -5 }, u5: null, u6: { name: 'Pat Lee', ms: 85000 } };
const rows = DC.entries(docs, NF, 'u1');
check(rows.length === 3 && rows.map(r => r.id).join() === 'u2,u6,u1', 'invalid entries are dropped and rows are sorted fastest first');
check(rows[0].name === NF.fallback('u2') && !rows.some(r => /b1tch/.test(r.name)), 'a profane name written by another client shows as the stable fallback name');
check(rows.find(r => r.id === 'u1').me && !rows.find(r => r.id === 'u2').me, 'your own row is marked');
check(DC.toWrite({ ms: 80000 }, 90000, 'Cassidy', 'u1', NF) === null && DC.toWrite({ ms: 80000 }, 80000, 'Cassidy', 'u1', NF) === null, 'a slower or equal run does not overwrite the stored time');
const w = DC.toWrite({ ms: 90000 }, 80000, 'Cassidy', 'u1', NF); check(w && w.ms === 80000 && w.name === 'Cassidy', 'a faster run overwrites it');
check(DC.toWrite(undefined, 80000, 'b1tch', 'u9', NF).name === NF.fallback('u9'), 'a bad name is replaced before it is written');

// ---- browser ----
const dev = n => { const { defaultBrowserType, ...d } = devices[n]; return d; };
const FAKE_DB = `(() => { const store = {}; const col = n => store[n] = store[n] || {}; const subs = {};
  const snap = n => ({ docs: Object.entries(col(n)).map(([id, v]) => ({ id, data: () => v })), metadata: { fromCache: false } });
  const fire = n => (subs[n] || []).forEach(f => f(snap(n)));
  window.__db = store; window.__writes = [];
  const db = { collection: n => ({ onSnapshot(cb) { (subs[n] = subs[n] || []).push(cb); setTimeout(() => cb(snap(n)), 0); return () => {}; },
    doc: id => ({ get: async () => ({ exists: id in col(n), data: () => col(n)[id] }), set: async v => { col(n)[id] = JSON.parse(JSON.stringify(v)); window.__writes.push([n, id]); fire(n); }, update: async v => { Object.assign(col(n)[id] = col(n)[id] || {}, v); fire(n); } }) }) };
  window.claude = { use: async k => k === 'db' ? db : k === 'user' ? { id: async () => 'me1' } : null }; })();`;
let openBrowser = null;
async function run(name, opts, shared) {
  console.log(name + (shared ? ' (shared board)' : ' (offline)'));
  const b = openBrowser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), c = await b.newContext(opts), p = await c.newPage(), errors = [];
  await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith('file:')) return r.continue();
    if (/GLTFLoader/.test(u)) return r.fulfill({ path: threePath(root, 'gltf'), contentType: 'text/javascript' });
    if (/three(\.min)?\.js|r128/.test(u)) return r.fulfill({ path: threePath(root, 'three'), contentType: 'text/javascript' });
    return r.abort(); });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { try { localStorage.setItem('ccg-guided', 'done'); } catch (e) {} }); // (the first-launch guided-hole offer replaces the title buttons: this test is about the normal title)
  if (shared) await p.addInitScript(FAKE_DB);
  await p.goto('file://' + root + '/index.html'); await p.waitForTimeout(2500);
  await p.evaluate(() => { const m = document.getElementById('modePick'); if (m && !m.classList.contains('hidden')) document.getElementById('pickChaos').click(); localStorage.removeItem('ccg-daily'); });
  const today = await p.evaluate(() => dailyToday()), ch = await p.evaluate(() => dailyToday_challenge());
  // title button
  const tb = await p.evaluate(() => { const b = document.getElementById('dailyBtn'), r = b.getBoundingClientRect(), m = document.querySelector('#title .tmain').getBoundingClientRect(); return { txt: b.textContent, inside: r.left >= 0 && r.right <= innerWidth && m.bottom <= innerHeight && m.top >= 0, h: r.height, vh: innerHeight, mb: m.bottom }; });
  check(/Daily challenge/.test(tb.txt) && tb.txt.includes(await p.evaluate(t => TRACKS[t].name, ch.track)), "the title button shows today's track: " + tb.txt.replace(/\s+/g, ' '));
  check(tb.inside, `the title (with the button) still fits one screen (panel bottom ${Math.round(tb.mb)} of ${tb.vh})`);
  check(await p.evaluate(() => new Set([...document.querySelectorAll('#title button')].filter(x => x.offsetParent).map(x => x.getBoundingClientRect().top + ':' + x.getBoundingClientRect().left)).size > 5), 'no two title buttons sit on top of each other');
  // helpers
  const throughGates = async () => { for (let guard = 0; guard < 200 && await p.evaluate(() => !!TT.run); guard++) { await p.evaluate(() => { if (!TT.run || TT.run.trans) return; const g = TT.gates[TT.run.next]; if (g) { cart.pos.set(g.x, g.y, g.z); cart.v = 0; } }); await p.waitForTimeout(150); } }; // every gate of every hole of the race, through the hole-to-hole fades
  const finishRun = async () => { await p.waitForFunction(() => TT.run && TT.run.daily, null, { timeout: 20000 }); await p.evaluate(() => { if (CH.hold === 'fly') chFlyEnd(); TT.run.count = 0; TT.run.t = 60; }); // (a lap the board accepts: the game only posts times from 5 s to 1 h, and teleporting through the gates takes about 2 s)
    await throughGates(); await p.waitForTimeout(300); };
  const ui = () => p.evaluate(() => ({ prompt: document.getElementById('chNamePrompt').classList.contains('open'), card: document.getElementById('chFinish').classList.contains('open'), cardText: document.getElementById('chFinish').innerText, store: localStorage.getItem('ccg-daily') }));
  // quit: no prompt, no card, no best
  await clickMore(p, '#dailyBtn'); await p.waitForFunction(() => G.state === 'drive' && TT.run && TT.run.daily, null, { timeout: 20000 });
  await p.evaluate(() => { if (CH.hold === 'fly') chFlyEnd(); TT.run.count = 0; }); await p.evaluate(() => chLeaveDrive()); await p.waitForTimeout(300);
  let s = await ui(); check(!s.prompt && !s.card && !s.store, 'quitting a daily run shows no prompt or card and saves no best');
  check(await p.evaluate(() => { if (G.state !== 'title') exitDrive(); return true; }), 'back to the title');
  await p.waitForTimeout(800);
  // a finished run
  await p.evaluate(() => document.getElementById('dailyBtn').click()); await finishRun(); s = await ui();
  if (shared) {
    check(s.prompt, 'shared board: a finished daily run asks for a name');
    await p.fill('#chPromptName', 'b1tch'); await p.click('#chPromptOk'); check(await p.evaluate(() => document.getElementById('chNamePrompt').classList.contains('open')), 'a rejected name is blocked');
    await p.fill('#chPromptName', 'Cassidy'); await p.click('#chPromptOk'); await p.waitForTimeout(600); s = await ui();
    const db = await p.evaluate(t => window.__db['daily-' + t], today);
    check(db && db.me1 && db.me1.name === 'Cassidy' && db.me1.ms > 0, "the run is saved to today's board under the chosen name (collection daily-" + today + ')');
    check(await p.evaluate(() => Object.keys(window.__db.laps || {}).length === 0), "it did not write to the Time Trial board ('laps')");
  } else check(!s.prompt, 'offline: no name prompt (the local best only)');
  check(s.card && /Daily challenge/.test(s.cardText) && s.cardText.includes(today), 'a short results card opens with the day');
  const local = JSON.parse((await ui()).store || '{}'); check(local[today] > 0, 'the local daily best is saved (ccg-daily) under ' + today);
  const first = local[today];
  // a slower run keeps the best; a faster one replaces it
  await p.evaluate(() => { dailyBegin(); }); await p.waitForFunction(() => TT.run && TT.run.daily, null, { timeout: 10000 }); await p.evaluate(() => { if (CH.hold === 'fly') chFlyEnd(); TT.run.count = 0; TT.run.t = 600; });
  await throughGates();
  await p.waitForTimeout(400); if (shared) { if (await p.evaluate(() => document.getElementById('chNamePrompt').classList.contains('open'))) await p.click('#chPromptOk'); await p.waitForTimeout(500); }
  const second = JSON.parse((await ui()).store)[today]; check(second === first, 'a slower run does not replace the daily best');
  if (shared) { const d = await p.evaluate(t => window.__db['daily-' + t].me1.ms, today); check(d === first, 'nor the posted time');
    // another player's profane name is shown as the fallback, and the board lists both
    await p.evaluate(([t, f]) => { dailyCol(t).doc('u2').set({ name: 'b1tch', ms: Math.round(f / 2), at: 1 }); }, [today, first]); await p.waitForTimeout(600);
    const txt = await p.evaluate(() => document.getElementById('chFinish').innerText);
    check(!/b1tch/.test(txt) && /Golfer \d{4}/.test(txt), "another player's blocked name shows as a fallback name on the card");
    check(/Cassidy/.test(txt), 'your name is on the board');
  }
  check(!errors.length, 'no JS errors' + (errors.length ? ': ' + errors[0] : ''));
  await b.close();
}
(async () => {
  for (const [name, opts, shared] of [['phone 390x844', { ...dev('iPhone 14'), viewport: { width: 390, height: 844 } }, false], ['phone 390x844', { ...dev('iPhone 14'), viewport: { width: 390, height: 844 } }, true], ['desktop 1280x720', { viewport: { width: 1280, height: 720 } }, true]]) {
    try { await run(name, opts, shared); } catch (e) { fails++; try { await openBrowser.close(); } catch (x) {} console.log('  FAIL ' + name + (shared ? ' (shared board)' : ' (offline)') + ' stopped: ' + String(e.message || e).split('\n')[0]); } // (a stuck step is a failed check, not a crash with a stack dump; the browser is closed below)
  }
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
