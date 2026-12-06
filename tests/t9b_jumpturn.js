// Jump / hard landing / sharp turn recovery on a flat spot. CART=glb|proc (proc routes models/cart.glb.js to 404). DMG=1 turns damage mode on.
const { launch } = require('./lib');
(async () => {
  const proc = process.env.CART === 'proc', dmg = process.env.DMG === '1';
  const { browser, page, log } = await launch({ blockRe: new RegExp('/models/(' + (proc ? 'cart|' : '') + 'daisy|paul)\\.glb(\\.js)?$') });
  const out = { cart: process.env.CART || 'glb', dmg };
  await page.evaluate(d => { DMG.on = d; startDrive(); }, dmg); await page.waitForFunction(() => G.state === 'drive');
  if (!proc) await page.waitForFunction(() => typeof CART_GLB === 'undefined' || CART_GLB.root, null, { timeout: 60000 }).catch(() => {});
  out.cartGlb = await page.evaluate(() => typeof CART_GLB !== 'undefined' && !!CART_GLB.root);
  out.spot = await page.evaluate(() => { let best = null; for (let x = -60; x <= 60; x += 6) for (let z = -20; z <= 90; z += 6) { if (surfAt(x, z) === 'water' || surfAt(x, z) === 'ob') continue; let s = 0; for (const h of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { cart.pos.set(x, heightAt(x, z), z); cart.h = h; const g = cartGround(x, z); s = Math.max(s, Math.abs(g.pitch) + Math.abs(g.roll)); } if (!best || s < best.s) best = { x, z, s }; } window.__spot = best; return best; });
  const reset = async () => { await page.keyboard.up('KeyW'); await page.keyboard.up('KeyA'); await page.keyboard.up('KeyD'); await page.evaluate(() => { const s = __spot; cart.pos.set(s.x, heightAt(s.x, s.z), s.z); cart.h = 0; cart.v = 0; cart.vy = 0; DRV.air = 0; DRV.pitch = 0; DRV.roll = 0; }); await page.waitForTimeout(1200); };
  const err = () => page.evaluate(() => { const g = cartGround(cart.pos.x, cart.pos.z); return { dRoll: +Math.abs(DRV.roll - g.roll).toFixed(3), dPitch: +Math.abs(DRV.pitch - g.pitch).toFixed(3), roll: +DRV.roll.toFixed(3), pitch: +DRV.pitch.toFixed(3), air: DRV.air, finite: [cart.pos.x, cart.pos.y, cart.pos.z, DRV.roll, DRV.pitch].every(Number.isFinite), v: +cart.v.toFixed(1) }; });
  const drives = async () => { await page.keyboard.down('KeyW'); await page.waitForTimeout(1800); const v = await page.evaluate(() => cart.v); await page.keyboard.up('KeyW'); return v > 2; };
  out.turns = {};
  for (const [name, key] of [['left', 'KeyA'], ['right', 'KeyD']]) {
    await reset(); await page.evaluate(() => { cart.v = 18; }); await page.keyboard.down('KeyW'); await page.keyboard.down(key);
    const rs = []; for (let i = 0; i < 6; i++) { rs.push(await page.evaluate(() => ({ roll: DRV.roll, tr: cart.turnRate || 0 }))); await page.waitForTimeout(250); }
    await page.keyboard.up(key); await page.keyboard.up('KeyW'); await page.waitForTimeout(3000);
    const e = await err(); out.turns[name] = { maxLean: +Math.max(...rs.map(r => Math.abs(r.roll))).toFixed(3), maxTurnRate: +Math.max(...rs.map(r => Math.abs(r.tr))).toFixed(2), recovered: e.dRoll < .08 && e.dPitch < .08 && e.air === 0 && e.finite, ...e };
    await reset(); out.turns[name].drivesAfter = await drives();
  }
  await reset(); const j = await page.evaluate(() => { const o = { jumps: DRV.jumps, dmgCart: typeof DMG !== 'undefined' ? DMG.cart : 0 }; cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 6; cart.vy = -8; DRV.air = .05; return o; });
  await page.waitForFunction(j0 => DRV.jumps > j0 && DRV.air === 0, j.jumps, { timeout: 40000 }).catch(() => {});
  const L = await page.evaluate(() => ({ jumps: DRV.jumps, air: DRV.air, bump: DRV.bump, dmgCart: typeof DMG !== 'undefined' ? DMG.cart : 0 })); await page.waitForTimeout(2500);
  const e2 = await err(); out.landing = { landed: L.air === 0, jumpsAdded: L.jumps - j.jumps, bump: L.bump, dmgCartDelta: L.dmgCart - j.dmgCart, recovered: e2.dRoll < .08 && e2.dPitch < .08 && e2.air === 0 && e2.finite, ...e2 };
  await reset(); out.landing.drivesAfter = await drives();
  out.errors = log.errors; out.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c));
  console.log(JSON.stringify(out)); await browser.close();
})();
