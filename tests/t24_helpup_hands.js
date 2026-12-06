// PR #9: Daisy's hands must be empty in the help-up frames. FORCE=1 pretends she is holding the cigar when the hunt starts.
const { launch, waitState } = require('./lib');
(async () => {
  const force = process.env.FORCE === '1', { browser, page, log } = await launch();
  await page.evaluate(() => { startGame(); }); await waitState(page, 'aim');
  await page.evaluate(() => __golf.hit(0.9, -0.25)); await waitState(page, 'chase');
  await page.waitForFunction(() => __golf.G.enc && __golf.G.enc.phase === 'hunt', null, { timeout: 120000 });
  if (force) await page.evaluate(() => { MIX.holding = true; MIX.d = { cigar: true }; MIX.props.cigar.visible = true; MIX.props.cup.visible = true; });
  await page.evaluate(() => { window.__hs = []; const { cart, player } = __golf; window.__park = setInterval(() => { const e = __golf.G.enc; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10);
    setInterval(() => { const e = G.enc; if (!e || !/^hu_/.test(e.phase)) return; __hs.push({ ph: e.phase, holding: !!MIX.holding, cig: MIX.props.cigar.visible, cup: MIX.props.cup.visible, active: !!MIX.active }); }, 40); });
  const t0 = Date.now(); while (Date.now() - t0 < 280000) { const s = await page.evaluate(() => ({ st: G.state, ph: G.enc && G.enc.phase })); if (s.st === 'aim' && !s.ph) break; await page.waitForTimeout(200); }
  const hs = await page.evaluate(() => __hs), bad = hs.filter(h => h.holding || h.cig || h.cup);
  console.log(JSON.stringify({ force, samples: hs.length, phases: [...new Set(hs.map(h => h.ph))], badFrames: bad.length, firstBad: bad[0] || null, pass: hs.length > 10 && !bad.length, errors: log.errors, frameErrors: log.frame }));
  await browser.close();
})();
