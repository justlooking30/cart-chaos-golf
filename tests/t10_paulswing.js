// Paul's swing across 2 holes of Vs Paul: club per shot, ball contact vs impact time, stuck states, page errors. MODELS=404 -> stand-in only.
const { launch, shot } = require('./lib');
(async () => {
  const stand = process.env.MODELS === '404', tag = stand ? 'standin' : 'glb';
  const { browser, page, log } = await launch(stand ? { blockRe: /\/models\/paul\.glb(\.js)?$/ } : {});
  await page.evaluate(() => document.querySelector('.partnerBtn[data-partner=paul]').click()); await page.evaluate(() => $('startBtn').click());
  await page.waitForFunction(() => G.state === 'aim');
  if (!stand) await page.waitForFunction(() => PAUL.glb, null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => {
    window.__rec = []; let cur = null;
    setInterval(() => {
      const ph = PAUL.phase;
      if (ph === 'cam' && !cur && PAUL.plan) { const club = CLUBS[PAUL.plan.club]; cur = { hole: G.hole + 1, club: club.name, putter: PAUL.plan.club === PUTTER, dist: +d2(PAUL.spot, H.pinV).toFixed(1), surf: surfAt(PAUL.spot.x, PAUL.spot.z), start: PAUL.spot.clone(), maxSwing: 0, glb: !!PAUL.glb, power: +(PAUL.plan.power || 0).toFixed(2) }; }
      if (cur && (ph === 'swing' || ph === 'fly' || ph === 'cam')) { try { const hp = new V3(); let cp = null, vis = false; if (PAUL.glb) { const m = PAUL.glb.root.getObjectByName('PaulCap'); PAUL.glb.bones.head.getWorldPosition(hp); if (m) { vis = m.visible && PAUL.glb.holder.visible; cp = new THREE.Box3().setFromObject(m).getCenter(new V3()); } } else { const hd = paul.userData.head; hd.getWorldPosition(hp); const cr = hd.children.find(c => c.geometry && c.geometry.type === 'SphereGeometry' && Math.abs(c.position.y - .05) < .006 && c.geometry.parameters.thetaLength < 2); if (cr) { vis = cr.visible; cp = cr.getWorldPosition(new V3()); } } if (cp) { cur.capMin = Math.min(cur.capMin === undefined ? 9 : cur.capMin, +cp.distanceTo(hp).toFixed(3)); cur.capVis = (cur.capVis === undefined ? true : cur.capVis) && vis; cur.capMax = Math.max(cur.capMax || 0, +cp.distanceTo(hp).toFixed(3)); cur.capN = (cur.capN || 0) + 1; } else cur.capMissing = true; } catch (e) { cur.capErr = String(e); } }
      if (cur && (ph === 'swing' || ph === 'fly' || ph === 'cam')) { try { const W = v => v.getWorldPosition(new V3()); if (paulGrip.on) { let dl, dt; if (PAUL.glb) { const B = PAUL.glb.bones; dl = W(B.hand_l).distanceTo(paulGrip.lead); dt = W(B.hand_r).distanceTo(paulGrip.trail); } else { const A = paul.userData.arms; dl = W(A[1].hand).distanceTo(paulGrip.lead); dt = W(A[0].hand).distanceTo(paulGrip.trail); } cur.gripLead = Math.max(cur.gripLead || 0, +dl.toFixed(4)); cur.gripTrail = Math.max(cur.gripTrail || 0, +dt.toFixed(4)); cur.gripN = (cur.gripN || 0) + 1; } else { let dev = 0; if (PAUL.glb) { const B = PAUL.glb.bones; for (const sd of ['l', 'r']) for (const n of ['upperarm_', 'hand_']) if (B[n + sd]) dev = Math.max(dev, Math.abs(B[n + sd].scale.x - 1)); } else paul.userData.arms.forEach(a => { dev = Math.max(dev, Math.abs(a.sh.scale.x - 1), Math.abs(a.hand.scale.x - 1)); }); cur.scaleDevIdle = Math.max(cur.scaleDevIdle || 0, +dev.toFixed(4)); cur.idleN = (cur.idleN || 0) + 1; } } catch (e) { cur.gripErr = String(e); } }
      if (cur && (ph === 'swing' || ph === 'fly')) { cur.maxSwing = Math.max(cur.maxSwing, PAUL.swingT); if (cur.contactAt == null && paulBallMesh.visible && paulBallMesh.position.distanceTo(cur.start) > .08) cur.contactAt = +PAUL.swingT.toFixed(2); if (cur.flightAt == null && G.state === 'flight') cur.flightAt = +PAUL.swingT.toFixed(2); }
      if (cur && ph === 'after') { cur.ended = true; delete cur.start; __rec.push(cur); cur = null; }
    }, 20);
  });
  const t0 = Date.now(); let lastSig = '', lastChange = Date.now(), myShots = 0, holesDone = 0, stuck = false, shots = {}, trace = [];
  while (Date.now() - t0 < 900000 && holesDone < 2) {
    const s = await page.evaluate(() => ({ st: G.state, pt: G.pturn, ph: PAUL.phase, sw: +PAUL.swingT.toFixed(2), hole: G.hole, ms: G.strokes, ps: G.pstrokes, club: PAUL.plan ? CLUBS[PAUL.plan.club].name : null }));
    const ep = await page.evaluate(() => G.enc ? G.enc.phase : ''); const sig = [s.st, s.pt, s.ph, s.hole, s.ms, s.ps, ep].join('|'); if (sig !== lastSig) { lastSig = sig; lastChange = Date.now(); trace.push(`${s.st}${s.pt ? '/P' : ''}:${s.ph} h${s.hole + 1} y${s.ms} p${s.ps}`); }
    if (Date.now() - lastChange > 90000) { stuck = true; break; }
    if (s.pt && s.ph === 'swing' && s.sw > 1.2 && s.club && !shots[s.club]) { shots[s.club] = 1; await shot(page, `12_${tag}_paul_${s.club.replace(/\W+/g, '')}_swing`); }
    if (s.st === 'card') { holesDone++; if (holesDone < 2) { await page.evaluate(() => $('cardBtn').click()); await page.waitForFunction(() => G.state === 'aim' && G.hole === 1, null, { timeout: 60000 }).catch(() => {}); } continue; }
    if (s.st === 'dance') { await page.keyboard.press('Space'); }
    if (s.st === 'chase') { await page.evaluate(() => { if (window.__park) return; window.__park = setInterval(() => { const e = G.enc, { cart, player } = __golf; if (e && e.phase === 'hunt') { cart.pos.set(player.pos.x + 1, cart.pos.y, player.pos.z); cart.v = 6; } }, 10); }); }
    if (s.st === 'aim' && !s.pt) { await page.evaluate(() => { const c = CLUBS[G.club], d = d2(G.ball, H.pinV); G.aimYaw = smartAim(); hit(Math.min(1, d / c.carry), 0); }); myShots++; }
    await page.waitForTimeout(120);
  }
  const rec = await page.evaluate(() => __rec);
  const fin = await page.evaluate(() => ({ state: G.state, phase: PAUL.phase, swingT: PAUL.swingT, pturn: G.pturn }));
  console.log(JSON.stringify({ tag, holesDone, myShots, stuck, rec, impact: await page.evaluate(() => PAUL.IMPACT), fin, trace: trace.slice(-12), errors: log.errors, consoleErr: log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)) }));
  await browser.close();
})();
