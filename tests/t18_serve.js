// claude/daisy-serve checks. SCEN=golf|drive|ride|boat|cigarYes|cigarNo|iphone  (iphone = golf order on iPhone 14 checking the aim controls)
const { launch, shot } = require('./lib');
(async () => {
  const scen = process.env.SCEN || 'golf', phone = scen === 'iphone';
  const { browser, page, log } = await launch(phone ? { deviceName: 'iPhone 14' } : {}), R = { scen, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  if (scen === 'drive' || scen === 'boat' || scen.startsWith('cigar')) { await page.evaluate(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); }
  else { await page.evaluate(() => startGame()); await page.waitForFunction(() => G.state === 'aim'); }
  await page.waitForFunction(() => DAISY.glb, null, { timeout: 90000 }).catch(() => {}); await page.waitForTimeout(1200);
  if (scen === 'boat') { // drop the cart into deep water
    await page.evaluate(() => { let best = null; for (let x = -400; x <= 400; x += 20) for (let z = -400; z <= 400; z += 20) { const lv = waterLevelAt(x, z); if (lv === null) continue; const h = heightAt(x, z); if (h < lv - 1.2 && (!best || h < best.h)) best = { x, z, lv, h }; } window.__w = best; cart.pos.set(best.x, best.lv + 1.5, best.z); cart.v = 0; cart.vy = -3; DRV.air = .05; });
    await page.waitForFunction(() => DRV.boat, null, { timeout: 40000 }).catch(() => {}); await page.waitForTimeout(1500);
  }
  await page.evaluate(() => {
    window.__tr = []; window.__ws = []; let last = '';
    const touchVis = () => ['tAimL', 'tAimR', 'tClub', 'tSwing'].map(id => { const e = document.getElementById(id); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return !e.closest('.hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .05 && r.width > 0; });
    setInterval(() => {
      const g = cart.girl, u = g.userData, e = G.enc;
      const key = [G.state, e ? e.phase : '', SERVE.pre ? 'pre:' + SERVE.ph : '', SERVE.on ? 'on:' + SERVE.ph : '', u.standing ? 'standing' : '', MIX.active ? 'mix' : '', MIX.holding ? 'hold' : '', MIX.asking ? 'ask' : '', g.parent === cart.group ? 'inCart' : 'world', DRV.boat ? 'boat' : ''].join('|');
      if (key !== last) { last = key; __tr.push({ k: key, touch: window.__phone ? touchVis() : undefined }); }
      const P = MIX.props, arm = MIX.holding ? u.holdArm : MIX.cupArm, prop = MIX.d && MIX.d.cigar ? P.cigar : P.cup;
      if (MIX.holding && arm >= 0 && prop && prop.visible) { const wr = daisyWrist(arm, new V3()), pw = prop.getWorldPosition(new V3()), gy = g.getWorldPosition(new V3()).y; __ws.push({ d: +pw.distanceTo(wr).toFixed(3), h: +(pw.y - gy).toFixed(2), ph: SERVE.ph || (SERVE.pre ? 'pre' : ''), on: SERVE.on, st: u.standing }); }
    }, 25);
  });
  if (phone) await page.evaluate(() => { window.__phone = true; });
  const touchNow = () => page.evaluate(() => ['tAimL', 'tAimR', 'tClub', 'tSwing'].map(id => { const e = document.getElementById(id), r = e.getBoundingClientRect(), cs = getComputedStyle(e); return !e.closest('.hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .05 && r.width > 0; }));
  const idx = n => page.evaluate(n => DRINKS.findIndex(d => d.name === n), n);
  const drinkI = scen.startsWith('cigar') ? 12 : 2;
  const keysSeq = () => page.evaluate(() => __tr.map(t => t.k));
  const before = phone ? await touchNow() : null;
  if (scen === 'ride') {
    const shotOk = await (async () => { for (let i = 0; i < 4; i++) { await page.evaluate(() => { G.club = 5; G.aimYaw = smartAim(); hit(.95, 0); }); await page.waitForFunction(() => G.state === 'cart' || G.state === 'chase' || G.state === 'walk', null, { timeout: 150000 }).catch(() => {}); if (await page.evaluate(() => G.state === 'cart' && G.enc && G.enc.type === 'good')) return true; await page.waitForFunction(() => G.state === 'aim' && !G.enc || G.state === 'chase', null, { timeout: 200000 }).catch(() => {}); if (await page.evaluate(() => G.state === 'chase')) return false; await page.evaluate(() => { startHole(); }); await page.waitForFunction(() => G.state === 'aim'); } return false; })();
    ok('ride.goodShotVisit', shotOk, {}); await page.waitForFunction(() => G.enc && G.enc.phase === 'rd_ride', null, { timeout: 150000 }).catch(() => {}); await page.waitForTimeout(800);
    await page.keyboard.press('KeyO');
  } else if (scen === 'drive' || scen === 'boat' || scen.startsWith('cigar')) { await page.evaluate(() => { cart.v = 0; openDrinks(); }); }
  else { await page.evaluate(() => { openDrinks(); }); }
  await page.waitForFunction(() => G.drinksMenu, null, { timeout: 150000 }).catch(() => {}); R.menuOpened = await page.evaluate(() => !!G.drinksMenu);
  const duringMenu = phone ? await touchNow() : null;
  await page.evaluate(i => chooseDrink(DRINKS[i]), drinkI); R.drink = await page.evaluate(i => DRINKS[i].name, drinkI);
  let shots = 0;
  if (scen.startsWith('cigar')) { await page.waitForFunction(() => MIX.asking, null, { timeout: 150000 }).catch(() => {}); R.asked = await page.evaluate(() => !!MIX.asking); await shot(page, `21_serve_${scen}_ask`); const yes = scen === 'cigarYes'; await page.evaluate(y => answerCigar(y), yes); }
  const t0 = Date.now(); let sawIn = false;
  const done = () => page.evaluate(([sc]) => { const e = G.enc; if (sc === 'golf' || sc === 'iphone') return G.state === 'aim' && !e; if (sc === 'ride') return e && /rd_(board|ride|arrive)/.test(e.phase) && !SERVE.on && !SERVE.pre && !MIX.active && !MIX.holding && __tr.some(t => /on:in/.test(t.k)); return !SERVE.on && !SERVE.pre && !MIX.active && !MIX.holding && (__tr.length > 3) && __tr.some(t => /hold/.test(t.k)); }, [scen]);
  while (Date.now() - t0 < 420000) {
    const s = await page.evaluate(() => ({ on: SERVE.on, ph: SERVE.ph, pre: SERVE.pre, mix: MIX.active, st: G.state })); if (s.mix && shots === 0 && !scen.startsWith('cigar')) { shots = 1; await page.waitForTimeout(600); await shot(page, `21_serve_${scen}_mix`); } if (s.on && s.ph === 'walk' && shots < 3) { shots = 3; await page.waitForTimeout(900); await shot(page, `21_serve_${scen}_walk`); } if (s.on && s.ph === 'give' && shots !== 2 && shots !== 4) { shots = shots === 3 ? 4 : 2; await page.waitForTimeout(700); await shot(page, `21_serve_${scen}_give`); }
    if (await done()) break; await page.waitForTimeout(200);
  }
  await page.waitForTimeout(800);
  const seq = await keysSeq(), ws = await page.evaluate(() => __ws);
  const fin = await page.evaluate(() => { const g = cart.girl, u = g.userData; return { inCart: g.parent === cart.group, standing: !!u.standing, serveOn: SERVE.on, pos: [+g.position.x.toFixed(2), +g.position.y.toFixed(2), +g.position.z.toFixed(2)], seatX: +SERVE.seatX.toFixed(2), rot: +g.rotation.y.toFixed(2), state: G.state, enc: !!G.enc, holding: MIX.holding, noOutfitCode: typeof daisyOutfit === 'undefined' && !(DAISY.glb && DAISY.glb.outfits), boat: DRV.boat }; });
  R.seq = seq; R.fin = fin; R.wsHead = ws.slice(0, 26).map(w => [w.ph, w.d, w.h]); R.wsFar = ws.filter(w => w.d > .25).length;
  const has = re => seq.some(k => re.test(k)), order = res => { let i = -1; for (const re of res) { const j = seq.findIndex((k, n) => n > i && re.test(k)); if (j < 0) return false; i = j; } return true; };
  const stand = scen !== 'boat';
  if (stand) {
    ok('serve.climbsOutMixesWalksGivesReturnsClimbsIn', order([/pre:out/, /pre:walk/, /standing/, /on:walk/, /on:give/, /on:back/, /on:in/]) && has(/\|mix\|/) && fin.inCart && !fin.standing && !fin.serveOn, { seq });
    const held = ws.filter(w => w.on || w.st), dmax = held.length ? Math.max(...held.map(w => w.d)) : null, hmin = held.length ? Math.min(...held.map(w => w.h)) : null;
    ok('serve.propStaysInHand', held.length > 10 && dmax < .25 && hmin > .6, { samples: held.length, maxDistFromWrist: dmax, minHeightAboveFeet: hmin, byPhase: [...new Set(held.map(w => w.ph))].map(p => [p, Math.max(...held.filter(w => w.ph === p).map(w => w.d))]) });
    ok('serve.backSeatedAtSeat', fin.inCart && Math.abs(fin.pos[0] - fin.seatX) < .06 && Math.abs(fin.pos[2] + .12) < .06 && fin.pos[1] < .05, fin);
  } else {
    ok('boat.seatedFlow.noWalkOut', !has(/pre:|on:|standing/) && !has(/world/) && fin.inCart, { seq });
    ok('boat.golfOutfit.noOutfitSwap', fin.noOutfitCode && fin.boat !== undefined, { noOutfitCode: fin.noOutfitCode });
  }
  if (scen === 'ride') ok('ride.resumes', has(/rd_board|rd_ride|rd_arrive/) && order([/rd_ride/, /menu/, /mix/, /on:in/, /rd_(board|ride|arrive)/]), { seq });
  if (scen === 'golf') ok('golf.endsAtAim', fin.state === 'aim' && !fin.enc, fin);
  if (scen === 'cigarYes') { ok('cigar.yes', R.asked && ws.length > 0, { asked: R.asked }); R.smoked = await page.evaluate(() => MIX.smoking || __tr.some(t => /hold/.test(t.k))); }
  if (scen === 'cigarNo') ok('cigar.no', R.asked && ws.length > 0, { asked: R.asked });
  if (phone) { const after = await touchNow(); const hidden = seq.map((k, i) => ({ k })).length; const tv = await page.evaluate(() => __tr.filter(t => t.touch).map(t => ({ k: t.k, touch: t.touch }))); const dur = tv.filter(t => /menu|mix|serve|on:|pre:|standing/.test(t.k)); ok('iphone.aimControlsHiddenDuringOrderAndBackAtAim', before.every(Boolean) && duringMenu.every(v => !v) && dur.every(t => t.touch.every(v => !v)) && after.every(Boolean), { before, duringMenu, duringStates: dur.length, after }); }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = log.console.filter(c => /stuck in/.test(c));
  console.log(JSON.stringify(R)); await browser.close();
})();
