const { open, shot, st, fast, snap, swing } = require('./lib');
const msg = p => p.evaluate(() => document.getElementById('msg').innerText.replace(/\n/g, ' | '));
(async () => {
  const s = await open({ port: 8128 }); const { page } = s;
  await page.goto('http://localhost:8128/'); await page.waitForFunction(() => window.__golf);
  // coach on + damage on from title
  const clickT = async sel => { const e = page.locator(sel); await e.scrollIntoViewIfNeeded(); await e.click(); };
  await clickT('#popCoachBtn'); console.log('coach btn', await page.locator('#popCoachBtn').innerText());
  const dmgBtn = await page.locator('button:has-text("Damage")').first(); await dmgBtn.scrollIntoViewIfNeeded(); await dmgBtn.click(); console.log('dmg btn', await dmgBtn.innerText());
  await clickT('#rangeBtn'); await fast(page); await page.waitForTimeout(1500); await snap(page, '08_range_start');
  const clubs = ['Driver', '7 Iron', 'Pitching Wedge'];
  for (let i = 0; i < 5; i++) {
    if (i === 2) { await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); }
    await swing(page, i % 2 ? 0.7 : 0.97, i === 3 ? -0.2 : 0.0);
    await page.waitForFunction(() => ['rwait', 'cart', 'aim'].includes(__golf.G.state), null, { polling: 100, timeout: 120000 });
    console.log('range shot', i, await msg(page), '|', await page.evaluate(() => document.getElementById('rLast').innerText.replace(/\n/g, ' ')));
    if (i === 0 || i === 3) { await fast(page, false); await page.waitForTimeout(2500); await shot(page, `08_range_shot${i}`); await fast(page); }
    await page.waitForFunction(() => __golf.G.state === 'aim' && __golf.G.meter.phase === 0, null, { polling: 200, timeout: 120000 });
  }
  await snap(page, '08_range_hud');
  console.log(await page.evaluate(() => document.getElementById('rangeHud').innerText.replace(/\n/g, ' | ')));
  await page.keyboard.press('Escape'); await page.waitForTimeout(800); console.log('exit range', await st(page));
  // ---- damage mode on a real hole
  await clickT('.courseBtn[data-course=parkland]'); await clickT('#startBtn'); await fast(page);
  for (let i = 0; i < 10; i++) {
    const x = await st(page);
    if (x.state === 'aim' && x.meter === 0) await swing(page, 0.97, -0.24); 
    else if (x.state === 'chase') { await page.waitForFunction(() => __golf.G.enc.phase === 'splat', null, { polling: 100, timeout: 60000 }); await snap(page, '08_damage_splat'); await page.waitForFunction(() => __golf.G.enc.phase === 'hu_reach' && __golf.G.enc.handOut, null, { polling: 100, timeout: 90000 }).catch(() => {}); await snap(page, '08_damage_helpup'); await page.keyboard.press('Space'); await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200, timeout: 120000 }); await snap(page, '08_damage_after'); break; }
    await page.waitForTimeout(300);
  }
  console.log(s.logs.filter(l => !/GPU stall/.test(l)));
  await s.close();
})();
