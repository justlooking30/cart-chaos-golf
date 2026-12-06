// Side-view renders of the seated figures (custom camera, canvas dataURL): drive (Daisy), mixing (Daisy), Paul passenger. TAG, MODELS=404.
const { launch } = require('./lib'); const fs = require('fs'), path = require('path');
(async () => {
  const stand = process.env.MODELS === '404', tag = (process.env.TAG || 'x') + (stand ? '_standin' : '_glb');
  const { browser, page, log } = await launch(stand ? { block404: true } : {});
  const save = async name => { const d = await page.evaluate(() => { const { renderer, scene } = __golf; const c = new THREE.PerspectiveCamera(35, renderer.domElement.width / renderer.domElement.height, .1, 200); const g = cart.group; const o = g.localToWorld(new V3(2.6, 1.15, -.1)), t = g.localToWorld(new V3(0, .95, -.1)); c.position.copy(o); c.lookAt(t); renderer.render(scene, c); return renderer.domElement.toDataURL('image/png'); });
    fs.writeFileSync(path.join(__dirname, 'shots', `10_${tag}_${name}.png`), Buffer.from(d.split(',')[1], 'base64')); };
  if (!stand) await page.waitForFunction(() => DAISY.glb, null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => { G.pax = 'daisy'; startDrive(); }); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2500); await save('daisy_seated');
  await page.evaluate(() => { const d = DRINKS.find(d => d.mix && d.mix.garnish) || DRINKS.find(d => d.mix); openDrinks(); chooseDrink(d); });
  await page.waitForFunction(() => MIX.active, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(1500); await save('daisy_mixing');
  await page.waitForFunction(() => !MIX.active, null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => setPax('paul')); if (!stand) await page.waitForFunction(() => PAUL.glb, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2500); await save('paul_seated');
  console.log(JSON.stringify({ tag, errors: log.errors })); await browser.close();
})();
