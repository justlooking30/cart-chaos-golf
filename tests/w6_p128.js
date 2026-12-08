// W6 PR#128 title entrance: parked cart placement + first-frames hitch. GAME_ROOT=<tree> TAG VP=phone|land|desktop MODE=chaos|family Q=auto|low
const path = require('path'); const { launch } = require('./lib');
(async () => {
  const vp = process.env.VP || 'phone', mode = process.env.MODE || 'chaos', TAG = process.env.TAG || 'x', q = process.env.Q || 'auto', OUT = process.env.OUT || '.';
  const dims = { phone: [390, 844], land: [844, 390], se: [375, 667], desktop: [1280, 720] }[vp];
  if (vp === 'desktop') { process.env.VW = 1280; process.env.VH = 720; }
  const { browser, page, log } = await launch(vp === 'desktop' ? {} : { deviceName: 'iPhone 14' }); await page.setViewportSize({ width: dims[0], height: dims[1] });
  const ev = (f, a) => page.evaluate(f, a), tag = `${TAG}_${vp}_${mode}_${q}`;
  await page.addInitScript(([m, qq]) => { try { localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-quality', qq); localStorage.setItem('ccg-quick-done', '1'); } catch (e) {} }, [mode, q]);
  await page.reload(); await page.waitForFunction(() => window.__golf && window.ENT);
  await ev(() => { window.__iv = []; let last = 0, on = false, t0 = 0; const f = t => { if (ENT.state === 'drive' && !on) { on = true; t0 = t; } if (on && t - t0 < 2500) { if (last) __iv.push(Math.round(t - last)); } last = t; requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await page.waitForFunction(() => ENT.state === 'park', null, { timeout: 180000 }); await page.waitForTimeout(1500);
  const iv = await ev(() => __iv.slice()); const mx = Math.max(...iv, 0), sorted = iv.slice().sort((a, b) => a - b), med = sorted[Math.floor(sorted.length / 2)] || 0;
  const geo = await ev(() => { const g = cart.group, b = new THREE.Box3().setFromObject(g), pts = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { const v = new THREE.Vector3(x, y, z).project(camera); pts.push([(v.x + 1) / 2 * innerWidth, (1 - v.y) / 2 * innerHeight]); }
    const l = Math.min(...pts.map(p => p[0])), r = Math.max(...pts.map(p => p[0])), t = Math.min(...pts.map(p => p[1])), bt = Math.max(...pts.map(p => p[1]));
    const rects = {}; for (const [k, sel] of [['panel', '.tmain'], ['start', '#startBtn'], ['drive', '#driveBtn'], ['range', '#rangeBtn'], ['help', '[data-open=helpSheet]'], ['settings', '[data-open=settingsSheet]']]) { const e = document.querySelector(sel); if (!e) continue; const r2 = e.getBoundingClientRect(); if (r2.width > 0) rects[k] = [r2.left, r2.top, r2.right, r2.bottom]; }
    const area = (a) => Math.max(0, a[2] - a[0]) * Math.max(0, a[3] - a[1]), inter = (a, c) => area([Math.max(a[0], c[0]), Math.max(a[1], c[1]), Math.min(a[2], c[2]), Math.min(a[3], c[3])]);
    const box = [l, t, r, bt], total = area(box), off = total - inter(box, [0, 0, innerWidth, innerHeight]); const under = {}; for (const [k, v] of Object.entries(rects)) under[k] = Math.round(inter(box, v) / total * 100);
    return { box: box.map(Math.round), offPct: Math.round(off / total * 100), under, vw: innerWidth, vh: innerHeight, state: ENT.state, vis: g.visible }; });
  await page.screenshot({ path: path.join(OUT, `p128_${tag}.png`) });
  console.log(tag, JSON.stringify({ maxFrameMs: mx, medianMs: med, n: iv.length, geo, errors: log.errors.length, frame: log.frame.length })); await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
