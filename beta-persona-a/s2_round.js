const { open } = require('./lib'); (async () => {
  const { b, page, shot, sleep, logs } = await open();
  await sleep(4000);
  await page.locator('.courseBtn[data-course=coast]').tap(); await page.locator('.diffBtn[data-diff=easy]').tap();
  await page.locator('#startBtn').tap(); await sleep(3000); await shot('10_hole1_start');
  const st = () => page.evaluate(() => ({ s: G.state, ph: G.enc && G.enc.phase, m: G.meter.phase, v: +G.meter.v.toFixed(2), str: G.strokes, club: G.club, bub: (document.getElementById('bubbleText')||{}).textContent, msg: document.getElementById('msg').textContent }));
  const tapSwing = async () => { const r = await page.evaluate(() => { const b = document.getElementById('tSwing').getBoundingClientRect(); return [b.x + b.width/2, b.y + b.height/2]; }); await page.touchscreen.tap(r[0], r[1]); };
  let n = 0, last = '', shots = 0;
  for (let it = 0; it < 400; it++) {
    const s = await st(); const key = s.s + s.ph;
    if (key !== last) { last = key; n++; console.log(it, JSON.stringify(s)); await shot('11_' + String(n).padStart(2, '0') + '_' + s.s + (s.ph || '')); }
    if (s.s === 'aim' && s.m === 0) { await tapSwing(); }
    else if (s.s === 'aim' && s.m === 1 && s.v > .85) await tapSwing();
    else if (s.s === 'aim' && s.m === 2 && s.v < .03) await tapSwing();
    else if (s.s === 'chase' || s.s==='cart' ) { if (n > 12) break; }
    if (n > 14) break;
    await sleep(120);
  }
  console.log(logs.filter(l=>!/GL Driver/.test(l)).slice(-10).join('\n')); await b.close();
})();
