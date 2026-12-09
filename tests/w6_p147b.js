// W6 PR#147: does a goal toast / banner / Daisy line stack on the course and in Free Drive? GAME_ROOT=tree  OUT=dir
const path = require('path'); const { launch } = require('./lib');
const VIEWS = { 'phone-portrait': [390, 844, 1], 'small-phone': [375, 667, 1], 'phone-landscape': [844, 390, 1], desktop: [1280, 720, 0] };
(async () => {
  const OUT = process.env.OUT || '.'; const results = [];
  for (const mode of ['chaos']) for (const [vn, [w, h, touch]] of Object.entries(VIEWS).filter(([k]) => k === 'small-phone' || k === 'phone-landscape')) {
    if (!touch) { process.env.VW = w; process.env.VH = h; }
    const { browser, page, log } = await launch(touch ? { deviceName: 'iPhone 14' } : {}); await page.setViewportSize({ width: w, height: h });
    await page.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-quick-done', '1'); } catch (e) {} }, mode); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => window.ENT ? (ENT.state === 'park' || ENT.state === 'done' || ENT.state === 'wait') : true, null, { timeout: 120000 }).catch(() => {}); await page.waitForTimeout(1000);
    const ev = (f, a) => page.evaluate(f, a);
    const measure = async (label) => { await page.waitForTimeout(250); const r = await ev(() => { const out = {}, ids = ['bubble', 'chToast', 'hcNote', 'msg', 'fishHud', 'fishCoach', 'tl', 'tr']; for (const id of ids) { const e = document.getElementById(id); if (!e) continue; const b = e.getBoundingClientRect(), cs = getComputedStyle(e); const vis = b.width > 2 && b.height > 2 && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .05 && !e.classList.contains('hidden') && !e.closest('.hidden'); if (vis) out[id] = [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom), (e.textContent || '').trim().slice(0, 28)]; }
      const ks = Object.keys(out), hits = []; for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const a = out[ks[i]], c = out[ks[j]]; if (a[0] < c[2] - 2 && c[0] < a[2] - 2 && a[1] < c[3] - 2 && c[1] < a[3] - 2) hits.push(ks[i] + '×' + ks[j]); } return { out, hits }; });
      results.push({ mode, view: vn, state: label, hits: r.hits, vis: Object.keys(r.out) }); await page.screenshot({ path: path.join(OUT, `p147_stack2_${mode}_${vn}_${label}.png`) }); };
    // Free Drive: Daisy line + goal toast + banner together
    await ev(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2500);
    await ev(() => { say("Whee, this is a long chatty Daisy line to see where it lands.", 8); chToast('🏆 Goal done', 'Details in Goals'); showMsg('Nice jump!', 'sub text', 6); }); await measure('drive');
    // on the course (aim)
    await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
    await ev(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(2500);
    await ev(() => { say("Oh honey, a goal toast might land during this Daisy line on the course.", 8); chToast('🏆 Goal done', 'Details in Goals'); showMsg('Banner on the course', 'sub', 6); }); await measure('aim');
    await browser.close();
  }
  for (const r of results) console.log(`${r.mode}/${r.view}/${r.state}: ${r.hits.length ? 'STACK ' + r.hits.join(',') : 'ok'} (visible: ${r.vis.join(',')})`);
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
