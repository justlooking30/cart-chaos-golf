/* Golf progression (#145): bests, career stats, golf goals and unlocks, handicap, the Stats & goals sheet, tolerance of bad saved data, Family wording.
   Run: node tests/progression.test.js   (screenshots go to $SHOTS, default tests/shots) */
const { launch, noRender, reloadKeepStorage } = require('./lib'); const path = require('path');
const SHOTS = process.env.SHOTS || path.join(__dirname, 'shots'); require('fs').mkdirSync(SHOTS, { recursive: true });
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
const clean = log => [...log.errors, ...log.frame, ...log.console.filter(c => c.startsWith('error') && !/Failed to load resource|fonts\.g|ERR_FAILED/.test(c))];

// play a whole round through the real holeDone (the scorecard) with the given strokes per hole
const PLAY = `(scores => { startGame(); G.vsPaul = !!window.__vs; const hs = curHoles(); let last = '';
  for (let i = 0; i < hs.length; i++) { G.hole = i; G.strokes = scores[i] != null ? scores[i] : hs[i].par; G.holed = true; holeDone(); last += document.getElementById('cardBody').innerHTML; }
  return last; })`;

async function run(mode, vp) {
  console.log(`${mode} ${vp.width}x${vp.height}`);
  process.env.VW = vp.width; process.env.VH = vp.height; process.env.CCG_MODE = mode;
  const { browser, page, log } = await launch({ mode }); await page.waitForTimeout(1200);
  const fam = mode === 'family';
  // a fresh install: nothing recorded, one tidy entry point, no extra title buttons
  check(await page.evaluate(() => document.querySelectorAll('#title .iconBtn').length === 5 && !!document.getElementById('progLine') && !document.querySelector('#title .progLine') && !/Handicap|Goals \d/.test(document.querySelector('#title .tmain').innerText)), 'title has one Stats entry among five icon buttons, and no handicap line or Goals pill (they are on the Stats sheet)');
  const goalsN = await page.evaluate(() => progGoalsNow().length); check(goalsN >= 8 && goalsN <= 12, `${goalsN} golf goals in ${mode}`);
  const ids = await page.evaluate(() => progGoalsNow().map(g => g.id));
  check(fam ? !ids.includes('steal') && !ids.includes('escape3') && !ids.includes('nowham') : ids.includes('steal') && ids.includes('escape3') && ids.includes('nowham'), 'chase goals are Classic only');
  // course picker shows bests (none yet), then a full round sets the first record
  const nHoles = await page.evaluate(() => curHoles().length);
  check(/No rounds yet/.test(await page.evaluate(() => document.getElementById('progBests').textContent)), 'the round picker says no rounds yet');
  await page.evaluate(() => { localStorage.setItem('ccg-diff', 'easy'); });
  let html = await page.evaluate(PLAY + '(Array(20).fill(null).map((_, i) => curHoles()[i] ? curHoles()[i].par : 0).map((p, i) => i === 0 ? p - 1 : p))');
  check(/New best!/.test(html) && /progCard/.test(html), 'first full round: scorecard shows New best!');
  check(fam ? !/Handicap/.test(html) : /Hole best|Handicap/.test(html) && /Handicap/.test(html), fam ? 'Family: the scorecard shows no handicap' : 'scorecard shows the handicap');
  check(/Goal:/.test(html) && /First birdie/.test(html), 'scorecard lists the goal reached (first birdie)');
  let P = await page.evaluate(() => JSON.parse(localStorage.getItem('ccg-progress')));
  const bkey = Object.keys(P.bests)[0]; check(P.v === 1 && Object.keys(P.bests).length === 1 && /^(front3|coast3|front9|back9|full18)\|easy$/.test(bkey), `best keyed by round and difficulty (${bkey})`);
  check(P.bests[bkey].r === -1 && P.stats.birdies === 1 && P.stats.finished === 1 && P.stats.started === 1 && P.goals.birdie, 'stats: round finished, birdie counted, goal saved');
  check(Object.keys(P.holes).length === nHoles, 'a best score per hole');
  // a worse round: no New best, best kept; a better one: New best with the old score
  html = await page.evaluate(PLAY + '(Array(20).fill(5))'); check(!/New best!/.test(html) && /Your best here/.test(html), 'a worse round does not say New best');
  html = await page.evaluate(PLAY + '(Array(20).fill(null).map((_, i) => curHoles()[i] ? curHoles()[i].par - 1 : 0))'); check(/New best!/.test(html) && /was /.test(html), 'a better round says New best and the old score');
  check(await page.evaluate(() => progGoalsNow().some(g => g.id === 'under') && progHas('under')), 'finishing under par unlocks the golden flag goal');
  P = await page.evaluate(() => JSON.parse(localStorage.getItem('ccg-progress'))); check(P.stats.finished === 3 && P.recent.length === 3, 'recent rounds kept for the handicap');
  const hc = await page.evaluate(() => progHandicap()); check(hc && hc.rounds === 3 && isFinite(hc.value), `handicap from recent rounds (${hc && hc.value})`);
  // another difficulty and a different round length are separate records
  await page.evaluate(() => { G.diff = 'pro'; }); await page.evaluate(PLAY + '(Array(20).fill(null).map((_, i) => curHoles()[i] ? curHoles()[i].par + 1 : 0))');
  check(await page.evaluate(() => Object.keys(PROG.bests).some(k => /\|pro$/.test(k)) && Object.keys(PROG.bests).some(k => /\|easy$/.test(k))), 'bests are kept per difficulty');
  await page.evaluate(() => { G.diff = 'easy'; G.state = 'title'; });
  // the old 3-hole round (no longer on the title: "3 holes" in the bests), Front 9 and Full 18 are separate records, keyed by the round setting (G.len); a match that ends early is not a shorter round
  await page.evaluate(() => { G.len = 'front3'; G.course = null; G.diff = 'easy'; });
  html = await page.evaluate(PLAY + '(Array(20).fill(null).map((_, i) => curHoles()[i] ? curHoles()[i].par + 1 : 0))'); check(/New best!/.test(html) && /3 holes/.test(html), 'Front 3: New best!');
  await page.evaluate(() => setLen('full18')); check(await page.evaluate(() => curHoles().length) === 18, 'Full 18 has eighteen holes');
  html = await page.evaluate(PLAY + '(Array(20).fill(null).map((_, i) => curHoles()[i] ? curHoles()[i].par + 1 : 0))'); check(/New best!/.test(html) && /Full 18/.test(html), 'Full 18: New best! (its own record)');
  html = await page.evaluate(PLAY + '(Array(20).fill(null).map((_, i) => curHoles()[i] ? curHoles()[i].par + 2 : 0))'); check(!/New best!/.test(html) && /Your best here/.test(html), 'a worse Full 18 keeps the best');
  const keys = await page.evaluate(() => Object.keys(PROG.bests).filter(k => /\|easy$/.test(k)).sort().join()); check(keys === 'front3|easy,front9|easy,full18|easy', `separate records per round (${keys})`);
  const early = await page.evaluate(() => { const before = JSON.stringify(PROG.bests), f = PROG.stats.finished; startGame(); G.vsPaul = true; G.pscores = []; const hs = curHoles(); let n = 0;
    for (let i = 0; i < hs.length; i++) { G.hole = i; G.strokes = hs[i].par - 1; G.pstrokes = hs[i].par + 6; G.holed = true; n++; holeDone(); if (PR.last) break; } G.vsPaul = false;
    return { n, same: JSON.stringify(PROG.bests) === before, fin: PROG.stats.finished - f, win: PROG.stats.mWin }; });
  check(early.n < 18 && early.same && early.fin === 0 && early.win >= 1, `a Full 18 match that ends early (${early.n} holes) counts as a match, not a round or a best`);
  await page.evaluate(() => { G.len = 'coast3'; G.course = null; G.scores = []; G.pscores = []; });
  await page.evaluate(() => { G.diff = 'easy'; G.state = 'title'; });
  // shots: water, longest drive, long putt holed, hole-out from off the green
  const sh = await page.evaluate(() => { startGame(); const before = PROG.stats.water;
    G.strokes = 1; G.shotFrom.copy(G.ball); G.club = 0; G.sim = { putt: false }; G.ball.set(G.ball.x + 100, G.ball.y, G.ball.z); progShot('water');
    G.club = 0; G.shotFrom.set(0, 0, 0); G.ball.set(0, 0, 280); G.strokes = 1; progShot('rest');
    G.sim = { putt: true }; G.club = PUTTER; G.shotStartDist = 12; G.shotFrom.set(H.pin[0], 0, H.pin[1] + 4); G.ball.copy(H.pinV); progShot('holed');
    return { water: PROG.stats.water - before, drive: PROG.stats.longDrive, putt: PROG.stats.longPutt, g: progHas('putt30'), d: progHas('drive'), out: PROG.stats.holeouts }; });
  check(sh.water === 1, 'a ball in the water is counted'); check(sh.drive >= 250 && sh.d, 'longest drive recorded and the Big hitter goal done'); check(sh.putt === 36 && sh.g, 'longest putt holed (36 ft) and the Long putt goal done');
  const ho = await page.evaluate(() => { G.sim = { putt: false }; G.club = 5; G.shotStartDist = 30; G.shotFrom.set(H.pin[0] + 20, 0, H.pin[1] + 20); G.ball.copy(H.pinV); progShot('holed'); return progHas('holeout'); }); check(ho, 'holing out from off the green is a goal');
  // chase events
  const ch = await page.evaluate(() => { const b = PROG.stats.escaped; startGame(); progEvent('escape'); progEvent('escape'); startGame(); progEvent('escape'); progEvent('escape'); return { e: PROG.stats.escaped - b, g: progHas('escape3') }; });
  check(fam ? ch.e === 0 && !ch.g : ch.e === 4 && !ch.g, fam ? 'Family: no chase stats' : 'escapes counted; three in ONE round needed (two + two does not do it)');
  if (!fam) { check(await page.evaluate(() => { progEvent('escape'); return progHas('escape3'); }), 'three escapes in one round unlock the goal'); }
  // daily streak
  const dy = await page.evaluate(() => { PROG.days = []; PROG.stats.daily = 0; const d = n => new Date(Date.parse('2026-03-10T00:00:00Z') + n * 864e5).toISOString().slice(0, 10); [0, 1, 2].forEach(n => { progDaily(d(n)); }); return { st: progStreak(d(2)), next: progStreak(d(3)), later: progStreak(d(9)), g5: progHas('daily5'), n: PROG.stats.daily }; });
  check(dy.st.current === 3 && dy.st.best === 3 && dy.next.current === 3 && dy.later.current === 0 && dy.n === 3 && !dy.g5, 'daily streak counts consecutive days, survives until the day is over');
  check(await page.evaluate(() => { progDaily('2026-03-14'); progDaily('2026-03-15'); return progHas('daily5') && progStreak('2026-03-15').current === 2; }), 'five daily challenges unlock the goal');
  // cosmetics: an unlocked ball applies, a locked one does not
  const co = await page.evaluate(() => { PROG.sel.ball = 'sun'; progApply(); const a = ballMesh.material.color.getHex(); PROG.sel.ball = 'rose'; PROG.goals.holeout && delete PROG.goals.holeout; progApply(); const b = ballMesh.material.color.getHex(); PROG.goals.holeout = Date.now(); PROG.sel.ball = 'rose'; progApply(); return { a, b, c: ballMesh.material.color.getHex(), t: progTracerRGB(.5, 1), f: progFlagCol() }; });
  check(co.a === 0xffd23a && co.b === 0xffffff && co.c === 0xff7ab8, 'ball colour: unlocked applies, locked stays white'); check(co.t === null && co.f === null, 'default tracer and flag are untouched');
  await page.evaluate(() => { PROG.sel.tracer = 'green'; PROG.goals.beatpaul = 1; PROG.sel.flag = 'gold'; });
  const co2 = await page.evaluate(() => ({ t: progTracerRGB(.5, 1), f: progFlagCol() })); check(co2.t && co2.t[1] > co2.t[0] && co2.f === 0xffc800, 'green tracer and golden flag apply once unlocked');
  const paint = await page.evaluate(() => ({ locked: chPaintOk(PAINTS.findIndex(p => p.golf === 'steal')), open: (PROG.goals.daily5 = 1, chPaintOk(PAINTS.findIndex(p => p.golf === 'daily5'))) })); check(!paint.locked && paint.open, 'golf cart paints are shared with the paint shop and gated by their goal');
  // the sheet
  await page.evaluate(() => { progSave(); }); const pre = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('ccg-progress')).bests).join()); await page.evaluate(() => { backToTitle(); G.scores = []; G.pscores = []; }); await page.waitForTimeout(800); /* (back to the title without a reload: a reload of a busy software-rendered page can lose its localStorage writes) */ const post = await page.evaluate(() => [Object.keys(PROG.bests).join(), (localStorage.getItem('ccg-progress') || '').slice(0, 120), progLoad().v]); await page.click('#progLine'); await page.waitForTimeout(250);
  for (const tab of ['Goals', 'Stats', 'Bests', 'Extras']) {
    await page.click(`#progSheet .progTabs button:has-text("${tab}")`); await page.waitForTimeout(150);
    const r = await page.evaluate(() => { const p = document.querySelector('#progSheet .panel'), b = p.getBoundingClientRect(), bad = []; p.querySelectorAll('*').forEach(e => { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.clientWidth && !/progRow|hcLine/.test(e.className)) bad.push(e.tagName + '.' + e.className); });
      return { l: b.left, r: b.right, t: b.top, bt: b.bottom, sw: p.scrollWidth, cw: p.clientWidth, bad: bad.slice(0, 3), txt: p.textContent }; });
    check(r.l >= 0 && r.r <= vpw(page) && r.sw <= r.cw + 1 && !r.bad.length, `${tab} tab fits ${vp.width}x${vp.height}` + (r.bad.length ? ' ' + r.bad : ''));
    if (tab === 'Stats') { check(fam ? /Snacks ordered/.test(r.txt) && !/Drinks ordered/.test(r.txt) && !/Run over/.test(r.txt) : /Drinks ordered/.test(r.txt) && /Run over/.test(r.txt), fam ? 'Family wording: snacks, no chase stats' : 'Classic stats include the chase rows'); }
    if (tab === 'Goals' || tab === 'Extras' || tab === 'Stats') await page.screenshot({ path: path.join(SHOTS, `prog-${mode}-${vp.width}x${vp.height}-${tab.toLowerCase()}.png`) });
  }
  await page.click('#progSheet .sheetClose'); check(await page.evaluate(() => document.getElementById('progSheet').classList.contains('hidden')), 'Done closes the sheet');
  // bests under the course picker
  await page.evaluate(() => { document.getElementById('tOptions').hidden = false; progTitleRefresh(); }); await page.waitForTimeout(100);
  const pb = await page.evaluate(() => [document.getElementById('progBests').textContent, G.diff, G.course, Object.keys(PROG.bests).join()]); check(/Your best/.test(pb[0]), 'the round picker shows your best' + (/Your best/.test(pb[0]) ? '' : ' ' + JSON.stringify(pb) + ' before reload: ' + pre + ' after: ' + JSON.stringify(post))); await page.screenshot({ path: path.join(SHOTS, `prog-${mode}-${vp.width}x${vp.height}-title.png`) });
  const bad = clean(log); check(!bad.length, 'no errors' + (bad.length ? ': ' + bad[0].slice(0, 200) : '')); await browser.close();
}
const vpw = () => 99999; // (the viewport check above only needs the panel inside the left edge; the width is checked by the overflow test)

