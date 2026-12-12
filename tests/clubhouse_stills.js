// Stills of the clubhouse (#183) into docs/shots/clubhouse/ : the title (desktop, phone, phone in low quality), the hole 1 tee, looking back from the fairway, the front and veranda close-ups,
// the patio, the view from the patio out over the sea, and the sign.   node tests/clubhouse_stills.js   (software GL: slow)
const { launch, reloadKeepStorage } = require('./lib'); const path = require('path'), fs = require('fs');
const OUT = path.resolve(__dirname, '..', 'docs', 'shots', 'clubhouse'); fs.mkdirSync(OUT, { recursive: true });
// cameras: ['w', x, height, z (world), target lx, lz (local), target height] looks at a point of the building from a world spot; ['l', lx, lz, height, target lx, lz, target height] works in the building's own frame (lx right, lz in front, yards)
const CAMS = { 'from-the-fairway': ['w', 6, 7, 14, 0, 6, 3.5], 'front-close-up': ['l', -4, 15, 2.4, 0, 4.6, 1.8], 'veranda-and-door': ['l', 3, 10.5, 1.9, -1, 4.6, 1.7], 'patio': ['l', 14, 22, 3.4, -2, 12, 0.8],
  'from-the-patio-to-the-sea': ['l', 2, 11.5, 1.8, 2, 60, 1.0], 'sign': ['l', -9, 14, 2.4, -15.3, 6.6, 2.3], 'side-and-flag': ['l', 26, 12, 4.5, 4, 8, 3.5] };
const one = async (name, vw, vh, how, low) => {
  process.env.VW = vw; process.env.VH = vh; const { browser, page, log } = await launch();
  if (low) { await page.evaluate(() => localStorage.setItem('ccg-quality', 'low')); await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf); }
  await page.waitForFunction(() => typeof CLUB !== 'undefined' && CLUB.glb, null, { timeout: 240000 }); await page.waitForTimeout(1500);
  if (how === 'tee') { await page.evaluate(() => { try { localStorage.setItem('ccg-guided', 'done'); } catch (e) {} document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(2500); }
  else if (CAMS[how]) { await page.evaluate(c => { document.getElementById('title').style.display = 'none'; clubTitleCam = () => { const [k, a, b, h, tx0, tz0, th] = c; let p, py;
    if (k === 'w') { p = { x: a, z: h }; py = heightAt(p.x, p.z) + b; } else { p = clubLocal(a, b); py = CLUB.pad + h; }
    const t = clubLocal(tx0, tz0), ty = CLUB.pad + th + (k === 'w' ? 2 : 0); cam.pos.set(p.x, py, p.z); cam.yaw = yawTo(t.x - p.x, t.z - p.z); cam.pitch = Math.atan2(ty - py, Math.hypot(t.x - p.x, t.z - p.z)); cam.roll = 0; return true; }; }, CAMS[how]); await page.waitForTimeout(2500); }
  await page.screenshot({ path: path.join(OUT, name + '.png') }); console.log(name, JSON.stringify(await page.evaluate(() => ({ lowq: LOWQ, tris: Math.round(CLUB.tris) })))); await browser.close();
};
(async () => {
  await one('title-desktop', 1280, 720, 'title'); await one('title-phone', 390, 844, 'title'); await one('phone-lowq-title', 390, 844, 'title', true);
  await one('hole1-tee', 960, 540, 'tee');
  for (const k of Object.keys(CAMS)) await one(k, 960, 540, k);
})();
