// One 18-hole course (#201): nothing saved by the two-course game may be lost. Seeds old-format saves, loads the game and checks them.
//   node tests/one_course_migration.js     (headless Chromium, software GL; a few minutes)
// Covered: best scores (course|len|level -> len|level, the better kept when both exist), per-hole bests, stats, goals, cosmetics and the clubhouse simulator's bests (untouched), a saved round in progress
// (old Cliffside Full 9 -> Back 9 at the same hole, Front 3 on Cliffside -> the hidden coast3, Parkland Full 9 -> Front 9), the remembered round (ccg-len), online settings from an older game (read, and sent
// back out in a form an older game still reads, except Full 18, which has no old form), the title (no Course chip, four round buttons) and the 18-hole scorecard (Out, In, Total).
const { launch, reloadKeepStorage } = require('./lib');
let fails = 0; const ok = (c, m, info) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || info === undefined ? '' : ' ' + JSON.stringify(info))); if (!c) fails++; };
const NOW = 1.7e12;
const OLD_PROG = { v: 1,
  bests: { 'parkland|front3|easy': { s: 14, r: 2, at: NOW }, 'parkland|full9|easy': { s: 41, r: 6, at: NOW }, 'coast|front3|normal': { s: 12, r: 0, at: NOW }, 'coast|full9|pro': { s: 48, r: 13, at: NOW + 5 }, 'coast|full9|easy': { s: 40, r: 5, at: NOW + 9 },
    'front9|easy': { s: 44, r: 9, at: NOW + 1 } }, // (a new-format record that collides with Parkland Full 9: the better one, 41, must survive)
  holes: { "parkland|The Welcome Mat|easy": { s: 3, at: NOW }, "coast|Gull's Rest|easy": { s: 4, at: NOW }, 'coast|The Leap|normal': { s: 2, at: NOW } },
  stats: { started: 9, finished: 5, holes: 44, birdies: 6, eagles: 1, aces: 1, water: 7, longDrive: 262, drinks: 4, mWin: 2, mLose: 1, mTie: 0, oWin: 1, oLose: 0, oTie: 0, daily: 3 },
  goals: { birdie: NOW, under: NOW + 2, rounds3: NOW + 3 }, sel: { ball: 'sun', tracer: 'green', flag: 'gold' },
  sim: { range: { best: 233, shots: 40 }, long: { best: 301, n: 3 }, ctp: { 'coast|2': 5, 'parkland|0': 9 }, holes: { 'coast|3': 3 }, plays: 6, relax: 1, sauna: { visits: 2, best: 120, hot: 1 } } };
