// Food and drink are on the house (members' privileges). Run: node tests/free_food_drink.js   (GAME_ROOT optional; software GL)
// In Classic and Family it orders every drink in the pool and the footlong through the real menu buttons and checks: the menu says "On the house" (no $ anywhere in it),
// the order message has no $, the HUD count (Drinks / Snacks) goes up by one and shows no money, the money tab stays 0;
// cigars (Classic) are on the house too, count alongside the drinks and the cigar prompt shows no price; the hole card and the Paul match card show no $; an old saved round (with a drink-money tab) loads with the tab cleared.
const { launch } = require('./lib');
let fails = 0; const ok = (c, m, d) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || d === undefined ? '' : ' ' + JSON.stringify(d))); if (!c) fails++; };
(async () => {
  for (const mode of ['chaos', 'family']) {
    const fam = mode === 'family', label = fam ? 'Family' : 'Classic', unit = fam ? 'Snacks' : 'Drinks';
    const { browser, page, log } = await launch({ mode });
    await page.evaluate(() => { localStorage.setItem('ccg-guided', 'done'); localStorage.setItem('ccg-quick-done', '1'); });
    await page.reload(); await page.waitForFunction(() => window.__golf);
    await page.evaluate(() => { (setLen('quick'), document.getElementById('startBtn').click()); });
    await page.waitForFunction(() => __golf.G.state === 'aim', null, { timeout: 240000 }).catch(() => {});
    // 1. the HUD label and a clean start
    const h0 = await page.evaluate(() => { updateHud(.016); return { lbl: $('tabLbl').textContent, tab: $('tab').textContent, money: /\$/.test($('tabLbl').parentElement.textContent) }; });
    ok(h0.lbl === unit && h0.tab === '0' && !h0.money, `${label}: the HUD reads "${unit} 0", no $ ("${h0.lbl} ${h0.tab}")`, h0);
    // 2. every item, ordered from the real menu button
    await page.evaluate(() => startDrive()); await page.waitForFunction(() => __golf.G.state === 'drive', null, { timeout: 60000 });
    const items = await page.evaluate(() => [...DRINK_POOL.filter(d => ADULT.alcohol || !d.alc), FOOTLONG].map(d => d.name));
    ok(items.length >= (fam ? 8 : 11), `${label}: ${items.length} food and drink items to order (${items.slice(0, 3).join(', ')}, ... ${items[items.length - 1]})`);
    await page.evaluate(() => { window.__msgs = []; const o = showMsg; showMsg = (a, b, ...r) => { __msgs.push(String(a) + ' ' + String(b || '')); return o(a, b, ...r); }; });
    let bad = [];
    for (let i = 0; i < items.length; i++) {
      const r = await page.evaluate(async idx => {
        const all = [...DRINK_POOL.filter(d => ADULT.alcohol || !d.alc), FOOTLONG], d = all[idx];
        MIX.active = false; MIX.holding = false; SERVE.on = false; MIX.offer = false; G.drinksMenu = false;
        const save = menuToday; menuToday = () => [d]; showDrinkMenu(); menuToday = save;
        const menu = $('drinkMenu'), btn = menu.querySelector('.drinkList button'), priceTxt = btn.querySelector('.price').textContent, menuTxt = menu.textContent, sub = menu.querySelector('.sub').textContent;
        const before = { served: G.served, tab: G.tab }; btn.click();
        const msg = __msgs[__msgs.length - 1] || ''; updateHud(.016);
        return { name: d.name, price: d.price, priceTxt, menuMoney: /\$/.test(menuTxt), sub, msg, msgMoney: /\$/.test(msg), dServed: G.served - before.served, dTab: G.tab - before.tab, hud: $('tab').textContent, hudMoney: /\$/.test($('tabLbl').parentElement.textContent), served: G.served };
      }, i);
      const good = r.price === 0 && r.priceTxt === 'On the house' && !r.menuMoney && /on the house/i.test(r.sub) && !r.msgMoney && /on the house/i.test(r.msg) && r.dServed === 1 && r.dTab === 0 && r.hud === String(r.served) && !r.hudMoney;
      if (!good) bad.push(r);
      await page.waitForTimeout(60);
    }
    ok(!bad.length, `${label}: every item is "On the house", the order message has no $, the HUD count goes up by one and the money tab stays 0 (${items.length - bad.length}/${items.length})`, bad.slice(0, 2));
    const total = await page.evaluate(() => ({ served: G.served, tab: G.tab }));
    ok(total.served === items.length && total.tab === 0, `${label}: the HUD count is ${total.served} after ${items.length} orders and no money was added`, total);
    // 3. cigars (Classic only: Family has no cigars) are on the house too and count alongside the drinks
    if (!fam) {
      const c = await page.evaluate(() => {
        const out = []; for (const cig of CIGARS) { MIX.active = false; MIX.holding = false; SERVE.on = false; MIX.offer = false; const s0 = G.served, m0 = __msgs.length; chooseDrink(cig); updateHud(.016); out.push({ name: cig.name, price: cig.price, dServed: G.served - s0, tab: G.tab, hud: $('tab').textContent, hudMoney: /\$/.test($('tabLbl').parentElement.textContent), msg: __msgs.slice(m0).join('|') }); }
        MIX.active = false; MIX.holding = false; SERVE.on = false; cigarOfferAsk(() => {}, () => {}); const ask = $('cigarAsk').textContent; $('cigarAsk').classList.add('hidden'); MIX.asking = false; MIX.askKind = '';
        return { out, ask };
      });
      ok(c.out.length === 2 && c.out.every(x => x.price === 0 && x.dServed === 1 && x.tab === 0 && !x.hudMoney && !/\$/.test(x.msg) && /on the house/i.test(x.msg)), `Classic: the cigar and the premium cigar are on the house, counted with the drinks (HUD ${c.out.map(x => x.hud).join(' then ')}), no $`, c.out);
      ok(!/\$/.test(c.ask) && /on the house/i.test(c.ask), `Classic: the "Care for a cigar with that?" prompt has no price ("${c.ask.trim().slice(0, 60)}")`, c.ask);
    } else {
      ok(await page.evaluate(() => !ADULT.alcohol), 'Family: no alcohol, so no cigar offer');
    }
    // 4. the hole card and a Paul match card carry no $ for food and drink
    await page.evaluate(() => { backToTitle(); setLen('front9'); }); await page.waitForTimeout(300);
    const cards = await page.evaluate(() => {
      const out = [];
      for (const vs of [false, true]) { setPartner(vs ? 'paul' : 'solo'); startGame(true); G.hole = vs ? 0 : 2; G.scores = vs ? [] : [4, 4]; G.strokes = 4; G.tab = 0; G.served = 3; holeDone(); out.push($('cardBody').textContent); $('card').classList.add('hidden'); backToTitle(); }
      return out;
    });
    ok(cards.every(t => new RegExp(unit + ': 3').test(t) && !/\$/.test(t) && !/\btab\b/i.test(t)), `${label}: the hole card and the match card say "${unit}: 3", no $ and no tab`, cards.map(t => t.slice(-120)));
    // 5. saves: an old round (drink money on its tab, no schema marker) loads with the tab cleared; a new one keeps its count
    const sv = await page.evaluate(() => {
      const base = { v: 1, course: 'coast', hole: 1, scores: [3], diff: 'easy', strokes: 2, len: 'front3', ball: [10, 40], vsPaul: false, tab: 17 };
      localStorage.setItem('ccg-round', JSON.stringify(base)); const old = roundLoad();
      localStorage.setItem('ccg-round', JSON.stringify({ ...base, tab: 0, served: 4, sv: 2 })); const cur = roundLoad();
      localStorage.setItem('ccg-round', JSON.stringify({ ...base, tab: 0, served: '<b>x', sv: 2 })); const hostile = roundLoad();
      localStorage.removeItem('ccg-round');
      return { old: old && [old.tab, old.served], cur: cur && [cur.tab, cur.served], hostile: hostile && [hostile.tab, hostile.served] };
    });
    ok(sv.old && sv.old[0] === 0 && sv.old[1] === 0 && sv.cur && sv.cur[1] === 4 && sv.hostile && sv.hostile[1] === 0, `${label}: an old saved round loads with its drink-money tab cleared, a new one keeps its count, a hostile count is cleaned`, sv);
    ok(!log.errors.length, `${label}: no JS errors`, log.errors.slice(0, 2));
    await browser.close();
  }
  console.log(fails ? `\n${fails} FAILED` : '\nall passed'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
