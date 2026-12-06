// Shot feedback (#47): tutorial once, follow camera keeps ball + landing in view, water-aware auto-club on The Leap, carry readout.
//   node tests/shot_feedback.js
const { launch, shot } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  for (const vp of [{ w: 390, h: 844, phone: true }, { w: 1280, h: 720 }]) {
    const tag = vp.phone ? 'phone' : 'desktop'; process.env.VW = vp.w; process.env.VH = vp.h;
    const { browser, page, log } = await launch(vp.phone ? { device: 'iphone' } : {});
    // --- tutorial: visible on the first swing, gone after it, and it stays gone after a reload (localStorage)
    await page.evaluate(() => { try { localStorage.removeItem('ccg-swing-tut'); } catch (e) {} document.getElementById('startBtn').click(); });
    await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(500);
    const t1 = await page.evaluate(() => getComputedStyle(document.getElementById('swingTut')).display); await shot(page, 'tut-' + tag);
    const r1 = await page.evaluate(() => { const e = document.getElementById('swingTut').getBoundingClientRect(); return [e.left, e.right, e.top, e.bottom, innerWidth, innerHeight].map(Math.round); });
    ok(t1 === 'block' && r1[0] >= 0 && r1[1] <= r1[4] && r1[2] >= 0 && r1[3] <= r1[5], `${tag}: tutorial shows before the first swing and fits ${JSON.stringify(r1)}`);
    await page.evaluate(() => { window.ballStop0 = ballStop; hit(.5, 0); }); await page.waitForTimeout(200);
    const ls = await page.evaluate(() => localStorage.getItem('ccg-swing-tut'));
    await page.waitForFunction(() => G.state !== 'flight', null, { timeout: 120000 }).catch(() => {});
    ok(ls === '1', `${tag}: tutorial remembered after the first swing`);
    await page.reload(); await page.waitForFunction(() => window.__golf); await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(400);
    ok(await page.evaluate(() => getComputedStyle(document.getElementById('swingTut')).display) === 'none', `${tag}: tutorial does not come back`);
    // localStorage blocked: no throw
    const lsOK = await page.evaluate(() => { const o = Storage.prototype.getItem; Storage.prototype.getItem = () => { throw new Error('blocked'); }; try { swingTutDone(); return true; } catch (e) { return false; } finally { Storage.prototype.getItem = o; } });
    ok(lsOK, `${tag}: no throw when localStorage is blocked`);
    // --- follow camera: step a real driver flight with the camera; ball and landing spot stay in the view frustum
    const cam = await page.evaluate(() => {
      G.course = 'parkland'; startHole(); G.club = 0; G.aimYaw = Math.PI; G.state = 'aim'; H.wind = { mph: 0, yaw: 0, x: 0, z: 0 }; const f = new THREE.Frustum(), m = new THREE.Matrix4(); let minIn = 1, n = 0, seen = 0;
      hit(1, 0); const s = G.sim; let first = null, landSeen = true;
      while (G.state === 'flight' && !s.result && n++ < 4000) {
        for (let i = 0; i < 2; i++) stepBall(1 / 120); flightCam(1 / 60); camera.position.copy(cam.pos); camera.rotation.set(cam.pitch, cam.yaw, 0, 'YXZ'); camera.updateMatrixWorld(); camera.updateProjectionMatrix();
        m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); f.setFromProjectionMatrix(m);
        if (n > 20) { seen++; const ballIn = f.containsPoint(G.ball) || G.ball.y < 0; const landIn = s.pred ? f.containsPoint(s.pred) : true; if (!ballIn) minIn = 0; if (!landIn && !s.landed) landSeen = false; }
      } return { frames: seen, ballAlways: minIn === 1, landAlways: landSeen, carry: Math.round(s.carry || 0), pred: s.pred ? Math.round(d2(s.pred, G.shotFrom)) : null };
    });
    ok(cam.frames > 40 && cam.ballAlways && cam.landAlways && Math.abs(cam.carry - cam.pred) < 4, `${tag}: follow camera keeps ball and landing spot in view ${JSON.stringify(cam)}`);
    // --- The Leap: auto-club carries the water (needs >= 142 yd) on every difficulty; Splash Zone too; and from the tee on a dry hole it is unchanged
    const leap = await page.evaluate(() => {
      const out = {}; for (const d of ['easy', 'normal', 'pro']) { setDiff(d); G.course = 'coast'; loadHole(1); holeEnv('coast', 1); H.wind = { mph: 0, yaw: 0, x: 0, z: 0 }; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.strokes = 0;
        const i = autoClub(); out[d] = [CLUBS[i].name, Math.round(clubCarry(i)), Math.round(H.length)]; }
      setDiff('normal'); G.course = 'parkland'; loadHole(1); H.wind = { mph: 0, yaw: 0, x: 0, z: 0 }; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); const j = autoClub(); out.splash = [CLUBS[j].name, Math.round(clubCarry(j)), H.length];
      loadHole(0); H.wind = { mph: 0, yaw: 0, x: 0, z: 0 }; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); out.welcome = CLUBS[autoClub()].name; return out;
    });
    ok(['easy', 'normal', 'pro'].every(d => leap[d][1] >= 142), `${tag}: The Leap auto-club carries 142 yd on every difficulty ${JSON.stringify(leap)}`);
    ok(leap.splash[1] >= 163, `${tag}: Splash Zone (water in front) clubs for the carry: ${leap.splash}`);
    ok(leap.welcome === 'Driver', `${tag}: dry tee shot still a driver (${leap.welcome})`);
    // --- carry readout appears during a flight and shows the carry once landed
    await page.evaluate(() => { G.course = 'parkland'; startHole(); G.club = 3; G.aimYaw = Math.PI; G.state = 'aim'; hit(1, 0); }); await page.waitForTimeout(1200);
    const ro = await page.evaluate(() => { const e = document.getElementById('carryRead'), r = e.getBoundingClientRect(); return { txt: e.textContent, on: e.classList.contains('on'), inView: r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight }; });
    ok(ro.on && /Carry \d+ yd/.test(ro.txt) && ro.inView, `${tag}: carry readout during flight ${JSON.stringify(ro)}`); await shot(page, 'flight-' + tag);
    ok(!log.errors.length, `${tag}: no JS errors ${log.errors.slice(0, 2)}`); await browser.close();
  }
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
