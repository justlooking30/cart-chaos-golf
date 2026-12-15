// Android regression suite (reusable). Chromium touch emulation with Playwright's Android devices:
//   Pixel 7 (412x839), Galaxy S9+ (320x658, small), Galaxy Tab S4 (712x1138, tablet), each in portrait and landscape.
// Usage:
//   node android.js                      run everything (flows via t17_mobile.js + the Android-specific checks below)
//   ONLY=pixel7|s9plus|tabs4  ORIENT=portrait|landscape  FLOWS=title,aim,chase,drive,card,help,eject  CONC=3  node android.js
//   node android.js specific "<device name>" [land]    just the Android-specific checks for one device/orientation
// The flows (title fits, aim + 3-tap swing, chase joystick/STEAL/SPRINT, Free Drive joystick + 100 mph boost + ejection, drinks menu,
// scorecard, help-up tap, no page/frame errors) are t17_mobile.js; this file adds back-gesture edge zones, system-bar insets,
// viewport resize (URL bar show/hide, -56 px) reflow and audio-on-first-tap. GAME_ROOT picks the game folder (default: the repo root).
const path = require('path'), fs = require('fs'), { spawn } = require('child_process');
const DEVICES = [{ key: 'pixel7', name: 'Pixel 7' }, { key: 's9plus', name: 'Galaxy S9+' }, { key: 'tabs4', name: 'Galaxy Tab S4' }];

