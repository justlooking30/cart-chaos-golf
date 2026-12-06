// claude/range-hud-compact checks. DEVICE=<playwright device>|desktop, LAND=1 for landscape.
const { launch, shot } = require('./lib');
(async () => {
  const dn = process.env.DEVICE || 'iPhone 14', desktop = dn === 'desktop', land = process.env.LAND === '1';
  const tag = dn.replace(/\W+/g, '') + (land ? '_land' : '') + '_' + (process.env.GAME_ROOT || '').split('/').pop();
  const { browser, page, log } = await launch(desktop ? {} : { deviceName: dn });
  if (land) { const v = page.viewportSize(); await page.setViewportSize({ width: Math.max(v.width, v.height), height: Math.min(v.width, v.height) }); }
  const R = { device: dn, land, root: (process.env.GAME_ROOT || '').split('/').pop(), checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const rect = sel => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), op: +cs.opacity, vis: cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .05 && r.width > 0 && !e.closest('.hidden'), W: innerWidth, H: innerHeight }; }, sel);
  const tap = async sel => { const b = await rect(sel); if (!b || !b.vis) return false; const x = b.x + b.w / 2, y = b.y + b.h / 2; if (desktop) await page.mouse.click(x, y); else await page.touchscreen.tap(x, y); return true; };
  const overlaps = async sels => { const rs = []; for (const s of sels) { const i = await rect(s); if (i && i.vis) rs.push({ s, ...i }); } const o = []; for (let a = 0; a < rs.length; a++) for (let b = a + 1; b < rs.length; b++) { const A = rs[a], B = rs[b], ix = Math.min(A.r, B.r) - Math.max(A.x, B.x), iy = Math.min(A.b, B.b) - Math.max(A.y, B.y); if (ix > 2 && iy > 2) o.push([A.s, B.s, ix, iy]); } return { shown: rs.map(r => r.s), notInView: rs.filter(r => r.x < -1 || r.y < -1 || r.r > r.W + 1 || r.b > r.H + 1).map(r => r.s), overlaps: o }; };
  await page.waitForFunction(() => window.__golf);
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} }); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(800);
  await page.evaluate(() => startRange()); await page.waitForFunction(() => G.state === 'aim' && G.range, null, { timeout: 240000 }); await page.waitForTimeout(1800);
  const bar = await rect('#rangeHud'), more = await rect('#rMore'), club = await rect('#rClub'), quick = await rect('#rQuick'), big = await rect('#rangeHud .big'), last0 = await rect('#rLast');
  const lay = await overlaps(['#rangeHud', '#meterWrap', '#drinkBtn', '#tAimL', '#tAimR', '#tClub', '#tSwing', '#tl', '#tr']); await shot(page, `28_range_${tag}_start`);
  const txt0 = await page.evaluate(() => ({ club: document.getElementById('rClub').textContent, clubName: document.getElementById('clubName').textContent, quick: document.getElementById('rQuick').textContent }));
  if (!desktop) {
    ok('bar.slimOneRowInView', bar.vis && bar.h <= 56 && bar.x >= 0 && bar.r <= bar.W && bar.y >= 0, { bar });
    ok('bar.showsClubAndQuickStats', club.vis && quick.vis && more.vis && !big.vis && txt0.club === txt0.clubName && /Hit a ball/.test(txt0.quick), { txt0, club, quick, more, big });
    ok('bar.noOverlapWithControls', lay.notInView.length === 0 && lay.overlaps.length === 0, lay);
  } else {
    ok('desktop.cardUnchanged', bar.vis && big.vis && !more.vis && !club.vis && !quick.vis && last0.vis, { bar: [bar.w, bar.h], big: big.vis, more: more.vis, club: club.vis, last: last0.vis });
  }
  // a shot
  await page.evaluate(() => __golf.hit(0.8, 0)); await page.waitForFunction(() => G.rng.shots.length >= 1, null, { timeout: 280000 }).catch(() => {}); await page.waitForTimeout(1200);
  const q1 = await page.evaluate(() => ({ quick: document.getElementById('rQuick').textContent, flash: document.getElementById('rangeHud').classList.contains('flash'), last: document.getElementById('rLast').textContent.slice(0, 80), shots: G.rng.shots.length }));
  const lastR = await rect('#rLast'); await shot(page, `28_range_${tag}_flash`);
  const lay2 = await overlaps(['#rangeHud', '#rLast', '#meterWrap', '#drinkBtn']);
  if (!desktop) {
    ok('shot.quickStatsUpdateAndReadoutFlashes', q1.shots >= 1 && /carry/.test(q1.quick) && q1.flash && lastR.vis && /carry/.test(q1.last), { q1, lastR });
    ok('shot.readoutNotOverMeterOrDrink', !lay2.overlaps.some(o => o.includes('#rLast') && (o.includes('#meterWrap') || o.includes('#drinkBtn'))), lay2);
    await page.waitForFunction(() => !document.getElementById('rangeHud').classList.contains('flash') || +getComputedStyle(document.getElementById('rLast')).opacity < .05, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(800);
    const lf = await rect('#rLast'); ok('shot.readoutShrinksAway', !lf.vis || lf.op < .05, { lf });
    // popover
    const t1 = await tap('#rMore'); await page.waitForTimeout(500); const pop = await rect('#rangeHud .rPop'), pinfo = await page.evaluate(() => ({ open: document.getElementById('rangeHud').classList.contains('open'), shots: document.getElementById('rShots').textContent, long: document.getElementById('rLong').textContent, rows: document.querySelectorAll('#rList li').length, menu: !!document.getElementById('rMenu') })); const menuB = await rect('#rMenu'); await shot(page, `28_range_${tag}_popover`);
    ok('popover.showsStatsAndMenuInView', t1 && pinfo.open && pop.vis && pop.x >= 0 && pop.r <= pop.W && pop.b <= pop.H && +pinfo.shots >= 1 && menuB.vis && menuB.h >= 43.5 && menuB.b <= menuB.H, { pinfo, pop, menuB });
    await page.touchscreen.tap(bar.W / 2, bar.H * .6); await page.waitForTimeout(400); const closed = !(await page.evaluate(() => document.getElementById('rangeHud').classList.contains('open')));
    await tap('#rMore'); await page.waitForTimeout(300); const reopen = await page.evaluate(() => document.getElementById('rangeHud').classList.contains('open')); await tap('#rMenu'); await page.waitForTimeout(1200);
    const afterMenu = await page.evaluate(() => ({ state: G.state, range: G.range, open: document.getElementById('rangeHud').classList.contains('open') }));
    ok('popover.closesOutsideAndMenuLeaves', closed && reopen && afterMenu.state === 'title', { closed, reopen, afterMenu });
    // targets
    await page.evaluate(() => startRange()); await page.waitForFunction(() => G.state === 'aim' && G.range, null, { timeout: 240000 }).catch(() => {}); await page.waitForTimeout(1500);
    const small = []; for (const s of ['#rMore', '#tAimL', '#tAimR', '#tClub', '#tSwing', '#drinkBtn']) { const r = await rect(s); if (r && r.vis && Math.min(r.w, r.h) < 43.5) small.push(s + ' ' + r.w + 'x' + r.h); }
    ok('targets.atLeast44', small.length === 0, small);
    // club label follows CLUB
    await page.evaluate(() => { document.getElementById('tClub').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); await page.keyboard.press('KeyQ'); await page.waitForTimeout(600);
    const cl = await page.evaluate(() => ({ r: document.getElementById('rClub').textContent, c: document.getElementById('clubName').textContent })); ok('bar.clubLabelFollowsClub', cl.r === cl.c, cl);
  } else {
    ok('desktop.shotShowsFullReadout', q1.shots >= 1 && lastR.vis && /carry/.test(q1.last) && !(await rect('#rMore')).vis, { q1 });
  }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c));
  ok('noPageErrors', !R.errors.length && !R.frameErrors.length && !R.consoleErr.length, { errors: R.errors, frame: R.frameErrors, c: R.consoleErr });
  console.log(JSON.stringify(R)); await browser.close();
})().catch(e => { console.log(JSON.stringify({ crash: String(e).slice(0, 800) })); process.exit(2); });
