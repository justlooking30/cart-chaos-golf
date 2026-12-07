// W6 PR#110 Family "Snack tab" wording sweep. VP=phone|desktop  MODE=family|chaos
const path = require('path'); const { launch } = require('./lib');
(async () => {
  const vp = process.env.VP || 'phone', mode = process.env.MODE || 'family', OUT = process.env.OUT || '.', phone = vp === 'phone', tag = `${vp}_${mode}`;
  if (!phone) { process.env.VW = 1280; process.env.VH = 720; }
  const { browser, page, log } = await launch(phone ? { deviceName: 'iPhone 14' } : {}); if (phone) await page.setViewportSize({ width: 390, height: 844 });
  const ev = (f, a) => page.evaluate(f, a), sh = n => page.screenshot({ path: path.join(OUT, `p110_${tag}_${n}.png`) });
  await ev(m => { localStorage.setItem('ccg-mode', m); }, mode); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => LOAD.finished, null, { timeout: 60000 }).catch(() => {}); await page.waitForTimeout(1500);
  const BAD = /bar tab|\bbar\b(?! ?\d)|alcohol|beer|wine\b|cocktail|whisk|bourbon|vodka|\brum\b|tequila|margarita|cigar|booze|tipsy|drunk|liquor|\bpub\b|bartend/i;
  const found = {}; const scan = async label => { const t = await ev(() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const e = n.parentElement; if (!e || /SCRIPT|STYLE/.test(e.tagName)) continue; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); if (r.width > 0 && r.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' && !e.closest('.hidden,[hidden]') && n.textContent.trim()) out.push(n.textContent.trim()); } return out; });
    found[label] = { n: t.length, bad: t.filter(x => BAD.test(x)), tabs: t.filter(x => /tab\b/i.test(x)) }; };
  console.log(tag, 'mode in effect:', await ev(() => FAMILY.on));
  await scan('title'); await sh('title');
  await ev(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(3000); await scan('aim'); await sh('aim');
  await ev(() => openDrinks()); await page.waitForTimeout(2500); await scan('drinks_menu_golf'); await sh('drinks_golf');
  await ev(() => { if (G.drinksMenu) cancelDrinks(); G.tab = 7; });
  // hole card
  await ev(() => { try { hit(.9, 0); } catch (e) {} }); await page.waitForTimeout(500);
  await ev(() => { if (typeof showCard === 'function') { G.strokes = 3; showCard(); } }).catch(() => {}); await page.waitForTimeout(1500); await scan('card'); await sh('card');
  const card = await ev(() => document.querySelector('#card, #scoreCard, .card') ? document.querySelector('#card, #scoreCard, .card').innerText.slice(0, 300) : null);
  await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => LOAD.finished, null, { timeout: 60000 }).catch(() => {});
  await ev(() => { startDrive(); }); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2500); await scan('drive_hud'); await sh('drive_hud');
  await ev(() => { cart.v = 0; openDrinks(); }); await page.waitForTimeout(2500); await scan('drinks_menu_drive'); await sh('drinks_drive');
  await ev(() => { if (G.drinksMenu) cancelDrinks(); });
  await ev(() => { const b = document.querySelector('[data-open=helpSheet]'); }); 
  for (const [k, v] of Object.entries(found)) console.log(tag, k, 'texts', v.n, 'BAD:', JSON.stringify(v.bad).slice(0, 300), 'tabs:', JSON.stringify(v.tabs).slice(0, 200));
  console.log(tag, 'card text:', JSON.stringify(card)); console.log(tag, 'errors', log.errors.length, log.frame.length); await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
