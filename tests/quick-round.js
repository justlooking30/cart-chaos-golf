// Quick-round test: headless Chromium (software GL). Run: node tests/quick-round.js   (SHOTS=dir to change the screenshot folder)
// Shortcuts (declared): the renderer is switched off while the game logic runs, and after the first real swing the ball is moved
// next to the pin so the hole ends quickly. Everything else (title taps, premise card, Daisy encounter, scorecard buttons) is real input.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium, devices } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS || path.join(ROOT, 'docs/shots/quick-round');
const { threePath } = require('./three_path'); fs.mkdirSync(SHOTS, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => e ? (r.writeHead(404), r.end()) : (r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }), r.end(d))); });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const dev = n => { const d = { ...devices[n] }; delete d.defaultBrowserType; return d; };
const VIEWS = [
  ['iphone390', dev('iPhone 14'), { viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 } }],
  ['iphoneSE', dev('iPhone SE'), { viewport: { width: 375, height: 667 }, screen: { width: 375, height: 667 } }],
  ['landscape', dev('iPhone 14'), { viewport: { width: 844, height: 390 }, screen: { width: 844, height: 390 } }],
  ['desktop', {}, { viewport: { width: 1280, height: 720 } }],
];
async function newPage(browser, base, over) {
  const ctx = await browser.newContext({ ...base, ...over }); const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  await page.addInitScript(() => { try { if (!localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} }); // #77: skip the first-launch mode choice, these tests run Full chaos
  await page.route(/googleapis|gstatic/, r => r.abort());
  await page.route(/three\.min\.js/, r => r.fulfill({ path: threePath(ROOT, 'three'), contentType: 'text/javascript' }));
  await page.route(/GLTFLoader\.js/, r => r.fulfill({ path: threePath(ROOT, 'gltf'), contentType: 'text/javascript' }));
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errs.push(m.text()); });
  return { page, errs, ctx };
}
const fast = (page, on) => page.evaluate(on => { const r = __golf.renderer; if (!r.__o) r.__o = r.render.bind(r); r.render = on ? () => {} : r.__o; }, on);
const st = page => page.evaluate(() => __golf.G.state);
async function titleFits(page, tag) { // everything in the title panel is on screen, nothing scrolls, no buttons overlap
  return page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight, p = document.querySelector('#title .tmain').getBoundingClientRect();
    const bs = [...document.querySelectorAll('#title .tmain button')].filter(b => b.offsetParent && !b.closest('details:not([open])')).map(b => ({ id: b.id || b.textContent.trim(), r: b.getBoundingClientRect() }));
    const inside = bs.every(b => b.r.left >= 0 && b.r.right <= vw && b.r.top >= 0 && b.r.bottom <= vh) && p.top >= 0 && p.bottom <= vh;
    let overlap = ''; for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) { const a = bs[i].r, c = bs[j].r; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1) overlap += bs[i].id + '/' + bs[j].id + ' '; }
    const bd = { left: 0, right: 0, top: 0, bottom: 0 }, tt = document.querySelector('#title .tHead').getBoundingClientRect(); // (the Quick badge is gone: Play shows what it starts)
    return { inside, overlap, noScroll: document.documentElement.scrollHeight <= vh + 1 && document.documentElement.scrollWidth <= vw + 1, badgeInside: bd.left >= 0 && bd.right <= vw && bd.top >= 0, badgeVsHead: bd.top < tt.bottom - 2 && bd.right > tt.left && bd.left < tt.right, panelH: Math.round(p.height), vh };
  });
}
async function playToCard(page, tag) {
  await fast(page, true); let shotsTaken = 0, t0 = Date.now(), sawEnc = false, sawChase = false;
  while (await st(page) !== 'card') {
    if (Date.now() - t0 > 200000) throw new Error('timeout playing hole, state ' + await st(page));
    const s = await st(page), info = await page.evaluate(() => ({ ph: __golf.G.meter.phase, enc: __golf.G.enc && __golf.G.enc.phase }));
    if (s === 'aim' && info.ph === 0) {
      if (shotsTaken >= 1) await page.evaluate(() => { const G = __golf.G, p = H.pinV; G.ball.set(p.x - 6, heightAt(p.x - 6, p.z) + BALL_R, p.z - 6); G.club = PUTTER; });
      await page.keyboard.press('Space'); await page.waitForFunction(() => __golf.G.meter.phase === 1 && __golf.G.meter.v >= .9, null, { polling: 'raf' });
      await page.keyboard.press('Space'); await page.waitForFunction(() => __golf.G.meter.phase === 2 && __golf.G.meter.v <= 0, null, { polling: 'raf' }).catch(() => {});
      await page.keyboard.press('Space'); shotsTaken++;
    } else if (s === 'cart') { sawEnc = true; await page.keyboard.press('Space'); await page.waitForTimeout(150); }
    else if (s === 'chase') { sawChase = true; await page.keyboard.press('Space'); await page.waitForTimeout(150); }
    else await page.waitForTimeout(100);
  }
  return { shotsTaken, sawEnc, sawChase };
}
(async () => {
  await new Promise(r => srv.listen(+process.env.PORT || 8131, r)); const url = 'http://localhost:' + (+process.env.PORT || 8131) + '/';
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const ONLY = process.env.VIEW; // VIEW=iphone390|iphoneSE|landscape|desktop|full runs just that part (they can run in parallel on different PORTs)
  for (const [name, base, over] of VIEWS.filter(v => !ONLY || ONLY === v[0])) {
    console.log('\n== ' + name);
    const { page, errs, ctx } = await newPage(browser, base, over);
    await page.goto(url); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1200);
    // first launch: badge visible, title fits
    await page.click('#optBtn'); await page.click('.lenBtn[data-len=quick]'); await page.click('#optBtn');
    ok(/Quick round/.test(await page.locator('#startBtn .pMode').innerText()), name + ': Play shows the Quick round once it is chosen under Round options');
    let f = await titleFits(page); ok(f.inside && !f.overlap && f.noScroll && f.badgeInside, `${name}: title fits one screen, no overlap/scroll (${JSON.stringify(f)})`);
    await page.screenshot({ path: path.join(SHOTS, name + '_1_title_first_launch.png') });
    // tap Quick round: premise card
    await page.locator('#startBtn').click();
    ok(await page.locator('#premise').isVisible(), name + ': premise card appears'); ok(/keep Daisy happy/.test(await page.locator('#premiseText').innerText()), name + ': premise text');
    const pb = await page.locator('#premise .panel').boundingBox(); ok(pb.x >= 0 && pb.y >= 0 && pb.x + pb.width <= over.viewport.width && pb.y + pb.height <= over.viewport.height, name + ': premise card on screen');
    await page.screenshot({ path: path.join(SHOTS, name + '_2_premise.png') });
    await page.locator('#premiseGo').click(); await page.waitForTimeout(600);
    const g = await page.evaluate(() => ({ s: __golf.G.state, hole: __golf.G.hole, diff: __golf.G.diff, paul: __golf.G.vsPaul, quick: __golf.G.quick, name: H.name, hudHidden: document.getElementById('hud').classList.contains('hidden') }));
    ok(!(await page.locator('#premise').isVisible()) && g.s === 'aim' && g.hole === 0 && g.diff === 'easy' && !g.paul && g.quick && !g.hudHidden, name + ': premise gone, hole 1, easy, solo ' + JSON.stringify(g));
    await fast(page, false); await page.waitForTimeout(1500); await page.screenshot({ path: path.join(SHOTS, name + '_3_hole.png') });
    const r = await playToCard(page, name);
    ok(r.sawEnc || r.sawChase, name + ': Daisy encounter happened (' + JSON.stringify(r) + ')');
    await fast(page, false); await page.waitForTimeout(800);
    ok(/Quick round done/.test(await page.locator('#cardBody').innerText()), name + ': quick scorecard shown');
    ok(await page.locator('#cardBtn').isVisible() && await page.locator('#cardTitle').isVisible(), name + ': both scorecard buttons');
    await page.screenshot({ path: path.join(SHOTS, name + '_4_scorecard.png') });
    const flag = await page.evaluate(() => localStorage.getItem('ccg-quick-done')); ok(flag === '1', name + ': completion remembered');
    // Back to title: badge gone, own settings restored
    await page.locator('#cardTitle').click(); await page.waitForTimeout(500);
    ok(await st(page) === 'title' && await page.locator('#title').isVisible(), name + ': Back to title works');
    f = await titleFits(page); ok(f.inside && !f.overlap && f.noScroll, `${name}: title still fits without the badge`);
    await page.screenshot({ path: path.join(SHOTS, name + '_5_title_after.png') });
    if (name === 'iphoneSE' || name === 'landscape') { ok(errs.length === 0, name + ': no JS errors ' + errs.join(' | ')); await ctx.close(); continue; } // the long second-round check runs on iphone390 and desktop
    // second quick round has no premise card; then Play full round
    await page.locator('#startBtn').click(); await page.waitForTimeout(500);
    ok(!(await page.locator('#premise').isVisible()) && await st(page) === 'aim', name + ': second quick round skips premise');
    await playToCard(page, name); await fast(page, false); await page.waitForTimeout(500);
    await page.locator('#cardBtn').click(); await page.waitForTimeout(600);
    const full = await page.evaluate(() => ({ s: __golf.G.state, quick: __golf.G.quick, hole: __golf.G.hole, diff: __golf.G.diff }));
    ok(full.s === 'aim' && !full.quick && full.hole === 0, name + ': Play full round starts the normal round ' + JSON.stringify(full));
    ok(errs.length === 0, name + ': no JS errors ' + errs.join(' | '));
    await ctx.close();
  }
  // Full-round regression (desktop): Play on the default round (Front 9, the one course's nine Parkland holes) plays all nine holes, each with its own scorecard
  if (ONLY && ONLY !== 'full') { await browser.close(); srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0); }
  console.log('\n== full round regression');
  const { page, errs, ctx } = await newPage(browser, {}, { viewport: { width: 1280, height: 720 } });
  await page.goto(url); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(800);
  await page.locator('#startBtn').click(); await page.waitForTimeout(500);
  const NHOLES = await page.evaluate(() => curHoles().length); ok(NHOLES === 9, `full round: Play starts the default Front 9, ${NHOLES} holes`);
  for (let h = 0; h < NHOLES; h++) {
    await playToCard(page, 'full' + h); await fast(page, false); await page.waitForTimeout(400);
    const t = await page.locator('#cardBody').innerText(); const last = h === NHOLES - 1;
    ok(last ? /Round complete/.test(t) : new RegExp('Hole ' + (h + 1) + ' done').test(t), `full round: hole ${h + 1} scorecard`);
    if (h === 1) await page.screenshot({ path: path.join(SHOTS, 'full_round_card2.png') });
    if (!last) { await page.locator('#cardBtn').click(); await page.waitForTimeout(500); }
  }
  ok(/Play again/.test(await page.locator('#cardBtn').innerText()) && !(await page.evaluate(() => __golf.G.quick)), 'full round: ends with Play again, not quick');
  ok(errs.length === 0, 'full round: no JS errors ' + errs.join(' | '));
  await ctx.close(); await browser.close(); srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
