// claude/ocean-hole checks (Cliffside / The Leap). SCEN=holes|holesvs|inlet|green|ride|knoll|parkland|phone
const { launch, shot } = require('./lib');
(async () => {
  const scen = process.env.SCEN || 'holes', phone = scen === 'phone';
  const { browser, page, log } = await launch(phone ? { deviceName: 'iPhone 14' } : {}), R = { scen, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const warnsInit = () => page.evaluate(() => { window.__w = []; const ow = console.warn; console.warn = function (...a) { __w.push(a.join(' ')); return ow.apply(console, a); }; });
  const start = async (course, vs) => { await page.evaluate(([c, v]) => { if (c) document.querySelector(`.courseBtn[data-course=${c}]`).click(); if (v) document.querySelector('.partnerBtn[data-partner=paul]').click(); $('startBtn').click(); }, [course, vs]); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 180000 }); await warnsInit(); };
  const gotoHole = async n => { await page.evaluate(n => { G.hole = n; G.holed = false; startHole(); }, n); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(800); };
  const goodShot = () => page.evaluate(() => { const club = CLUBS[G.club], lieS = surfAt(G.ball.x, G.ball.z), lie = (SURF[lieS] && SURF[lieS].lie) || 1, d = Math.max(20, d2(G.ball, H.pinV) - (Math.max(0, G.ball.y - H.pinV.y) * 1.1)); const info = { club: club.name, carry: club.carry, d: +d.toFixed(1), drop: +(G.ball.y - H.pinV.y).toFixed(1), lie }; hit(Math.min(1, d / (club.carry * lie)), 0); return info; });
  const playHole = async (budgetMs) => { // play the current hole to its scorecard
    const t0 = Date.now(); let pk = false; playHole.moved = false;
    while (Date.now() - t0 < budgetMs) {
      const s = await page.evaluate(() => ({ st: G.state, pt: G.pturn, ph: G.enc && G.enc.phase, hole: G.hole, ms: G.strokes, ps: G.pstrokes, ball: [G.ball.x | 0, G.ball.z | 0], pp: typeof PAUL !== 'undefined' ? PAUL.phase : '' }));
      if (Date.now() - (playHole.lastLog || 0) > 30000) { playHole.lastLog = Date.now(); console.error('[' + scen + ']', JSON.stringify(s)); }
      if (s.st === 'card') return true;
      if (s.st === 'aim' && !s.pt && process.env.FAST && s.ms >= 1 && !playHole.moved) { playHole.moved = true; await page.evaluate(() => { const px = H.pin[0] - 1.4, pz = H.pin[1] - 1.2; G.ball.set(px, heightAt(px, pz) + BALL_R, pz); G.club = PUTTER; }); }
      if (s.st === 'aim' && !s.pt) await page.evaluate(() => { const c = CLUBS[G.club], d = Math.max(20, d2(G.ball, H.pinV) - Math.max(0, G.ball.y - H.pinV.y) * 1.1); G.aimYaw = G.club === PUTTER ? yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z) : smartAim(); hit(Math.min(1, G.club === PUTTER ? d2(G.ball, H.pinV) / c.carry : d / c.carry), 0); });
      if (s.st === 'cart' && /^rd_/.test(s.ph || '')) await page.keyboard.press('Space');
      if (s.st === 'chase' && !pk) { pk = true; await page.evaluate(() => { window.__pk = setInterval(() => { const e = G.enc, { cart, player } = __golf; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); }); }
      await page.waitForTimeout(150);
    }
    return false;
  };
  const cartSurfWatch = () => page.evaluate(() => { window.__cs = []; setInterval(() => { if (G.enc && /rd_/.test(G.enc.phase)) { __cs.push({ ph: G.enc.phase, s: surfAt(cart.pos.x, cart.pos.z), x: +cart.pos.x.toFixed(0), z: +cart.pos.z.toFixed(0) }); } }, 100); window.__tr = []; let last = ''; setInterval(() => { const k = G.state + '|' + (G.enc ? G.enc.phase : ''); if (k !== last) { last = k; __tr.push(k); } }, 25); });
  if (scen === 'holes' || scen === 'holesvs') {
    await start(null, scen === 'holesvs'); const names = []; const out = [];
    for (let h = 0; h < 3; h++) {
      names.push(await page.evaluate(() => H.name)); const done = await playHole(1500000); const card = await page.evaluate(() => ({ head: document.querySelector('#cardBody h2').textContent, strokes: G.strokes, vs: G.vsPaul ? { you: G.strokes, paul: G.pstrokes, match: (document.querySelector('#cardBody .match') || {}).textContent, cols: [...document.querySelectorAll('#cardBody th')].map(t => t.textContent) } : null })); out.push({ hole: names[h], done, ...card });
      if (h === 1) await shot(page, `23_leap_${scen}_card2`);
      if (!done) break; if (h < 2) { await page.evaluate(() => { clearInterval(window.__pk); $('cardBtn').click(); }); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 }).catch(() => {}); }
    }
    await shot(page, `23_leap_${scen}_final`);
    ok(`cliffside.threeHolesToScorecard.${scen === 'holesvs' ? 'vsPaul' : 'solo'}`, out.length === 3 && out.every(o => o.done) && /Round complete/.test(out[2].head), { names, out });
  }
  if (scen === 'inlet') {
    await start(); await gotoHole(1); const hn = await page.evaluate(() => ({ name: H.name, par: H.par, len: H.length, tee: [G.ball.x, G.ball.y, G.ball.z].map(v => +v.toFixed(1)) }));
    await shot(page, '23_leap_tee'); const s0 = await page.evaluate(() => G.strokes);
    await page.evaluate(() => { G.club = 5; G.aimYaw = yawTo(24 - G.ball.x, 90 - G.ball.z); hit(.35, 0); }); // far too short: into the inlet
    await page.waitForFunction(() => G.state === 'aim' || G.state === 'cart' || G.state === 'chase', null, { timeout: 200000 }).catch(() => {});
    const r = await page.evaluate(() => ({ st: G.state, strokes: G.strokes, ball: [+G.ball.x.toFixed(1), +G.ball.z.toFixed(1)], surf: surfAt(G.ball.x, G.ball.z), dTee: +Math.hypot(G.ball.x, G.ball.z).toFixed(1), dPin: +d2(G.ball, H.pinV).toFixed(1), msg: $('msg').textContent }));
    ok('inlet.penaltyAndTeeSideDrop', r.strokes - s0 === 2 && r.surf !== 'water' && r.surf !== 'ob' && r.dTee < r.dPin, { hn, r, strokesBefore: s0 });
  }
  if (scen === 'green') {
    await start(); const res = [];
    for (const [label, clubName, mode] of [['suggested', null, 'auto'], ['7 Iron', '7 Iron', 'calc'], ['9 Iron full', '9 Iron', 'full']]) {
      await gotoHole(1); const r0 = await page.evaluate(([cn, md]) => { if (cn) G.club = CLUBS.findIndex(c => c.name === cn); const club = CLUBS[G.club], lie = 1, d = Math.max(20, d2(G.ball, H.pinV) - (Math.max(0, G.ball.y - H.pinV.y) * 1.1)); const power = md === 'full' ? 1 : Math.min(1, d / (club.carry * lie)); window.__ev = []; hit(power, 0); return { club: club.name, carry: club.carry, d: +d.toFixed(1), drop: +(G.ball.y - H.pinV.y).toFixed(1), power: +power.toFixed(2) }; }, [clubName, mode]);
      await page.waitForFunction(() => G.state !== 'flight', null, { timeout: 200000 }).catch(() => {}); await page.waitForTimeout(500);
      const r = await page.evaluate(() => ({ surf: surfAt(G.ball.x, G.ball.z), dPin: +d2(G.ball, H.pinV).toFixed(1), st: G.state, strokes: G.strokes, holed: G.holed, enc: G.enc ? G.enc.type : null })); res.push({ label, ...r0, ...r }); if (label === 'suggested') await shot(page, '23_leap_green_land');
      await page.waitForFunction(() => G.state === 'aim' || G.state === 'walk' || G.state === 'chase' || G.state === 'card' || G.state === 'wait', null, { timeout: 200000 }).catch(() => {});
    }
    ok('green.suggestedClubLandsOnGreen', res[0].surf === 'green' || res[0].holed, { res });
    ok('green.someGoodShotLandsOnGreen', res.some(r => r.surf === 'green' || r.holed), { res });
    ok('clubSuggestion.onLeapTee', res[0].carry >= res[0].d * .9, { auto: res[0].club, effectiveDist: res[0].d, carry: res[0].carry, drop: res[0].drop });
  }
  if (scen === 'sweep') { // which club and power put a perfect shot on The Leap's green?
    await start(); const res = [];
    for (const [cn, pw] of (process.env.SWEEP ? JSON.parse(process.env.SWEEP) : [['7 Iron', .9], ['7 Iron', .95], ['7 Iron', 1], ['5 Iron', .78], ['5 Iron', .82], ['9 Iron', 1]])) {
      await gotoHole(1); await page.evaluate(([cn, pw]) => { G.club = CLUBS.findIndex(c => c.name === cn); window.__land = null; hit(pw, 0); }, [cn, pw]);
      await page.waitForFunction(() => G.state !== 'flight', null, { timeout: 200000 }).catch(() => {}); await page.waitForTimeout(300);
      res.push({ cn, pw, ...(await page.evaluate(() => ({ surf: surfAt(G.ball.x, G.ball.z), dPin: +d2(G.ball, H.pinV).toFixed(1), z: +G.ball.z.toFixed(0), x: +G.ball.x.toFixed(0), enc: G.enc ? G.enc.type : null, st: G.state }))) });
      await page.waitForFunction(() => G.state === 'aim' || G.state === 'walk' || G.state === 'chase' || G.state === 'card' || G.state === 'wait', null, { timeout: 200000 }).catch(() => {});
    }
    ok('sweep.recorded', true, { res });
  }
  if (scen === 'ride') {
    await start(); await gotoHole(1); await cartSurfWatch(); const results = [];
    for (const [bx, bz] of [[-36, 124], [-44, 100], [14, 140]]) {
      await page.evaluate(() => { __tr.length = 0; __cs.length = 0; });
      const setup = await page.evaluate(([x, z]) => { cart.active = false; G.enc = null; G.ball.set(x, heightAt(x, z) + BALL_R, z); G.sim = null; G.club = 3; const f = fwdOf(cam.yaw); cam.pos.set(0, heightAt(0, 4) + 1.8, 4); startEncounter('good', 'Nice shot!'); return { surf: surfAt(x, z), distCartBall: +d2(cart.pos, G.ball).toFixed(0), clear: ridePathClear(cart.pos, G.ball) }; }, [bx, bz]);
      await page.waitForFunction(() => G.state !== 'cart', null, { timeout: 250000 }).catch(() => {}); await page.waitForTimeout(600);
      const tr = await page.evaluate(() => __tr.slice()), cs = await page.evaluate(() => __cs.slice()), via = await page.evaluate(() => (typeof G.enc !== 'undefined' && G.enc && G.enc.via) ? G.enc.via.length : null);
      const water = cs.filter(c => c.s === 'water' || c.s === 'ob').length, rode = tr.some(k => /rd_ride/.test(k)), faded = tr.some(k => /rd_fade/.test(k));
      results.push({ ball: [bx, bz], setup, rode, faded, samples: cs.length, waterSamples: water, trace: tr.slice(0, 10), pathFirst: cs.slice(0, 1), pathLast: cs.slice(-1) }); await page.evaluate(() => { cart.active = false; G.enc = null; }); await page.waitForFunction(() => G.state === 'aim' || G.state === 'walk', null, { timeout: 60000 }).catch(() => {});
    }
    ok('ride.routesRoundTheInletOrFades', results.every(r => (r.rode || r.faded) && r.waterSamples === 0), results);
  }
  if (scen === 'knoll') {
    await start(); await gotoHole(1); const tee = await page.evaluate(() => ({ y: +G.ball.y.toFixed(1), groundAtOrigin: +heightAt(0, 0).toFixed(1), seaY: H.seaY })); await shot(page, '23_leap_knoll');
    await cartSurfWatch(); await page.evaluate(() => { window.__arr = null; window.__ch = []; setInterval(() => { const e = G.enc; if (e && e.type === 'order') { window.__ch.push({ ph: e.phase, d: +d2(cart.pos, e.stop).toFixed(1), y: +cart.pos.y.toFixed(1), t: +e.t.toFixed(1) }); } }, 200); });
    await page.keyboard.press('KeyO'); await page.waitForFunction(() => G.drinksMenu, null, { timeout: 200000 }).catch(() => {}); const menu = await page.evaluate(() => ({ open: G.drinksMenu, stopD: G.enc ? +d2(cart.pos, G.enc.stop).toFixed(1) : null, cartY: +cart.pos.y.toFixed(1), plr: [+cam.pos.x.toFixed(0), +cam.pos.y.toFixed(1), +cam.pos.z.toFixed(0)], t: G.enc ? +G.enc.t.toFixed(1) : null, onKnoll: Math.hypot(cart.pos.x, cart.pos.z - (-8)) < 55 }));
    await shot(page, '23_leap_knoll_cart'); await page.evaluate(() => cancelDrinks());
    ok('knoll.daisyCartReachesTee', menu.open && menu.stopD < 2.5 && menu.cartY > tee.groundAtOrigin - 4, { tee, menu, arrivalLog: (await page.evaluate(() => __ch)).slice(-3) });
  }
  if (scen === 'parkland') {
    await start('parkland'); const names = await page.evaluate(() => curHoles().map(h => h.name)); const done = await playHole(1200000); const head = await page.evaluate(() => document.querySelector('#cardBody h2').textContent);
    await shot(page, '23_parkland_card'); ok('parkland.unaffected.holeToScorecard', done && names.length === 3 && !names.includes('The Leap'), { names, head });
  }
  if (phone) {
    const shots = [];
    for (const [c, h, nm] of [['coast', 0, 'cliff1'], ['coast', 1, 'leap'], ['parkland', 0, 'park1']]) { await page.reload(); await page.waitForFunction(() => window.__golf); await page.evaluate(([c]) => { document.querySelector(`.courseBtn[data-course=${c}]`).click(); $('startBtn').click(); }, [c]); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 240000 }); if (h) { await page.evaluate(h => { G.hole = h; startHole(); }, h); await page.waitForFunction(() => G.state === 'aim'); } await page.waitForTimeout(2500); await shot(page, `23_phone_${nm}`); shots.push({ nm, low: await page.evaluate(() => typeof LOWQ !== 'undefined' && LOWQ), hole: await page.evaluate(() => H.name) }); }
    ok('phone.grass.lowQualityPath.noErrors', shots.every(s => s.low) && log.errors.length === 0 && log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)).length === 0, { shots, errors: log.errors });
  }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = ((await page.evaluate(() => window.__w || []).catch(() => [])).filter(w => /stuck in/.test(w))).concat(log.console.filter(c => /stuck in/.test(c)));
  console.log(JSON.stringify(R)); await browser.close();
})();
