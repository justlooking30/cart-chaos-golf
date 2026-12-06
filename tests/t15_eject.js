// claude/high-speed-eject checks. DEVICE=desktop|iphone, PAX=daisy|paul, DMG=0|1, SCEN=crash|speeds|boat|exit|touch
const { launch, shot } = require('./lib');
(async () => {
  const dev = process.env.DEVICE || 'desktop', pax = process.env.PAX || 'daisy', dmg = process.env.DMG === '1', scen = process.env.SCEN || 'crash';
  const { browser, page, log } = await launch({ device: dev }), R = { dev, pax, dmg, scen, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  await page.evaluate(([p, d]) => { DMG.on = d; setPax(p); startDrive(); }, [pax, dmg]); await page.waitForFunction(() => G.state === 'drive');
  await page.waitForFunction(() => DAISY.glb && (typeof CART_GLB === 'undefined' || CART_GLB.root) && (document.querySelector('.x') || true), null, { timeout: 90000 }).catch(() => {});
  if (pax === 'paul') await page.waitForFunction(() => PAUL.glb, null, { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const tree0 = () => page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, tr, th] of ck.trees) if (th > 4 && tr > .3 && surfAt(tx, tz) !== 'water') return { tx, tz, ty, tr, th }; return null; });
  const tree = async () => { for (let i = 0; i < 60; i++) { const t = await tree0(); if (t) return t; await page.waitForTimeout(1000); } return null; };
  const spy = () => page.evaluate(() => { if (window.__ejSpy) return; window.__ejSpy = []; const o = window.ejectCheck; window.ejectCheck = (a, b, c) => { const r = o(a, b, c); __ejSpy.push({ mph: +(Math.abs(a) * 2.045).toFixed(0), kind: b, ejected: r }); return r; }; window.__ph = []; setInterval(() => { const E = DRV.eject, p = E ? E.phase : 'none'; if (__ph[__ph.length - 1] !== p) __ph.push(p); }, 25); });
  const hitTree = async (mph) => { const t = await tree(); if (!t) return null; await spy(); await page.evaluate(([t, v]) => { cart.pos.set(t.tx, heightAt(t.tx, t.tz - 9), t.tz - 9); cart.h = 0; cart.v = v; cart.vy = 0; DRV.air = 0; DRV.pitch = DRV.roll = 0; DRV.ejectCd = 0; }, [t, mph / 2.045]); return t; };
  const figs = () => page.evaluate(() => { const E = DRV.eject, out = []; if (E) for (const b of E.bodies) if (b.fig) { const up = new V3(0, 1, 0).applyQuaternion(b.fig.quaternion); out.push({ who: b.who, state: b.state, upY: +up.y.toFixed(2), armsRot: +Math.abs(b.fig.userData.arms[0].sh.rotation.x).toFixed(2) }); } return { phase: E ? E.phase : 'none', n: E ? E.bodies.length : 0, figs: out }; });
  const seated = () => page.evaluate(() => { const f = G.pax === 'paul' ? paul : cart.girl, p = f.position; return { who: G.pax, inCart: f.parent === cart.group, localPos: [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)], expectX: +seatX(-1).toFixed(2), ejectNull: DRV.eject == null, state: G.state, v: +cart.v.toFixed(1), quatIdentity: Math.abs(f.quaternion.w) > .99 }; });
  if (scen === 'crash') {
    const t = await hitTree(110); ok('tree.found', !!t, t);
    await page.waitForFunction(() => DRV.eject, null, { timeout: 150000 }).catch(() => {}); const spyEj = await page.evaluate(() => __ejSpy); const ek = await page.evaluate(() => DRV.eject ? { kind: DRV.eject.kind, mph: Math.round(DRV.eject.sp * 2.045), phase: DRV.eject.phase } : null);
    ok('ejects.at110mph', ek && ek.mph >= 100, { eject: ek, spy: spyEj });
    await shot(page, `19_eject_${dev}_${pax}_dmg${dmg ? 1 : 0}_fly`);
    const down = await page.waitForFunction(() => DRV.eject && DRV.eject.phase === 'down', null, { timeout: 60000 }).then(() => true).catch(() => false);
    const lies = []; let f1 = null; for (let i = 0; i < 6; i++) { f1 = await figs(); lies.push(...f1.figs.map(x => x.upY)); if (i === 3) await shot(page, `19_eject_${dev}_${pax}_dmg${dmg ? 1 : 0}_down`); await page.waitForTimeout(400); }
    ok('bodies.crumple', down && f1.n === 2 && f1.figs.length >= 1 && lies.some(u => Math.abs(u) < .6) && f1.figs.every(x => x.armsRot > .1), { lies, last: f1 });
    ok('bothEjected.playerAndPassenger', f1.n === 2, f1);
    const rec = await page.waitForFunction(() => DRV.eject == null, null, { timeout: 120000 }).then(() => true).catch(() => false);
    const phases = await page.evaluate(() => __ph); const s1 = await seated(); await shot(page, `19_eject_${dev}_${pax}_dmg${dmg ? 1 : 0}_recovered`);
    ok('recovers.phases', rec && ['fly', 'down', 'getup', 'fade', 'none'].every(p => phases.includes(p)), phases);
    ok('everyoneBackInCart', s1.inCart && s1.ejectNull && s1.state === 'drive' && Math.abs(s1.localPos[0] - s1.expectX) < .05 && Math.abs(s1.localPos[2] + .12) < .05, s1);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(3000); const v = await page.evaluate(() => ({ v: cart.v, state: G.state, fadeOp: +$('fade').style.opacity })); await page.keyboard.up('KeyW');
    ok('continuesDriving', v.v > 2 && v.state === 'drive' && v.fadeOp === 0, v);
    if (dmg) R.dmgLog = await page.evaluate(() => ({ cart: DMG.cart, player: DMG.who.player && DMG.who.player.hp, log: DMG.log.slice(-5) }));
  }
  if (scen === 'speeds') {
    for (const mph of [30, 55]) {
      await page.evaluate(() => { window.__ejSpy && (window.__ejSpy.length = 0); }); const t = await hitTree(mph); await page.waitForTimeout(3500);
      const r = await page.evaluate(() => ({ spy: __ejSpy, eject: !!DRV.eject, msg: $('msg').textContent })); ok(`noEject.${mph}mph`, t && !r.eject && r.spy.every(s => !s.ejected), r);
      await page.evaluate(() => { cart.v = 0; });
    }
    // hard landing: 110 mph drop ejects, 55 mph drop does not
    for (const [mph, vy] of [[110, -16], [55, -16]]) {
      await page.waitForFunction(() => !DRV.eject, null, { timeout: 120000 }).catch(() => {}); await page.waitForTimeout(500);
      await page.evaluate(([v, vy]) => { DRV.ejectCd = 0; cart.v = v / 2.045; cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 8; cart.vy = vy; DRV.air = .05; window.__ejSpy.length = 0; }, [mph, vy]);
      await page.waitForTimeout(4000); const r = await page.evaluate(() => ({ spy: __ejSpy.slice(), eject: !!DRV.eject, jumps: DRV.jumps })); ok(`landing.${mph}mph.${mph >= 60 ? 'ejects' : 'noEject'}`, mph >= 60 ? (r.eject || r.spy.some(s => s.ejected)) : (!r.eject && r.spy.every(s => !s.ejected)), r);
    }
  }
  if (scen === 'boat') {
    const r = await page.evaluate(() => { DRV.boat = true; DRV.ejectCd = 0; const a = ejectCheck(-54, 'tree', 0), b = ejectCheck(-54, 'landing', -20); const res = { tree: a, landing: b, eject: !!DRV.eject }; DRV.boat = false; return res; }); ok('boatNeverEjects', !r.tree && !r.landing && !r.eject, r);
  }
  if (scen === 'exit') {
    for (const phase of ['fly', 'down']) {
      await page.waitForFunction(() => !DRV.eject, null, { timeout: 120000 }).catch(() => {}); if (!(await page.evaluate(() => G.state === 'drive'))) { await page.evaluate(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); }
      await hitTree(110); await page.waitForFunction(ph => DRV.eject && (ph === 'fly' || DRV.eject.phase === ph), phase, { timeout: 150000 }).catch(() => {});
      const before = await figs(); await page.evaluate(() => exitDrive()); await page.waitForTimeout(500);
      const s = await page.evaluate(() => { const f = G.pax === 'paul' ? paul : cart.girl; return { ejectNull: DRV.eject == null, state: G.state, daisyInCart: cart.girl.parent === cart.group, daisyQuatId: Math.abs(cart.girl.quaternion.w) > .99, paulParent: paul.parent === cart.group || paul.parent === scene || paul.parent == null, fade: +$('fade').style.opacity, camRoll: cam.roll }; });
      ok(`exitDuring.${phase}.restores`, before.phase === phase && s.ejectNull && s.state === 'title' && s.daisyInCart && s.daisyQuatId && s.fade === 0, { before, after: s });
      if (phase === 'fly') { await page.evaluate(([p]) => { setPax(p); startDrive(); }, [pax]); await page.waitForFunction(() => G.state === 'drive'); }
    }
  }
  if (scen === 'touch' && dev === 'iphone') {
    const cdp = await page.context().newCDPSession(page);
    const rect = id => page.evaluate(i => { const r = document.getElementById(i).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, id);
    const jz = await rect('joyZone'), bs = await rect('tSprint'); R.rects = { jz, bs };
    const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, id: p.id })) });
    // drift test: tiny lateral wobble while pushing forward must not steer; deliberate steering must
    const jx = jz.x, jy = jz.y;
    await page.evaluate(() => { cart.pos.set(0, heightAt(0, 10), 10); cart.h = 0; cart.v = 0; DRV.air = 0; });
    await T('touchStart', [{ x: jx, y: jy, id: 1 }]); await T('touchMove', [{ x: jx + 6, y: jy - 40, id: 1 }]); await page.waitForTimeout(300);
    const h0 = await page.evaluate(() => ({ h: cart.h, joy: { x: joy.x, y: joy.y } })); await page.waitForTimeout(3000); const h1 = await page.evaluate(() => ({ h: cart.h, v: cart.v, joy: { x: joy.x, y: joy.y } }));
    ok('joystick.driftDoesNotSteer', Math.abs(h1.h - h0.h) < .03 && h1.v > 2, { h0, h1 });
    await T('touchEnd', []); await page.waitForTimeout(800);
    await page.evaluate(() => { cart.pos.set(0, heightAt(0, 10), 10); cart.h = 0; cart.v = 0; });
    await T('touchStart', [{ x: jx, y: jy, id: 1 }]); await T('touchMove', [{ x: jx + 40, y: jy - 30, id: 1 }]); await page.waitForTimeout(300);
    const s0 = await page.evaluate(() => cart.h); await page.waitForTimeout(3000); const s1 = await page.evaluate(() => ({ h: cart.h, v: cart.v, joy: { x: joy.x, y: joy.y } }));
    ok('joystick.deliberateSteeringWorks', Math.abs(s1.h - s0) > .25, { s0, s1 }); await T('touchEnd', []); await page.waitForTimeout(800);
    // 100+ mph: joystick forward + BOOST held on a clear lane (best of several headings)
    let peak = 0; const tries = [];
    for (const h of [0, 2.4, 4.2, 5.4]) {
      await page.evaluate(h => { cart.pos.set(0, heightAt(0, 10), 10); cart.h = h; cart.v = 0; DRV.air = 0; DRV.ejectCd = 99; window.__pk = 0; clearInterval(window.__pki); window.__pki = setInterval(() => { window.__pk = Math.max(window.__pk, Math.abs(cart.v) * 2.045); }, 30); }, h);
      await T('touchStart', [{ x: jx, y: jy, id: 1 }]); await T('touchMove', [{ x: jx, y: jy - 50, id: 1 }]); await T('touchStart', [{ x: jx, y: jy - 50, id: 1 }, { x: bs.x, y: bs.y, id: 2 }]);
      const t0 = Date.now(); while (Date.now() - t0 < 150000) { const m = await page.evaluate(() => ({ pk: __pk, boost: keys.ShiftLeft || false })); if (m.pk >= 100) break; await page.waitForTimeout(1000); }
      const m = await page.evaluate(() => ({ pk: +__pk.toFixed(0), boost: !!keys.ShiftLeft, joy: { x: joy.x, y: joy.y } })); tries.push({ heading: h, ...m }); peak = Math.max(peak, m.pk);
      await T('touchEnd', []); await page.waitForTimeout(500); if (peak >= 100) break;
    }
    ok('touchOnly.reaches100mph', peak >= 100, { peak, tries }); await shot(page, '19_eject_iphone_touch_speed');
  }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = log.console.filter(c => /stuck in/.test(c));
  console.log(JSON.stringify(R)); await browser.close();
})();
