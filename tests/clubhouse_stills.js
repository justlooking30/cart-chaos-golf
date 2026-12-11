// Stills of the clubhouse (#183) into docs/shots/clubhouse/ : the title (desktop and phone), the hole 1 tee, looking back from the fairway, a close-up, and the phone in low quality.
//   node tests/clubhouse_stills.js        (software GL: slow, about a minute per still)
const { launch, reloadKeepStorage } = require('./lib'); const path = require('path'), fs = require('fs');
const OUT = path.resolve(__dirname, '..', 'docs', 'shots', 'clubhouse'); fs.mkdirSync(OUT, { recursive: true });
const CAMS = { fairway: [4, 6.5, 22, -2, 4, -31], closeup: [-5, 2.6, -10, -2, 3.2, -31], veranda: [8, 2.6, -17, -4, 2.4, -26] }; // px, py, pz (world), then the look-at point
const one = async (name, vw, vh, how, low) => {
  process.env.VW = vw; process.env.VH = vh; const { browser, page, log } = await launch();
  if (low) { await page.evaluate(() => localStorage.setItem('ccg-quality', 'low')); await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf); }
  await page.waitForTimeout(2500);
  if (how === 'tee') { await page.evaluate(() => { try { localStorage.setItem('ccg-guided', 'done'); } catch (e) {} document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(2500); }
  else if (CAMS[how]) await page.evaluate(c => { document.getElementById('title').style.display = 'none'; clubTitleCam = () => { const [px, py, pz, tx, ty, tz] = c; cam.pos.set(px, py, pz); cam.yaw = yawTo(tx - px, tz - pz); cam.pitch = Math.atan2(ty - py, Math.hypot(tx - px, tz - pz)); cam.roll = 0; return true; }; }, CAMS[how]), await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(OUT, name + '.png') }); console.log(name, JSON.stringify(await page.evaluate(() => ({ lowq: LOWQ, tris: Math.round(CLUB.tris) })))); await browser.close();
};
(async () => {
  await one('title-desktop', 1280, 720, 'title'); await one('title-phone', 390, 844, 'title');
  await one('hole1-tee', 960, 540, 'tee'); await one('from-the-fairway', 960, 540, 'fairway'); await one('close-up', 960, 540, 'closeup'); await one('veranda', 960, 540, 'veranda');
  await one('phone-lowq-title', 390, 844, 'title', true);
})();
