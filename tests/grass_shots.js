// Grass stills + frame time. node tests/grass_shots.js <label>   -> docs/shots/grass/<label>-<view>-<w>x<h>.png, and ms per frame on the tee view (median of 3 runs of 20 frames)
const { launch } = require('./lib'); const fs = require('fs'), path = require('path');
const LABEL = process.argv[2] || 'after', ONLY = process.argv[3] || '', VIEWS = process.env.VIEWS ? process.env.VIEWS.split(',') : null, NOTIME = !!process.env.NOTIME, OUT = process.env.OUT || path.resolve(__dirname, '..', 'docs', 'shots', 'grass');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [w, h, phone] of [[390, 844, true], [1280, 720, false]].filter(v => !ONLY || ONLY === v[0] + '')) {
    process.env.VW = w; process.env.VH = h;
    const { browser, page, log } = await launch(phone ? { device: 'iphone' } : {});
    await page.evaluate(() => { clock.getDelta = function () { return 1 / 60; }; window.requestAnimationFrame = () => 0; });
    const look = async (name, course, hole, place) => {
      if (VIEWS && !VIEWS.includes(name)) return;
      await page.evaluate(([course, hole]) => { G.course = course; G.len = 'full9'; G.quick = false; G.hole = hole; G.scores = []; startHole(); $('title').classList.add('hidden'); for (let i = 0; i < 40; i++) frameStep(); }, [course, hole]);
      if (place) await page.evaluate(place);
      await page.evaluate(() => { scatterGrass(cam.pos); for (let i = 0; i < 12; i++) frameStep(); renderer.render(scene, camera); });
      await page.screenshot({ path: path.join(OUT, `${LABEL}-${name}-${w}x${h}.png`) });
    };
    const aimAt = (px, py, pz, tx, ty, tz) => `(()=>{ G.state='idle'; cam.pos.set(${px},${py}+heightAt(${px},${pz}),${pz}); const dx=${tx}-${px}, dz=${tz}-${pz}; cam.yaw=Math.atan2(-dx,-dz); cam.pitch=Math.atan2(${ty}+heightAt(${tx},${tz})-cam.pos.y, Math.hypot(dx,dz)); cam.roll=0; })()`;
    const F = s => new Function('return ' + s);
    await look('tee', 'parkland', 0, null);
    const info = await page.evaluate(() => ({ lowq: LOWQ, dpr: renderer.getPixelRatio(), fw: H.fairway.slice(0, 3), green: H.green }));
    console.log(JSON.stringify(info));
    const runs = []; for (let k = 0; k < (NOTIME ? 0 : 3); k++) runs.push(await page.evaluate(() => { for (let i = 0; i < 5; i++) frameStep(); const gl = renderer.getContext(), t0 = performance.now(); for (let i = 0; i < 20; i++) frameStep(); gl.finish(); return (performance.now() - t0) / 20; }));
    const ms = (runs.sort((x, y) => x - y)[1]); console.log(`${LABEL} ${w}x${h} tee ms/frame ${(ms || 0).toFixed(2)}`);
    await look('mid', 'parkland', 0, F(`(()=>{ const f=H.fairway[Math.min(1,H.fairway.length-1)], g=H.green; const x=f[0]*.6, z=f[1]*.6; G.state='idle'; cam.pos.set(x, heightAt(x,z)+1.8, z); const dx=g[0]-x, dz=g[1]-z; cam.yaw=Math.atan2(-dx,-dz); cam.pitch=-.12; cam.roll=0; })()`));
    await look('green', 'parkland', 0, F(`(()=>{ const g=H.green, d=Math.hypot(g[0],g[1]), ux=g[0]/d, uz=g[1]/d; const x=g[0]-ux*(g[2]+7), z=g[1]-uz*(g[2]+7); G.state='idle'; cam.pos.set(x, heightAt(x,z)+1.5, z); cam.yaw=Math.atan2(-ux,-uz); cam.pitch=-.17; cam.roll=0; })()`));
    await look('rough', 'parkland', 0, F(`(()=>{ const f=H.fairway[0]; const x=f[0]*.5+H.fw+10, z=f[1]*.5; G.state='idle'; cam.pos.set(x, heightAt(x,z)+.9, z); cam.yaw=Math.atan2(-(f[0]-x),-(f[1]-z))+.5; cam.pitch=-.3; cam.roll=0; })()`));
    await look('cliffside', 'coast', 3, null);
    console.log(log.errors.length ? 'ERRORS ' + log.errors.join('\n') : 'no errors');
    await browser.close();
  }
})();
