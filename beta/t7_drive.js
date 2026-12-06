const { open, shot, st, fast, snap, startFromTitle } = require('./lib');
const msg = p => p.evaluate(() => document.getElementById('msg').innerText.replace(/\n/g, ' | '));
const dv = p => p.evaluate(() => ({ spd: document.getElementById('dSpeed').innerText, air: document.getElementById('dAir').innerText, jumps: document.getElementById('dJumps').innerText, boat: DRV.boat, fish: DRV.fish.phase, pos: [__golf.cart.pos.x | 0, __golf.cart.pos.y | 0, __golf.cart.pos.z | 0], v: +__golf.cart.v.toFixed(1) }));
(async () => {
  const s = await open({ port: 8127 }); const { page } = s;
  await page.goto('http://localhost:8127/'); await page.waitForFunction(() => window.__golf);
  await page.locator('#driveBtn').scrollIntoViewIfNeeded(); await page.locator('#driveBtn').click(); await fast(page);
  await page.waitForTimeout(1500); await snap(page, '07_drive_start');
  // real keys: drive straight down the ramps with boost
  await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft');
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(1500); console.log('t', i, JSON.stringify(await dv(page))); if (i === 3) await snap(page, '07_drive_boost'); }
  await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW');
  console.log('after ramps', await msg(page));
  // camera toggle
  await page.keyboard.press('KeyC'); await snap(page, '07_drive_seat_cam'); await page.keyboard.press('KeyC');
  // broken bridge: shortcut teleport next to bridge start, face along it. find spans
  const br = await page.evaluate(() => H.bridges.map(b => ({ cx: b.cx | 0, cz: b.cz | 0, ang: +b.ang.toFixed(2), u0: b.u0 | 0, u1: b.u1 | 0, yA: b.yA | 0 })));
  console.log('bridges', JSON.stringify(br));
  // jump the broken bridge: teleport to run-up start of span 0 facing +u
  for (const [idx, tag] of [[0, 'broken'], [2, 'viaduct']]) {
    const b = br[idx]; if (!b) continue;
    await page.evaluate(([i]) => { const sp = H.bridges[i], c = __golf.cart; const u = sp.u0 - 40; c.pos.set(sp.cx + Math.sin(sp.ang) * u, 0, sp.cz + Math.cos(sp.ang) * u); c.pos.y = heightAt(c.pos.x, c.pos.z) + 1; c.h = sp.ang; c.v = 0; c.vy = 0; }, [idx]);
    await page.waitForTimeout(500);
    await page.keyboard.down('KeyW'); await page.keyboard.down('ShiftLeft');
    for (let i = 0; i < 8; i++) { await page.waitForTimeout(1200); const d = await dv(page); console.log(tag, i, JSON.stringify(d)); if (d.air !== '–' && i > 2) { await snap(page, `07_${tag}_air`); break; } }
    await page.keyboard.up('ShiftLeft'); await page.keyboard.up('KeyW'); await page.waitForTimeout(3000); console.log(tag, 'landed', JSON.stringify(await dv(page)), await msg(page));
  }
  // ocean: teleport to beach then drive east
  await page.evaluate(() => { const c = __golf.cart; c.pos.set(150, 0, 100); c.pos.y = heightAt(150, 100) + 1; c.h = -Math.PI / 2; c.v = 0; });
  await page.keyboard.down('KeyW');
  for (let i = 0; i < 14; i++) { await page.waitForTimeout(1200); const d = await dv(page); if (i % 3 == 0) console.log('ocean', i, JSON.stringify(d)); if (d.boat) break; }
  await page.waitForTimeout(1500); await snap(page, '07_boat'); await page.keyboard.up('KeyW');
  console.log('boat?', JSON.stringify(await dv(page)), await msg(page));
  // fishing
  await page.waitForTimeout(3000); // slow down
  await page.keyboard.press('KeyF'); await page.waitForTimeout(500); await snap(page, '07_fish_cast');
  console.log('fish after F', JSON.stringify(await dv(page)), await msg(page));
  for (let i = 0; i < 40; i++) { await page.waitForTimeout(700); const d = await dv(page); if (d.fish === 'bite') { await snap(page, '07_fish_bite'); await page.keyboard.press('KeyF'); console.log('bite! reeling'); break; } }
  await page.keyboard.down('KeyF'); for (let i = 0; i < 25; i++) { await page.waitForTimeout(600); const d = await dv(page); if (d.fish === 'idle') break; if (i === 3) await snap(page, '07_fish_reel'); } await page.keyboard.up('KeyF');
  console.log('fish end', JSON.stringify(await dv(page)), await msg(page), await page.evaluate(() => document.getElementById('dFish').innerText));
  // Paul as passenger via HUD button
  await page.locator('#dPax').click(); await page.waitForTimeout(1500); await snap(page, '07_paul_pax'); console.log('pax btn', await page.locator('#dPax').innerText());
  // driver seat cam with Paul + drink order in drive
  await page.keyboard.press('KeyO'); await page.waitForTimeout(400); await snap(page, '07_drive_drink_menu'); await page.keyboard.press('Escape'); 
  console.log('state', await st(page), s.logs.filter(l => !/GPU stall/.test(l)));
  await s.close();
})();
