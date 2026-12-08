// t34: real rounds with Caddy mode on/off. node t34_caddy_rounds.js coast|parkland phone|desktop chaos|family on|off [paul]
// Reports game-seconds + swings per round (caddy cost), whether the handed club == autoClub(), skip via tap, errors.
const path = require('path'), { chromium } = require('playwright'); const ROOT = path.resolve(process.env.GAME_ROOT || path.join(__dirname, '..'));
const DT = 1 / 20; let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const [, , course, dev, mode, onoff, partner = 'solo'] = process.argv, phone = dev === 'phone', on = onoff === 'on', tag = `${dev} ${course} ${mode} caddy-${onoff} ${partner}`;
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); page.setDefaultTimeout(240000); const errs = []; page.on('pageerror', e => errs.push(String(e.stack || e)));
  await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await page.addInitScript(([m, c]) => { try { localStorage.setItem('ccg-mode', m); if (c) localStorage.setItem('ccg-caddy', '1'); } catch (e) {} }, [mode === 'family' ? 'family' : 'chaos', on]);
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
  await page.evaluate(dt => { __golf.renderer.render = () => {}; window.__q = []; window.requestAnimationFrame = cb => { __q.push(cb); return 0; }; clock.getDelta = function () { this.elapsedTime += dt; return dt; }; }, DT);
  await page.evaluate(() => { requestAnimationFrame(() => {}); });
  const frames = n => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, n);
  const press = async () => { if (phone) { const b = await page.locator('#tSwing').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await page.keyboard.press('Space'); };
  const swing = async pf => { await press(); for (let i = 0; i < 400; i++) { await frames(1); const m = await page.evaluate(() => G.meter); if (m.phase === 1 && m.v >= pf) break; if (m.phase === 0 && i > 3) break; } await press();
    for (let i = 0; i < 400; i++) { await frames(1); const m = await page.evaluate(() => G.meter); if (m.phase !== 2 || m.v <= .02) break; } await press(); };
  await page.evaluate(([c, p]) => { document.querySelector(`.courseBtn[data-course=${c}]`).click(); document.querySelector(`.partnerBtn[data-partner=${p}]`).click(); document.getElementById('startBtn').click(); }, [course, partner]);
  await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 }).catch(() => {}); await frames(20);
  const t0 = await page.evaluate(() => clock.elapsedTime); let guard = 0, swings = 0, bad = [], beats = 0, sawBeat = false, enc = 0;
  while (guard++ < 5000) {
    const st = await page.evaluate(() => ({ s: G.state, ph: G.meter.phase, pt: G.pturn, enc: G.enc && G.enc.phase, n: G.scores.length, beat: !!CADDY.beat }));
    if (st.beat) { sawBeat = true; beats++; await frames(5); continue; }
    if (st.s === 'card') { if (st.n >= 3) break; await page.evaluate(() => document.getElementById('cardBtn').click()); await frames(10); continue; }
    if (st.s === 'aim' && !st.pt && st.ph === 0) {
      const r = await page.evaluate(() => { const a = autoClub(), picked = G.club, d = d2(G.ball, H.pinV) - dropK(); G.aimYaw = G.club === PUTTER ? G.aimYaw : smartAim(); return { a, picked, d, carry: clubCarry(G.club), name: CLUBS[G.club].name, pf: Math.min(1, Math.max(20, d) / clubCarry(G.club)) }; });
      if (r.a !== r.picked) bad.push(r); if (r.name !== 'Putter' && (r.carry < r.d * .8 || r.carry > r.d * 2.6)) bad.push({ odd: r });
      await swing(Math.max(.12, r.pf)); swings++; continue;
    }
    if (st.s === 'cart' && /^rd_/.test(st.enc || '')) await page.keyboard.press('Space');
    if (st.s === 'chase') await page.evaluate(() => { if (!window.__pk) window.__pk = setInterval(() => { const e = G.enc, { cart, player } = __golf; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); });
    await frames(10);
  }
  const t1 = await page.evaluate(() => clock.elapsedTime), stats = await page.evaluate(() => ({ s: Object.assign({}, CADDY.stats), scores: G.scores.slice() }));
  console.log(`ROUND ${tag}: game-seconds ${(t1 - t0).toFixed(0)}, swings ${swings}, scores ${JSON.stringify(stats.scores)}, caddy ${JSON.stringify(stats.s)}`);
  ok(guard < 5000 && stats.scores.length === 3, `${tag}: round finished`);
  if (on) ok(stats.s.loaded >= 1 && stats.s.handed >= 1 && stats.s.handed === stats.s.cleaned + (stats.s.handed - stats.s.cleaned) && stats.s.cleaned >= stats.s.handed - 1, `${tag}: bag loaded, clubs handed (${stats.s.handed}) and cleaned (${stats.s.cleaned})`);
  else ok(stats.s.handed === 0 && stats.s.loaded === 0 && !sawBeat, `${tag}: off means no caddy beats at all`);
  ok(!bad.length, `${tag}: club at every shot == autoClub() and carry sensible ${JSON.stringify(bad.slice(0, 3))}`);
  ok(!errs.length, `${tag}: no JS errors ${errs.slice(0, 1)}`); await browser.close(); process.exit(fails ? 1 : 0);
})();