async function specific(deviceName, land) {
  const { launch, shot } = require('./lib');
  const tag = 'android_' + deviceName.replace(/\W+/g, '') + (land ? '_land' : '_port');
  const { browser, page, log } = await launch({ deviceName });
  if (land) { const v = page.viewportSize(); await page.setViewportSize({ width: Math.max(v.width, v.height), height: Math.min(v.width, v.height) }); await page.waitForTimeout(500); }
  const R = { device: deviceName, land, checks: {} }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  const base = { w: page.viewportSize().width, h: page.viewportSize().height };
  const CTRL = ['#tAimL', '#tAimR', '#tClub', '#tSwing', '#tSprint', '#tFish', '#tSteal', '#joyBase', '#drinkBtn', '#dMore', '#rMore', '#tl', '#tr', '#meterWrap'];
  const rects = sels => page.evaluate(sels => sels.map(sel => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); const vis = !e.closest('.hidden') && cs.display !== 'none' && cs.visibility !== 'hidden' && +cs.opacity > .05 && r.width > 0 && r.height > 0; return vis ? { s: sel, x: r.left, y: r.top, r: r.right, b: r.bottom, W: innerWidth, H: innerHeight } : null; }).filter(Boolean), sels);
  const layout = async (sels, edge = 0) => { const rs = await rects(sels), o = [], out = [], edgeHit = []; for (const a of rs) { if (a.x < -1 || a.y < -1 || a.r > a.W + 1 || a.b > a.H + 1) out.push(a.s); if (edge && ['#tAimL', '#tAimR', '#tSwing', '#tClub', '#tSprint', '#joyBase'].includes(a.s) && (a.x < edge || a.r > a.W - edge)) edgeHit.push(a.s + ' ' + Math.round(a.x) + '..' + Math.round(a.r) + ' of ' + a.W); } for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const A = rs[i], B = rs[j], ix = Math.min(A.r, B.r) - Math.max(A.x, B.x), iy = Math.min(A.b, B.b) - Math.max(A.y, B.y); if (ix > 2 && iy > 2) o.push([A.s, B.s, Math.round(ix), Math.round(iy)]); } return { shown: rs.map(r => r.s), notInView: out, overlaps: o, edgeHit }; };
  const tap = async sel => { if (/^#(driveBtn|rangeBtn|dailyBtn|onlineBtn|ttBtn)$/.test(sel)) await require('./lib').openMore(page); const r = (await rects([sel]))[0]; if (!r) return false; await page.touchscreen.tap((r.x + r.r) / 2, (r.y + r.b) / 2); return true; };
  const vpTouch = await page.evaluate(() => ({ coarse: matchMedia('(pointer: coarse)').matches, bodyTouch: document.body.classList.contains('touch'), w: innerWidth, h: innerHeight, ua: /Android/.test(navigator.userAgent) }));
  ok('android.touchUiOnThisDevice', vpTouch.coarse && vpTouch.bodyTouch && vpTouch.ua, vpTouch);
  // audio: nothing before the first tap, running after it
  const a0 = await page.evaluate(() => typeof AC === 'undefined' || !AC);
  await tap('#startBtn'); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 240000 }); await page.waitForTimeout(1500);
  const a1 = await page.evaluate(() => ({ ctx: !!AC, state: AC && AC.state, muted: typeof muted !== 'undefined' && muted }));
  ok('audio.startsOnFirstTapNotBefore', a0 && a1.ctx && a1.state === 'running', { before: a0, after: a1, note: 'headless Chromium runs with autoplay allowed, so this checks the context is created by the tap and not earlier' });
  // aim screen: edge zones (back gesture), reflow on resize, simulated system-bar insets
  await shot(page, `30_${tag}_aim`);
  const L0 = await layout(CTRL, 12); const tapEdge = (await rects(['#drinkBtn', '#dMore'])).map(r => r.s + ' ' + Math.round(r.W - r.r) + 'px from right edge'); ok('aim.layoutClean', L0.notInView.length === 0 && L0.overlaps.length === 0, L0);
  ok('aim.controlsClearOfBackGestureEdges', L0.edgeHit.length === 0, { edgeHit: L0.edgeHit, rule: 'no hold/drag control (aim arrows, SWING, CLUB, SPRINT, joystick) within 12 px of the left or right screen edge', tapOnlyNote: typeof tapEdge === 'undefined' ? null : tapEdge });
  const reflows = {};
  for (const [name, dh] of [['urlBarShown(-56)', -56], ['urlBarHidden(+56)', 56], ['navBar3Button(-48)', -48]]) {
    await page.setViewportSize({ width: base.w, height: base.h + dh }); await page.waitForTimeout(900); const L = await layout(CTRL); reflows[name] = { h: base.h + dh, notInView: L.notInView, overlaps: L.overlaps, shown: L.shown.length };
    if (name === 'urlBarShown(-56)') await shot(page, `30_${tag}_aim_resized`);
  }
  await page.setViewportSize({ width: base.w, height: base.h }); await page.waitForTimeout(900); const Lb = await layout(CTRL); const st1 = await page.evaluate(() => ({ state: G.state, meter: G.meter.phase }));
  ok('aim.resizeReflowNoOverlaps', Object.values(reflows).every(x => x.notInView.length === 0 && x.overlaps.length === 0 && x.shown >= 4) && Lb.notInView.length === 0 && Lb.overlaps.length === 0 && st1.state === 'aim', { reflows, restored: Lb.overlaps });
  // system insets: emulate gesture/nav-bar insets by overriding the safe-area custom properties
  await page.evaluate(l => { window.__land = l; const s = document.documentElement.style; const ls = !!window.__land; s.setProperty('--sab', ls ? '24px' : '48px'); s.setProperty('--sal', ls ? '32px' : '0px'); s.setProperty('--sar', ls ? '32px' : '0px'); s.setProperty('--sat', ls ? '0px' : '32px'); }, land); await page.waitForTimeout(600);
  const Li = await layout(CTRL); const rr = await rects(['#tSwing', '#joyBase', '#tAimL', '#tl', '#tr']);
  const inset = { bottomOk: rr.filter(x => ['#tSwing', '#joyBase', '#tAimL'].includes(x.s)).every(x => x.b <= x.H - (land ? 30 : 40)), leftOk: rr.filter(x => ['#tAimL', '#joyBase'].includes(x.s)).every(x => x.x >= (land ? 32 : 12)), rightOk: rr.filter(x => x.s === '#tSwing').every(x => x.r <= x.W - (land ? 32 : 12)), topOk: land || base.w > 520 || rr.filter(x => ['#tl', '#tr'].includes(x.s)).every(x => x.y >= 28) };
  await shot(page, `30_${tag}_aim_insets`);
  ok('aim.respectsSafeAreaInsets', Li.notInView.length === 0 && Li.overlaps.length === 0 && Object.values(inset).every(Boolean), { inset, Li, rects: rr.map(x => [x.s, Math.round(x.x), Math.round(x.y), Math.round(x.r), Math.round(x.b)]) });
  await page.evaluate(() => { const s = document.documentElement.style; ['--sab', '--sal', '--sar', '--sat'].forEach(k => s.removeProperty(k)); });
  // mid-swing resize: start the meter, resize, the game state must survive and the swing must complete
  await tap('#tSwing'); await page.waitForTimeout(300); await page.setViewportSize({ width: base.w, height: base.h - 56 }); await page.waitForTimeout(600); const mid = await page.evaluate(() => ({ phase: G.meter.phase, state: G.state })); await page.setViewportSize({ width: base.w, height: base.h }); await page.waitForTimeout(500);
  await tap('#tSwing'); await page.waitForTimeout(400); await tap('#tSwing'); await page.waitForTimeout(700); const after = await page.evaluate(() => ({ state: G.state, phase: G.meter.phase }));
  ok('aim.resizeMidSwingKeepsSwing', mid.phase === 1 && mid.state === 'aim' && (after.state === 'flight' || after.state === 'chase' || after.state === 'cart'), { mid, after });
  // Free Drive: same edge / resize / inset checks
  await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(600);
  if (land) { const v = page.viewportSize(); if (v.width < v.height) await page.setViewportSize({ width: v.height, height: v.width }); }
  await page.setViewportSize({ width: base.w, height: base.h }); await tap('#driveBtn'); await page.waitForFunction(() => G.state === 'drive', null, { timeout: 240000 }); await page.waitForTimeout(2500);
  const D0 = await layout(CTRL, 12); await shot(page, `30_${tag}_drive`);
  ok('drive.layoutCleanAndOffBackGestureEdges', D0.notInView.length === 0 && D0.overlaps.filter(o => !(o.includes('#dMore'))).length === 0 && D0.edgeHit.length === 0, D0);
  const dre = {}; for (const [name, dh] of [['urlBarShown(-56)', -56], ['urlBarHidden(+56)', 56]]) { await page.setViewportSize({ width: base.w, height: base.h + dh }); await page.waitForTimeout(900); const L = await layout(CTRL); dre[name] = { notInView: L.notInView, overlaps: L.overlaps.filter(o => !o.includes('#dMore')) }; }
  await page.setViewportSize({ width: base.w, height: base.h }); await page.waitForTimeout(700);
  const dstate = await page.evaluate(() => ({ state: G.state })); ok('drive.resizeReflowNoOverlaps', Object.values(dre).every(x => !x.notInView.length && !x.overlaps.length) && dstate.state === 'drive', dre);
  // joystick still drives after the resizes (the zone moves with the layout)
  const cdp = await page.context().newCDPSession(page); const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const jb = (await rects(['#joyBase']))[0]; const cx = (jb.x + jb.r) / 2, cy = (jb.y + jb.b) / 2; await T('touchStart', [{ x: cx, y: cy, id: 1 }]); await T('touchMove', [{ x: cx, y: cy - 46, id: 1 }]);
  // Wait for the cart to get going instead of sleeping a fixed 3.5 s: a frame advances game time by at most 0.1 s (main.js), and in software GL a large tablet viewport (712x1138)
  // renders about 1 frame a second, so a fixed wait measured the renderer, not the joystick (v was 2.788 = four capped frames). A joystick that does nothing never gets there and still fails.
  const reached = await page.waitForFunction(() => cart.v > 3, null, { timeout: 120000, polling: 100 }).then(() => true, () => false); const v = await page.evaluate(() => cart.v), jy = await page.evaluate(() => joy.y); await T('touchEnd', []);
  ok('drive.joystickWorksAfterResizes', reached && v > 3 && jy < -0.9, { v, joyY: jy, reached });
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.warnStuck = log.console.filter(c => /stuck in/.test(c));
  ok('noPageErrors', !R.errors.length && !R.frameErrors.length && !R.consoleErr.length && !R.warnStuck.length, { e: R.errors, f: R.frameErrors, c: R.consoleErr, w: R.warnStuck });
  console.log(JSON.stringify(R)); await browser.close();
}

