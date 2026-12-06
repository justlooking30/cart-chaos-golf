// PR #91 (#83): a real splash on The Leap, then stand still: how long until Daisy gets to you? RUNS=n repeats from the same tee shot (the hunt start is random).
const { launch } = require('./lib');
const noRender = (page, on = true) => page.evaluate(on => { const r = __golf.renderer; if (!r.__orig) r.__orig = r.render.bind(r); r.render = on ? () => {} : r.__orig; }, on); // game logic only: game time follows wall time
(async () => {
  const which = process.env.WHICH || 'pr', { browser, page, log } = await launch(), R = { which, runs: [] };
  if (typeof noRender === 'function') await noRender(page, true);
  for (let run = 0; run < (+process.env.RUNS || 2); run++) {
    await page.evaluate(() => { G.course = 'coast'; document.getElementById('startBtn').click(); G.hole = 1; startHole(); }); await page.waitForFunction(() => G.state === 'aim' && H.name === 'The Leap', null, { timeout: 240000 });
    await page.evaluate(() => { G.club = 5; G.aimYaw = yawTo(24 - G.ball.x, 90 - G.ball.z); hit(.35, 0); window.__tl = []; window.__h0 = null; if (window.__iv) clearInterval(window.__iv); window.__iv = setInterval(() => { const e = G.enc; if (!e) return; if (e.phase === 'hunt' && window.__h0 === null) window.__h0 = e.t; window.__tl.push([e.phase, +e.t.toFixed(1), +d2(cart.pos, player.pos).toFixed(1), +cart.v.toFixed(1)]); }, 250); });
    await page.waitForFunction(() => window.__h0 !== null, null, { timeout: 240000 }).catch(() => {});
    const t0 = Date.now(); let end = null;
    while (Date.now() - t0 < 200000) { const s = await page.evaluate(() => ({ ph: G.enc ? G.enc.phase : 'none', t: G.enc ? G.enc.t : 0, h0: window.__h0, st: G.state })); if (s.h0 !== null && s.ph !== 'hunt') { end = s; break; } if (s.h0 !== null && s.t - s.h0 > 40) { end = { ...s, timedOut: true }; break; } await page.waitForTimeout(300); }
    const tl = await page.evaluate(() => window.__tl), h0 = await page.evaluate(() => window.__h0), hunt = tl.filter(x => x[0] === 'hunt'), last = hunt[hunt.length - 1], minD = hunt.length ? Math.min(...hunt.map(x => x[2])) : null;
    R.runs.push({ run, endPhase: end && end.ph, timedOut: !!(end && end.timedOut), huntSecs: last && h0 !== null ? +(last[1] - h0).toFixed(1) : null, startDist: hunt[0] && hunt[0][2], minDist: minD, endDist: last && last[2], timeline: hunt.filter((_, i) => i % 8 === 0).slice(0, 14) });
    await page.evaluate(() => { clearInterval(window.__iv); try { exitToTitle && exitToTitle(); } catch (e) {} }); await page.reload(); await page.waitForFunction(() => window.__golf); if (typeof noRender === 'function') await noRender(page, true);
  }
  R.errors = log.errors; R.frameErrors = log.frame; console.log(JSON.stringify(R)); await browser.close();
})().catch(e => { console.log(JSON.stringify({ crash: String(e).slice(0, 600) })); process.exit(2); });
