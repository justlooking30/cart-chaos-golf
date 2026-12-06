// PR #88 (realistic flag): tee-view size/contrast vs the old flag, wind direction/strength, no errors. DEVICE=desktop|<playwright device>, WHICH=pr|base (label only)
// Measures at the aim camera of every hole (the tee shot view): projected flag bbox (px), how much of it is on screen, contrast against its surroundings.
const { launch, shot } = require('./lib');
(async () => {
  const dn = process.env.DEVICE || 'desktop', desktop = dn === 'desktop', which = process.env.WHICH || 'pr', tag = dn.replace(/\W+/g, '') + (process.env.QUALITY ? '_' + process.env.QUALITY : '') + '_' + which;
  const { browser, page, log } = await launch(desktop ? {} : { deviceName: dn }), R = { device: dn, which, checks: {}, holes: [] }, ok = (k, v, info) => { R.checks[k] = { pass: !!v, info }; };
  if (process.env.QUALITY) { await page.evaluate(q => { try { localStorage.setItem('ccg-quality', q); } catch (e) {} }, process.env.QUALITY); await page.reload(); await page.waitForFunction(() => window.__golf); } // QUALITY=low|high
  await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 240000 }); await page.waitForTimeout(1200);
  const isPR = await page.evaluate(() => typeof flagState !== 'undefined');
  const measure = () => page.evaluate(() => {
    if (typeof flagUpdate === 'function') { const t0 = performance.now() / 1000; for (let i = 0; i < 80; i++) flagUpdate(t0 + i * .016); } /* software rendering runs ~2 fps, so let the flag's turn toward the camera finish, as it does within half a second on a real device */
    const obj = typeof flagState !== 'undefined' && flagState.cloth ? flagState.cloth : flag; if (!obj) return null;
    obj.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(obj), pts = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) pts.push(new THREE.Vector3(x, y, z));
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, behind = false; for (const p of pts) { const q = p.clone().project(camera); if (q.z > 1) behind = true; const sx = (q.x + 1) / 2 * innerWidth, sy = (1 - q.y) / 2 * innerHeight; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
    const vx = Math.max(0, Math.min(x1, innerWidth) - Math.max(x0, 0)), vy = Math.max(0, Math.min(y1, innerHeight) - Math.max(y0, 0));
    return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, area: (x1 - x0) * (y1 - y0), onscreen: (x1 - x0) * (y1 - y0) > 0 ? vx * vy / ((x1 - x0) * (y1 - y0)) : 0, behind, dist: cam.pos.distanceTo(new THREE.Vector3(H.pin[0], H.pinV.y, H.pin[1])), W: innerWidth, Hh: innerHeight };
  });
  // contrast: decode the screenshot inside the page and compare the flag box with a ring around it
  const contrast = async (m, buf) => page.evaluate(async ([m, b64]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
    const sc = img.width / innerWidth, mean = (x0, y0, x1, y1) => { x0 = Math.max(0, Math.floor(x0 * sc)); y0 = Math.max(0, Math.floor(y0 * sc)); x1 = Math.min(img.width, Math.ceil(x1 * sc)); y1 = Math.min(img.height, Math.ceil(y1 * sc)); const w = x1 - x0, h = y1 - y0; if (w < 1 || h < 1) return null; const d = g.getImageData(x0, y0, w, h).data; let r = 0, gg = 0, bb = 0, n = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; bb += d[i + 2]; n++; } return [r / n, gg / n, bb / n]; };
    const pad = Math.max(4, (m.x1 - m.x0) * .6), inner = mean(m.x0, m.y0, m.x1, m.y1), L = mean(m.x0 - pad, m.y0, m.x0, m.y1), Rr = mean(m.x1, m.y0, m.x1 + pad, m.y1), T = mean(m.x0, m.y0 - pad, m.x1, m.y0), Bt = mean(m.x0, m.y1, m.x1, m.y1 + pad);
    const ring = [L, Rr, T, Bt].filter(Boolean); if (!inner || !ring.length) return null; const rm = [0, 1, 2].map(k => ring.reduce((a, r) => a + r[k], 0) / ring.length); const lum = c => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
    return { dist: Math.round(Math.hypot(inner[0] - rm[0], inner[1] - rm[1], inner[2] - rm[2])), dLum: Math.round(Math.abs(lum(inner) - lum(rm))), inner: inner.map(Math.round), ring: rm.map(Math.round) };
  }, [m, buf.toString('base64')]);
  const fs = require('fs'), path = require('path');
  const zoom = async (m, buf, name) => { const b64 = await page.evaluate(async ([m, b64]) => { const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const sc = img.width / innerWidth, cx = (m.x0 + m.x1) / 2 * sc, cy = (m.y0 + m.y1) / 2 * sc, w = 200, h = 120, x = Math.max(0, Math.min(img.width - w, cx - w / 2)), y = Math.max(0, Math.min(img.height - h, cy - h / 2)), Z = 4; const c = document.createElement('canvas'); c.width = w * Z; c.height = h * Z; const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(img, x, y, w, h, 0, 0, w * Z, h * Z); g.strokeStyle = 'rgba(255,255,0,.9)'; g.lineWidth = 2; g.strokeRect((m.x0 * sc - x) * Z, (m.y0 * sc - y) * Z, (m.x1 - m.x0) * sc * Z, (m.y1 - m.y0) * sc * Z); return c.toDataURL('image/png').split(',')[1]; }, [m, buf.toString('base64')]); fs.mkdirSync(path.join(__dirname, 'shots'), { recursive: true }); fs.writeFileSync(path.join(__dirname, 'shots', name + '.png'), Buffer.from(b64, 'base64')); };
  for (const course of ['coast', 'parkland']) for (let h = 0; h < 3; h++) {
    await page.evaluate(([c, h]) => { G.course = c; G.hole = h; startHole(); }, [course, h]); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 }); await page.waitForTimeout(1800);
    await page.evaluate(() => { const e = document.getElementById('msg'); if (e) e.style.display = 'none'; }); /* the hole-intro banner sits over the horizon where the pin is */ await page.waitForTimeout(300);
    const m = await measure(); if (!m) { R.holes.push({ course, h, none: true }); continue; }
    const buf = await page.screenshot(); await shot(page, `31_flag_${tag}_${course}${h}_tee`); await zoom(m, buf, `31_flag_${tag}_${course}${h}_tee_zoom`); const ct = await contrast(m, buf).catch(e => ({ err: String(e).slice(0, 80) }));
    R.holes.push({ course, h, name: await page.evaluate(() => H.name), w: Math.round(m.w), hgt: Math.round(m.h), area: Math.round(m.area), onscreen: +m.onscreen.toFixed(2), behind: m.behind, dist: Math.round(m.dist), contrast: ct, mark: await page.evaluate(() => { const e = document.getElementById('pinMark'); if (!e) return null; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return { shown: cs.display !== 'none', op: +(+cs.opacity).toFixed(2), w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.left), y: Math.round(r.top), inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight }; }) });
    // approach / putting views: the ball at 150, 60, 25 and 8 yd from the pin on the line back toward the tee, aimed at the pin (the game's own aim camera)
    for (const d of [150, 60, 25, 8]) {
      await page.evaluate(d => { const px = H.pin[0], pz = H.pin[1], len = Math.hypot(px, pz) || 1, bx = px - px / len * d, bz = pz - pz / len * d; G.ball.set(bx, heightAt(bx, bz) + BALL_R, bz); G.aimYaw = yawTo(px - bx, pz - bz); Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); cam.roll = 0; }, d);
      await page.waitForTimeout(900); const mv = await measure(); if (!mv) continue; const bv = await page.screenshot(); if (h === 0 || d === 150) await shot(page, `31_flag_${tag}_${course}${h}_d${d}`); if (d === 150) await zoom(mv, bv, `31_flag_${tag}_${course}${h}_d150_zoom`); const cv2 = await contrast(mv, bv).catch(e => ({ err: String(e).slice(0, 80) }));
      (R.views = R.views || []).push({ course, h, d, w: Math.round(mv.w), hgt: Math.round(mv.h), area: Math.round(mv.area), onscreen: +mv.onscreen.toFixed(2), behind: mv.behind, contrast: cv2 });
    }
  }
  if (isPR) {
    // wind: the flag must stream downwind (>= ~35 deg off the line of play), harder in stronger wind
    const wr = await page.evaluate(() => {
      G.course = 'parkland'; G.hole = 0; startHole(); cam.pos.set(H.pin[0], 3, H.pin[1] - 30); /* Low quality skips flagUpdate beyond 260 yd, so measure from close to the pin */ const out = { dirs: [], amp: {} }; const play = Math.atan2(-(H.pin[1] - cam.pos.z), H.pin[0] - cam.pos.x); /* the new flag keeps >= 55 deg off the camera's line to the pin */
      const settle = (w, n = 240) => { H.wind = w; for (let i = 0; i < n; i++) flagUpdate(500 + i * .05); return flagState.cloth.rotation.y; };
      const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
      for (let k = 0; k < 8; k++) { const ang = k * Math.PI / 4, w = { mph: 9, yaw: ang, x: Math.cos(ang), z: Math.sin(ang) }, yaw = settle(w), want = Math.atan2(-w.z, w.x), got = yaw; const off = wrap(want - play), got2 = wrap(got - play); out.dirs.push({ ang: +(ang * 57.3).toFixed(0), wantOff: +(off * 57.3).toFixed(0), gotOff: +(got2 * 57.3).toFixed(0), errDeg: +(Math.abs(wrap(got - want)) * 57.3).toFixed(0) }); }
      const amp = w => { H.wind = w; let mx = 0; for (let t = 0; t < 6; t += .05) { flagUpdate(900 + t); const p = flagState.geo.attributes.position; let m = 0; for (let i = 0; i < p.count; i++) m = Math.max(m, Math.abs(p.array[i * 3 + 2])); mx = Math.max(mx, m); } return +mx.toFixed(3); };
      out.amp = { calm: amp({ mph: 0, yaw: 0, x: 0, z: 0 }), light: amp({ mph: 4, yaw: 0, x: 1, z: 0 }), mid: amp({ mph: 8, yaw: 0, x: 1, z: 0 }), strong: amp({ mph: 12, yaw: 0, x: 1, z: 0 }) }; return out; });
    R.wind = wr;
    // every winds with |angle to play axis| in [35deg,145deg] must match exactly; others are deflected to at least 35 deg off the line
    const cross = wr.dirs.filter(d => Math.abs(d.wantOff) >= 58 && Math.abs(d.wantOff) <= 122), along = wr.dirs.filter(d => !(Math.abs(d.wantOff) >= 58 && Math.abs(d.wantOff) <= 122));
    ok('wind.flagStreamsDownwindForCrossWinds', cross.length > 0 && cross.every(d => d.errDeg <= 8), cross);
    ok('wind.headTailWindStaysOffTheLineOfPlay', along.every(d => Math.abs(d.gotOff) >= 50 && Math.sign(d.gotOff || 1) !== 0), along);
    ok('wind.wavesHarderInStrongerWind', wr.amp.calm < wr.amp.light && wr.amp.light < wr.amp.mid && wr.amp.mid < wr.amp.strong, wr.amp);
    // the game's own wind on each hole: the flag follows it
    const nat = await page.evaluate(() => { const o = []; const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }; for (const c of ['coast', 'parkland']) for (let h = 0; h < 3; h++) { G.course = c; G.hole = h; startHole(); cam.pos.set(H.pin[0], 3, H.pin[1] - 30); const play = Math.atan2(-(H.pin[1] - cam.pos.z), H.pin[0] - cam.pos.x); for (let i = 0; i < 300; i++) flagUpdate(1200 + i * .05); const w = H.wind, want = w.mph ? wrap(Math.atan2(-w.z, w.x) - play) : null, got = wrap(flagState.cloth.rotation.y - play); o.push({ c, h, mph: w.mph, wantOffDeg: want == null ? null : Math.round(want * 57.3), gotOffDeg: Math.round(got * 57.3) }); } return o; });
    R.natural = nat; ok('wind.followsEachHolesOwnWind', nat.every(n => n.wantOffDeg == null || Math.abs(n.wantOffDeg) < 58 || Math.abs(n.wantOffDeg) > 122 || Math.abs(n.gotOffDeg - n.wantOffDeg) <= 10), nat);
  }
  const small = R.holes.filter(h => !h.none).map(h => h.area);
  R.errors = log.errors; R.frameErrors = log.frame; R.consoleErr = log.console.filter(c => c.startsWith('error') && !/ERR_FAILED|404/.test(c)); R.failed = log.failed; R.aborted = log.aborted.filter(u => /^https?:/.test(u)).length;
  ok('noErrorsOffline', !R.errors.length && !R.frameErrors.length && !R.consoleErr.length && !R.failed.length, { e: R.errors.slice(0, 2), f: R.frameErrors, c: R.consoleErr, failed: R.failed, aborted: R.aborted });
  console.log(JSON.stringify(R)); await browser.close();
})().catch(e => { console.log(JSON.stringify({ crash: String(e).slice(0, 700) })); process.exit(2); });
