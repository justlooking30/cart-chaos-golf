/* The hole card's Next hole / Play again button never covers the table, the match line or the verdict (#142 follow-up): on 844x390 landscape, 375x667 at Extra large text and
   desktop, with a nine-hole match vs Paul. The scroll area ends above the button; scrolled to the bottom, the last content is visible. Run: node tests/card_button.test.js */
const { launch } = require('./lib');
let fails = 0; const ok = (c, m, i) => { console.log((c ? 'PASS ' : 'FAIL ') + m + (c || i === undefined ? '' : ' ' + JSON.stringify(i))); if (!c) fails++; };
(async () => {
  for (const [name, w, h, ts, touch] of [['844x390 landscape', 844, 390, 'normal', true], ['375x667 XL', 375, 667, 'xl', true], ['1280x720', 1280, 720, 'normal', false]]) {
    const { browser, page, log } = await launch(); await page.setViewportSize({ width: w, height: h });
    await page.evaluate(([ts, touch]) => { setTextSize(ts); if (touch) document.body.classList.add('touch'); document.getElementById('title').classList.add('hidden'); G.course = 'parkland'; G.len = 'full9'; G.vsPaul = true; G.scores = []; G.pscores = []; G.hole = 0; startHole();
      const you = [4, 3, 5, 5, 4, 3, 4, 5, 6], paul = [5, 4, 4, 5, 4, 3, 5, 5, 6]; for (let i = 0; i < 9; i++) { G.hole = i; G.strokes = you[i]; G.pstrokes = paul[i]; G.holed = true; holeDone(); if (i < 8) document.getElementById('card').classList.add('hidden'); } }, [ts, touch]);
    const r = await page.evaluate(() => { const sc = document.querySelector('#card .cardScroll'), b = document.getElementById('cardBtn'), a = sc.getBoundingClientRect(), c = b.getBoundingClientRect(); const before = sc.scrollTop; sc.scrollTop = sc.scrollHeight;
      const last = [...sc.querySelectorAll('p')].pop().getBoundingClientRect(), a2 = sc.getBoundingClientRect();
      return { overlap: a.bottom > c.top + 1, btnOnScreen: c.top >= 0 && c.bottom <= innerHeight + 1, scrollable: sc.scrollHeight > sc.clientHeight + 1, lastVisible: last.bottom <= a2.bottom + 1 && last.top >= a2.top - 1, tableTopVisible: sc.querySelector('table').getBoundingClientRect().top >= 0 }; });
    ok(!r.overlap, name + ': the scroll area ends above the button (nothing hidden under it)', r);
    ok(r.btnOnScreen, name + ': the button is on screen without scrolling the page', r);
    ok(r.lastVisible, name + ': scrolled to the end, the last line (verdict / stake) is fully visible', r);
    ok(!log.errors.length, name + ': no JS errors'); await browser.close();
  }
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