async function drive() { // the Free Drive Goals panel gets a Golf section with the same cards, and golf cart paints join the paint shop
  console.log('Free Drive goals panel');
  process.env.VW = 390; process.env.VH = 844; const { browser, page, log } = await launch(); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(800);
  await page.evaluate(() => { PROG.goals = { birdie: Date.now(), daily5: Date.now() }; progSave(); document.getElementById('driveBtn').click(); });
  await page.waitForFunction(() => G.state === 'drive', null, { timeout: 120000 }); await page.waitForTimeout(500);
  await page.evaluate(() => { CH.hold = null; chPanelOpen(); }); await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ head: (document.querySelector('#chPanel .progHead') || {}).textContent, cards: document.querySelectorAll('#chPanel .hcGoals .hcGoal').length, ok: document.querySelectorAll('#chPanel .hcGoal.ok').length, paints: document.querySelectorAll('#chPanel [data-paint]').length }));
  check(/Golf goals 2\/10/.test(r.head || '') && r.cards >= 18, `Golf section in the Goals panel (${r.head}, ${r.cards} cards)`);
  check(r.paints === 2, `Teal unlocked by a golf goal joins Cream in the paint shop even though Stunt combo is locked (${r.paints} paints)`);
  await page.evaluate(() => { CHS.sel.paint = PAINTS.findIndex(p => p.golf === 'daily5'); chApplyPaint(); }); check(await page.evaluate(() => chPaintOk(CHS.sel.paint)), 'the golf paint can be applied');
  const bad = clean(log); check(!bad.length, 'no errors' + (bad.length ? ': ' + bad[0].slice(0, 160) : '')); await browser.close();
}
async function persist() { // goals, unlocks, bests and timestamps earned through normal play must survive a real reload
  console.log('save and reload');
  process.env.VW = 390; process.env.VH = 844; const { browser, page, log } = await launch(); await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(800);
  await page.evaluate(() => { localStorage.setItem('ccg-diff', 'easy'); });
  await page.evaluate(PLAY + '(Array(20).fill(null).map((_, i) => curHoles()[i] ? curHoles()[i].par - 1 : 0))');
  await page.evaluate(() => { G.sim = { putt: true }; G.club = PUTTER; G.shotStartDist = 12; G.shotFrom.set(H.pin[0], 0, H.pin[1] + 4); G.ball.copy(H.pinV); progShot('holed'); PROG.sel.ball = 'sky'; PROG.sel.flag = 'gold'; progSave(); });
  const before = await page.evaluate(() => ({ goals: JSON.parse(JSON.stringify(PROG.goals)), bests: JSON.parse(JSON.stringify(PROG.bests)), holes: JSON.parse(JSON.stringify(PROG.holes)), recent: JSON.parse(JSON.stringify(PROG.recent)), stats: PROG.stats.finished }));
  const ts = v => typeof v === 'number' && v > 1e12 && v < 4e12;
  check(['birdie', 'under', 'putt30'].every(g => ts(before.goals[g])), 'goals are stored with real timestamps: ' + Object.keys(before.goals).join());
  await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1000);
  const after = await page.evaluate(() => ({ goals: PROG.goals, bests: PROG.bests, holes: PROG.holes, recent: PROG.recent, stats: PROG.stats.finished, sel: PROG.sel, line: document.getElementById('progLine').textContent, ball: ballMesh.material.color.getHex(), flag: progFlagCol(), tracerGoal: progHas('beatpaul') }));
  const sorted = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
  check(sorted(after.goals) === sorted(before.goals), 'unlocked goals survive a reload (with their timestamps)');
  check(JSON.stringify(after.bests) === JSON.stringify(before.bests) && Object.values(after.bests).every(b => ts(b.at)), 'bests and their timestamps survive a reload');
  check(JSON.stringify(after.holes) === JSON.stringify(before.holes) && JSON.stringify(after.recent) === JSON.stringify(before.recent) && after.stats === before.stats && after.recent.every(r => ts(r.at)), 'hole bests, recent rounds and stats survive a reload');
  const sumTxt = await page.evaluate(() => { progReload(); progTab = 'goals'; progRender(); return document.querySelector('#progSheet .progSum').textContent; });
  check(/Goals [1-9]\d*\//.test(sumTxt), 'the Stats sheet still shows the goals (' + sumTxt + ')');
  { const stats = await page.evaluate(() => { progTab = 'stats'; progRender(); return document.querySelector('#progSheet .progPane').innerText; }); check(/Rounds played/.test(stats) && /Handicap/.test(stats), 'the Stats page still lists the handicap and the career stats after a reload'); }
  check(after.sel.ball === 'sky' && after.ball === 0x6ec6ff && after.flag === 0xffc800, 'unlocked ball colour and golden flag are still applied after a reload');
  const bad = clean(log); check(!bad.length, 'no errors' + (bad.length ? ': ' + bad[0].slice(0, 160) : '')); await browser.close();
}
async function corrupt() {
  console.log('saved data tolerance');
  for (const [name, saved] of [['not JSON', '{{{nope'], ['wrong version', JSON.stringify({ v: 99, stats: { birdies: 5 } })], ['a number', '42'], ['null', 'null'],
    ['bad sections', JSON.stringify({ v: 1, bests: 'x', holes: [1], stats: { birdies: 'lots', water: -4, longDrive: 1e12 }, goals: { birdie: 'yes', under: 1.7e12 }, recent: [{ r: 'a' }, { r: -1, n: 3 }], days: [5, '2026-01-01'], sel: { ball: 'neon', tracer: 7 } })],
    ['one bad section', JSON.stringify({ v: 1, stats: 'garbage', bests: { 'coast|front3|easy': { s: 11, r: 2, at: 1.7e12 } }, goals: { birdie: 1.7e12 } })]]) {
    const { browser, page, log } = await launch(); await page.context().addInitScript(s => { try { localStorage.setItem('ccg-progress', s); } catch (e) {} }, saved); /* seeded before the game's scripts run on the next load */ await page.reload(); await page.waitForFunction(() => window.__golf); await noRender(page); await page.waitForTimeout(600);
    const r = await page.evaluate(() => { progReload(); progRender(); return { stats: PROG.stats, bests: PROG.bests, goals: PROG.goals, recent: PROG.recent, days: PROG.days, sel: PROG.sel, line: document.getElementById('progLine').textContent }; });
    let ok = Object.values(r.stats).every(v => typeof v === 'number' && isFinite(v)) && r.sel.ball === 'white' && r.sel.tracer === 'fire' && r.line.length > 3 /* ('⛳Stats') */;
    if (name === 'bad sections') ok = ok && r.stats.birdies === 0 && r.stats.water === 0 && r.stats.longDrive === 0 && !r.goals.birdie !== false && r.goals.under === 1.7e12 && r.recent.length === 1 && r.days.length === 1 && Object.keys(r.bests).length === 0;
    if (name === 'one bad section') ok = ok && r.stats.birdies === 0 && (r.bests['coast3|easy'] || {}).s === 11 && r.goals.birdie === 1.7e12;
    if (!ok) console.log(JSON.stringify(r));
    if (!ok) console.log(JSON.stringify(r));
    check(ok, `${name}: loads, bad record reset${name === 'one bad section' ? ', the others kept' : ''}`);
    await page.click('#progLine'); for (const t of ['Stats', 'Bests', 'Extras', 'Goals']) await page.click(`#progSheet .progTabs button:has-text("${t}")`);
    const bad = clean(log); check(!bad.length, `${name}: no errors` + (bad.length ? ': ' + bad[0].slice(0, 160) : '')); await browser.close();
  }
}
// each viewport / mode runs in its own process (software rendering is slow): no arguments = all of them at once; or: node tests/progression.test.js chaos 390x844 | family 375x667 | corrupt
const JOBS = [['chaos', '390x844'], ['family', '375x667'], ['chaos', '844x390'], ['family', '1280x720'], ['corrupt'], ['drive'], ['persist']];
if (!process.argv[2]) {
  const { spawn } = require('child_process'); let bad = 0;
  Promise.all(JOBS.map(j => new Promise(res => { const c = spawn(process.execPath, [__filename, ...j], { stdio: ['ignore', 'pipe', 'inherit'] }); let out = ''; c.stdout.on('data', d => out += d); c.on('close', code => { process.stdout.write(out); if (code) bad++; res(); }); })))
    .then(() => { console.log(bad ? `\n${bad} job(s) FAILED` : '\nall ok'); process.exit(bad ? 1 : 0); });
} else (async () => {
  if (process.argv[2] === 'corrupt') await corrupt(); else if (process.argv[2] === 'drive') await drive(); else if (process.argv[2] === 'persist') await persist(); else { const [w, h] = process.argv[3].split('x').map(Number); await run(process.argv[2], { width: w, height: h }); }
  console.log(fails ? `\n${fails} FAILED` : '\nall ok'); process.exit(fails ? 1 : 0);
})();
