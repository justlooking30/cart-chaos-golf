const { launch, shot, waitState } = require('./lib');
(async () => {
  const { browser, page, log } = await launch();
  await page.click('.partnerBtn[data-partner=paul]');
  await page.evaluate(() => { $('startBtn').click(); });
  await waitState(page, 'aim');
  const info = await page.evaluate(() => ({ vs: G.vsPaul, hole: G.hole }));
  const turns = []; let shotsMine = 0, shotsPaul = 0;
  await page.evaluate(() => { window.__ts = []; setInterval(() => { const t = __golf.G.pturn ? 'paul' : 'you'; const l = __ts[__ts.length - 1]; if (l !== t && ['aim','flight','paul'].includes(__golf.G.state)) __ts.push(t); }, 30); });
  let shotDone = false;
  for (let i = 0; i < 60; i++) {
    const s = await page.evaluate(() => ({ st: G.state, pturn: G.pturn, ps: G.pstrokes, ms: G.strokes, holed: G.holed }));
    if (s.st === 'card') break;
    if (s.st === 'dance') { if (!shotDone) { await shot(page, '03_dance'); shotDone = true; } await page.waitForTimeout(500); continue; }
    if (s.st === 'aim' && !s.pturn) {
      const r = await page.evaluate(() => { const d = d2(G.ball, H.pinV); const c = CLUBS[G.club]; const p = Math.min(1, d / c.carry); G.aimYaw = smartAim(); hit(p, 0); return { d, club: c.name, p }; });
      if (i < 2) await shot(page, '03_you_shot' + i);
      await page.waitForTimeout(100);
    } else await page.waitForTimeout(150);
    if (s.st === 'paul' && !window.x) {}
  }
  // wait up to for card
  await page.waitForFunction(() => G.state === 'card' || G.state === 'dance', null, { timeout: 200000 }).catch(() => {});
  if (await page.evaluate(() => G.state === 'dance')) { await shot(page, '03_dance'); }
  await waitState(page, 'card', 200000);
  await shot(page, '03_card');
  const res = await page.evaluate(() => ({ ts: window.__ts, card: $('cardBody').innerText, th: [...document.querySelectorAll('#cardBody th')].map(t => t.textContent), match: (document.querySelector('#cardBody .match') || {}).textContent, pop: POP.dance, danceCount: PD.count, strokes: G.strokes, pstrokes: G.pstrokes }));
  console.log(JSON.stringify({ info, res, errors: log.errors, consoleErr: log.console.filter(c => c.startsWith('error')) }, null, 1));
  await browser.close();
})();