// each seed is a fresh browser context whose first script writes the old-format items before the game starts (reloading a file:// page loses or keeps stale localStorage, see lib.js)
const { chromium } = require('playwright'); const path = require('path'); let ctxs = [];
const seed = async (page0, items) => {
  for (const c of ctxs) await c.close().catch(() => {}); ctxs = [];
  const b = page0.context().browser(), ctx = await b.newContext({ viewport: { width: 640, height: 360 } }); ctxs.push(ctx);
  await ctx.addInitScript(i => { try { localStorage.clear(); localStorage.setItem('ccg-mode', 'chaos'); localStorage.setItem('ccg-guided', 'done'); for (const k of Object.keys(i)) localStorage.setItem(k, typeof i[k] === 'string' ? i[k] : JSON.stringify(i[k])); } catch (e) {} }, items);
  const page = await ctx.newPage(); page.setDefaultTimeout(300000); page.on('pageerror', e => log.errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) log.frame.push(m.text()); });
  await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await page.goto('file://' + path.resolve(__dirname, '..') + '/index.html', { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(800); return page;
};
const OLD_ROUND = (len, course, hole, scores) => ({ v: 1, len, course, hole, strokes: 0, scores, diff: 'easy', vsPaul: false, tab: 0, ball: [0, 0], pscores: [], pstrokes: 0, pball: [0, 0], pdone: false });

(async () => {
  const { browser, page: page0, log } = await launch(); let page = page0;
  const bad = () => [...log.errors, ...log.frame];

  // 1. progression: every record moves to its new key, none is lost
  page = await seed(page0, { 'ccg-progress': OLD_PROG });
  let r = await page.evaluate(() => ({ b: PROG.bests, h: PROG.holes, st: PROG.stats, g: PROG.goals, sel: PROG.sel, sim: PROG.sim, saved: JSON.parse(localStorage.getItem('ccg-progress') || 'null') }));
  const B = r.b, v = (k, s, rr) => B[k] && B[k].s === s && B[k].r === rr;
  ok(v('front3|easy', 14, 2) && v('coast3|normal', 12, 0) && v('back9|pro', 48, 13) && v('back9|easy', 40, 5), 'Front 3 and Full 9 records move to front3 / coast3 / back9 / back9 with their scores', B);
  ok(v('front9|easy', 41, 6), 'Parkland Full 9 (41) and a new-format Front 9 (44) collide: the better one is kept', B);
  ok(Object.keys(B).length === 5 && !Object.keys(B).some(k => /^(coast|parkland)\|/.test(k)), 'five records, no old-format keys left', Object.keys(B));
  ok(Object.keys(r.h).length === 3 && r.h["coast|Gull's Rest|easy"].s === 4 && r.h['coast|The Leap|normal'].s === 2, 'the best score on each hole is untouched', r.h);
  ok(r.st.birdies === 6 && r.st.aces === 1 && r.st.finished === 5 && r.st.longDrive === 262 && r.st.mWin === 2 && r.st.oWin === 1 && r.st.daily === 3, 'career stats are untouched', r.st);
  ok(r.g.birdie === NOW && r.g.under === NOW + 2 && r.g.rounds3 === NOW + 3 && r.sel.ball === 'sun' && r.sel.tracer === 'green' && r.sel.flag === 'gold', 'goals and unlocked cosmetics are untouched', { g: r.g, sel: r.sel });
  ok(r.sim.range.best === 233 && r.sim.ctp['coast|2'] === 5 && r.sim.holes['coast|3'] === 3 && r.sim.sauna.visits === 2, 'the clubhouse simulator bests are untouched', r.sim);
  const bestsText = await page.evaluate(() => { progTitleRefresh(); return document.getElementById('progBests').textContent; });
  ok(/Front 9 41/.test(bestsText) && /Back 9 40/.test(bestsText) && !/Pro/.test(bestsText), 'the title shows the bests of the chosen level, one list for the one course', bestsText);
  // a finished round writes the new format back; the saved record keeps every old record too
  await page.evaluate(() => { setLen('full18'); G.diff = 'easy'; startGame(); });
  await page.waitForFunction(() => G.state === 'aim'); await page.evaluate(() => { const hs = curHoles(); for (let i = 0; i < hs.length; i++) { G.hole = i; G.strokes = hs[i].par; G.holed = true; holeDone(); } });
  const sv = await page.evaluate(() => Object.assign(JSON.parse(localStorage.getItem('ccg-progress')).bests, { __par: curHoles().reduce((a, h) => a + h.par, 0) })); const nb = Object.keys(sv).length - 1; delete sv.__par0;
  ok(nb === 6 && sv['full18|easy'] && sv['full18|easy'].s === sv.__par && sv['front9|easy'].s === 41 && sv['back9|pro'].s === 48, 'a Full 18 round is saved as its own record next to every migrated one', sv);
  ok(!bad().length, 'no errors while migrating progression', bad());

  // 2. a saved round in progress: the same hole, in the one course
  const cases = [['full9', 'coast', 2, [5, 4], 'back9', 'Long Shore', 12], ['front3', 'coast', 1, [5], 'coast3', 'The Leap', 11], ['full9', 'parkland', 4, [4, 3, 5, 4], 'front9', null, 5], ['front3', 'parkland', 2, [4, 4], 'front3', null, 3]];
  for (const [len, course, hole, scores, want, name, no] of cases) {
    page = await seed(page0, { 'ccg-round': OLD_ROUND(len, course, hole, scores) });
    const o = await page.evaluate(() => { const b = document.getElementById('resumeBtn'); return { hidden: b.hidden, text: b.textContent }; });
    ok(!o.hidden && o.text === `Resume round (Hole ${no})`, `an old ${course} ${len} save offers "Resume round (Hole ${no})"`, o);
    await page.evaluate(() => resumeRound()); await page.waitForFunction(() => G.state === 'aim');
    const g = await page.evaluate(() => ({ len: G.len, hole: G.hole, course: G.course, name: H.name, n: curHoles().length, scores: G.scores.slice(), no: holeNo(), title: document.getElementById('holeTitle').textContent }));
    ok(g.len === want && g.hole === hole && g.scores.join() === scores.join() && g.no === no && (!name || g.name === name) && g.course === (course === 'coast' && want !== 'front9' ? 'coast' : 'parkland'), `...and resumes as ${want}, hole ${no}, scores kept (${g.name})`, g);
  }
  page = await seed(page0, { 'ccg-round': OLD_ROUND('full9', 'sea', 2, [5]) }); ok(await page.evaluate(() => document.getElementById('resumeBtn').hidden), 'a save with a made-up course is ignored');
  page = await seed(page0, { 'ccg-round': OLD_ROUND('full9', 'coast', 30, [5]) }); ok(await page.evaluate(() => document.getElementById('resumeBtn').hidden), 'a save past the last hole is ignored');

  // 3. the remembered round, and the title
  for (const [stored, want] of [['front3', 'front9'], ['full9', 'front9'], ['quick', 'quick'], ['back9', 'back9'], ['full18', 'full18'], ['nonsense', 'front9'], [null, 'front9']]) {
    page = await seed(page0, stored ? { 'ccg-len': stored } : {}); const t = await page.evaluate(() => ({ len: G.len, on: [...document.querySelectorAll('.lenBtn.on')].map(b => b.dataset.len) }));
    ok(t.len === want && t.on.join() === want, `a remembered "${stored}" starts the title on ${want}`, t);
  }
  const ti = await page.evaluate(() => ({ chips: document.querySelectorAll('.courseBtn').length, btns: [...document.querySelectorAll('.lenBtn')].map(b => b.textContent), sum: document.getElementById('optSummary').textContent, start: document.getElementById('startBtn').firstChild.textContent.trim() }));
  ok(ti.chips === 0 && ti.btns.join() === 'Quick,Front 9,Back 9,Full 18' && /^Easy/.test(ti.sum) && ti.start === 'Play: Front 9', 'the title has no Course chip; the Round chip offers Front 9, Back 9 and Full 18', ti);
  const lens = await page.evaluate(() => { const o = {}; for (const l of ['front9', 'back9', 'full18']) { setLen(l); const h = curHoles(); o[l] = [h.length, h[0].name, h[h.length - 1].name, G.course, $('startBtn').textContent.trim()]; } return o; });
  ok(lens.front9[0] === 9 && lens.front9[1] === 'The Welcome Mat' && lens.front9[2] === 'Bogey Falls' && lens.back9[0] === 9 && lens.back9[1] === "Gull's Rest" && lens.back9[2] === 'Cormorant Bay' && lens.full18[0] === 18 && lens.full18[1] === 'The Welcome Mat' && lens.full18[2] === 'Cormorant Bay', 'Front 9 is Parkland\'s nine, Back 9 the coastal nine, Full 18 both', lens);

  // 4. the 18-hole scorecard: Out, In, Total; Back 9 is numbered 10 to 18
  const card = await page.evaluate(() => { setLen('full18'); startGame(); const hs = curHoles(); for (let i = 0; i < hs.length; i++) { G.hole = i; G.strokes = hs[i].par + (i % 3 === 0 ? -1 : 0); G.holed = true; holeDone(); } const h = document.getElementById('cardBody').innerHTML; const rows = [...document.querySelectorAll('#cardBody table.sc tr')].map(t => t.textContent.replace(/\s+/g, ' ').trim());
    return { rows, out: /<b>Out<\/b>/.test(h), inn: /<b>In<\/b>/.test(h), total: (h.match(/<b>Total<\/b>/g) || []).length, last: rows[rows.length - 1], r10: rows.find(x => /^10\./.test(x)) }; });
  ok(card.out && card.inn && card.total === 1 && card.rows.length === 1 + 18 + 3 && /^18\. /.test(card.rows[card.rows.length - 4]) && /^Out\d/.test(card.rows[card.rows.length - 3]) && /^In\d/.test(card.rows[card.rows.length - 2]) && /^Total\d/.test(card.last), 'the Full 18 scorecard lists 18 holes then Out, In and one Total', card.rows);
  // Out, In and Total are all in view without scrolling (pinned under the holes), whatever the screen
  for (const [w, h] of [[640, 360], [390, 844], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(400);
    const v = await page.evaluate(() => { const sc = document.querySelector('#card .cardScroll'), box = sc.getBoundingClientRect(), r = [...sc.querySelectorAll('tr.foot')].map(t => t.firstElementChild.getBoundingClientRect()); sc.scrollTop = 0; const r2 = [...sc.querySelectorAll('tr.foot')].map(t => t.firstElementChild.getBoundingClientRect()); return { n: r.length, top: r2.map(x => Math.round(x.top)), bot: r2.map(x => Math.round(x.bottom)), boxB: Math.round(box.bottom), boxT: Math.round(box.top) }; });
    ok(v.n === 3 && v.top.every((t, i) => t >= v.boxT && v.bot[i] <= v.boxB + 1) && v.top[1] >= v.bot[0] - 1 && v.top[2] >= v.bot[1] - 1, w + 'x' + h + ': Out, In and Total are all in view at the top of the card, stacked without overlap', v);
  }
  await page.setViewportSize({ width: 640, height: 360 });
  const par = await page.evaluate(() => curHoles().reduce((a, h) => a + h.par, 0)); ok(new RegExp('^Total' + par).test(card.last), 'the Total row adds all 18 pars (' + par + ')', card.last);
  const back = await page.evaluate(() => { setLen('back9'); startGame(); const hs = curHoles(); const no = [holeNo(0)]; G.hole = 0; G.strokes = 4; G.holed = true; holeDone(); return { first: document.getElementById('cardBody').innerHTML.match(/<td>(\d+)\./)[1], no, t: document.getElementById('cardBody').querySelector('h2').textContent }; });
  ok(back.first === '10' && back.t === 'Hole 10 done', 'a Back 9 card numbers its holes from 10', back);

  // 5. online settings: an older game's are read; a Front 9 / Back 9 goes out in the old form too; Full 18 has no old form
  const on = await page.evaluate(() => ({
    old1: onlSet({ course: 'coast', len: 'full9', diff: 'easy' }), old2: onlSet({ course: 'parkland', len: 'front3', diff: 'normal' }), old3: onlSet({ course: 'coast', len: 'front3', diff: 'pro' }), old4: onlSet({ course: 'parkland', len: 'quick', diff: 'easy' }), old5: onlSet({ course: 'coast', len: 'quick', diff: 'easy' }), q: [onlHolesOf({ len: 'quick' })[0].name, onlHolesOf({ len: 'quickp' })[0].name], w4: onlWireSet({ len: 'quickp', diff: 'easy' }),
    new1: onlSet({ len: 'full18', diff: 'easy' }), new2: onlSet({ len2: 'back9', course: 'coast', len: 'full9', diff: 'easy' }), bad: [onlSet({ len: 'full18' }), onlSet({ course: 'sea', len: 'full9', diff: 'easy' }), onlSet({ len: 'nope', diff: 'easy' }), onlSet(null), onlSet('x')],
    w1: onlWireSet({ len: 'front9', diff: 'easy' }), w2: onlWireSet({ len: 'back9', diff: 'pro' }), w3: onlWireSet({ len: 'full18', diff: 'normal' }),
    holes: ['quick', 'front9', 'back9', 'full18'].map(l => onlHolesOf({ len: l, diff: 'easy' }).length), first: ['front9', 'back9'].map(l => onlHolesOf({ len: l })[0].name), pv: ONL_PV }));
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  ok(eq(on.old1, { len: 'back9', diff: 'easy' }) && eq(on.old2, { len: 'front3', diff: 'normal' }) && eq(on.old3, { len: 'coast3', diff: 'pro' }) && eq(on.old4, { len: 'quickp', diff: 'easy' }) && eq(on.old5, { len: 'quick', diff: 'easy' }), 'online: the settings of an older game are read as the same holes of the one course', on);
  ok(eq(on.new1, { len: 'full18', diff: 'easy' }) && eq(on.new2, { len: 'back9', diff: 'easy' }) && on.bad.every(x => x === null), 'online: new settings are read, bad ones are refused (not a crash)', on);
  ok(on.w1.course === 'parkland' && on.w1.len === 'full9' && on.w1.len2 === 'front9' && on.w2.course === 'coast' && on.w2.len === 'full9' && on.w2.len2 === 'back9' && on.w3.len2 === 'full18' && on.w3.course === undefined && on.w3.len === undefined, 'online: Front 9 and Back 9 go out as Parkland / Cliffside Full 9 for an older game, Full 18 only in the new form', { w1: on.w1, w2: on.w2, w3: on.w3 });
  ok(on.q.join() === "Gull's Rest,The Welcome Mat" && on.w4.course === 'parkland' && on.w4.len === 'quick', 'online: Quick is still Cliffside\'s first hole, an older Parkland Quick is Parkland\'s (the same hole on both devices)', { q: on.q, w4: on.w4 });
  ok(on.holes.join() === '1,9,9,18' && on.first.join() === 'The Welcome Mat,Gull\'s Rest' && on.pv === 2, 'online: round lengths 1, 9, 9, 18 and protocol version 2', on);
  ok(!bad().length, 'no errors', bad());
  await browser.close(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
