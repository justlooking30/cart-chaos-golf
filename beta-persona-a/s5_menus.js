const { open } = require('./lib2'); const land = process.argv[2] === 'L';
(async () => {
  const { b, page, shot, sleep, logs, tap, stick, center } = await open(land);
  await sleep(4000); await shot('00_title');
  await page.locator('.courseBtn[data-course=coast]').tap();
  await page.locator('#driveBtn').tap(); await sleep(4000); await shot('01_drive_start');
  await stick(0, -50); await sleep(6000); await shot('02_driving');
  await tap('tSprint'); await sleep(3000); await shot('03_boost');
  await sleep(8000); await shot('04_later_toast?');
  console.log('more', await center('dMore')); await tap('dMore'); await sleep(1500); await shot('05_more_open');
  await tap('dMore'); await sleep(800);
  console.log('goals', await center('chBtnGoals')); await tap('chBtnGoals'); await sleep(2500); await shot('06_goals_panel');
  await page.evaluate(() => { const c = document.getElementById('chClose'); if (c) c.click(); }); await sleep(1500); await shot('07_goals_closed');
  console.log('drink', await center('drinkBtn')); await tap('drinkBtn'); await sleep(2000); await shot('08_drink_menu');
  await page.evaluate(() => { const bs = [...document.querySelectorAll('#drinkList button')]; bs[0].click(); }); await sleep(6000); await shot('09_drink_ordering');
  await sleep(8000); await shot('10_after_drink');
  // boat: teleport into the sea (shortcut)
  await page.evaluate(() => { cart.pos.z = 40; cart.pos.x = coastX(cart.pos.z) - 12; }); await sleep(6000); await shot('11_boat');
  await stick(0, -50); await sleep(6000); await shot('12_boat_moving');
  console.log('fish', await center('tFish')); await tap('tFish'); await sleep(4000); await shot('13_fishing_coach');
  await sleep(10000); await shot('14_fishing_later');
  await page.evaluate(() => { document.getElementById('dMore').click(); const m = document.getElementById('dMenu'); if (m) m.click(); }); await sleep(3000); await shot('15_menu_to_title');
  await page.evaluate(() => document.getElementById('ttBtn').click()); await sleep(2000); await shot('16_tt_picker');
  console.log(logs.filter(l => !/GL Driver/.test(l)).slice(-8).join('\n')); await b.close();
})();
