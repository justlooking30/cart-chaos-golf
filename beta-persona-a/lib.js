const { chromium, devices } = require('playwright');
exports.open = async (name) => {
  const dev = { ...devices['iPhone 14'] }; delete dev.defaultBrowserType;
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ ...dev }); const page = await ctx.newPage(); page.setDefaultTimeout(300000);
  const logs = []; page.on('console', m => logs.push(m.type() + ': ' + m.text())); page.on('pageerror', e => logs.push('PAGEERR ' + e));
  await page.goto('http://localhost:8123/index.html');
  const shot = n => page.screenshot({ path: __dirname + '/shots/' + n + '.png' });
  const sleep = ms => page.waitForTimeout(ms);
  return { b, page, shot, sleep, logs };
};
