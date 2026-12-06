const { chromium, devices } = require('playwright');
exports.open = async (landscape) => {
  const dev = { ...devices[landscape ? 'iPhone 14 landscape' : 'iPhone 14'] }; delete dev.defaultBrowserType;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...dev }); const page = await ctx.newPage(); page.setDefaultTimeout(300000);
  const logs = []; page.on('console', m => logs.push(m.type() + ': ' + m.text())); page.on('pageerror', e => logs.push('PAGEERR ' + e));
  await page.goto('http://localhost:8124/index.html');
  const sleep = ms => page.waitForTimeout(ms);
  const pre = landscape ? 'L' : 'P';
  const shot = n => page.screenshot({ path: __dirname + '/shots/b_' + pre + '_' + n + '.png' });
  const center = id => page.evaluate(id => { const b = document.getElementById(id).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2, !b.width]; }, id);
  const tap = async id => { const r = await center(id); await page.touchscreen.tap(r[0], r[1]); };
  const stick = (dx, dy) => page.evaluate(([dx, dy]) => { const z = document.getElementById('joyZone'); const b = z.getBoundingClientRect(); const x = b.x + 90, y = b.y + b.height - 90; const mk = (t, ox, oy) => z.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x + ox, clientY: y + oy, bubbles: true })); mk('pointerdown', 0, 0); mk('pointermove', dx, dy); }, [dx, dy]);
  return { b, page, shot, sleep, logs, tap, center, stick };
};
