const { open, shot, st, fast, snap, waitState } = require('./lib');
const land = process.argv[2] === 'land', tag = land ? 'L' : 'P', port = land ? 8130 : 8129;
const msg = p => p.evaluate(() => document.getElementById('msg').innerText.replace(/\n/g, ' | '));
(async () => {
  const s = await open({ mobile: true, landscape: land, port }); const { page } = s;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y, id = 1) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id }] });
  const drag = async (x1, y1, x2, y2, ms = 700) => { await touch('touchStart', x1, y1); for (let i = 1; i <= 10; i++) { await touch('touchMove', x1 + (x2 - x1) * i / 10, y1 + (y2 - y1) * i / 10); await page.waitForTimeout(ms / 10); } return async () => touch('touchEnd'); };
  const tap = async sel => { const e = page.locator(sel); await e.scrollIntoViewIfNeeded(); await e.tap(); };
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf);
  console.log('vp', await page.evaluate(() => [innerWidth, innerHeight, matchMedia('(pointer: coarse)').matches]));
  await page.waitForTimeout(3000); await shot(page, `09${tag}_title`);
  await page.evaluate(() => document.querySelector('#title .panel').scrollTo(0, 400)); await page.waitForTimeout(300); await shot(page, `09${tag}_title_mid`);
  await tap('#startBtn'); await fast(page); await page.waitForTimeout(800); await snap(page, `09${tag}_aim`);
  console.log('touch layer', await page.evaluate(() => [...document.querySelectorAll('.tbtn')].filter(b => b.offsetParent).map(b => b.id + ':' + JSON.stringify(b.getBoundingClientRect().toJSON ? (({x,y,width,height}) => [x|0,y|0,width|0,height|0])(b.getBoundingClientRect()) : 0))));
  // drag to aim, tap CLUB, tap swing x3
  const e1 = await drag(200, 300, 260, 300, 400); await e1();
  await tap('#tClub'); await page.waitForTimeout(200); console.log('club', await page.evaluate(() => document.getElementById('clubName').innerText));
  await tap('#tClub'); await tap('#tClub'); await tap('#tClub'); await tap('#tClub'); await tap('#tClub'); await tap('#tClub'); // wrap back to driver (8 clubs)
  const sw = async (power, acc) => {
    await page.locator('#tSwing').tap();
    await page.waitForFunction(p => __golf.G.meter.phase === 1 && __golf.G.meter.v >= p, power, { polling: 'raf' }); await page.locator('#tSwing').tap();
    await page.waitForFunction(a => __golf.G.meter.phase === 2 && __golf.G.meter.v <= a, acc, { polling: 'raf' }).catch(() => {}); await page.locator('#tSwing').tap();
  };
  await page.waitForTimeout(300); await sw(0.95, -0.24);
  await page.waitForFunction(() => ['chase', 'cart', 'aim'].includes(__golf.G.state), null, { polling: 100, timeout: 120000 });
  console.log('after shot', await st(page), await msg(page));
  if ((await st(page)).state === 'cart') { await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200 }); await sw(0.97, -0.24); await page.waitForFunction(() => ['chase', 'cart', 'aim'].includes(__golf.G.state), null, { polling: 100, timeout: 120000 }); }
  if ((await st(page)).state === 'chase') {
    await page.waitForFunction(() => __golf.G.enc.phase === 'hunt' || __golf.G.enc.phase === 'warn', null, { polling: 100 }); await snap(page, `09${tag}_chase_hud`);
    console.log('touch layer chase', await page.evaluate(() => [...document.querySelectorAll('.tbtn,#joyZone')].filter(b => b.offsetParent).map(b => b.id + ':' + (({x,y,width,height}) => [x|0,y|0,width|0,height|0])(b.getBoundingClientRect()))));
    const w = await page.evaluate(() => [innerWidth, innerHeight]);
    const end = await drag(80, w[1] - 100, 80, w[1] - 170, 800); await snap(page, `09${tag}_joystick_drag`); await end();
    await page.waitForFunction(() => __golf.G.enc.phase === 'hu_reach' && __golf.G.enc.handOut, null, { polling: 100, timeout: 150000 }).catch(() => {}); await snap(page, `09${tag}_helpup`);
    await page.waitForFunction(() => __golf.G.enc.phase === 'hu_ride', null, { polling: 100, timeout: 90000 }).catch(() => {}); 
    await page.touchscreen.tap(200, 200);
    await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200, timeout: 150000 });
  }
  console.log('back aim', await st(page));
  // drink menu
  await page.locator('#drinkBtn').tap(); await page.waitForTimeout(600); await snap(page, `09${tag}_drinkbtn_menu`);
  const dm = await page.evaluate(() => { const l = document.getElementById('drinkList'); return [l.scrollHeight, l.clientHeight, document.querySelector('#drinkMenu .panel').scrollHeight, document.querySelector('#drinkMenu .panel').clientHeight, innerHeight]; }); console.log('drink menu dims', dm);
  await page.locator('#drinkList button').nth(1).tap(); await page.waitForTimeout(100);
  await fast(page, false); await page.waitForTimeout(12000); await shot(page, `09${tag}_mix`); await fast(page);
  await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200, timeout: 200000 });
  console.log(s.logs.filter(l => !/GPU stall/.test(l)));
  // free drive via reload
  await page.reload(); await page.waitForFunction(() => window.__golf); await tap('#driveBtn'); await fast(page); await page.waitForTimeout(1200); await snap(page, `09${tag}_drive_start`);
  const sz = await page.evaluate(() => [innerWidth, innerHeight]);
  const end2 = await drag(70, sz[1] - 90, 70, sz[1] - 150, 1500); await snap(page, `09${tag}_drive_joy`); console.log('drive v', await page.evaluate(() => __golf.cart.v)); await end2();
  await page.locator('#tFish').tap().catch(() => {}); await page.locator('#tSprint').tap().catch(() => {});
  console.log('drive layer', await page.evaluate(() => [...document.querySelectorAll('.tbtn,#joyZone,#driveHud .dBtns button')].filter(b => b.offsetParent).map(b => b.id + ':' + (({x,y,width,height}) => [x|0,y|0,width|0,height|0])(b.getBoundingClientRect()))));
  await page.locator('#dMenu').tap();
  await page.waitForTimeout(500); await tap('#rangeBtn'); await fast(page); await page.waitForTimeout(1200); await snap(page, `09${tag}_range`);
  console.log(s.logs.filter(l => !/GPU stall/.test(l)));
  await s.close();
})();
