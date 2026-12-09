// #142: Daisy's cart encounters (chase, hide, ride to the ball) and Paul's simulated shots work on the six new Parkland holes (4-9).
// For each hole: a bad shot into trouble starts Daisy's hunt; the player and the cart start on dry land and the hunt/encounter ends (the cart can reach the ball);
// then, vs Paul, a shot from the tee is followed by Paul's own turn and control comes back. Logic only (the renderer is off). Run: node tests/parkland_nine_encounters.js
const { launch, noRender } = require('./lib');
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : ' ' + JSON.stringify(i))); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch(); await noRender(page, true);
  await page.evaluate(() => { document.getElementById('title').classList.add('hidden'); document.getElementById('hud').classList.remove('hidden'); });
  const settle = async (ms = 240000) => { // press Space like a player until we are back to aiming with no encounter
    const t0 = Date.now(); while (Date.now() - t0 < ms) {
      const s = await page.evaluate(() => ({ st: G.state, enc: G.enc && G.enc.phase, pt: G.pturn })); if (s.st === 'aim' && !s.enc && !s.pt) return true;
      if (s.st === 'chase' || s.st === 'cart' || s.st === 'wait') await page.keyboard.press('Space'); await page.waitForTimeout(120); } return false; };
  for (let i = 3; i < 9; i++) {
    await page.evaluate(i => { G.course = 'parkland'; G.len = 'full9'; G.diff = 'easy'; G.vsPaul = false; G.quick = false; G.hole = i; G.scores = []; startHole(); }, i);
    await page.waitForFunction(() => G.state === 'aim');
    const name = await page.evaluate(() => H.name);
    // a hard slice (late swing): goes into the trees or the rough, and Daisy comes
    await page.evaluate(() => { G.club = 0; hit(.95, -.3); });
    await page.waitForFunction(() => G.state !== 'flight', null, { timeout: 120000 });
    const start = await page.evaluate(() => ({ st: G.state, res: G.sim && G.sim.result, enc: G.enc && G.enc.type, surf: surfAt(player.pos.x, player.pos.z), ball: surfAt(G.ball.x, G.ball.z) }));
    ok(start.surf !== 'water' && start.surf !== 'ob', `${name}: the player stands on dry land when Daisy comes (${start.res}, ${start.surf})`, start);
    const back = await settle(); ok(back, `${name}: the encounter ends and you are aiming again`, await page.evaluate(() => ({ st: G.state, enc: G.enc && G.enc.phase })));
    const cartOk = await page.evaluate(() => { const s = surfAt(cart.pos.x, cart.pos.z); return s !== 'water' && s !== 'ob'; }); ok(cartOk, `${name}: the cart is not left in the water`);
    // vs Paul: one swing, then Paul's turn, then it is yours again
    await page.evaluate(i => { G.vsPaul = true; G.scores = []; G.pscores = []; G.hole = i; startHole(); }, i);
    await page.waitForFunction(() => G.state === 'aim');
    await page.evaluate(() => { G.aimYaw = smartAim(); hit(Math.min(1, d2(G.ball, H.pinV) / clubCarry(G.club)), 0); });
    const t0 = Date.now(); let sawPaul = false; while (Date.now() - t0 < 240000) { const s = await page.evaluate(() => ({ st: G.state, enc: G.enc && G.enc.phase, pt: G.pturn, ps: G.pstrokes })); if (s.pt || s.ps > 0) sawPaul = true;
      if (s.st === 'aim' && !s.enc && !s.pt && sawPaul) break; if (['chase', 'cart', 'wait', 'paul'].includes(s.st)) await page.keyboard.press('Space'); await page.waitForTimeout(120); }
    ok(sawPaul && await page.evaluate(() => G.state === 'aim' && !G.pturn && G.pstrokes >= 1), `${name}: Paul took his own shot and the turn came back to you`);
    await page.evaluate(() => { G.vsPaul = false; });
  }
  ok(!log.errors.length, 'no JS errors ' + log.errors.join('|')); await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
