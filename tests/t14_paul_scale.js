// Paul as Free Drive passenger: arm and hand scales are 1 (not swinging), cap stays on, seated. MODELS=404 -> stand-in.
const { launch, shot } = require('./lib');
(async () => {
  const stand = process.env.MODELS === '404', { browser, page, log } = await launch(stand ? { blockRe: /\/models\/paul\.glb(\.js)?$/ } : {});
  await page.evaluate(() => { setPax('paul'); startDrive(); }); await page.waitForFunction(() => G.state === 'drive');
  if (!stand) await page.waitForFunction(() => PAUL.glb, null, { timeout: 90000 }).catch(() => {});
  if (!stand) await page.waitForFunction(() => typeof CART_GLB === 'undefined' || CART_GLB.root, null, { timeout: 60000 }).catch(() => {});
  await page.keyboard.down('KeyW'); await page.waitForTimeout(3000);
  const s = [];
  for (let i = 0; i < 5; i++) { s.push(await page.evaluate(() => { const W = v => v.getWorldPosition(new V3()); let dev = 0, cap = null, hp = new V3(); if (PAUL.glb) { const B = PAUL.glb.bones; for (const sd of ['l', 'r']) for (const n of ['upperarm_', 'hand_']) if (B[n + sd]) dev = Math.max(dev, Math.abs(B[n + sd].scale.x - 1)); const m = PAUL.glb.root.getObjectByName('PaulCap'); hp = W(B.head); if (m) cap = { vis: m.visible, d: +new THREE.Box3().setFromObject(m).getCenter(new V3()).distanceTo(hp).toFixed(3) }; } else { paul.userData.arms.forEach(a => { dev = Math.max(dev, Math.abs(a.sh.scale.x - 1), Math.abs(a.hand.scale.x - 1)); }); const hd = paul.userData.head; hp = W(hd); const cr = hd.children.find(c => c.geometry && c.geometry.type === 'SphereGeometry' && Math.abs(c.position.y - .05) < .006 && c.geometry.parameters.thetaLength < 2); if (cr) cap = { vis: cr.visible, d: +W(cr).distanceTo(hp).toFixed(3) }; }
    const top = cart.group.localToWorld(new V3(0, typeof CARTSEAT !== 'undefined' ? CARTSEAT.top : .82, -.12)).y, pp = new V3(); (PAUL.glb && PAUL.glb.bones.pelvis ? PAUL.glb.bones.pelvis : paul.userData.pelvis).getWorldPosition(pp);
    return { glb: !!PAUL.glb, gripOn: paulGrip.on, dev: +dev.toFixed(4), cap, hipAboveSeat: +(pp.y - top).toFixed(3), inCart: paul.parent === cart.group }; })); await page.waitForTimeout(300); }
  await shot(page, `18_cap_pax_${stand ? 'standin' : 'glb'}`); await page.keyboard.up('KeyW');
  console.log(JSON.stringify({ stand, samples: s, errors: log.errors, consoleErr: log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)), frame: log.frame }));
  await browser.close();
})();
