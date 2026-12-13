// Club bag view (#107): the yardage maths (carries by difficulty and lie, wind "plays like", suggested club), the putt-break read, and the panel layout / input
// on phone portrait, SE, landscape phone and desktop at Normal / Large / XL text.   node tests/club_bag.js
const { chromium, devices } = require('playwright'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const VPS = [['phone 390x844', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['SE 375x667', { viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true }],
  ['landscape 844x390', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }], ['desktop 1280x720', { viewport: { width: 1280, height: 720 } }]];
const inter = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [tag, opt] of VPS) {
    const page = await (await browser.newContext({ ...opt, deviceScaleFactor: 1 })).newPage(); page.setDefaultTimeout(120000); const errs = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) errs.push(m.text()); });
    await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
    await page.addInitScript(() => { try { localStorage.setItem('ccg-swing-tut', '1'); } catch (e) {} });
    await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
    await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
    if (tag === 'desktop 1280x720') { // the maths (state-only, so once is enough)
      const m = await page.evaluate(() => {
        const out = {}; G.course = 'parkland'; loadHole(0); holeEnv('parkland', 0); G.strokes = 1;
        const at = (x, z) => G.ball.set(x, heightAt(x, z) + BALL_R, z), wind = (mph, x, z) => { H.wind = { mph, yaw: 0, x, z }; };
        at(H.pin[0] * .6, H.pin[1] - 150); // ~150 yd out on the fairway line
        for (const d of ['easy', 'normal', 'pro']) { setDiff(d); wind(0, 0, 0); const I = bagInfo(); out[d] = { carries: I.clubs.map(c => Math.round(c.carry)), pl: I.playsLike, need: I.need, rec: I.rec, d: I.d, auto: autoClub(), lie: I.lie }; }
        setDiff('normal'); wind(0, 0, 0); const calm = bagInfo(); wind(12, 0, -1); const head = bagInfo(); wind(12, 0, 1); const tail = bagInfo(); wind(12, -1, 0); const cross = bagInfo();
        setDiff('easy'); wind(12, 0, -1); const headE = bagInfo(); setDiff('normal');
        wind(0, 0, 0); out.rough = (() => { G.ball.set(G.ball.x, G.ball.y, G.ball.z); return null; })();
        // lies: force the lie multiplier through a stubbed surfAt
        const sa = window.surfAt; for (const s of ['rough', 'bunker', 'fairway']) { window.surfAt = () => s; out['lie_' + s] = Math.round(bagInfo().clubs[5].carry) / Math.round(clubCarry(5)); } window.surfAt = sa;
        // putting
        const pin = H.pin; const gx = pin[0], gz = pin[1] - 10; G.ball.set(gx, heightAt(gx, gz) + BALL_R, gz); wind(0, 0, 0);
        const ha = window.heightAt; window.heightAt = () => 0; // flat ground, so these cases test the tilt maths on its own (real terrain slope is covered by tests/putt_read.js)
        const put = (tilt, diff) => { setDiff(diff || 'normal'); H.tilt = tilt; const I = bagInfo(); return I.putt; };
        out.pL = put({ x: 1, z: 0, g: .03 }); out.pR = put({ x: -1, z: 0, g: .03 }); out.pFlat = put({ x: 0, z: 1, g: 0 }); out.pDown = put({ x: 0, z: 1, g: .03 }); out.pUp = put({ x: 0, z: -1, g: .03 }); out.pLE = put({ x: 1, z: 0, g: .03 }, 'easy'); window.heightAt = ha;
        return { out, calm: { pl: calm.playsLike, need: calm.need, d: calm.d }, head: head.playsLike, tail: tail.playsLike, cross: { pl: cross.playsLike, w: cross.wind }, headE: headE.playsLike };
      });
      const o = m.out; const near = (a, b, t) => Math.abs(a - b) <= t;
      ok(near(o.normal.pl, o.normal.need, .01) && o.normal.d > 140 && o.normal.d < 165, `bag: calm plays-like equals the pin distance (${o.normal.pl.toFixed(1)} vs ${o.normal.need.toFixed(1)}, pin ${o.normal.d.toFixed(0)})`);
      ok(o.normal.carries[0] === 225 && o.normal.carries[10] === 85 && o.easy.carries[0] > 225 && o.pro.carries[0] < 225 && o.normal.carries.every((c, i, a) => !i || c < a[i - 1]), `bag: carries scale by difficulty (Dr ${o.easy.carries[0]} / ${o.normal.carries[0]} / ${o.pro.carries[0]})`);
      ok(o.normal.rec === o.normal.auto && o.easy.rec === o.easy.auto && o.pro.rec === o.pro.auto, `bag: suggested club is the game's auto-club (${o.easy.rec}, ${o.normal.rec}, ${o.pro.rec})`);
      ok(m.head - m.calm.pl > 3 && m.calm.pl - m.tail > 3 && m.head - m.calm.pl < 14, `bag: headwind plays longer (+${(m.head - m.calm.pl).toFixed(1)} yd), tailwind shorter (-${(m.calm.pl - m.tail).toFixed(1)} yd)`);
      ok(Math.abs(m.cross.pl - m.calm.pl) < 2 && Math.abs(m.cross.w.cross) > 3, `bag: a crosswind barely changes the yardage but pushes ${m.cross.w.cross.toFixed(1)} yd`);
      ok(m.headE - m.calm.pl > 1 && m.headE - m.calm.pl < (m.head - m.calm.pl) * .7, `bag: Easy wind adjustment is lighter (+${(m.headE - m.calm.pl).toFixed(1)} vs +${(m.head - m.calm.pl).toFixed(1)})`);
      ok(near(o.lie_rough, .85, .02) && near(o.lie_bunker, .6, .02) && near(o.lie_fairway, 1, .01), `bag: carries scale with lie (rough x${o.lie_rough.toFixed(2)}, bunker x${o.lie_bunker.toFixed(2)})`);
      ok(o.pL.dir === 'left' && o.pR.dir === 'right' && o.pL.ft > .5 && o.pL.ft < 8 && o.pL.aimSide === 'right' && /^Breaks ~/.test(o.pL.text), `bag: putt break read left/right (${o.pL.text}; ${o.pR.text})`);
      ok(o.pFlat.dir === 'none' && o.pFlat.slope === 'level' && /Dead straight/.test(o.pFlat.text), `bag: flat green reads straight (${o.pFlat.text})`);
      ok(o.pDown.slope === 'downhill' && o.pUp.slope === 'uphill', `bag: downhill / uphill read (${o.pDown.text} | ${o.pUp.text})`);
      ok(o.pLE.ft < o.pL.ft * .8 && o.pLE.ft > 0, `bag: Easy break is lighter (${o.pLE.ft.toFixed(1)} vs ${o.pL.ft.toFixed(1)} ft)`);
    }
    for (const ts of ['normal', 'large', 'xl']) {
      await page.evaluate(k => { setTextSize(k, false); G.course = 'parkland'; startHole(); G.strokes = 0; G.club = 0; G.pturn = false; H.wind = { mph: 9, yaw: 0, x: 1, z: 0 }; }, ts); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(500);
      // open: B key on desktop, the Bag button tap on touch
      if (opt.hasTouch) { const b = await page.locator('#bagBtn').boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await page.keyboard.press('KeyB');
      await page.waitForTimeout(400);
      const L = await page.evaluate(() => { const R = id => { const e = document.getElementById(id); if (!e || e.offsetParent === null && getComputedStyle(e).position !== 'fixed' || e.classList.contains('hidden')) return null; const r = e.getBoundingClientRect(); return r.width ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null; };
        const p = document.getElementById('bagPanel'); return { open: p.style.display === 'block', panel: R('bagPanel'), others: Object.fromEntries(['tl', 'tr', 'meterWrap', 'tAimL', 'tAimR', 'tClub', 'tSwing', 'drinkBtn'].map(id => [id, R(id)])), vw: innerWidth, vh: innerHeight, txt: p.textContent, btns: p.querySelectorAll('.bagList button').length, sh: p.scrollHeight, ch: p.clientHeight }; });
      const hit = Object.entries(L.others).filter(([, r]) => r && L.panel && inter(L.panel, r)).map(([k]) => k);
      ok(L.open && L.panel && L.panel.left >= 0 && L.panel.right <= L.vw + .5 && L.panel.top >= 0 && L.panel.bottom <= L.vh + .5 && !hit.length, `${tag} ${ts}: bag opens inside the screen, no overlap with HUD/meter/buttons ${hit.join(',')} ${L.panel ? [L.panel.left, L.panel.top, L.panel.right, L.panel.bottom].map(Math.round) : ''}`);
      ok(L.btns === 11 && /Plays like/.test(L.txt) && !/Suggested/.test(L.txt) && /Wind/.test(L.txt), `${tag} ${ts}: lists all 11 clubs, plays-like and wind (no duplicate suggestion)${L.sh > L.ch ? ' (scrolls at this size)' : ''}`);
      if (ts === 'normal') {
        const before = await page.evaluate(() => G.club); const idx = before === 5 ? 6 : 5;
        if (opt.hasTouch) { const b = await page.locator(`#bagPanel [data-i="${idx}"]`).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); } else await page.locator(`#bagPanel [data-i="${idx}"]`).click();
        await page.waitForTimeout(250); ok(await page.evaluate(() => G.club) === idx, `${tag}: tapping a club row selects it`);
        await page.screenshot({ path: path.join(__dirname, 'shots', `bag-${tag.split(' ')[0]}.png`) });
        // swinging hides it; Esc / Bag again closes
        await page.evaluate(() => swingPress()); await page.waitForTimeout(300); ok(await page.evaluate(() => document.getElementById('bagPanel').style.display) === 'none', `${tag}: the bag hides once the swing starts`);
        await page.evaluate(() => { G.meter.phase = 0; G.state = 'aim'; }); await page.waitForTimeout(300);
        if (!opt.hasTouch) { await page.keyboard.press('KeyB'); await page.waitForTimeout(200); await page.keyboard.press('Escape'); await page.waitForTimeout(200); ok(await page.evaluate(() => document.getElementById('bagPanel').style.display) === 'none', `${tag}: B opens, Esc closes`); }
        else { await page.evaluate(() => document.getElementById('bagBtn').click()); await page.waitForTimeout(200); await page.evaluate(() => document.getElementById('bagBtn').click()); await page.waitForTimeout(200); ok(await page.evaluate(() => document.getElementById('bagPanel').style.display) === 'none', `${tag}: Bag button toggles`); }
      }
      await page.evaluate(() => bagToggle(false));
    }
    // putt view on the green
    await page.evaluate(() => { setTextSize('xl', false); G.state = 'aim'; G.meter.phase = 0; const gx = H.green[0], gz = H.green[1] - 6; G.ball.set(gx, heightAt(gx, gz) + BALL_R, gz); G.club = PUTTER; H.tilt = { x: 1, z: 0, g: .03 }; bagToggle(true); }); await page.waitForTimeout(500);
    const P = await page.evaluate(() => { const p = document.getElementById('bagPanel'), r = p.getBoundingClientRect(); return { txt: p.textContent, ok: r.left >= 0 && r.right <= innerWidth + .5 && r.bottom <= innerHeight + .5 }; });
    ok(/Breaks ~/.test(P.txt) && /ft to the cup/.test(P.txt) && P.ok, `${tag}: putt read on the green: ${P.txt.replace(/\s+/g, ' ').slice(0, 90)}`);
    ok(!errs.length, `${tag}: no JS errors ${errs.slice(0, 2)}`); await page.context().close();
  }
  await browser.close(); process.exit(fails ? 1 : 0);
})();
