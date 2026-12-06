// claude/hud-cleanup checks. DEVICE=<playwright device>|desktop, LAND=1 swaps the viewport to landscape for phones.
const { launch, shot } = require('./lib');
(async () => {
  const dn = process.env.DEVICE || 'iPhone 14', desktop = dn === 'desktop', land = process.env.LAND === '1';
  const tag = dn.replace(/\W+/g, '') + (land ? '_land' : '') + '_' + (process.env.GAME_ROOT || '').split('/').pop();
  const { browser, page, log } = await launch(desktop ? {} : { deviceName: dn });
  if (land) { const v = page.viewportSize(); await page.setViewportSize({ width: Math.max(v.width, v.height), height: Math.min(v.width, v.height) }); }
  const R = { device: dn, land, root: (process.env.GAME_ROOT || '').split('/').pop(), checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const reload = async (ls) => { await page.evaluate(ls => { try { localStorage.clear(); for (const [k, v] of Object.entries(ls || {})) localStorage.setItem(k, v); } catch (e) {} }, ls); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(800); };
  const goDrive = async () => { await page.evaluate(() => document.getElementById('driveBtn').click()); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 240000 }); await page.waitForTimeout(900); };
  const allDone = JSON.stringify({ done: { splash: 1, bigair: 1, tonup: 1, stunt: 1, fish: 1, survivor: 1, lap: 1 }, sel: { radio: 0, horn: 0, paint: 0, trail: 1 }, tt: {}, name: 'Tst', best: { air: 0, mph: 0 }, ghost: {} });
  const rect = sel => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { x: Math.round(r.left), y: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), vis: cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .05 && r.width > 0 && !e.closest('.hidden') && !e.closest('[hidden]'), W: innerWidth, H: innerHeight }; }, sel);
  const tap = async sel => { const b = await rect(sel); if (!b || !b.vis) return false; const x = b.x + b.w / 2, y = b.y + b.h / 2; if (desktop) await page.mouse.click(x, y); else await page.touchscreen.tap(x, y); return true; };
  // visible HUD elements overlapping the centre box (middle 36% x 36% of the screen); overlays that are meant to be modal are excluded by the caller
  const centre = () => page.evaluate(() => { const W = innerWidth, H = innerHeight, cx0 = W * .32, cx1 = W * .68, cy0 = H * .32, cy1 = H * .68, out = []; document.querySelectorAll('body *').forEach(e => { if (e.tagName === 'CANVAS' || e.tagName === 'SCRIPT' || e.tagName === 'STYLE') return; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .05 || cs.pointerEvents === 'none' && !e.textContent.trim()) return; if (!['fixed', 'absolute'].includes(cs.position)) return; const r = e.getBoundingClientRect(); if (r.width < 8 || r.height < 8 || r.width > W * .98 && r.height > H * .98) return; if (e.closest('.hidden,[hidden]')) return; const bg = cs.backgroundColor, hasBg = bg && !/rgba\(0, 0, 0, 0\)/.test(bg) || cs.backgroundImage !== 'none', hasText = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()); if (!hasBg && !hasText && !e.matches('button,kbd')) return; const ix = Math.min(r.right, cx1) - Math.max(r.left, cx0), iy = Math.min(r.bottom, cy1) - Math.max(r.top, cy0); if (ix > 6 && iy > 6) out.push((e.id ? '#' + e.id : e.tagName.toLowerCase() + '.' + (e.className || '').toString().split(' ')[0]) + ' ' + [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)].join(',') + ' "' + (e.textContent || '').trim().slice(0, 24) + '"'); }); return out; });
  const smallTargets = () => page.evaluate(() => { const out = []; document.querySelectorAll('button,a,input,select,[role=button],[role=switch],[role=tab]').forEach(e => { const cs = getComputedStyle(e), r = e.getBoundingClientRect(); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .05 || r.width === 0 || e.closest('.hidden,[hidden]') || e.closest('.overlay.hidden')) return; if (r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight) return; if (Math.min(r.width, r.height) < 43.5) out.push((e.id ? '#' + e.id : e.className ? '.' + e.className.toString().split(' ')[0] : e.tagName) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' "' + (e.textContent || '').trim().slice(0, 18) + '"'); }); return out; });
  await page.waitForFunction(() => window.__golf);
  // ---------- 1. Free Drive centre empty ----------
  await reload({ 'ccg-chal': allDone }); await goDrive(); await page.waitForTimeout(6500);
  const c1 = await centre(); await shot(page, `27_hc_${tag}_drive`);
  ok('freeDrive.nothingPersistentInCentre', c1.length === 0, { c1 });
  const st1 = await smallTargets(); R.freeDriveSmall = st1;
  if (!desktop) ok('freeDrive.targetsAtLeast44', st1.length === 0, st1);
  // ---------- 2. Menu contents ----------
  const mb = await rect('#dMore'); const tapped = await tap('#dMore'); await page.waitForTimeout(500);
  const menu = await page.evaluate(() => [...document.querySelectorAll('#hcBar .dBtns button')].filter(b => { const cs = getComputedStyle(b), r = b.getBoundingClientRect(); return cs.display !== 'none' && r.width > 0 && !b.hidden; }).map(b => b.textContent.trim())); await shot(page, `27_hc_${tag}_menu`);
  const need = ['Camera', 'Passenger', 'Goals', 'Radio', 'Horn', 'Exit'], missing = need.filter(n => !menu.some(m => new RegExp(n, 'i').test(m)));
  const mr = await rect('#hcBar .dBtns'); const stMenu = await smallTargets();
  ok('menu.holdsCameraPassengerGoalsRadioHornExit', tapped && missing.length === 0 && mb && /Menu/.test(await page.evaluate(() => document.getElementById('dMore').textContent)) && mr.x >= 0 && mr.r <= mr.W && mr.b <= mr.H, { menu, missing, popover: mr });
  if (!desktop) ok('menu.targetsAtLeast44', stMenu.length === 0, stMenu);
  // camera, passenger actually work
  const cam0 = await page.evaluate(() => DRV.camMode), pax0 = await page.evaluate(() => G.pax);
  await tap('#dCam'); await page.waitForTimeout(300); await tap('#dMore'); await page.waitForTimeout(300); await tap('#dPax'); await page.waitForTimeout(400);
  const cam1 = await page.evaluate(() => DRV.camMode), pax1 = await page.evaluate(() => G.pax);
  ok('menu.cameraAndPassengerWork', cam0 !== cam1 && pax0 !== pax1, { cam0, cam1, pax0, pax1 });
  // goals from the menu
  await tap('#dMore'); await page.waitForTimeout(300); const g1 = await tap('#dChal'); await page.waitForTimeout(700);
  const goals = await page.evaluate(() => { const p = document.getElementById('chPanel'), r = p.getBoundingClientRect(), tabs = [...p.querySelectorAll('.hcTabs button')].map(b => { const q = b.getBoundingClientRect(); return { t: b.textContent, x: Math.round(q.left), r: Math.round(q.right), y: Math.round(q.top), b: Math.round(q.bottom), w: Math.round(q.width), h: Math.round(q.height) }; }), cl = document.getElementById('chClose').getBoundingClientRect(); return { open: p.classList.contains('open'), tabs, close: { x: Math.round(cl.left), r: Math.round(cl.right), y: Math.round(cl.top), b: Math.round(cl.bottom) }, W: innerWidth, H: innerHeight }; });
  await shot(page, `27_hc_${tag}_goals`);
  const tabsFit = goals.tabs.length === 3 && goals.tabs.every(t => t.x >= 0 && t.r <= goals.W && t.y >= 0 && t.b <= goals.H && t.h >= 43.5 && t.w >= 43.5) && goals.close.x >= 0 && goals.close.r <= goals.W && goals.close.b <= goals.H;
  const tabsSw = []; for (const i of [1, 2, 0]) { await page.evaluate(i => document.querySelectorAll('#chPanel .hcTabs button')[i].click(), i); await page.waitForTimeout(200); tabsSw.push(await page.evaluate(() => [...document.querySelectorAll('#chPanel .hcPane')].map(p => !p.hidden).join())); }
  ok('goals.tabsFitAndSwitch', g1 && goals.open && tabsFit && new Set(tabsSw).size === 3, { goals, tabsSw });
  if (!desktop) { const stG = await smallTargets(); ok('goals.targetsAtLeast44', stG.length === 0, stG); }
  await tap('#chClose'); await page.waitForTimeout(400);
  // ---------- 3. toasts ----------
  await reload({}); await goDrive(); await page.evaluate(() => { HC.reset(); }); await page.waitForTimeout(500);
  await page.evaluate(() => { chComplete('tonup'); }); await page.waitForTimeout(1500);
  const t1 = await rect('#chToast'); const tt1 = await page.evaluate(() => ({ txt: document.getElementById('chToast').textContent, show: document.getElementById('chToast').classList.contains('show') })); await shot(page, `27_hc_${tag}_toast`);
  const topLeft = t1 && t1.vis && t1.x < t1.W * .4 && t1.y < t1.H * .35;
  await page.waitForTimeout(3500); await page.evaluate(() => { CHS.done = {}; chComplete('tonup'); chToast('Unlocked: Nitro Burst!', 'x'); }); await page.waitForTimeout(3500); const again = await page.evaluate(() => ({ show: document.getElementById('chToast').classList.contains('show'), q: HC.queue.length, shown: [...HC.shown] }));
  ok('toasts.topLeftAndNotRepeated', topLeft && tt1.show && /unlocked/i.test(tt1.txt) && !again.show && again.q === 0 && again.shown.length === 1, { t1, tt1, again });
  // ---------- 4. Daisy bubble + Quiet Daisy ----------
  await page.evaluate(() => { cart.v = 0; HC.lastNon = 0; }); await page.waitForTimeout(500);
  await page.evaluate(() => say('Hello driver, nice day for a drive around the park!', 4)); await page.waitForTimeout(900);
  const b1 = await rect('#bubble'); const btxt = await page.evaluate(() => document.getElementById('bubbleText').textContent); await shot(page, `27_hc_${tag}_bubble`);
  ok('bubble.topLeftShortAndFixedSlot', b1 && b1.vis && b1.x < b1.W * .4 && b1.y < b1.H * .4 && btxt.length <= 50, { b1, btxt });
  // quiet daisy: set in settings from the title
  await page.evaluate(() => { exitDrive(); }); await page.waitForFunction(() => G.state === 'title'); await page.evaluate(() => document.querySelector('[data-open=settingsSheet]').click()); await page.waitForTimeout(400);
  const qBefore = await page.evaluate(() => document.getElementById('quietBtn').textContent); await page.evaluate(() => document.getElementById('quietBtn').click()); const qAfter = await page.evaluate(() => ({ t: document.getElementById('quietBtn').textContent, q: HC.quiet, ls: localStorage.getItem('ccg-quiet') })); await shot(page, `27_hc_${tag}_settings`);
  await page.evaluate(() => document.querySelector('#settingsSheet .sheetClose').click()); await goDrive(); await page.evaluate(() => { cart.v = 0; HC.lastNon = 0; document.getElementById('bubble').classList.add('hidden'); });
  await page.evaluate(() => say(RIDE_LINES.idle[0], 3)); await page.waitForTimeout(700); const quietVis = await page.evaluate(() => !document.getElementById('bubble').classList.contains('hidden'));
  await page.evaluate(() => say('Careful, the cigar is lit!', 3)); await page.waitForTimeout(700); const essVis = await page.evaluate(() => !document.getElementById('bubble').classList.contains('hidden'));
  await page.evaluate(() => { HC.quiet = false; HC.lastNon = 0; document.getElementById('bubble').classList.add('hidden'); say(RIDE_LINES.idle[0], 3); }); await page.waitForTimeout(700); const loudVis = await page.evaluate(() => !document.getElementById('bubble').classList.contains('hidden'));
  ok('quietDaisy.worksAndPersists', qBefore === 'Off' && qAfter.t === 'On' && qAfter.q && qAfter.ls === '1' && !quietVis && essVis && loudVis, { qBefore, qAfter, quietVis, essVis, loudVis });
  // ---------- 5. drink button / menu ----------
  await page.evaluate(() => { cart.v = 0; }); await page.waitForTimeout(600); const d0 = await rect('#drinkBtn'); const d0cls = await page.evaluate(() => document.body.classList.contains('hcNoDrink'));
  await page.evaluate(() => { cart.v = 10; }); await page.waitForTimeout(600); const d1 = await rect('#drinkBtn'); const d1cls = await page.evaluate(() => document.body.classList.contains('hcNoDrink'));
  await page.evaluate(() => { cart.v = 0; ttStartFromTitle ? 0 : 0; ttStart('fairway'); }); await page.evaluate(() => { if (CH.hold === 'fly') chFlyEnd(); }); await page.waitForTimeout(800); const d2 = await rect('#drinkBtn'); const d2cls = await page.evaluate(() => document.body.classList.contains('hcNoDrink'));
  const centreTT = await centre(); await shot(page, `27_hc_${tag}_trial`);
  await page.evaluate(() => { ttStop(); cart.v = 0; }); await page.waitForTimeout(800);
  ok('drinkButton.hidesFastAndInTrial', d0 && d0.vis && !d0cls && (!d1 || !d1.vis) && d1cls && (!d2 || !d2.vis) && d2cls, { d0: d0 && d0.vis, d0cls, d1: d1 && d1.vis, d1cls, d2: d2 && d2.vis, d2cls });
  ok('trial.nothingPersistentInCentre', centreTT.length === 0, { centreTT });
  // drink menu pauses, fits, Back to driving
  await page.evaluate(() => { cart.v = 0; cart.pos.y += 0; }); await page.waitForTimeout(500);
  const open = await tap('#drinkBtn'); await page.waitForTimeout(900); const dm = await page.evaluate(() => { const m = document.getElementById('drinkMenu'), p = m.querySelector('.panel').getBoundingClientRect(), c = document.getElementById('drinkCancel').getBoundingClientRect(); return { open: G.drinksMenu && !m.classList.contains('hidden'), panel: [Math.round(p.left), Math.round(p.top), Math.round(p.right), Math.round(p.bottom)], cancel: [Math.round(c.left), Math.round(c.top), Math.round(c.right), Math.round(c.bottom)], cancelTxt: document.getElementById('drinkCancel').textContent, W: innerWidth, H: innerHeight, scroll: m.querySelector('.panel').scrollHeight > m.querySelector('.panel').clientHeight + 2, n: document.querySelectorAll('#drinkList button').length }; }); await shot(page, `27_hc_${tag}_drinkmenu`);
  const stD = await smallTargets();
  const pos0 = await page.evaluate(() => [cart.pos.x, cart.pos.z, CH.clock]); await page.waitForTimeout(2500); const pos1 = await page.evaluate(() => [cart.pos.x, cart.pos.z, CH.clock]);
  const fit = dm.panel[0] >= 0 && dm.panel[2] <= dm.W && dm.panel[1] >= 0 && dm.panel[3] <= dm.H && dm.cancel[3] <= dm.H && !dm.scroll;
  ok('drinkMenu.pausesFitsHasBackToDriving', open && dm.open && /Back to driving/.test(dm.cancelTxt) && fit && pos1[2] === pos0[2], { dm, pos0, pos1, fit });
  if (!desktop) ok('drinkMenu.targetsAtLeast44', stD.length === 0, stD);
  await tap('#drinkCancel'); await page.waitForTimeout(600); const back = await page.evaluate(() => ({ open: G.drinksMenu, state: G.state, clock: CH.clock })); ok('drinkMenu.backToDrivingResumes', !back.open && back.state === 'drive' && back.clock > pos1[2], { back, pos1 });
  // ---------- 6. first-time hint shows once ----------
  await page.evaluate(() => { exitDrive(); }); await page.waitForFunction(() => G.state === 'title'); await reload({}); await goDrive(); await page.waitForTimeout(1800);
  const h1 = await page.evaluate(() => ({ hint: document.getElementById('hcHint').classList.contains('on'), leg: document.getElementById('hcLegend').classList.contains('on'), touch: document.body.classList.contains('touch'), lsH: localStorage.getItem('ccg-hc-hint1'), lsK: localStorage.getItem('ccg-hc-keys1') })); await shot(page, `27_hc_${tag}_firsthint`);
  await page.evaluate(() => { exitDrive(); }); await page.waitForFunction(() => G.state === 'title'); await goDrive(); await page.waitForTimeout(1800);
  const h2 = await page.evaluate(() => ({ hint: document.getElementById('hcHint').classList.contains('on'), leg: document.getElementById('hcLegend').classList.contains('on') }));
  ok('firstTimeHint.showsOnce', (h1.touch ? h1.hint : h1.leg) && !h2.hint && !h2.leg, { h1, h2 });
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404|goals layout/.test(c)); R.goalsLayoutErr = log.console.filter(c => /goals layout/.test(c)); R.warnStuck = log.console.filter(c => /stuck in|watchdog/i.test(c));
  ok('noPageErrors', !R.errors.length && !R.frameErrors.length && !R.consoleErr.length && !R.goalsLayoutErr.length, { errors: R.errors, frame: R.frameErrors, consoleErr: R.consoleErr, goalsLayoutErr: R.goalsLayoutErr });
  console.log(JSON.stringify(R)); await browser.close();
})().catch(e => { console.log(JSON.stringify({ crash: String(e).slice(0, 800) })); process.exit(2); });
