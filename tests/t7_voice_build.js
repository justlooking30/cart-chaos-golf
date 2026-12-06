// Voice build checks on iPhone 14 and desktop. DEVICE=iphone|desktop. Counts HTMLAudioElement.play calls (stubbed) and speechSynthesis.speak.
const { chromium, devices } = require('playwright'); const path = require('path');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..'), LIB = path.join(__dirname, 'vendor');
(async () => {
  const iphone = process.env.DEVICE === 'iphone';
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const { defaultBrowserType, ...ip } = devices['iPhone 14'];
  const ctx = await b.newContext(iphone ? { ...ip, deviceScaleFactor: 1 } : { viewport: { width: 480, height: 270 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); p.setDefaultTimeout(240000);
  const errs = [], res = { device: process.env.DEVICE };
  p.on('pageerror', e => errs.push(String(e)));
  await p.route(/fonts\.g/, r => r.abort());
  await p.route(/three\.min\.js/, r => r.fulfill({ path: LIB + '/three.min.js', contentType: 'text/javascript' }));
  await p.route(/GLTFLoader\.js/, r => r.fulfill({ path: LIB + '/GLTFLoader.js', contentType: 'text/javascript' }));
  await p.addInitScript(() => { window.__plays = []; window.__tts = 0;
    HTMLAudioElement.prototype.play = function () { window.__plays.push((this.src || '').slice(0, 20)); return Promise.resolve(); };
    if (window.speechSynthesis) speechSynthesis.speak = () => { window.__tts++; }; });
  await p.goto('file://' + ROOT + '/index.html'); await p.waitForFunction(() => window.__golf);
  const cnt = () => p.evaluate(() => ({ mp3: __plays.filter(s => /audio\/mpeg/.test(s)).length, other: __plays.filter(s => !/audio\/mpeg/.test(s)).length, tts: __tts }));
  const tap = async sel => { if (iphone) await p.locator(sel).tap(); else await p.locator(sel).click(); };
  // Daisy clips with Heart and Nicole
  res.daisy = {};
  for (const v of ['heart', 'nicole']) {
    await p.evaluate(v => new Promise(r => { setDaisyVoice(v, false); loadVoicePack(v, r); }), v);
    const a = await cnt();
    const n = await p.evaluate(() => { voiceOn = true; muted = false; const ls = [LINES.good[0], LINES.splat[0], HELP_LINES.reach[0], HELP_LINES.hop[0], HELP_LINES.walk[0]]; ls.forEach(l => speak(l)); return ls.length; });
    await p.waitForTimeout(300); const c = await cnt();
    res.daisy[v] = { lines: n, clipPlays: c.mp3 - a.mp3, tts: c.tts - a.tts, pass: c.mp3 - a.mp3 === n && c.tts === a.tts };
  }
  await p.evaluate(() => setDaisyVoice('heart', false));
  // Vs Paul: pick, start, direct lines and a real Paul turn
  await tap('.partnerBtn[data-partner=paul]');
  await p.evaluate(() => $('startBtn').click());
  await p.waitForFunction(() => G.state === 'aim');
  await p.waitForFunction(() => !!window.PAUL_CLIPS, null, { timeout: 15000 }).catch(() => {});
  const v0 = await cnt();
  await p.evaluate(() => { voiceOn = true; muted = false; PAUL_LINES.tee && speakPaul(PAUL_LINES.tee[0]); });
  await p.waitForTimeout(300); const v1 = await cnt();
  await p.evaluate(() => { const c = CLUBS[G.club], d = d2(G.ball, H.pinV); G.aimYaw = smartAim(); hit(Math.min(1, d / c.carry), 0); });
  await p.waitForFunction(() => G.pturn || G.state === 'paul', null, { timeout: 200000 }).catch(() => {});
  await p.waitForTimeout(4000); const v2 = await cnt();
  res.vsPaul = { clipsLoaded: await p.evaluate(() => !!window.PAUL_CLIPS), directPlays: v1.mp3 - v0.mp3, turnPlays: v2.mp3 - v1.mp3, tts: v2.tts, pass: v1.mp3 - v0.mp3 >= 1 && v2.mp3 - v1.mp3 >= 1 && v2.tts === 0 };
  // Paul as passenger
  await p.evaluate(() => { stopClip && stopClip(); });
  const pg = await p.reload().then(() => p.waitForFunction(() => window.__golf));
  const d0 = await cnt();
  await tap('.paxBtn[data-pax=paul]');
  await p.evaluate(() => $('driveBtn').click());
  await p.waitForFunction(() => G.state === 'drive'); await p.waitForTimeout(4500);
  const d1 = await cnt();
  res.passenger = { pax: await p.evaluate(() => G.pax), plays: d1.mp3 - d0.mp3, tts: d1.tts, pass: d1.mp3 - d0.mp3 >= 1 && d1.tts === 0 };
  res.errors = errs;
  res.pass = res.daisy.heart.pass && res.daisy.nicole.pass && res.vsPaul.pass && res.passenger.pass && !errs.length;
  console.log(JSON.stringify(res, null, 1)); await b.close();
})();
