/* Headless check that audio recovers from interruptions (issue #42): hidden -> visible, context.suspend() -> next tap, on a phone and a desktop viewport.
   Run: node tests/audio_resume.test.js [GAME_ROOT]   Needs Playwright and local three r128 (see tests/voice_fallback.test.js). */
const { chromium, devices } = require('playwright'); const path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..')), THREE = process.env.CCG_THREE || '/opt/ccg/three128/package';
const fails = [];
const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails.push(msg); };
async function run(name, ctxOpts, tap) {
  console.log(name);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const c = await b.newContext(ctxOpts), p = await c.newPage(), errors = [];
  await p.route('**/*', r => { const u = r.request().url();
    if (/three(\.min)?\.js/.test(u) && /r128|three@0\.128/.test(u) && !/GLTF/.test(u)) return r.fulfill({ path: THREE + '/build/three.min.js', contentType: 'text/javascript' });
    if (/GLTFLoader/.test(u)) return r.fulfill({ path: THREE + '/examples/js/loaders/GLTFLoader.js', contentType: 'text/javascript' });
    return u.startsWith('file:') ? r.continue() : r.abort(); });
  p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(() => { window.__vis = 'visible'; Object.defineProperty(document, 'visibilityState', { get: () => window.__vis }); Object.defineProperty(document, 'hidden', { get: () => window.__vis === 'hidden' }); });
  await p.addInitScript(() => { try { if (!localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} }); // #77: skip the first-launch mode choice, these tests run Full chaos
  await p.goto('file://' + root + '/index.html'); await p.waitForTimeout(2500);
  const st = () => p.evaluate(() => AC ? AC.state : 'none'), setVis = v => p.evaluate(v => { window.__vis = v; document.dispatchEvent(new Event('visibilitychange')); }, v);
  await tap(p, '#startBtn'); await p.waitForTimeout(1500);
  await p.evaluate(() => { loadVoicePack('heart'); }); await p.waitForFunction(() => !!(window.DAISY_CLIPS && DAISY_CLIPS.heart), null, { timeout: 20000 });
  check(await st() === 'running', 'context running after the first tap (' + await st() + ')');
  // 1. app goes to the background: nothing keeps playing
  await p.evaluate(() => { voiceOn = true; muted = false; speak('Nice shot, hon!'); }); await p.waitForTimeout(300);
  await setVis('hidden'); await p.waitForTimeout(300);
  check(await st() === 'suspended', 'hidden suspends the context (' + await st() + ')');
  check(await p.evaluate(() => !clipAudio), 'hidden stops the playing clip');
  // 2. back to the foreground: resumes without a tap
  await setVis('visible'); await p.waitForTimeout(500);
  check(await st() === 'running', 'visible resumes the context (' + await st() + ')');
  // 3. an interruption suspends the context behind the game's back; the next tap resumes it
  await p.evaluate(() => AC.suspend()); await p.waitForTimeout(300);
  check(await st() === 'suspended', 'context suspended by an interruption');
  await tap(p, 'body'); await p.waitForTimeout(500);
  check(await st() === 'running', 'next tap resumes the context (' + await st() + ')');
  // 4. window focus also resumes
  await p.evaluate(() => AC.suspend()); await p.waitForTimeout(200); await p.evaluate(() => dispatchEvent(new Event('focus'))); await p.waitForTimeout(500);
  check(await st() === 'running', 'focus resumes the context (' + await st() + ')');
  // 5. a Daisy clip plays after resuming
  const played = await p.evaluate(async () => { voiceOn = true; muted = false; speak('Smooth swing, champ!'); for (let i = 0; i < 40 && !(clipAudio && clipAudio.currentTime > 0); i++) await new Promise(r => setTimeout(r, 100)); const a = clipAudio; window.__dbg = a ? [a.paused, a.error && a.error.code, a.currentTime, a.readyState] : 'noclip'; return !!a && !a.paused && !a.error && a.currentTime > 0; });
  if (!played) console.log('   debug', JSON.stringify(await p.evaluate(() => window.__dbg)));
  check(played, 'a Daisy clip plays after resuming');
  check(!errors.length, 'no JS errors' + (errors.length ? ': ' + errors[0] : ''));
  await b.close();
}
(async () => {
  await run('desktop', { viewport: { width: 1280, height: 800 } }, (p, sel) => p.click(sel, { force: true }));
  await run('phone', { ...devices['iPhone 13'] }, (p, sel) => p.tap(sel, { force: true }));
  console.log(fails.length ? fails.length + ' failed' : 'all passed'); process.exit(fails.length ? 1 : 0);
})();
