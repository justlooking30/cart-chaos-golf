// #81: HUD fixes (Paul's turn hides the club box, Paul's "behind you" bubble, drinks only when stopped on phones, fishing corner). node tests/hud81.js
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const ov = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
(async () => {
  for (const [name, w, h, kind] of [['iPhone 390x844', 390, 844, 'iphone'], ['SE 375x667', 375, 667, 'iphone'], ['iPad 1024x1366', 1024, 1366, 'ipad'], ['desktop 1280x800', 1280, 800, null]]) {
    const { browser, page, log } = await launch(kind === 'iphone' ? { device: 'iphone' } : kind === 'ipad' ? { deviceName: 'iPad Pro 11' } : {});
    await page.setViewportSize({ width: w, height: h });
    // 1. Paul's turn hides your club / to-pin box
    await page.evaluate(() => { setPartner('paul'); startGame(); }); await page.waitForFunction(() => __golf.G.state === 'aim');
    const disp = () => page.evaluate(() => getComputedStyle(document.getElementById('tr')).display);
    ok(await disp() !== 'none', name + ': club box shown on your turn');
    await page.evaluate(() => { paulBegin(); }); await page.waitForTimeout(300);
    ok(await disp() === 'none', name + ': club box hidden during Paul\'s turn');
    // 2. "(behind you!)" bubble
    const bub = await page.evaluate(() => { project = () => ({ x: 0, y: 0, behind: true }); paul.visible = true; PAUL.pb.until = performance.now() / 1000 + 30; PAUL.pb.text = 'Hey!';
      const r = {}; cart.group.visible = true; return new Promise(res => setTimeout(() => { r.cartVisible = document.getElementById('pbubble').classList.contains('hidden'); cart.group.visible = false;
        setTimeout(() => { const b = document.getElementById('pbubble'); r.shown = !b.classList.contains('hidden'); r.top = parseFloat(b.style.top); r.vh = innerHeight; res(r); }, 200); }, 200)); });
    ok(bub.cartVisible, name + ': Paul\'s behind-you bubble hidden while Daisy\'s cart is on screen');
    ok(bub.shown && bub.top <= 200 && bub.top < bub.vh - 200, name + ': otherwise pinned near the top (' + bub.top + ')');
    ok(log.errors.length === 0, name + ': no page errors ' + log.errors.join('|'));
    await browser.close();
  }
  // 3. drinks only when stopped, phones
  { const { browser, page, log } = await launch({ device: 'iphone' });
    await page.evaluate(() => startDrive()); await page.waitForTimeout(1500);
    const r = await page.evaluate(() => { cart.v = 10; DRV.air = 0; openDrinks(); const moving = !!G.drinksMenu; cart.v = 0; DRV.air = 0; DRV.boat = false; openDrinks(); return { moving, stopped: !!G.drinksMenu }; });
    ok(!r.moving, 'phone: drinks menu does not open while the cart is moving');
    ok(r.stopped, 'phone: drinks menu opens when stopped');
    ok(log.errors.length === 0, 'phone drinks: no page errors'); await browser.close(); }
  // 4. fishing corner: the coach, fishing HUD, speedo and controls do not overlap
  for (const [name, w, h, kind] of [['iPhone 390x844', 390, 844, 'iphone'], ['SE 375x667', 375, 667, 'iphone'], ['iPad 1024x1366', 1024, 1366, 'ipad']]) {
    const { browser, page, log } = await launch(kind === 'iphone' ? { device: 'iphone' } : { deviceName: 'iPad Pro 11' });
    await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => startDrive()); await page.waitForTimeout(1500);
    await page.evaluate(() => { fishCoachInit(); fishCoachTick = () => {}; fishCoachHide = () => {}; FT.el.classList.remove('hidden'); document.body.classList.add('boat', 'fishing', 'fcOn'); document.getElementById('fishHud').classList.remove('hidden'); document.getElementById('tFish').classList.remove('hidden'); });
    await page.waitForTimeout(600);
    const R = await page.evaluate(() => { const q = s => { const e = document.querySelector(s); const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; };
      return { coach: q('#fishCoach'), fish: q('#fishHud'), drink: q('#drinkBtn'), bar: q('#hcBar'), speed: q('#dSpeed'), joy: q('#joyBase'), tFish: q('#tFish'), boost: q('#tSprint'), help: getComputedStyle(document.getElementById('fishHelp')).display }; });
    ok(!['fish', 'drink', 'bar', 'speed', 'joy', 'tFish', 'boost'].some(k => ov(R.coach, R[k])), name + ': fishing coach overlaps nothing');
    ok(!['drink', 'bar', 'speed'].some(k => ov(R.fish, R[k])), name + ': fishing HUD clear of the speedo and top buttons ' + JSON.stringify([R.fish, R.speed, R.drink, R.bar].map(r => [r.left, r.top, r.right, r.bottom].map(Math.round))));
    ok(R.help === 'none', name + ': HUD hint line hidden while the coach is up');
    ok(log.errors.length === 0, name + ': no page errors ' + log.errors.join('|'));
    await browser.close(); }
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
