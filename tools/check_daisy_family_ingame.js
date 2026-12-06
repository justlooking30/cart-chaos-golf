/* In-game check of the Family-mode Daisy (no repo changes): the request for models/daisy.glb.js is answered with models/daisy_family.glb.js
   re-keyed from daisy_family to "daisy", so the game's Daisy load (glbAttach / glbSync / ikArm / mixAfterSync) runs on the family model.
   usage: node tools/check_daisy_family_ingame.js OUTDIR     (Playwright is pre-installed; 'phone' and 'desktop' sizes; exit 1 on JS errors) */
const { chromium, devices } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), OUT = path.resolve(process.argv[2] || '.'); fs.mkdirSync(OUT, { recursive: true });
const fam = fs.readFileSync(path.join(ROOT, 'models/daisy_family.glb.js'), 'utf8').replace(/CCG_MODELS\['daisy_family'\]/, 'CCG_MODELS["daisy"]');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  let fails = 0;
  for (const [label, ctxOpt] of [['desktop', { viewport: { width: 1280, height: 720 } }], ['phone', (({ defaultBrowserType, ...d }) => ({ ...d, deviceScaleFactor: 1 }))(devices['iPhone 14'])]]) {
    const ctx = await b.newContext(ctxOpt), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(240000);
    p.on('pageerror', e => errs.push(String(e.stack || e))); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_FAILED|404/.test(m.text())) errs.push(m.text()); });
    await p.route('**/*', r => { const u = r.request().url(); if (/^https?:/.test(u)) return r.abort(); if (/models\/daisy\.glb\.js$/.test(u)) return r.fulfill({ body: fam, contentType: 'text/javascript' }); return r.continue(); });
    await p.goto('file://' + ROOT + '/index.html'); await p.waitForFunction(() => window.__golf); await p.waitForTimeout(4000);
    const used = await p.evaluate(() => !!(DAISY.glb && DAISY.glb.bones && DAISY.glb.bones.hand_l)); console.log(label, 'family model attached:', used); if (!used) fails++;
    const snap = async n => { await p.screenshot({ path: path.join(OUT, `ingame_${label}_${n}.png`) }); };
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForFunction(() => G.state === 'aim');
    // 1. good-shot visit: Daisy drives up, steps out and congratulates
    await p.evaluate(() => { G.aimYaw = smartAim(); const c = CLUBS[G.club], d = d2(G.ball, H.pinV); hit(Math.min(1, d / c.carry), 0); });
    const seen = new Set(); const t0 = Date.now();
    while (Date.now() - t0 < 150000) {
      const s = await p.evaluate(() => ({ st: G.state, ph: G.enc && G.enc.phase, ty: G.enc && G.enc.type }));
      if (s.ty === 'good' && s.ph && !seen.has(s.ph)) { seen.add(s.ph); if (/^(arrive|stop|talk|cong|out|walk|rd_board|rd_ride|rd_arrive)/.test(s.ph) || seen.size < 8) await snap('visit_' + s.ph); }
      if (s.st === 'aim' && !s.ty && seen.size) break; if (s.ph === 'rd_ride') await p.waitForTimeout(1500); await p.waitForTimeout(250);
    }
    console.log(label, 'visit phases:', [...seen].join(','));
    // 2. a drink serve
    await p.waitForFunction(() => G.state === 'aim' && !G.enc, null, { timeout: 200000 }).catch(() => {});
    await p.evaluate(() => { G.meter.phase = 0; openDrinks(); }); await p.waitForFunction(() => G.drinksMenu).catch(() => {}); await p.waitForTimeout(1500); await snap('drink_menu');
    await p.evaluate(() => { const d = (typeof menuToday === 'function' ? menuToday() : DRINK_POOL).find(x => !x.mix && !x.cigar) || DRINK_POOL[0]; chooseDrink(d); });
    for (let i = 0; i < 6; i++) { await p.waitForTimeout(700); await snap('serve_' + i); }
    await p.waitForFunction(() => G.state === 'aim' && !G.enc, null, { timeout: 120000 }).catch(() => {});
    // 3. a ride in Free Drive with Daisy riding shotgun
    await p.evaluate(() => startDrive()); await p.waitForFunction(() => G.state === 'drive'); await p.waitForTimeout(1500);
    await p.keyboard.down('KeyW'); for (let i = 0; i < 4; i++) { await p.waitForTimeout(1200); await snap('ride_' + i); } await p.keyboard.up('KeyW');
    await p.evaluate(() => { cart.v = 0; openDrinks(); }); await p.waitForTimeout(800); await snap('ride_menu');
    console.log(label, 'errors:', errs.length, errs.slice(0, 5)); if (errs.length) fails++;
    await ctx.close();
  }
  await b.close(); process.exit(fails ? 1 : 0);
})();
