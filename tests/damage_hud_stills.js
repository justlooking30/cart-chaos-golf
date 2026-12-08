// Damage meter stills (#114): node tests/damage_hud_stills.js <prefix>   (GAME_ROOT=<tree> to shoot another checkout) -> docs/damage-hud/<prefix>-<device>-<state>.jpg
const { chromium } = require('playwright'); const path = require('path');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..'), OUT = path.resolve(__dirname, '..', 'docs/damage-hud'), prefix = process.argv[2] || 'after';
const DEV = { phone: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, landscape: { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }, desktop: { viewport: { width: 1280, height: 720 } } };
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [dn, opt] of Object.entries(DEV)) {
    const page = await (await browser.newContext({ ...opt, deviceScaleFactor: 1 })).newPage(); page.setDefaultTimeout(120000);
    await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
    await page.addInitScript(() => { try { localStorage.setItem('ccg-swing-tut', '1'); localStorage.setItem('ccg-damage', '1'); localStorage.setItem('ccg-adult-crash', '1'); } catch (e) {} });
    await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
    const hurt = () => page.evaluate(() => { DMG.on = true; DMG.cart = 55; DMG.who.daisy.lvl = 40; DMG.who.player.lvl = 25; DMG.hudAt = performance.now(); DMG.lastTot = 0; });
    await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim'); await hurt(); await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `${prefix}-${dn}-golf-open.jpg`), type: 'jpeg', quality: 80 });
    await page.waitForTimeout(4200); await page.evaluate(() => { DMG.cart = 55; DMG.who.daisy.lvl = 40; DMG.who.player.lvl = 25; DMG.lastTot = 120; }); await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `${prefix}-${dn}-golf-rest.jpg`), type: 'jpeg', quality: 80 });
    await page.evaluate(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await hurt(); await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW'); await hurt(); await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, `${prefix}-${dn}-drive-open.jpg`), type: 'jpeg', quality: 80 });
    await page.context().close();
  }
  await browser.close();
})();
