const { open, shot, st, fast, snap, waitState, swing, walkTo } = require('./lib');
const msg = p => p.evaluate(() => document.getElementById('msg').innerText.replace(/\n/g, ' | '));
async function toChase(page) { // keep hitting until a chase starts
  for (let i = 0; i < 12; i++) {
    const s = await st(page); if (s.state === 'chase') return true;
    if (s.state === 'aim') await swing(page, 0.95, -0.24);
    await page.waitForFunction(() => ['aim', 'chase', 'card'].includes(__golf.G.state), null, { polling: 200, timeout: 200000 });
    if ((await st(page)).state === 'cart') await page.waitForFunction(() => __golf.G.state !== 'cart' && __golf.G.state !== 'walk', null, { polling: 200 });
  }
}
(async () => {
  const s = await open(); const { page } = s;
  await page.goto('http://localhost:8123/'); await page.waitForFunction(() => window.__golf);
  await page.locator('#startBtn').scrollIntoViewIfNeeded(); await page.locator('#startBtn').click(); await fast(page);
  console.log('chase1', await toChase(page), await msg(page));
  await page.waitForFunction(() => __golf.G.enc.phase === 'hunt', null, { polling: 100 });
  // where is Daisy relative to the view?
  console.log(await page.evaluate(() => { const c = __golf.cart.pos, p = __golf.player; const f = fwdOf(p.yaw), r = rightOf(p.yaw); const dx = c.x - p.pos.x, dz = c.z - p.pos.z; return { dist: Math.hypot(dx, dz).toFixed(1), fwd: (f.x * dx + f.z * dz).toFixed(1), right: (r.x * dx + r.z * dz).toFixed(1) }; }));
  await snap(page, '04_hunt_start');
  // nearest tree -> hide
  const tree = await page.evaluate(() => { const p = __golf.player.pos; let b = null, bd = 1e9; for (const t of trees) { const d = Math.hypot(t.x - p.x, t.z - p.z); if (d < bd) { bd = d; b = { x: t.x, z: t.z, tr: t.tr, d }; } } return b; });
  console.log('nearest tree', tree);
  // stand on the far side of tree from the cart
  const hidePos = await page.evaluate(t => { const c = __golf.cart.pos; const dx = t.x - c.x, dz = t.z - c.z, L = Math.hypot(dx, dz); return { x: t.x + dx / L * (t.tr + 1.2), z: t.z + dz / L * (t.tr + 1.2) }; }, tree);
  await walkTo(page, hidePos.x, hidePos.z, { sprint: true, tol: 1.0, max: 20000 });
  await snap(page, '04_hiding');
  await page.waitForFunction(() => __golf.G.state !== 'chase' || __golf.G.enc.phase !== 'hunt', null, { polling: 200, timeout: 60000 }).catch(() => {});
  console.log('after hide attempt', await st(page), await msg(page), await page.evaluate(() => __golf.G.enc && __golf.G.enc.hide));
  await snap(page, '04_hide_result');
  await page.waitForFunction(() => __golf.G.state === 'aim' || __golf.G.state === 'chase', null, { polling: 200, timeout: 100000 });
  if ((await st(page)).state === 'chase') { // she got me: let the helpup skip
    await page.keyboard.press('Space'); await page.waitForFunction(() => __golf.G.state === 'aim', null, { polling: 200 });
  }
  // ---- steal
  console.log('chase2', await toChase(page), await msg(page));
  await page.waitForFunction(() => __golf.G.enc.phase === 'hunt', null, { polling: 100 });
  let stole = false;
  for (let i = 0; i < 200 && !stole; i++) {
    const r = await page.evaluate(() => { const c = __golf.cart.pos, p = __golf.player; return { dx: c.x - p.pos.x, dz: c.z - p.pos.z, ph: __golf.G.enc && __golf.G.enc.phase, prompt: !document.getElementById('stealPrompt').classList.contains('hidden') }; });
    if (r.ph !== 'hunt') break;
    await walkTo(page, (await page.evaluate(() => __golf.cart.pos.x)), (await page.evaluate(() => __golf.cart.pos.z)), { tol: 2, max: 600 });
    if ((await page.evaluate(() => !document.getElementById('stealPrompt').classList.contains('hidden')))) { await snap(page, '04_steal_prompt'); await page.keyboard.press('KeyE'); stole = true; }
  }
  console.log('stole?', stole, await page.evaluate(() => __golf.G.enc && __golf.G.enc.phase));
  if (stole) {
    await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await snap(page, '04_joyride'); 
    await page.waitForFunction(() => __golf.G.state !== 'chase', null, { polling: 200, timeout: 60000 }); await page.keyboard.up('KeyW');
    console.log('post steal', await st(page), await msg(page));
  }
  console.log(s.logs.filter(l => !/GPU stall/.test(l)));
  await s.close();
})();
