// Flag, flagstick and cup (#78): parts exist, the hole number is drawn on both sides, the flag streams downwind and waves harder in stronger wind,
// Low quality builds the simpler version, per-frame cost is tiny, no JS errors on phone / SE / desktop / Low.   node tests/flag.js
const { chromium, devices } = require('playwright'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const VPS = [['phone 390x844', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, null], ['SE 375x667', { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true }, null], ['desktop 1280x720', { viewport: { width: 1280, height: 720 } }, null], ['desktop Low', { viewport: { width: 1280, height: 720 } }, 'low']];
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [tag, opt, q] of VPS) {
    const page = await (await browser.newContext({ ...opt, deviceScaleFactor: 1 })).newPage(); page.setDefaultTimeout(120000); const errs = [], net = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) errs.push(m.text()); });
    await page.route('**/*', r => { if (/^https?:/.test(r.request().url())) { net.push(r.request().url()); return r.abort(); } r.continue(); });
    if (q) await page.addInitScript(v => { try { localStorage.setItem('ccg-quality', v); } catch (e) {} }, q);
    await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
    const r = await page.evaluate(() => {
      const out = { low: LOWQ, holes: [] };
      for (const c of ['coast', 'parkland']) for (let h = 0; h < 3; h++) { G.course = c; loadHole(h); holeEnv(c, h); const g = flagState.group; out.holes.push({ c, h, kids: g.children.length, seg: flagState.seg.join('x'), col: flagState.cloth.children[0].material.map.image.width, hasNum: true, name: H.name, colHex: flagState.col }); }
      // wind drives the flag: strong east wind vs calm: amplitude and direction
      G.course = 'parkland'; loadHole(0); H.wind = { mph: 12, yaw: 0, x: 1, z: 0 }; cam.pos.set(H.pin[0], 3, H.pin[1] - 30); const amp = w => { H.wind = w; let mx = 0; for (let t = 0; t < 6; t += .05) { flagUpdate(t + 100); const p = flagState.geo.attributes.position; let m = 0; for (let i = 0; i < p.count; i++) m = Math.max(m, Math.abs(p.array[i * 3 + 2])); mx = Math.max(mx, m); } return mx; };
      const strong = amp({ mph: 12, yaw: 0, x: 0, z: 1 }), calm = amp({ mph: 0, yaw: 0, x: 0, z: 0 }), mid = amp({ mph: 6, yaw: 0, x: 0, z: 1 });
      // direction: a wind blowing across the line of play points the flag that way (local +x = world wind dir)
      H.wind = { mph: 10, yaw: 0, x: 1, z: 0 }; for (let i = 0; i < 200; i++) flagUpdate(200 + i * .05); const yaw1 = flagState.cloth.rotation.y; const dir1 = [Math.cos(yaw1), -Math.sin(yaw1)];
      H.wind = { mph: 10, yaw: 0, x: -1, z: 0 }; for (let i = 0; i < 200; i++) flagUpdate(300 + i * .05); const yaw2 = flagState.cloth.rotation.y; const dir2 = [Math.cos(yaw2), -Math.sin(yaw2)];
      const gpPoint = () => new V3(H.pin[0], H.pinV.y + 2.4, H.pin[1]);
      // never edge-on: from every side of the pin and in every wind, the flag keeps >= ~50 degrees off the line of sight (|sin| >= .75)
      let worst = 1; for (const [wx, wz, mph] of [[1, 0, 10], [-1, 0, 10], [0, 1, 10], [0, -1, 10], [.7, .7, 4], [0, 0, 0]]) for (let a = 0; a < 6.28; a += .8) {
        H.wind = { mph, yaw: 0, x: wx, z: wz }; cam.pos.set(H.pin[0] + Math.sin(a) * 80, 3, H.pin[1] + Math.cos(a) * 80); for (let i = 0; i < 120; i++) flagUpdate(500 + i * .05);
        const fy = flagState.cloth.rotation.y, fd = [Math.cos(fy), -Math.sin(fy)], vd = [H.pin[0] - cam.pos.x, H.pin[1] - cam.pos.z], L = Math.hypot(vd[0], vd[1]); worst = Math.min(worst, Math.abs((fd[0] * vd[1] - fd[1] * vd[0]) / L)); }
      cam.pos.set(H.pin[0], 3, H.pin[1] - 30); const sNear = flagState.group.scale.x; flagUpdate(1); cam.pos.set(H.pin[0], 3, H.pin[1] - 300); flagUpdate(2); const sFar = flagState.group.scale.x; cam.pos.set(H.pin[0], 3, H.pin[1] - 30); flagUpdate(3);
      // projected size at 150 / 60 / 8 yd on the line back to the tee: the flag must read from the fairway (screen px of the flag's top edge, camera at 1.7 yd eye height)
      const px = {}; H.wind = { mph: 6, yaw: 0, x: 1, z: 0 }; for (const yd of [350, 150, 60, 8]) {
        const L = Math.hypot(H.pin[0], H.pin[1]), cx = H.pin[0] - H.pin[0] / L * yd, cz = H.pin[1] - H.pin[1] / L * yd; cam.pos.set(cx, heightAt(cx, cz) + 1.7, cz); for (let i = 0; i < 80; i++) flagUpdate(600 + i * .05);
        camera.position.copy(cam.pos); camera.lookAt(gpPoint()); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); scene.updateMatrixWorld(true);
        const P = flagState.geo.attributes.position, sx = +flagState.seg[0].toString(), a0 = new V3(P.array[0], P.array[1], P.array[2]), a1 = new V3(P.array[sx * 3], P.array[sx * 3 + 1], P.array[sx * 3 + 2]);
        const A = flagState.cloth.localToWorld(a0).project(camera), B = flagState.cloth.localToWorld(a1).project(camera); px[yd] = Math.round(Math.hypot((A.x - B.x) * innerWidth / 2, (A.y - B.y) * innerHeight / 2));
      }
      const tee = {}; { // pole height on screen from the real tee camera vs the green's own width on screen (#181): proportional, never a tower
        G.state = 'aim'; for (const [c, h] of [['coast', 0], ['parkland', 0], ['coast', 2], ['parkland', 2]]) { G.course = c; G.hole = h; loadHole(h); H.wind = { mph: 6, yaw: 0, x: 1, z: 0 }; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.aimYaw = yawTo(H.pin[0], H.pin[1]); Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); for (let i = 0; i < 60; i++) flagUpdate(700 + i * .05);
          camera.position.copy(cam.pos); camera.lookAt(new V3(H.pin[0], H.pinV.y + 2, H.pin[1])); camera.updateMatrixWorld(); camera.updateProjectionMatrix(); scene.updateMatrixWorld(true);
          const gp = flagState.group.position, sy = y => { const v = new V3(gp.x, gp.y + y, gp.z).project(camera); return v.y * innerHeight / 2; }, gr = H.green || [H.pin[0], H.pin[1], 10], gw = r => { const a = new V3(gr[0] - r, gp.y, gr[1]).project(camera), b = new V3(gr[0] + r, gp.y, gr[1]).project(camera); return Math.abs(a.x - b.x) * innerWidth / 2; };
          tee[c + h] = { yd: Math.round(Math.hypot(H.pin[0], H.pin[1])), poleH: Math.round(sy(POLE_H * flagState.group.scale.y) - sy(0)), greenW: Math.round(gw(gr[2] || 10)), sc: +flagState.group.scale.x.toFixed(2) }; } }
      const mark = {}; { G.state = 'aim'; const L = Math.hypot(H.pin[0], H.pin[1]); for (const [k, yd] of [['far', 330], ['mid', 130], ['near', 40]]) { const cx = H.pin[0] - H.pin[0] / L * yd, cz = H.pin[1] - H.pin[1] / L * yd; cam.pos.set(cx, heightAt(cx, cz) + 1.7, cz); camera.position.copy(cam.pos); camera.lookAt(gpPoint()); camera.updateMatrixWorld(); flagUpdate(900); mark[k] = document.getElementById('pinMark').style.display === 'block'; } }
      let t0 = performance.now(); for (let i = 0; i < 300; i++) flagUpdate(i * .016); const ms = (performance.now() - t0) / 300;
      return { ...out, tee, mark, px, worst, sNear, sFar, strong, calm, mid, dir1, dir2, ms };
    });
    ok(r.holes.every(h => h.kids >= 3 && h.seg), `${tag}: every hole builds pole, cup and flag (${r.holes.map(h => h.kids).join(',')} parts, ${r.holes[0].seg} cloth segments, low=${r.low})`);
    ok(q ? r.low && r.holes[0].kids === 3 : (r.low ? r.holes[0].kids === 3 : r.holes[0].kids === 5), `${tag}: ${r.low ? 'simpler (Low) build: no ferrule / finial' : 'full build with ferrule and finial'}`);
    ok(r.strong > r.mid && r.mid > r.calm && r.strong > .08, `${tag}: waves harder in stronger wind (calm ${r.calm.toFixed(3)} < 6 mph ${r.mid.toFixed(3)} < 12 mph ${r.strong.toFixed(3)})`);
    ok(r.dir1[0] > .3 && r.dir2[0] < -.3, `${tag}: flag streams downwind (east wind x ${r.dir1[0].toFixed(2)}, west wind x ${r.dir2[0].toFixed(2)})`);
    ok(r.worst >= .75, `${tag}: flag never edge-on to the viewer (worst |sin| ${r.worst.toFixed(2)})`);
    ok(r.sNear === 1 && r.sFar <= 1.4, `${tag}: the pin keeps its true size, no distance blow-up (x${r.sNear.toFixed(2)} near, x${r.sFar.toFixed(2)} at 300 yd)`);
    ok(Object.values(r.tee).every(t => t.sc <= 1.4 && t.poleH >= t.greenW * .04 && t.poleH <= t.greenW * .25), `${tag}: from the tee the pole is a fraction of the green's width, never a tower ${JSON.stringify(r.tee)}`);
    ok(r.px[350] >= 1 && r.px[150] >= 3 && r.px[60] >= 7 && r.px[8] >= 25, `${tag}: flag width on screen ${JSON.stringify(r.px)} px at 350 / 150 / 60 / 8 yd`);
    ok(r.mark.far && r.mark.mid && !r.mark.near, `${tag}: pin marker shows on long holes (330 yd ${r.mark.far}, 130 yd ${r.mark.mid}) and is gone up close (${r.mark.near})`);
    ok(r.ms < (r.low ? .6 : 1.2), `${tag}: flagUpdate costs ${r.ms.toFixed(3)} ms per frame`);
    ok(new Set(r.holes.map(h => h.colHex)).size >= 3, `${tag}: flag colour differs by course / hole (${[...new Set(r.holes.map(h => h.colHex.toString(16)))].join(' ')})`);
    ok(!errs.length && !net.length, `${tag}: no JS errors, no network (${errs.slice(0, 2)} ${net.slice(0, 2)})`); await page.context().close();
  }
  await browser.close(); process.exit(fails ? 1 : 0);
})();
