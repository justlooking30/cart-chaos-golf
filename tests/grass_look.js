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
      // the green's edge in the colour texture must blend: no two neighbouring texels may differ by more than a limit across the fringe
      const T = H.texData; const steps = []; for (let a = 0; a < 6.28; a += .1) for (let d = g[2] - 1; d < g[2] + 6; d += .25) { const px = x => Math.floor((x - H.b.minX) * T.s), pz = z => Math.floor((z - H.b.minZ) * T.s);
        const at = (r) => { const k = (pz(g[1] + Math.sin(a) * r) * T.w + px(g[0] + Math.cos(a) * r)) * 4; return [T.data[k], T.data[k + 1], T.data[k + 2]]; }, A = at(d), B = at(d + .25); if (A[0] + A[1] + A[2] > 380 || B[0] + B[1] + B[2] > 380) continue; /* sand is not turf: bunkers are meant to be crisp */ steps.push(Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2])); }
      steps.sort((a, b) => a - b); const worst = steps[Math.floor(steps.length * .97)]; // (the 97th percentile: a stray bunker lip or cart-path edge at the green is allowed, a hard ring is not)
      return { lowq: LOWQ, tally, worst, far: GL_FAR.count, near: GL_NEAR.count };
    });
    console.log(name, JSON.stringify(r), log.errors.length ? log.errors : '');
    ok(log.errors.length === 0, name + ': no JS errors');
    const budget = r.lowq ? 8000 : 32000;
    ok(!q || (q === 'low') === r.lowq, name + ': tier is what was asked for (LOWQ=' + r.lowq + ')');
    ok(r.far + r.near <= budget, `${name}: ${r.far + r.near} grass slots within the ${budget} budget`);
    ok(r.tally.all <= r.far + r.near, name + ': live blade clumps never exceed the slots');
    ok(r.tally.tallGreen === 0 && r.tally.tallTee === 0, name + ': greens and tees have no tall blades');
    ok(r.worst < 60, `${name}: the fringe blends softly into the green (97th-percentile texel step ${r.worst})`);
    await browser.close();
  }
  console.log(fails ? fails + ' FAILED' : 'all passed'); process.exit(fails ? 1 : 0);
})();
