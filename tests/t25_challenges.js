// claude/drive-challenges. SCEN=unlock|persist|lap|eject|extras|title|goals  (DEVICE=<playwright device> for title/goals)
const { launch, shot, waitState } = require('./lib');
(async () => {
  const sc = process.env.SCEN || 'unlock', dn = process.env.DEVICE || '', tag = sc + (dn ? '_' + dn.replace(/\W+/g, '') : '');
  const { browser, context, page, log } = await launch(dn ? { deviceName: dn } : {});
  const R = { scen: sc, device: dn || 'desktop', checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const go = async () => { await page.evaluate(() => document.getElementById('driveBtn').click()); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 240000 }); await page.waitForTimeout(600); };
  const fresh = async () => { await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} }); await page.reload(); await page.waitForFunction(() => window.__golf); };
  const flat = () => page.evaluate(() => { // a clear patch: drop the cart somewhere with no trees/water nearby
    const h = (x, z) => heightAt(x, z); return { x: 0, z: 10, y: h(0, 10) }; });
  const place = (x, z, v = 0, hdg = 0) => page.evaluate(([x, z, v, hdg]) => { cart.pos.set(x, heightAt(x, z), z); cart.h = hdg; cart.v = v; cart.vy = 0; DRV.air = 0; DRV.ejectCd = 0; cart.group.position.copy(cart.pos); }, [x, z, v, hdg]);
  const fly = () => page.evaluate(() => { if (CH.hold === 'fly') chFlyEnd(); });
  const done = () => page.evaluate(() => Object.keys(CHS.done));
  await page.waitForFunction(() => window.__golf);
  if (sc === 'unlock' || sc === 'persist') {
    await fresh(); await go(); const found = {};
    // tonup: 100 mph
    await place(0, 10, 55, 0); await page.waitForTimeout(1500); found.tonup = (await done()).includes('tonup');
    // bigair: drop from 60 m (>3 s airtime) and land
    await page.evaluate(() => { cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 70; cart.v = 5; cart.vy = 0; }); await page.waitForFunction(() => CHS.done.bigair, null, { timeout: 90000 }).catch(() => {}); found.bigair = (await done()).includes('bigair');
    await page.waitForTimeout(3000);
    // stunt: 3 landings inside 20 s
    for (let i = 0; i < 4; i++) { await place(0, 10, 5, 0); await page.evaluate(() => { cart.pos.y += 9; }); await page.waitForTimeout(2200); } found.stunt = (await done()).includes('stunt');
    // fish: the caught() hook
    await page.evaluate(() => { try { caught({ name: 'Bass', junk: false, w: 3, val: 10 }); } catch (e) { window.__fishErr = String(e); } }); found.fish = (await done()).includes('fish'); R.fishErr = await page.evaluate(() => window.__fishErr || null);
    // splash: really drive into water -> DRV.boat; fall back to setting the flag one frame
    const sea = await page.evaluate(() => { const c = G.course; for (let r = 40; r < 900; r += 12) for (let a = 0; a < 6.28; a += .3) { const x = Math.sin(a) * r, z = Math.cos(a) * r; if (surfAt(x, z) === 'water') return { x, z, c }; } return null; });
    R.sea = sea; if (sea) { await place(sea.x, sea.z, 4, 0); await page.waitForTimeout(3000); } found.splash = (await done()).includes('splash');
    if (!found.splash) { await page.evaluate(() => { DRV.boat = true; }); await page.waitForTimeout(800); found.splash = (await done()).includes('splash'); R.splashByFlag = true; }
    // survivor: eject at 60+ mph into a tree, then walk away
    await page.evaluate(() => { DRV.boat = false; }); await place(0, 10, 0, 0);
    let tr = await page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, trr, th] of ck.trees) if (th > 4 && trr > .3 && surfAt(tx, tz) !== 'water' && Math.abs(tx) < 400) return { tx, tz }; return null; });
    if (tr) { await page.evaluate(t => { cart.pos.set(t.tx, heightAt(t.tx, t.tz - 80), t.tz - 80); cart.h = 0; cart.v = 34; cart.vy = 0; DRV.air = 0; DRV.ejectCd = 0; }, tr); await page.waitForFunction(() => CHS.done.survivor, null, { timeout: 240000 }).catch(() => {}); }
    found.survivor = (await done()).includes('survivor');
    // lap is covered by SCEN=lap; here finish by teleport through the gates for the lap unlock
    await page.evaluate(() => { ttStart('fairway'); }); await fly(); await page.waitForTimeout(500);
    for (let i = 0; i < 9; i++) { const g = await page.evaluate(() => { const t = TT.run; if (!t) return null; t.count = 0; return TT.gates[t.next] ? { x: TT.gates[t.next].x, z: TT.gates[t.next].z } : null; }); if (!g) break; await place(g.x, g.z, 6, 0); await page.waitForTimeout(700); }
    await page.waitForTimeout(800); found.lap = (await done()).includes('lap');
    R.found = found; ok('unlock.all7', Object.values(found).every(Boolean) && Object.keys(found).length === 7, found);
    const toasts = await page.evaluate(() => ({ n: CHAL.filter(c => chDone(c.id)).length, tot: CHAL.length, saved: JSON.parse(localStorage.getItem('ccg-chal')).done })); R.toasts = toasts;
    ok('unlock.savedToLocalStorage', Object.keys(toasts.saved).length === Object.keys(found).filter(k => found[k]).length, toasts);
    if (sc === 'persist') {
      const before = await done(); await page.reload(); await page.waitForFunction(() => window.__golf); const after = await page.evaluate(() => ({ done: Object.keys(CHS.done), has: ['radio', 'horn', 'nitro', 'paint', 'rod', 'replay', 'trail'].map(k => chHas(k)), name: CHS.name, best: CHS.best }));
      ok('persist.afterReload', before.length >= 7 && after.done.length === before.length && after.has.every(Boolean), { before, after });
      await go(); const quick = await page.evaluate(() => [...document.querySelectorAll('#chQuick button')].map(b => b.id + ':' + getComputedStyle(b).display)); ok('persist.quickButtonsShown', quick.length >= 3, quick);
    }
  }
  if (sc === 'lap') {
    await fresh(); await go(); await page.evaluate(() => { ttStart('fairway'); });
    const flyHold = await page.evaluate(() => CH.hold); await page.waitForTimeout(500); await fly(); ok('lap.flyoverThenCountdown', flyHold === 'fly', { flyHold });
    await page.waitForFunction(() => TT.run && TT.run.count > 0 || true); const count0 = await page.evaluate(() => TT.run && TT.run.count > 0);
    const nGates = await page.evaluate(() => TT.gates.length); let nextOk = 0, nextChk = 0;
    await page.evaluate(() => { TT.run.count = 0.05; }); await page.waitForTimeout(1200);
    for (let i = 0; i < nGates; i++) {
      const s = await page.evaluate(() => { const t = TT.run; if (!t) return null; const g = TT.gates[t.next]; return { next: t.next, x: g.x, z: g.z, gv: g.g.visible, beacon: NAV.beacon && NAV.beacon.visible, arrow: NAV.arrow && NAV.arrow.visible, txt: document.querySelector('#chTT .gt').textContent, arrR: document.querySelector('#chTT .arr').style.transform }; });
      if (!s) break; nextChk++; if (s.beacon && s.arrow && /GATE|FINISH/.test(s.txt) && s.gv) nextOk++; else R.badNav = R.badNav || s;
      if (i === 3) await shot(page, `26_lap_${tag}_gate4`);
      await place(s.x, s.z, 8, 0); await page.waitForTimeout(900);
    }
    ok('lap.nextGateAlwaysIndicated', nextChk === nGates && nextOk === nextChk, { nextChk, nextOk, nGates, bad: R.badNav });
    await page.waitForFunction(() => document.getElementById('chFinish').classList.contains('open'), null, { timeout: 60000 }).catch(() => {});
    const fin = await page.evaluate(() => ({ open: document.getElementById('chFinish').classList.contains('open'), splits: (document.querySelector('#chFinish').textContent.match(/G\d+ /g) || []).length, hasName: !!document.getElementById('chName'), big: (document.querySelector('#chFinish .big') || {}).textContent })); await shot(page, `26_lap_${tag}_finish`);
    ok('lap.finishPanelWithSplits', fin.open && fin.splits >= nGates - 0 && fin.hasName, { fin, nGates });
    // name entry: too short rejected, valid saved
    await page.fill('#chName', 'ab'); await page.click('#chSaveBtn'); const err = await page.evaluate(() => document.getElementById('chNameErr').textContent);
    await page.fill('#chName', 'Tester'); await page.click('#chSaveBtn'); await page.waitForTimeout(300);
    const saved = await page.evaluate(() => ({ err: document.getElementById('chNameErr').textContent, name: CHS.name, board: (CHS.tt.fairway || []).map(e => [e.name, e.t.toFixed(1)]), ghost: !!CHS.ghost.fairway, ls: JSON.parse(localStorage.getItem('ccg-chal')).tt.fairway.length, lap: !!CHS.done.lap, sb: SB.status, dbNull: SB.db === null }));
    ok('lap.nameEntryAndLocalBoard', /3 to 12/.test(err) && saved.name === 'Tester' && saved.board.length === 1 && saved.board[0][0] === 'Tester' && saved.ls === 1 && saved.ghost && saved.lap, { err, saved });
    ok('leaderboard.localFallbackWhenDbNull', saved.dbNull && saved.sb !== 'live', saved);
    await page.click('#chDone'); await page.waitForTimeout(400); const hold = await page.evaluate(() => CH.hold); ok('lap.keepDrivingReleasesHold', !hold, { hold });
    // second lap with ghost + retry
    await page.evaluate(() => { ttStart('fairway'); }); await fly(); const gh = await page.evaluate(() => ({ ghost: !!TT.ghost, trace: !!TT.ghostTrace })); ok('lap.ghostOnSecondRun', gh.ghost && gh.trace, gh);
    // title board
    await page.evaluate(() => { exitDrive(); }); await page.waitForFunction(() => G.state === 'title'); await page.evaluate(() => document.getElementById('ttBtn').click());
    const pick = await page.evaluate(() => ({ open: !document.getElementById('ttSheet').classList.contains('hidden'), rows: [...document.querySelectorAll('#ttSheet .ttCard')].map(c => c.textContent.replace(/\s+/g, ' ').slice(0, 120)) })); await shot(page, `26_lap_${tag}_picker`);
    ok('leaderboard.titlePickerShowsLocalTime', pick.open && /Tester/.test(pick.rows.join('|')), pick);
  }
  if (sc === 'eject') {
    await fresh(); await go(); await page.evaluate(() => { ttStart('fairway'); }); await fly(); await page.evaluate(() => { TT.run.count = 0.05; }); await page.waitForTimeout(1000);
    // clear gate 1 and 2 by teleport, then crash into a tree on the way to gate 3
    for (let i = 0; i < 2; i++) { const g = await page.evaluate(() => ({ x: TT.gates[TT.run.next].x, z: TT.gates[TT.run.next].z })); await place(g.x, g.z, 8, 0); await page.waitForTimeout(900); }
    const st = await page.evaluate(() => ({ next: TT.run.next, last: TT.run.last, t: TT.run.t })); 
    const tr = await page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, trr, th] of ck.trees) if (th > 4 && trr > .3 && surfAt(tx, tz) !== 'water' && Math.abs(tx) < 300 && tz > 60) return { tx, tz }; return null; });
    await page.evaluate(t => { cart.pos.set(t.tx, heightAt(t.tx, t.tz - 80), t.tz - 80); cart.h = 0; cart.v = 34; cart.vy = 0; DRV.air = 0; DRV.ejectCd = 0; }, tr);
    await page.waitForFunction(() => DRV.eject, null, { timeout: 240000 }).catch(() => {}); const ej = await page.evaluate(() => !!DRV.eject); await shot(page, `26_eject_${tag}_ejected`);
    await page.waitForFunction(() => !DRV.eject, null, { timeout: 240000 }).catch(() => {}); await page.waitForTimeout(800);
    const after = await page.evaluate(() => { const t = TT.run, l = t && t.last, nx = t && TT.gates[t.next]; return { run: !!t, next: t && t.next, cart: [cart.pos.x, cart.pos.z], last: l && [l.x, l.z], nx: nx && [nx.x, nx.z], v: cart.v, state: G.state, timerRunning: t && t.t }; });
    const dLast = after.last ? Math.hypot(after.cart[0] - after.last[0], after.cart[1] - after.last[1]) : null, dNext = Math.hypot(after.cart[0] - after.nx[0], after.cart[1] - after.nx[1]), leg = after.last ? Math.hypot(after.nx[0] - after.last[0], after.nx[1] - after.last[1]) : 1;
    ok('eject.resetsToLastGate', ej && after.run && after.next === st.next && dLast !== null && dLast < leg * .12 + 3, { ej, st, after, dLast, leg });
    ok('eject.trialStillRunning', after.run && after.timerRunning > st.t, { st, after });
  }
  if (sc === 'extras') {
    await fresh(); await page.evaluate(() => { for (const c of CHAL) CHS.done[c.id] = Date.now(); chSave(); }); await page.reload(); await page.waitForFunction(() => window.__golf); await go();
    // radio
    await page.keyboard.press('KeyK'); await page.waitForTimeout(2500); await page.keyboard.press('KeyK'); await page.waitForTimeout(2500);
    const rad = await page.evaluate(() => ({ bus: !!RAD.bus, step: RAD.step, next: RAD.next, sel: CHS.sel.radio, stations: STATIONS.length, ctx: typeof audioCtx !== 'undefined' && audioCtx ? audioCtx.state : 'n/a' })); await page.waitForTimeout(3000); const step2 = await page.evaluate(() => RAD.step);
    ok('radio.stationsPlayScheduleRunning', rad.bus && step2 !== rad.step, { rad, step2 });
    // nitro
    await place(0, 10, 10, 0); await page.waitForTimeout(300); const v0 = await page.evaluate(() => { chNitro(); return cart.v; }); await page.waitForTimeout(1500); const v1 = await page.evaluate(() => ({ v: cart.v, on: CH.nitroOn }));
    ok('nitro.boostsSpeed', v1.v > v0 + 3 || v1.on > 0, { v0, v1 });
    // paint
    const paints = []; for (let i = 0; i < 4; i++) { await page.evaluate(i => { CHS.sel.paint = i; chApplyPaint(); }, i); await page.waitForTimeout(200); paints.push(await page.evaluate(() => (chPaintMats || []).map(m => m.color.getHex()).slice(0, 2))); }
    ok('paint.changesColour', new Set(paints.map(p => p.join())).size >= 3, paints); await shot(page, `26_extras_${tag}_paint`);
    // trail
    await page.evaluate(() => { CHS.sel.trail = 2; keys.ShiftLeft = true; }); await place(0, 10, 25, 0); await page.waitForTimeout(2500); const trail = await page.evaluate(() => ({ vis: TR2.pts && TR2.pts.visible, i: TR2.i })); await page.evaluate(() => { keys.ShiftLeft = false; }); ok('trail.drawsWhileBoosting', trail.vis, trail);
    // replay
    const tr = await page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, trr, th] of ck.trees) if (th > 4 && trr > .3 && surfAt(tx, tz) !== 'water' && Math.abs(tx) < 400) return { tx, tz }; return null; });
    await page.evaluate(t => { cart.pos.set(t.tx, heightAt(t.tx, t.tz - 80), t.tz - 80); cart.h = 0; cart.v = 34; cart.vy = 0; DRV.air = 0; DRV.ejectCd = 0; }, tr);
    await page.waitForFunction(() => CH.replayData && CH.replayData.length > 5, null, { timeout: 300000 }).catch(() => {}); const rp = await page.evaluate(() => ({ n: CH.replayData && CH.replayData.length })); 
    await page.evaluate(() => { chReplayStart(); }); await page.waitForTimeout(3000); const rp2 = await page.evaluate(() => ({ hold: CH.hold })); await page.evaluate(() => { try { chReplayEnd(); } catch (e) {} }); await page.waitForTimeout(500); const rp3 = await page.evaluate(() => ({ hold: CH.hold, state: G.state }));
    ok('replay.runsAndEnds', rp.n > 5 && rp2.hold === 'replay' && !rp3.hold && rp3.state === 'drive', { rp, rp2, rp3 });
  }
  if (sc === 'title' || sc === 'goals') {
    const desktop = !dn; const vw = await page.evaluate(() => ({ w: innerWidth, h: innerHeight }));
    if (sc === 'title') {
      await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} }); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
      const t = await page.evaluate(() => { const q = id => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }; const sc = document.scrollingElement; return { lbBtn: q('lbBtn'), ttBtn: q('ttBtn'), startBtn: q('startBtn'), driveBtn: q('driveBtn'), scrollable: sc.scrollHeight > sc.clientHeight + 1 || sc.scrollWidth > sc.clientWidth + 1, title: (() => { const e = document.getElementById('title'); return e ? { sh: e.scrollHeight, ch: e.clientHeight } : null; })(), w: innerWidth, h: innerHeight }; });
      await shot(page, `26_title_${tag}`);
      const inView = [t.lbBtn, t.ttBtn, t.startBtn, t.driveBtn].every(r => r[0] >= 0 && r[2] <= t.w && r[1] >= 0 && r[3] <= t.h);
      ok('title.fitsNoScroll', inView && !t.scrollable && (!t.title || t.title.sh <= t.title.ch + 1), t);
      // Time Trial then Start = 2 taps
      const tap = async sel => { const b = await page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel); if (!b) return false; if (desktop) await page.mouse.click(b.x, b.y); else await page.touchscreen.tap(b.x, b.y); return true; };
      const a = await tap('#ttBtn'); await page.waitForTimeout(500); await shot(page, `26_title_${tag}_picker`); const picker = await page.evaluate(() => { const sh = document.getElementById('ttSheet'), card = document.querySelector('#ttSheet .ttCard .st'); const r = card && card.getBoundingClientRect(); return { open: !sh.classList.contains('hidden'), startInView: !!r && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, cards: document.querySelectorAll('#ttSheet .ttCard').length }; });
      const b = await tap('#ttSheet .ttCard .st'); await page.waitForFunction(() => G.state === 'drive' && TT.run, null, { timeout: 240000 }).catch(() => {}); const run = await page.evaluate(() => ({ state: G.state, run: !!TT.run, track: TT.run && TT.run.track, hold: CH.hold }));
      ok('title.timeTrialThenStartIs2Taps', a && b && picker.open && picker.startInView && run.state === 'drive' && run.run, { a, b, picker, run });
    } else {
      await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} }); await page.reload(); await page.waitForFunction(() => window.__golf); await go();
      const quick = await page.evaluate(() => { const b = document.getElementById('chBtnGoals'), r = b.getBoundingClientRect(), cs = getComputedStyle(b); return { disp: cs.display, r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], w: innerWidth, h: innerHeight }; });
      const tap = async sel => { const b = await page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel); if (!b) return false; if (desktop) await page.mouse.click(b.x, b.y); else await page.touchscreen.tap(b.x, b.y); return true; };
      const t1 = await tap('#chBtnGoals'); await page.waitForTimeout(600); const panel = await page.evaluate(() => { const p = document.getElementById('chPanel'), r = p.getBoundingClientRect(), cl = document.getElementById('chClose'), cr = cl && cl.getBoundingClientRect(); return { open: p.classList.contains('open'), rows: p.querySelectorAll('.chRow').length, r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], closeInView: !!cr && cr.top >= 0 && cr.bottom <= innerHeight && cr.right <= innerWidth, scrollable: p.scrollHeight > p.clientHeight, hold: CH.hold, w: innerWidth, h: innerHeight }; }); await shot(page, `26_goals_${tag}`);
      const t2 = await tap('#chClose'); await page.waitForTimeout(500); const closed = await page.evaluate(() => ({ open: document.getElementById('chPanel').classList.contains('open'), hold: CH.hold }));
      ok('goals.panelOpensFitsCloses', t1 && panel.open && panel.rows === 7 && panel.r[0] >= -1 && panel.r[2] <= panel.w + 1 && panel.r[1] >= -1 && panel.r[3] <= panel.h + 1 && panel.closeInView && t2 && !closed.open && !closed.hold, { quick, panel, closed });
    }
  }

  if (sc === 'lb') {
    const desktop = !dn;
    await page.evaluate(() => { try { localStorage.clear(); localStorage.setItem('ccg-chal', JSON.stringify({ done: {}, sel: {}, name: 'Zed', tt: { fairway: [{ t: 61.2, name: 'Zed', date: '2026-12-01', splits: [] }, { t: 70.4, name: 'Amy', date: '2026-12-01', splits: [] }], beach: [{ t: 55.5, name: 'Bea', date: '2026-12-02', splits: [] }] }, best: {}, ghost: {} })); } catch (e) {} });
    await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
    const tap = async sel => { const b = await page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel); if (!b) return false; if (desktop) await page.mouse.click(b.x, b.y); else await page.touchscreen.tap(b.x, b.y); return true; };
    const t = await page.evaluate(() => { const q = id => { const r = document.getElementById(id).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }; const sc = document.scrollingElement, e = document.getElementById('title'); return { lbBtn: q('lbBtn'), ttBtn: q('ttBtn'), startBtn: q('startBtn'), scrollable: sc.scrollHeight > sc.clientHeight + 1 || sc.scrollWidth > sc.clientWidth + 1, title: e ? { sh: e.scrollHeight, ch: e.clientHeight } : null, w: innerWidth, h: innerHeight }; }); await shot(page, `26_lb_${tag}_title`);
    ok('lb.titleNoScrollWithLeaderboardLink', [t.lbBtn, t.ttBtn, t.startBtn].every(r => r[0] >= 0 && r[2] <= t.w && r[1] >= 0 && r[3] <= t.h) && !t.scrollable && (!t.title || t.title.sh <= t.title.ch + 1), t);
    const a = await tap('#lbBtn'); await page.waitForTimeout(500);
    const s1 = await page.evaluate(() => ({ open: !document.getElementById('lbSheet').classList.contains('hidden'), txt: document.getElementById('lbSheet').textContent.replace(/\s+/g, ' '), tabs: [...document.querySelectorAll('#lbSheet .lbTabs button')].map(b => b.textContent + ':' + b.getAttribute('aria-selected')) })); await shot(page, `26_lb_${tag}_sheet`);
    const b = await tap('#lbSheet .lbTabs button:not(.on)'); await page.waitForTimeout(400);
    const s2 = await page.evaluate(() => ({ txt: document.getElementById('lbSheet').textContent.replace(/\s+/g, ' '), tabs: [...document.querySelectorAll('#lbSheet .lbTabs button')].map(b => b.textContent + ':' + b.getAttribute('aria-selected')) })); await shot(page, `26_lb_${tag}_sheet2`);
    const fit = await page.evaluate(() => { const p = document.querySelector('#lbSheet .panel'), r = p.getBoundingClientRect(), race = [...document.querySelectorAll('#lbSheet .lbBtns button')].map(b => { const q = b.getBoundingClientRect(); return [Math.round(q.left), Math.round(q.top), Math.round(q.right), Math.round(q.bottom)]; }); return { r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], race, w: innerWidth, h: innerHeight, scroll: p.scrollHeight > p.clientHeight + 1 }; });
    ok('lb.sheetShowsLocalBoardAndSwitchesTabs', a && s1.open && /Zed/.test(s1.txt) && /Amy/.test(s1.txt) && b && /Bea/.test(s2.txt) && !/Amy/.test(s2.txt) && s1.tabs.join() !== s2.tabs.join(), { s1, s2 });
    ok('lb.sheetButtonsReachable', fit.race.every(q => q[0] >= 0 && q[2] <= fit.w && q[1] >= 0 && q[3] <= fit.h), fit);
    const c = await tap('#lbSheet .lbBtns button.go:not(.alt)'); await page.waitForFunction(() => G.state === 'drive' && TT.run, null, { timeout: 240000 }).catch(() => {});
    const run = await page.evaluate(() => ({ state: G.state, run: !!TT.run, track: TT.run && TT.run.track, sheetHidden: document.getElementById('lbSheet').classList.contains('hidden') }));
    ok('lb.raceStartsTheTrial', c && run.state === 'drive' && run.run && run.sheetHidden && run.track === 'beach', run);
    await page.evaluate(() => { if (CH.hold === 'fly') chFlyEnd(); }); await page.waitForTimeout(1500);
    const mm = await page.evaluate(() => ({ canvases: [...document.querySelectorAll('canvas')].map(c => c.id || c.className || ('c' + c.width + 'x' + c.height)), navMap: Object.keys(NAV).filter(k => /map/i.test(k)), mapFn: typeof navMap, mapEl: !!document.querySelector('[id*="map" i],[class*="mini" i]') }));
    ok('trial.noMiniMapCanvas', mm.canvases.length <= 1 && mm.navMap.length === 0 && mm.mapFn === 'undefined' && !mm.mapEl, mm); await shot(page, `26_lb_${tag}_trial`);
  }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = log.console.filter(c => /stuck in|watchdog/i.test(c));
  console.log(JSON.stringify(R)); await browser.close();
})().catch(e => { console.log(JSON.stringify({ crash: String(e).slice(0, 600) })); process.exit(2); });
