// Checks Daisy's voice clips (Heart and Nicole): they play from clips (not the browser voice), also when the pack is still loading.
// Run on an iPhone profile, or with DESKTOP=1: NODE_PATH=/opt/node-tools/node_modules THREE_DIR=<dir with three.min.js and Sky.js> node tools/check_voices.js
const { chromium, devices } = require('playwright'); const path = require('path');
const root = path.resolve(__dirname, '..'), three = process.env.THREE_DIR;
(async () => {
  const { defaultBrowserType, ...dev } = process.env.DESKTOP ? { viewport: { width: 1000, height: 640 } } : devices['iPhone 14'];
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext(dev), p = await ctx.newPage();
  if (three) { await p.route(/three\.min\.js/, r => r.fulfill({ path: three + '/build/three.min.js', contentType: 'text/javascript' })); await p.route(/Sky\.js/, r => r.fulfill({ path: three + '/examples/js/objects/Sky.js', contentType: 'text/javascript' })); }
  await p.route(/fonts\.g/, r => r.abort());
  await p.route(/voice-nicole\.js/, async r => { if (!process.env.DESKTOP) await new Promise(s => setTimeout(s, 300)); r.continue(); }); // slow connection for the second pack (not on desktop: headless software rendering stalls the page for seconds, which would trip the 2 s hold)
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.__plays = 0; window.__tts = 0; HTMLAudioElement.prototype.play = function () { if (!/^data:audio\/wav/.test(this.src)) window.__plays++; return Promise.resolve(); };
    if (window.speechSynthesis) speechSynthesis.speak = () => { window.__tts++; }; });
  if (process.env.DESKTOP) await p.addInitScript(() => { window.__desktop = true; });
  await p.goto('file://' + root + '/index.html'); await p.waitForTimeout(2500);
  await (process.env.DESKTOP ? p.mouse.click(5, 5) : p.touchscreen.tap(5, 5)); // first touch unlocks the shared audio element
  const snap = () => p.evaluate(() => ({ plays: window.__plays, tts: window.__tts }));
  const out = {}; let ok = true;
  for (const id of ['heart', 'nicole']) {
    await p.evaluate(id => { voiceOn = true; muted = false; setDaisyVoice(id, false); if (!window.__desktop) speak('Nice shot, hon! 😍'); }, id); // spoken right after selecting: may still be loading (desktop: headless rendering stalls the page for seconds, so wait for the pack first)
    const early = await snap(); await p.waitForFunction(id => window.DAISY_CLIPS && window.DAISY_CLIPS[id], id, { timeout: 5000 }); await p.waitForTimeout(300);
    if (process.env.DESKTOP) await p.evaluate(() => speak('Nice shot, hon! 😍'));
    const a = await snap(); await p.evaluate(() => speak('Nice shot, hon! 😍')); const c = await snap();
    out[id] = { heldWhileLoading: early.tts === 0, playsAfterLoad: a.plays, playsAfterSecond: c.plays, tts: c.tts };
    ok = ok && a.plays >= 1 && c.plays === a.plays + 1 && c.tts === 0 && early.tts === 0;
  }
  console.log(out, { errs }); ok = ok && !errs.length; console.log(ok ? 'PASS' : 'FAIL'); await b.close(); process.exit(ok ? 0 : 1);
})();
