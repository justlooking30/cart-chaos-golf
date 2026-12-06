// Cap through Paul's turn (GLB): skinned-vertex centre of PaulCap in the head bone's local frame must stay put. Vs Paul, one good shot of mine, then Paul's turn.
const { launch, shot } = require('./lib');
(async () => {
  const { browser, page, log } = await launch();
  await page.evaluate(() => document.querySelector('.partnerBtn[data-partner=paul]').click()); await page.evaluate(() => $('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
  await page.waitForFunction(() => PAUL.glb, null, { timeout: 120000 }).catch(() => {});
  await page.evaluate(() => { window.__cap = []; window.__shots = 0; setInterval(() => { if (!PAUL.glb || !(PAUL.phase === 'cam' || PAUL.phase === 'swing' || PAUL.phase === 'fly' || PAUL.phase === 'after')) return; const grp = PAUL.glb.root.getObjectByName('PaulCap'); let m = null; if (grp) grp.traverse(o => { if (o.isSkinnedMesh && !m) m = o; }); if (!m) { __cap.push({ missing: true, grp: !!grp }); return; } const n = m.geometry.attributes.position.count, v = new V3(), c = new V3(), step = Math.max(1, Math.floor(n / 60)); let k = 0; for (let i = 0; i < n; i += step) { m.boneTransform(i, v); v.applyMatrix4(m.matrixWorld); c.add(v); k++; } c.multiplyScalar(1 / k); const head = PAUL.glb.bones.head, hm = new THREE.Matrix4().copy(head.matrixWorld).invert(); const loc = c.clone().applyMatrix4(hm); __cap.push({ ph: PAUL.phase, sw: +PAUL.swingT.toFixed(2), dist: +c.distanceTo(head.getWorldPosition(new V3())).toFixed(3), loc: [+loc.x.toFixed(3), +loc.y.toFixed(3), +loc.z.toFixed(3)], vis: m.visible }); }, 30); });
  await page.evaluate(() => { const c = CLUBS[G.club], d = d2(G.ball, H.pinV); G.aimYaw = smartAim(); hit(Math.min(1, d / c.carry), 0); });
  await page.waitForFunction(() => PAUL.phase === 'after', null, { timeout: 400000 }).catch(() => {});
  await page.waitForTimeout(500); await shot(page, '19_cap_after_swing');
  const cap = await page.evaluate(() => __cap), ok = cap.filter(c => !c.missing), miss = cap.filter(c => c.missing).length;
  const rng = a => [Math.min(...a), Math.max(...a)];
  console.log(JSON.stringify({ samples: ok.length, missing: miss, byPhase: [...new Set(ok.map(c => c.ph))].map(p => ({ ph: p, n: ok.filter(c => c.ph === p).length })), dist: rng(ok.map(c => c.dist)), locX: rng(ok.map(c => c.loc[0])), locY: rng(ok.map(c => c.loc[1])), locZ: rng(ok.map(c => c.loc[2])), allVisible: ok.every(c => c.vis), errors: log.errors, frame: log.frame }));
  await browser.close();
})();
