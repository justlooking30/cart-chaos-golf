// claude/paul-runover checks (Vs Paul): Daisy runs Paul over after his bad shot. SCEN=caught|escape|skip|skipescape. Forces Paul's shot to shank via paulPlan.
const { launch, shot } = require('./lib');
(async () => {
  const scen = process.env.SCEN || 'caught', wantEscape = scen === 'escape' || scen === 'skipescape', skip = scen === 'skip' || scen === 'skipescape';
  const { browser, page, log } = await launch(), R = { scen, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  await page.evaluate(() => { document.querySelector('.courseBtn[data-course=parkland]').click(); document.querySelector('.partnerBtn[data-partner=paul]').click(); $('startBtn').click(); });
  await page.waitForFunction(() => G.state === 'aim');
  await page.evaluate(esc => {
    window.__roEscape = esc; window.__w = []; const ow = console.warn; console.warn = function (...a) { __w.push(a.join(' ')); return ow.apply(console, a); };
    const op = paulPlan; window.paulPlan = () => { const p = op(); p.acc = .6; return p; }; // a guaranteed shank
    window.__tr = []; let last = ''; setInterval(() => { const ro = typeof RO !== 'undefined' && RO.e ? RO.e : null; const k = [G.state, G.pturn ? 'P' : '', PAUL.phase, ro ? ro.phase + (ro.escape ? ':esc' : ':hit') : '', G.enc ? G.enc.phase : ''].join('|'); if (k !== last) { last = k; __tr.push(k); } if (ro) window.__roSeen = { escape: ro.escape, tree: !!ro.tree, skipped: !!ro.skipped }; }, 25);
  }, wantEscape);
  R.ejectPresent = await page.evaluate(() => typeof ejectCheck === 'function');
  const before = await page.evaluate(() => ({ p: G.pstrokes, y: G.strokes }));
  await page.evaluate(() => { const c = CLUBS[G.club], d = d2(G.ball, H.pinV); G.aimYaw = smartAim(); hit(Math.min(1, d / c.carry), 0); });
  // my visit from Daisy: skip any ride with Space so we get to Paul quickly
  const t0 = Date.now(); let pressed = false, roStarted = false, p0 = null;
  while (Date.now() - t0 < 600000) {
    const s = await page.evaluate(() => ({ st: G.state, ph: G.enc && G.enc.phase, ro: typeof RO !== 'undefined' && RO.e ? RO.e.phase : null, pp: G.pstrokes }));
    if (s.st === 'cart' && /^rd_/.test(s.ph || '')) await page.keyboard.press('Space');
    if (s.ro && !roStarted) { roStarted = true; p0 = s.pp; await shot(page, `22_runover_${scen}_start`); }
    if (s.ro === 'chase' && skip && !pressed) { pressed = true; await page.waitForTimeout(500); await page.keyboard.press('Space'); }
    if (s.ro === 'wham') { if (!R.whamShot) { R.whamShot = 1; await shot(page, `22_runover_${scen}_wham`); } }
    if (roStarted && !s.ro && s.st !== 'paul') break;
    await page.waitForTimeout(150);
  }
  await page.waitForTimeout(1200);
  const tr = await page.evaluate(() => __tr), seen = await page.evaluate(() => window.__roSeen), after = await page.evaluate(() => ({ p: G.pstrokes, st: G.state, pt: G.pturn, ph: PAUL.phase, enc: !!G.enc, warns: __w.filter(w => /stuck in/.test(w)) }));
  const has = re => tr.some(k => re.test(k)), seqOk = res => { let i = -1; for (const re of res) { const j = tr.findIndex((k, n) => n > i && re.test(k)); if (j < 0) return false; i = j; } return true; };
  R.trace = tr; R.seen = seen; R.pstrokes = { before: before.p, atStart: p0, after: after.p };
  const paulShot = 1; // his own shot adds one stroke before the sequence starts
  ok('runover.triggered', roStarted && has(/\|warn:/), { seen });
  if (wantEscape) ok('branch.escape', seen && seen.escape && has(/hide:esc/) && !has(/wham/), { seen });
  else ok('branch.caught', seen && !seen.escape && (skip ? has(/fade:hit/) : seqOk([/warn:hit/, /chase:hit/, /wham:hit/, /out:hit/, /walk:hit/, /reach:hit/, /pull:hit/, /fade:hit/])), { seen });
  if (skip) ok('skip.spaceJumpsToFade', has(/fade:/) && !(wantEscape ? false : has(/wham/)), { trace: tr.filter(k => /ro|warn|chase|fade|hide|wham|finish/.test(k)).slice(0, 8) });
  const delta = after.p - before.p; // +1 his shot, +1 more when he is run over (even when skipped), nothing extra when he escapes
  ok(wantEscape ? 'penalty.none.onEscape' : 'penalty.plusOne.toPaul', delta === (wantEscape ? 1 : 2), { delta, before: before.p, after: after.p });
  ok('afterwards.backToPlay', !after.enc && (after.st === 'walk' || after.st === 'aim' || after.st === 'cart') && !after.ph.startsWith('ro'), after);
  // his next turn: take my shot and watch Paul play again
  await page.waitForFunction(() => G.state === 'aim' && !G.pturn, null, { timeout: 120000 }).catch(() => {});
  await page.evaluate(() => { window.__tr.length = 0; window.paulPlan = (() => { const o = Object.getPrototypeOf; return window.paulPlan; })(); });
  await page.evaluate(() => { window.__roEscape = true; const c = CLUBS[G.club], d = d2(G.ball, H.pinV); G.aimYaw = smartAim(); hit(Math.min(1, d / c.carry), 0); });
  const next = await page.waitForFunction(() => __tr.some(k => /\|P\|?|^paul/.test(k)) || G.pturn || PAUL.phase === 'cam' || PAUL.phase === 'swing', null, { timeout: 400000 }).then(() => true).catch(() => false);
  ok('paul.nextTurnStillComes', next, { tail: (await page.evaluate(() => __tr)).slice(0, 8) });
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = after.warns.concat(log.console.filter(c => /stuck in/.test(c)));
  console.log(JSON.stringify(R)); await browser.close();
})();
