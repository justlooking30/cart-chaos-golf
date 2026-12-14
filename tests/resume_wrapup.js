// Auto-resume (Continue / Discard), the end-of-round wrap-up and the Time Trial retry key. node tests/resume_wrapup.js
const { launch, waitState, reloadKeepStorage } = require('./lib');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const settle = page => page.evaluate(() => { for (let i = 0; i < 6000 && G.state === 'flight'; i++) stepBall(1 / 30); return G.state; });
const finishRound = (page, scores) => page.evaluate(sc => { // play out a round by setting the scores directly, then score the last hole
  const G = __golf.G, n = curHoles().length; G.scores = []; for (let i = 0; i < n - 1; i++) G.scores[i] = sc[i] || curHoles()[i].par; G.hole = n - 1; G.strokes = sc[n - 1] || curHoles()[n - 1].par; G.holed = true; G.state = 'idle'; holeDone(); return n; }, scores || []);
(async () => {
  // ---- 1. save and reload mid-hole ----
  let { browser, page } = await launch({ mode: 'chaos' });
  await page.evaluate(() => localStorage.removeItem('ccg-round')); await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf);
  ok(await page.$eval('#resumeRow', r => r.hidden), 'no Continue row without a save');
  await page.evaluate(() => { startGame(true); }); await waitState(page, 'aim');
  await page.evaluate(() => { const G = __golf.G; G.scores = [4]; G.hole = 1; startHole(); }); await waitState(page, 'aim');
  await page.evaluate(() => { __golf.hit(.8, 0); }); await settle(page); // a shot, then the next aim saves the ball
  await page.evaluate(() => { __golf.G.ff = false; enterAim(); });
  const live = await page.evaluate(() => ({ x: __golf.G.ball.x, z: __golf.G.ball.z, s: __golf.G.strokes }));
  const sv = await page.evaluate(() => JSON.parse(localStorage.getItem('ccg-round')));
  ok(sv && sv.v === 1 && sv.mode === 'chaos' && sv.strokes === live.s && sv.hole === 1 && sv.scores[0] === 4 && Math.abs(sv.ball[0] - live.x) < .01, 'saved after the shot: hole, strokes, scores, ball, mode, version');
  await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf);
  const t = await page.evaluate(() => ({ h: document.getElementById('resumeRow').hidden, t: document.getElementById('resumeBtn').textContent, first: document.querySelector('#title .tPrimary').firstElementChild.id, d: !!document.getElementById('resumeDiscard') }));
  ok(!t.h && t.t === 'Continue hole 2' && t.first === 'resumeRow' && t.d, 'title offers "Continue hole 2" at the top, with a discard link');
  await page.click('#resumeBtn'); await waitState(page, 'aim');
  const r = await page.evaluate(() => ({ hole: __golf.G.hole, s: __golf.G.strokes, x: __golf.G.ball.x, z: __golf.G.ball.z, sc: __golf.G.scores.slice() }));
  ok(r.hole === 1 && r.s === live.s && Math.abs(r.x - live.x) < .05 && Math.abs(r.z - live.z) < .05 && r.sc[0] === 4, 'resumed on hole 2 with the same ball and strokes ' + JSON.stringify(r));
  // ---- 2. discard (two taps) ----
  await page.evaluate(() => { golfQuit && 0; backToTitle(); });
  ok(await page.$eval('#resumeRow', x => !x.hidden), 'back at the title the Continue row is still there');
  await page.click('#resumeDiscard');
  ok(await page.evaluate(() => !!localStorage.getItem('ccg-round') && document.getElementById('resumeDiscard').textContent.includes('Sure')), 'first tap on discard only asks');
  await page.click('#resumeDiscard');
  ok(await page.evaluate(() => !localStorage.getItem('ccg-round')) && await page.$eval('#resumeRow', x => x.hidden), 'second tap discards the saved round');
  // ---- 3. no resume for online / Time Trial ----
  await page.evaluate(() => { startGame(true); }); await waitState(page, 'aim'); await page.evaluate(() => { backToTitle(); roundClear(); });
  await page.evaluate(() => { G.online = true; startGame(true); roundSave(); }); await page.waitForTimeout(200);
  ok(await page.evaluate(() => !localStorage.getItem('ccg-round')), 'an online match never writes a saved round');
  await page.evaluate(() => { G.online = false; backToTitle(); });
  await page.evaluate(() => { document.getElementById('driveBtn').click(); }); await page.waitForTimeout(1500);
  if (!(await page.evaluate(() => G.state === 'drive'))) await page.evaluate(() => startDrive());
  await page.evaluate(() => { ttStart('park-0-1'); roundSave(); });
  ok(await page.evaluate(() => !localStorage.getItem('ccg-round')), 'a Time Trial run never writes a saved round');
  // ---- 4. TT retry: R on the finish card restarts the same race at once, with the best ghost, no flyover ----
  const ttRun = async () => { await page.evaluate(() => { chFinishClose(); if (CH.promptCancel) CH.promptCancel(); ttStart('park-0-1'); if (CH.hold === 'fly') chFlyEnd(); if (TT.run) TT.run.count = 0; });
    const n = await page.evaluate(() => TT.gates.length);
    for (let i = 0; i < n; i++) { await page.evaluate(i => { const g = TT.gates[i]; cart.pos.set(g.x, g.y, g.z); cart.v = 0; }, i); await page.waitForFunction(i => !TT.run || TT.run.next > i, i, { timeout: 8000 }); } };
  await page.evaluate(() => { CHS.name = 'Tester'; chSave(); });
  await ttRun(); await page.waitForTimeout(300);
  if (await page.evaluate(() => document.getElementById('chNamePrompt').classList.contains('open'))) await page.evaluate(() => document.getElementById('chPromptOk').click());
  await page.waitForFunction(() => document.getElementById('chFinish').classList.contains('open'), null, { timeout: 8000 });
  ok(await page.evaluate(() => !!document.getElementById('chRetry') && !/medal/i.test(document.getElementById('chFinish').textContent)), 'the finish card has a Retry button and no medals');
  await page.keyboard.press('KeyR'); await page.waitForTimeout(300);
  const rt = await page.evaluate(() => ({ run: !!TT.run, retry: TT.run && TT.run.retry, card: document.getElementById('chFinish').classList.contains('open'), hold: CH.hold, track: TT.run && TT.run.track, ghost: !!TT.ghostTrace, count: TT.run && TT.run.count }));
  ok(rt.run && rt.retry && !rt.card && rt.hold !== 'fly' && rt.track === 'park-0-1' && rt.count <= 1.6, 'R restarted the same race at once, without the flyover ' + JSON.stringify(rt));
  ok(rt.ghost, 'the best run ghost is on by default');
  await browser.close();

  // ---- 5. wrap-up, Classic then Family ----
  for (const mode of ['chaos', 'family']) {
    ({ browser, page } = await launch({ mode }));
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem('ccg-len', 'front9'); }); await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf);
    await page.evaluate(() => { startGame(true); }); await waitState(page, 'aim');
    // round 1: two over, with a first birdie on hole 1, some putts counted, a fairway and a green
    await page.evaluate(() => { RW.putts = 5; RW.fwN = 2; RW.fw = 1; RW.girN = 3; RW.gir = 2; });
    await finishRound(page, [3, 6, 6]);
    let w = await page.evaluate(() => { const b = document.getElementById('cardBody'); return { txt: b.textContent, btn: document.getElementById('cardBtn').textContent, vis: !document.getElementById('card').classList.contains('hidden'), hasScore: !!b.querySelector('.rwScore'), praise: [...b.querySelectorAll('.rwPraise li')].map(x => x.textContent), stats: [...b.querySelectorAll('.rwCell')].map(x => x.textContent) }; });
    ok(w.vis && w.hasScore, mode + ': one wrap-up screen with the score to par');
    ok(w.stats.some(s => /Fairways/.test(s)) && w.stats.some(s => /Greens/.test(s)) && w.stats.some(s => /Putts/.test(s)), mode + ': fairways, greens and putts shown ' + JSON.stringify(w.stats));
    ok(/New best/i.test(w.txt), mode + ': still shows New best on a first round');
    ok(w.praise.length > 0, mode + ': praises something on the first round ' + JSON.stringify(w.praise));
    ok(w.btn === 'Play again', mode + ': Play again button');
    if (mode === 'family') ok(!/banned|rage|vehicular|cold one|🍹/.test(w.txt) && /Great round|proud|lovely/.test(w.txt), 'family: the wrap-up is encouraging, no drinks or rage');
    // round 2: better than last time
    await page.click('#cardBtn'); await waitState(page, 'aim');
    await finishRound(page, [3, 5, 5]);
    w = await page.evaluate(() => ({ praise: [...document.querySelectorAll('#cardBody .rwPraise li')].map(x => x.textContent), txt: document.getElementById('cardBody').textContent }));
    ok(w.praise.some(p => /2 better than last time/.test(p)), mode + ': "2 better than last time" ' + JSON.stringify(w.praise));
    ok(/New best/i.test(w.txt), mode + ': New best is still shown with the praise');
    // a worse round: no scolding in family
    await page.click('#cardBtn'); await waitState(page, 'aim');
    await finishRound(page, [6, 7, 7]);
    w = await page.evaluate(() => [...document.querySelectorAll('#cardBody .rwPraise li')].map(x => x.textContent));
    ok(w.length && (mode === 'chaos' || w.some(p => /tricky|better/.test(p))), mode + ': a worse round gets a line too ' + JSON.stringify(w));
    // time hints
    const hints = await page.evaluate(() => [...document.querySelectorAll('.timeHint')].map(e => e.dataset.len + ':' + e.textContent));
    ok(hints.join() === 'quick:about 2 min,front9:about 25 min,back9:about 25 min,full18:about 50 min', 'time hints on the round buttons ' + hints.join());
    await browser.close();
  }
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.log('ERR', e); process.exit(1); });
