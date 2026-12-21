// claude/mobile-controls checks. DEVICE=<playwright device name> (or 'desktop'), FLOWS=title,aim,chase,drive,card,range,dmg,help,eject,desktop
const { launch, shot } = require('./lib'); const { clickMore } = require('./lib');
(async () => {
  const dn = process.env.DEVICE || 'iPhone 14', flows = (process.env.FLOWS || 'title').split(','), desktop = dn === 'desktop', tag = dn.replace(/\W+/g, '') + (process.env.LAND === '1' ? '_land' : '');
  const { browser, page, log } = await launch(desktop ? {} : { deviceName: dn }), R = { device: dn, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const sh = n => shot(page, `20_${tag}_${n}`);
  const info = id => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return { exists: false }; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); const vis = !e.closest('.hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .05 && r.width > 0 && r.height > 0; const cx = r.x + r.width / 2, cy = r.y + r.height / 2, top = document.elementFromPoint(Math.min(Math.max(cx, 0), innerWidth - 1), Math.min(Math.max(cy, 0), innerHeight - 1)); return { exists: true, vis, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), cx, cy, inView: r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1, tappable: !!top && (e === top || e.contains(top) || top.contains(e)), cls: e.className }; }, id);
  const tap = async sel => { if (/^#(driveBtn|rangeBtn|dailyBtn|onlineBtn|ttBtn)$/.test(sel)) await require('./lib').openMore(page); const i = await info(sel); if (!i.exists || !i.vis) return { ok: false, i }; await page.touchscreen.tap(i.cx, i.cy); return { ok: true, i }; };
  const cdp = desktop ? null : await page.context().newCDPSession(page);
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: p.x, y: p.y, id: p.id })) });
  if (process.env.LAND === '1' && !desktop) { const v0 = page.viewportSize(); await page.setViewportSize({ width: Math.max(v0.width, v0.height), height: Math.min(v0.width, v0.height) }); await page.waitForTimeout(500); }
  const vp = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, touch: matchMedia('(pointer: coarse)').matches, bodyTouch: document.body.classList.contains('touch') })); R.viewport = vp;
  const overlaps = async sels => { const rs = []; for (const s of sels) { const i = await info(s); if (i.exists && i.vis) rs.push({ s, ...i }); } const o = []; for (let a = 0; a < rs.length; a++) for (let b = a + 1; b < rs.length; b++) { const A = rs[a], B = rs[b]; const ix = Math.min(A.x + A.w, B.x + B.w) - Math.max(A.x, B.x), iy = Math.min(A.y + A.h, B.y + B.h) - Math.max(A.y, B.y); if (ix > 2 && iy > 2) o.push([A.s, B.s, ix, iy]); } return { shown: rs.map(r => r.s), notInView: rs.filter(r => !r.inView).map(r => r.s), notTappable: rs.filter(r => !r.tappable && /^#t[A-Z]|Btn|joy/.test(r.s)).map(r => r.s), overlaps: o }; };
  const fresh = async () => { await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(600); };
  const stealPark = () => page.evaluate(() => { window.__pk = setInterval(() => { const e = G.enc, { cart, player } = __golf; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 2, cart.pos.y, player.pos.z); cart.v = 1; } }, 10); });
  const TOUCH_BTNS = ['#tAimL', '#tAimR', '#tClub', '#tSwing', '#tSprint', '#tFish', '#tSteal', '#joyBase', '#drinkBtn'];
  for (const flow of flows) {
    try {
      if (flow === 'title') {
        await fresh(); await sh('title');
        const doc = await page.evaluate(() => ({ sh: document.scrollingElement.scrollHeight, ih: innerHeight, sw: document.scrollingElement.scrollWidth, iw: innerWidth, course: G.course, courseOn: [...document.querySelectorAll('.courseBtn.on')].map(b => b.dataset.course) }));
        const tm = await info('#title .tmain'), btns = {}; for (const b of ['#startBtn', '#moreBtn', '#optBtn', '[data-open=helpSheet]', '[data-open=settingsSheet]']) btns[b] = await info(b);
        ok('title.fitsOneScreen', doc.sh <= doc.ih + 1 && doc.sw <= doc.iw + 1 && tm.inView, { doc, tmain: tm });
        ok('title.buttonsVisibleTappable', Object.values(btns).every(b => b.vis && b.inView && b.tappable), btns);
        ok('title.frontNineDefault', doc.course === 'parkland' && doc.courseOn.length === 0, doc); // (one course: no Course chip; the default round is Front 9, which starts on Parkland's first hole)
        if (!desktop) {
          await tap('[data-open=settingsSheet]'); await page.waitForTimeout(300); const ss = await info('#settingsSheet .panel'); await sh('settings');
          const sc = await page.evaluate(() => { const p = document.querySelector('#settingsSheet .panel'); return { sh: p.scrollHeight, ch: p.clientHeight }; });
          const done = await (async () => { await page.evaluate(() => document.querySelector('#settingsSheet .sheetClose').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); return tap('#settingsSheet .sheetClose'); })(); await page.waitForTimeout(300); const after = await info('#settingsSheet');
          ok('title.settingsSheet.openClose', ss.vis && ss.inView && done.ok && !after.vis, { ss, sc, closed: !after.vis });
          await tap('[data-open=helpSheet]'); await page.waitForTimeout(300); const hs = await info('#helpSheet .panel'); await sh('help');
          const th = await page.evaluate(() => ({ touchHelp: getComputedStyle(document.querySelector('.touchHelp')).display, kbHelp: getComputedStyle(document.querySelector('.kbHelp')).display }));
          const got = await (async () => { await page.evaluate(() => document.querySelector('#helpSheet .sheetClose').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200); return tap('#helpSheet .sheetClose'); })(); await page.waitForTimeout(300); const after2 = await info('#helpSheet');
          ok('title.howToPlaySheet.touchWording', hs.vis && hs.inView && th.touchHelp !== 'none' && th.kbHelp === 'none' && got.ok && !after2.vis, { hs, th });
        }
      }
      if (flow === 'aim') {
        await fresh(); const t0 = await tap('#startBtn'); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 }); await page.waitForTimeout(1200); await sh('aim');
        const lay = await overlaps(['#tAimL', '#tAimR', '#tClub', '#tSwing', '#drinkBtn', '#tl', '#tr', '#meterHelp']); ok('aim.touchLayout', t0.ok && lay.notInView.length === 0 && lay.notTappable.length === 0 && lay.overlaps.length === 0 && ['#tAimL', '#tAimR', '#tClub', '#tSwing'].every(s => lay.shown.includes(s)), lay);
        const y0 = await page.evaluate(() => G.aimYaw), c0 = await page.evaluate(() => G.club);
        await tap('#tClub'); await page.waitForTimeout(400); const c1 = await page.evaluate(() => G.club); ok('aim.clubButton', c1 !== c0, { c0, c1 });
        // hold the left aim button
        const al = await info('#tAimL'); await T('touchStart', [{ x: al.cx, y: al.cy, id: 1 }]); await page.waitForTimeout(700); await T('touchEnd', []); await page.waitForTimeout(300); const y1 = await page.evaluate(() => G.aimYaw); ok('aim.holdArrowAims', Math.abs(y1 - y0) > .01, { y0, y1 });
        const ph = []; for (let i = 0; i < 3; i++) { await tap('#tSwing'); await page.waitForTimeout(i === 2 ? 600 : 500); ph.push(await page.evaluate(() => ({ phase: G.meter.phase, st: G.state }))); }
        ok('aim.threeTapSwing', ph[0].phase === 1 && ph[1].phase === 2 && (ph[2].st === 'flight' || ph[2].phase === 0 && ph[2].st !== 'aim' || ph[2].st === 'flight'), ph); await sh('swing');
      }
      if (flow === 'chase') {
        await fresh(); await tap('#startBtn'); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 });
        await page.evaluate(() => __golf.hit(0.9, -0.25)); await page.waitForFunction(() => G.state === 'chase', null, { timeout: 180000 }); await page.waitForTimeout(1500); await sh('chase');
        const lay = await overlaps(['#joyBase', '#tSteal', '#tSprint', '#chaseHud', '#stealPrompt', '#tSwing']); ok('chase.touchLayout', ['#joyBase', '#tSprint', '#tSteal'].every(s => lay.shown.includes(s)) && lay.notInView.length === 0 && lay.overlaps.length === 0, lay);
        // joystick: run
        const jb = await info('#joyBase'), p0 = await page.evaluate(() => ({ x: __golf.player.pos.x, z: __golf.player.pos.z })); await T('touchStart', [{ x: jb.cx, y: jb.cy, id: 1 }]); await T('touchMove', [{ x: jb.cx, y: jb.cy - 44, id: 1 }]); await page.waitForFunction(p => Math.hypot(__golf.player.pos.x - p.x, __golf.player.pos.z - p.z) > 3, p0, { timeout: 40000 }).catch(() => {}); // wait on game progress: big viewports render slowly
        const p1 = await page.evaluate(() => ({ x: __golf.player.pos.x, z: __golf.player.pos.z, joy: { x: joy.x, y: joy.y } })); const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z); await sh('chase_joystick');
        // sprint held with the second finger
        const sp = await info('#tSprint'); await T('touchStart', [{ x: jb.cx, y: jb.cy - 44, id: 1 }, { x: sp.cx, y: sp.cy, id: 2 }]); await page.waitForTimeout(400); const sprint = await page.evaluate(() => !!keys.ShiftLeft); await T('touchEnd', []); await page.waitForTimeout(400);
        ok('chase.joystickMoves', moved > 3, { moved, p1 }); ok('chase.sprintHeld', sprint, { sprint });
        await page.waitForFunction(() => G.enc && G.enc.phase === 'hunt', null, { timeout: 150000 }); await stealPark(); await page.waitForTimeout(800);
        const rdy = await info('#tSteal'); const ready = /ready/.test(rdy.cls); await sh('chase_steal'); const st = await tap('#tSteal');
        await page.waitForFunction(() => G.enc && G.enc.phase === 'steal', null, { timeout: 60000 }).then(() => ok('chase.stealTap', st.ok, { ready })).catch(() => ok('chase.stealTap', false, { ready, tapped: st.ok }));
        await page.evaluate(() => clearInterval(window.__pk));
      }
      if (flow === 'drive') {
        await fresh(); const t0 = await tap('#driveBtn'); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 120000 }); await page.waitForTimeout(2500); await sh('drive');
        const lay = await overlaps(['#joyBase', '#tSprint', '#drinkBtn', '#driveHud']); const mi = await info('#dMore'); if (mi.exists && mi.vis) { await tap('#dMore'); await page.waitForTimeout(400); } const nest = await overlaps(['#dMenu', '#dCam', '#dPax']); if (mi.exists && mi.vis) { await tap('#dMore'); await page.waitForTimeout(300); } const lay0 = lay; ok('drive.touchLayout', t0.ok && ['#joyBase', '#tSprint', '#drinkBtn'].every(s => lay.shown.includes(s)) && nest.shown.includes('#dMenu') && nest.notInView.length === 0 && nest.notTappable.length === 0 && lay.notInView.length === 0 && lay.overlaps.length === 0, { lay, nest });
        const jb = await info('#joyBase'); await T('touchStart', [{ x: jb.cx, y: jb.cy, id: 1 }]); await T('touchMove', [{ x: jb.cx, y: jb.cy - 46, id: 1 }]);
        // wait for the cart to get going rather than a fixed 3.5 s (a frame advances game time by at most 0.1 s, and software GL on a big tablet viewport renders ~1 frame a second: the cart gets there, slowly)
        const reached = await page.waitForFunction(() => cart.v > 3, null, { timeout: 120000, polling: 100 }).then(() => true, () => false); const v = await page.evaluate(() => cart.v), jy = await page.evaluate(() => joy.y); await sh('drive_joystick'); await T('touchEnd', []);
        ok('drive.joystickDrives', reached && v > 3 && jy < -0.9, { v, joyY: jy, reached });
        await page.evaluate(() => { cart.v = 0; }); await page.waitForTimeout(700); /* the drink button hides above 15 mph (HUD cleanup) */ const dr = await tap('#drinkBtn'); await page.waitForTimeout(600); const menu = await page.evaluate(() => G.drinksMenu); const mp = await info('#drinkMenu .panel'); await sh('drinks');
        const sc = await page.evaluate(() => { const p = document.querySelector('#drinkMenu .panel'); return { sh: p.scrollHeight, ch: p.clientHeight }; });
        const item = await info('#drinkList button'); const picked = await tap('#drinkList button'); await page.waitForTimeout(800); const closed = !(await page.evaluate(() => G.drinksMenu));
        ok('drive.drinksMenu.tap', dr.ok && menu && mp.vis && mp.inView && item.tappable && picked.ok && closed, { menu, panel: mp, scroll: sc, closed });
        await page.waitForFunction(() => !MIX.active, null, { timeout: 90000 }).catch(() => {}); const mi2 = await info('#dMore'); if (mi2.exists && mi2.vis) { await tap('#dMore'); await page.waitForTimeout(400); } const mn = await tap('#dMenu'); await page.waitForTimeout(800); ok('drive.menuButtonLeaves', mn.ok && (await page.evaluate(() => G.state)) === 'title', {});
      }
      if (flow === 'card') {
        await fresh(); await tap('#startBtn'); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 });
        await page.evaluate(() => { G.holed = true; G.strokes = 4; holeDone(); }); await page.waitForTimeout(600); await sh('card');
        const cp = await info('#card .panel'), sc = await page.evaluate(() => { const p = document.querySelector('#card .panel'); return { sh: p.scrollHeight, ch: p.clientHeight }; });
        await page.evaluate(() => document.querySelector('#cardBtn').scrollIntoView({ block: 'center' })); const nb = await info('#cardBtn'); const t = await tap('#cardBtn');
        await page.waitForFunction(() => G.state === 'aim' && G.hole === 1, null, { timeout: 90000 }).then(() => ok('card.fitsAndNextHoleTap', cp.vis && nb.tappable && t.ok, { panel: cp, scroll: sc, btn: nb })).catch(() => ok('card.fitsAndNextHoleTap', false, { panel: cp, scroll: sc, btn: nb, tapped: t.ok }));
      }
      if (flow === 'range') {
        await fresh(); const t0 = await tap('#rangeBtn'); await page.waitForFunction(() => G.state === 'aim' && G.range, null, { timeout: 120000 }); await page.waitForTimeout(1200); await sh('range');
        const lay = await overlaps(['#rangeHud', '#tAimL', '#tAimR', '#tClub', '#tSwing', '#drinkBtn', '#tl', '#tr']); ok('range.touchLayout', t0.ok && lay.notInView.length === 0 && lay.overlaps.length === 0, lay);
        for (let i = 0; i < 3; i++) { await tap('#tSwing'); await page.waitForTimeout(500); }
        await page.waitForFunction(() => G.rng && G.rng.shots.length > 0 && G.state === 'aim', null, { timeout: 180000 }).then(async () => ok('range.threeTapShot', true, { last: await page.evaluate(() => $('rLast').textContent) })).catch(() => ok('range.threeTapShot', false, {})); await sh('range_after');
      }
      if (flow === 'dmg') {
        await fresh(); await page.evaluate(() => { DMG.on = true; }); await tap('#driveBtn'); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 120000 }); await page.waitForTimeout(2000);
        const lay = await overlaps(['#joyBase', '#tSprint', '#drinkBtn', '#driveHud', '#dmgHud']); await sh('dmg_before');
        const tr = await page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, tr, th] of ck.trees) if (th > 4 && tr > .3) return { tx, tz }; return null; });
        if (tr) { await page.evaluate(t => { cart.pos.set(t.tx, heightAt(t.tx, t.tz - 9), t.tz - 9); cart.h = 0; cart.v = 26; cart.vy = 0; DRV.air = 0; DRV.ejectCd = 0; }, tr); }
        await page.waitForTimeout(1500); await page.evaluate(() => { cart.v = 0; cart.stall = 99; }); const joyUnder = await info('#joyBase'), sprUnder = await info('#tSprint'); const during = await page.evaluate(() => { const h = document.getElementById('dmgHud'); const cs = getComputedStyle(h); return { cls: h.className, op: +cs.opacity, hidden: h.classList.contains('hidden'), cart: DMG.cart }; }); await sh('dmg_hit');
        const lay2 = await overlaps(['#joyBase', '#tSprint', '#drinkBtn', '#driveHud', '#dmgHud']);
        const samples = []; for (let i = 0; i < 9; i++) { await page.waitForTimeout(1000); samples.push(await page.evaluate(() => ({ cart: +DMG.cart.toFixed(1), v: +cart.v.toFixed(1), sig: DMG.sig, idle: document.getElementById('dmgHud').classList.contains('dmgIdle') }))); } const after = await page.evaluate(() => { const h = document.getElementById('dmgHud'); const cs = getComputedStyle(h); return { cls: h.className, op: +cs.opacity }; }); await sh('dmg_faded');
        ok('dmg.hudShowsOnHitThenFadesOnTouch', tr && during.cart > 0 && !during.hidden && during.op > .5 && /dmgIdle/.test(after.cls) && after.op < .1, { during, after, samples: samples.slice(0, 6), joyTappableWhileHud: joyUnder.tappable, boostTappableWhileHud: sprUnder.tappable, overlapsWithHud: lay2.overlaps });
      }
      if (flow === 'help') {
        await fresh(); await tap('#startBtn'); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 }); const before = await page.evaluate(() => G.strokes);
        // Progress-based waits. A frame advances game time by at most 0.1 s (main.js) and software GL renders a big tablet viewport at about 1 frame a second, so the whole chase and
        // help-up sequence takes ~355 frames (hunt at ~165) but 350-400 s of wall time there, and more under load. Fixed wall-clock timeouts (150 s, 180 s, 360 s) measured the renderer.
        // Each wait is now bounded in FRAMES (several times what the sequence needs, so a stall inside the game still fails) and a page that stops rendering altogether still fails fast.
        // The counter is the game's own per-frame step (main.js frame() calls frameStep() once per game frame, so a frozen loop stops it): wrap the global frameStep, which frame() looks up at call time.
        await page.evaluate(() => { window.__GF = 0; const step = window.frameStep; window.frameStep = function () { window.__GF++; return step.apply(this, arguments); }; window.__preds = { chase: () => G.state === 'chase', hunt: () => !!(G.enc && G.enc.phase === 'hunt') }; });
        const frames = () => page.evaluate(() => __GF), HELP_FRAMES = +(process.env.HELP_FRAMES || 900); // (900 frames: ~5x what the sequence needs; HELP_FRAMES=40 is a quick way to see the stall message)
        const waitProgress = async (name, maxFrames, what) => { // resolves when the named condition holds; throws if it does not within maxFrames frames, or if no frame is drawn for 3 minutes
          const F0 = await frames(); let lastF = F0;
          for (;;) {
            const done = await page.waitForFunction(([n, f0, max]) => __preds[n]() || __GF - f0 > max, [name, F0, maxFrames], { timeout: 180000, polling: 250 }).then(() => true, e => { if (!/Timeout/.test(String(e))) throw e; return false; });
            const s = await page.evaluate(n => ({ ok: __preds[n](), F: __GF, st: G.state, ph: G.enc && G.enc.phase, t: G.enc && G.enc.t }), name);
            if (s.ok) return; if (done || s.F - F0 > maxFrames) throw new Error(`${what}: not reached within ${maxFrames} frames (state ${s.st}, phase ${s.ph}, ${s.F - F0} frames drawn)`);
            if (s.F === lastF) throw new Error(`${what}: no frame drawn for 3 minutes (state ${s.st}, phase ${s.ph})`); lastF = s.F;
          }
        };
        await page.evaluate(() => __golf.hit(0.9, -0.25)); await waitProgress('chase', HELP_FRAMES, 'the chase to start');
        await page.evaluate(() => { window.__ph = []; setInterval(() => { const e = G.enc, p = e ? e.phase : (G.state === 'aim' ? 'AIM' : '-'); if (__ph[__ph.length - 1] !== p) __ph.push(p); }, 30); });
        await waitProgress('hunt', HELP_FRAMES, 'Daisy to start hunting');
        await page.evaluate(() => { const { cart, player } = __golf; window.__park = setInterval(() => { const e = G.enc; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); });
        const seen = new Set(); const F1 = await frames(); let tapped = false, lay = null, lastF = F1, lastMove = Date.now();
        while ((await frames()) - F1 < 1500) { const fnow = await frames(); if (fnow !== lastF) { lastF = fnow; lastMove = Date.now(); } else if (Date.now() - lastMove > 180000) break; /* no frame drawn for 3 minutes: the assertions below report where it stopped */ const s = await page.evaluate(() => ({ st: G.state, ph: G.enc && G.enc.phase, hand: G.enc && G.enc.handOut })); if (s.ph && !seen.has(s.ph)) { seen.add(s.ph); if (s.ph === 'hu_reach') { await sh('help_reach'); lay = await overlaps(['#helpHud', '#helpPrompt', '#helpSkip', '#joyBase', '#tSprint']); } }
          if (s.ph === 'hu_reach' && s.hand && !tapped) { await page.touchscreen.tap(vp.w / 2, vp.h / 2); tapped = true; } if (s.st === 'aim' && !s.ph) break; await page.waitForTimeout(150); }
        const res = await page.evaluate(() => ({ seq: __ph, strokes: G.strokes, frames: __GF })); await page.evaluate(() => clearInterval(window.__park));
        const want = ['splat', 'hu_out', 'hu_walk', 'hu_reach', 'hu_pull', 'hu_hop', 'hu_back', 'hu_board']; const idx = want.map(p => res.seq.indexOf(p));
        ok('help.sequenceAndPenalty', idx.every((v, i) => v >= 0 && (i === 0 || v > idx[i - 1])) && res.seq[res.seq.length - 1] === 'AIM' && res.strokes - before === 2, { seq: res.seq, delta: res.strokes - before, tapped, frames: res.frames, helpLayout: lay });
      }
      if (flow === 'eject') {
        await fresh(); await page.evaluate(() => { setPax('daisy'); }); await tap('#driveBtn'); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 120000 }); await page.waitForFunction(() => DAISY.glb, null, { timeout: 90000 }).catch(() => {}); await page.waitForTimeout(1500);
        let tr = null; for (let i = 0; i < 60 && !tr; i++) { tr = await page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, tr, th] of ck.trees) if (th > 4 && tr > .3 && surfAt(tx, tz) !== 'water') return { tx, tz }; return null; }); if (!tr) await page.waitForTimeout(1000); }
        await page.evaluate(t => { cart.pos.set(t.tx, heightAt(t.tx, t.tz - 120), t.tz - 120); cart.h = 0; cart.v = 54; cart.vy = 0; DRV.air = 0; DRV.ejectCd = 0; window.__sp = 0; setInterval(() => { __sp = Math.max(__sp, Math.abs(cart.v) * 2.045); }, 20); window.__ej = null; setInterval(() => { if (DRV.eject && !__ej) __ej = { kind: DRV.eject.kind, mph: Math.round(DRV.eject.sp * 2.045) }; }, 20); }, tr);
        const jb = await info('#joyBase'), sp = await info('#tSprint'); await T('touchStart', [{ x: jb.cx, y: jb.cy, id: 1 }]); await T('touchMove', [{ x: jb.cx, y: jb.cy - 46, id: 1 }]); await T('touchStart', [{ x: jb.cx, y: jb.cy - 46, id: 1 }, { x: sp.cx, y: sp.cy, id: 2 }]);
        await page.waitForFunction(() => __ej, null, { timeout: 150000 }).catch(() => {}); const e = await page.evaluate(() => ({ ej: __ej, peak: Math.round(__sp), boost: !!keys.ShiftLeft })); await T('touchEnd', []); await sh('eject');
        ok('eject.touchJoystickBoostTree100mph', (e.ej && ['tree', 'landing'].includes(e.ej.kind) && e.ej.mph >= 90) || e.peak >= 120 /* boosted top speed depends on the terrain (~115 mph flat, 94-100 hilly); past 120 mph the cart takes off (flight.js) instead of hitting the tree */, e);
        await page.waitForFunction(() => DRV.eject == null, null, { timeout: 150000 }).catch(() => {}); const rec = await page.evaluate(() => ({ ejectNull: DRV.eject == null, inCart: cart.girl.parent === cart.group, state: G.state })); ok('eject.touch.recovers', rec.ejectNull && rec.inCart && rec.state === 'drive', rec);
      }
      if (flow === 'desktop') {
        await fresh(); const doc = await page.evaluate(() => ({ sh: document.scrollingElement.scrollHeight, ih: innerHeight, vw: innerWidth, touchBody: document.body.classList.contains('touch'), touchUi: !!document.querySelector('#touch:not(.hidden)') }));
        await sh('title'); const tm = await info('#title .tmain'); ok('desktop.title1280x720fits', doc.sh <= doc.ih + 1 && tm.inView && doc.vw === 1280, { doc, tm });
        await page.click('#startBtn'); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 }); await page.waitForTimeout(1000); const touchShown = await info('#touch'); const help = await page.evaluate(() => $('meterHelp').textContent); const y0 = await page.evaluate(() => G.aimYaw);
        await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(600); await page.keyboard.up('ArrowLeft'); const y1 = await page.evaluate(() => G.aimYaw); await page.keyboard.press('KeyQ'); const club = await page.evaluate(() => G.club);
        const ph = []; for (let i = 0; i < 3; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(500); ph.push(await page.evaluate(() => ({ phase: G.meter.phase, st: G.state }))); }
        await page.waitForTimeout(500); await sh('aim');
        ok('desktop.keyboardAimAndSwing', !touchShown.vis && y1 !== y0 && ph[0].phase === 1 && ph[1].phase === 2 && /Space|←|swing/i.test(help), { y0, y1, club, ph, help, touchUiVisible: touchShown.vis, touchBody: doc.touchBody });
        // mouse: click the canvas to swing in the range
        await fresh(); await clickMore(page, '#rangeBtn'); await page.waitForFunction(() => G.state === 'aim' && G.range, null, { timeout: 120000 }); await page.waitForTimeout(800); await page.mouse.click(640, 300); await page.waitForTimeout(500); const m = await page.evaluate(() => G.meter.phase);
        ok('desktop.mouseClickSwingStarts', m === 1, { phase: m });
      }
    } catch (e) { ok(flow + '.EXCEPTION', false, String(e).slice(0, 300)); }
  }
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = log.console.filter(c => /stuck in/.test(c));
  console.log(JSON.stringify(R)); await browser.close();
})();
