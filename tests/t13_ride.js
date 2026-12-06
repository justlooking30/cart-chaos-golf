// claude/ride-with-daisy checks. SCEN=ride|skip|far|noride|drink|vspaul
const { launch, shot } = require('./lib');
(async () => {
  const scen = process.env.SCEN, { browser, page, log } = await launch(), R = { scen, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  if (scen === 'vspaul') await page.evaluate(() => document.querySelector('.partnerBtn[data-partner=paul]').click());
  await page.evaluate(() => $('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
  await page.evaluate(() => {
    window.__tr = []; window.__marks = {}; window.__w = []; const ow = console.warn; console.warn = function (...a) { __w.push(a.join(' ')); return ow.apply(console, a); };
    let last = ''; setInterval(() => { const e = G.enc, key = G.state + ':' + (e ? e.phase + ':' + e.type : '') + (G.pturn ? ':P' : ''); const fo = +$('fade').style.opacity || 0; __marks.maxFade = Math.max(__marks.maxFade || 0, fo);
      if (key !== last) { last = key; const o = { k: key, fade: fo }; if (e && /^rd_/.test(e.phase) && !__marks.cartBall) { __marks.cartBall = +d2(cart.pos, G.ball).toFixed(1); } if (G.state === 'aim') o.camBall = +cam.pos.distanceTo(G.ball).toFixed(1); if (e && e.phase === 'rd_arrive') o.arriveCamBall = +cam.pos.distanceTo(G.ball).toFixed(1); __tr.push(o); } }, 20);
  });
  const trace = () => page.evaluate(() => __tr), keys = async () => { await page.waitForTimeout(300); return (await trace()).map(t => t.k); };
  const fire = (club, power) => page.evaluate(([c, p]) => { G.club = c; G.aimYaw = smartAim(); hit(p, 0); }, [club, power]);
  const waitKey = (re, ms = 200000) => page.waitForFunction(r => __tr.some(t => new RegExp(r).test(t.k)), re, { timeout: ms }).then(() => true).catch(() => false);
  const backToAim = (ms = 250000) => page.waitForFunction(() => { const k = __tr.map(t => t.k); const li = k.lastIndexOf('flight::'); return G.state === 'aim' && !G.pturn && k.some(x => /^flight/.test(x)) && !G.enc; }, null, { timeout: ms }).then(() => true).catch(() => false);
  const goodShot = async (club, power) => { // retry from the tee until the shot is a "good" one (Daisy visits)
    for (let i = 0; i < 4; i++) { await fire(club, power); await page.waitForFunction(() => G.state === 'cart' || G.state === 'chase' || G.state === 'walk' || G.state === 'wait', null, { timeout: 150000 }).catch(() => {}); const st = await page.evaluate(() => ({ st: G.state, ty: G.enc && G.enc.type })); if (st.st === 'cart' && st.ty === 'good') return true;
      if (st.st === 'chase') { await page.evaluate(() => { const e = G.enc; if (e) { window.__pk = setInterval(() => { const e = G.enc; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); } }); await page.waitForFunction(() => G.state === 'aim' && !G.enc, null, { timeout: 280000 }).catch(() => {}); await page.evaluate(() => clearInterval(window.__pk)); }
      else await page.waitForFunction(() => G.state === 'aim' && !G.enc, null, { timeout: 100000 }).catch(() => {});
      await page.evaluate(() => { window.__tr.length = 0; window.__marks = {}; G.holed = false; startHole(); }); await page.waitForFunction(() => G.state === 'aim'); }
    return false; };
  const WEDGE = 5, DRIVER = 0;
  if (scen === 'ride' || scen === 'skip' || scen === 'drink' || scen === 'vspaul') {
    const g = await goodShot(WEDGE, .95); ok('goodShot.visit', g, {});
    const rideStart = await waitKey('^cart:rd_board:good', 120000); ok('ride.boards', rideStart, {});
    if (scen === 'ride') {
      await waitKey('^cart:rd_ride:good', 60000); await shot(page, '17_ride_ride'); const arrived = await waitKey('^cart:rd_arrive:good', 120000); await shot(page, '17_ride_arrive');
      const done = await backToAim(); const k = await keys(); const t = await trace(); const aimT = t.filter(x => x.k === 'aim:').pop() || {}, arr = t.find(x => x.arriveCamBall != null) || {};
      const iBoard = k.findIndex(x => /rd_board/.test(x)), iRide = k.findIndex(x => /rd_ride/.test(x)), iArr = k.findIndex(x => /rd_arrive/.test(x)), iWalk = k.findLastIndex(x => /^walk/.test(x)), iAim = k.lastIndexOf('aim:');
      ok('ride.sequence.board_ride_arrive_aim', iBoard >= 0 && iRide > iBoard && iArr > iRide && iAim > iArr, { keys: k });
      ok('ride.cameraNearBallAtAim', done && aimT.camBall > 2 && aimT.camBall < 6, { camBallAtAim: aimT.camBall, cartToBallAtRideStart: (await page.evaluate(() => __marks.cartBall)), arriveCamBall: arr.arriveCamBall });
    }
    if (scen === 'skip') {
      await waitKey('^cart:rd_ride:good', 60000); await page.keyboard.press('Space'); const fade = await waitKey('^cart:rd_fade:good', 30000); const done = await backToAim(); const k = await keys();
      ok('skip.space.fade_then_aim', fade && done && k.indexOf('cart:rd_fade:good') > k.findIndex(x => /rd_ride/.test(x)) && k.lastIndexOf('aim:') > k.indexOf('cart:rd_fade:good'), { keys: k, maxFade: await page.evaluate(() => __marks.maxFade), fadeNow: await page.evaluate(() => $('fade').style.opacity) });
    }
    if (scen === 'drink') {
      await waitKey('^cart:rd_ride:good', 60000); await page.keyboard.press('KeyO'); const menu = await page.waitForFunction(() => G.drinksMenu, null, { timeout: 30000 }).then(() => true).catch(() => false);
      await shot(page, '17_ride_drink_menu'); await page.evaluate(() => chooseDrink(DRINKS[0]));
      const serve = await waitKey('^cart:serve:order', 150000), resumed = await page.waitForFunction(() => { const k = __tr.map(t => t.k), i = k.findIndex(x => /serve:order/.test(x)); return i >= 0 && k.slice(i).some(x => /rd_(board|arrive):good/.test(x)); }, null, { timeout: 120000 }).then(() => true).catch(() => false);
      const done = await backToAim(); const k = await keys();
      ok('drink.park_mix_serve_resume_aim', menu && serve && resumed && done, { keys: k });
    }
    if (scen === 'vspaul') {
      const paul = await waitKey(':P', 200000); const done = await backToAim(300000); const k = await keys(); const iRide = k.findIndex(x => /rd_/.test(x)), iPaul = k.findIndex(x => /:P/.test(x));
      ok('vsPaul.ride_then_paulTurn_then_aim', iRide >= 0 && iPaul > iRide && done, { keys: k });
    }
  }
  if (scen === 'far') {
    const g = await goodShot(DRIVER, 1); ok('goodShot.visit', g, {});
    await waitKey('^(cart:rd_fade|walk)', 200000); const done = await backToAim(); const k = await keys();
    ok('far.fades_no_ride', done && k.some(x => /rd_fade/.test(x)) && !k.some(x => /rd_(board|ride|arrive)/.test(x)), { keys: k, cartToBall: await page.evaluate(() => __marks.cartBall), maxFade: await page.evaluate(() => __marks.maxFade) });
  }
  if (scen === 'noride') {
    // (a) putt, (b) ball under 25 yd from the cart: a good-visit encounter ends without a ride
    for (const [name, setup] of [['putt', () => { const a = new V3(H.pin[0] - 14, 0, H.pin[1] - 6); G.ball.set(a.x, heightAt(a.x, a.z) + BALL_R, a.z); G.club = PUTTER; G.sim = { putt: true, mode: 'roll' }; }], ['under25', () => { const f = fwdOf(cam.yaw); const b = cam.pos.clone().addScaledVector(f, 12); G.ball.set(b.x, heightAt(b.x, b.z) + BALL_R, b.z); G.club = 3; G.sim = null; }]]) {
      await page.evaluate(() => { __tr.length = 0; __marks = {}; });
      await page.evaluate(s => { cart.active = false; G.enc = null; }, 0);
      await page.evaluate(`(${setup.toString()})()`); await page.evaluate(() => startEncounter('good', 'Nice shot!'));
      await page.waitForFunction(() => G.state !== 'cart', null, { timeout: 150000 }).catch(() => {}); await page.waitForFunction(() => G.state === 'aim' || G.state === 'walk', null, { timeout: 60000 }).catch(() => {});
      const k = await keys(); ok('noRide.' + name, !k.some(x => /rd_/.test(x)) && k.some(x => /^cart:talk/.test(x)), { keys: k });
      await page.waitForFunction(() => G.state === 'aim', null, { timeout: 60000 }).catch(() => {});
    }
  }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = (await page.evaluate(() => __w)).filter(w => /stuck in/.test(w)).concat(log.console.filter(c => /stuck in/.test(c)));
  R.trace = await trace(); R.tail = (await trace()).slice(-14).map(t => t.k);
  console.log(JSON.stringify(R)); await browser.close();
})();
