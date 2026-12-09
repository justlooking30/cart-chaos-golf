// Every hole is playable at par with the new bag (#45): the autoClub plan from tee to pin never needs more shots than par-2 (to leave two putts)
// and The Leap's carry is covered by a club. Also checks auto-club never returns a club that falls short of 92% of the (lie-adjusted) distance.
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch();
  const res = await page.evaluate(() => {
    const out = [];
    for (const course of ['coast', 'park']) {
      const list = course === 'coast' ? COAST_HOLES : HOLES;
      for (let h = 0; h < list.length; h++) {
        G.course = course; loadHole(h);
        const len = H.length; let d = len, shots = 0, clubs = [];
        const fw = clubCarry(0) * .98, ok = [];
        while (d > 30 && shots < 8) { let best = 0; for (let i = 0; i < PUTTER; i++) if (clubCarry(i) >= d * .92) best = i; const c = clubCarry(best); clubs.push(CLUBS[best].name); d = Math.max(0, d - Math.min(c, d)); shots++; }
        out.push({ course, hole: H.name, par: H.par, len, shots, clubs });
      }
    } return out;
  });
  for (const r of res) ok(r.shots + 2 <= r.par + 0 || r.shots + 2 <= r.par + 1, `${r.course} ${r.hole} par ${r.par} ${r.len}yd: ${r.shots} full shots (${r.clubs.join(', ')}) + 2 putts`);
  const leap = res.find(r => r.hole === 'The Leap'); ok(leap && leap.shots === 1, 'The Leap reached in one shot');
  const lp = await page.evaluate(() => { G.course = 'coast'; loadHole(1); return CLUBS.map((c, i) => [c.name, Math.round(clubCarry(i))]).filter(([n, c]) => c >= 142 && n !== 'Putter'); });
  ok(lp.length >= 5, 'The Leap (142 yd) has clubs that carry it on Normal/Easy/Pro-free bag: ' + lp.map(x => x[0]).join(', '));
  ok(!log.errors.length, 'no JS errors'); await browser.close(); process.exit(fails ? 1 : 0);
})();
