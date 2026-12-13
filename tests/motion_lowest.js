/* Reduce motion setting + the Lowest graphics tier.
   Checks: the Auto / On / Off setting overrides the OS; each camera effect is calmed with reduced motion on (walk glide, look-at sweeps, the chase swing and bob,
   Paul's camera cut, the ball-follow bob, screen flashes); Lowest has no shadow map, a shorter view, less grass and fewer trees drawn while every tree keeps its collision;
   Auto drops to Lowest after a second slow start; Low and Lowest are capped at 30 fps; the ball's physics step is the same at 30 and 60 fps.
   Run: node tests/motion_lowest.js */
const { chromium } = require('playwright'); const path = require('path');
const root = path.resolve(__dirname, '..');
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
const open = async (b, { store = {}, os = 'no-preference' } = {}) => {
  const c = await b.newContext({ viewport: { width: 480, height: 270 }, reducedMotion: os });
  await c.addInitScript(s => { try { localStorage.setItem('ccg-mode', 'chaos'); for (const k in s) localStorage.setItem(k, s[k]); } catch (e) {} }, store);
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(String(e)));
  await p.goto('file://' + root + '/index.html'); await p.waitForFunction(() => window.__golf, null, { timeout: 120000 }); await p.waitForTimeout(500);
  return { c, p, errs };
};
const setMotion = (p, v) => p.evaluate(v => { if (v === 'auto') localStorage.removeItem('ccg-motion'); else localStorage.setItem('ccg-motion', v); }, v);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });

  /* ---- 1. the setting overrides the OS ---- */
  for (const [os, store, want] of [['reduce', {}, true], ['reduce', { 'ccg-motion': 'auto' }, true], ['reduce', { 'ccg-motion': 'off' }, false], ['reduce', { 'ccg-motion': 'on' }, true],
    ['no-preference', {}, false], ['no-preference', { 'ccg-motion': 'on' }, true], ['no-preference', { 'ccg-motion': 'off' }, false]]) {
    const { c, p } = await open(b, { os, store });
    const r = await p.evaluate(() => ({ rm: reduceMotion(), shake: shakeK() }));
    check(r.rm === want && r.shake === (want ? .25 : 1), `OS ${os}, setting ${store['ccg-motion'] || 'auto'}: reduceMotion() = ${r.rm} (want ${want}), shake x${r.shake}`); await c.close();
  }
  { // the Settings buttons write the setting and apply at once (no reload)
    const { c, p } = await open(b, { os: 'reduce' });
    const labels = await p.evaluate(() => [...document.querySelectorAll('.rmBtn')].map(x => x.textContent));
    check(labels.join() === 'Auto,On,Off', `Settings > Reduce motion has Auto / On / Off (${labels})`);
    await p.evaluate(() => document.querySelector('.rmBtn[data-rm="off"]').click());
    let r = await p.evaluate(() => ({ s: localStorage.getItem('ccg-motion'), rm: reduceMotion(), on: document.querySelector('.rmBtn[data-rm="off"]').getAttribute('aria-checked') }));
    check(r.s === 'off' && r.rm === false && r.on === 'true', `Off overrides an OS that asks for reduced motion, saved, applied live (${JSON.stringify(r)})`);
    await p.evaluate(() => document.querySelector('.rmBtn[data-rm="auto"]').click());
    r = await p.evaluate(() => ({ s: localStorage.getItem('ccg-motion'), rm: reduceMotion(), on: document.querySelector('.rmBtn[data-rm="auto"]').getAttribute('aria-checked') }));
    check(r.s === null && r.rm === true && r.on === 'true', `Auto follows the OS again (${JSON.stringify(r)})`); await c.close();
  }

  /* ---- 2. each camera effect is calmed ---- */
  { const { c, p, errs } = await open(b);
    const measure = async mode => { await setMotion(p, mode); return p.evaluate(() => {
      const out = {}, V = THREE.Vector3, save = { yaw: cam.yaw, pitch: cam.pitch, roll: cam.roll, pos: cam.pos.clone() };
      // walk glide: the lift in the middle of the move
      G.tween = { t: 0, dur: 2, from: { pos: new V(0, 5, 0), yaw: 0, pitch: 0, roll: 0 }, to: { pos: new V(0, 5, -40), yaw: 1, pitch: -.1, roll: 0 } };
      let lift = 0; for (let i = 0; i < 20; i++) { walkCamStep(.1); lift = Math.max(lift, cam.pos.y - 5); } out.walkLift = lift;
      // a look-at sweep (the wait, Paul's reaction, Daisy's talk...)
      cam.pos.set(0, 2, 0); cam.yaw = 0; cam.pitch = 0; lookAtSmooth(new V(30, 2, -10), .1, 4); out.sweep = Math.abs(cam.yaw);
      // the chase: the swing round to show Daisy, and the walking bob
      G.enc = { noTurn: 0, t: 1, autoYaw: 0 }; player.pos.set(0, 0, 0); player.yaw = 0; cart.pos.set(30, 0, -30); chaseTurnToDaisy(.1); out.chaseSwing = Math.abs(player.yaw); G.enc = null; out.bob = calmLift(.05);
      out.bobWired = /calmLift\(Math\.sin\(\(player\.bob/.test(String(updateChase));
      // Paul's camera cut
      PAUL.phase = 'cam'; PAUL.t = 0; PAUL.off = 2.6; PAUL.camFrom = { pos: new V(0, 3, 0), yaw: 0, pitch: 0, roll: 0 }; PAUL.camTo = { pos: new V(10, 3, -10), yaw: 1, pitch: -.1 };
      let pl = 0; for (let i = 0; i < 12; i++) { updatePaul(.1); pl = Math.max(pl, cam.pos.y - 3); if (i === 14) break; } out.paulLift = pl; out.paulProg = cam.pos.x / 10; // after 1.2 s
      PAUL.phase = 'idle';
      // the ball-follow camera: how far the camera height follows a ball that climbs 40 yd
      const from = new V(0, 0, 0); G.shotFrom = from; G.ball = new V(0, 0, -40); G.sim = { pred: new V(0, 0, -150), landed: false, putt: false };
      const ys = []; for (const by of [0, 40]) { cam.pos.set(0, 5, 0); G.ball.set(0, by, -60); for (let i = 0; i < 30; i++) flightCam(.1); ys.push(cam.pos.y); } out.followBob = Math.abs(ys[1] - ys[0]);
      // the screen flashes
      const on0 = DMG.on, st0 = G.state; DMG.on = true; G.state = 'aim'; DMG.flash = 1; dmgFrame(0); DMG.on = on0; G.state = st0; out.dmgTint = +DMG.ui.tint.style.opacity; out.flashK = flashK();
      G.sim = null; G.state = 'title'; cam.pos.copy(save.pos); cam.yaw = save.yaw; cam.pitch = save.pitch; cam.roll = save.roll; return out; }); };
    const hi = await measure('off'), lo = await measure('on');
    console.log('   motion off:', JSON.stringify(hi), '\n   motion on: ', JSON.stringify(lo));
    check(hi.walkLift > 1 && lo.walkLift === 0, `walk glide: lift ${hi.walkLift.toFixed(2)} -> ${lo.walkLift}`);
    check(lo.sweep < hi.sweep * .6 && lo.sweep > 0, `look-at sweeps ease slower: ${hi.sweep.toFixed(3)} -> ${lo.sweep.toFixed(3)} rad`);
    check(lo.chaseSwing < hi.chaseSwing * .6 && hi.chaseSwing > 0, `chase swing round to Daisy is slower: ${hi.chaseSwing.toFixed(3)} -> ${lo.chaseSwing.toFixed(3)} rad`);
    check(hi.bob === .05 && lo.bob === 0 && lo.bobWired, `chase walking bob removed (${hi.bob} -> ${lo.bob}, wired into updateChase: ${lo.bobWired})`);
    check(hi.paulLift > .5 && lo.paulLift === 0 && lo.paulProg < hi.paulProg * .7, `Paul's camera cut: no arc (${hi.paulLift.toFixed(2)} -> ${lo.paulLift}) and slower (${hi.paulProg.toFixed(2)} -> ${lo.paulProg.toFixed(2)} of the way after 1.2 s)`);
    check(lo.followBob < hi.followBob * .5 && hi.followBob > 3, `ball-follow bob: camera height follows the ball ${hi.followBob.toFixed(1)} yd -> ${lo.followBob.toFixed(1)} yd`);
    check(lo.flashK === .25 && hi.flashK === 1 && Math.abs(lo.dmgTint - hi.dmgTint * .25) < .01 && hi.dmgTint > .5, `screen flash (hit tint) ${hi.dmgTint.toFixed(2)} -> ${lo.dmgTint.toFixed(2)}`);
    await setMotion(p, 'on'); // the flash by Paul's run-over and the KO flash: the white flash is skipped, the red one is a quarter
    const fl = await p.evaluate(() => { const f = $('flash'); f.style.opacity = 0; koFlash(); const ko = +f.style.opacity; return { ko, src: /\.6 \* flashK\(\)/.test(String(roWham)) }; });
    check(fl.ko === 0 && fl.src, `KO flash skipped (${fl.ko}); Paul run-over flash scaled by flashK (${fl.src})`);
    check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs[0] : '')); await c.close(); }

  /* ---- 3. Lowest ---- */
  const info = async store => { const { c, p } = await open(b, { store }); const r = await p.evaluate(() => { const g = __golf;
      return { q: QUALITY, lowq: LOWQ, lowest: LOWEST, shadow: g.renderer.shadowMap.enabled, sunShadow: sun.castShadow, far: camera.far, fog: scene.fog.density, clumps: CLUMPS, grassR: GRASS_R,
        trees: trees.length, drawn: H.treesDrawn, far_: H.farTrees.length, cap: FPSCAP.on, solidish: typeof flTreeHit === 'function' }; }); await c.close(); return r; };
  const hi = await info({ 'ccg-quality': 'high' }), low = await info({ 'ccg-quality': 'low' }), lowest = await info({ 'ccg-quality': 'lowest' });
  console.log('   high  ', JSON.stringify(hi), '\n   low   ', JSON.stringify(low), '\n   lowest', JSON.stringify(lowest));
  check(hi.shadow && hi.sunShadow && !hi.cap, 'High: shadows on, no fps cap');
  check(lowest.q === 'lowest' && lowest.lowq && lowest.lowest, 'Lowest is selectable (saved as ccg-quality=lowest) and includes everything Low does');
  check(!lowest.shadow && !lowest.sunShadow, 'Lowest: no shadow map');
  check(low.shadow && low.sunShadow, 'Low keeps its shadows');
  check(lowest.far < low.far && lowest.fog > low.fog, `Lowest view distance ${lowest.far} < Low ${low.far}, denser haze`);
  check(lowest.clumps < low.clumps && lowest.grassR < low.grassR, `Lowest grass ${lowest.clumps} clumps < Low ${low.clumps}`);
  check(lowest.drawn < low.drawn * .6 && lowest.far_ < low.far_, `Lowest draws fewer trees (${lowest.drawn} vs ${low.drawn} on Low; far forest ${lowest.far_} vs ${low.far_})`);
  check(lowest.trees === low.trees && Math.abs(lowest.trees - hi.trees) <= 2 && lowest.trees > 0, `every tree keeps its collider on Lowest (${lowest.trees} on Lowest, ${low.trees} on Low, ${hi.trees} on High)`);
  { // a tree that is not drawn still stops the cart and the ball
    const { c, p } = await open(b, { store: { 'ccg-quality': 'lowest' } });
    const require_golf = require('fs').readFileSync(path.join(root, 'js/golf.js'), 'utf8');
    const r = await p.evaluate(require_golf => { const t = trees.find(t => !t.invisible && t.tr > .3 && t.h > 8); cart.pos.set(t.x + t.tr, t.y, t.z); cart.group.position.copy(cart.pos);
      return { cart: !!flTreeHit(), ballSrc: /for \(const t of trees\) \{ \/\/ trees knock the ball down/.test(require_golf) }; }, require_golf);
    check(r.cart && r.ballSrc, `a tree on Lowest still blocks the cart (${r.cart}) and the ball (${r.ballSrc})`); await c.close(); }
  { // Auto: a first slow start drops to Low, a second to Lowest
    const a = await info({ 'ccg-autolow': '1' }), a2 = await info({ 'ccg-autolow': '2' }), plain = await info({});
    check(a.lowq && !a.lowest && a2.lowest && !a2.shadow, `Auto after one slow start = Low (${a.lowq && !a.lowest}); after another = Lowest (${a2.lowest})`);
    check(!plain.lowest, 'Auto on a fresh desktop is not Lowest'); }
  { // the picker
    const { c, p } = await open(b); const t = await p.evaluate(() => [...document.querySelectorAll('.qBtn')].map(x => x.textContent).join());
    check(t === 'Auto,High,Low,Lowest', `Graphics picker: ${t}`); await c.close(); }

  /* ---- 4. the 30 fps cap and the fixed physics step ---- */
  { const { c, p } = await open(b, { store: { 'ccg-quality': 'lowest' } });
    const r = await p.evaluate(() => { const run = hz => { FPSCAP.last = -1e9; let n = 0; for (let t = 1000; t < 3000; t += 1000 / hz) if (frameDue(t)) n++; return n; };
      const o = { hz60: run(60), hz120: run(120), hz144: run(144), hz30: run(30) }; FPSCAP.on = false; o.off = run(60); FPSCAP.on = true;
      // the ball's physics: the same number of 1/60 s steps in a second at 30, 60 and 20 fps
      const orig = stepBall; let n = 0; stepBall = () => { n++; }; G.state = 'flight'; G.ff = false; const sec = fps => { n = 0; G.flAcc = 0; for (let i = 0; i < fps; i++) flightTicks(1 / fps); return n; };
      o.steps = [sec(60), sec(30), sec(20)]; stepBall = orig; G.state = 'title';
      o.sub = [30, 60].map(fps => { let k = 0, tot = 0; physSub(1 / fps, d => { k++; tot += d; }); return [k, +tot.toFixed(4)]; }); return o; });
    console.log('   ', JSON.stringify(r));
    check(r.hz60 >= 58 && r.hz60 <= 62 && r.hz120 >= 58 && r.hz120 <= 62 && r.hz144 >= 58 && r.hz144 <= 62, `Lowest draws 30 fps from a 60, 120 or 144 Hz display over 2 s (${r.hz60}, ${r.hz120}, ${r.hz144} frames)`);
    check(r.hz30 >= 58, `a 30 Hz display is not thinned further (${r.hz30} frames in 2 s)`);
    check(r.off >= 120 && r.off <= 121, `with the cap off every frame is drawn (${r.off})`);
    check(r.steps.every(s => s === 240 || s === 236 || s === 244), `ball physics: 4 sub-steps per 1/60 s tick at 60, 30 and 20 fps (${r.steps} steps in 1 s)`);
    check(r.sub[0][0] === 2 && r.sub[1][0] === 1 && Math.abs(r.sub[0][1] - 1 / 30) < 1e-3, `cart and chase split a 1/30 s frame into 2 steps of 1/60 s (${JSON.stringify(r.sub)})`);
    await c.close(); }
  { const { c, p } = await open(b, { store: { 'ccg-quality': 'low' } }); const r = await p.evaluate(() => FPSCAP.on); check(r, 'Low is capped too'); await c.close(); }
  { const { c, p } = await open(b, { store: { 'ccg-quality': 'high' } }); const r = await p.evaluate(() => ({ cap: FPSCAP.on, due: frameDue(5) && frameDue(6), steps: (() => { let k = 0; physSub(1 / 30, () => k++); return k; })() })); check(!r.cap && r.due && r.steps === 1, 'High: no cap, one physics call per frame as before'); await c.close(); }

  for (const q of ['low', 'lowest']) { // a real shot under the real (capped) frame loop: the ball flies, lands, and the game gets back to aiming or on to the next state
    const { c, p, errs } = await open(b, { store: { 'ccg-quality': q } });
    await p.evaluate(() => document.getElementById('startBtn').click()); await p.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 });
    const before = await p.evaluate(() => ({ x: G.ball.x, z: G.ball.z, drawn: FPSCAP.drawn }));
    await p.evaluate(() => __golf.hit(0.5, 0)); await p.waitForFunction(() => G.state !== 'flight', null, { timeout: 120000 });
    let r = await p.evaluate(() => ({ st: G.state, strokes: G.strokes, finite: Number.isFinite(G.ball.x + G.ball.y + G.ball.z), x: G.ball.x, z: G.ball.z, drawn: FPSCAP.drawn }));
    r.out = Math.hypot(r.x - before.x, r.z - before.z);
    check(r.finite && r.out > 20 && r.drawn > before.drawn, `${q}: a real shot flies ${r.out.toFixed(0)} yd under the capped loop and ends in state ${r.st} (${r.drawn - before.drawn} frames drawn)`);
    check(errs.length === 0, `${q}: no page errors`); await c.close(); }

  await b.close(); console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
