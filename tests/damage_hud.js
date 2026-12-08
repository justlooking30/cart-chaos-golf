// Damage meter placement (#114): in every state that shows it (golf aim, flight, range, chase, Free Drive) on phone portrait / SE / landscape phone / iPad / desktop at
// Normal, Large and XL text, the strip sits at the top-left edge, never over the ball / pin / cart / central play corridor, never over another HUD element, never off screen.
//   node tests/damage_hud.js [quick]      (quick = Normal text only, no chase)   VP=<0-4> runs a single viewport (so they can run in parallel)
const { chromium } = require('playwright'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const QUICK = process.argv[2] === 'quick', DRIVE_ONLY = process.argv.includes('drive'); // 'drive' = just the Free Drive section (with a challenge toast and an eject)
const VPS = [['phone 390x844', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['SE 375x667', { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true }],
  ['landscape 844x390', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }], ['iPad 820x1180', { viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true }], ['desktop 1280x720', { viewport: { width: 1280, height: 720 } }]];
const inter = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
const OTHERS = ['tl', 'tr', 'meterWrap', 'chaseHud', 'rangeHud', 'drinkBtn', 'bagBtn', 'bagPanel', 'tAimL', 'tAimR', 'tClub', 'tSwing', 'tSprint', 'tSteal', 'driveHud', 'hcBar', 'hcNote', 'chTT', 'chHint', 'chToast', 'stealPrompt'];
async function probe(page) {
  return page.evaluate(ids => {
    const vis = e => { if (!e || e.classList.contains('hidden')) return false; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .1) return false; const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
    const box = e => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
    const d = document.getElementById('dmgHud'); const shown = vis(d); const W = innerWidth, Hh = innerHeight;
    const pts = {}; if (typeof project === 'function' && H && G.state !== 'drive') { const b = project(G.ball), p = project(H.pinV); if (!b.behind) pts.ball = [b.x, b.y]; if (!p.behind) pts.pin = [p.x, p.y]; }
    if (G.state === 'drive') { const c = project(cart.group.position); if (!c.behind) pts.cart = [c.x, c.y]; }
    const others = {}; for (const id of ids) { const e = document.getElementById(id); if (e && e !== d && vis(e)) others[id] = box(e); }
    return { shown, r: shown ? box(d) : null, W, Hh, pts, others, open: d.classList.contains('dmgOpen'), state: G.state, rep: vis(document.getElementById('dmgRepair')) && box(document.getElementById('dmgRepair')) };
  }, OTHERS);
}
function check(tag, P, needShown = true) {
  if (!P.shown) { ok(!needShown, `${tag}: strip is showing`); return; }
  const r = P.r, W = P.W, Hh = P.Hh, bad = [];
  if (r.left < -.5 || r.top < -.5 || r.right > W + .5 || r.bottom > Hh + .5) bad.push('off screen');
  if (r.top > Hh * .4 || r.left > W * .5) bad.push('not at the top-left edge');
  const corridor = { left: W * .4, right: W * .6, top: Hh * .25, bottom: Hh * .8 }; if (inter(r, corridor)) bad.push('in the central play corridor');
  for (const [k, [x, y]] of Object.entries(P.pts)) if (x > r.left - 14 && x < r.right + 14 && y > r.top - 14 && y < r.bottom + 14) bad.push('over the ' + k);
  for (const [k, o] of Object.entries(P.others)) if (inter(r, o)) bad.push('overlaps #' + k);
  ok(!bad.length, `${tag}: strip ${[r.left, r.top, r.right, r.bottom].map(Math.round)} ${P.open ? '(open)' : '(resting)'}${bad.length ? ' PROBLEM: ' + bad.join(', ') : ''}`);
}
const hurt = page => page.evaluate(() => { DMG.on = true; DMG.cart = 55; DMG.who.daisy.lvl = 40; DMG.who.player.lvl = 25; DMG.hudAt = performance.now(); DMG.lastTot = 0; });
const settle = page => page.evaluate(() => { DMG.cart = 55; DMG.who.daisy.lvl = 40; DMG.who.player.lvl = 25; DMG.lastTot = DMG.cart + DMG.who.daisy.lvl + DMG.who.player.lvl; DMG.hudAt = 0; });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [tag, opt] of VPS.filter((_, i) => process.env.VP === undefined || +process.env.VP === i)) {
    const page = await (await browser.newContext({ ...opt, deviceScaleFactor: 1 })).newPage(); page.setDefaultTimeout(240000); const errs = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) errs.push(m.text()); });
    await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
    await page.addInitScript(() => { try { localStorage.setItem('ccg-swing-tut', '1'); localStorage.setItem('ccg-damage', '1'); localStorage.setItem('ccg-adult-crash', '1'); } catch (e) {} });
    await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
    await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
    if (!DRIVE_ONLY) for (const ts of QUICK ? ['normal'] : ['normal', 'large', 'xl']) {
      await page.evaluate(k => { setTextSize(k, false); G.state = 'aim'; G.meter.phase = 0; }, ts);
      await hurt(page); await page.waitForTimeout(700); check(`${tag} ${ts} golf aim, damage just changed`, await probe(page));
      await settle(page); await page.waitForTimeout(500); check(`${tag} ${ts} golf aim, resting`, await probe(page));
      await hurt(page); await page.evaluate(() => bagToggle(true)); await page.waitForTimeout(600); const Pb = await probe(page); check(`${tag} ${ts} golf aim with the bag open`, Pb); await page.evaluate(() => bagToggle(false));
      // flight
      await page.evaluate(() => { G.club = 0; hit(.7, 0); }); await page.waitForTimeout(900); await hurt(page); await page.waitForTimeout(300); const Pf = await probe(page); check(`${tag} ${ts} golf flight`, Pf);
      await page.waitForFunction(() => G.state !== 'flight', null, { timeout: 120000 }).catch(() => {}); 
      await page.evaluate(() => { G.enc = null; startHole(); }); await page.waitForFunction(() => G.state === 'aim');
    }
    // range
    if (!DRIVE_ONLY) { await page.evaluate(() => { setTextSize('xl', false); startRange(); }); await page.waitForFunction(() => G.range && G.state === 'aim'); await hurt(page); await page.waitForTimeout(700); check(`${tag} xl range`, await probe(page));
    await page.evaluate(() => exitRange()); await page.waitForTimeout(300); }
    // Free Drive (with the speed column)
    for (const ts of QUICK ? ['normal'] : ['normal', 'xl']) {
      await page.evaluate(k => { setTextSize(k, false); startDrive(); }, ts); await page.waitForFunction(() => G.state === 'drive'); await hurt(page); await page.keyboard.down('KeyW'); await page.waitForTimeout(1500); await page.keyboard.up('KeyW'); await hurt(page); await page.waitForTimeout(500);
      await page.evaluate(() => chToast('Unlocked: test!', 'icon name complete. blurb here')); await page.waitForTimeout(700);
      check(`${tag} ${ts} Free Drive, damage just changed + challenge toast`, await probe(page));
      await page.evaluate(() => { try { ejectStart(30, 'tree'); } catch (e) { window.__ejErr = String(e); } }); await hurt(page); await page.evaluate(() => chToast('Unlocked: again!', 'second toast')); await page.waitForTimeout(900);
      check(`${tag} ${ts} Free Drive, during an eject + toast`, await probe(page)); await page.waitForTimeout(2500); await settle(page); await page.waitForTimeout(500); check(`${tag} ${ts} Free Drive, resting`, await probe(page));
      await page.evaluate(() => { document.getElementById('dMenu').click(); }); await page.waitForTimeout(500);
      if (await page.evaluate(() => G.state === 'drive')) await page.keyboard.press('Escape');
      await page.waitForFunction(() => G.state !== 'drive', null, { timeout: 20000 }).catch(() => {});
    }
    // chase (a real bad shot brings Daisy)
    if (!QUICK && !DRIVE_ONLY) {
      await page.evaluate(() => { setTextSize('xl', false); G.course = 'parkland'; G.hole = 0; startGame(); }); await page.waitForFunction(() => G.state === 'aim');
      await page.evaluate(() => hit(.9, -.25)); await page.waitForFunction(() => G.state === 'chase', null, { timeout: 200000 }).catch(() => {});
      if (await page.evaluate(() => G.state === 'chase')) { await hurt(page); await page.waitForTimeout(800); check(`${tag} xl chase`, await probe(page)); } else ok(false, `${tag}: never reached the chase state`);
    }
    ok(!errs.length, `${tag}: no JS errors ${errs.slice(0, 2)}`); await page.context().close();
  }
  await browser.close(); process.exit(fails ? 1 : 0);
})();
