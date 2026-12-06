// W6 PR#65 (#43 perf). VP=desktop|phone
const path = require('path'); const { launch } = require('./lib');
(async () => {
  const vp = process.env.VP || 'desktop', OUT = process.env.OUT || '.', phone = vp === 'phone';
  if (!phone) { process.env.VW = 1280; process.env.VH = 720; }
  const { browser, page, log } = await launch(phone ? { deviceName: 'iPhone 14' } : {}); if (phone) await page.setViewportSize({ width: 390, height: 844 });
  const R = { vp, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; console.log(vp, k, v ? 'PASS' : 'FAIL', JSON.stringify(info).slice(0, 350)); };
  const ev = (f, a) => page.evaluate(f, a), sh = n => page.screenshot({ path: path.join(OUT, `p65_${vp}_${n}.png`) });
  const reload = async () => { await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => typeof LOAD !== 'undefined' && LOAD.finished, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(800); };
  // 1. loading screen
  await page.waitForFunction(() => LOAD.finished, null, { timeout: 60000 }).catch(() => {});
  const L = await ev(() => { const e = document.getElementById('loading'); return { exists: !!e, hidden: e.hidden, pe: getComputedStyle(e).pointerEvents, finished: LOAD.finished, sec: +((LOAD.readyAt - LOAD.t0) / 1000).toFixed(1), bar: document.getElementById('loadBar').style.width, bodyLoading: document.body.classList.contains('loading') }; });
  ok('loading.hidesWithin12s.notBlocking', L.exists && L.hidden && L.pe === 'none' && L.finished && L.sec <= 12.5 && !L.bodyLoading, L);
  // loading hides when a mode starts even if models never finish
  await page.route('**/models/*.glb.js', r => r.fulfill({ status: 404, body: 'nf' })); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(500);
  const L2 = await ev(() => ({ fin: LOAD.finished, sec: +((performance.now() - LOAD.t0) / 1000).toFixed(1), done: LOAD.done }));
  await page.waitForFunction(() => LOAD.finished, null, { timeout: 30000 }).catch(() => {});
  ok('loading.glbFailure.countsAsDone', await ev(() => LOAD.finished && document.getElementById('loading').hidden), L2);
  await page.unroute('**/models/*.glb.js'); await reload();
  // 2. voices: only the selected Daisy pack
  await page.waitForTimeout(2500);
  const V = await ev(() => ({ voice: daisyVoice, daisy: window.DAISY_CLIPS ? Object.keys(window.DAISY_CLIPS) : null, paul: !!window.PAUL_CLIPS }));
  ok('voices.onlySelectedPreloaded', V.paul === false && (V.voice === 'browser' || (V.daisy && V.daisy.length === 1 && V.daisy[0] === V.voice)), V);
  const other = V.voice === 'nicole' ? 'heart' : 'nicole';
  await ev(o => { setDaisyVoice ? setDaisyVoice(o) : 0; }, other).catch(() => {}); await page.waitForTimeout(3000);
  const V2 = await ev(() => ({ voice: daisyVoice, daisy: window.DAISY_CLIPS ? Object.keys(window.DAISY_CLIPS) : null }));
  R.voiceSwitch = V2; ok('voices.leavingPackFreed', V2.voice === other && V2.daisy && !V2.daisy.includes(V.voice), { V, V2 });
  // 3. graphics setting for each choice
  for (const q of ['low', 'high', 'auto']) {
    await ev(() => { document.getElementById('settingsSheet').classList.remove('hidden'); });
    await Promise.all([page.waitForNavigation({ waitUntil: 'load' }).catch(() => {}), ev(q => document.querySelector(`.qBtn[data-q=${q}]`).click(), q)]);
    await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => LOAD.finished, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(500);
    const g = await ev(() => ({ ls: localStorage.getItem('ccg-quality'), QUALITY, LOWQ, pr: renderer.getPixelRatio(), shadow: renderer.shadowMap.type === THREE.PCFShadowMap ? 'PCF' : 'PCFSoft', far: camera.far, st: G.state, on: [...document.querySelectorAll('.qBtn.on')].map(b => b.dataset.q), mem: navigator.deviceMemory }));
    const expLow = q === 'low' || (q === 'auto' && (phone || (g.mem && g.mem <= 4)));
    ok('graphics.' + q, g.ls === q && g.QUALITY === q && g.LOWQ === expLow && g.on.length === 1 && g.on[0] === q && g.st === 'title' && (expLow ? g.pr === 1 && g.shadow === 'PCF' && g.far === 3500 : g.far === 6000 && g.shadow === 'PCFSoft'), g);
    if (q === 'low') await sh('low_title');
  }
  // 4. low quality plays: a shot and Free Drive
  await ev(() => { localStorage.setItem('ccg-quality', 'low'); }); await reload();
  await ev(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim'); await sh('low_aim');
  const b0 = await ev(() => G.strokes); await ev(() => { G.aimYaw = smartAim(); hit(.8, 0); }); await page.waitForFunction(() => G.strokes > 0, null, { timeout: 200000 }).catch(() => {});
  await page.waitForFunction(() => G.state !== 'flight', null, { timeout: 300000 }).catch(() => {});
  ok('low.shotPlays', await ev(() => G.strokes >= 1), await ev(() => G.state));
  await reload(); await ev(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(3000); await sh('low_drive');
  ok('low.freeDrive', await ev(() => G.state === 'drive'));
  ok('noJsErrors', !log.errors.length && !log.frame.length, { e: log.errors, f: log.frame });
  await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
