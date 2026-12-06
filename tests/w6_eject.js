// W6 PR#11 eject-crawl. DEVICE=desktop|iphone PAX=daisy|paul DMG=0|1 SCEN=crash|skip|fade
const path = require('path'); const { launch } = require('./lib');
const sh = async (page, n) => page.screenshot({ path: path.join(__dirname, 'shots_w6', n + '.png') });
(async () => {
  const dev = process.env.DEVICE || 'desktop', pax = process.env.PAX || 'daisy', dmg = process.env.DMG === '1', scen = process.env.SCEN || 'crash', how = process.env.HOW || 'Space';
  const { browser, page, log } = await launch({ device: dev }), R = { dev, pax, dmg, scen, how, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const tag = `eject_${scen}${scen === 'skip' ? how : ''}_${dev}_${pax}_dmg${+dmg}`;
  await page.evaluate(([p, d]) => { DMG.on = d; setPax(p); startDrive(); }, [pax, dmg]); await page.waitForFunction(() => G.state === 'drive');
  await page.waitForFunction(() => DAISY.glb, null, { timeout: 90000 }).catch(() => {});
  if (pax === 'paul') await page.waitForFunction(() => PAUL.glb, null, { timeout: 90000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const tree = async () => { for (let i = 0; i < 60; i++) { const t = await page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, tr, th] of ck.trees) if (th > 4 && tr > .3 && surfAt(tx, tz) !== 'water') return { tx, tz }; return null; }); if (t) return t; await page.waitForTimeout(1000); } return null; };
  await page.evaluate(() => { window.__ph = []; setInterval(() => { const E = DRV.eject, p = E ? E.phase : 'none'; if (__ph[__ph.length - 1] !== p) __ph.push(p); }, 25); });
  const t = await tree(); ok('tree.found', !!t, t);
  await page.evaluate(([t, v]) => { cart.pos.set(t.tx, heightAt(t.tx, t.tz - 9), t.tz - 9); cart.h = 0; cart.v = v; cart.vy = 0; DRV.air = 0; DRV.pitch = DRV.roll = 0; DRV.ejectCd = 0; }, [t, 107 / 2.045]);
  await page.waitForFunction(() => DRV.eject, null, { timeout: 150000 }); ok('ejected', true);
  await page.waitForFunction(() => DRV.eject && DRV.eject.phase === 'down', null, { timeout: 60000 }).catch(() => {});
  if (scen === 'fade') { // force the far / water conditions once down
    const mode = process.env.FADE || 'far';
    await page.evaluate(m => { const E = DRV.eject; if (m === 'far') E.pax.p.x += 40; else { window.__wetSave = window.surfAt; window.surfAt = (x, z) => (Math.hypot(x - cart.pos.x, z - cart.pos.z) < 3 ? 'water' : window.__wetSave(x, z)); } }, mode);
  }
  let crawled = false;
  if (scen === 'crash' || scen === 'skip') {
    crawled = await page.waitForFunction(() => DRV.eject && DRV.eject.phase === 'crawl', null, { timeout: 60000 }).then(() => true).catch(() => false); ok('crawlPhase', crawled);
    await page.waitForTimeout(2500); await sh(page, tag + '_crawl');
    const mid = await page.evaluate(() => { const E = DRV.eject; return E ? { pax: E.pax.state, pl: E.pl.state, d: Math.hypot(E.pax.p.x - cart.pos.x, E.pax.p.z - cart.pos.z), msg: $('msg') && $('msg').textContent } : null; }); R.mid = mid;
  }
  if (scen === 'skip') {
    const t0 = Date.now();
    if (how === 'tap') { const v = page.viewportSize(); R.tapTarget = await page.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + '#' + e.id + '.' + e.className : null; }, [v.width / 2, v.height / 2]); if (dev === 'iphone') { const pt = await page.evaluate(() => { for (let y = 0.15; y < 1; y += .1) for (let x = .1; x < 1; x += .1) { const e = document.elementFromPoint(innerWidth * x, innerHeight * y); if (e && e.tagName === 'CANVAS') return [innerWidth * x, innerHeight * y]; } return null; }); R.tapAt = pt; await page.touchscreen.tap(pt[0], pt[1]); } else await page.mouse.click(v.width / 2, v.height / 2); }
    else await page.keyboard.press(how);
    await page.waitForFunction(() => DRV.eject == null, null, { timeout: 5000 }).catch(() => {});
    R.skipMs = Date.now() - t0;
  }
  if (scen === 'fade') {
    const ph = await page.waitForFunction(() => DRV.eject && (DRV.eject.phase === 'getup' || DRV.eject.phase === 'crawl' || DRV.eject.phase === 'fade'), null, { timeout: 60000 }).then(() => page.evaluate(() => DRV.eject.phase)).catch(() => null);
    ok('noCrawl.getupInstead', ph === 'getup' || ph === 'fade', ph); await page.waitForTimeout(1500); await sh(page, tag + '_' + process.env.FADE);
  }
  const rec = await page.waitForFunction(() => DRV.eject == null, null, { timeout: 120000 }).then(() => true).catch(() => false);
  R.phases = await page.evaluate(() => __ph); ok('recovered', rec);
  if (scen !== 'fade') ok('crawlThenSeated', R.phases.includes('crawl') && !R.phases.includes('getup'), R.phases);
  else ok('fadePath', R.phases.includes('getup') && !R.phases.includes('crawl'), R.phases);
  const s = await page.evaluate(() => { const f = G.pax === 'paul' ? paul : cart.girl, p = f.position; return { inCart: f.parent === cart.group, local: [+p.x.toFixed(2), +p.z.toFixed(2)], expectX: +seatX(-1).toFixed(2), state: G.state, fade: +$('fade').style.opacity, camRoll: cam.roll }; });
  ok('everyoneSeated', s.inCart && Math.abs(s.local[0] - s.expectX) < .05 && s.state === 'drive' && s.fade === 0, s); await sh(page, tag + '_back');
  await page.keyboard.down('KeyW'); await page.waitForTimeout(3000); const v = await page.evaluate(() => ({ v: cart.v, st: G.state })); await page.keyboard.up('KeyW');
  ok('driveOn', v.v > 2 && v.st === 'drive', v);
  if (dmg) R.dmg = await page.evaluate(() => ({ cart: DMG.cart, hp: DMG.who.player && DMG.who.player.hp }));
  R.pageErrors = log.errors; R.frame = log.frame;
  const bad = Object.entries(R.checks).filter(([, c]) => !c.pass).map(([k]) => k);
  console.log(JSON.stringify(R)); console.log(tag, bad.length || log.errors.length || log.frame.length ? 'FAIL ' + bad : 'PASS');
  await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
