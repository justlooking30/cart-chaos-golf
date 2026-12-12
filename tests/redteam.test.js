/* Red-team regression tests (docs/security/REDTEAM.md). Every check here failed on origin/main before its fix.
   Local only: the game is loaded from file://, every http(s) request is aborted, and "another player" is a fake window.claude written below.
   Run: node tests/redteam.test.js   (needs Playwright; Chromium with swiftshader flags) */
const { chromium } = require('playwright'); const path = require('path');
const root = path.resolve(process.env.GAME_ROOT || path.join(__dirname, '..'));
let fails = 0; const check = (ok, msg, extra) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg + (!ok && extra !== undefined ? '  ' + JSON.stringify(extra).slice(0, 300) : '')); if (!ok) fails++; };
const run = n => !process.env.ONLY || process.env.ONLY.split(',').includes(String(n)); // ONLY=2,3 runs just those sections
const XSS = '<img src=x onerror=window.__xss=1>';

// a stand-in for the artifact runtime: window.claude.use('db'|'user'). __fake.set(collection, [{id, data}]) pushes a snapshot to the game's listener, so tests can play a hostile other player
const FAKE = () => {
  const F = window.__fake = { cols: {}, subs: {}, writes: [] };
  const snap = n => ({ docs: (F.cols[n] || []).map(d => ({ id: d.id, data: () => d.data })), metadata: { fromCache: false } });
  F.set = (n, docs) => { F.cols[n] = docs; (F.subs[n] || []).forEach(cb => cb(snap(n))); };
  const db = { collection: n => ({ onSnapshot: cb => { (F.subs[n] = F.subs[n] || []).push(cb); setTimeout(() => cb(snap(n)), 0); return () => {}; },
    doc: id => ({ get: async () => ({ exists: false, data: () => undefined }), set: async d => { F.writes.push([n, id, d]); }, update: async d => { F.writes.push([n, id, d]); } }) }) };
  window.claude = { use: async k => k === 'db' ? db : k === 'user' ? { id: async () => 'me-uid' } : null };
};

