// Coastal courses (#184): from every tee the sea must take a clear share of the frame, on a portrait phone (390x844) and in landscape (16:9).
// The share is measured geometrically, not from pixels: a ray per screen sample from the tee camera is marched over the real ground (heightAt) and the sea level (H.seaY);
// a ray that first meets water counts as sea, unless a tree crown (a sphere) is in the way.
//   node tests/coastal_tee_view.js            prints a table and fails below the thresholds
const { launch } = require('./lib');
const STRONG = +(process.env.STRONG || 0.03);
const MIN = { portrait: +(process.env.MIN_PORTRAIT || 0), landscape: +(process.env.MIN_LANDSCAPE || 0.005) };
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const { browser, page, log } = await launch();
  const rows = await page.evaluate(process_noTrees => {
    const out = [], len = G.len, course = G.course;
    const share = (aspect, nx, ny) => {
      const crowns = process_noTrees ? [] : trees.filter(t => Math.hypot(t.x - G.ball.x, t.z - G.ball.z) < 900).map(t => ({ x: t.x, y: t.y + Math.max(1, t.h * (t.vis || 1) - t.cr * (t.vis || 1) * .8), z: t.z, r: t.cr * (t.vis || 1) * .85 })); // (a cropped tree is drawn smaller: t.vis)
      const c = aimCamFor(G.ball, G.aimYaw), vf = Math.tan(31 * Math.PI / 180), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
      let sea = 0, n = 0;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const u = ((i + .5) / nx * 2 - 1) * vf * aspect, v = (1 - (j + .5) / ny * 2) * vf; // camera-space direction (x right, y up, z forward)
        const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw); // forward and right on the ground (core.js fwdOf: yaw 0 looks toward -z; facing +z, +x is on the left)
        const dxz = cp - v * sp, dy = sp + v * cp; // pitch rotates the forward axis
        let dx = fx * dxz - rx * u, dz = fz * dxz - rz * u; const L = Math.hypot(dx, dy, dz); dx /= L; const dy2 = dy / L; dz /= L;
        let t = 1, res = 0, tHit = 4000;
        for (let k = 0; k < 700 && t < 4000; k++) {
          const x = c.pos.x + dx * t, y = c.pos.y + dy2 * t, z = c.pos.z + dz * t, h = heightAt(x, z), s = Math.max(h, H.seaY);
          if (y <= s) { res = h < H.seaY + .05 ? 1 : 0; tHit = t; break; }
          t += Math.max(1, t * .012);
        }
        if (res) for (const q of crowns) { // a tree crown (a sphere) in front of the water hides it
          const ox = q.x - c.pos.x, oy = q.y - c.pos.y, oz = q.z - c.pos.z, tc = ox * dx + oy * dy2 + oz * dz; if (tc < 1 || tc > tHit) continue;
          const d2 = ox * ox + oy * oy + oz * oz - tc * tc; if (d2 < q.r * q.r) { res = 0; break; } }
        sea += res; n++;
      }
      return sea / n;
    };
    for (const course_ of ['parkland', 'coast']) {
      const n = (course_ === 'coast' ? COAST_HOLES : HOLES).length;
      for (let h = 0; h < n; h++) {
        G.course = course_; G.len = 'full9'; G.hole = h; startHole(); // (startHole aims at the hole's aim point or its first fairway point: that is the picture the player gets)
        out.push({ course: course_, hole: h + 1, name: H.name, side: H.cs < 0 ? 'right' : 'left', portrait: share(390 / 844, 30, 64), landscape: share(16 / 9, 64, 36) });
      }
    }
    G.course = course; G.len = len; return out;
  }, !!process.env.NOTREES);
  for (const r of rows) ok(r.portrait >= MIN.portrait && r.landscape >= MIN.landscape, `${r.course} ${r.hole} ${r.name} (sea ${r.side}): ocean is ${(r.portrait * 100).toFixed(1)}% of the portrait tee view, ${(r.landscape * 100).toFixed(1)}% of landscape (need ${MIN.portrait * 100}% / ${MIN.landscape * 100}%)`);
  for (const course of ['parkland', 'coast']) { const strong = rows.filter(r => r.course === course && r.portrait >= STRONG).map(r => r.hole); ok(strong.length >= 4, `${course}: at least 4 holes show the sea clearly from the tee on a phone held upright (>= ${STRONG * 100}% of the frame): holes ${strong.join(', ')}`); }
  ok(log.errors.length === 0, 'no JS errors ' + log.errors.join('|').slice(0, 300));
  await browser.close(); process.exit(fails ? 1 : 0);
})();
