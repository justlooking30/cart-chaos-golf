// Backspin (#179) frame strip: a sand wedge from the fairway lands on the green, checks up and backs off. Writes docs/shots/backspin/*.png.
//   node tests/backspin_strip.js
const { launch } = require('./lib'); const fs = require('fs'), path = require('path');
const OUT = path.resolve(__dirname, '..', 'docs', 'shots', 'backspin');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  process.env.VW = 640; process.env.VH = 360;
  const { browser, page, log } = await launch();
  await page.evaluate(() => { document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim');
  await page.evaluate(() => { G.course = 'parkland'; startHole(); H.wind = { mph: 0, yaw: 0, x: 0, z: 0 }; setDiff('normal');
    // a spot 85 yd short of the pin, on flat ground in the fairway: the green is reached with a full sand wedge
    const f = fwdOf(yawTo(H.pin[0], H.pin[1])); G.club = CLUBS.length - 2; G.ball.set(H.pin[0] - f.x * 86, 0, H.pin[1] - f.z * 86); G.ball.y = heightAt(G.ball.x, G.ball.z) + BALL_R;
    G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); G.state = 'aim'; G.strokes = 0; window.__sr = []; });
  const info = await page.evaluate(() => ({ lie: surfAt(G.ball.x, G.ball.z), club: CLUBS[G.club].name, d: d2(G.ball, H.pinV) }));
  await page.evaluate(() => { hit(1, 0); });
  const frames = []; let landedAt = null, i = 0;
  while (i++ < 4000) {
    const st = await page.evaluate(() => { const s = G.sim; for (let k = 0; k < 4; k++) if (!s.result) stepBall(1 / 120); flightCam(1 / 30); return { landed: s.landed, mode: s.mode, back: s.back, v: Math.hypot(s.vel.x, s.vel.z), res: s.result, d: d2(G.ball, G.shotFrom), t: s.rollT || 0 }; });
    if (st.landed && landedAt == null) landedAt = i; if (st.res) break;
    if (i % 5 === 0 && (landedAt == null ? i % 15 === 0 : true)) { await page.evaluate(() => { camera.position.copy(cam.pos); camera.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ'); renderer.render(scene, camera); }); frames.push({ st, png: await page.screenshot() }); }
  }
  console.log('frames', frames.length, JSON.stringify(info), 'landed at', landedAt);
  const pick = []; // the flight apex, the landing, and four rollout / draw-back frames
  const ld = frames.findIndex(f => f.st.mode === 'roll'); const set = [Math.max(0, ld - 6), Math.max(0, ld - 2), ld, ld + 2, ld + 5, ld + 9, frames.length - 1].filter((v, k, a) => v >= 0 && v < frames.length && a.indexOf(v) === k);
  const html = `<body style="margin:0;background:#111;color:#fff;font:12px sans-serif"><div style="display:flex;flex-wrap:wrap;gap:4px;width:1300px;padding:4px">${set.map((k, n) => `<div style="position:relative"><img width="320" src="data:image/png;base64,${frames[k].png.toString('base64')}"><span style="position:absolute;left:6px;top:4px;background:#000a;padding:1px 5px;border-radius:3px">${n + 1}. ${frames[k].st.mode === 'air' ? 'in the air' : frames[k].st.back > .3 ? 'spinning back ' + frames[k].st.back.toFixed(1) + ' yd' : 'lands · checks up'}</span></div>`).join('')}</div></body>`;
  const p2 = await browser.newPage({ viewport: { width: 1310, height: 400 } }); await p2.setContent(html); await p2.screenshot({ path: path.join(OUT, 'wedge-checks-up-strip.png'), fullPage: true });
  fs.writeFileSync(path.join(OUT, 'README.md'), `# Backspin (#179)\n\n\`wedge-checks-up-strip.png\`: a full sand wedge from the fairway (${info.d.toFixed(0)} yd to the pin) lands on the green, checks up and backs off about ${frames[frames.length - 1].st.back.toFixed(1)} yd. Regenerate with \`node tests/backspin_strip.js\`.\n`);
  console.log('final back', frames[frames.length - 1].st.back, log.errors.length ? log.errors : 'no errors'); await browser.close();
})();
