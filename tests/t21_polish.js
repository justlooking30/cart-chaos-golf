// claude/runover-polish checks. SCEN=runover (desktop) | touch (iPhone 14) | look (desktop)
const { launch, shot } = require('./lib');
(async () => {
  const scen = process.env.SCEN || 'runover', phone = scen === 'touch';
  const { browser, page, log } = await launch(phone ? { deviceName: 'iPhone 14' } : {}), R = { scen, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const start = async () => { await page.evaluate(() => { $('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 180000 }); await page.evaluate(() => { window.__w = []; const ow = console.warn; console.warn = function (...a) { __w.push(a.join(' ')); return ow.apply(console, a); }; }); };
  await start();
  const vis = id => `(() => { const e = document.getElementById('${id}'); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return !e.closest('.hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .05 && r.width > 0; })()`;
  if (scen === 'runover' || scen === 'touch') {
    const before = await page.evaluate(() => G.strokes);
    await page.evaluate(() => __golf.hit(0.9, -0.25)); await page.waitForFunction(() => G.state === 'chase', null, { timeout: 180000 });
    await page.evaluate(`window.__rec = []; window.__last = ''; setInterval(() => { const e = G.enc; if (!e || G.state !== 'chase') return; const ph = e.phase; const cups = [cart.girl.userData.arms[0].cup.visible, cart.girl.userData.arms[1].cup.visible, MIX.props.cup && MIX.props.cup.visible]; const o = { ph, fovO: G.fovOverride, fov: +camera.fov.toFixed(1), slow: !!e.slow, ko: !!e.ko, pitch: +cam.pitch.toFixed(2), cups: cups.some(Boolean), steal: ${vis('tSteal')}, sprint: ${vis('tSprint')}, joy: ${vis('joyBase')}, hud: ${vis('chaseHud')}, helpTxt: document.getElementById('chaseHelp').textContent.slice(0, 60) }; const k = ph + '|' + o.steal + o.sprint + o.joy + o.cups + o.fovO; if (k !== window.__last) { window.__last = k; __rec.push(o); } }, 40)`);
    await page.waitForFunction(() => G.enc && G.enc.phase === 'hunt', null, { timeout: 150000 }); await page.waitForTimeout(600); const huntShot = await page.evaluate(`({ steal: ${vis('tSteal')}, sprint: ${vis('tSprint')}, joy: ${vis('joyBase')}, help: document.getElementById('chaseHelp').textContent })`);
    await shot(page, `24_polish_${scen}_hunt`);
    await page.evaluate(() => { const { cart, player } = __golf; window.__park = setInterval(() => { const e = G.enc; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1.5, cart.pos.y, player.pos.z + 1.5); cart.v = 7; } }, 10); });
    const t0 = Date.now(); const seen = new Set();
    while (Date.now() - t0 < 420000) { const s = await page.evaluate(() => ({ st: G.state, ph: G.enc && G.enc.phase })); if (s.ph && !seen.has(s.ph)) { seen.add(s.ph); if (/splat|hu_walk|hu_reach/.test(s.ph)) await shot(page, `24_polish_${scen}_${s.ph}`); } if (s.st === 'aim' && !s.ph) break; await page.waitForTimeout(150); }
    const rec = await page.evaluate(() => __rec), after = await page.evaluate(() => ({ strokes: G.strokes, fovO: G.fovOverride, fov: +camera.fov.toFixed(1), st: G.state }));
    await page.evaluate(() => clearInterval(window.__park));
    const phases = [...new Set(rec.map(r => r.ph))], inHelp = rec.filter(r => /^(splat|hu_)/.test(r.ph)), preImpact = rec.filter(r => r.ph === 'hunt');
    R.phases = phases; R.after = after;
    ok('runover.sequenceAndPenalty', ['splat', 'hu_out', 'hu_walk', 'hu_reach', 'hu_pull', 'hu_hop', 'hu_back', 'hu_board'].every(p => phases.includes(p)) && after.strokes - before === 2 && after.st === 'aim', { phases, delta: after.strokes - before });
    ok('runover.slowMoAndKnockback', rec.some(r => r.slow) || rec.some(r => r.fovO === 46), { slow: rec.some(r => r.slow), fovSamples: [...new Set(rec.map(r => r.fovO))], ko: rec.some(r => r.ko) });
    ok('runover.fovResetAfter', after.fovO === 0, after);
    ok('helpUp.handsEmpty', inHelp.length > 0 && inHelp.every(r => !r.cups), { samples: inHelp.length, withCup: inHelp.filter(r => r.cups).map(r => r.ph) });
    if (phone) {
      ok('touch.stealSprintJoyHiddenFromImpact', inHelp.length > 0 && inHelp.every(r => !r.steal && !r.sprint && !r.joy && !r.hud), { hunt: huntShot, afterImpact: inHelp.slice(0, 4).map(r => [r.ph, r.steal, r.sprint, r.joy, r.hud]) });
      ok('touch.stealWording', /tap STEAL/i.test(huntShot.help) && !/press .*E|<kbd>E/i.test(huntShot.help), { help: huntShot.help });
    } else ok('desktop.chaseWordingUnchanged', /\(E\)|Press E|E\)/.test(huntShot.help) || /steal her cart/.test(huntShot.help), { help: huntShot.help });
  }
  if (scen === 'look') {
    const rec = [];
    await page.evaluate(() => { window.__lk = []; setInterval(() => { const e = G.enc; if (!e) { __lk.push({ ph: 'none', fovO: G.fovOverride, fov: +camera.fov.toFixed(1) }); return; } const hp = new V3(); cart.girl.userData.head.getWorldPosition(hp); const dir = new V3(); camera.getWorldDirection(dir); const to = hp.clone().sub(cam.pos).normalize(); __lk.push({ ph: e.phase, fovO: G.fovOverride, fov: +camera.fov.toFixed(1), ang: +(Math.acos(Math.max(-1, Math.min(1, dir.dot(to)))) * 180 / Math.PI).toFixed(0), free: !!e.lookFree }); }, 100); });
    await page.evaluate(() => { cart.active = false; G.enc = null; G.ball.set(0, heightAt(0, 30) + BALL_R, 30); G.sim = null; G.club = 3; startEncounter('good', 'Nice shot!'); });
    await page.waitForFunction(() => G.enc && G.enc.phase === 'talk', null, { timeout: 200000 }).catch(() => {}); await page.waitForTimeout(1800); await shot(page, '24_polish_look_talk');
    const talk = await page.evaluate(() => __lk.filter(x => x.ph === 'talk').slice(-4)); await page.waitForFunction(() => !G.enc || G.enc.phase !== 'talk', null, { timeout: 60000 }).catch(() => {});
    await page.waitForFunction(() => G.state !== 'cart', null, { timeout: 120000 }).catch(() => {}); await page.waitForTimeout(500);
    const done = await page.evaluate(() => ({ fovO: G.fovOverride, fov: +camera.fov.toFixed(1), st: G.state }));
    ok('lookAtDaisy.talkFramesHerAndZoomsIn', talk.length > 0 && talk.every(t => t.fovO === 42) && talk.some(t => t.ang < 25), { talk });
    ok('lookAtDaisy.releasedAfterEncounter', done.fovO === 0, done);
    // drinks menu look-at, and being freed by looking away
    await page.waitForFunction(() => G.state === 'aim' || G.state === 'walk', null, { timeout: 120000 }).catch(() => {}); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 60000 }).catch(() => {});
    await page.evaluate(() => { openDrinks(); }); await page.waitForFunction(() => G.drinksMenu, null, { timeout: 200000 }).catch(() => {}); await page.waitForTimeout(1800);
    const menu = await page.evaluate(() => __lk.filter(x => x.ph === 'menu').slice(-3));
    await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(800); await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(600);
    const freed = await page.evaluate(() => __lk.slice(-3));
    ok('lookAtDaisy.menuPhaseAndFreedByArrowKey', menu.length > 0 && menu.every(t => t.fovO === 42) && freed.every(t => t.fovO === 0), { menu, freed });
    await page.evaluate(() => cancelDrinks());
  }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = ((await page.evaluate(() => window.__w || []).catch(() => [])).filter(w => /stuck in/.test(w))).concat(log.console.filter(c => /stuck in/.test(c)));
  console.log(JSON.stringify(R)); await browser.close();
})();
