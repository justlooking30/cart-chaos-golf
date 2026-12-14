// Coastal courses (#184): on every hole of both courses the tee, the fairway and the green stand clear above the sea (a dry margin, so the ocean never washes over a playing surface), and no tree
// has its base in the water. (The Lily Pad island green once sat below the new sea level and rendered as a pale shoal.)
//   node tests/coastal_dry_land.js
const { launch } = require('./lib');
const MARGIN = +(process.env.DRY_MARGIN || 1.2);
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch();
  const rows = await page.evaluate(() => {
    const out = [], keep = { c: G.course, l: G.len, q: G.quick };
    const sets = [['parkland', false], ['coast', false], ['parkland', true], ['coast', true]];
    for (const [course, quick] of sets) {
      G.course = course; G.len = quick ? 'quick' : 'full9'; G.quick = quick;
      const n = quick ? 1 : (course === 'coast' ? COAST_HOLES : HOLES).length;
      for (let h = 0; h < n; h++) {
        loadHole(h); const sea = H.coastal ? H.seaY : -1e9; let lowTee = 1e9, lowFw = 1e9, lowGreen = 1e9, wetFw = 0;
        for (let x = -6; x <= 6; x += 2) for (let z = -7; z <= 7; z += 2) lowTee = Math.min(lowTee, heightAt(x, z));
        // (an inlet that crosses the line of play is water on purpose: only ground drawn as land must stand above the sea)
        const inPond = (x, z) => H.water.some(([px, pz, pr]) => Math.hypot(x - px, z - pz) < pr * 1.35 + 6); // (a pond's own hollow is a hazard of the hole, not the sea)
        const P = [[0, 0], ...H.fairway]; for (let k = 0; k < P.length - 1; k++) { const [ax, az] = P[k], [bx, bz] = P[k + 1], L = Math.hypot(bx - ax, bz - az); for (let d = 0; d <= L; d += 4) for (const o of [-.8, 0, .8]) { const x = ax + (bx - ax) * d / L + o * H.fw, z = az + (bz - az) * d / L; if (inPond(x, z) || surfAt(x, z) === 'water') continue; lowFw = Math.min(lowFw, heightAt(x, z));  } }
        const [gx, gz, gr] = H.green; for (let a = 0; a < 16; a++) for (const f of [0, .5, .9]) { const x = gx + Math.cos(a * .39) * gr * f, z = gz + Math.sin(a * .39) * gr * f; if (!inPond(x, z) && surfAt(x, z) !== 'water') lowGreen = Math.min(lowGreen, heightAt(x, z)); }
        const wetTrees = trees.filter(t => t.y < sea + .6).length;
        out.push({ course, quick, hole: H.name, sea, tee: lowTee - sea, fw: lowFw - sea, green: lowGreen - sea, wetFw, wetTrees, coastal: !!H.coastal });
      }
    }
    G.course = keep.c; G.len = keep.l; G.quick = keep.q; return out;
  });
  const m = v => v > 1e8 ? 'n/a' : v.toFixed(1);
  for (const r of rows) { const d = x => x > 1e8 || x >= MARGIN; ok(r.coastal && d(r.tee) && d(r.fw) && d(r.green) && r.wetFw === 0 && r.wetTrees === 0, `${r.course}${r.quick ? ' quick' : ''} ${r.hole}: above the sea by tee ${m(r.tee)}, fairway ${m(r.fw)}, green ${m(r.green)} yd (need ${MARGIN}); ${r.wetFw} wet fairway samples, ${r.wetTrees} trees in the water`); }
  ok(!log.errors.length, 'no JS errors ' + log.errors.join('|').slice(0, 300)); await browser.close(); process.exit(fails ? 1 : 0);
})();
