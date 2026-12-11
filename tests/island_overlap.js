// Island HUD overlap audit (issue #113): every island state, on phone portrait and landscape, SE, iPad and desktop, at Normal / Large / XL text.
// Fails when two visible HUD elements overlap, an element leaves the screen, a tap target is under 36 px, or the HUD covers the ball or the pin.
//   node tests/island_overlap.js        (SHOTS=<dir> saves a screenshot per failing or sampled configuration)
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), SHOTS = process.env.SHOTS;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg' };
const serve = port => new Promise(res => { const s = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } }); }).listen(port, () => res(s)); });
const VIEWS = { 'phone-portrait': { w: 390, h: 844, touch: true }, 'phone-landscape': { w: 844, h: 390, touch: true }, 'iphone-se': { w: 375, h: 667, touch: true }, ipad: { w: 1024, h: 768, touch: true }, 'ipad-portrait': { w: 1024, h: 1366, touch: true }, desktop: { w: 1280, h: 720, touch: false } };
const STATES = ['arrive', 'greet', 'foot', 'aim', 'swing', 'putt', 'encounter', 'card', 'island-drive', 'drinks', 'menu', 'fly-home'];
const MODES = (process.env.MODES || 'chaos,family').split(',');
// everything the island HUD can show; [selector, label, tap target?]
const ELEMENTS = [['#tl', 'hole card'], ['#tr', 'club card'], ['#isleLei', 'Lei chip'], ['#isleTee', 'Tee off', 1], ['#isleFly', 'Fly home', 1], ['#isleMenu', 'Menu', 1], ['#isleSkip', 'Skip', 1], ['#meter', 'swing meter'], ['#meterHelp', 'swing help'], ['#swingTut', 'swing tip'],
  ['#tAimL', 'aim left', 1], ['#tAimR', 'aim right', 1], ['#tClub', 'CLUB', 1], ['#tSwing', 'SWING', 1], ['#tSprint', 'BOOST', 1], ['#joyBase', 'joystick'], ['#drinkBtn', 'drink button', 1], ['#bagBtn', 'Bag button', 1], ['#msg', 'banner'], ['#bubble', "Flo's bubble"], ['#hcNote', 'note'], ['#hcBar', 'drive menu bar', 1], ['#driveHud', 'speed strip'], ['#chToast', 'toast'], ['#hcHint', 'hint'], ['#windHud', 'wind'], ['#chaseHud', 'chase card'], ['#card .box, #cardBody', 'scorecard'], ['#drinkMenu .panel', 'drink panel'], ['#isleMenuPop .box', 'island menu']];

