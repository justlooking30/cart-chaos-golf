/* Close-ups of what Daisy holds, for both outfits (Classic everyday model and Family capri/polo), through the whole order:
   at the station (mix), walking over, and the hand-over. Free Drive, cart parked, so she serves on foot.
   usage: node tools/check_drink_grip.js OUTDIR LABEL [drink,drink,...]        (LABEL is a filename prefix, e.g. before / after)
   Needs Playwright. Prints the frames taken and any JS errors; exit 1 on errors. */
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const ROOT = path.resolve(process.env.GAME_ROOT || path.join(__dirname, '..')), OUT = path.resolve(process.argv[2] || '.'), LABEL = process.argv[3] || 'grip';
const WANT = (process.argv[4] || 'Ice water,Sports drink,Beer,Hard seltzer,Daisy\'s Special: Cart Path Cooler,Footlong hot dog,Cigar').split(',');
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); let bad = 0;
  for (const mode of ['chaos', 'family']) {
    const ctx = await b.newContext({ viewport: { width: 800, height: 600 } }), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(120000);
    p.on('pageerror', e => errs.push(String(e.stack || e))); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_FAILED|404/.test(m.text())) errs.push(m.text()); });
    await p.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
    await p.goto('file://' + ROOT + '/index.html'); await p.waitForFunction(() => window.__golf); await p.waitForTimeout(3500);
    await p.evaluate(m => { setMode(m, true); try { document.getElementById('modePick').classList.add('hidden'); } catch (e) {} document.getElementById('startBtn').click(); }, mode);
    if (mode === 'family') { await p.waitForFunction(() => DAISY_FAM.glb, null, { timeout: 60000 }).catch(() => {}); await p.evaluate(() => daisyOutfit()); }
    await p.waitForFunction(() => G.state === 'aim'); await p.evaluate(() => { startDrive(); }); await p.waitForFunction(() => G.state === 'drive'); await p.waitForTimeout(1500);
    console.log(mode, 'outfit', await p.evaluate(() => DAISY.outfit));
    // close-up camera: look at the hand that holds the prop (the wrist bone, or the cup when it is up), from in front and to the side
    await p.evaluate(() => {
      const r = renderer, o = r.render.bind(r), V = THREE.Vector3; window.__cu = false;
      r.render = (s, c) => { if (window.__cu) { try {
        const u = cart.girl.userData, i = MIX.holding ? u.holdArm : (MIX.cupArm >= 0 ? MIX.cupArm : MIX.cigArm >= 0 ? MIX.cigArm : MIX.front), t = daisyWrist(i, new V3());
        const q = cart.girl.getWorldQuaternion(new THREE.Quaternion()), f = new V3(0, 0, 1).applyQuaternion(q).setY(0).normalize(), rt = new V3(f.z, 0, -f.x);
        c.position.copy(t).addScaledVector(f, .75).addScaledVector(rt, window.__side || .3).add(new V3(0, .1, 0)); c.up.set(0, 1, 0); c.lookAt(t.clone().add(new V3(0, -.04, 0))); c.fov = 30; c.updateProjectionMatrix(); c.updateMatrixWorld(true); } catch (e) {} } o(s, c); };
    });
    for (const name of WANT) {
      if (mode === 'family' && /beer|seltzer|special|cigar/i.test(name)) continue; // alcohol and cigars are off in Family mode
      const tag = `${LABEL}_${mode}_${name.replace(/[^a-z]+/gi, '').toLowerCase()}`;
      await p.evaluate(() => { window.__cu = false; cart.v = 0; });
      const got = await p.evaluate(n => { const d = [...DRINK_POOL, FOOTLONG, ...CIGARS].find(x => x.name === n); if (!d) return false; G.drinksMenu = false; MIX.active = false; MIX.holding = false; try { chooseDrink(d); } catch (e) { return 'threw ' + e.message; } return true; }, name);
      if (got !== true) { console.log('skip', name, got); continue; }
      const stages = new Set(), t0 = Date.now(); let n = 0; const snap = async st => { await p.evaluate(() => { window.__cu = true; }); await p.waitForTimeout(120); await p.screenshot({ path: path.join(OUT, `${tag}_${st}.png`) }); n++; };
      while (Date.now() - t0 < 60000) {
        const s = await p.evaluate(() => ({ mix: MIX.active, hold: MIX.holding, ph: SERVE.on ? SERVE.ph : '', t: SERVE.t, cup: MIX.props.cup.visible, bottle: MIX.props.bottle.visible, cig: MIX.props.cigar.visible, step: MIX.steps[MIX.i] && MIX.steps[MIX.i].mode }));
        if (s.mix && s.cup && s.step === 'mix' && !stages.has('mix')) { stages.add('mix'); await snap('1mix'); }
        if (s.ph === 'walk' && s.t > .5 && !stages.has('walk')) { stages.add('walk'); await snap('2walk'); }
        if (s.ph === 'give' && s.t > .7 && !stages.has('give')) { stages.add('give'); await snap('3give'); }
        if (!s.mix && !s.hold && !s.ph && stages.size) break;
        if (!s.mix && !s.hold && !s.ph && Date.now() - t0 > 8000) break;
        await p.waitForTimeout(150);
      }
      await p.evaluate(() => { window.__cu = false; try { serveFinish(); } catch (e) {} clearMix(); }); await p.waitForTimeout(500);
      console.log(tag, [...stages].join(','));
    }
    console.log(mode, 'errors', errs.length, errs.slice(0, 3)); if (errs.length) bad++; await ctx.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
