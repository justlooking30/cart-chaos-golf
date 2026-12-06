const { open } = require('./lib'); (async () => {
  const { b, page, shot, sleep, logs } = await open();
  await sleep(4000);
  await page.locator('.courseBtn[data-course=coast]').tap(); await page.locator('.diffBtn[data-diff=easy]').tap();
  await page.locator('#startBtn').tap(); await sleep(3000);
  const st = () => page.evaluate(() => ({ s: G.state, ph: G.enc && G.enc.phase, ty: G.enc && G.enc.type, m: G.meter.phase, v: +G.meter.v.toFixed(2), str: G.strokes, hole: G.hole, tab: G.tab, bub: (document.getElementById('bubbleText')||{}).textContent, msg: document.getElementById('msg').textContent,
    help: !document.getElementById('helpPrompt').classList.contains('hidden'), menu: !document.getElementById('drinkMenu').classList.contains('hidden'), cig: !document.getElementById('cigarAsk').classList.contains('hidden'), card: !document.getElementById('card').classList.contains('hidden') }));
  const center = id => page.evaluate(id => { const b = document.getElementById(id).getBoundingClientRect(); return [b.x + b.width/2, b.y + b.height/2]; }, id);
  const tap = async id => { const r = await center(id); await page.touchscreen.tap(r[0], r[1]); };
  const seen = {}; let ordered = 0, nshots = 0, lastBub = '', lastMsg='';
  const t0 = Date.now();
  for (let it = 0; it < 3000 && Date.now() - t0 < 540000; it++) {
    const s = await st(); const key = s.s + (s.ph || '') + (s.menu ? 'M' : '') + (s.cig ? 'C' : '') + (s.card ? 'K' : '') + 'h' + s.hole;
    seen[key] = (seen[key] || 0) + 1;
    if (seen[key] === 1 || (s.bub && s.bub !== lastBub) || (s.msg && s.msg !== lastMsg && s.s!=='aim')) {
      lastBub = s.bub; lastMsg = s.msg; const n = Object.keys(seen).length; const f = '20_' + String(it).padStart(4, '0') + '_' + key;
      console.log(it, JSON.stringify(s)); await shot(f);
    }
    if (s.card) { await shot('29_card_' + it); const clicked = await page.evaluate(() => { const b = document.querySelector('#card button'); if (b) { b.click(); return b.textContent; } }); console.log('card btn', clicked); await sleep(1500); }
    else if (s.menu) { await sleep(800); await shot('30_drinkmenu_' + ordered); const btns = await page.evaluate(() => [...document.querySelectorAll('#drinkList button')].map(b => b.textContent.replace(/\s+/g, ' ').slice(0, 60))); console.log(btns);
      const want = ordered === 0 ? 'Special' : ordered === 1 ? 'Cigar' : 'Ice water'; ordered++;
      await page.evaluate(w => { const bs = [...document.querySelectorAll('#drinkList button')]; (bs.find(b => b.textContent.includes(w)) || bs[0]).click(); }, want); await sleep(1500); }
    else if (s.cig) { await shot('31_cigar_' + it); await tap('cigYes'); await sleep(1000); }
    else if (s.help) { await tap('helpPrompt'); }
    else if (s.s === 'aim' && s.m === 0 && s.str >= 3 && ordered === 0 && !s.menu) { await tap('drinkBtn'); await sleep(1500); }
    else if (s.s === 'aim' && s.m === 0) { await tap('tSwing'); }
    else if (s.s === 'aim' && s.m === 1 && s.v > .85) { await tap('tSwing'); nshots++; }
    else if (s.s === 'aim' && s.m === 2 && s.v < .03) await tap('tSwing');
    else if (s.s === 'chase' && !s.help) { /* stay put: she just stands there like a casual player who panics */ }
    await sleep(150);
  }
  console.log(JSON.stringify(await st())); console.log(logs.filter(l => !/GL Driver/.test(l)).slice(-10).join('\n')); await b.close();
})();
