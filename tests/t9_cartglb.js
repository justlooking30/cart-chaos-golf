// Cart GLB + seating + jump/turn checks. CART=glb|proc (proc = models/cart.glb.js routed to 404), CHARS=glb|standin (character GLBs 404 or not).
const { launch, shot } = require('./lib'); const fs = require('fs'), path = require('path');
(async () => {
  const cartMode = process.env.CART || 'glb', chars = process.env.CHARS || 'glb';
  const parts = []; if (cartMode === 'proc') parts.push('cart'); if (chars === 'standin') parts.push('daisy', 'paul');
  const tag = `cart-${cartMode}_chars-${chars}`;
  const { browser, page, log } = await launch(parts.length ? { blockRe: new RegExp('/models/(' + parts.join('|') + ')\\.glb(\\.js)?$') } : {});
  const out = { tag }, J = v => JSON.parse(JSON.stringify(v));
  const save = async name => { const d = await page.evaluate(() => { const { renderer, scene } = __golf; const c = new THREE.PerspectiveCamera(35, renderer.domElement.width / renderer.domElement.height, .1, 200); const g = cart.group; const o = g.localToWorld(new V3(2.6, 1.15, -.1)), t = g.localToWorld(new V3(0, .95, -.1)); c.position.copy(o); c.lookAt(t); renderer.render(scene, c); return renderer.domElement.toDataURL('image/png'); });
    fs.writeFileSync(path.join(__dirname, 'shots', `11_${tag}_${name}.png`), Buffer.from(d.split(',')[1], 'base64')); };
  const saveAt = async (name, from, to) => { const d = await page.evaluate(([f, t]) => { const { renderer, scene } = __golf; const c = new THREE.PerspectiveCamera(40, renderer.domElement.width / renderer.domElement.height, .1, 200); const g = cart.group; c.position.copy(g.localToWorld(new V3(...f))); c.lookAt(g.localToWorld(new V3(...t))); renderer.render(scene, c); return renderer.domElement.toDataURL('image/png'); }, [from, to]);
    fs.writeFileSync(path.join(__dirname, 'shots', `11_${tag}_${name}.png`), Buffer.from(d.split(',')[1], 'base64')); };
  const seatSample = who => page.evaluate(w => { const fig = w === 'paul' ? paul : cart.girl, cfg = w === 'paul' ? PAUL : DAISY, u = fig.userData; const top = cart.group.localToWorld(new V3(0, CARTSEAT.top, -.12)).y; const p = new V3(); (cfg.glb && cfg.glb.bones.pelvis ? cfg.glb.bones.pelvis : u.pelvis).getWorldPosition(p); return { glb: !!cfg.glb, inCart: fig.parent === cart.group, hip: +(p.y - top).toFixed(3) }; }, who);
  const series = async (who, n = 5, gap = 300) => { const a = []; for (let i = 0; i < n; i++) { a.push(await seatSample(who)); await page.waitForTimeout(gap); } const h = a.map(s => s.hip); return { glb: a[0].glb, inCart: a.every(s => s.inCart), min: Math.min(...h), max: Math.max(...h) }; };
  if (chars === 'glb') await page.waitForFunction(() => DAISY.glb, null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => { startDrive(); }); await page.waitForFunction(() => G.state === 'drive');
  if (cartMode === 'glb') await page.waitForFunction(() => CART_GLB.root, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2500);
  // 1. cart model, wheels, tyre contact
  out.cart = await page.evaluate(() => {
    const useGlb = !!CART_GLB.root; const ws = useGlb ? CART_GLB.wheels : cart.wheels; cart.group.updateMatrixWorld(true);
    const info = ws.map(w => { const b = new THREE.Box3().setFromObject(w), c = b.getCenter(new V3()); return { vis: w.visible && (useGlb ? w.visible : cart.wheels.includes(w)), bottom: +b.min.y.toFixed(3), terrain: +heightAt(c.x, c.z).toFixed(3), dy: +(b.min.y - heightAt(c.x, c.z)).toFixed(3), size: +(b.max.y - b.min.y).toFixed(2) }; });
    return { glbLoaded: useGlb, procVisible: cart.proc.filter(o => o.visible).length, wheels: info, pitch: DRV.pitch, roll: DRV.roll, y: cart.pos.y };
  });
  await save('parked');
  const rot0 = await page.evaluate(() => (CART_GLB.root ? CART_GLB.wheels : cart.wheels).map(w => w.rotation.x));
  await page.keyboard.down('KeyW'); await page.waitForTimeout(3000);
  out.cart.spin = await page.evaluate(r0 => ({ v: cart.v, dRot: (CART_GLB.root ? CART_GLB.wheels : cart.wheels).map((w, i) => +(w.rotation.x - r0[i]).toFixed(2)), vis: (CART_GLB.root ? CART_GLB.wheels : cart.wheels).map(w => w.visible) }), rot0);
  await save('driving');
  // 2. seating while driving (Daisy), then jump / hard landing and sharp turn
  out.seatDriveDaisy = await series('daisy', 4);
  // sharp turn at speed
  await page.evaluate(() => { cart.v = 22; });
  await page.keyboard.down('KeyA'); const turn = []; for (let i = 0; i < 8; i++) { turn.push(await page.evaluate(() => ({ roll: DRV.roll, pitch: DRV.pitch, v: cart.v, tr: cart.turnRate || 0, air: DRV.air }))); await page.waitForTimeout(200); }
  await page.keyboard.up('KeyA'); await page.keyboard.up('KeyW'); await page.waitForTimeout(3500);
  const after = await page.evaluate(() => ({ roll: DRV.roll, pitch: DRV.pitch, v: cart.v, finite: [cart.pos.x, cart.pos.y, cart.pos.z, DRV.roll, DRV.pitch].every(Number.isFinite) }));
  out.turn = { maxRoll: +Math.max(...turn.map(t => Math.abs(t.roll))).toFixed(3), maxTurnRate: +Math.max(...turn.map(t => Math.abs(t.tr))).toFixed(2), after };
  await save('turn');
  // hard landing: drop the cart from 7 m
  const j0 = await page.evaluate(() => { const j = DRV.jumps; cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 7; cart.vy = -6; DRV.air = .05; return { j, y: cart.pos.y }; });
  await page.waitForFunction(j => DRV.jumps > j && DRV.air === 0, j0.j, { timeout: 30000 }).catch(() => {});
  const land = await page.evaluate(() => ({ jumps: DRV.jumps, air: DRV.air, bump: DRV.bump, roll: DRV.roll, pitch: DRV.pitch, y: cart.pos.y, ground: heightAt(cart.pos.x, cart.pos.z) }));
  await page.waitForTimeout(3000);
  const rec = await page.evaluate(() => ({ roll: DRV.roll, pitch: DRV.pitch, air: DRV.air, y: cart.pos.y, ground: heightAt(cart.pos.x, cart.pos.z), finite: [cart.pos.x, cart.pos.y, cart.pos.z, DRV.roll, DRV.pitch].every(Number.isFinite) }));
  out.land = { jumpsAdded: land.jumps - j0.j, landed: land.air === 0, land, recovered: rec };
  // can it still drive after landing
  await page.keyboard.down('KeyW'); await page.waitForTimeout(2000); out.afterLandSpeed = await page.evaluate(() => cart.v); await page.keyboard.up('KeyW');
  // 3. drink mixing: seating + props
  await page.waitForTimeout(2500);
  await page.evaluate(() => { const d = DRINKS.find(d => d.mix && d.mix.garnish) || DRINKS.find(d => d.mix); openDrinks(); chooseDrink(d); });
  await page.waitForFunction(() => MIX.active, null, { timeout: 20000 }).catch(() => {}); await page.waitForTimeout(1500);
  await save('mixing_side'); await saveAt('mixing_rear', [-2.4, 1.7, -2.6], [0, 1.0, -.7]); await saveAt('mixing_over', [1.8, 1.9, -1.6], [0, 1.0, -.7]);
  out.mixDaisy = await series('daisy', 6, 400); out.mixActive = await page.evaluate(() => !!MIX.active);
  await page.waitForFunction(() => !MIX.active, null, { timeout: 90000 }).catch(() => {});
  // 4. Paul as passenger
  await page.evaluate(() => setPax('paul')); if (chars === 'glb') await page.waitForFunction(() => PAUL.glb, null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(3000); out.seatPaul = await series('paul', 4); await save('paul');
  // 5. golf encounter, Daisy seated in the cart
  await page.reload(); await page.waitForFunction(() => window.__golf);
  if (chars === 'glb') await page.waitForFunction(() => DAISY.glb, null, { timeout: 60000 }).catch(() => {});
  if (cartMode === 'glb') await page.waitForFunction(() => CART_GLB.root, null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => { G.pax = 'daisy'; startGame(); }); await page.waitForFunction(() => G.state === 'aim');
  await page.evaluate(() => startEncounter('good', 'Nice shot!'));
  await page.waitForFunction(() => G.enc && G.enc.phase !== 'arrive', null, { timeout: 90000 }).catch(() => {});
  out.seatEncounter = await series('daisy', 4); await save('encounter');
  out.errors = log.errors; out.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c));
  console.log(JSON.stringify(out)); await browser.close();
})();
