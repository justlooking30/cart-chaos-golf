// Coastal courses (#184): a tee-view still of every hole on both courses, a contact sheet of them, and an overhead map of each course.
//   node tools/coastal_sheet.js <prefix> [gameRoot] [landscape|portrait|desktop]   ->  docs/shots/coastal-courses/<prefix>-<view>-tee-<course>-<n>.jpg, <prefix>-<view>-sheet-<course>.jpg, <prefix>-map-<course>.png   (portrait = a 390x844 phone)
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const VIEW = process.argv[4] === 'portrait' ? 'portrait' : process.argv[4] === 'desktop' ? 'desktop' : 'landscape', PORT = VIEW === 'portrait', prefix = (process.argv[2] || 'after') + '-' + VIEW, MAPPREFIX = process.argv[2] || 'after', ROOT = path.resolve(process.argv[3] || path.join(__dirname, '..')), OUT = path.resolve(__dirname, '..', 'docs/shots/coastal-courses');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: PORT ? { width: 390, height: 844 } : VIEW === 'desktop' ? { width: 1280, height: 720 } : { width: 800, height: 450 }, deviceScaleFactor: 1 }); const page = await ctx.newPage(); page.setDefaultTimeout(180000);
  await ctx.addInitScript(() => { try { localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} });
  await page.route('**/*', r => /^https?:/.test(r.request().url()) ? r.abort() : r.continue());
  await page.goto('file://' + ROOT + '/index.html'); await page.waitForFunction(() => window.__golf);
  await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim');
  const info = {};
  for (const course of ['parkland', 'coast']) {
    const n = await page.evaluate(c => (c === 'coast' ? COAST_HOLES : HOLES).length, course); info[course] = [];
    for (let h = 0; h < n; h++) {
      info[course].push(await page.evaluate(([c, h]) => {
        G.course = c; G.hole = h; G.len = 'full9'; startHole(); G.state = 'aim'; G.meter.phase = 0; G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); Object.assign(cam, aimCamFor(G.ball, G.aimYaw));
        if (!document.getElementById('stillCss')) { const st = document.createElement('style'); st.id = 'stillCss'; st.textContent = '#hud > :not(#pinMark) { visibility: hidden !important; } #msg, #msgBox { opacity: 0 !important; }'; document.head.appendChild(st); }
        window.__still = 1; const hold = () => { if (window.__still) { Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); setTimeout(hold, 30); } }; hold();
        return { name: H.name, par: H.par, coastal: !!H.coastal, shore: (H.shore || (H.coastal ? 'cliff' : 'none')) + (H.cs < 0 ? ' · sea right' : ''), teeToSea: H.coastal ? Math.round(coastX(0) - 0) : null };
      }, [course, h]));
      await page.waitForTimeout(2200);
      await page.screenshot({ path: path.join(OUT, `${prefix}-tee-${course}-${h + 1}.jpg`), type: 'jpeg', quality: 80 });
      await page.evaluate(() => { window.__still = 0; });
    }
  }
  fs.writeFileSync(path.join(OUT, `${prefix}-holes.json`), JSON.stringify(info, null, 1));
  // overhead maps, drawn from the course data (fairway, green, bunkers, ponds, the sea beyond each hole's coast line)
  const maps = await page.evaluate(() => {
    const out = {};
    for (const [course, list] of [['parkland', HOLES], ['coast', COAST_HOLES]]) {
      const cols = 3, cw = 330, ch = 560, c = document.createElement('canvas'); c.width = cols * cw; c.height = 3 * ch; const g = c.getContext('2d'); g.fillStyle = '#f4f0e2'; g.fillRect(0, 0, c.width, c.height);
      list.forEach((h, i) => {
        const ox = (i % cols) * cw, oy = Math.floor(i / cols) * ch, zmax = Math.max(h.green[1] + 70, 250), s = Math.min((ch - 60) / (zmax + 80), 1), x0 = ox + cw / 2 - 20, cs = h.coastSide === -1 ? -1 : 1; // x0: where x = 0 sits (the sea is to the player's left = screen right, or to the right = screen left)
        const P = (x, z) => [x0 + x * s, oy + 30 + (zmax - z) * s * 0 + (z + 80) * s]; // z runs down the page: tee at the top
        g.save(); g.beginPath(); g.rect(ox + 4, oy + 4, cw - 8, ch - 8); g.clip(); g.fillStyle = '#8fb86a'; g.fillRect(ox, oy, cw, ch);
        if (h.coast) { g.fillStyle = h.shore === 'beach' ? '#e2d3a8' : '#8d8470'; g.beginPath(); h.coast.forEach(([x, z], k) => { const [px, pz] = P(x, z); k ? g.lineTo(px, pz) : g.moveTo(px, pz); }); g.lineTo(cs < 0 ? ox : ox + cw, P(0, h.coast[h.coast.length - 1][1])[1]); g.lineTo(cs < 0 ? ox : ox + cw, P(0, h.coast[0][1])[1]); g.closePath(); g.fill();
          g.fillStyle = '#3a79a8'; g.beginPath(); h.coast.forEach(([x, z], k) => { const [px, pz] = P(x + cs * (h.shore === 'beach' ? 14 : 2), z); k ? g.lineTo(px, pz) : g.moveTo(px, pz); }); g.lineTo(cs < 0 ? ox : ox + cw, P(0, h.coast[h.coast.length - 1][1])[1]); g.lineTo(cs < 0 ? ox : ox + cw, P(0, h.coast[0][1])[1]); g.closePath(); g.fill(); }
        g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#a9d27f'; g.lineWidth = h.fw * 2 * s; g.beginPath(); [[0, 0], ...h.fairway].forEach(([x, z], k) => { const [px, pz] = P(x, z); k ? g.lineTo(px, pz) : g.moveTo(px, pz); }); g.stroke();
        const dot = (x, z, r, col) => { const [px, pz] = P(x, z); g.fillStyle = col; g.beginPath(); g.arc(px, pz, Math.max(2, r * s), 0, 7); g.fill(); };
        for (const [x, z, r] of h.water || []) dot(x, z, r, '#3a79a8'); for (const [x, z, r] of h.bunkers || []) dot(x, z, r, '#eadba8'); dot(h.green[0], h.green[1], h.green[2], '#3f8f3a');
        { const [px, pz] = P(h.pin[0], h.pin[1]); g.fillStyle = '#d02020'; g.fillRect(px - 1, pz - 9, 2, 9); g.fillRect(px, pz - 9, 6, 4); } dot(0, 0, 4, '#222');
        g.restore(); g.fillStyle = '#10261a'; g.font = 'bold 15px sans-serif'; g.fillText(`${i + 1}. ${h.name}  (par ${h.par})`, ox + 10, oy + 22); g.font = '12px sans-serif'; g.fillText(h.coast ? (h.shore ? h.shore : 'cliff') + (cs < 0 ? ', sea on the right' : ', sea on the left') + ', ' + Math.round(coastX_(h, 0)) + ' yd from tee' : 'inland, no sea', ox + 10, oy + 40);
      });
      function coastX_(h, z) { const c = h.coast; if (!c) return 0; if (z <= c[0][1]) return c[0][0]; for (let k = 0; k < c.length - 1; k++) if (z <= c[k + 1][1]) return c[k][0] + (c[k + 1][0] - c[k][0]) * (z - c[k][1]) / (c[k + 1][1] - c[k][1]); return c[c.length - 1][0]; }
      out[course] = c.toDataURL('image/png');
    } return out;
  });
  for (const [c, url] of Object.entries(maps)) fs.writeFileSync(path.join(OUT, `${MAPPREFIX}-map-${c}.png`), Buffer.from(url.split(',')[1], 'base64'));
  // contact sheets: the nine tee views of a course in a 3 x 3 grid
  for (const course of ['parkland', 'coast']) {
    const imgs = info[course].map((_, h) => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(OUT, `${prefix}-tee-${course}-${h + 1}.jpg`)).toString('base64'));
    const p2 = await ctx.newPage(); const cols = PORT ? 6 : 3, tw = PORT ? 200 : 400, th = PORT ? 433 : 225, rows = Math.ceil(imgs.length / cols); await p2.setViewportSize({ width: cols * tw, height: rows * th + 4 });
    await p2.setContent(`<body style="margin:0;background:#10261a;display:grid;grid-template-columns:repeat(${cols},${tw}px);font:bold 14px sans-serif;color:#fff">${imgs.map((u, i) => `<div style="position:relative"><img src="${u}" width="${tw}" height="${th}" style="display:block"><span style="position:absolute;left:6px;top:4px;text-shadow:0 1px 3px #000">${i + 1}. ${info[course][i].name} · ${info[course][i].shore}</span></div>`).join('')}</body>`);
    await p2.waitForTimeout(500); await p2.screenshot({ path: path.join(OUT, `${prefix}-sheet-${course}.jpg`), type: 'jpeg', quality: 85, clip: { x: 0, y: 0, width: cols * tw, height: rows * th } }); await p2.close();
  }
  console.log(JSON.stringify(info, null, 1)); await browser.close();
})();
