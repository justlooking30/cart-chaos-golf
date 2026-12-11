// Pin findability (#181 follow-up): the pin marker is clear by ~110 yd on a phone, and the aim column stays visible on the blind tee shots (never worse than before the shorter column).  node tests/flag_findability.js
const { chromium } = require('playwright'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const MIN_VIS = { 'Heron Dunes': 4, 'Cormorant Bay': 4, 'Over the Top': 3, 'Gannet Head': 6 }; // visible sample points out of 9 before the column was shortened
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })).newPage(); page.setDefaultTimeout(120000); const errs = [];
  page.on('pageerror', e => errs.push(String(e))); await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
  await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
  const place = (a) => page.evaluate(a => { // a: {name} or {course,hole,yd}
    let course = a.course, hole = a.hole; if (a.name) { const ci = COAST_HOLES.findIndex(h => h.name === a.name); if (ci >= 0) { course = 'coast'; hole = ci; } else { course = 'parkland'; hole = HOLES.findIndex(h => h.name === a.name); } }
    G.course = course; G.hole = hole; G.len = Object.keys(ROUND_LENS).sort((a, b) => ROUND_LENS[a] - ROUND_LENS[b]).pop(); G.scores = []; startHole(); G.state = 'aim';
    const L = Math.hypot(H.pin[0], H.pin[1]), yd = a.yd || 0, bx = yd ? H.pin[0] - H.pin[0] / L * yd : 0, bz = yd ? H.pin[1] - H.pin[1] / L * yd : 0;
    G.ball.set(bx, heightAt(bx, bz) + BALL_R, bz); G.club = 8; G.aimYaw = yawTo(H.pin[0] - bx, H.pin[1] - bz); window.__still = 1; const h = () => { if (window.__still) { Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); setTimeout(h, 30); } }; h(); return { name: H.name, yd: Math.round(Math.hypot(H.pin[0] - bx, H.pin[1] - bz)) };
  }, a);
  for (const yd of [100, 130]) {
    const r = await place({ course: 'parkland', hole: 0, yd }); await page.waitForTimeout(900);
    const o = await page.evaluate(() => ({ disp: pinMark.style.display, op: +pinMark.style.opacity }));
    ok(o.disp === 'block' && o.op >= .85, `pin marker at ${r.yd} yd is clear (opacity ${o.op.toFixed(2)})`);
  }
  for (const name of Object.keys(MIN_VIS)) {
    const r = await place({ name }); await page.waitForTimeout(1200);
    const v = await page.evaluate(() => { // 9 points up the column: visible when the line from the camera to the point stays above the terrain
      const c = cam.pos, p = aimPole.position, ph = aimPole.scale.y; let n = 0;
      for (let k = 0; k < 9; k++) { const q = { x: p.x, y: p.y - ph / 2 + ph * k / 8, z: p.z }; let hid = false; for (let i = 1; i < 40; i++) { const t = i / 40; if (heightAt(c.x + (q.x - c.x) * t, c.z + (q.z - c.z) * t) > c.y + (q.y - c.y) * t) { hid = true; break; } } if (!hid) n++; }
      return { n, ph: +ph.toFixed(1), vis: aimPole.visible };
    });
    ok(v.vis && v.n >= MIN_VIS[name], `${r.name}: aim column visible at ${v.n}/9 points (needs ${MIN_VIS[name]}), ${v.ph} yd tall`);
  }
  const open = await place({ course: 'parkland', hole: 0, yd: 100 }); await page.waitForTimeout(900);
  const ph = await page.evaluate(() => aimPole.scale.y); ok(ph <= 10.5, `open hole keeps the short column (${ph.toFixed(1)} yd)`);
  ok(!errs.length, 'no JS errors ' + errs.slice(0, 2)); await browser.close(); process.exit(fails ? 1 : 0);
})();
