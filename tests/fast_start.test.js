// Fast start (#141) and WebGL context loss. Run: node tests/fast_start.test.js   (GAME_ROOT, software GL; file:// like the offline build)
// 1. nothing heavy (character models, voice packs) is requested before the title is usable; they load afterwards, Daisy's entrance still plays
// 2. a mode tapped while the models are still loading waits behind "Getting Daisy ready…" and then starts with her model in place: no error
// 3. context loss + restore in the title, golf aim and Free Drive: loop pauses, "Restoring graphics…" shows, it resumes cleanly
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const HEAVY = /(models\/[^/]*\.glb\.js|voices\/voice-[a-z]+\.js)$/;
async function fresh(opt = {}) {
  const s = await launch({ device: opt.device });
  await s.page.addInitScript(([m]) => { try { localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-quick-done', '1'); } catch (e) {} window.__reqs = []; new PerformanceObserver(l => l.getEntries().forEach(e => __reqs.push([e.name, e.startTime]))).observe({ type: 'resource', buffered: true }); }, [opt.mode || 'chaos']);
  if (opt.delay) await s.page.route('**/models/*.glb.js', async r => { await new Promise(f => setTimeout(f, opt.delay)); r.continue(); });
  await s.page.reload(); await s.page.waitForFunction(() => window.__golf); return s;
}
(async () => {
  { // the preload list in the head matches the script tags, or a script goes back to being fetched on its own
    const html = require('fs').readFileSync(require('path').join(require('./lib').ROOT, 'index.html'), 'utf8'), all = re => [...html.matchAll(re)].map(m => m[1]);
    const tags = all(/^<script src="([^"]+)"/gm), pre = all(/^<link rel="preload" as="script" href="([^"]+)">/gm);
    ok(tags.length > 40 && tags.join() === pre.join(), `every script is preloaded, in order (${pre.length} preloads, ${tags.length} script tags; missing: ${tags.filter(x => !pre.includes(x)).join() || 'none'})`);
  }
  for (const [mode, device] of [['chaos', 'iphone'], ['family', undefined]]) {
    const s = await fresh({ mode, device }), { page } = s;
    await page.waitForFunction(() => LOAD.finished, null, { timeout: 60000 });
    const early = await page.evaluate(() => { const t = LOAD.finishedAt; return __reqs.filter(([n, st]) => /(glb\.js|voice-[a-z]+\.js)$/.test(n) && st < t - 1).map(r => r[0].split('/').pop()); });
    ok(early.length === 0, `${mode}: no model or voice file requested before the title is usable (${early.join(',') || 'none'})`);
    ok(await page.evaluate(() => !document.getElementById('loading').offsetParent && LOAD.finished), `${mode}: loading overlay gone`);
    await page.waitForFunction(() => LOAD.ready && ENT.state !== 'wait', null, { timeout: 180000, polling: 100 });
    ok(await page.evaluate(() => (famOn() ? !!DAISY_FAM.glb : !!DAISY.std) && !!CART_GLB.root), `${mode}: Daisy's model and the cart arrived in the background`);
    ok(await page.evaluate(() => ENT.state === 'drive' || ENT.state === 'park'), `${mode}: the entrance plays once her model is ready`);
    await page.waitForFunction(() => window.DAISY_CLIPS && DAISY_CLIPS.heart, null, { timeout: 120000 });
    ok(true, `${mode}: her voice pack loaded after the models`);
    ok(!s.log.errors.length && !s.log.frame.length, `${mode}: no JS errors (${s.log.errors.join('|').slice(0, 200)})`); await s.browser.close();
  }

  // 2. a tap while the models are still downloading (done in-page the moment the title is up, so software-GL lag cannot hide the window)
  for (const act of ['startBtn', 'driveBtn', 'Space']) {
    const s = await fresh({ delay: 4000 }), { page } = s;
    await page.addInitScript(a => { const iv = setInterval(() => { if (typeof LOAD === 'undefined' || !LOAD.finished) return; clearInterval(iv); window.__held = null; if (LOAD.ready) return; window.__held = { }; 
      if (a === 'Space') window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true })); else document.getElementById(a).click();
      Object.assign(__held, { st: G.state, shown: !document.getElementById('loading').hidden, txt: document.querySelector('#loading .lSub').textContent }); }, 2); }, act);
    await page.reload(); await page.waitForFunction(() => window.__golf);
    await page.waitForFunction(() => window.__held !== undefined, null, { timeout: 60000 });
    const held = await page.evaluate(() => window.__held);
    ok(held && held.st === 'title' && held.shown && /ready/i.test(held.txt), `${act}: tapped early -> title waits behind "${held && held.txt}"`);
    await page.waitForFunction(() => G.state !== 'title', null, { timeout: 120000, polling: 50 });
    ok(await page.evaluate(() => LOAD.ready && !!DAISY.std && !!CART_GLB.root && document.getElementById('loading').hidden), `${act}: it started once her model and the cart were in, overlay gone`);
    ok(!s.log.errors.length && !s.log.frame.length, `${act}: no JS errors`); await s.browser.close();
  }

  // 3. context loss
  for (const where of ['title', 'aim', 'chase', 'drive', 'flight']) {
    const s = await fresh({ device: 'iphone' }), { page } = s;
    await page.waitForFunction(() => LOAD.ready, null, { timeout: 180000 });
    if (where === 'chase' || where === 'flight') { await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 }); await page.evaluate(() => __golf.hit(0.9, -0.25)); await page.waitForFunction(w => G.state === w, where, { timeout: 120000, polling: 10 }); }
    if (where === 'aim') { await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 }); }
    if (where === 'drive') { await page.evaluate(() => document.getElementById('driveBtn').click()); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 120000 }); }
    await page.evaluate(() => { window.__draws = 0; const r = __golf.renderer, o = r.render.bind(r); r.render = (...a) => { __draws++; return o(...a); }; });
    await page.waitForFunction(() => __draws > 2, null, { timeout: 60000 });
    const st0 = await page.evaluate(() => G.state); s.log.console.length = 0;
    await page.evaluate(() => { const gl = __golf.renderer.getContext(); window.__ext = gl.getExtension('WEBGL_lose_context'); __ext.loseContext(); });
    await page.waitForFunction(() => __golf.GFX.lost, null, { timeout: 10000 });
    const shown = await page.evaluate(() => { const m = document.getElementById('glLost'); return !m.hidden && /Restoring graphics/.test(m.textContent) && m.getBoundingClientRect().width > 0; });
    ok(shown, `${where}: "Restoring graphics…" is shown on context loss`);
    const d0 = await page.evaluate(() => __draws); await page.waitForTimeout(1200);
    ok(await page.evaluate(d => __draws === d, d0), `${where}: the loop is paused while the context is lost`);
    await page.evaluate(() => __ext.restoreContext());
    await page.waitForFunction(() => !__golf.GFX.lost, null, { timeout: 20000 });
    ok(await page.evaluate(() => document.getElementById('glLost').hidden), `${where}: message gone after restore`);
    const d1 = await page.evaluate(() => __draws); await page.waitForFunction(d => __draws > d + 2, d1, { timeout: 60000 });
    ok(true, `${where}: rendering resumed after restore`);
    const fin = await page.evaluate(() => { const gl = __golf.renderer.getContext(); return { lost: gl.isContextLost(), err: gl.getError(), st: G.state, programs: __golf.renderer.info.programs.length }; });
    ok(!fin.lost && fin.err === 0 && fin.st === st0 && fin.programs > 0, `${where}: context live, no GL error, state kept (${JSON.stringify(fin)})`);
    await page.waitForTimeout(500); const ce = s.log.console.filter(c => /^error/.test(c) && !/ERR_FAILED|fonts\.g/.test(c)); ok(!ce.length, `${where}: no console errors after context loss (${ce.join('|').slice(0, 200)})`);
    ok(!s.log.errors.length && !s.log.frame.length, `${where}: no JS errors (${s.log.errors.join('|').slice(0, 300)})`); await s.browser.close();
  }
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
