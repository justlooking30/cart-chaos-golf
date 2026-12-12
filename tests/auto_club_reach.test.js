// #178: the auto-picked club reaches the pin (carry on the lie + wind along the line + the drop to a low green >= distance) on every par 3 and every approach of both courses, at every level.
// Club distances are untouched. Run: node tests/auto_club_reach.test.js
const { chromium } = require('playwright');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const p = await b.newPage({ viewport: { width: 390, height: 844 } }); p.setDefaultTimeout(240000);
  await p.route(/^https?:/, r => r.abort()); await p.goto('file://' + require('path').resolve(__dirname, '..') + '/index.html');
  await p.waitForFunction(() => window.__golf && __golf.G.state === 'title' && typeof LOAD !== 'undefined' && LOAD.finished, null, { timeout: 240000 });
  const res = await p.evaluate(() => {
    const G = __golf.G, out = { par3: [], bad: [], n: 0, lily: [], carries: CLUBS.map(c => c.carry).join() };
    for (const diff of ['easy', 'normal', 'pro']) for (const course of ['coast', 'parkland']) for (const quick of [false, true]) {
      G.diff = diff; G.course = course; G.quick = quick; G.range = false; G.len = 'full9';
      for (let h = 0; h < (quick ? 1 : 9); h++) {
        G.hole = h; loadHole(h); const pts = [[0, 0]];
        for (const dd of [60, 90, 110, 130, 150, 170, 190, 210]) { const L = Math.hypot(H.pin[0], H.pin[1]) || 1; if (L > dd + 10) pts.push([H.pin[0] - H.pin[0] / L * dd, H.pin[1] - H.pin[1] / L * dd]); }
        pts.forEach(([x, z], i) => {
          G.ball.set(x, heightAt(x, z) + BALL_R, z); const c = autoClub(); if (c === PUTTER) return; out.n++;
          const d = d2(G.ball, H.pinV), lie = SURF[surfAt(x, z)] ? SURF[surfAt(x, z)].lie || 1 : 1, yw = yawTo(H.pin[0] - x, H.pin[1] - z);
          const reach = clubCarry(c) * lie + windDrift(c, clubCarry(c) * lie, yw).along, need = Math.max(20, d - dropK()) * (typeof rollAllow === 'function' ? rollAllow(c) : 1);
          const wf = waterAhead(G.ball, H.pin[0], H.pin[1], d + 20);
          const nowhere = c === 0; // nothing reaches: the longest club
          const tag = `${diff}/${course}${quick ? '/quick' : ''} ${H.name} ${Math.round(d)}y ${CLUBS[c].name}`;
          if (!nowhere && reach < (wf ? Math.max(d - 3, wf + 4) : need) - .01) out.bad.push(tag + ` carries ${Math.round(reach)}`);
          if (i === 0 && H.par === 3) out.par3.push(tag + ` carries ${Math.round(reach)}`);
          if (H.name === 'Lily Pad' && i === 0) out.lily.push(diff + ':' + CLUBS[c].name);
        });
      }
    } return out; });
  console.log(res.par3.join('\n'));
  ok(res.carries === '225,205,190,175,165,155,145,135,120,105,85,40', 'club distances are unchanged');
  ok(res.n > 400, `checked ${res.n} shots (par 3 tees and approaches, both courses, three levels)`);
  ok(res.par3.length >= 24, `checked ${res.par3.length} par-3 tee shots`);
  ok(res.bad.length === 0, `the auto club reaches the pin on every par 3 and approach (${res.bad.length} short: ${res.bad.slice(0, 3).join(' | ')})`);
  ok(res.lily.length === 3 && res.lily.every(x => !/:9 Iron|Wedge/.test(x)), `Lily Pad (152 y) is no longer a 9 iron or less (${res.lily.join(', ')})`);
  await b.close(); console.log(fails ? `FAILED ${fails}` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
