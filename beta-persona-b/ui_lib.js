const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
module.exports.run = async (kind, name, fn) => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  let ctx;
  if (kind === 'phone') {
    const d = { ...devices['iPhone 14 landscape'] };
    delete d.defaultBrowserType;
    d.viewport = { width: 844, height: 390 };
    d.screen = { width: 844, height: 390 };
    ctx = await b.newContext(d);
  } else ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const p = await ctx.newPage();
  p.setDefaultTimeout(300000);
  const errs = [];
  p.on('pageerror', e => errs.push(String(e)));
  await p.goto(URL);
  await p.waitForTimeout(3000);
  const shot = n => p.screenshot({ path: path.join(__dirname, 'shots', 'ui_' + name + '_' + n + '.png') });
  try { await fn(p, shot, kind); } catch (e) { console.log('ERR', e.message); }
  console.log('errs', errs.slice(0, 3));
  await b.close();
};
