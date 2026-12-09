// #48: resume a round, the flight fast-forward, and the title staying on one screen. node tests/resume.js
const { launch, shot, waitState, reloadKeepStorage } = require('./lib');
const SIZES = [['iPhone 390x844', 390, 844, true], ['SE 375x667', 375, 667, true], ['iPad 1024x1366', 1024, 1366, true], ['desktop 1280x800', 1280, 800, false]];
// Run the ball's physics to rest in one go instead of waiting for the real-time flight: under software GL a flight can take longer than any fixed timeout.
const settleFlight = page => page.evaluate(() => { for (let i = 0; i < 6000 && G.state === 'flight'; i++) stepBall(1 / 30); return G.state; });
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
(async () => {
  for (const [name, w, h, touch] of SIZES) {
    const { browser, page, log } = await launch({});
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForFunction(() => window.__golf);
    ok(await page.$eval('#resumeBtn', b => b.hidden), name + ': no Resume button without a save');
    // start a round, take a shot, reload
    await page.evaluate(() => { startGame(); }); await waitState(page, 'aim');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ccg-round')));
    ok(saved && saved.hole === 0 && saved.strokes === 0, name + ': saved at the first tee');
    await page.evaluate(() => { __golf.hit(.8, 0); }); await settleFlight(page);
    await page.evaluate(() => { document.querySelector('#hud').classList.add('hidden'); });
    // jump to hole 2 with a stroke taken, as a mid-round state
    await page.evaluate(() => { const G = __golf.G; G.scores = [4]; G.hole = 1; G.state = 'idle'; startHole(); G.strokes = 0; enterAim(); });
    await waitState(page, 'aim');
    const s2 = await page.evaluate(() => JSON.parse(localStorage.getItem('ccg-round')));
    ok(s2.hole === 1 && s2.scores[0] === 4, name + ': saved hole 2 with scores');
    await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf); // (a plain reload sometimes lost the save: see lib.js)
    const label = await page.$eval('#resumeBtn', b => ({ h: b.hidden, t: b.textContent }));
    ok(!label.h && label.t === 'Resume round (Hole 2)', name + ': title offers "' + label.t + '"');
    const fit = await page.evaluate(() => { const p = document.querySelector('#title .tmain'), r = p.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, vh: innerHeight, scroll: p.scrollHeight > p.clientHeight + 1 }; });
    ok(fit.top >= -1 && fit.bottom <= fit.vh + 1 && !fit.scroll, name + ': title fits on one screen ' + JSON.stringify(fit));
    await shot(page, 'resume-title-' + w);
    await page.click('#resumeBtn'); await waitState(page, 'aim');
    const g = await page.evaluate(() => ({ hole: __golf.G.hole, scores: __golf.G.scores.slice(), diff: __golf.G.diff, course: __golf.G.course }));
    ok(g.hole === 1 && g.scores[0] === 4, name + ': resumed on hole 2 with the saved scores ' + JSON.stringify(g));
    // fast-forward: not before 1 s, then yes
    await page.evaluate(() => __golf.hit(.9, 0)); await waitState(page, 'flight');
    await page.keyboard.press('Space'); ok(await page.evaluate(() => !__golf.G.ff), name + ': Space ignored before 1 s of flight');
    await page.waitForFunction(() => __golf.G.flightT >= 1 || __golf.G.state !== 'flight');
    if (await page.evaluate(() => __golf.G.state === 'flight')) { await page.keyboard.press('Space'); ok(await page.evaluate(() => __golf.G.ff), name + ': Space fast-forwards after 1 s'); }
    await settleFlight(page);
    // finishing a round clears the save
    await page.evaluate(() => { const G = __golf.G; G.hole = curHoles().length - 1; G.scores = []; G.strokes = 3; G.holed = true; G.state = 'idle'; holeDone(); });
    ok(await page.evaluate(() => localStorage.getItem('ccg-round') === null), name + ': save cleared when the round finishes');
    ok(log.errors.length === 0, name + ': no page errors ' + log.errors.join('|'));
    await browser.close();
  }
  // a corrupt save is ignored
  const { browser, page } = await launch({});
  await page.evaluate(() => localStorage.setItem('ccg-round', '{"v":1,"course":"x"}')); await page.reload(); await page.waitForFunction(() => window.__golf);
  ok(await page.$eval('#resumeBtn', b => b.hidden), 'corrupt save: no Resume button');
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
