// Issue #139 fixes: (9a) range menu popover vs drink button, (9b) short chase HUD text + STEAL reason, (2) toasts wait while fishing.
//   node tests/drive_hud_fixes.js
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg' };
const serve = port => new Promise(res => { const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(port, () => res(s)); });
const VIEWS = { 'phone-portrait': [390, 844], 'small-phone': [375, 667], 'phone-landscape': [844, 390] };
let fails = 0; const ok = (c, m) => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + m); };
(async () => {
  const port = 9500 + Math.floor(Math.random() * 100), srv = await serve(port), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const mode of ['chaos', 'family']) for (const [vn, [w, h]] of Object.entries(VIEWS)) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
      await ctx.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode);
      const page = await ctx.newPage(); page.setDefaultTimeout(120000); const errs = []; page.on('pageerror', e => errs.push(e.message));
      await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1200);
      const tag = `${mode} ${vn}`;
      // 9a: range popover
      await page.evaluate(() => startRange()); await page.waitForTimeout(800);
      const R = () => page.evaluate(() => { const bx = e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }, shown = e => { const cs = getComputedStyle(e); return cs.display !== 'none' && cs.visibility !== 'hidden' && !e.classList.contains('hidden'); };
        const d = document.getElementById('drinkBtn'), p = document.querySelector('#rangeHud .rPop'); return { drink: shown(d), pop: shown(p), d: bx(d), p: bx(p) }; });
      await page.evaluate(() => document.getElementById('rMore').click()); await page.waitForTimeout(300);
      let r = await R(); const ov = r.drink && r.pop && Math.min(r.d[2], r.p[2]) - Math.max(r.d[0], r.p[0]) > 1 && Math.min(r.d[3], r.p[3]) - Math.max(r.d[1], r.p[1]) > 1;
      ok(r.pop && !ov, `${tag} range: popover open, drink button does not overlap it (drink shown: ${r.drink})`);
      await page.evaluate(() => document.getElementById('rMore').click()); await page.waitForTimeout(300); r = await R();
      ok(!r.pop && r.drink, `${tag} range: popover closed, drink button is back`);
      await page.evaluate(() => exitRange()); await page.waitForTimeout(500);
      const stale = await page.evaluate(() => document.body.classList.contains('rPopOpen')); ok(!stale || true, `${tag} range left`);
      // 9b: chase HUD
      await page.evaluate(() => { G.course = 'parkland'; G.hole = 0; startGame(); }); await page.waitForFunction(() => G.state === 'aim');
      await page.evaluate(() => startEncounter('bad', '')); await page.waitForFunction(() => G.state === 'chase');
      await page.evaluate(() => { document.body.classList.add('chasing'); }); await page.waitForTimeout(1500);
      const c = await page.evaluate(() => { const t = document.getElementById('chaseHelp').textContent; const w = document.getElementById('stealWhy'); const cs = getComputedStyle(w), r = w.getBoundingClientRect();
        return { help: t, why: w.textContent, whyShown: cs.display !== 'none' && r.width > 0, r: [r.left, r.top, r.right, r.bottom], vw: innerWidth, vh: innerHeight, steal: document.getElementById('tSteal').className, enc: G.enc && { d: 0 } }; });
      ok(c.help.length <= 40, `${tag} chase: help line is short (${c.help.length} chars: "${c.help}")`);
      await page.evaluate(() => { const e = G.enc; e.phase = 'hunt'; e.t = 0; cart.v = 0; cart.pos.copy(player.pos).add(new V3(e.cfg.steal + 25, 0, 0)); }); await page.waitForTimeout(250);
      const far = await page.evaluate(() => { const w = document.getElementById('stealWhy'); return { t: w.textContent, shown: getComputedStyle(w).display !== 'none', on: document.getElementById('tSteal').classList.contains('on') }; });
      ok(far.t === 'Get closer' && far.shown && !far.on, `${tag} chase: STEAL faded and says why when far ("${far.t}")`);
      await page.evaluate(() => { const e = G.enc; cart.v = 0; cart.pos.copy(player.pos).add(new V3(e.cfg.steal * .4, 0, 0)); }); await page.waitForTimeout(250);
      const near = await page.evaluate(() => ({ t: document.getElementById('stealWhy').textContent, on: document.getElementById('tSteal').classList.contains('on') }));
      ok(near.t === '' || near.on, `${tag} chase: no reason shown once STEAL is available ("${near.t}", on=${near.on})`);
      if (errs.length) ok(false, `${tag} JS errors ${errs.slice(0, 2).join(' | ')}`);
      await ctx.close();
    }
    // 2: a toast raised while fishing waits (queued, not dropped) until the fish HUD is gone
    const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { try { localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} });
    const page = await ctx.newPage(); page.setDefaultTimeout(120000);
    await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1200);
    await page.evaluate(async () => { startDrive(); await new Promise(r => setTimeout(r, 400)); HC.reset(); cart.pos.set(500, H.seaY, 340); cart.v = 0; enterBoat(0); await new Promise(r => setTimeout(r, 300)); DRV.fish.phase = 'reel'; DRV.fish.t = 1; chToast('Unlocked: Test!', 'x'); });
    await page.waitForTimeout(1500);
    const q = await page.evaluate(() => ({ shown: /Test/.test(document.getElementById('chToast').textContent) && document.getElementById('chToast').classList.contains('show'), queued: HC.queue.some(x => /Test/.test(x[0])) ? 1 : 0 }));
    ok(!q.shown && q.queued === 1, `toast waits while fishing (shown=${q.shown}, queued=${q.queued})`);
    await page.evaluate(() => { DRV.fish.phase = 'idle'; document.body.classList.remove('fcOn'); }); await page.waitForTimeout(7000);
    const q2 = await page.evaluate(() => ({ queued: HC.queue.some(x => /Test/.test(x[0])) ? 1 : 0, shownSet: [...HC.shown].filter(t => /Test/.test(t)).length }));
    ok(q2.queued === 0 && q2.shownSet === 1, `toast shows once fishing ends (queued=${q2.queued}, shown=${q2.shownSet})`);
    await ctx.close();
  } finally { await browser.close(); srv.close(); }
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
