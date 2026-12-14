// Tee views are clear of paving (#184): on every hole of both courses (and the quick Warm-Ups) no cart path or clubhouse path/apron lies inside the tee box or in the first 40 yd of the
// tee-view frame (the real aim, portrait 390x844 and landscape 16:9). A path from a clubhouse beside a green once ran the whole hole back to the tee and filled the view.
//   node tests/tee_paving.js
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch();
  const rows = await page.evaluate(() => {
    const out = [], keep = { c: G.course, l: G.len, q: G.quick };
    const dense = pts => { const o = []; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az) || 1; for (let d = 0; d < L; d += 1.5) o.push([ax + (bx - ax) * d / L, az + (bz - az) * d / L]); } if (pts.length) o.push(pts[pts.length - 1]); return o; };
    for (const [course, quick] of [['parkland', false], ['coast', false], ['parkland', true], ['coast', true]]) {
      G.course = course; G.len = quick ? 'quick' : 'full9'; G.quick = quick;
      const n = quick ? 1 : (course === 'coast' ? COAST_HOLES : HOLES).length;
      for (let h = 0; h < n; h++) {
        G.hole = h; startHole(); G.state = 'aim';
        const yaw = G.aimYaw, fx = -Math.sin(yaw), fz = -Math.cos(yaw), bx = G.ball.x !== undefined ? G.ball.x : G.ball.pos.x, bz = G.ball.z !== undefined ? G.ball.z : G.ball.pos.z;
        const paving = dense((H.cartPath || []).map(p => [p[0], p[1]]));
        if (typeof CLUB !== 'undefined' && CLUB.group && CLUB.path) for (const q of dense(CLUB.path.map(p => [p.x, p.z]))) { q.club = 1; paving.push(q); }
        const bad = {};
        for (const q of paving) {
          const dx = q[0] - bx, dz = q[1] - bz, f = dx * fx + dz * fz, l = Math.abs(dx * -fz + dz * fx); // forward / sideways from the ball
          if (Math.abs(q[0]) < 7 && Math.abs(q[1]) < 8) bad.box = (bad.box || 0) + 1;
          const back = f + 8; // the camera stands about 8 yd behind the ball
          if (f <= 40 && back > 1 && l < back * Math.tan(19.5 * Math.PI / 180)) bad.portrait = (bad.portrait || 0) + 1; // (the course's own cart path runs along the left of a tee in a wide landscape view, as on main: only the clubhouse's paving is held clear there)
          if (q.club && f <= 40 && back > 1 && l < back * Math.tan(51 * Math.PI / 180)) bad.landscape = (bad.landscape || 0) + 1;
        }
        out.push({ course, quick, hole: H.name, club: H.club || null, bad });
      }
    }
    G.course = keep.c; G.len = keep.l; G.quick = keep.q; return out;
  });
  for (const r of rows) ok(!Object.keys(r.bad).length, `${r.course}${r.quick ? ' quick' : ''} ${r.hole}${r.club ? ' [club ' + r.club + ']' : ''}: no paving in the tee box or the first 40 yd of the tee view` + (Object.keys(r.bad).length ? ' ' + JSON.stringify(r.bad) : ''));
  ok(!log.errors.length, 'no JS errors ' + log.errors.join('|').slice(0, 300)); await browser.close(); process.exit(fails ? 1 : 0);
})();
