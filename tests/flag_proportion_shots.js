// Flag proportion stills (#181): phone portrait 390x844. GAME_ROOT=<checkout> node tests/flag_proportion_shots.js <before|after>  -> docs/shots/flags/<prefix>-<view>.jpg
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const ROOT = process.env.GAME_ROOT || path.resolve(__dirname, '..'), OUT = path.resolve(__dirname, '..', 'docs/shots/flags'), prefix = process.argv[2] || 'after'; fs.mkdirSync(OUT, { recursive: true });
const hold = (setup) => page => page.evaluate(setup);
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await ctx.addInitScript(() => { try { localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} });
  const page = await ctx.newPage(); page.setDefaultTimeout(120000); await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1200);
  await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
  const snap = async (name, fn, arg) => {
    await page.evaluate(([f, a]) => { window.__still = 0; (0, eval)('(' + f + ')')(a); }, [fn.toString(), arg]); await page.waitForTimeout(2500);
    await page.screenshot({ path: path.join(OUT, `${prefix}-${name}.jpg`), type: 'jpeg', quality: 82 }); await page.evaluate(() => { window.__still = 0; });
  };
  const place = (a) => { // a: {course, hole, yd, isle, volc, range}
    if (a.range) { document.getElementById('rangeBtn') && 0; }
    G.course = a.course; G.hole = a.hole; startHole(); G.state = 'aim'; G.meter && (G.meter.phase = 0);
    const L = Math.hypot(H.pin[0], H.pin[1]), yd = a.yd || L, bx = H.pin[0] - H.pin[0] / L * yd, bz = H.pin[1] - H.pin[1] / L * yd;
    G.ball.set(bx, heightAt(bx, bz) + BALL_R, bz); G.club = a.club || 8; G.aimYaw = yawTo(H.pin[0] - bx, H.pin[1] - bz);
    const st = document.createElement('style'); st.textContent = '#hud > :not(#pinMark) { visibility: hidden !important; } #msg{opacity:0!important}'; document.head.appendChild(st);
    window.__still = 1; const h = () => { if (window.__still) { Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); setTimeout(h, 30); } }; h();
  };
  await snap('coast1-tee', place, { course: 'coast', hole: 0 });
  await snap('long-tee', place, { course: 'coast', hole: 2 });
  await snap('approach-100yd', place, { course: 'parkland', hole: 0, yd: 100 });
  await snap('on-the-green', place, { course: 'parkland', hole: 0, yd: 7, club: 0 });
  // island hole 1 (Lava Lagoon) from the tee: the island hole is loaded the way the visit does it, then the aim camera is held
  await snap('island1-tee', () => {
    flightReset(); loadHole(0, { drive: true, isle: true }); G.state = 'aim'; G.ballHidden = false; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.club = 8; G.aimYaw = yawTo(H.pin[0], H.pin[1]);
    const st = document.createElement('style'); st.textContent = '#hud > :not(#pinMark) { visibility: hidden !important; }'; document.head.appendChild(st);
    window.__still = 1; const h = () => { if (window.__still) { Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); setTimeout(h, 30); } }; h();
  });
  await snap('putting-garden', () => {
    volcEnter(); let k = 0; for (; k < 18; k++) { volcStartHole(k); if ((H.obs || []).some(o => ['mill', 'draw', 'sun', 'cone'].includes(o.k))) break; }
    const st = document.createElement('style'); st.textContent = '#hud > :not(#pinMark) { visibility: hidden !important; }'; document.head.appendChild(st); window.__still = 1; const h = () => { if (window.__still) { Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); setTimeout(h, 30); } }; h();
  });
  await browser.close();
  // the range in a fresh page
  const b2 = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const c2 = await b2.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }); await c2.addInitScript(() => { try { localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} });
  const p2 = await c2.newPage(); p2.setDefaultTimeout(120000); await p2.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await p2.goto('file://' + ROOT + '/index.html'); await p2.waitForFunction(() => window.__golf); await p2.waitForTimeout(1200);
  await p2.evaluate(() => document.getElementById('rangeBtn').click()); await p2.waitForFunction(() => G.range && G.state === 'aim'); await p2.waitForTimeout(3000);
  await p2.screenshot({ path: path.join(OUT, `${prefix}-range.jpg`), type: 'jpeg', quality: 82 }); await b2.close();
})();