function run(job) { // returns { job, code, last: parsed last JSON line | null }
  return new Promise(res => {
    const out = []; const p = spawn('node', job.args, { cwd: __dirname, env: { ...process.env, ...job.env } });
    p.stdout.on('data', d => out.push(d)); p.stderr.on('data', d => out.push(d));
    const t0 = Date.now(); p.on('close', code => { const txt = Buffer.concat(out).toString(); let last = null; for (const l of txt.split('\n')) if (l.startsWith('{')) { try { last = JSON.parse(l); } catch (e) {} } fs.mkdirSync(path.join(__dirname, 'logs'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'logs', 'android_' + job.id + '.txt'), txt); res({ job, code, last, secs: Math.round((Date.now() - t0) / 1000) }); });
  });
}

(async () => {
  if (process.argv[2] === 'specific') return specific(process.argv[3], process.argv[4] === 'land').catch(e => { console.log(JSON.stringify({ crash: String(e).slice(0, 600) })); process.exit(2); });
  const devs = DEVICES.filter(d => !process.env.ONLY || d.key === process.env.ONLY), orients = process.env.ORIENT ? [process.env.ORIENT] : ['portrait', 'landscape'];
  const flows = process.env.FLOWS || 'title,aim,chase,drive,card,help,eject';
  const jobs = [];
  for (const d of devs) for (const o of orients) {
    const land = o === 'landscape', id = d.key + '_' + o;
    jobs.push({ id: id + '_specific', label: `${d.name} ${o} · android-specific`, args: ['android.js', 'specific', d.name, land ? 'land' : 'port'], env: {} });
    jobs.push({ id: id + '_flows', label: `${d.name} ${o} · flows (${flows})`, args: ['t17_mobile.js'], env: { DEVICE: d.name, FLOWS: flows, LAND: land ? '1' : '0' } });
  }
  const CONC = +process.env.CONC || 3, results = []; let next = 0;
  await Promise.all(Array.from({ length: CONC }, async () => { while (next < jobs.length) { const j = jobs[next++]; const r = await run(j); results.push(r); const c = r.last && r.last.checks ? Object.entries(r.last.checks) : []; console.log(`${c.length && c.every(([, v]) => v.pass) && r.code === 0 ? 'PASS' : 'FAIL'}  ${j.label}  (${r.secs}s)  ${c.filter(([, v]) => v.pass).length}/${c.length}`); for (const [k, v] of c) if (!v.pass) console.log('        ✗ ' + k + ' ' + JSON.stringify(v.info).slice(0, 220)); if (!c.length) console.log('        no result (' + (r.last && r.last.crash || 'exit ' + r.code) + ')'); } }));
  const bad = results.filter(r => !(r.last && r.last.checks && Object.values(r.last.checks).every(v => v.pass)) || r.code !== 0 && r.code !== null && !(r.last && r.last.checks));
  fs.mkdirSync(path.join(__dirname, 'logs'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'logs', 'android_summary.json'), JSON.stringify(results.map(r => ({ id: r.job.id, label: r.job.label, code: r.code, secs: r.secs, checks: r.last && r.last.checks ? Object.fromEntries(Object.entries(r.last.checks).map(([k, v]) => [k, v.pass])) : null, errors: r.last && r.last.errors })), null, 1));
  console.log(`\n${results.length - bad.length}/${results.length} jobs passed`); process.exit(bad.length ? 1 : 0);
})();
