// Free Drive boat / fishing HUD overlap audit (issue #139): coach card, fish HUD, Daisy's bubble, toasts, banner, menu and touch controls
// must not overlap each other, leave the screen, or sit under the joystick. Classic and Family mode, phone portrait / small phone / landscape / desktop.
//   node tests/drive_overlap.js        (SHOTS=<dir> saves a screenshot per failing configuration)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg' };
const serve = port => new Promise(res => { const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(port, () => res(s)); });
const VIEWS = { 'phone-portrait': { w: 390, h: 844, touch: true }, 'small-phone': { w: 375, h: 667, touch: true }, 'phone-landscape': { w: 844, h: 390, touch: true }, desktop: { w: 1280, h: 720, touch: false } };
const MODES = ['chaos', 'family'];
const STATES = ['boat', 'coach-cast', 'coach-wait', 'coach-reel', 'fish-reel', 'boat-all']; // boat-all: coach + fish HUD + bubble + toast + banner at once
const ELEMENTS = [['#hcTL #driveHud .dRow', 'speed strip'], ['#fishHud', 'fish HUD'], ['#fishCoach', 'fish coach'], ['#chToast', 'toast'], ['#bubble', "Daisy's bubble"], ['#hcNote', 'banner'], ['#msg', 'centre banner'], ['#hcBar #dMore', 'Menu'],
  ['#hcBar .dBtns', 'Menu popover'], ['#chBtnReplay', 'Replay'], ['#hcHint', 'hint'], ['#chTT', 'time trial text'], ['#joyBase', 'joystick', 0, 1], ['#tFish', 'FISH', 1], ['#tSprint', 'BOOST', 1], ['#tSwing', 'SWING', 1], ['#chBtnNitro', 'Nitro', 1]];
async function setup(page, st) {
  await page.evaluate(async st => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    if (G.state !== 'drive') startDrive(); await sleep(400);
    if (typeof HC !== 'undefined') HC.reset();
    // park the cart in real deep water (the game drops boat mode the moment the cart is not over water)
    cart.pos.set(500, H.seaY, 340); cart.h = Math.PI / 2; cart.v = 0; cart.vy = 0; enterBoat(0); await sleep(300); // open sea, as tests/secret_island.js does
    if (!DRV.boat) { cart.v = 0; DRV.boat = true; }
    try { localStorage.removeItem('ccg-fish-tut'); } catch (e) {} FT.seen = false;
    const F = DRV.fish, ph = { boat: 'idle', 'coach-cast': 'idle', 'coach-wait': 'wait', 'coach-reel': 'reel', 'fish-reel': 'reel', 'boat-all': 'reel' }[st];
    Object.assign(F, { phase: ph, t: 1, ten: .4, dist: 12, slack: 0, reel: .3, target: cart.pos.clone().add(new V3(6, 0, 6)) });
    if (st.startsWith('coach') || st === 'boat-all') { FT.on = true; FT.fail = false; } else { FT.on = false; FT.seen = true; fishCoachHide(); }
    if (st === 'boat-all') { showMsg('Boat mode!', 'Tap FISH to fish · drive back onto land to roll out', 30); chToast('Unlocked: Paint Shop!', 'x'); say('Wow, a fish! I love fishing so much!', 30); }
    if (st === 'fish-reel') { say('Reel it in, you can do it!', 30); }
    if (st === 'coach-cast') { say('Tap FISH to cast your line!', 30); }
  }, st);
  await page.waitForTimeout(1500);
}
const COLLECT = els => {
  const rects = [], vis = e => { for (let n = e; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .05 || n.hidden || n.classList.contains('hidden')) return false; } return true; };
  for (const [sel, label, tap, zone] of els) for (const e of document.querySelectorAll(sel)) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; rects.push({ label, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, tap: !!tap, zone: !!zone }); }
  return { rects, vw: innerWidth, vh: innerHeight };
};
function audit(d, tol = 1) {
  const bad = [], R = d.rects;
  for (const a of R) { if (a.l < -tol || a.t < -tol || a.r > d.vw + tol || a.b > d.vh + tol) bad.push(`${a.label} leaves the screen`); if (a.tap && Math.min(a.w, a.h) < 40) bad.push(`${a.label} is under 40 px (${Math.round(a.w)}x${Math.round(a.h)})`); }
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j]; if (a.label === 'centre banner' || b.label === 'centre banner') continue; const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l), oy = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (ox > tol && oy > tol) bad.push(`${a.label} overlaps ${b.label} (${Math.round(ox)}x${Math.round(oy)})`); }
  return bad;
}
(async () => {
  const port = 9300 + Math.floor(Math.random() * 100), srv = await serve(port), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  let failures = 0, n = 0; const only = (process.env.ONLY || '').split(',').filter(Boolean);
  try {
    for (const mode of MODES) for (const [vn, v] of Object.entries(VIEWS)) {
      if (only.length && !only.includes(vn)) continue;
      const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, hasTouch: v.touch, isMobile: v.touch, deviceScaleFactor: 1 });
      await ctx.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode);
      const page = await ctx.newPage(); page.setDefaultTimeout(120000); const errs = []; page.on('pageerror', e => errs.push(e.message));
      await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1200);
      for (const st of STATES) {
        n++; await setup(page, st); const d = await page.evaluate(COLLECT, ELEMENTS), bad = audit(d);
        if (bad.length) failures++; console.log(`${bad.length ? 'FAIL' : 'PASS'} ${mode} ${vn} ${st}${bad.length ? ': ' + bad.join('; ') : ''}`);
        if (SHOTS && bad.length) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${mode}-${vn}-${st}.png`) }); }
      }
      if (errs.length) { failures++; console.log(`FAIL ${mode} ${vn}: JS errors ${errs.slice(0, 2).join(' | ')}`); }
      await ctx.close();
    }
  } finally { await browser.close(); srv.close(); }
  console.log(failures ? `${failures} of ${n} configurations FAILED` : `ALL ${n} PASSED`); process.exit(failures ? 1 : 0);
})();
