const { open, shot, st, fast, snap, waitState, swing, startFromTitle } = require('./lib');
const msg = p => p.evaluate(() => document.getElementById('msg').innerText.replace(/\n/g, ' | '));
(async () => {
  const s = await open({ port: 8125 }); const { page } = s;
  await page.goto('http://localhost:8125/'); await page.waitForFunction(() => window.__golf);
  await startFromTitle(page, { course: 'coast', diff: 'normal' });
  await page.locator('#startBtn').scrollIntoViewIfNeeded(); await page.locator('#startBtn').click(); await fast(page);
  await page.waitForTimeout(1000); await snap(page, '05_coast_h1_aim');
  // ---- drinks
  async function order(keyOrNav, tag) {
    await page.waitForFunction(() => __golf.G.state === 'aim' && __golf.G.meter.phase === 0, null, { polling: 100 });
    await page.keyboard.press('KeyO'); await page.waitForFunction(() => __golf.G.drinksMenu, null, { polling: 100, timeout: 60000 });
    if (tag === 'menu') await snap(page, '05_drink_menu');
    if (typeof keyOrNav === 'string') await page.keyboard.press(keyOrNav);
    else { for (let i = 0; i < keyOrNav; i++) await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); }
    await page.waitForTimeout(100);
    return tag;
  }
  await order('Digit9', 'menu');            // Daisy's Special
  await page.waitForFunction(() => __golf.G.enc && __golf.G.enc.phase === 'mix', null, { polling: 100 });
  await page.waitForTimeout(100); await fast(page, false); await page.waitForTimeout(12000); await shot(page, '05_special_mix_a'); await page.waitForTimeout(6000); await shot(page, '05_special_mix_b'); await fast(page);
  await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200, timeout: 200000 });
  console.log('after special', await st(page), await page.evaluate(() => __golf.G.tab));
  await order('Digit0', 'x'); // Transfusion
  await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200, timeout: 200000 });
  console.log('after transfusion tab', await page.evaluate(() => __golf.G.tab));
  // cigar via keyboard nav: 13 downs
  await order(13, 'x');
  await page.waitForFunction(() => window.MIX && MIX.asking, null, { polling: 100, timeout: 120000 }).catch(e => console.log('no cigar ask'));
  await snap(page, '05_cigar_ask');
  await page.keyboard.press('KeyY');
  await page.waitForTimeout(100); await fast(page, false); await page.waitForTimeout(9000); await shot(page, '05_cigar_lit'); await fast(page);
  await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200, timeout: 200000 });
  console.log('tab after cigar', await page.evaluate(() => __golf.G.tab), 'perk', await page.evaluate(() => document.getElementById('perk').innerText));
  await snap(page, '05_after_drinks_aim');
  // ---- hole a putt -> Nova dance (shortcut: place ball on the green 7 yds from the pin)
  await page.evaluate(() => { const G = __golf.G; G.ball.set(H.pin[0] - 3, heightAt(H.pin[0] - 3, H.pin[1] - 6.5) + BALL_R, H.pin[1] - 6.5); G.club = PUTTER; G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); });
  let holed = false;
  for (let i = 0; i < 8 && !holed; i++) {
    const d = await page.evaluate(() => d2(__golf.G.ball, H.pinV)); console.log('putt', i, 'dist', d.toFixed(1));
    await swing(page, Math.min(1, Math.max(.06, d / 40 * 1.08)), 0);
    await page.waitForFunction(() => ['cart', 'chase', 'aim', 'wait', 'card'].includes(__golf.G.state) || (window.__pop && (__pop.POP.active||__pop.PD)), null, { polling: 100 });
    await page.waitForTimeout(300); const sx = await st(page); console.log(sx, await msg(page)); holed = await page.evaluate(() => __golf.G.holed);
    if (!holed) { await page.waitForFunction(() => __golf.G.state === 'aim' || __golf.G.state === 'chase', null, { polling: 200, timeout: 200000 }); if ((await st(page)).state === 'chase') { await page.keyboard.press('Space'); await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200 }); } }
  }
  if (holed) { await page.waitForTimeout(3000); await fast(page, false); await page.waitForTimeout(8000); await shot(page, '05_nova_dance_a'); await page.waitForTimeout(4000); await shot(page, '05_nova_dance_b'); await fast(page);
    await page.keyboard.press('Space'); await page.waitForTimeout(1500); console.log('after skip', await st(page)); await snap(page, '05_scorecard'); }
  console.log(s.logs.filter(l => !/GPU stall/.test(l)));
  await s.close();
})();
