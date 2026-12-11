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
    const f = fwdOf(yawTo(H.pin[0], H.pin[1])); G.club = CLUBS.length - 2; G.ball.set(H.pin[0] - f.x * 94, 0, H.pin[1] - f.z * 94); G.ball.y = heightAt(G.ball.x, G.ball.z) + BALL_R;
    G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); G.state = 'aim'; G.strokes = 0; window.__sr = []; });
  const info = await page.evaluate(() => ({ lie: surfAt(G.ball.x, G.ball.z), club: CLUBS[G.club].name, d: d2(G.ball, H.pinV) }));
  await page.evaluate(() => { hit(1, 0); G.state = 'wait'; window.requestAnimationFrame = () => 0; }); // (the test steps the ball itself: the game's own loop must not)
  const frames = []; let i = 0, land = null, tAfter = 0, lastShot = -9;
  const snap = async label => { await page.evaluate(() => { document.querySelectorAll("#msg,#hcNote,#bubble").forEach(e => { e.style.display = "none"; }); const s = G.sim, rt = rightOf(G.aimYaw), f = fwdOf(G.aimYaw), L = s.land; ballMesh.position.copy(G.ball); ballMesh.scale.setScalar(3); ballMesh.visible = true; camera.position.set(L.x + rt.x * 6 + f.x * 1, heightAt(L.x, L.z) + 2.2, L.z + rt.z * 6 + f.z * 1); camera.up.set(0, 1, 0); camera.lookAt(L.x + f.x * 0.5, heightAt(L.x, L.z), L.z + f.z * 0.5); camera.updateMatrixWorld(); renderer.render(scene, camera); }); frames.push({ label, png: await page.screenshot() }); };
  while (i++ < 4000) {
    const st = await page.evaluate(() => { const s = G.sim; if (!s.result) stepBall(1 / 120); const pd = s.land && s.dir ? (G.ball.x - s.land.x) * s.dir.x + (G.ball.z - s.land.z) * s.dir.z : 0; return { landed: s.landed, mode: s.mode, back: s.back || 0, v: Math.hypot(s.vel.x, s.vel.z), res: s.result, total: d2(G.ball, G.shotFrom), carry: s.carry, pd, spin: s.spin }; });
    if (st.landed) { tAfter += 1 / 120; if (tAfter - lastShot >= .22 && frames.length < 8) { lastShot = tAfter; await snap(`t+${tAfter.toFixed(2)}s · ${st.pd >= 0 ? st.pd.toFixed(1) + ' yd past landing' : (-st.pd).toFixed(1) + ' yd BEHIND landing'} · spin ${st.spin.toFixed(2)}`); } }
    if (st.res) { frames.last = st; break; }
  }
  const fin = frames.last; console.log('frames', frames.length, JSON.stringify(info), JSON.stringify(fin));
  const html = `<body style="margin:0;background:#111;color:#fff;font:12px sans-serif"><div style="display:flex;flex-wrap:wrap;gap:4px;width:1310px;padding:4px">${frames.map((f, n) => `<div style="position:relative"><img width="320" src="data:image/png;base64,${f.png.toString('base64')}"><span style="position:absolute;left:6px;bottom:6px;background:#000b;padding:1px 5px;border-radius:3px">${n + 1}. ${f.label}</span></div>`).join('')}</div></body>`;
  const p2 = await browser.newPage({ viewport: { width: 1310, height: 400 } }); await p2.setContent(html); await p2.screenshot({ path: path.join(OUT, 'wedge-checks-up-strip.png'), fullPage: true });
  fs.writeFileSync(path.join(OUT, 'README.md'), `# Backspin (#179)\n\n\`wedge-checks-up-strip.png\`: a full sand wedge from the fairway (${info.d.toFixed(0)} yd to the pin) lands on the green, checks up and backs off about ${fin.back.toFixed(1)} yd (carry ${fin.carry.toFixed(0)}, ends ${fin.total.toFixed(0)} yd from where it was hit). Regenerate with \`node tests/backspin_strip.js\`.\n`);
  console.log(log.errors.length ? log.errors : 'no errors'); await browser.close();
})();
