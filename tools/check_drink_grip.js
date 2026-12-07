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
    const ctx = await b.newContext({ viewport: { width: 560, height: 420 } }), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(120000);
    p.on('pageerror', e => errs.push(String(e.stack || e))); p.on('console', m => { if (m.type() === 'error' && !/fonts|ERR_FAILED|404/.test(m.text())) errs.push(m.text()); });
    await p.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
    await p.goto('file://' + ROOT + '/index.html'); await p.waitForFunction(() => window.__golf); await p.waitForTimeout(3500);
    await p.evaluate(m => { setMode(m, true); try { document.getElementById('modePick').classList.add('hidden'); } catch (e) {} document.getElementById('startBtn').click(); }, mode);
    if (mode === 'family') { await p.waitForFunction(() => DAISY_FAM.glb, null, { timeout: 60000 }).catch(() => {}); await p.evaluate(() => daisyOutfit()); }
    await p.waitForFunction(() => G.state === 'aim'); await p.evaluate(() => { startDrive(); }); await p.waitForFunction(() => G.state === 'drive'); await p.waitForTimeout(1500);
    console.log(mode, 'outfit', await p.evaluate(() => DAISY.outfit));
    // close-up camera: look at the hand that holds the prop (the wrist bone, or the cup when it is up), from in front and to the side
    await p.evaluate(() => {
      const r = renderer, o = r.render.bind(r), V = THREE.Vector3; window.__cu = false; window.__shots = {};
      r.render = (s, c) => { if (window.__cu) { try {
        const u = cart.girl.userData, i = MIX.holding ? u.holdArm : (MIX.scoopArm >= 0 ? MIX.scoopArm : MIX.bottleArm >= 0 ? MIX.bottleArm : MIX.cupArm >= 0 ? MIX.cupArm : MIX.cigArm >= 0 ? MIX.cigArm : MIX.front), t = daisyWrist(i, new V3());
        const q = cart.girl.getWorldQuaternion(new THREE.Quaternion()), f = new V3(0, 0, 1).applyQuaternion(q).setY(0).normalize(), rt = new V3(f.z, 0, -f.x);
        if (SERVE.on) c.position.copy(t).addScaledVector(f, .75).addScaledVector(rt, -.3).add(new V3(0, .1, 0)); else c.position.copy(t).addScaledVector(f, .1).addScaledVector(rt, -.8).add(new V3(0, .1, 0)); c.up.set(0, 1, 0); c.lookAt(t.clone().add(new V3(0, -.04, 0))); c.fov = 30; c.updateProjectionMatrix(); c.updateMatrixWorld(true); } catch (e) {} } o(s, c);
        if (window.__cu) { const st = MIX.holding && !SERVE.on ? '3give' : SERVE.on && SERVE.ph === 'walk' && SERVE.t > .5 ? '2walk' : SERVE.on && SERVE.ph === 'give' && SERVE.t > .7 ? '3give' : MIX.active && MIX.scoopArm >= 0 && MIX.steps[MIX.i] && MIX.steps[MIX.i].mode === 'scoop' ? '1scoop' : MIX.active && MIX.bottleArm >= 0 && MIX.props.stream.visible ? '1pour' : MIX.active && (MIX.props.cup.visible || MIX.props.cigar.visible) && MIX.steps[MIX.i] && MIX.steps[MIX.i].mode === 'mix' && MIX.cupArm + MIX.cigArm > -2 ? '1mix' : null;
          if (st && !window.__shots[st]) window.__shots[st] = r.domElement.toDataURL('image/png'); } };
    });
    for (const name of WANT) {
      if (mode === 'family' && /beer|seltzer|special|cigar/i.test(name)) continue; // alcohol and cigars are off in Family mode
      const tag = `${LABEL}${process.env.SEATED ? 'seated' : ''}_${mode}_${name.replace(/[^a-z]+/gi, '').toLowerCase()}`;
      await p.evaluate(sd => { window.__cu = false; cart.v = 0; if (sd) { clearInterval(window.__mv); window.__mv = setInterval(() => { cart.v = 4; }, 30); } }, !!process.env.SEATED); // SEATED=1: the cart keeps rolling, so she works and hands across from her seat
      const got = await p.evaluate(n => { const d = [...DRINK_POOL, FOOTLONG, ...CIGARS].find(x => x.name === n); if (!d) return false; G.drinksMenu = false; MIX.active = false; MIX.holding = false; try { chooseDrink(d); } catch (e) { return 'threw ' + e.message; } return true; }, name);
      if (got !== true) { console.log('skip', name, got); continue; }
      await p.evaluate(() => { window.__shots = {}; window.__cu = true; }); const t0 = Date.now();
      while (Date.now() - t0 < 200000) {
        const s = await p.evaluate(() => ({ mix: MIX.active, hold: MIX.holding, on: SERVE.on, asking: MIX.asking, ph: SERVE.ph, t: +SERVE.t.toFixed(1), shots: Object.keys(window.__shots) }));
        if (s.asking) await p.evaluate(() => { try { answerCigar(true); } catch (e) {} }); if (process.env.TRACE) console.log(Math.round((Date.now() - t0) / 1000), JSON.stringify(s)); if (!s.mix && !s.hold && !s.on && Date.now() - t0 > 6000) break; await p.waitForTimeout(process.env.TRACE ? 4000 : 250);
      }
      const shots = await p.evaluate(() => { window.__cu = false; return window.__shots; }), stages = Object.keys(shots);
      for (const st of stages) fs.writeFileSync(path.join(OUT, `${tag}_${st}.png`), Buffer.from(shots[st].split(',')[1], 'base64'));
      await p.evaluate(() => { try { serveFinish(); } catch (e) {} clearMix(); }); await p.waitForTimeout(500);
      console.log(tag, stages.join(','));
    }
    console.log(mode, 'errors', errs.length, errs.slice(0, 3)); if (errs.length) bad++; await ctx.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
