// W6 PR#60 (#54 beta polish). SCEN=ramp|boost|nav|fold|se
const path = require('path'); const { launch } = require('./lib');
(async () => {
  const scen = process.env.SCEN || 'ramp', OUT = process.env.OUT || '.';
  const se = scen === 'se';
  const { browser, page, log } = await launch(se ? { deviceName: 'iPhone SE' } : {});
  if (se) await page.setViewportSize({ width: 667, height: 375 });
  const R = { scen, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; console.log(k, v ? 'PASS' : 'FAIL', JSON.stringify(info).slice(0, 300)); };
  const ev = (f, a) => page.evaluate(f, a), K = page.keyboard, sh = n => page.screenshot({ path: path.join(OUT, `p60_${n}.png`) });
  await ev(() => { window.__gt = 0; const o = window.updateDrive; window.updateDrive = function (dt) { __gt += dt; return o(dt); }; });
  const gw = async s => { const t0 = await ev(() => __gt); await page.waitForFunction(t => __gt >= t, t0 + s, { timeout: 280000 }); };
  const drive = async () => { await ev(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2500); };
  const mon = () => ev(() => { window.__m = { air0: null, peakH: 0, peakMph: 0, flT: null, ej: false, ev: [] }; let prevAir = 0; const t0 = __gt; clearInterval(window.__mi); window.__mi = setInterval(() => { const mph = Math.abs(cart.v) * 2.045; __m.peakMph = Math.max(__m.peakMph, mph); const alt = cart.pos.y - heightAt(cart.pos.x, cart.pos.z); if (DRV.air > 0 && prevAir === 0 && __m.air0 === null) __m.air0 = Math.round(mph); if (DRV.air > 0) __m.peakH = Math.max(__m.peakH, alt); prevAir = DRV.air > 0 ? 1 : 0; if (FL.on && __m.flT === null) __m.flT = +(__gt - t0).toFixed(1); if (DRV.eject) __m.ej = true; }, 20); });
  if (scen === 'ramp' || scen === 'boost') {
    await drive(); await ev(() => { DRV.ejectCd = 0; }); await mon();
    await K.down('KeyW'); if (scen === 'boost') await K.down('ShiftLeft');
    if (scen === 'ramp') await gw(14); else await page.waitForFunction(() => FL.on || DRV.eject, null, { timeout: 280000 }).catch(() => {});
    await gw(1); const m = await ev(() => __m); await K.up('KeyW'); await K.up('ShiftLeft'); await sh(scen);
    if (scen === 'ramp') ok('ramp.launchesAbout35mph', m.air0 !== null && m.air0 >= 28 && m.air0 <= 40 && m.peakH > 1.5 && !m.ej, m);
    else ok('boost.reaches120.wingsAbout7s', !m.ej && m.flT !== null && m.flT <= 12 && m.peakMph >= 118, m);
  }
  if (scen === 'nav') {
    await drive(); await ev(() => { ttStart(Object.keys(TRACKS)[0]); }); await page.waitForFunction(() => TT.run && TT.run.count <= 0 && CH.hold !== 'fly', null, { timeout: 280000 }).catch(() => {}); await page.waitForTimeout(800);
    const c = await ev(() => ({ line: !!NAV.line, line2: !!NAV.line2, n: NAV.line && NAV.line.count, n2: NAV.line2 && NAV.line2.count, op: NAV.lineMat.opacity })); await sh('chevrons');
    ok('chevrons.darkUnderlay', c.line2 && c.n > 0 && c.n === c.n2, c);
    await ev(() => { const t = (() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, tr, th] of ck.trees) if (th > 4 && tr > .3 && surfAt(tx, tz) !== 'water') return { tx, tz }; return null; })(); cart.pos.set(t.tx, heightAt(t.tx, t.tz - 9), t.tz - 9); cart.h = 0; cart.v = 107 / 2.045; DRV.air = 0; DRV.ejectCd = 0; });
    await page.waitForFunction(() => DRV.eject && DRV.eject.phase === 'down', null, { timeout: 280000 }).catch(() => {}); await page.waitForTimeout(1200);
    const a = await ev(() => ({ ej: !!DRV.eject, vis: NAV.arrow && NAV.arrow.visible, run: !!TT.run })); await sh('arrow_ejected');
    ok('arrow.staysUpWhileEjected', a.ej && a.vis && a.run, a);
  }
  if (scen === 'fold') {
    await drive(); const res = await ev(() => new Promise(done => { const out = []; let frames = 0, maxJump = 0, last = null; const orig = window.flWingAnim; const step = () => { const e = FL.e; if (last !== null) maxJump = Math.max(maxJump, Math.abs(e - last)); last = e; frames++; }; const o2 = window.updateDrive; window.updateDrive = function (dt) { const r = o2(dt); step(); window.__dt = dt; window.__mj = maxJump; window.__mx = Math.max(window.__mx || 0, Math.abs(FL.e - (window.__le ?? FL.e)) / Math.max(dt, 1e-3)); window.__le = FL.e; return r; }; done(1); }));
    await ev(() => { cart.v = 150 / 2.045; cart.h = 3.9; DRV.ejectCd = 99; flightStart(); window.__mx = 0; });
    await gw(.25); await ev(() => { flFold('land'); }); await gw(.2); await ev(() => { FL.on = true; }); await gw(.15); await ev(() => { FL.on = false; }); await gw(1.5);
    const r = await ev(() => ({ maxRate: window.__mx, e: FL.e, k: FL.k })); ok('wings.reverseNoPop', r.maxRate <= 8.5, r);
  }
  if (se) {
    await page.waitForTimeout(1500); await ev(() => startRange()); await page.waitForFunction(() => G.range, null, { timeout: 200000 }).catch(() => {}); await page.waitForTimeout(2500);
    await ev(() => { DMG.on = true; try { dmgTick(0.1); } catch (e) {} const h = document.getElementById('dmgHud'); h.classList.remove('dmgClean'); h.classList.add('dmgOpen'); showMsg('Nice shot', 'sub text', 30); });
    await page.waitForTimeout(500);
    const r = await ev(() => { const g = id => { const e = document.getElementById(id); if (!e) return null; const b = e.getBoundingClientRect(); return { t: Math.round(b.top), b: Math.round(b.bottom), l: Math.round(b.left), r: Math.round(b.right), vis: b.width > 0 && getComputedStyle(e).display !== 'none' }; }; return { card: g('dmgHud'), meter: g('meterWrap') || g('meter'), msg: g('msg'), bar: g('rangeBar') || g('rngBar'), ro: g('rangeRead') || g('rngRead'), vw: innerWidth, vh: innerHeight }; });
    await sh('se_range'); const ov = (a, b) => a && b && a.vis && b.vis && a.t < b.b && a.b > b.t && a.l < b.r && a.r > b.l;
    ok('se.range.cardClear', r.card && r.card.vis && !ov(r.card, r.meter) && !ov(r.card, r.ro) && !ov(r.msg, r.meter), r);
  }
  R.pageErrors = log.errors; R.frame = log.frame; ok('noJsErrors', !log.errors.length && !log.frame.length, { e: log.errors, f: log.frame });
  await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
