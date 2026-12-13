// Grass look checks: no JS errors, blade counts per tier within budget, no tall blades on greens/tees, soft (not hard) edges round the green.  node tests/grass_look.js
const { launch, reloadKeepStorage } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  for (const [name, w, h, phone, q] of [['phone (Low tier)', 390, 844, true, null], ['desktop (High)', 1280, 720, false, 'high'], ['desktop forced Low', 1280, 720, false, 'low']]) {
    process.env.VW = w; process.env.VH = h;
    const { browser, page, log } = await launch(phone ? { device: 'iphone' } : {});
    if (q) { await page.evaluate(q => localStorage.setItem('ccg-quality', q), q); await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf); }
    await page.evaluate(() => { G.course = 'parkland'; G.len = 'full9'; G.quick = false; G.hole = 0; G.scores = []; startHole(); $('title').classList.add('hidden'); });
    const r = await page.evaluate(() => {
      const g = H.green; G.state = 'idle'; cam.pos.set(g[0], heightAt(g[0], g[1]) + 2, g[1] - 4); scatterGrass(cam.pos);
      const tally = { all: 0, green: 0, tee: 0, tallGreen: 0, tallTee: 0, rough: 0 };
      for (const L of [GL_FAR, GL_NEAR]) { const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
        for (let i = 0; i < L.count; i++) { L.mesh.getMatrixAt(i, m); m.decompose(p, q, sc); if (sc.y < 1e-4) continue; tally.all++;
          const s = surfAt(p.x, p.z), tall = sc.y * 1.3 > .05; // 1.3 = the tallest stem in the blade mesh
          if (s === 'green') { tally.green++; if (tall) tally.tallGreen++; } else if (s === 'tee') { tally.tee++; if (sc.y * 1.3 > .1) tally.tallTee++; } else if (s === 'rough') tally.rough++; } }
      // the green's surround in the colour texture: a collar 1-2 yd wide must read as its own shade, different from both the green and the fringe
      const T = H.texData, col = r => { let c = [0, 0, 0], n = 0; for (let a = 0; a < 6.28; a += .1) { const k = (Math.floor((g[1] + Math.sin(a) * r - H.b.minZ) * T.s) * T.w + Math.floor((g[0] + Math.cos(a) * r - H.b.minX) * T.s)) * 4; if (T.data[k] + T.data[k + 1] + T.data[k + 2] > 380) continue; /* (sand) */ c[0] += T.data[k]; c[1] += T.data[k + 1]; c[2] += T.data[k + 2]; n++; } return c.map(v => v / n); };
      const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]), cg = col(g[2] - 1), cc = col(g[2] + 1), cf = col(g[2] + 2.6);
      const worst = Math.min(dist(cg, cc), dist(cc, cf));
      return { lowq: LOWQ, tally, worst, far: GL_FAR.count, near: GL_NEAR.count };
    });
    console.log(name, JSON.stringify(r), log.errors.length ? log.errors : '');
    ok(log.errors.length === 0, name + ': no JS errors');
    const budget = r.lowq ? 8000 : 32000;
    ok(!q || (q === 'low') === r.lowq, name + ': tier is what was asked for (LOWQ=' + r.lowq + ')');
    ok(r.far + r.near <= budget, `${name}: ${r.far + r.near} grass slots within the ${budget} budget`);
    ok(r.tally.all <= r.far + r.near, name + ': live blade clumps never exceed the slots');
    ok(r.tally.tallGreen === 0 && r.tally.tallTee === 0, name + ': greens and tees have no tall blades');
    ok(r.worst >= 20, `${name}: the collar is its own shade, distinct from the green and the fringe (smallest colour gap ${r.worst.toFixed(0)})`);
    await browser.close();
  }
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
