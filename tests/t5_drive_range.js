const { launch, shot, waitState } = require('./lib');
(async () => {
  const out = {};
  { const { browser, page, log } = await launch();
    out.diffDefault = await page.evaluate(() => ({ G: G.diff, on: [...document.querySelectorAll('.diffBtn.on')].map(b => b.dataset.diff) }));
    await page.evaluate(() => document.querySelector('.paxBtn[data-pax=paul]').click());
    await page.evaluate(() => $('driveBtn').click());
    await waitState(page, 'drive');
    await page.keyboard.down('KeyW'); await page.waitForTimeout(4000);
    out.drive = await page.evaluate(() => ({ pax: G.pax, speed: cart.v, pos: [cart.pos.x, cart.pos.z], paulVisible: paul.visible, label: $('dPax').textContent }));
    await shot(page, '04_drive_paul');
    await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyO'); await page.waitForTimeout(500);
    out.drinks = await page.evaluate(() => ({ menu: G.drinksMenu, hidden: $('drinkMenu').classList.contains('hidden'), items: $('drinkList') ? $('drinkList').children.length : document.querySelectorAll('#drinkMenu button').length }));
    await shot(page, '04_drive_drinks');
    await page.evaluate(() => { const b = document.querySelector('#drinkMenu button'); b.click(); }); await page.waitForTimeout(2500);
    out.afterPick = await page.evaluate(() => ({ menu: G.drinksMenu, state: G.state, tab: G.tab }));
    await shot(page, '04_drive_drink_served');
    out.driveErrors = log.errors; await browser.close(); }
  { const { browser, page, log } = await launch();
    await page.evaluate(() => startRange()); await page.waitForTimeout(1500);
    out.rangePre = await page.evaluate(() => ({ state: G.state, range: G.range, diff: G.diff }));
    await page.evaluate(() => { G.club = 0; __golf.hit(0.9, 0); }); await page.waitForFunction(() => G.state === 'aim' && G.rng.shots.length > 0, null, { timeout: 120000 }).catch(() => {});
    out.range = await page.evaluate(() => ({ state: G.state, shots: G.rng.shots.length, longest: G.rng.longest }));
    await shot(page, '05_range');
    out.rangeErrors = log.errors; out.consoleErr = log.console.filter(c => c.startsWith('error')); await browser.close(); }
  console.log(JSON.stringify(out, null, 1));
})();
