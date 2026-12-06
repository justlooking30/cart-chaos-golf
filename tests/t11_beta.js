// claude/beta-fixes-1 checks. LANE=chase|golf|drive|range
const { launch, shot, waitState } = require('./lib');
(async () => {
  const lane = process.env.LANE, { browser, page, log } = await launch(), R = { lane, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const start = async () => { await page.evaluate(() => startGame()); await waitState(page, 'aim'); };
  if (lane === 'chase') {
    for (const diff of ['easy', 'normal']) {
      await page.evaluate(d => setDiff(d), diff); await start();
      await page.evaluate(() => __golf.hit(0.9, -0.25)); await waitState(page, 'chase');
      const samples = []; let steal = null;
      await page.evaluate(() => { window.__cs = []; setInterval(() => { const e = G.enc; if (!e || G.state !== 'chase') return; const camp = camera; camp.updateMatrixWorld(true); const v = cart.pos.clone().setY(cart.pos.y + 1.4).project(camp); const on = v.z < 1 && Math.abs(v.x) < .9 && Math.abs(v.y) < .85; const el = chArrow; __cs.push({ ph: e.phase, off: Math.abs(wrap(yawTo(cart.pos.x - player.pos.x, cart.pos.z - player.pos.z) - player.yaw)), onScreen: on, arrow: el ? el.style.display : 'none', label: el && el.lastChild ? el.lastChild.textContent : '', glow: !!(chGlow && chGlow.visible), glowTree: !!(G.enc && G.enc.glowTree) }); }, 100); });
      await page.waitForFunction(() => G.enc && G.enc.phase === 'hunt', null, { timeout: 150000 });
      const cs = await page.evaluate(() => __cs);
      const early = cs.filter(s => s.ph === 'arrive' || s.ph === 'warn');
      const off0 = early.length ? early[0].off : null, offMin = early.length ? Math.min(...early.map(s => s.off)) : null;
      const offScr = early.filter(s => !s.onScreen), arrowOk = offScr.length > 0 && offScr.every(s => s.arrow === 'block' && /^DAISY · \d+ yd$/.test(s.label));
      const onArrowHidden = early.filter(s => s.onScreen).every(s => s.arrow === 'none');
      ok(`${diff}.cameraTurns`, off0 != null && offMin < .3 && (off0 < .3 || offMin < off0 - .2 || offMin < .3), { off0, offMin });
      ok(`${diff}.edgeArrow`, (offScr.length === 0 ? true : arrowOk) && onArrowHidden, { offScreenSamples: offScr.length, sampleLabel: (offScr.find(s => s.label) || {}).label || null });
      const glowSeen = cs.some(s => s.glow);
      ok(`${diff}.glowTree`, diff === 'easy' ? glowSeen : !glowSeen, { glowSeen });
      await shot(page, `13_beta_${diff}_hunt`);
      // park the cart near the player, slow, so steal is allowed; press E
      await page.evaluate(() => { const { cart, player } = __golf; window.__park = setInterval(() => { const e = G.enc; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 2, cart.pos.y, player.pos.z); cart.v = 1; } }, 10); });
      await page.keyboard.down('KeyE');
      await page.waitForFunction(() => G.enc && G.enc.phase === 'steal', null, { timeout: 60000 }).then(() => { steal = true; }).catch(() => { steal = false; });
      await page.keyboard.up('KeyE'); await page.evaluate(() => clearInterval(window.__park));
      ok(`${diff}.stealWithE`, steal === true, {});
      if (steal) await shot(page, `13_beta_${diff}_steal`);
      await page.reload(); await page.waitForFunction(() => window.__golf);
    }
  }
  if (lane === 'golf') {
    await start();
    await page.evaluate(() => { window.__w = []; const ow = console.warn; console.warn = function (...a) { __w.push(a.join(' ')); return ow.apply(console, a); }; window.__st = []; setInterval(() => { const s = G.state; if (__st[__st.length - 1] !== s) __st.push(s); }, 25); });
    const aim0 = await page.evaluate(() => ({ pole: aimPole.visible, ring: aimRing.visible, dots: aimDots.filter(d => d.visible).length, tracer: trMesh.visible }));
    ok('aimGuide.tee', aim0.pole && aim0.ring && aim0.dots > 3 && !aim0.tracer, aim0); await shot(page, '14_beta_tee_aim');
    // first hole to the card, with a mid-round scorecard (par for played holes only)
    for (let i = 0; i < 400; i++) {
      const s = await page.evaluate(() => ({ st: G.state, pt: G.pturn }));
      if (s.st === 'card') break;
      if (s.st === 'aim') await page.evaluate(() => { const c = CLUBS[G.club], d = d2(G.ball, H.pinV); G.aimYaw = smartAim(); hit(Math.min(1, d / c.carry), 0); });
      if (i === 2) { const tr = await page.evaluate(() => ({ vis: trMesh.visible, st: G.state })); R.tracerDuringFlight = tr; }
      await page.waitForTimeout(150);
    }
    await waitState(page, 'card', 120000);
    const card = await page.evaluate(() => { const rows = [...document.querySelectorAll('#cardBody table.sc tr')]; const tot = rows[rows.length - 1].querySelectorAll('td'); return { head: document.querySelector('#cardBody h2').textContent, totalPar: tot[1].textContent, hole1Par: curHoles()[0].par, allPar: curHoles().reduce((a, h) => a + h.par, 0), seq: __st }; });
    ok('scorecard.parPlayedOnly', +card.totalPar === card.hole1Par && card.totalPar != card.allPar, card);
    ok('holed.straightToCard.noDance', !card.seq.includes('dance'), { seq: card.seq }); await shot(page, '14_beta_card');
    await page.evaluate(() => $('cardBtn').click()); await waitState(page, 'aim');
    // tracer: hidden at aim, fades after ball stops
    await page.evaluate(() => { G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.club = 1; });
    const trAim = await page.evaluate(() => trMesh.visible); await page.evaluate(() => { __golf.hit(.8, 0); });
    await page.waitForTimeout(800); const trFlight = await page.evaluate(() => trMesh.visible);
    await page.waitForFunction(() => G.state !== 'flight', null, { timeout: 120000 }).catch(() => {});
    const t1 = Date.now(); await page.waitForFunction(() => !trMesh.visible, null, { timeout: 60000 }).catch(() => {}); const fade = await page.evaluate(() => !trMesh.visible);
    ok('tracer', trAim === false && trFlight === true && fade, { atAim: trAim, inFlight: trFlight, fadedAfterStop: fade, fadeWallMs: Date.now() - t1 });
    // tap-in putt goes straight to walk, no cart
    await page.evaluate(() => { for (const k of ['__w']) {} });
    const tap = [];
    for (const short of [.9, 1.5, .5]) {
      await waitState(page, 'aim', 120000).catch(() => {});
      const placed = await page.evaluate(() => { const g = H.pinV.clone(), a = new V3(H.pin[0] - 14, 0, H.pin[1] - 6); G.ball.set(a.x, heightAt(a.x, a.z) + BALL_R, a.z); G.club = PUTTER; G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); window.__st2 = []; return { surf: surfAt(a.x, a.z), d: d2(G.ball, H.pinV) }; });
      await page.evaluate(() => { window.__t = setInterval(() => { if (__st2[__st2.length - 1] !== G.state) __st2.push(G.state); }, 25); });
      await page.evaluate(s => { const c = CLUBS[PUTTER], d = d2(G.ball, H.pinV); G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); hit(Math.max(.05, (d - s) / c.carry), 0); }, short);
      await page.waitForFunction(() => __st2.some(s => s === 'walk' || s === 'cart' || s === 'wait' || s === 'card'), null, { timeout: 120000 }).catch(() => {});
      await page.waitForTimeout(600); const r = await page.evaluate(() => { clearInterval(window.__t); return { seq: __st2, dPin: +d2(G.ball, H.pinV).toFixed(2), holed: G.holed }; });
      tap.push({ short, placed, ...r });
      if (r.seq.includes('walk') && !r.seq.includes('cart')) break;
      // reset for the next try
      await page.evaluate(() => { cart.active = false; cart.group.visible = false; G.enc = null; enterAim(); }); await page.waitForTimeout(500);
    }
    ok('tapInPutt.walkNotCart', tap.some(t => t.seq.includes('walk') && !t.seq.includes('cart')), tap);
    // drink order (watchdog must not fire): O in aim, pick, wait for the end of the visit
    await page.evaluate(() => { cart.active = false; cart.group.visible = false; G.enc = null; enterAim(); G.ball.set(0, heightAt(0, 0) + BALL_R, 0); }); await waitState(page, 'aim');
    await page.keyboard.press('KeyO'); await page.waitForFunction(() => G.drinksMenu, null, { timeout: 150000 }).catch(() => {});
    R.drinkMenuOpened = await page.evaluate(() => !!G.drinksMenu);
    if (R.drinkMenuOpened) { await page.evaluate(() => chooseDrink(DRINKS[0])); await page.waitForFunction(() => G.state === 'aim' && !G.enc, null, { timeout: 280000 }).catch(() => {}); }
    R.afterOrder = await page.evaluate(() => ({ state: G.state, enc: !!G.enc }));
    const warns = await page.evaluate(() => __w); ok('watchdog.silent', !warns.some(w => /stuck in/.test(w)), { warns });
    ok('drinkOrder.returnsToAim', R.drinkMenuOpened && R.afterOrder.state === 'aim', R.afterOrder);
  }
  if (lane === 'drive') {
    await page.evaluate(() => { startDrive(); }); await waitState(page, 'drive');
    await page.evaluate(() => { window.__picked = []; chooseDrink = d => { hideDrinkMenu(); __picked.push(d.name); }; });
    const names = await page.evaluate(() => DRINKS.map(d => d.name)), cam0 = await page.evaluate(() => DRV.camMode);
    const out = {};
    for (const [label, code, idx] of [['-', 'Minus', 10], ['=', 'Equal', 11], ['C', 'KeyC', 12], ['P', 'KeyP', 13]]) {
      await page.evaluate(() => { showDrinkMenu(); }); await page.waitForTimeout(150);
      const before = await page.evaluate(() => ({ n: __picked.length, cam: DRV.camMode })); await page.keyboard.press(code); await page.waitForTimeout(250);
      const after = await page.evaluate(() => ({ n: __picked.length, last: __picked[__picked.length - 1], cam: DRV.camMode, menu: G.drinksMenu }));
      out[label] = { expect: names[idx], got: after.last, picked: after.n === before.n + 1 && after.last === names[idx], camUnchanged: after.cam === before.cam, menuClosed: !after.menu };
    }
    ok('drinkKeys.minusEqualCP', Object.values(out).every(o => o.picked && o.camUnchanged), out);
    // labels
    await page.evaluate(() => showDrinkMenu()); const labels = await page.evaluate(() => [...document.querySelectorAll('#drinkMenu button b')].map(b => b.textContent)); await shot(page, '15_beta_drink_menu');
    ok('drinkMenu.labels', labels[10].startsWith('-.') && labels[11].startsWith('=.') && labels[12].startsWith('C.') && labels[13].startsWith('P.'), labels.slice(9)); await page.evaluate(() => hideDrinkMenu());
    // C toggles the camera when the menu is closed (sanity)
    await page.keyboard.press('KeyC'); await page.waitForTimeout(200); ok('cameraKey.closedMenu.toggles', (await page.evaluate(() => DRV.camMode)) !== cam0, {});
    // tree bonk: place the cart before a real tree at speed
    const tr = await page.evaluate(() => { const c = cart; for (let k = 0; k < 40; k++) { c.pos.set(((k % 7) - 3) * 60, 0, 40 + Math.floor(k / 7) * 60); worldUpdate && worldUpdate(0.016, true); } return W.maps[0].size; });
    const found = await page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees && ck.trees.length) { for (const [tx, tz, ty, tr, th] of ck.trees) { if (th > 3 && surfAt(tx, tz) !== 'water') return { tx, tz, ty, tr, th }; } } return null; });
    if (found) {
      await page.evaluate(t => { cart.pos.set(t.tx, t.ty, t.tz - 9); cart.h = 0; cart.v = 12; DRV.air = 0; window.__msgs = []; window.__vs = []; setInterval(() => { __msgs.push($('msg').textContent); __vs.push(cart.v); }, 30); }, found);
      await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW');
      const r = await page.evaluate(() => ({ bonk: __msgs.some(m => /BONK/.test(m)), minV: Math.min(...__vs), maxV: Math.max(...__vs), sample: __msgs.find(m => /BONK/.test(m)) || null }));
      ok('treeBonk.messageAndBounce', r.bonk && r.minV < -.5, r);
    } else ok('treeBonk.messageAndBounce', false, 'no tree found');
    // Boat mode!: message with 2.5 s timer
    const boat = await page.evaluate(() => { DRV.boatMsgT = -99; enterBoat(0); return { text: $('msg').textContent, msgT: G.msgT, boat: DRV.boat }; });
    ok('boatMode.message2.5s', /Boat mode!/.test(boat.text) && boat.msgT === 2.5, boat); await shot(page, '15_beta_boat');
  }
  if (lane === 'range') {
    await page.evaluate(() => startRange()); await waitState(page, 'aim');
    const g0 = await page.evaluate(() => ({ pole: aimPole.visible, ring: aimRing.visible, dots: aimDots.filter(d => d.visible).length, tracer: trMesh.visible }));
    ok('aimGuide.range', g0.pole && g0.ring && g0.dots > 3 && !g0.tracer, g0); await shot(page, '14_beta_range_aim');
    const texts = [];
    for (const acc of [0, -.2, .2]) {
      await page.evaluate(a => { G.club = 0; __golf.hit(.9, a); }, acc);
      await page.waitForFunction(() => G.state === 'aim' && G.rng.shots.length > 0, null, { timeout: 150000 }).catch(() => {});
      await page.waitForTimeout(300);
      texts.push(await page.evaluate(() => ({ last: $('rLast').textContent, acc: $('rAcc').textContent, off: G.rng.shots[G.rng.shots.length - 1].off, n: G.rng.shots.length })));
      await page.evaluate(() => { G.rng.shots.length; });
    }
    R.rangeTexts = texts; await shot(page, '14_beta_range_readout');
    ok('range.wording', texts.every(t => /(dead on line|\d+ yd (left|right) of line)/.test(t.last) && !/offline/.test(t.last)) && texts.some(t => /dead on line|yd (left|right) of line/.test(t.last)) && texts.every(t => /^(on line|\d+(\.\d)? yd off|-)$/.test(t.acc)), texts);
  }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = log.console.filter(c => /stuck in/.test(c));
  console.log(JSON.stringify(R)); await browser.close();
})();
