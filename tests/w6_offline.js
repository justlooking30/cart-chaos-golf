// W6 PR#31 offline check. VP=desktop|phone  (1280x720 / 390x844). All http(s) blocked by lib; counts blocked requests.
const path = require('path'); const { launch, shot } = require('./lib');
(async () => {
  const vp = process.env.VP || 'desktop', outDir = process.env.OUT || '.';
  if (vp === 'desktop') { process.env.VW = 1280; process.env.VH = 720; }
  const { browser, page, log } = await launch(vp === 'phone' ? { deviceName: 'iPhone 14' } : {}); if (vp === 'phone') await page.setViewportSize({ width: 390, height: 844 });
  const R = { vp, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; console.log(k, v ? 'PASS' : 'FAIL'); };
  const sh = n => page.screenshot({ path: path.join(outDir, `b31_${vp}_${n}.png`) });
  const ev = (f, a) => page.evaluate(f, a); const K = page.keyboard; const phone = vp === 'phone';
  // 1. title + fonts
  await page.waitForTimeout(1500);
  const fonts = await ev(async () => { await document.fonts.ready; const f = [...document.fonts].map(x => `${x.family} ${x.weight} ${x.status}`); return { f, fred: document.fonts.check('700 16px Fredoka'), nun: document.fonts.check('400 16px Nunito'), disp: getComputedStyle(document.querySelector('#startBtn')).fontFamily, body: getComputedStyle(document.body).fontFamily }; });
  ok('title.fontsLoadedFromVendor', fonts.f.length >= 4 && fonts.f.every(x => /loaded$/.test(x)) && fonts.fred && fonts.nun, fonts); await sh('title');
  // 2. golf shot to rest
  await ev(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
  const b0 = await ev(() => ({ x: G.ball.x, z: G.ball.z, strokes: G.strokes }));
  if (phone) { for (let i = 0; i < 3; i++) { const r = await ev(() => { const e = document.getElementById('tSwing').getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]; }); await page.touchscreen.tap(r[0], r[1]); await page.waitForTimeout(500); } } else { for (let i = 0; i < 3; i++) { await K.press('Space'); await page.waitForTimeout(500); } }
  await page.waitForFunction(() => G.state === 'flight' || G.strokes > 0, null, { timeout: 60000 }).catch(() => {});
  await page.waitForFunction(() => G.strokes > 0 && (G.state === 'aim' || G.state === 'holed' || G.state === 'card' || G.state === 'walk' || G.state === 'cart'), null, { timeout: 400000 }).catch(() => {});
  const b1 = await ev(() => ({ x: G.ball.x, z: G.ball.z, strokes: G.strokes, st: G.state })); await sh('golf_rest');
  ok('golf.realSwingToRest', b1.strokes === b0.strokes + 1 && Math.hypot(b1.x - b0.x, b1.z - b0.z) > 5, { b0, b1 });
  // 3. Vs Paul one turn
  await page.reload(); await page.waitForFunction(() => window.__golf); await ev(() => document.querySelector('.partnerBtn[data-partner=paul]').click()); await ev(() => $('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
  await page.waitForFunction(() => PAUL.glb, null, { timeout: 120000 }).catch(() => {});
  await ev(() => { const c = CLUBS[G.club], d = d2(G.ball, H.pinV); G.aimYaw = smartAim(); hit(Math.min(1, d / c.carry), 0); });
  const pa = await page.waitForFunction(() => PAUL.phase === 'after', null, { timeout: 500000 }).then(() => true).catch(() => false); await sh('paul_turn');
  ok('paul.oneTurn', pa, await ev(() => ({ ph: PAUL.phase, glb: !!PAUL.glb })));
  // 4. Free Drive: boost, flight, eject
  await page.reload(); await page.waitForFunction(() => window.__golf); await ev(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2000);
  await ev(() => { cart.pos.set(0, heightAt(0, 10), 10); cart.h = 3.927; cart.v = 100 / 2.045; DRV.air = 0; DRV.ejectCd = 99; });
  await K.down('KeyW'); await K.down('ShiftLeft');
  const dep = await page.waitForFunction(() => typeof FL !== 'undefined' && FL.on, null, { timeout: 250000 }).then(() => true).catch(() => false);
  await page.waitForFunction(() => FL.k > .99, null, { timeout: 60000 }).catch(() => {}); await sh('flight');
  ok('drive.boostFlightDeploys', dep && await ev(() => flWings.visible), await ev(() => ({ mph: Math.round(cart.v * 2.045), k: FL.k })));
  await K.up('KeyW'); await K.up('ShiftLeft');
  await ev(() => { cart.pos.y = heightAt(cart.pos.x, cart.pos.z) + 60; FL.grace = 0; FL.s = 60; DRV.ejectCd = 0; }); await K.down('ArrowUp');
  const ej = await page.waitForFunction(() => DRV.eject, null, { timeout: 120000 }).then(() => true).catch(() => false); await K.up('ArrowUp'); await sh('eject');
  ok('drive.noseDiveEjects', ej);
  await page.waitForFunction(() => !DRV.eject, null, { timeout: 250000 }).catch(() => {});
  // 5. drinks menu + Daisy voice clip
  await ev(() => { window.__plays = []; const o = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__plays.push(this.src.slice(0, 60)); return o.apply(this, arguments); }; window.__fb = []; const s = SpeechSynthesis.prototype.speak; SpeechSynthesis.prototype.speak = function (u) { __fb.push(u.text); return s.apply(this, arguments); }; });
  await ev(() => { cart.v = 0; openDrinks(); }); await page.waitForFunction(() => G.drinksMenu).catch(() => {});
  const fit = await ev(() => { const p = document.querySelector('#drinksSheet .panel, .drinksPanel, #drinkMenu') || document.querySelector('[id*=rink] .panel'); return p ? { sh: p.scrollHeight, ch: p.clientHeight, vh: innerHeight } : null; }); await sh('drinks');
  await ev(() => chooseDrink(DRINKS[0])); await page.waitForTimeout(8000);
  const vo = await ev(() => ({ plays: __plays, fb: __fb, voice: daisyVoice, clips: window.DAISY_CLIPS ? Object.keys(window.DAISY_CLIPS) : null }));
  ok('drinks.menuAndVoiceClip', await ev(() => !!SERVE) && vo.plays.length > 0 && vo.fb.length === 0, { fit, vo });
  // 6. fishing
  await page.waitForFunction(() => !SERVE.on && !MIX.active, null, { timeout: 250000 }).catch(() => {});
  await ev(() => { let best = null; for (let x = -400; x <= 400; x += 20) for (let z = -400; z <= 400; z += 20) { const lv = waterLevelAt(x, z); if (lv === null) continue; const h = heightAt(x, z); if (h < lv - 1.2 && (!best || h < best.h)) best = { x, z, lv, h }; } cart.pos.set(best.x, best.lv + 1.5, best.z); cart.v = 0; cart.vy = -3; DRV.air = .05; });
  await page.waitForFunction(() => DRV.boat, null, { timeout: 120000 }).catch(() => {}); await page.waitForTimeout(1000);
  await ev(() => { cart.v = 0; fishPress(); }); await page.waitForFunction(() => DRV.fish.phase === 'bite', null, { timeout: 250000 }).catch(() => {}); await ev(() => fishPress());
  await page.waitForFunction(() => DRV.fish.phase === 'reel', null, { timeout: 30000 }).catch(() => {}); await sh('fishing');
  const c0 = await ev(() => DRV.catches); await ev(() => { window.__r = setInterval(() => { keys.KeyF = DRV.fish.phase === 'reel' && DRV.fish.ten < .7; }, 30); });
  const caught = await page.waitForFunction(c => DRV.catches > c || DRV.fish.phase === 'idle', c0, { timeout: 400000 }).then(() => true).catch(() => false); await ev(() => { clearInterval(__r); keys.KeyF = false; });
  ok('fishing.castBiteReel', caught, await ev(() => ({ catches: DRV.catches, boat: DRV.boat })));
  // result
  R.blocked = log.aborted; R.failed = log.failed; R.pageErrors = log.errors; R.frame = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error'));
  ok('noJsErrors', !log.errors.length && !log.frame.length, { e: log.errors, f: log.frame }); ok('noBlockedRequests', !log.aborted.length && !log.failed.length, { a: log.aborted, f: log.failed });
  console.log(JSON.stringify(R)); await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
