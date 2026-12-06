const { launch, shot } = require('./lib');
(async () => {
  const { browser, page, log } = await launch();
  await page.evaluate(() => document.querySelector('.partnerBtn[data-partner=paul]').click());
  await page.evaluate(() => { $('startBtn').click(); });
  await page.waitForFunction(() => __golf.G.state === 'aim');
  const info = await page.evaluate(() => ({ vs: G.vsPaul, hole: G.hole }));
  await page.evaluate(() => { window.__ts = []; window.__sawDance = false; setInterval(() => { if (G.state === 'dance') window.__sawDance = true; }, 30); setInterval(() => { const t = G.pturn ? 'paul' : 'you'; if (['aim', 'flight', 'paul'].includes(G.state) && __ts[__ts.length - 1] !== t) __ts.push(t); }, 30); });
  const trace = []; let shotDance = false, myShots = 0, t0 = Date.now(), lastSt = '';
  while (Date.now() - t0 < 900000) {
    const s = await page.evaluate(() => ({ st: G.state, pturn: G.pturn, ms: G.strokes, ps: G.pstrokes }));
    const k = s.st + (s.pturn ? '/P' : '');
    if (k !== lastSt) { trace.push(`${k} y${s.ms} p${s.ps}`); lastSt = k; }
    if (s.st === 'card') break;
    if (s.st === 'dance' && !shotDance) { await shot(page, '03_dance'); shotDance = true; await page.waitForTimeout(1500); await page.keyboard.press('Space'); }
    if (s.st === 'aim' && !s.pturn) {
      await page.evaluate(() => { const c = CLUBS[G.club], d = d2(G.ball, H.pinV); G.aimYaw = smartAim(); hit(Math.min(1, d / c.carry), 0); });
      if (++myShots <= 2) await shot(page, '03_you_shot' + myShots);
    }
    await page.waitForTimeout(150);
  }
  await shot(page, '03_card');
  const res = await page.evaluate(() => ({ state: G.state, ts: __ts, th: [...document.querySelectorAll('#cardBody th')].map(t => t.textContent), match: (document.querySelector('#cardBody .match') || {}).textContent, popDance: typeof POP !== 'undefined' ? POP.dance : null, danceCount: typeof PD !== 'undefined' ? PD.count : null, sawDance: window.__sawDance, strokes: G.strokes, pstrokes: G.pstrokes }));
  console.log(JSON.stringify({ info, myShots, trace, res, errors: log.errors, consoleErr: log.console.filter(c => c.startsWith('error')) }, null, 1));
  await browser.close();
})();