async function open(browser, { storage = {}, fake = false, w = 640, h = 360 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } }), page = await ctx.newPage(), errors = [];
  await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => { if (m.type() === 'error' && /^frame/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(([s, f]) => { try { for (const k in s) localStorage.setItem(k, s[k]); } catch (e) {} }, [storage, fake]);
  if (fake) await page.addInitScript(FAKE);
  await page.goto('file://' + root + '/index.html'); await page.waitForFunction(() => window.__golf, null, { timeout: 120000 }); await page.waitForTimeout(1200);
  return { ctx, page, errors };
}
const base = { 'ccg-mode': 'chaos', 'ccg-guided': 'done' };

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });

  console.log('1. Family: nothing behind the first-launch mode choice can start');
  if (run(1)) { const { ctx, page, errors } = await open(browser, { storage: { 'ccg-guided': 'done' } }); // no ccg-mode: first launch
    const open0 = await page.evaluate(() => !$('modePick').classList.contains('hidden')); check(open0, 'the mode choice is showing on first launch');
    await page.evaluate(() => { if (document.activeElement) document.activeElement.blur(); }); await page.mouse.click(4, 4);
    for (const k of ['Enter', 'Space', 'KeyO', 'KeyB']) await page.keyboard.press(k); await page.waitForTimeout(800);
    const r = await page.evaluate(() => ({ st: G.state, chosen: FAMILY.chosen, stored: localStorage.getItem('ccg-mode'), inert: [...$('title').children].filter(c => c.id !== 'modePick' && c.hasAttribute('inert')).length }));
    check(r.st === 'title' && !r.chosen && r.stored === null, 'Space / Enter / O / B under the dialog start nothing and choose nothing (no Classic round by accident)', r);
    check(r.inert > 0, 'the title behind the choice is inert (Tab cannot reach it)', r);
    await page.keyboard.press('Tab'); const foc = await page.evaluate(() => document.activeElement && document.activeElement.closest('#modePick') ? 'in' : (document.activeElement && document.activeElement.id) || 'body');
    check(foc === 'in' || foc === 'body', 'Tab does not land on a title button behind the dialog', foc);
    await page.click('#pickFamily'); await page.waitForTimeout(300);
    const a = await page.evaluate(() => ({ fam: famOn(), hid: $('modePick').classList.contains('hidden'), inert: [...$('title').children].some(c => c.hasAttribute('inert')) }));
    check(a.fam && a.hid && !a.inert, 'picking Family closes the dialog and un-locks the title', a);
    check(!errors.length, 'no JS errors', errors); await ctx.close(); }

  console.log('2. Tampered ccg-chal / ccg-best-fish / ccg-daily / voice / text size');
  if (run(2)) { const chal = JSON.stringify({ done: { splash: 1, bigair: 1, tonup: 1, stunt: 1, fish: 1, survivor: 1, lap: 1, evil: 1 }, sel: { radio: 99, horn: -5, paint: 'x', trail: {} }, tt: { 'park-0-1': 'oops', 'park-1-1': [{ t: 'a', name: { x: 1 }, date: 5 }, null, 7, { t: 80, name: XSS + 'long', date: '2026-01-01', splits: 'x' }] },
      name: ['Bob'], best: { air: 'x', mph: null }, ghost: { 'park-0-1': [[1, 2, 3, 4], [null]], 'park-1-1': [[1, 2, 3, 4], [5, 6, 7, 8]] } });
    const { ctx, page, errors } = await open(browser, { storage: { ...base, 'ccg-chal': chal, 'ccg-best-fish': JSON.stringify({ name: XSS, wt: 'x' }), 'ccg-daily': '{"2026-12-10":"x","__proto__":{"a":1},"2020-01-01":-5,"2026-12-09":1e999}',
      'ccg-daisy-voice': '../../x', 'ccg-textsize': 'constructor' } });
    const r = await page.evaluate(() => { const o = {}; try { chRefreshQuick(); o.quick = 'ok'; } catch (e) { o.quick = String(e); }
      try { for (const t of ['park-0-1', 'park-1-1']) { const d = document.createElement('div'); document.body.appendChild(d); chLbRender(d, t); } o.lb = 'ok'; } catch (e) { o.lb = String(e); }
      try { chPanelRender(); o.panel = 'ok'; } catch (e) { o.panel = String(e); }
      try { chHonk(); o.horn = 'ok'; } catch (e) { o.horn = String(e); }
      o.sel = JSON.stringify(CHS.sel); o.name = typeof CHS.name; o.tt = Array.isArray(CHS.tt['park-0-1']) && Array.isArray(CHS.tt['park-1-1']); o.beach = CHS.tt['park-1-1'].length; o.ghost = Object.keys(CHS.ghost).join(','); o.done = Object.keys(CHS.done).sort().join(',');
      o.daily = [dailyLocalBest('2026-12-10'), dailyLocalBest('2026-12-09'), dailyLocalBest('2020-01-01')].join(','); o.voice = daisyVoice; o.ts = document.documentElement.dataset.textSize; return o; });
    check(r.quick === 'ok' && r.lb === 'ok' && r.panel === 'ok' && r.horn === 'ok', 'radio, horn, board and Goals panel survive a damaged ccg-chal', r);
    check(r.sel === '{"radio":0,"horn":0,"paint":0,"trail":1}', 'out-of-range selections reset', r.sel);
    check(r.name === 'string' && r.tt && r.beach === 1 && r.ghost === 'park-1-1' && !/evil/.test(r.done), 'name, boards, ghost and unlock ids are clamped to what the game writes', r);
    check(r.daily === ',,', 'a daily best that is not a real lap time (text, negative, Infinity) is ignored', r.daily);
    check(r.voice === 'heart' && !(await page.$('script[src*="../"]')), 'a path in ccg-daisy-voice never becomes a script URL', r.voice);
    check(r.ts === 'normal', 'prototype key in ccg-textsize falls back to normal', r.ts);
    await page.evaluate(() => document.getElementById('driveBtn').click()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(500);
    const f = await page.evaluate(() => DRV.bestFish);
    check(f === null, 'ccg-best-fish with markup and a non-number weight is dropped (showMsg takes HTML)', f);
    check(!(await page.evaluate(() => window.__xss)), 'no script ran');
    check(!errors.length, 'no JS errors', errors); await ctx.close(); }

  console.log('3. Tampered ccg-round (resume save)');
  if (run(3)) { const bad = [
      { v: 1, course: 'coast', hole: 1, scores: Array(40).fill(3), diff: 'easy', strokes: 3, len: 'front3' },
      { v: 1, course: 'coast', hole: 1, scores: [-1e9], diff: 'easy', strokes: 3, len: 'front3' },
      { v: 1, course: 'coast', hole: 1, scores: [3], diff: 'easy', strokes: 1e9, len: 'front3' },
      { v: 1, course: 'coast', hole: 1, scores: [3], diff: 'easy', strokes: 3, len: 'front3', ball: [1e30, -1e30], tab: '<b>x', vsPaul: true, pscores: 'x', pball: [1e300, 1] },
    ];
    const { ctx, page, errors } = await open(browser, { storage: { ...base } });
    for (const [i, o] of bad.entries()) {
      const r = await page.evaluate(o => { localStorage.setItem('ccg-round', JSON.stringify(o)); const l = roundLoad(); const out = { loaded: !!l }; if (l) { try { resumeRound(); out.state = G.state; out.ball = [G.ball.x, G.ball.z].every(Number.isFinite) && Math.abs(G.ball.x) < 4000; out.tab = G.tab; out.scores = G.scores.length; } catch (e) { out.err = String(e); } } return out; }, o);
      check(!r.err && (!r.loaded || (r.ball !== false && r.tab === 0 && r.scores <= 9)), `hostile save #${i + 1} is rejected or cleaned, never crashes`, r);
      await page.evaluate(() => { try { backToTitle(); } catch (e) {} localStorage.removeItem('ccg-round'); }); await page.waitForTimeout(300);
    }
    check(!errors.length, 'no JS errors', errors); await ctx.close(); }

  console.log('4. Hostile other player on the shared leaderboard and the daily board');
  if (run(4)) { const { ctx, page, errors } = await open(browser, { storage: { ...base }, fake: true });
    await page.waitForFunction(() => SB.status === 'live', null, { timeout: 20000 });
    const day = await page.evaluate(() => dailyToday());
    const docs = [
      { id: '__proto__', data: { ghost: { name: 'Proto Pete', 'park-0-1': { ms: 30000, at: 1 } } } },
      { id: 'xss', data: { name: XSS, 'park-0-1': { ms: 61000, at: 1e20 } } },
      { id: 'rtl', data: { name: '‮evil‬', 'park-0-1': { ms: 62000, at: 'x' } } },
      { id: 'zw', data: { name: 'Fa​ke', 'park-0-1': { ms: 62500, at: -3 } } },
      { id: 'huge', data: { name: 'y'.repeat(100000), 'park-0-1': { ms: 63000, at: 1 } } },
      { id: 'obj', data: { name: { a: 1 }, 'park-0-1': { ms: 64000, at: {} } } },
      { id: 'tiny', data: { name: 'Speedy', 'park-0-1': { ms: 1, at: 1 } } },
      { id: 'big', data: { name: 'Slowpoke', 'park-0-1': { ms: 1e300, at: 1 } } },
      { id: 'str', data: { name: 'Stringy', 'park-0-1': { ms: '5', at: 1 } } },
      { id: 'null', data: null }, { id: 'num', data: 7 }, { id: 'arr', data: [1, 2] },
      { id: 'ok', data: { name: 'Real Golfer', 'park-0-1': { ms: 70000, at: Date.now() } } },
    ];
    const r = await page.evaluate(([docs, day]) => {
      __fake.set('laps', docs); __fake.set('daily-' + day, docs.map(d => ({ id: d.id, data: d.data && typeof d.data === 'object' && d.data.park ? { name: d.data.name, ms: d.data.park.ms, at: d.data.park.at } : d.data })));
      const o = {}; o.protoNull = Object.getPrototypeOf(SB.docs) === null; o.ghostId = Object.keys(SB.docs).includes('ghost');
      const el = document.createElement('div'); document.body.appendChild(el);
      try { chLbRender(el, 'park-0-1'); o.lb = 'ok'; } catch (e) { o.lb = String(e); }
      o.lbRows = [...el.querySelectorAll('tr')].slice(1).map(tr => [...tr.cells].map(c => c.textContent)); o.lbImgs = el.querySelectorAll('img').length;
      DAILY.status = 'live'; const d2 = document.createElement('div'); document.body.appendChild(d2);
      try { DAILY.docs = SB.docs; dailyWatch(day); DAILY.status = 'live'; DAILY.docs = (() => { const m = Object.create(null); __fake.cols['daily-' + day].forEach(x => { if (x.data && typeof x.data === 'object') m[x.id] = x.data; }); return m; })(); dailyRender(d2); o.daily = 'ok'; } catch (e) { o.daily = String(e); }
      o.dRows = [...d2.querySelectorAll('tr')].slice(1).map(tr => [...tr.cells].map(c => c.textContent)); o.dImgs = d2.querySelectorAll('img').length; o.xss = window.__xss === 1; return o;
    }, [docs, day]);
    check(r.lb === 'ok' && r.daily === 'ok', 'both boards render hostile documents without throwing', r);
    check(r.protoNull && !r.ghostId, 'a document id of "__proto__" cannot inject extra entries', r);
    const names = r.lbRows.map(x => x[1]);
    check(!r.lbImgs && !r.dImgs && !r.xss, 'markup in a name is text, never DOM');
    check(!names.some(n => /[‪-‮​]/.test(n)) && names.includes('evil') && names.includes('Fake'), 'bidi-override and zero-width characters are stripped from other players\' names', names);
    check(names.every(n => n.length <= 12 + 6), 'names are capped (a 100 000-character name shows 12)', names.map(n => n.length));
    const ts = r.lbRows.map(x => x[2]);
    check(!names.includes('Speedy') && !names.includes('Slowpoke') && !names.includes('Stringy') && !names.includes('Proto Pete'), 'lap times outside 5 s to 1 h, or not numbers, are not listed', names);
    check(names.includes('Real Golfer'), 'a real entry is still listed', names);
    check(r.dRows.every(x => x[1] !== 'Speedy' && x[1] !== 'Slowpoke'), 'daily board applies the same range check', r.dRows);
    const w = await page.evaluate(async () => { __fake.writes.length = 0; await chSharedSubmit('park', 55000, 'Real Golfer'); return __fake.writes; });
    check(w.length === 1 && w[0][0] === 'laps' && w[0][1] === 'me-uid' && w[0][2].park.ms === 55000 && typeof w[0][2].name === 'string', 'a player writes only their own document', w);
    check(!errors.length, 'no JS errors', errors); await ctx.close(); }

  console.log('5. Non-finite physics and absurd shots recover (Family mode: a bad shot is a short ride, not a chase)');
  if (run(5)) { const { ctx, page, errors } = await open(browser, { storage: { ...base, 'ccg-mode': 'family' } });
    await page.evaluate(() => document.getElementById('driveBtn').click()); await page.waitForFunction(() => G.state === 'drive');
    for (const v of ['NaN', 'Infinity', '-Infinity', '1e9', '1e30']) {
      await page.evaluate(v => { cart.pos.set(0, heightAt(0, 10), 10); cart.v = Number(v); }, v); await page.waitForTimeout(900);
      const s = await page.evaluate(() => [cart.pos.x, cart.pos.y, cart.pos.z, cart.v, cam.pos.x, cam.pos.y, cam.pos.z].every(n => Number.isFinite(n) && Math.abs(n) < 2e5));
      check(s, `cart speed ${v} in Free Drive: everything is finite again within a second`);
    }
    await page.evaluate(() => { cart.pos.x = NaN; }); await page.waitForTimeout(900); check(await page.evaluate(() => Number.isFinite(cart.pos.x)), 'a NaN cart position is reset');
    await page.evaluate(() => { cart.pos.set(1e7, 0, 1e7); }); await page.waitForTimeout(900); check(await page.evaluate(() => Math.abs(cart.pos.x) < 2e5), 'a cart flung 10 000 km away is brought back');
    await page.evaluate(() => { backToTitle ? backToTitle() : 0; }); await page.waitForTimeout(500);
    await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
    for (const [pw, cv] of [[NaN, NaN], [Infinity, 1e9], [-5, 1e30], [1e9, -1e9], [0, 0]]) {
      await page.evaluate(([a, b]) => { if (G.state === 'aim') __golf.hit(a, b); }, [pw, cv]);
      let ok = false; for (let i = 0; i < 80 && !ok; i++) { await page.waitForTimeout(500); const st = await page.evaluate(() => { if (G.state === 'flight') G.ff = true; if (['cart', 'chase', 'walk'].includes(G.state)) { dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })); } return { s: G.state, f: [G.ball.x, G.ball.y, G.ball.z].every(Number.isFinite) }; }); ok = st.s === 'aim' && st.f; }
      check(ok, `hit(${pw}, ${cv}) comes back to aim with a finite ball`);
    }
    await page.evaluate(() => { G.ball.set(NaN, 5, 0); G.state = 'flight'; G.sim = null; }); await page.waitForTimeout(1200);
    check(await page.evaluate(() => [G.ball.x, G.ball.y, G.ball.z].every(Number.isFinite) && G.state !== 'flight'), 'a NaN ball in flight is put back and play continues', await page.evaluate(() => G.state));
    check(!errors.length, 'no JS errors', errors); await ctx.close(); }

  console.log('6. Spamming sounds cannot pile up audio nodes');
  if (run(6)) { const { ctx, page, errors } = await open(browser, { storage: { ...base, 'ccg-chal': JSON.stringify({ done: { bigair: 1 } }) } });
    const r = await page.evaluate(() => { audioInit(); if (!AC) return { noAC: true }; let made = 0, noises = 0; const co = AC.createOscillator.bind(AC), cb = AC.createBufferSource.bind(AC); AC.createOscillator = () => { made++; return co(); }; AC.createBufferSource = () => { noises++; return cb(); };
      for (let i = 0; i < 4000; i++) { chHonk(); tone(300, .5, 'sine', .1); noise(.3, .1, 800); } tone(NaN, .5); tone(300, NaN); noise(.2, .1, Infinity); return { made, noises }; });
    check(r.noAC || (r.made <= 110 && r.noises <= 50), '12 000 horn / tone / noise calls in one go make a bounded number of audio nodes', r);
    check(!errors.length, 'no JS errors (non-finite arguments are ignored, not thrown)', errors); await ctx.close(); }

  console.log('7. Follow-ups: emoji names, blank-looking characters, aim-state guard, lap times on write');
  if (run(7)) { const NF = require(path.join(root, 'js/namefilter.js')), ch = (...c) => String.fromCharCode(...c);
    const fam = '\u{1F468}' + ch(0x200d) + '\u{1F469}' + ch(0x200d) + '\u{1F467}', golf = '\u{1F3CC}' + ch(0xfe0f);
    check(NF.tidy(fam + ' Fam') === fam + ' Fam', 'a ZWJ family emoji keeps its joiners');
    check(NF.tidy(golf + ' Golf') === golf + ' Golf', 'VS16 styling on an emoji is kept');
    check(NF.tidy('A' + ch(0x200d) + 'B') === 'AB' && NF.tidy('x' + ch(0xfe0f) + 'y') === 'xy', 'ZWJ and VS16 between ordinary letters are still removed');
    for (const [nm, c] of [['blank braille', 0x2800], ['Hangul filler', 0x3164], ['Hangul choseong filler', 0x115f], ['halfwidth filler', 0xffa0], ['ideographic space', 0x3000], ['no-break space', 0xa0]]) {
      check(NF.tidy('Bob' + ch(c, c, c) + 'Ray') === 'Bob Ray', nm + ' counts as one space'); check(!NF.check(ch(c, c, c, c)).ok && NF.display(ch(c, c, c, c), 'u1') === NF.fallback('u1'), nm + ' alone is not a name'); }
    check(NF.check(fam + ' Fam').ok && NF.display(golf + ' Golfer', 'u') === golf + ' Golfer', 'an emoji nickname passes and displays whole');
    const { ctx, page, errors } = await open(browser, { storage: { ...base }, fake: true });
    await page.waitForFunction(() => SB.status === 'live', null, { timeout: 20000 });
    const w = await page.evaluate(async () => { __fake.writes.length = 0; const r = []; for (const ms of [1, 4999, 3600001, NaN, Infinity, '60000', 60000]) r.push(await chSharedSubmit('park', ms, 'Real Golfer')); const n = __fake.writes.length; const d = DailyCore.toWrite(null, 3, 'abc', 'u', NameFilter); return { r, n, d }; });
    check(w.n === 1 && w.d === null, 'only a lap time from 5 s to 1 h is written to the shared board (1, 4999, 3 600 001, NaN, Infinity and a string are not)', w);
    for (const [what, k] of [['G.ball NaN', 0], ['G.ball.y Infinity', 1], ['G.aimYaw NaN', 2], ['both', 3]]) {
      await page.evaluate(() => { if (G.state === 'title') document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(400);
      const before = await page.evaluate(() => ({ x: G.ball.x, z: G.ball.z, yaw: G.aimYaw }));
      await page.evaluate(k => { if (k === 0) G.ball.set(NaN, 1, 2); else if (k === 1) G.ball.y = Infinity; else if (k === 2) G.aimYaw = NaN; else { G.ball.x = 1e9; G.aimYaw = Infinity; } }, k);
      await page.waitForTimeout(500);
      const after = await page.evaluate(() => ({ ok: [G.ball.x, G.ball.y, G.ball.z, G.aimYaw].every(Number.isFinite) && Math.abs(G.ball.x) < 2e5, st: G.state, x: G.ball.x, z: G.ball.z, yaw: G.aimYaw }));
      check(after.ok && after.st === 'aim' && Math.abs(after.x - before.x) < 1 && Math.abs(after.z - before.z) < 1, `aiming with ${what}: back to the last good ball and aim next frame`, { before, after }); }
    check(!errors.length, 'no JS errors', errors); await ctx.close(); }

  await browser.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
