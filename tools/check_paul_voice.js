// Checks Paul's voice: every line in js/paul.js has a clip, and on an iPhone profile the clip plays (not the browser voice).
// Run: NODE_PATH=/opt/node-tools/node_modules THREE_DIR=<dir with three.min.js and Sky.js> node tools/check_paul_voice.js
const { chromium, devices } = require('playwright'); const path = require('path'), fs = require('fs');
const root = path.resolve(__dirname, '..'), three = process.env.THREE_DIR;
(async () => {
  const src = fs.readFileSync(root + '/js/paul.js', 'utf8');
  const grab = n => { const i = src.indexOf('const ' + n + ' = '), j = src.indexOf('\n};', i); return eval('(' + src.slice(i + ('const ' + n + ' = ').length, j + 2) + ')'); };
  const lines = [...new Set([grab('PAUL_LINES'), grab('PAUL_RIDE')].flatMap(o => Object.values(o).flat()))];
  const { defaultBrowserType, ...iphone } = process.env.DESKTOP ? { viewport: { width: 1000, height: 640 } } : devices['iPhone 14']; // DESKTOP=1 for a desktop run
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext(iphone), p = await ctx.newPage();
  if (three) { await p.route(/three\.min\.js/, r => r.fulfill({ path: three + '/build/three.min.js', contentType: 'text/javascript' })); await p.route(/Sky\.js/, r => r.fulfill({ path: three + '/examples/js/objects/Sky.js', contentType: 'text/javascript' })); }
  await p.route(/fonts\.g/, r => r.abort());
  await p.route(/voice-paul\.js/, async r => { await new Promise(s => setTimeout(s, 800)); r.continue(); }); // simulate a slow phone connection
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.addInitScript(() => { window.__plays = 0; window.__tts = 0; HTMLAudioElement.prototype.play = function () { if (!/^data:audio\/wav/.test(this.src)) window.__plays++; return Promise.resolve(); };
    if (window.speechSynthesis) speechSynthesis.speak = () => { window.__tts++; }; });
  await p.goto('file://' + root + '/index.html'); await p.waitForTimeout(2500);
  const before = await p.evaluate(() => !!window.PAUL_CLIPS);
  const btn = p.locator('.partnerBtn[data-partner=paul]'); await (process.env.DESKTOP ? btn.click() : btn.tap()); // choose Vs Paul by tapping
  await p.evaluate(() => speakPaul('Nice shot!')); // spoken while the clips are still downloading
  const early = await p.evaluate(() => ({ plays: window.__plays, tts: window.__tts }));
  await p.waitForFunction(() => window.PAUL_CLIPS, null, { timeout: 5000 }); await p.waitForTimeout(300);
  const res = await p.evaluate(lines => {
    const clean = t => t.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\.\.\./g, ', ').replace(/\b([A-Z]{2,})\b/g, w => w === 'I' ? w : w.toLowerCase()).replace(/\s+/g, ' ').trim();
    return { missing: lines.filter(t => !window.PAUL_CLIPS[voiceKey(clean(t))]), n: Object.keys(window.PAUL_CLIPS).length, plays: window.__plays, tts: window.__tts, vs: G.vsPaul };
  }, lines);
  console.log({ lines: lines.length, clips: res.n, missing: res.missing, loadedBeforeSelect: before, heldWhileLoading: early.plays === 0 && early.tts === 0, playsAfterLoad: res.plays, browserVoiceCalls: res.tts, vsPaul: res.vs, errs });
  const ok = !res.missing.length && !before && early.tts === 0 && res.plays >= 1 && res.tts === 0 && res.vs && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL'); await b.close(); process.exit(ok ? 0 : 1);
})();
