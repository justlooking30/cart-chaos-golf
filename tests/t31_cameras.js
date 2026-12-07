// PR #102 (cameras, #80). SCEN=flight|helpup|fov, MODE=chaos|family (the localStorage ccg-mode), WHICH=pr|base (label only).
//  flight: boosted flight low through the densest woods with the chase cam; counts frames where the camera sits inside a tree crown or the cart is hidden behind a crown (my own, stricter crown test).
//  helpup: camera height above the ground in every help-up phase (should be ~1.45 m while she helps you up).
//  fov:    camera.fov and G.fovOverride through the chase (46 arrive/warn, 52 hunt, 62 afterwards), the largest single-frame jump, and stills of Daisy's framing.
const { launch, shot } = require('./lib');
const noRender = (page, on = true) => page.evaluate(on => { const r = __golf.renderer; if (!r.__orig) r.__orig = r.render.bind(r); r.render = on ? () => {} : r.__orig; }, on);
(async () => {
  const sc = process.env.SCEN || 'flight', mode = process.env.MODE || 'chaos', which = process.env.WHICH || 'pr', tag = `${sc}_${mode}_${which}`;
  const { browser, page, log } = await launch(), R = { scen: sc, mode, which, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  await page.evaluate(m => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode); await page.reload(); await page.waitForFunction(() => window.__golf);
  if (sc !== 'fov') await noRender(page, true);
  if (sc === 'flight') {
    await page.evaluate(() => startDrive()); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 240000 }); await page.waitForTimeout(1500);
    // choose the heading with the most trees in a 30 m corridor over 450 m from the tee
    await page.evaluate(r => { window.__rank = r; }, +(process.env.RANK || 0));
    const plan = await page.evaluate(() => { const all = []; for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, tr, th] of ck.trees) all.push([tx, tz]); for (const t of trees) all.push([t.x, t.z]); const cand = []; for (let a = 0; a < 6.28; a += .1) { const dx = Math.sin(a), dz = Math.cos(a); let n = 0; for (const [x, z] of all) { const px = x - 0, pz = z - 10, along = px * dx + pz * dz, side = Math.abs(px * dz - pz * dx); if (along > 60 && along < 450 && side < 18) n++; } cand.push({ a, n }); } cand.sort((p, q) => q.n - p.n); const picked = []; for (const c of cand) { if (picked.every(p => Math.abs(Math.atan2(Math.sin(p.a - c.a), Math.cos(p.a - c.a))) > .6)) picked.push(c); } const best = picked[Math.min(picked.length - 1, window.__rank || 0)]; return { ...best, total: all.length }; });
    R.plan = plan;
    await page.evaluate(p => { cart.pos.set(0, heightAt(0, 10), 10); cart.h = p.a; cart.v = 58; cart.vy = 0; DRV.air = 0; window.__clear = +(window.__clearArg || 2.2); window.__rec = { n: 0, inTree: 0, blocked: 0, minAlt: 1e9, flew: 0, worst: [] }; keys.KeyW = true; keys.ShiftLeft = true; }, plan);
    // my own crown test: a tree is "solid" inside 80% of its crown radius between 40% and 95% of its height
    await page.evaluate(() => {
      const crowns = () => { const out = []; for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, tr, th] of ck.trees) out.push([tx, tz, ty, Math.max(3.5, tr * 6), th]); for (const t of trees) out.push([t.x, t.z, t.y, t.cr, t.h]); return out; };
      const inside = (p, cs) => { for (const [tx, tz, ty, cr, th] of cs) { if (Math.hypot(p.x - tx, p.z - tz) < cr * .8 && p.y > ty + th * .4 && p.y < ty + th * .95) return true; } return false; };
      setInterval(() => {
        const r = __rec; if (!FL.on) return; r.flew++; const alt = cart.pos.y - heightAt(cart.pos.x, cart.pos.z); r.minAlt = Math.min(r.minAlt, alt);
        // keep it low: nose down above 12 m, up below 6 m (flight steers with W/S)
        // hold the cart just above the highest crown within 30 m (skimming the canopy), so the chase camera behind it is the thing that can end up in foliage
        let top = -1e9; for (const [tx, tz, ty, cr, th] of crowns()) if (Math.hypot(cart.pos.x - tx, cart.pos.z - tz) < 30) top = Math.max(top, ty + th);
        const want = Math.max(top, heightAt(cart.pos.x, cart.pos.z)) + (window.__clear || 2.2); keys.KeyW = cart.pos.y < want; keys.KeyS = cart.pos.y >= want; keys.ShiftLeft = true;
        const cs = crowns(), c = cam.pos; r.n++; if (inside(c, cs)) { r.inTree++; if (r.worst.length < 3) r.worst.push(['cam', +c.x.toFixed(1), +c.y.toFixed(1), +c.z.toFixed(1)]); }
        const insideL = (p) => { for (const [tx, tz, ty, cr, th] of cs) { if (Math.hypot(p.x - tx, p.z - tz) < cr && p.y > ty + th * .25 && p.y < ty + th + .6) return true; } return false; }; // looser: the full crown cylinder
        const cartIn = insideL({ x: cart.pos.x, y: cart.pos.y + .6, z: cart.pos.z }) || insideL({ x: cart.pos.x, y: cart.pos.y + 1.8, z: cart.pos.z }); if (cartIn) r.cartInCrown = (r.cartInCrown || 0) + 1; if (insideL(c) && !cartIn) r.camInCartClear = (r.camInCartClear || 0) + 1; if (insideL(c)) { r.inTreeLoose = (r.inTreeLoose || 0) + 1; (r.looseAt = r.looseAt || []).length < 3 && r.looseAt.push({ cam: [+c.x.toFixed(1), +c.y.toFixed(1), +c.z.toFixed(1)], cart: [+cart.pos.x.toFixed(1), +cart.pos.y.toFixed(1), +cart.pos.z.toFixed(1)], alt: +alt.toFixed(1) }); } let bl = false; for (let k = 1; k <= 4; k++) { const q = { x: c.x + (cart.pos.x - c.x) * k * .2, y: c.y + (cart.pos.y + 1.2 - c.y) * k * .2, z: c.z + (cart.pos.z - c.z) * k * .2 }; if (insideL(q)) { bl = true; break; } } if (bl) { r.blockedLoose = (r.blockedLoose || 0) + 1; if (!cartIn) r.blockedCartClear = (r.blockedCartClear || 0) + 1; }
        let b = false; for (let k = 1; k <= 4; k++) { const q = { x: c.x + (cart.pos.x - c.x) * k * .2, y: c.y + (cart.pos.y + 1.2 - c.y) * k * .2, z: c.z + (cart.pos.z - c.z) * k * .2 }; if (inside(q, cs)) { b = true; break; } } if (b) r.blocked++;
      }, 100);
    });
    let took = false;
    for (let attempt = 0; attempt < 6 && (await page.evaluate(() => __rec.n)) < 400; attempt++) {
      if (attempt) { await page.waitForFunction(() => !DRV.eject, null, { timeout: 90000 }).catch(() => {}); await page.waitForTimeout(1500); await page.evaluate(p => { cart.pos.set(0, heightAt(0, 10), 10); cart.h = p.a; cart.v = 58; cart.vy = 0; DRV.air = 0; DRV.ejectCd = 0; keys.KeyW = true; keys.ShiftLeft = true; }, plan); }
      await page.waitForFunction(() => FL.on, null, { timeout: 60000 }).then(() => { took = true; }).catch(() => {});
      const t0 = Date.now(); while (Date.now() - t0 < 60000 && await page.evaluate(() => FL.on && !DRV.eject)) await page.waitForTimeout(400);
    }
    R.flight = await page.evaluate(() => ({ ...__rec, on: FL.on, eject: !!DRV.eject, cam: typeof DRV !== 'undefined' ? DRV.camMode : null }));
    ok('flight.tookOff', took && R.flight.n >= 60, { took, n: R.flight.n });
    ok('flight.cameraNeverInsideACrown', R.flight.n >= 60 && R.flight.inTree === 0 && !(R.flight.inTreeLoose > 0), { strict: R.flight.inTree, loose: R.flight.inTreeLoose || 0, of: R.flight.n, worst: R.flight.worst, minAlt: +R.flight.minAlt.toFixed(1) });
    ok('flight.cartNeverHiddenBehindACrown', R.flight.n >= 60 && R.flight.blocked <= Math.max(1, R.flight.n * .02) && (R.flight.blockedLoose || 0) <= Math.max(1, R.flight.n * .02), { strict: R.flight.blocked, loose: R.flight.blockedLoose || 0, of: R.flight.n });
  }
  if (sc === 'helpup') {
    await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 240000 });
    await page.evaluate(() => { window.__ph = []; window.__cy = {}; setInterval(() => { const e = G.enc, p = e ? e.phase : (G.state === 'aim' ? 'AIM' : '-'); if (__ph[__ph.length - 1] !== p) __ph.push(p); if (e && /^hu_/.test(e.phase)) { const h = cam.pos.y - heightAt(cam.pos.x, cam.pos.z); const o = __cy[e.phase] = __cy[e.phase] || { n: 0, min: 1e9, max: -1e9 }; o.n++; o.min = Math.min(o.min, h); o.max = Math.max(o.max, h); } }, 30); });
    await page.evaluate(() => __golf.hit(0.9, -0.25)); await page.waitForFunction(() => G.state === 'chase' || (G.enc && G.enc.phase), null, { timeout: 200000 }).catch(() => {});
    await page.waitForFunction(() => G.enc && G.enc.phase === 'hunt', null, { timeout: 200000 }).catch(() => {});
    await page.evaluate(() => { const { cart, player } = __golf; window.__park = setInterval(() => { const e = G.enc; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); });
    const t0 = Date.now(); while (Date.now() - t0 < 240000) { const s = await page.evaluate(() => ({ st: G.state, ph: G.enc && G.enc.phase })); if (s.st === 'aim' && !s.ph) break; await page.waitForTimeout(300); }
    const res = await page.evaluate(() => ({ seq: __ph, cy: __cy })); R.helpup = res;
    const lyingPhases = ['hu_out', 'hu_walk', 'hu_reach', 'hu_pull'], seen = lyingPhases.filter(p => res.cy[p]);
    ok('helpup.sawTheHelpUp', res.seq.some(p => /^hu_/.test(p)), res.seq);
    ok('helpup.cameraAtEyeLevel', seen.length > 0 && seen.every(p => res.cy[p].max < 2.0 && res.cy[p].min > 1.0 && Math.abs((res.cy[p].min + res.cy[p].max) / 2 - 1.45) < .3), res.cy);
  }
  if (sc === 'fov') {
    await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 240000 });
    await page.evaluate(() => { window.__f = []; window.__j = 0; window.__rate = { max: 0, at: null }; window.__fr = []; let last = camera.fov, lastPh = '', lastT = clock.elapsedTime; const r = __golf.renderer, rr = r.render.bind(r); r.render = function (a, b) { const e = G.enc, ph = e ? e.phase : (G.state === 'aim' ? 'AIM' : G.state), t = clock.elapsedTime, dt = t - lastT, d = camera.fov - last; if (dt > 0 && dt < .2) { const rate = Math.abs(d) / dt; if (rate > __rate.max) __rate = { max: +rate.toFixed(0), at: [ph, +last.toFixed(1), +camera.fov.toFixed(1), +dt.toFixed(3)] }; } if (Math.abs(d) > 4) __fr.push([ph, +last.toFixed(1), +camera.fov.toFixed(1), +dt.toFixed(3)]); __j = Math.max(__j, Math.abs(d)); last = camera.fov; lastT = t; if (ph !== lastPh) { lastPh = ph; __f.push([ph, +camera.fov.toFixed(1), G.fovOverride]); } return rr(a, b); }; });
    await page.evaluate(() => __golf.hit(0.9, -0.25));
    let shotA = false, shotH = false; const t0 = Date.now();
    while (Date.now() - t0 < 300000) { const s = await page.evaluate(() => ({ st: G.state, ph: G.enc && G.enc.phase, fov: camera.fov })); if (s.ph === 'arrive' && !shotA) { await page.waitForTimeout(1500); await shot(page, `32_cam_${tag}_arrive`); shotA = true; } if (s.ph === 'hunt' && !shotH) { await shot(page, `32_cam_${tag}_hunt`); shotH = true; await page.evaluate(() => { const { cart, player } = __golf; window.__park = setInterval(() => { const e = G.enc; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); }); } if (s.st === 'aim' && !s.ph && (shotA || Date.now() - t0 > 30000)) break; await page.waitForTimeout(300); }
    await page.waitForTimeout(2500); const f = await page.evaluate(() => ({ list: __f, jump: +__j.toFixed(2), rate: __rate, big: __fr.slice(0, 8), final: +camera.fov.toFixed(1), st: G.state, ov: G.fovOverride }));
    R.fov = f; const by = ph => (f.list.find(x => x[0] === ph) || [])[1];
    ok('fov.arriveIs46', Math.abs((by('arrive') || 0) - 46) <= 3, f.list);
    ok('fov.huntIs52OrZoomed', f.list.some(x => x[0] === 'hunt' && (Math.abs(x[1] - 52) <= 3 || Math.abs(x[1] - 46) <= 3)), f.list);
    ok('fov.returnsTo62', Math.abs(f.final - 62) <= .6 && f.ov === 0, { final: f.final, override: f.ov, state: f.st });
    ok('fov.noJump', f.rate.max <= 120, { maxDegPerGameSecond: f.rate, bigFrameSteps: f.big });
  }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c));
  ok('noErrors', !R.errors.length && !R.frameErrors.length && !R.consoleErr.length, { e: R.errors.slice(0, 2), f: R.frameErrors, c: R.consoleErr });
  console.log(JSON.stringify(R)); await browser.close();
})().catch(e => { console.log(JSON.stringify({ crash: String(e).slice(0, 700) })); process.exit(2); });
