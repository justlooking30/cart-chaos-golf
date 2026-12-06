// W6 PR#12 easier-fishing. SCEN=coach|timing|hud  DEVICE=desktop|iphone  N=trials
const path = require('path'); const { launch } = require('./lib');
const sh = (page, n) => page.screenshot({ path: path.join(__dirname, 'shots_w6', n + '.png') });
(async () => {
  const dev = process.env.DEVICE || 'desktop', scen = process.env.SCEN || 'coach', N = +(process.env.N || 12);
  const { browser, page, log } = await launch({ device: dev }), R = { dev, scen, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const toBoat = async () => {
    await page.evaluate(() => startDrive()); await page.waitForFunction(() => G.state === 'drive');
    await page.evaluate(() => { let best = null; for (let x = -400; x <= 400; x += 20) for (let z = -400; z <= 400; z += 20) { const lv = waterLevelAt(x, z); if (lv === null) continue; const h = heightAt(x, z); if (h < lv - 1.2 && (!best || h < best.h)) best = { x, z, lv, h }; } cart.pos.set(best.x, best.lv + 1.5, best.z); cart.v = 0; cart.vy = -3; DRV.air = .05; });
    await page.waitForFunction(() => DRV.boat, null, { timeout: 60000 }); await page.waitForTimeout(500);
  };
  // in-page human player: reaction delay d ms before any key change takes effect
  const install = () => page.evaluate(() => { // policy runs on game time inside updateFishing, so slow software-GL frame rates don't distort the reaction delay
    window.HP = { d: 320, q: [], on: false, t: 0, pressed: false, red: .72, dts: [] };
    const orig = window.updateFishing;
    window.updateFishing = function (dt) { HP.t += dt * 1000; if (HP.on) { HP.dts.length < 4000 && HP.dts.push(dt); const F = DRV.fish; let want = false;
      if (F.phase === 'bite') want = 'press'; else if (F.phase === 'reel') want = F.ten < HP.red;
      HP.q.push([HP.t, want]); while (HP.q.length > 1 && HP.q[1][0] <= HP.t - HP.d) HP.q.shift();
      const eff = HP.q[0][1]; if (eff === 'press') { if (!HP.pressed) { HP.pressed = true; fishPress(); } } else { HP.pressed = false; keys.KeyF = !!eff && F.phase === 'reel'; } }
      return orig(dt); };
  });
  const stepTxt = () => page.evaluate(() => { const e = document.getElementById('fishCoach'); return e && !e.classList.contains('hidden') ? e.querySelector('.fcStep').textContent + ' | ' + e.querySelector('.fcTxt').textContent : null; });
  await toBoat(); await install();
  if (scen === 'coach') {
    await page.waitForFunction(() => FT.on, null, { timeout: 15000 }).catch(() => {}); await page.waitForTimeout(400);
    const s0 = await stepTxt(); ok("coach.appearsOnFirstBoat", !!s0 && /step 1 of 4/.test(s0), s0); await sh(page, `fish_coach1_${dev}`);
    await page.evaluate(() => { cart.v = 0; });
    if (dev === 'iphone') { await page.evaluate(() => $('tFish').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))).catch(() => {}); } else await page.keyboard.press('KeyF');
    const seen = {}; await page.evaluate(() => { HP.d = 320; HP.on = true; });
    for (let i = 0; i < 400; i++) { const s = await stepTxt(); if (s) { const m = s.match(/step (\d) of 4/); if (m && !seen[m[1]]) { seen[m[1]] = s; await sh(page, `fish_coach_step${m[1]}_${dev}`); } } if (seen[4]) break; if (!await page.evaluate(() => FT.on)) break; await page.waitForTimeout(150); }
    ok('coach.4steps', [1, 2, 3, 4].every(k => seen[k]), seen);
    await page.evaluate(() => { HP.on = false; keys.KeyF = false; });
    await page.waitForFunction(() => !FT.on, null, { timeout: 120000 }).catch(() => {});
    ok('coach.endsAfterCatch', await page.evaluate(() => !FT.on && FT.seen && localStorage.getItem('ccg-fish-tut') === '1'), await page.evaluate(() => ({ on: FT.on, seen: FT.seen, doneT: FT.doneT, boat: DRV.boat, st: G.state, ls: localStorage.getItem('ccg-fish-tut'), phase: DRV.fish.phase })));
    // reload: no coach
    await page.reload(); await page.waitForFunction(() => window.__golf); await toBoat(); await page.waitForTimeout(3500);
    ok('coach.notOnReload', await page.evaluate(() => !FT.on && FT.seen) && !(await stepTxt()), await stepTxt());
    await page.evaluate(() => { cart.v = 0; }); if (dev === 'iphone') await page.evaluate(() => fishPress()); else await page.keyboard.press('KeyF'); await page.waitForTimeout(800);
    ok('coach.notOnPressAfterSeen', !(await page.evaluate(() => FT.on)));
    await page.evaluate(() => endFishing()); await page.waitForTimeout(300);
    // ? replays (fishHud must be visible: start a cast)
    await page.evaluate(() => fishPress()); await page.waitForTimeout(1500);
    const q = await page.evaluate(() => { const b = document.getElementById('fishQ'); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, vis: r.width > 0 }; });
    if (dev === 'iphone') await page.touchscreen.tap(q.x, q.y); else await page.mouse.click(q.x, q.y); await page.waitForTimeout(500);
    const rep = await stepTxt(); ok('coach.questionMarkReplays', q.vis && !!rep && await page.evaluate(() => FT.on), { q, rep }); await sh(page, `fish_coach_replay_${dev}`);
    // kbd '?' key too
    await page.evaluate(() => { FT.on = false; fishCoachHide(); }); await page.keyboard.press('Shift+Slash'); await page.waitForTimeout(500);
    R.questionKey = await page.evaluate(() => FT.on);
  }
  if (scen === 'timing') {
    await page.evaluate(() => { fishTutMark(); FT.seen = true; HP.d = 320; });
    const res = [];
    for (let i = 0; i < N; i++) {
      const d = 250 + Math.random() * 150; await page.evaluate(d => { HP.d = d; HP.q = []; HP.on = true; DRV.catches0 = DRV.catches; window.__bite = null; }, d);
      await page.evaluate(() => { cart.v = 0; if (DRV.fish.phase === 'idle') fishPress(); });
      await page.evaluate(() => { window.__tr = []; clearInterval(window.__tri); window.__tri = setInterval(() => { const F = DRV.fish; __tr.push([F.phase, +(F.ten||0).toFixed(2), +(F.dist||0).toFixed(1), +(F.slack||0).toFixed(1), keys.KeyF]); }, 500); });
      const out = await page.evaluate(() => new Promise(res => { const c0 = DRV.catches; let reeled = false, msgs = []; const iv = setInterval(() => { const F = DRV.fish; if (F.phase === 'reel') reeled = true; if (DRV.catches > c0) { clearInterval(iv); res({ r: 'caught', reeled, fish: F.fish && F.fish.name }); } else if (F.phase === 'idle' && G.msgT > 0 && /Too slow|SNAP|got away/.test($('msg').textContent)) { clearInterval(iv); res({ r: $('msg').textContent.slice(0, 12), reeled }); } }, 40); }));
      out.d = Math.round(d); if (process.env.TRACE) out.tr = await page.evaluate(() => __tr.filter((_, i) => i % 2 === 0).slice(-40)); res.push(out); await page.evaluate(() => { HP.on = false; keys.KeyF = false; endFishing(); G.msgT = 0; }); await page.waitForTimeout(3600);
    }
    const c = res.filter(r => r.r === 'caught').length; R.res = res; ok('timing.landsMost', c / N >= .6, { caught: c, of: N });
  }
  if (scen === 'hud') {
    await page.evaluate(() => { fishTutMark(); FT.seen = true; }); const out = {};
    for (const o of dev === 'iphone' ? ['portrait', 'landscape'] : ['desktop']) {
      if (o === 'landscape') await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(500);
      await page.evaluate(() => { cart.v = 0; if (DRV.fish.phase === 'idle') fishPress(); });
      for (const ph of ['wait', 'bite', 'reel']) {
        await page.evaluate(ph => { const F = DRV.fish; if (ph === 'bite') { F.phase = 'bite'; F.t = -50; } if (ph === 'reel') { Object.assign(F, { phase: 'reel', t: 0, fish: { name: 'bass', wt: 5, power: .3, junk: false }, dist: 20, dist0: 20, ten: .3, slack: 0 }); } }, ph);
        await page.waitForTimeout(500);
        const rects = await page.evaluate(() => { const g = id => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vis: cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && !e.classList.contains('hidden') }; }; return { hud: g('fishHud'), fish: g('tFish'), joy: g('joyZone'), coach: g('fishCoach'), sprint: g('tSprint'), vw: innerWidth, vh: innerHeight }; });
        const ov = (a, b) => a && b && a.vis && b.vis && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
        out[o + '_' + ph] = { hudVsFish: ov(rects.hud, rects.fish), hudVsJoy: ov(rects.hud, rects.joy), coachVsFish: ov(rects.coach, rects.fish), hudVisible: rects.hud && rects.hud.vis, fishVisible: rects.fish && rects.fish.vis, rects };
        await sh(page, `fish_hud_${dev}_${o}_${ph}`);
      }
      await page.evaluate(() => endFishing());
    }
    R.out = out; const bad = Object.entries(out).filter(([, v]) => v.hudVsFish || v.coachVsFish || (dev === 'iphone' && !v.fishVisible)); ok('hud.noOverlapFISH', bad.length === 0, bad.map(([k]) => k));
    ok('hud.noOverlapJoy', Object.values(out).every(v => !v.hudVsJoy));
  }
  R.pageErrors = log.errors; R.frame = log.frame;
  const bad = Object.entries(R.checks).filter(([, c]) => !c.pass).map(([k]) => k);
  console.log(JSON.stringify(R)); console.log(`fish_${scen}_${dev}`, bad.length || log.errors.length || log.frame.length ? 'FAIL ' + bad : 'PASS');
  await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
