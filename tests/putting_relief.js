// Putts and gimme, water relief, yardage markers, one club-advice chip (js/putting.js).   node tests/putting_relief.js
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch();
  const setup = () => page.evaluate(() => { window.__noEnc = true; });
  // --- putts counted per hole; gimme per level ---
  const P = await page.evaluate(() => {
    const out = {}; const real = { se: startEncounter, as: afterShot }; window.startEncounter = () => {}; window.afterShot = () => {}; // no Daisy hand-offs in these checks
    const reset = (diff, fam) => { setDiff(diff); ADULT.on = !fam; FAMILY.on = !!fam; G.len = 'full18'; G.scores = []; G.vsPaul = false; G.online = false; G.range = false; G.pturn = false; G.hole = 0; startHole(); };
    const putt = d => { // a rested ball d yards from the pin on the green, putted through the real ballStop
      const a = H.pin[0] - 0, x = H.pin[0] + d, z = H.pin[1]; G.ball.set(x, heightAt(x, z) + BALL_R, z); G.state = 'aim'; G.meter.phase = 0; G.club = PUTTER; G.holed = false;
      G.sim = { putt: true, result: '', vel: new V3(), spin: 0 }; G.shotFrom.copy(G.ball); const s0 = G.strokes; ballStop('rest'); return { strokes: G.strokes - s0, holed: G.holed, putts: G.putts, gimme: G.gimmeNow };
    };
    // count real putts via hit()
    reset('normal', false); G.ball.set(H.pin[0] + 6, heightAt(H.pin[0] + 6, H.pin[1]) + BALL_R, H.pin[1]); G.club = PUTTER; G.state = 'aim'; G.meter.phase = 0; hit(.4, 0); out.afterHit = { putts: G.putts, strokes: G.strokes };
    for (const [name, diff, fam, tog] of [['easy', 'easy', false, false], ['family', 'normal', true, false], ['normalOff', 'normal', false, false], ['normalOn', 'normal', false, true], ['proOn', 'pro', false, true], ['proOff', 'pro', false, false]]) {
      reset(diff, fam); PUT.gimme = tog; G.strokes = 2; G.putts = 0; const a = putt(.5), b = (G.holed = false, G.ballHidden = false, putt(1.2));
      out[name] = { inside: a, outside: b, mode: gimmeMode() };
    }
    PUT.gimme = false;
    // not in Vs Paul
    reset('easy', false); G.vsPaul = true; out.vsPaul = putt(.5); G.vsPaul = false;
    window.startEncounter = real.se; window.afterShot = real.as; return out;
  });
  ok(P.afterHit.putts === 1 && P.afterHit.strokes === 1, `a putt with the putter counts one putt and one stroke (${JSON.stringify(P.afterHit)})`);
  for (const k of ['easy', 'family', 'normalOn', 'proOn']) ok(P[k].inside.holed && P[k].inside.strokes === 1 && P[k].inside.gimme && P[k].inside.putts === 1, `${k}: a putt inside 2 ft is given, one stroke (${JSON.stringify(P[k].inside)})`);
  for (const k of ['normalOff', 'proOff']) ok(!P[k].inside.holed && P[k].inside.strokes === 0, `${k}: gimme off by default on Normal / Pro`);
  for (const k of ['easy', 'family', 'normalOn']) ok(!P[k].outside.holed, `${k}: a 3.6 ft putt is not given`);
  ok(!P.vsPaul.holed, 'no gimme in Vs Paul (Paul putts out)');
  ok(P.easy.mode === 'auto' && P.family.mode === 'family' && P.normalOn.mode === 'on' && P.normalOff.mode === 'off', 'gimmeMode names each level');

  // --- scorecard: putts column, hidden in Family; gimme marked; Stats ---
  const C = await page.evaluate(() => {
    const out = {}; window.startEncounter = () => {}; window.afterShot = () => {};
    for (const fam of [false, true]) {
      setDiff('easy'); FAMILY.on = fam; ADULT.on = !fam; G.len = 'full18'; G.scores = []; G.vsPaul = false; G.hole = 0; G.quick = false; startHole();
      G.putts = 2; G.gimmeNow = true; G.strokes = 4; G.holed = true; G.pickUp = false; holeDone();
      const t = document.querySelector('#cardBody table.sc'); out[fam ? 'fam' : 'cls'] = { head: [...t.rows[0].cells].map(c => c.textContent), row: [...t.rows[1].cells].map(c => c.textContent), legend: !!document.querySelector('#cardBody .puttLegend') };
    }
    FAMILY.on = false; ADULT.on = true; progReload(); PROG.stats.putts = 20; PROG.stats.puttHoles = 10; PROG.stats.gimmes = 3; PROG.stats.onePutts = 4;
    const pane = progStatsPane(); out.stats = pane.textContent; return out;
  });
  ok(C.cls.head.includes('Putts') && C.cls.row[3].startsWith('2') && /g/.test(C.cls.row[3]) && C.cls.legend, `Classic card has a Putts column with the gimme marked (${JSON.stringify(C.cls.row)})`);
  ok(!C.fam.head.includes('Putts') && C.fam.row.length === 3, 'Family card has no putts column');
  ok(/Putts per hole2\.00/.test(C.stats) && /Gimmes3/.test(C.stats) && /One-putts4 of 10/.test(C.stats), 'Stats show putts per hole, one-putts and gimmes');

  // --- putts subtotals: Out holes 1-9, In holes 10-18, Total all; Front 9 / Back 9 one total ---
  const T = await page.evaluate(() => {
    window.startEncounter = () => {}; window.afterShot = () => {}; const out = {};
    const card = () => { const o = {}; for (const tr of document.querySelectorAll('#cardBody table.sc tr')) { const c = [...tr.cells].map(x => x.textContent.trim()); if (['Out', 'In', 'Total'].includes(c[0])) o[c[0]] = c[3]; } return o; };
    const finish = (len, from, to, per) => { G.len = len; G.vsPaul = false; FAMILY.on = false; ADULT.on = true; setDiff('normal'); G.scores = []; G.holePutts = []; G.holeGimme = []; G.hole = from; startHole(); G.scores = []; for (let i = 0; i < to; i++) { G.scores[i] = 4; G.holePutts[i] = per(i); } G.hole = to; G.putts = per(to); G.gimmeNow = false; G.strokes = 4; G.holed = true; G.pickUp = false; holeDone(); return card(); };
    out.after9 = finish('full18', 0, 8, () => 2);  // 9 holes of 2 putts
    out.full = finish('full18', 0, 17, i => i < 9 ? 2 : 3); // 18 holes: 18 + 27
    out.front = finish('front9', 0, 8, () => 2); out.back = finish('back9', 0, 8, () => 3);
    return out;
  });
  ok(T.after9.Out === '18' && T.after9.In === '–' && T.after9.Total === '18', `Full 18 after nine holes: Out 18, In –, Total 18 (${JSON.stringify(T.after9)})`);
  ok(T.full.Out === '18' && T.full.In === '27' && T.full.Total === '45', `Full 18: Out 18, In 27, Total 45 (${JSON.stringify(T.full)})`);
  ok(T.front.Total === '18' && !('Out' in T.front), `Front 9: one total, 18 (${JSON.stringify(T.front)})`);
  ok(T.back.Total === '27' && !('In' in T.back), `Back 9: one total, 27 (${JSON.stringify(T.back)})`);

  // --- water relief ---
  const W = await page.evaluate(() => {
    const out = [], noop = () => {}; window.startEncounter = noop; window.afterShot = noop;
    for (let h = 0; h < 18; h++) {
      G.len = 'full18'; const course = 'h'; setDiff('normal'); FAMILY.on = false; ADULT.on = true; G.vsPaul = false; G.online = false; G.hole = h; G.scores = []; startHole();
      for (const w of H.water) {
        const [wx, wz, wr] = w; for (const a of [0, 1.6, 3.2, 4.8]) {
          const ex = wx + Math.cos(a) * wr * .5, ez = wz + Math.sin(a) * wr * .5; if (surfAt(ex, ez) !== 'water') continue;
          const fx = ex - Math.cos(a) * 60 + 0, fz = ez - 70; if (surfAt(fx, fz) === 'water' || surfAt(fx, fz) === 'ob') continue;
          G.shotFrom.set(fx, heightAt(fx, fz), fz); G.ball.set(ex, heightAt(ex, ez) + BALL_R, ez); G.strokes = 1; G.state = 'flight'; G.sim = { putt: false, result: '', tree: false }; G.holed = false;
          ballStop('water'); G.state = 'aim'; G.sim = null; const p = { x: G.ball.x, z: G.ball.z }, o = RELIEF.opts; const chk = q => q && { s: surfAt(q.x, q.z), solid: solidClear(q.x, q.z, false), trunk: trees.some(t => Math.hypot(q.x - t.x, q.z - t.z) < t.tr + 1) };
          out.push({ hole: course + h, strokes: G.strokes, pending: RELIEF.pending, ball: p, splash: chk(o.splash), line: chk(o.line), replay: o.replay && { x: o.replay.x }, splashD: Math.hypot(o.splash.x - ex, o.splash.z - ez), onSplash: Math.hypot(p.x - o.splash.x, p.z - o.splash.z) < .01 });
        }
      }
    }
    return out;
  });
  ok(W.length >= 4, `${W.length} splashes tried on ${new Set(W.map(w => w.hole)).size} holes`);
  const dry = q => !q || (q.s !== 'water' && q.s !== 'ob' && q.s !== 'green' && q.s !== 'tee' && q.solid >= 0 && !q.trunk);
  ok(W.every(w => w.strokes === 2 && w.pending && w.onSplash), 'each splash costs +1 and defaults to the drop near the splash');
  ok(W.every(w => dry(w.splash) && dry(w.line)), 'splash and line drops are dry, in bounds, not on a green or tee, clear of trunks');
  ok(W.every(w => w.splashD < 40), `splash drops are near the splash (worst ${Math.max(...W.map(w => w.splashD)).toFixed(1)} yd)`);
  // choices via the panel
  const R = await page.evaluate(() => {
    const out = {}; setDiff('normal'); FAMILY.on = false; ADULT.on = true; G.scores = []; G.vsPaul = false; G.len = 'full18'; outer: for (let h = 0; h < 18; h++) { G.hole = h; startHole(); if (H.water.length) break outer; } window.startEncounter = () => {}; window.afterShot = () => {};
    const w = H.water[0]; const ex = w[0], ez = w[1], fx = ex, fz = ez - 80; G.shotFrom.set(fx, heightAt(fx, fz), fz); G.ball.set(ex, heightAt(ex, ez) + BALL_R, ez); G.strokes = 1; G.state = 'flight'; G.sim = { putt: false, tree: false };
    ballStop('water'); G.sim = null; enterAim(); reliefRender(); const bar = document.getElementById('reliefBar');
    out.shown = !bar.classList.contains('hidden'); out.main = bar.querySelector('.rMain') && bar.querySelector('.rMain').textContent; out.hasOther = !!bar.querySelector('.rOther'); out.opts = !!(RELIEF.opts.line || RELIEF.opts.replay);
    bar.querySelector('.rOther') && bar.querySelector('.rOther').click(); out.alts = [...bar.querySelectorAll('.rAlt')].map(b => b.textContent);
    if (RELIEF.opts.replay) { reliefPick('replay'); out.replay = { d: Math.hypot(G.ball.x - fx, G.ball.z - fz), strokes: G.strokes, kind: RELIEF.kind }; }
    // Family: only one choice
    FAMILY.on = true; RELIEF.open = false; RELIEF.kind = 'splash'; reliefEl.dataset.k = ''; reliefRender(); out.famBtns = bar.querySelectorAll('button').length; FAMILY.on = false;
    // Vs Paul keeps the automatic drop
    G.vsPaul = true; G.ball.set(ex, heightAt(ex, ez) + BALL_R, ez); G.shotFrom.set(fx, heightAt(fx, fz), fz); RELIEF.pending = false; dropFromWater(); out.paulPending = RELIEF.pending; G.vsPaul = false;
    reliefClear(); out.cleared = document.getElementById('reliefBar').classList.contains('hidden'); return out;
  });
  ok(R.shown && /Drop near the splash/.test(R.main) && R.opts, `relief panel shows the highlighted default (${R.main})`);
  ok(R.hasOther && R.alts.some(a => /Back on the line/.test(a)) || R.alts.some(a => /Replay from last spot/.test(a)), `Other options lists ${JSON.stringify(R.alts)}`);
  ok(!R.replay || (R.replay.d < 4 && R.replay.strokes === 2), 'Replay from last spot puts the ball back at (or just clear of a trunk at) the shot origin, +1 only');
  ok(R.famBtns === 1, `Family has one choice (${R.famBtns} button)`);
  ok(R.paulPending === false && R.cleared, 'Vs Paul keeps the automatic drop (no choices)');

  // --- yardage markers ---
  const K = await page.evaluate(() => {
    const out = [];
    for (let h = 0; h < 18; h++) {
      G.len = 'full18'; const course = 'h'; G.hole = h; G.scores = []; startHole();
      const grp = holeGroup.children.find(c => c.name === 'yardMarkers');
      out.push({ hole: course + h, len: H.length, markers: (H.markers || []).map(m => ({ yd: m.yd, s: surfAt(m.x, m.z), d: Math.hypot(m.x - H.green[0], m.z - H.green[1]), clear: solidClear(m.x, m.z, true), tree: trees.some(t => Math.hypot(m.x - t.x, m.z - t.z) < t.tr + 1) })), built: grp ? grp.children.length : 0 });
    }
    return out;
  });
  const allM = K.flatMap(k => k.markers);
  ok(allM.length >= 18 && K.length === 18, `${allM.length} markers across ${K.length} holes`);
  ok(allM.every(m => m.s === 'fairway' && m.clear > 0 && !m.tree), 'every marker is on the fairway, clear of trees and structures');
  ok(allM.every(m => Math.abs(m.d - m.yd) <= 1.3), `markers are within 1.3 yd of their number (worst ${Math.max(...allM.map(m => Math.abs(m.d - m.yd))).toFixed(2)})`);
  ok(K.every(k => k.built === k.markers.length) && K.some(k => k.markers.some(m => m.yd === 100)) && K.some(k => k.markers.some(m => m.yd === 150)) && K.some(k => k.markers.some(m => m.yd === 200)), 'meshes built for each marker; 100, 150 and 200 all appear somewhere');

  // --- one club advice ---
  const A = await page.evaluate(() => { G.len = 'full18'; G.hole = 1; G.scores = []; startHole(); G.state = 'aim'; G.meter.phase = 0; updateHud(0); const chip = document.getElementById('clubChip'); bagToggle(true); bagUpdate(); return { chip: chip.textContent, hidden: chip.classList.contains('hidden'), bag: document.getElementById('bagPanel').textContent, rec: CLUBS[autoClub()].name }; });
  ok(/Advice:/.test(A.chip) && A.chip.includes(A.rec), `club chip shows the advice (${A.chip})`);
  ok(!/Suggested/.test(A.bag) && /Plays like/.test(A.bag), 'the Bag has no second suggestion and keeps its carry table');

  ok(!log.errors.length, 'no page errors' + (log.errors.length ? ': ' + log.errors[0].slice(0, 200) : ''));
  await browser.close(); console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
})();
