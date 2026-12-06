const { open, shot, st, fast, snap } = require('./lib');
const msg = p => p.evaluate(() => document.getElementById('msg').innerText.replace(/\n/g, ' | '));
const dv = p => p.evaluate(() => ({ spd: document.getElementById('dSpeed').innerText, boat: DRV.boat, fish: DRV.fish.phase, pos: [__golf.cart.pos.x | 0, __golf.cart.pos.y | 0, __golf.cart.pos.z | 0], v: +__golf.cart.v.toFixed(1), h: +__golf.cart.h.toFixed(2) }));
(async () => {
  const s = await open({ port: 8132 }); const { page } = s;
  await page.goto('http://localhost:8132/'); await page.waitForFunction(() => window.__golf);
  const pax = page.locator('.paxBtn[data-pax=paul]'); await pax.scrollIntoViewIfNeeded(); await pax.click();
  await page.locator('#driveBtn').scrollIntoViewIfNeeded(); await page.locator('#driveBtn').click(); await fast(page);
  await page.waitForTimeout(1500);
  // face the sea (+x) from the beach side: heading with cartFwd().x>0
  await page.evaluate(() => { const c = __golf.cart; c.pos.set(150, 0, 100); c.pos.y = heightAt(150, 100) + 1; c.h = Math.PI / 2; c.v = 0; });
  console.log('fwd', await page.evaluate(() => { const f = cartFwd(); return [f.x, f.z]; }));
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 25; i++) { await page.waitForTimeout(1000); const d = await dv(page); if (i % 4 == 0) console.log('ocean', i, JSON.stringify(d), await msg(page)); if (d.boat) break; }
  await page.keyboard.up('KeyW'); await page.waitForTimeout(500); await snap(page, '07_boat_enter');
  await page.keyboard.down('KeyW'); await page.waitForTimeout(3000); await snap(page, '07_boat_cruise'); await page.keyboard.up('KeyW'); await page.waitForTimeout(4000);
  console.log('boat?', JSON.stringify(await dv(page)), await msg(page));
  await page.keyboard.press('KeyF'); await page.waitForTimeout(600); await snap(page, '07_fish_cast'); console.log('fish after F', JSON.stringify(await dv(page)), await msg(page));
  let bit = false;
  for (let i = 0; i < 80; i++) { await page.waitForTimeout(500); const d = await dv(page); if (d.fish === 'bite') { bit = true; await snap(page, '07_fish_bite'); await page.keyboard.press('KeyF'); break; } }
  console.log('bite?', bit);
  if (bit) { await page.keyboard.down('KeyF'); for (let i = 0; i < 40; i++) { await page.waitForTimeout(500); const d = await dv(page); if (i === 4) await snap(page, '07_fish_reel'); if (d.fish === 'idle') break; } await page.keyboard.up('KeyF'); }
  console.log('fish end', JSON.stringify(await dv(page)), await msg(page), await page.evaluate(() => document.getElementById('dFish').innerText));
  await snap(page, '07_fish_result');
  // roll out up the beach: turn around
  await page.evaluate(() => { __golf.cart.h = -Math.PI / 2; });
  await page.keyboard.down('KeyW'); for (let i = 0; i < 20; i++) { await page.waitForTimeout(800); if (!(await dv(page)).boat) break; } await page.keyboard.up('KeyW');
  console.log('rolled out', JSON.stringify(await dv(page)), await msg(page)); await snap(page, '07_roll_out');
  await page.keyboard.press('KeyC'); await page.waitForTimeout(500); await snap(page, '07_seat_cam_paul'); 
  console.log(s.logs.filter(l => !/GPU stall/.test(l)));
  await s.close();
})();
