// still.js <out.jpg> <w> <h> '<js returning {pos,look,fov}>' ['<setup js>']
const { open } = require('./lib'); const fs = require('fs'), path = require('path');
(async () => {
  const [out, w, h, camJs, setup] = process.argv.slice(2);
  const s = await open(8300 + Math.floor(Math.random() * 500), { w: +w, h: +h }); const { page } = s;
  await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'page_helpers.js'), 'utf8') });
  await page.evaluate(() => { startGame(); G.hole = 1; startHole(); __hideHud(true); });
  if (setup) await page.evaluate(setup);
  await page.evaluate(c => { window.__camFn = new Function('t', 'return (' + c + ')'); }, camJs);
  for (let i = 0; i < 3; i++) await page.evaluate(() => __step(1 / 30));
  const d = await page.evaluate(() => { __step(1 / 30); return renderer.domElement.toDataURL('image/jpeg', .93); });
  fs.writeFileSync(out, Buffer.from(d.split(',')[1], 'base64')); console.log(s.logs); await s.close();
})();
