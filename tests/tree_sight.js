// Taller trees must not hide the ball, the flag or the tee on the default tee-shot camera: for every hole of both courses, a ray from the aim camera to the ball and to the top of the flag
// must not touch any trunk or leaf card (the real instanced meshes, ray-cast), at 390x844 and 844x390 (the camera sits behind the ball whatever the screen, but each size is loaded for real).
//   node tests/tree_sight.js
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  for (const [vw, vh] of [[390, 844], [844, 390]]) {
    process.env.VW = vw; process.env.VH = vh;
    const { browser, page, log } = await launch();
    for (const course of ['coast', 'parkland']) {
      const rows = await page.evaluate(course => {
        const out = []; let removed = 0;
        for (let h = 0; h < 9; h++) {
          G.course = course; G.len = 'full9'; G.quick = false; G.diff = 'easy'; G.hole = h; G.scores = []; startHole();
          const ball = new THREE.Vector3(0, heightAt(0, 0) + BALL_R, 0), cam = aimCamFor(ball, yawTo((H.aim || H.fairway[0])[0], (H.aim || H.fairway[0])[1])).pos, flag = new THREE.Vector3(H.pin[0], heightAt(H.pin[0], H.pin[1]) + 3.5, H.pin[1]);
          const meshes = []; holeGroup.traverse(o => { if (o.isInstancedMesh) meshes.push(o); }); const ray = new THREE.Raycaster(), res = { hole: h + 1, blocked: [], trees: trees.filter(t => !t.solid).length };
          for (const [name, to] of [['ball', ball], ['flag', flag]]) { const d = to.clone().sub(cam); ray.set(cam, d.clone().normalize()); ray.far = d.length() - .3; const hits = ray.intersectObjects(meshes, false); if (hits.length) res.blocked.push(name + ' at ' + hits[0].distance.toFixed(0) + ' m'); }
          out.push(res);
        }
        return out;
      }, course);
      for (const r of rows) ok(r.blocked.length === 0, `${vw}x${vh} ${course} hole ${r.hole}: nothing between the camera and the ball or the flag (${r.trees} trees)${r.blocked.length ? ' blocked: ' + r.blocked.join(', ') : ''}`);
    }
    ok(log.errors.length === 0, `${vw}x${vh}: no JS errors ${log.errors.slice(0, 2).join(' | ')}`);
    await browser.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
