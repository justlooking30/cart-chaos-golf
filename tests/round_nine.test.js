/* Round length (#142): Quick / Front 3 / Full 9 on the title screen, remembered; the nine-hole card (375 px phone and desktop, with Paul's column), the HUD counter,
   resume of a nine-hole round, match play over nine ("5 and 4" early finishes), and the Cliffside / Parkland hole lists. Run: node tests/round_nine.test.js */
const { launch, waitState } = require('./lib');
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : ' ' + JSON.stringify(i))); if (!c) fails++; };
(async () => {
  for (const [name, w, h, touch] of [['phone 375x667', 375, 667, true], ['desktop 1280x720', 1280, 720, false]]) {
    const { browser, page, log } = await launch(); await page.setViewportSize({ width: w, height: h });
    await page.evaluate(() => localStorage.clear()); await page.reload(); await page.waitForFunction(() => window.__golf);
    // 1. the selector: default Front 3, Full 9 is remembered across a reload
    ok(await page.evaluate(() => G.len === 'front3' && document.querySelector('.lenBtn.on').dataset.len === 'front3' && curHoles().length === 3), name + ': default round is Front 3 (three holes)');
    await page.evaluate(() => { document.getElementById('tOptions').open = true; document.querySelector('.lenBtn[data-len=full9]').click(); });
    ok(await page.evaluate(() => G.len === 'full9' && localStorage.getItem('ccg-len') === 'full9' && /^Play: (Full 9|\d+ holes) · Cliffside/.test(document.getElementById('startBtn').firstChild.textContent)), name + ': choosing Full 9 saves it and the start button says the length and course');
    ok(await page.evaluate(() => { document.querySelector('.courseBtn[data-course=parkland]').click(); const t = document.getElementById('startBtn').firstChild.textContent; return t === 'Play: Full 9 · Parkland'; }), name + ': on Parkland the button says Play: Full 9 · Parkland');
    // (headless Chromium sometimes drops localStorage on a reload, so the saved value is carried over by an init script: this checks the game READS it at load)
    const kept = await page.evaluate(() => localStorage.getItem('ccg-len')); await page.addInitScript(v => { try { localStorage.setItem('ccg-len', v); } catch (e) {} }, kept);
    await page.reload(); await page.waitForFunction(() => window.__golf);
    ok(await page.evaluate(() => G.len === 'full9' && document.querySelector('.lenBtn.on').dataset.len === 'full9' && /Full 9/.test(document.getElementById('startBtn').firstChild.textContent)), name + ': Full 9 is remembered after a reload and shown on the Play button');
    ok(await page.evaluate(() => { G.course = 'parkland'; return curHoles().length === 9 && HOLES.length === 9 && curHoles().reduce((a, x) => a + x.par, 0) === 35; }), name + ': Parkland full round is nine holes, par 35');
    // 2. start a nine-hole round: HUD counter, then resume from hole 5
    await page.evaluate(() => { document.querySelector('.courseBtn[data-course=parkland]').click(); document.getElementById('startBtn').click(); }); await waitState(page, 'aim');
    ok(await page.evaluate(() => { updateHud(.016); return /^Hole 1 of 9 /.test(document.getElementById('holeTitle').textContent); }), name + ': HUD shows "Hole 1 of 9"');
    await page.evaluate(() => { const G = __golf.G; G.scores = [4, 3, 5, 4]; G.hole = 4; startHole(); }); await waitState(page, 'aim');
    const sv = await page.evaluate(() => JSON.parse(localStorage.getItem('ccg-round'))); ok(sv && sv.len === 'full9' && sv.hole === 4, name + ': the save carries the round length', sv);
    const round = await page.evaluate(() => localStorage.getItem('ccg-round')); await page.addInitScript(r => { try { localStorage.setItem('ccg-round', r); localStorage.setItem('ccg-len', 'front3'); } catch (e) {} }, round); await page.reload(); await page.waitForFunction(() => window.__golf);
    ok(await page.$eval('#resumeBtn', b => !b.hidden && b.textContent === 'Resume round (Hole 5)'), name + ': title offers Resume round (Hole 5)');
    await page.click('#resumeBtn'); await waitState(page, 'aim');
    ok(await page.evaluate(() => G.hole === 4 && G.len === 'full9' && curHoles().length === 9 && H.name === 'Timber Run' === false && G.scores.length === 4), name + ': resumes on hole 5 of a nine-hole round even though the title now says Front 3');
    // 3. the nine-hole card with Paul's column
    await page.evaluate(() => { G.vsPaul = true; G.scores = []; G.pscores = []; G.hole = 0; startHole(); });
    const rows = await page.evaluate(() => { const you = [4, 3, 5, 5, 4, 3, 4, 5, 6], paul = [5, 4, 4, 5, 4, 3, 5, 5, 6]; let t = '';
      for (let i = 0; i < 9; i++) { G.hole = i; G.strokes = you[i]; G.pstrokes = paul[i]; G.holed = true; holeDone(); if (i < 8) document.getElementById('card').classList.add('hidden'); }
      const tb = document.querySelector('#cardBody table.sc'), r = document.getElementById('card').getBoundingClientRect(), p = document.querySelector('#card .panel').getBoundingClientRect(), bt = document.getElementById('cardBtn').getBoundingClientRect();
      return { rows: tb.rows.length, cols: tb.rows[1].cells.length, dense: tb.classList.contains('dense'), title: document.querySelector('#cardBody h2').textContent, panelW: p.width, vw: innerWidth, hscroll: document.querySelector('#card .panel').scrollWidth > document.querySelector('#card .panel').clientWidth + 1, btnVisible: bt.bottom <= innerHeight + 1 && bt.top >= 0, match: document.querySelector('#cardBody .match').textContent, total: tb.rows[tb.rows.length - 1].cells[1].textContent }; });
    ok(rows.rows === 11 && rows.cols === 5 && rows.dense, name + ': the card has a header, nine holes and a total row, with Paul and Won columns', rows);
    ok(!rows.hscroll && rows.panelW <= rows.vw, name + ': the card needs no sideways scrolling', rows);
    ok(rows.btnVisible, name + ': the Play again button stays on screen (sticky)', rows);
    ok(rows.total === '35' && /Round complete|Match over/.test(rows.title), name + ': total par is 35 and the round ends on hole 9', rows);
    await page.screenshot({ path: require('path').join(__dirname, 'shots', 'round-nine-card-' + w + '.png') }).catch(() => {});
    // 4. match play over nine: early finishes
    const M = await page.evaluate(() => { const f = (s, p) => { const r = matchState(s, p, 9); return [r.over, r.final, r.label]; };
      return { five4: f([3, 3, 3, 3, 3], [4, 4, 4, 4, 4]), three2: f([3, 3, 3, 3, 3, 3, 4, 4], [4, 4, 4, 5, 5, 5, 4, 4]), dormie: f([3, 3, 3, 3, 3, 3, 3, 3], [4, 4, 4, 4, 4, 4, 4, 4]), pauls: f([5, 5, 5, 5, 5], [4, 4, 4, 4, 4]), halved: f([4, 4, 4, 4, 4, 4, 4, 4, 4], [4, 4, 4, 4, 4, 4, 4, 4, 4]), none: f([3, 3, 3, 3], [4, 4, 4, 4]) }; });
    ok(M.five4[0] && M.five4[1] === 'You win 5 and 4', name + ': five holes up with four to play is "You win 5 and 4"', M.five4);
    ok(M.pauls[0] && M.pauls[1] === 'Paul wins 5 and 4', name + ': Paul can win 5 and 4', M.pauls);
    ok(M.dormie[0] && /win/.test(M.dormie[1]), name + ': a big lead ends the match early', M.dormie);
    ok(!M.none[0] && /dormie/.test(M.none[2]) === false, name + ': 4 up with 5 to play is not over', M.none);
    ok(M.halved[0] && M.halved[1] === 'Match halved', name + ': nine halved holes is a halved match', M.halved);
    const early = await page.evaluate(() => { G.vsPaul = true; G.scores = []; G.pscores = []; G.hole = 0; G.stakeDone = false; startHole(); let last;
      for (let i = 0; i < 9; i++) { G.hole = i; G.strokes = 3; G.pstrokes = 4; G.holed = true; holeDone(); last = { i, title: document.querySelector('#cardBody h2').textContent, match: document.querySelector('#cardBody .match').textContent, saved: !!localStorage.getItem('ccg-round') }; if (/Match over/.test(last.title)) break; document.getElementById('card').classList.add('hidden'); }
      return last; });
    ok(early.i === 4 && /Match over/.test(early.title) && /You win 5 and 4/.test(early.match) && !early.saved, name + ': winning the first five holes ends a real nine-hole match on the card ("5 and 4")', early);
    // 5. Quick on the selector starts the Warm-Up hole
    await page.evaluate(() => { G.vsPaul = false; backToTitle(); setLen('quick'); localStorage.setItem('ccg-quick-done', '1'); document.getElementById('startBtn').click(); }); await waitState(page, 'aim');
    ok(await page.evaluate(() => G.quick && H.name === 'Warm-Up' && curHoles().length === 1), name + ': Quick on the selector plays the Warm-Up hole');
    ok(!log.errors.length, name + ': no JS errors ' + log.errors.join('|')); await browser.close();
  }
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
