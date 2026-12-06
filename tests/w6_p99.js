// W6 PR#99 fog horizon: capture land/sea horizon views. GAME_ROOT=<tree> TAG=before|after Q=high|low VP=desktop|phone
const path = require('path'); const { launch } = require('./lib');
(async () => {
  const vp = process.env.VP || 'desktop', q = process.env.Q || 'high', TAG = process.env.TAG || 'x', OUT = process.env.OUT || '.', phone = vp === 'phone', tag = `${TAG}_${vp}_${q}`;
  if (!phone) { process.env.VW = 1280; process.env.VH = 720; }
  const { browser, page, log } = await launch(phone ? { deviceName: 'iPhone 14' } : {}); if (phone) await page.setViewportSize({ width: 390, height: 844 });
  const ev = (f, a) => page.evaluate(f, a), sh = n => page.screenshot({ path: path.join(OUT, `p99_${tag}_${n}.png`) });
  await ev(q => { localStorage.setItem('ccg-quality', q); }, q); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => LOAD.finished, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(1500);
  await ev(() => { window.__gt = 0; const o = window.updateDrive; window.updateDrive = function (dt) { __gt += dt; return o(dt); }; });
  const gw = async s => { const t0 = await ev(() => __gt); await page.waitForFunction(t => __gt >= t, t0 + s, { timeout: 280000 }); };
  await ev(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(3000); await sh('tee_aim');
  await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => LOAD.finished, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(1000);
  await ev(() => { window.__gt = 0; const o = window.updateDrive; window.updateDrive = function (dt) { __gt += dt; return o(dt); }; });
  await ev(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2500);
  const coast = await ev(() => { for (let x = -300; x <= 600; x += 10) { const lv = waterLevelAt(x, 10); if (lv !== null && heightAt(x, 10) < lv - 1) return x; } return null; });
  for (const [name, alt, h, dx] of [['sea2land60', 60, -Math.PI / 2, 150], ['sea2land120', 120, -Math.PI / 2, 150], ['land2sea60', 60, Math.PI / 2, -60]]) {
    await ev(([c, dx, h]) => { if (FL.on) flFold('land'); cart.pos.set(c + dx, heightAt(c + dx, 10), 10); cart.h = h; cart.v = 160 / 2.045; DRV.air = 0; DRV.ejectCd = 99; flightStart(); }, [coast, dx, h]);
    await page.waitForFunction(() => FL.on, null, { timeout: 30000 }); await ev(a => { cart.pos.y = Math.max(cart.pos.y, 0) ; const g = Math.max(heightAt(cart.pos.x, cart.pos.z), -1e9); cart.pos.y = Math.max(g, (waterLevelAt(cart.pos.x, cart.pos.z) ?? g)) + a; FL.grace = 0; FL.p = 0; FL.s = 30; FL.vy = 0; }, alt); await gw(.8); await sh(name);
  }
  await ev(() => { if (FL.on) flFold('land'); cart.pos.set(0, heightAt(0, 10), 10); cart.v = 0; DRV.camMode = 'chase'; cart.h = 0; }); await page.waitForTimeout(2000); await sh('ground_drive');
  console.log(tag, 'errors', log.errors.length, log.frame.length, 'blocked', log.aborted.length); await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
