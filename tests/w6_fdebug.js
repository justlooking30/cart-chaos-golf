const { launch } = require('./lib');
(async () => { const { browser, page } = await launch({ device: 'desktop' });
 await page.evaluate(() => startDrive()); await page.waitForFunction(() => G.state === 'drive');
 await page.evaluate(() => { let best = null; for (let x = -400; x <= 400; x += 20) for (let z = -400; z <= 400; z += 20) { const lv = waterLevelAt(x, z); if (lv === null) continue; const h = heightAt(x, z); if (h < lv - 1.2 && (!best || h < best.h)) best = { x, z, lv, h }; } cart.pos.set(best.x, best.lv + 1.5, best.z); cart.v = 0; cart.vy = -3; DRV.air = .05; });
 await page.waitForFunction(() => DRV.boat); await page.evaluate(() => { fishTutMark(); FT.seen = true; cart.v = 0; fishPress(); });
 const t0 = Date.now(); let last = '';
 for (let i = 0; i < 400; i++) { const s = await page.evaluate(() => { const F = DRV.fish; if (F.phase === 'bite') { fishPress(); } if (F.phase === 'reel') keys.KeyF = F.ten < .7; else keys.KeyF = false; return `${F.phase} ten=${(F.ten||0).toFixed(2)} dist=${(F.dist||0).toFixed(1)} slack=${(F.slack||0).toFixed(1)} key=${keys.KeyF} p=${F.fish&&F.fish.power}`; }); if (s.split(' ')[0] !== last || i % 8 === 0) console.log(((Date.now() - t0) / 1000).toFixed(1), s); last = s.split(' ')[0]; if (last === 'idle' && i > 10) break; await page.waitForTimeout(120); }
 await browser.close(); })();
