const { open } = require('./lib'); (async () => {
  const { b, page, shot, sleep, logs } = await open();
  await sleep(4000);
  await page.locator('#driveBtn').tap(); await sleep(4000); await shot('40_drive_start');
  const r = await page.evaluate(() => { const b = document.getElementById('joyZone').getBoundingClientRect(); return [b.x + 80, b.y + b.height - 80]; });
  await page.touchscreen.tap(r[0], r[1]);
  // hold joystick forward by dragging via pointer events
  await page.evaluate(([x, y]) => { const z = document.getElementById('joyZone'); const mk = (t, dy) => z.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: y + dy, bubbles: true })); mk('pointerdown', 0); mk('pointermove', -50); }, r);
  await sleep(8000); await shot('41_drive_moving'); await sleep(8000); await shot('42_drive_later');
  await page.evaluate(() => document.getElementById('dMenu').click()); await sleep(3000); await shot('43_after_menu');
  await page.evaluate(() => { document.querySelector('#title .panel').scrollTop = 1000; }); await sleep(500); await shot('44_settings_area');
  console.log(logs.filter(l => !/GL Driver/.test(l)).slice(-8).join('\n')); await b.close();
})();
