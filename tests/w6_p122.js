// W6 PR#122: Free Drive drink menu in Family vs chaos, repeated builds. VP=phone|desktop MODE=family|chaos
const path = require('path'); const { launch } = require('./lib');
(async () => {
  const vp = process.env.VP || 'desktop', mode = process.env.MODE || 'family', OUT = process.env.OUT || '.', phone = vp === 'phone', tag = `${vp}_${mode}`;
  if (!phone) { process.env.VW = 1280; process.env.VH = 720; }
  const { browser, page, log } = await launch(phone ? { deviceName: 'iPhone 14' } : {}); if (phone) await page.setViewportSize({ width: 390, height: 844 });
  const ev = (f, a) => page.evaluate(f, a);
  await ev(m => { localStorage.setItem('ccg-mode', m); }, mode); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => LOAD.finished, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(1500);
  console.log(tag, 'mode in effect', await ev(() => FAMILY.on));
  await ev(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2500);
  const BAD = /vodka|transfusion|virgin|alcohol|\bbar\b|beer|wine\b|cocktail|cigar/i; let badN = 0;
  for (let i = 0; i < 4; i++) { await ev(() => { cart.v = 0; if (G.drinksMenu) cancelDrinks(); openDrinks(); }); await page.waitForTimeout(i ? 300 : 2000);
    const r = await ev(() => ({ sub: document.querySelector('#drinkMenu .sub').textContent, items: [...document.querySelectorAll('#drinkList button')].map(b => b.innerText.replace(/\n/g, ' | ')) }));
    const txt = r.sub + ' ' + r.items.join(' '); const bad = txt.match(BAD); if (bad && mode === 'family') badN++;
    console.log(tag, 'build', i, 'sub:', JSON.stringify(r.sub), mode === 'family' ? ('BAD=' + (bad ? bad[0] : 'none')) : '', i === 0 ? JSON.stringify(r.items.slice(0, 2)) : '');
    if (i === 0) await page.screenshot({ path: path.join(OUT, `p122_${tag}_menu.png`) }); }
  // order the grape drink and listen: no browser-voice fallback
  await ev(() => { window.__fb = []; const s = SpeechSynthesis.prototype.speak; SpeechSynthesis.prototype.speak = function (u) { __fb.push(u.text); return s.apply(this, arguments); }; window.__pl = []; const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { __pl.push(1); return p.apply(this, arguments); }; });
  const idx = await ev(() => { const i = [...document.querySelectorAll('#drinkList button')].findIndex(b => /Grape fizz|Virgin Transfusion/.test(b.innerText)); if (i >= 0) document.querySelectorAll('#drinkList button')[i].click(); return i; });
  await page.waitForTimeout(9000); const v = await ev(() => ({ fb: __fb, plays: __pl.length })); console.log(tag, 'ordered grape drink index', idx, JSON.stringify(v));
  console.log(tag, 'RESULT', mode === 'family' ? (badN === 0 && idx >= 0 && v.fb.length === 0 ? 'PASS' : 'FAIL') : 'info', 'errors', log.errors.length, log.frame.length); await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
