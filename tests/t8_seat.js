// Seating checks for Daisy and Paul in the cart: hip (pelvis) height above the seat cushion top, sampled over time, in
// Free Drive, a golf encounter (cart arrives) and drink mixing. TAG=name for screenshots, MODELS=404 for stand-ins.
const { launch, shot } = require('./lib');
(async () => {
  const stand = process.env.MODELS === '404', tag = (process.env.TAG || 'x') + (stand ? '_standin' : '_glb');
  const { browser, page, log } = await launch(stand ? { block404: true } : {});
  const out = { tag, stand };
  const sample = (who) => page.evaluate(w => {
    const fig = w === 'paul' ? paul : cart.girl, cfg = w === 'paul' ? PAUL : DAISY, u = fig.userData;
    const top = cart.group.localToWorld(new V3(0, typeof SEAT_TOP !== 'undefined' ? SEAT_TOP : .82, -.12)).y;
    const p = new V3(); (cfg.glb && cfg.glb.bones.pelvis ? cfg.glb.bones.pelvis : u.pelvis).getWorldPosition(p);
    return { inCart: fig.parent === cart.group, visible: fig.visible, glb: !!cfg.glb, hipAboveSeat: +(p.y - top).toFixed(3), hipYaw: +(u.legs ? u.legs[0].hip.rotation.y : 0).toFixed(3), spineYaw: +u.spine.rotation.y.toFixed(3), state: G.state };
  }, who);
  const series = async (who, n = 6, gap = 300) => { const a = []; for (let i = 0; i < n; i++) { a.push(await sample(who)); await page.waitForTimeout(gap); } const h = a.map(s => s.hipAboveSeat); return { min: Math.min(...h), max: Math.max(...h), inCart: a.every(s => s.inCart), glb: a[0].glb, hipYawRange: [Math.min(...a.map(s => s.hipYaw)), Math.max(...a.map(s => s.hipYaw))], spineYawRange: [Math.min(...a.map(s => s.spineYaw)), Math.max(...a.map(s => s.spineYaw))] }; };
  if (!stand) await page.waitForFunction(() => DAISY.glb, null, { timeout: 60000 }).catch(() => {});
  // 1. Free Drive, Daisy passenger, driving and parked
  await page.evaluate(() => { G.pax = 'daisy'; startDrive(); });
  await page.waitForFunction(() => G.state === 'drive'); await page.keyboard.down('KeyW'); await page.waitForTimeout(2500);
  out.driveMoving = await series('daisy', 4); await shot(page, `08_${tag}_drive`);
  await page.keyboard.up('KeyW'); await page.waitForTimeout(2500); out.driveParked = await series('daisy', 4);
  // 2. drink mixing in Free Drive
  await page.evaluate(() => { const d = DRINKS.find(d => d.mix && d.mix.garnish) || DRINKS.find(d => d.mix); openDrinks(); chooseDrink(d); });
  await page.waitForFunction(() => MIX.active, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1200); await shot(page, `08_${tag}_mixing`);
  out.mixing = await series('daisy', 8, 400); out.mixing.active = await page.evaluate(() => !!MIX.active);
  // 3. Paul as passenger (fresh page state)
  await page.evaluate(() => { setPax('paul'); });
  await page.evaluate(() => { if (G.pax !== 'paul') G.pax = 'paul'; });
  await page.waitForTimeout(3500); out.paul = await series('paul', 4); out.paulPax = await page.evaluate(() => G.pax); await shot(page, `08_${tag}_paul`);
  // 4. golf encounter: Daisy drives up in the cart
  await page.reload(); await page.waitForFunction(() => window.__golf);
  if (!stand) await page.waitForFunction(() => DAISY.glb, null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => { G.pax = 'daisy'; startGame(); }); await page.waitForFunction(() => G.state === 'aim');
  await page.evaluate(() => startEncounter('good', 'Nice shot!'));
  await page.waitForFunction(() => G.enc && (G.enc.phase !== 'arrive'), null, { timeout: 90000 }).catch(() => {});
  out.encounter = await series('daisy', 4); await shot(page, `08_${tag}_encounter`);
  out.errors = log.errors; out.consoleErr = log.console.filter(c => c.startsWith('error'));
  console.log(JSON.stringify(out));
  await browser.close();
})();
