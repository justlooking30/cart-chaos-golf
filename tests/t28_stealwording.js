// claude/tap-steal-wording: the touch chase hint says "tap STEAL ...", desktop keeps its key wording. DEVICE=<playwright device>|desktop
const { launch, shot, waitState } = require('./lib');
(async () => {
  const dn = process.env.DEVICE || 'iPhone 14', desktop = dn === 'desktop', tag = dn.replace(/\W+/g, '') + '_' + (process.env.GAME_ROOT || '').split('/').pop();
  const { browser, page, log } = await launch(desktop ? {} : { deviceName: dn });
  const R = { device: dn, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  await page.evaluate(() => startGame()); await waitState(page, 'aim');
  await page.evaluate(() => { window.__ct = []; setInterval(() => { const e = G.enc; if (G.state === 'chase' || (e && /warn|hunt/.test(e.phase))) { const h = document.getElementById('chaseHelp'), r = document.getElementById('chaseHud').getBoundingClientRect(), s = document.getElementById('tSteal').getBoundingClientRect(); const t = h.textContent; if (!window.__ct.some(x => x.t === t)) window.__ct.push({ t, ph: e && e.phase, hud: [r.left, r.top, r.right, r.bottom].map(Math.round), steal: [s.left, s.top, s.right, s.bottom].map(Math.round), W: innerWidth, H: innerHeight, touch: document.body.classList.contains('touch') }); } }, 100); });
  await page.evaluate(() => __golf.hit(0.9, -0.25)); await waitState(page, 'chase');
  await page.waitForFunction(() => G.enc && G.enc.phase === 'hunt', null, { timeout: 200000 }).catch(() => {}); await page.waitForTimeout(1500); await shot(page, `29_steal_${tag}_hunt`);
  await page.waitForTimeout(1500);
  const ct = await page.evaluate(() => window.__ct), ph = await page.evaluate(() => ({ ph: G.enc && G.enc.phase, txt: document.getElementById('chaseHelp').textContent, steal: !document.getElementById('stealPrompt').classList.contains('hidden') }));
  R.ct = ct;
  if (!desktop) {
    ok('touch.hintSaysTapSteal', ct.some(x => /tap STEAL to take her cart while it's slow/.test(x.t)) && !ct.some(x => /· STEAL her cart/.test(x.t)), ct.map(x => x.t));
    ok('touch.noKeyWordingLeft', !ct.some(x => /\(E\)|Press E|\bE\b/.test(x.t)), ct.map(x => x.t));
    const h = ct.find(x => /tap STEAL/.test(x.t)) || ct[0]; ok('touch.hudInViewAndStealButtonVisible', !!h && h.hud[0] >= 0 && h.hud[2] <= h.W && h.hud[3] <= h.H && h.steal[2] > h.steal[0], h);
  } else {
    ok('desktop.wordingUnchanged', ct.length > 0 && ct.every(x => !/tap STEAL/i.test(x.t)) && ct.some(x => /steal/i.test(x.t)), ct.map(x => x.t));
  }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c));
  ok('noPageErrors', !R.errors.length && !R.frameErrors.length && !R.consoleErr.length, { errors: R.errors, frame: R.frameErrors, c: R.consoleErr });
  console.log(JSON.stringify(R)); await browser.close();
})().catch(e => { console.log(JSON.stringify({ crash: String(e).slice(0, 800) })); process.exit(2); });
