const { launch, shot, waitState } = require('./lib');
async function run(dmg) {
  const { browser, page, log } = await launch();
  await page.evaluate(d => { DMG.on = d; startGame(); }, dmg);
  await waitState(page, 'aim');
  const tag = dmg ? 'dmg' : 'nodmg';
  const before = await page.evaluate(() => __golf.G.strokes);
  await page.evaluate(() => __golf.hit(0.9, -0.25));
  await waitState(page, 'chase');
  // record phase transitions in-page
  await page.evaluate(() => { window.__ph = []; setInterval(() => { const e = __golf.G.enc, p = e ? e.phase : (__golf.G.state === 'aim' ? 'AIM' : '-'); if (window.__ph[window.__ph.length - 1] !== p) window.__ph.push(p); }, 30); });
  await page.waitForFunction(() => __golf.G.enc && __golf.G.enc.phase === 'hunt', null, { timeout: 120000 });
  await shot(page, `02_${tag}_hunt`);
  // park cart next to player, fast so runOver fires
  await page.evaluate(() => { const { cart, player } = __golf; window.__park = setInterval(() => { const e = __golf.G.enc; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); });
  const seen = new Set();
  const want = ['splat', 'hu_out', 'hu_walk', 'hu_reach', 'hu_pull', 'hu_hop', 'hu_back', 'hu_board'];
  const t0 = Date.now(); let reachShot = false;
  while (Date.now() - t0 < 280000) {
    const s = await page.evaluate(() => ({ st: __golf.G.state, ph: __golf.G.enc && __golf.G.enc.phase, hand: __golf.G.enc && __golf.G.enc.handOut }));
    if (s.ph && !seen.has(s.ph)) { seen.add(s.ph); if (want.includes(s.ph)) await shot(page, `02_${tag}_${s.ph}`); }
    if (s.ph === 'hu_reach' && s.hand) await page.keyboard.press('Space'); // grab hand (also fine if auto)
    if (s.st === 'aim' && !s.ph) break;
    await page.waitForTimeout(150);
  }
  const res = await page.evaluate(() => ({ seq: window.__ph, strokes: __golf.G.strokes, state: __golf.G.state }));
  await shot(page, `02_${tag}_aim`);
  const order = ['hunt', ...want, 'aim'.toUpperCase()];
  const seqF = res.seq.filter(p => ['hunt', ...want, 'hu_ride', 'hu_arrive', 'AIM'].includes(p));
  const idx = ['splat','hu_out','hu_walk','hu_reach','hu_pull','hu_hop','hu_back','hu_board'].map(p => seqF.indexOf(p));
  const inOrder = idx.every((v, i) => v >= 0 && (i === 0 || v > idx[i - 1])) && seqF[seqF.length - 1] === 'AIM';
  console.log(JSON.stringify({ dmg, before, after: res.strokes, delta: res.strokes - before, seq: res.seq, inOrder, errors: log.errors, consoleErr: log.console.filter(c => c.startsWith('error')) }, null, 1));
  await browser.close();
}
(async () => { const m = process.env.DMG; if (m) await run(m === '1'); else { await run(false); await run(true); } })();
