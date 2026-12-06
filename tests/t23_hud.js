// claude/mobile-hud-compact checks. DEVICE=<playwright device> or desktop. Run on the PR build and on the base build to compare HUD heights.
const { launch, shot } = require('./lib');
(async () => {
  const dn = process.env.DEVICE || 'iPhone 14', desktop = dn === 'desktop', tag = dn.replace(/\W+/g, '') + '_' + (process.env.GAME_ROOT || '').split('/').pop();
  const { browser, page, log } = await launch(desktop ? {} : { deviceName: dn }), R = { device: dn, root: (process.env.GAME_ROOT || '').split('/').pop(), checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const info = sel => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return { exists: false }; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); const vis = !e.closest('.hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .05 && r.width > 0 && r.height > 0; const cx = r.x + r.width / 2, cy = r.y + r.height / 2, top = document.elementFromPoint(Math.min(Math.max(cx, 0), innerWidth - 1), Math.min(Math.max(cy, 0), innerHeight - 1)); return { exists: true, vis, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), cx, cy, inView: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, tappable: !!top && (e === top || e.contains(top) || top.contains(e)), op: +cs.opacity }; }, sel);
  const overlaps = async sels => { const rs = []; for (const s of sels) { const i = await info(s); if (i.exists && i.vis) rs.push({ s, ...i }); } const o = []; for (let a = 0; a < rs.length; a++) for (let b = a + 1; b < rs.length; b++) { const A = rs[a], B = rs[b]; const ix = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x), iy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y); if (ix > 2 && iy > 2) o.push([A.s, B.s, ix, iy]); } return { shown: rs.map(r => r.s), notInView: rs.filter(r => !r.inView).map(r => r.s), overlaps: o }; };
  const tap = async sel => { const i = await info(sel); if (!i.exists || !i.vis) return false; if (desktop) await page.mouse.click(i.cx, i.cy); else await page.touchscreen.tap(i.cx, i.cy); return true; };
  const vw = await page.evaluate(() => ({ w: innerWidth, h: innerHeight })); R.viewport = vw;
  // 1. aim screen: the drink button vs the aim controls
  await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 180000 }); await page.waitForTimeout(1500);
  if (!desktop) { const lay = await overlaps(['#drinkBtn', '#tAimL', '#tAimR', '#tClub', '#tSwing', '#tl', '#tr', '#meterHelp']); await shot(page, `25_hud_${tag}_aim`); ok('aim.drinkButtonNoOverlap', lay.shown.includes('#drinkBtn') && lay.notInView.length === 0 && !lay.overlaps.some(o => o[0] === '#drinkBtn' || o[1] === '#drinkBtn') && lay.overlaps.length === 0, { lay, drink: await info('#drinkBtn') }); }
  // 2. Free Drive HUD
  await page.reload(); await page.waitForFunction(() => window.__golf); await page.evaluate(() => document.getElementById('driveBtn').click()); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 180000 }); await page.waitForTimeout(800);
  const intro0 = await page.evaluate(() => ({ text: document.getElementById('msg').textContent, op: +getComputedStyle(document.getElementById('msg')).opacity, msgT: G.msgT }));
  await shot(page, `25_hud_${tag}_drive_intro`); await page.waitForTimeout(2500);
  const hud = await info('#driveHud'), more = await info('#dMore'); R.driveHud = { h: hud.h, w: hud.w, y: hud.y, moreVisible: more.vis };
  const lay = await overlaps(['#driveHud', '#joyBase', '#tSprint', '#drinkBtn', '#dMore']); R.driveLayout = lay;
  if (!desktop) {
    ok('drive.hudSlim', hud.vis && hud.h <= 64 && hud.inView, { hudHeight: hud.h, viewport: vw });
    ok('drive.layoutNoOverlap', lay.notInView.length === 0 && lay.overlaps.filter(o => !(o.includes('#dMore') && o.includes('#driveHud'))).length === 0, lay);
    // 3. popover
    const t1 = await tap('#dMore'); await page.waitForTimeout(300); const open = await page.evaluate(() => document.getElementById('driveHud').classList.contains('open')); const items = { cam: await info('#dCam'), pax: await info('#dPax'), menu: await info('#dMenu') }; await shot(page, `25_hud_${tag}_popover`);
    const camBefore = await page.evaluate(() => DRV.camMode); await tap('#dCam'); await page.waitForTimeout(300); const camAfter = await page.evaluate(() => ({ cam: DRV.camMode, open: document.getElementById('driveHud').classList.contains('open') }));
    await tap('#dMore'); await page.waitForTimeout(300); const paxBefore = await page.evaluate(() => G.pax); await tap('#dPax'); await page.waitForTimeout(500); const paxAfter = await page.evaluate(() => ({ pax: G.pax, open: document.getElementById('driveHud').classList.contains('open') }));
    await tap('#dMore'); await page.waitForTimeout(300); const openAgain = await page.evaluate(() => document.getElementById('driveHud').classList.contains('open')); await page.touchscreen.tap(vw.w / 2, vw.h * .55); await page.waitForTimeout(300); const closedByOutside = !(await page.evaluate(() => document.getElementById('driveHud').classList.contains('open')));
    await tap('#dMore'); await page.waitForTimeout(300); await tap('#dMenu'); await page.waitForTimeout(800); const afterMenu = await page.evaluate(() => G.state);
    ok('popover.cameraPassengerMenuWork', t1 && open && Object.values(items).every(i => i.vis && i.inView && i.tappable) && camAfter.cam !== camBefore && !camAfter.open && paxAfter.pax !== paxBefore && !paxAfter.open && openAgain && closedByOutside && afterMenu === 'title', { open, items: Object.fromEntries(Object.entries(items).map(([k, v]) => [k, [v.vis, v.inView, v.tappable]])), camBefore, camAfter, paxBefore, paxAfter, closedByOutside, afterMenu });
    // 4. damage HUD while driving
    await page.evaluate(() => { DMG.on = true; document.getElementById('driveBtn').click(); }); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 180000 }); await page.waitForTimeout(1500);
    let tr = null; for (let i = 0; i < 60 && !tr; i++) { tr = await page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, trr, th] of ck.trees) if (th > 4 && trr > .3 && surfAt(tx, tz) !== 'water') return { tx, tz }; return null; }); if (!tr) await page.waitForTimeout(1000); }
    await page.evaluate(t => { cart.pos.set(t.tx, heightAt(t.tx, t.tz - 9), t.tz - 9); cart.h = 0; cart.v = 26; cart.vy = 0; DRV.air = 0; DRV.ejectCd = 0; }, tr); await page.waitForTimeout(2500); await page.evaluate(() => { cart.v = 0; cart.stall = 99; });
    const dmg = await info('#dmgHud'), lay2 = await overlaps(['#dmgHud', '#driveHud', '#dMore', '#drinkBtn', '#joyBase', '#tSprint']); await shot(page, `25_hud_${tag}_damage`);
    ok('damageHud.noOverlapWithNewBar', dmg.vis && !lay2.overlaps.some(o => (o[0] === '#dmgHud' || o[1] === '#dmgHud') && (o.includes('#driveHud') || o.includes('#dMore') || o.includes('#drinkBtn'))), { dmg: [dmg.vis, dmg.y, dmg.h], overlaps: lay2.overlaps });
  } else {
    ok('desktop.driveHudUnchanged', hud.vis && !more.vis, { hud: { h: hud.h, w: hud.w, y: hud.y }, moreVisible: more.vis });
  }
  // 5. intro text fades
  await page.reload(); await page.waitForFunction(() => window.__golf); await page.evaluate(() => document.getElementById('driveBtn').click()); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 180000 });
  await page.waitForFunction(() => /Free Drive/.test(document.getElementById('msg').textContent), null, { timeout: 30000 }).catch(() => {}); const m0 = await page.evaluate(() => ({ t: document.getElementById('msg').textContent.slice(0, 50), msgT: G.msgT }));
  const fadeOk = await page.waitForFunction(() => +getComputedStyle(document.getElementById('msg')).opacity < .05, null, { timeout: 90000 }).then(() => true).catch(() => false);
  ok(desktop ? 'desktop.introStillShows' : 'drive.introTextFades', desktop ? /Free Drive/.test(m0.t) : (/Free Drive/.test(m0.t) && fadeOk && m0.msgT <= 3.01), { m0, fadeOk, intro0 });
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = log.console.filter(c => /stuck in/.test(c));
  console.log(JSON.stringify(R)); await browser.close();
})();
