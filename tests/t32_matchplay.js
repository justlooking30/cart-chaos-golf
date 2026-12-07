// t32: real vs-Paul rounds (real swings) with Paul's strokes steered per scenario. node t32_matchplay.js coast|parkland phone|desktop chaos|family win|lose|half|late
const path = require('path'), { chromium } = require('playwright'); const ROOT = path.resolve(process.env.GAME_ROOT || path.join(__dirname, '..'));
const src = require('fs').readFileSync(path.join(__dirname, 'round_regression.js'), 'utf8');
const DT = 1 / 20; let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const [, , course, dev, mode, scen] = process.argv, phone = dev === 'phone';
const DELTA = { win: [3, 3, 3], lose: [-9, -9, -9], half: [0, 0, 0], late: [0, 0, 0] }; // late: win,lose pattern set below
async function open(browser) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(120000); const errs = []; page.on('pageerror', e => errs.push(String(e.stack || e)));
  await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await page.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode === 'family' ? 'family' : 'chaos');
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
  await page.evaluate(dt => { __golf.renderer.render = () => {}; window.__q = []; window.requestAnimationFrame = cb => { __q.push(cb); return 0; }; clock.getDelta = function () { this.elapsedTime += dt; return dt; }; }, DT);
  await page.evaluate(() => { requestAnimationFrame(() => {}); });
  return { page, errs, frames: n => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, n) };
}
async function swing(S, powerFrac) {
  const { page } = S, press = async () => { if (phone) { const b = await page.locator('#tSwing').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await page.keyboard.press('Space'); };
  await press();
  for (let i = 0; i < 400; i++) { await S.frames(1); const m = await page.evaluate(() => G.meter); if (m.phase === 1 && m.v >= powerFrac) break; if (m.phase === 0 && i > 3) break; }
  await press();
  for (let i = 0; i < 400; i++) { await S.frames(1); const m = await page.evaluate(() => G.meter); if (m.phase !== 2 || m.v <= .02) break; }
  await press();
}
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), S = await open(browser), { page } = S, tag = `${dev} ${course} ${mode} ${scen}`;
  await page.evaluate(([c, d]) => { document.querySelector(`.courseBtn[data-course=${c}]`).click(); document.querySelector(`.partnerBtn[data-partner=paul]`).click(); document.getElementById('startBtn').click(); window.__D = d; }, [course, scen === 'late' ? [0, 0, 0] : DELTA[scen]]);
  await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 }).catch(() => {}); await S.frames(20);
  // steer Paul: wrap holeDone
  await page.evaluate(scen => { const o = window.holeDone; window.__tab0 = G.tab; window.__log = []; window.holeDone = function () { const h = G.hole, mine = G.strokes; let p = Math.max(1, mine + window.__D[h]); if (scen === 'late') p = h === 0 ? mine + 3 : h === 1 ? Math.max(1, mine - 9) : mine + 3; G.pstrokes = p; return o(); }; }, scen);
  let guard = 0, cardsSeen = [];
  while (guard++ < 4000) {
    const st = await page.evaluate(() => ({ s: G.state, ph: G.meter.phase, pt: G.pturn, enc: G.enc && G.enc.phase, n: G.scores.length }));
    if (st.s === 'card') {
      const c = await page.evaluate(() => { const ms = matchState(), t = document.getElementById('cardBody').innerText; return { ms, t, hud: document.getElementById('matchStat').textContent, sc: G.scores.slice(), ps: G.pscores.slice(), tab: G.tab, tab0: window.__tab0, title: (document.querySelector('#cardBody h2') || {}).textContent, btn: document.getElementById('cardBtn').textContent }; });
      cardsSeen.push(c);
      // card's Won column agrees with oracle
      const hdrWon = /Won/.test(c.t); ok(hdrWon, `${tag}: card has Won column (hole ${c.sc.length})`);
      let up = 0; c.sc.forEach((s, i) => { up += Math.sign(c.ps[i] - s); });
      const lab = up === 0 ? 'All square' : up > 0 ? `You ${up} UP` : `Paul ${-up} UP`; ok(c.ms.up === up, `${tag}: after hole ${c.sc.length} up=${c.ms.up} expected ${up} (${c.ms.label})`);
      if (!c.ms.over) { ok(c.ms.label.startsWith(lab), `${tag}: label "${c.ms.label}" starts "${lab}"`); ok(/Match over/.test(c.title) === false, `${tag}: not over yet`); }
      if (c.ms.over) {
        const n = c.sc.length, early = n < 3; ok(early === !!(c.ms.final && /and/.test(c.ms.final)), `${tag}: early=${early} final "${c.ms.final}"`);
        ok(c.title === (early ? 'Match over!' : 'Round complete!'), `${tag}: title "${c.title}"`);
        ok(c.t.includes(c.ms.final), `${tag}: card shows "${c.ms.final}"`);
        const exp = scen === 'win' ? 'You win 2 and 1' : scen === 'lose' ? 'Paul wins 2 and 1' : null; if (exp) ok(c.ms.final === exp, `${tag}: final is "${exp}" (got "${c.ms.final}")`);
        if (scen === 'half') ok(c.ms.final === 'Match halved', `${tag}: halved (got "${c.ms.final}")`);
        const d = c.tab - c.tab0, won = c.ms.up > 0, tied = c.ms.up === 0;
        if (mode === 'family') { ok(d === 0, `${tag}: Family tab unchanged (${d})`); ok(/lemonade|🍋/i.test(c.t), `${tag}: lemonade stakes on card`); ok(!/\$12|on your bar tab|Drinks are on/i.test(c.t), `${tag}: no Classic drinks/tab wording in Family`); }
        else { const e = won ? 0 : tied ? 6 : 12; ok(d === e, `${tag}: Classic tab delta ${d} expected ${e}`); ok(won ? /Paul buys the round/.test(c.t) : tied ? /split the round/.test(c.t) : /Drinks are on you/.test(c.t), `${tag}: Classic stakes text`); }
        console.log('CARD', JSON.stringify(c.t.replace(/\s+/g, ' ').slice(0, 400))); await page.screenshot({ path: path.join(__dirname, 'shots', `t32_${tag.replace(/ /g, '_')}.png`) }).catch(() => {});
        break;
      } else { await page.screenshot({ path: path.join(__dirname, 'shots', `t32_${tag.replace(/ /g, '_')}_h${c.sc.length}.png`) }).catch(() => {}); }
      await page.evaluate(() => document.getElementById('cardBtn').click()); await S.frames(10);
      const h = await page.evaluate(() => ({ s: G.state, hud: document.getElementById('matchStat').textContent, vis: getComputedStyle(document.getElementById('matchStat')).display })); ok(/^Match: /.test(h.hud) && h.vis !== 'none', `${tag}: HUD "${h.hud}" visible on next hole`); continue;
    }
    if (st.s === 'aim' && !st.pt && st.ph === 0) {
      const d = await page.evaluate(() => { G.aimYaw = G.club === PUTTER ? G.aimYaw : smartAim(); const dd = Math.max(20, d2(G.ball, H.pinV) - dropK()); return Math.min(1, dd / clubCarry(G.club)); });
      await swing(S, Math.max(.12, d)); continue;
    }
    if (st.s === 'cart' && /^rd_/.test(st.enc || '')) await page.keyboard.press('Space');
    if (st.s === 'chase') await page.evaluate(() => { if (!window.__pk) window.__pk = setInterval(() => { const e = G.enc, { cart, player } = __golf; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); });
    await S.frames(10);
  }
  ok(cardsSeen.length > 0 && guard < 4000, `${tag}: round completed (${cardsSeen.length} cards)`); ok(!S.errs.length, `${tag}: no JS errors ${S.errs.slice(0, 2)}`);
  await browser.close(); process.exit(fails ? 1 : 0);
})();
