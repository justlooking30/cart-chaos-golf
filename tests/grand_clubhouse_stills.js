// Stills of the grand clubhouse (#198): day and dusk, phone and desktop, plus a few close-ups. Usage: node tests/grand_clubhouse_stills.js [outdir] [only-name-substring]
// The title screen frames the clubhouse in the gap beside the menu (clubTitleCam); the close-ups move the camera by hand. "Dusk" sets the sky and light the way the island's sunset does (js/island.js).
const { launch } = require('./lib'); const path = require('path'), fs = require('fs');
const OUT = path.resolve(process.argv[2] || path.join(__dirname, 'shots', 'grand')); fs.mkdirSync(OUT, { recursive: true }); const ONLY = process.argv[3] || '';
const CAMS = { front: ['l', -16, 40, 8, 0, 6, 6], portico: ['l', -5, 24, 2.6, 0, 6, 4.5], court: ['l', 10, 30, 6.5, -2, 10, 2], tower: ['l', 14, 34, 9, 0, 4, 13], side: ['l', 30, 16, 5, 2, 6, 5], sea: ['l', 3, 12, 2.2, 3, 60, 1.2] };
const dusk = () => { // the island's sunset look: low warm sun, apricot sky, dim hemisphere light
  const L = n => new THREE.Color(n); SUN_DIR.set(-.55, .2, -.76).normalize(); skyU.sunDir.value.copy(SUN_DIR);
  skyU.zenith.value.copy(L(0x3b4a8a)); skyU.mid.value.copy(L(0xd97a6c)); skyU.horizon.value.copy(L(0xffb070)); skyU.ground.value.copy(L(0x6a5a60)); skyU.sunCol.value.copy(L(0xffa860));
  hemi.color.setHex(0x8a90c8); hemi.groundColor.setHex(0x8a6a50); hemi.intensity = .5; sun.color.setHex(0xff9a58); sun.intensity = 2.2; scene.fog.color.copy(L(0xe39a78)); };
const one = async (name, vw, vh, how, dk) => {
  if (ONLY && !name.includes(ONLY)) return;
  process.env.VW = vw; process.env.VH = vh; const { browser, page, log } = await launch();
  await page.waitForFunction(() => typeof CLUB !== 'undefined' && CLUB.glb, null, { timeout: 240000 }); await page.waitForTimeout(1500);
  if (CAMS[how]) await page.evaluate(c => { document.getElementById('title').style.display = 'none'; clubTitleCam = () => { const [k, a, b, h, tx0, tz0, th] = c; const p = clubLocal(a, b), py = CLUB.pad + h;
    const t = clubLocal(tx0, tz0), ty = CLUB.pad + th; cam.pos.set(p.x, py, p.z); cam.yaw = yawTo(t.x - p.x, t.z - p.z); cam.pitch = Math.atan2(ty - py, Math.hypot(t.x - p.x, t.z - p.z)); cam.roll = 0; return true; }; }, CAMS[how]);
  if (dk) await page.evaluate(dusk);
  await page.waitForTimeout(2500); await page.screenshot({ path: path.join(OUT, name + '.png') });
  console.log(name, JSON.stringify(await page.evaluate(() => ({ lowq: LOWQ, tris: Math.round(CLUB.tris), lod: CLUB.lod })))); if (log.errors.length) console.log('ERRORS', log.errors); await browser.close();
};
(async () => {
  for (const dk of [false, true]) { const t = dk ? 'dusk' : 'day';
    await one('title-phone-' + t, 390, 844, 'title', dk); await one('title-desktop-' + t, 1280, 720, 'title', dk);
    for (const k of Object.keys(CAMS)) await one('close-' + k + '-' + t, 960, 540, k, dk); }
})();