async function setup(page, st) { // put the game in an island state without the long scripted flight
  await page.evaluate(async st => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    try { hideDrinkMenu(); G.drinksMenu = false; } catch (e) {} $('isleMenuPop').classList.remove('on'); $('card').classList.add('hidden'); bubble.until = 0; DRV.talkT = 99;
    if (typeof siReset === 'function') siReset(); if (G.state !== 'drive') startDrive(); await sleep(500);
    siLoadIsle(); await sleep(300);
    FL.on = false; FL.k = 0; FL.e = 0; flWings.visible = false; SIP.script = false;
    const f = siMakeFigs();
    if (st === 'arrive') { SIP.phase = 'glide'; SIP.t = 1; SIP.script = true; return; }
    if (st === 'greet') { SIP.phase = 'greet'; SIP.t = 12; SIP.back = false; SI_SCRIPT.lines.forEach(l => l.done = l.t < 11); $('isleSkip').classList.add('on'); SIP.leiOn = true; SIP.leiShow = 1; floSay(FLO_LINES.hold, 30); showMsg('Touchdown! 🌺', 'Lava Lagoon', 30); return; }
    siGreetEnd(); SIP.leiOn = true; SIP.holed = false;
    if (st === 'foot') { showMsg('Lava Lagoon · Par 3', 'Tee off, or fly home after the hole.', 30); return; }
    if (st === 'menu') { $('isleMenuPop').classList.add('on'); return; }
    if (st === 'drinks') { f.flo.visible = true; cart.v = 0; openDrinks(); return; }
    if (st === 'card') { G.scores[0] = 3; G.strokes = 3; siHoled(); return; }
    if (st === 'island-drive') { f.flo.visible = true; floSay(FLO_LINES.bye[0], 30); showMsg('Aloha! 🌺', 'Fly home any time (the Fly home button)', 30); return; }
    if (st === 'fly-home') { SIP.holed = true; SI.done = true; SIP.phase = 'out'; SIP.t = 0; floSay(FLO_LINES.fly, 30); return; }
    siStartHole(); await sleep(600);
    if (st === 'putt') { G.ball.set(H.pin[0] - 3, heightAt(H.pin[0] - 3, H.pin[1]) + BALL_R, H.pin[1] - 3); G.club = PUTTER; G.aimYaw = yawTo(3, 3); enterAim(); }
    if (st === 'swing') { swingPress(); G.meter.v = .5; showMsg('Lava Lagoon', 'Par 3 · 131 yds', 30); }
    if (st === 'encounter') { G.state = 'cart'; $('meterWrap').classList.add('hidden'); bubble.until = performance.now() / 1000 + 30; bubble.text = FLO_LINES.good[0]; showMsg('Stuck it close!', '12 ft from the pin', 30); }
  }, st);
  await page.waitForTimeout(700);
}
const COLLECT = (els) => {
  const rects = [], vis = e => { for (let n = e; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .05 || n.hidden) return false; } return true; };
  for (const [sel, label, tap] of els) for (const e of document.querySelectorAll(sel)) { if (!vis(e)) continue; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue; rects.push({ label: label + (document.querySelectorAll(sel).length > 1 ? '#' + [...document.querySelectorAll(sel)].indexOf(e) : ''), tap: !!tap, l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }); }
  const pts = [];
  try { if (G.ball && !G.ballHidden && ['aim', 'cart', 'flight'].includes(G.state)) { const p = project(G.ball); if (!p.behind) pts.push({ label: 'ball', x: p.x, y: p.y }); } if (H && H.pinV && ['aim'].includes(G.state)) { const p = project(H.pinV.clone().setY(H.pinV.y + 1)); if (!p.behind) pts.push({ label: 'pin', x: p.x, y: p.y }); } } catch (e) {}
  return { rects, pts, vw: innerWidth, vh: innerHeight, touch: document.body.classList.contains('touch') };
};
function audit(d, tol = 1) {
  const bad = [], R = d.rects;
  for (const a of R) { if (a.l < -tol || a.t < -tol || a.r > d.vw + tol || a.b > d.vh + tol) bad.push(`${a.label} leaves the screen (${Math.round(a.l)},${Math.round(a.t)} to ${Math.round(a.r)},${Math.round(a.b)} in ${d.vw}x${d.vh})`); if (a.tap && Math.min(a.w, a.h) < (d.touch ? 36 : 28)) bad.push(`${a.label} is too small to tap (${Math.round(a.w)}x${Math.round(a.h)})`); }
  for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j], ox = Math.min(a.r, b.r) - Math.max(a.l, b.l), oy = Math.min(a.b, b.b) - Math.max(a.t, b.t); if (ox > tol && oy > tol) bad.push(`${a.label} overlaps ${b.label} (${Math.round(ox)}x${Math.round(oy)} px)`); }
  for (const p of d.pts) for (const a of R) if (p.x > a.l && p.x < a.r && p.y > a.t && p.y < a.b) bad.push(`${a.label} covers the ${p.label} at ${Math.round(p.x)},${Math.round(p.y)} (box ${Math.round(a.l)},${Math.round(a.t)} to ${Math.round(a.r)},${Math.round(a.b)})`);
  return bad;
}
(async () => {
  const port = 9100 + Math.floor(Math.random() * 100), srv = await serve(port), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  let failures = 0, n = 0; const only = (process.env.ONLY || '').split(',').filter(Boolean);
  try {
    for (const [vn, v] of Object.entries(VIEWS)) {
      if (only.length && !only.includes(vn)) continue;
      for (const mode of MODES) for (const ts of ['normal', 'large', 'xl']) {
        const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, hasTouch: v.touch, isMobile: v.touch, deviceScaleFactor: 1 });
        await ctx.addInitScript(([ts, mode]) => { try { localStorage.setItem('ccg-mode', mode); localStorage.setItem('ccg-textsize', ts); localStorage.setItem('ccg-swing-tut-seen', ''); } catch (e) {} }, [ts, mode]);
        const page = await ctx.newPage(); page.setDefaultTimeout(120000); const errs = []; page.on('pageerror', e => errs.push(e.message));
        await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1200);
        for (const st of STATES) {
          n++; await setup(page, st); const d = await page.evaluate(COLLECT, ELEMENTS), bad = audit(d);
          if (bad.length) failures++; console.log(`${bad.length ? 'FAIL' : 'PASS'} ${vn} ${mode} ${ts} ${st}${bad.length ? ': ' + bad.join('; ') : ''}`);
          if (SHOTS && (bad.length || ts === 'xl')) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, `${vn}-${mode}-${ts}-${st}.png`) }); }
        }
        if (errs.length) { failures++; console.log(`FAIL ${vn} ${ts}: JS errors ${errs.slice(0, 2).join(' | ')}`); }
        await ctx.close();
      }
    }
  } finally { await browser.close(); srv.close(); }
  console.log(failures ? `${failures} of ${n} configurations FAILED` : `ALL ${n} PASSED`); process.exit(failures ? 1 : 0);
})();
