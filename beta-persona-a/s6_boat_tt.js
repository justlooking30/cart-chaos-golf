const { open } = require('./lib2');
(async () => {
  const { b, page, shot, sleep, logs, tap, stick, center } = await open(false);
  await sleep(4000); await page.locator('.courseBtn[data-course=coast]').tap();
  await page.locator('#driveBtn').tap(); await sleep(3000);
  await page.evaluate(() => { cart.pos.z = 60; cart.pos.x = coastX(cart.pos.z) - 10; cart.v = 0; }); await sleep(7000); await shot('20_sea');
  console.log(await page.evaluate(() => [DRV.boat, DRV.boatK]));
  await stick(0, -40); await sleep(5000); await shot('21_boat_moving');
  console.log('fish btn', await center('tFish')); await tap('tFish'); await sleep(5000); await shot('22_fish_cast'); await sleep(12000); await shot('23_fish_wait');
  await page.evaluate(() => { document.getElementById('dMore').click(); }); await sleep(800); await page.evaluate(() => document.getElementById('dMenu').click()); await sleep(3500); await shot('24_title_again');
  await page.evaluate(() => document.getElementById('ttBtn').click()); await sleep(2000); await shot('25_tt_picker');
  await page.evaluate(() => { const b = document.querySelector('#ttSheet button.go, #ttSheet .ttRow, #ttSheet [data-track]'); if (b) b.click(); }); await sleep(9000); await shot('26_tt_start'); await sleep(9000); await shot('27_tt_running');
  await stick(0, -50); await sleep(8000); await shot('28_tt_driving');
  console.log(logs.filter(l => !/GL Driver/.test(l)).slice(-5).join('\n')); await b.close();
})();
