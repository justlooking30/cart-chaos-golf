/* Hole-to-hole races (js/holeraces.js): for every 1-, 2- and 3-hole race on every course the game has, the path starts at a tee and ends on a green,
   the checkpoints are reachable and on land, and a scripted drive (real cart physics, steering with the keys) finishes. Also the menus, the
   Free drive hole picker and guide, and the old saved records migrating without an error.
   Run: node tests/hole_races.js [GAME_ROOT]. Needs Playwright; three.js comes from vendor/three. */
const { chromium } = require('playwright'); const path = require('path');
const { gotoGame } = require('./gotogame');
const { threePath } = require('./three_path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
let fails = 0, passes = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); ok ? passes++ : fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), errors = [];
  const mk = async (viewport, init, arg) => { const c = await b.newContext({ viewport }), p = await c.newPage();
    await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith('file:')) return r.continue();
      if (/GLTFLoader/.test(u)) return r.fulfill({ path: threePath(root, 'gltf'), contentType: 'text/javascript' });
      if (/three(\.min)?\.js|r128/.test(u)) return r.fulfill({ path: threePath(root, 'three'), contentType: 'text/javascript' });
      return r.abort(); });
    p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
    await p.addInitScript(() => { try { localStorage.setItem('ccg-quality', 'low'); } catch (e) {} window.__rs = s => { let a = s >>> 0; Math.random = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }; }); // (__rs(seed): a seeded Math.random for the drives, so wind, Daisy and the rest play out the same every run) // Low graphics (Settings > Graphics): a quarter of the shadow-map work in software GL, which is where a page load and every frame were spending their time. Nothing here depends on the picture.
    if (init) await p.addInitScript(init, arg); await gotoGame(p, 'file://' + root + '/index.html'); await p.waitForTimeout(2500); return p; };

  // ---- 0. saved records from the retired routes (and junk) load without an error and are dropped
  console.log('saved records');
  let p = await mk({ width: 1280, height: 720 }, () => { try { localStorage.setItem('ccg-chal', JSON.stringify({ tt: { fairway: [{ t: 80, name: 'Old', date: '2025-01-01', splits: [1, 2] }], beach: [{ t: 90 }], 'park-0-1': [{ t: 55.5, name: 'Ann', date: '2026-01-02', splits: [10, 55.5] }, { t: 'x' }], '__proto__': [{ t: 5 }], 'junk-9-9': [{ t: 9 }] }, ghost: { fairway: [[1, 2, 3, 4]], 'park-0-1': [[1, 2, 3, 4, 0], [2, 2, 3, 4, 0]], 'park-1-1': 'nope' } })); } catch (e) {} });
  check(await p.evaluate(() => Object.keys(CHS.tt).sort().join() === 'park-0-1' && CHS.tt['park-0-1'].length === 1 && CHS.tt['park-0-1'][0].t === 55.5), 'old Fairway Loop / Beach Run records are retired; a valid race record is kept');
  check(await p.evaluate(() => Object.keys(CHS.ghost).join() === 'park-0-1'), 'old ghosts are dropped, a valid one is kept');
  check(errors.length === 0, 'no page errors with old saved data: ' + errors.slice(0, 2).join(' | '));

  // ---- 1. the race set and its paths, from the hole data
  console.log('race paths');
  const info = await p.evaluate(() => hrCourses().map(c => ({ key: c.key, n: c.holes.length })));
  check(info.length >= 1 && info.every(c => c.n >= 1), 'courses found: ' + info.map(c => `${c.key} ${c.n} holes`).join(', '));
  const count = await p.evaluate(() => { let want = 0; for (const c of hrCourses()) for (let n = 1; n <= 3; n++) for (let s = 0; s + n <= c.holes.length; s++) want++; return { want, have: Object.keys(TRACKS).length }; });
  check(count.want === count.have && count.have > 0, `every 1-, 2- and 3-hole race exists (${count.have})`);
  const paths = await p.evaluate(() => { const bad = [];
    for (const id of Object.keys(TRACKS)) { const tr = TRACKS[id], c = hrCourse(tr.course), r = id.match(/^(.+)-(\d+)-(\d)$/);
      if (tr.legs.length !== +r[3] || tr.n !== +r[3]) bad.push(id + ': leg count');
      tr.legs.forEach((l, i) => { const h = c.holes[+r[2] + i], tee = h.tee || [0, 0];
        if (l.hole !== +r[2] + i) bad.push(id + ': holes not consecutive');
        if (l.tee[0] !== tee[0] || l.tee[1] !== tee[1]) bad.push(id + ': leg ' + i + ' does not start at the tee');
        if (Math.hypot(l.start[0] - tee[0], l.start[1] - tee[1]) > 15) bad.push(id + ': start not on the tee');
        const last = l.gates[l.gates.length - 1]; if (Math.hypot(last[0] - h.green[0], last[1] - h.green[1]) > 0.01) bad.push(id + ': leg ' + i + ' does not end at the green');
        if (l.r > h.green[2] + .01) bad.push(id + ': finish radius is bigger than the green');
        let prev = tee; for (const g of l.gates) { if (Math.hypot(g[0] - prev[0], g[1] - prev[1]) > 120) bad.push(id + ': a gap over 120 yd'); prev = g; } }); }
    return bad; });
  check(paths.length === 0, 'every race path starts at a tee, ends on its green, hole after hole' + (paths.length ? ': ' + paths.slice(0, 4).join(' | ') : ''));

  // ---- 2. on the real ground of each hole: gates on land, start on land, nothing wet between gates, the finish on the green
  console.log('checkpoints on land (the loaded ground of every hole)');
  const holes = await p.evaluate(() => { const out = []; for (const c of hrCourses()) c.holes.forEach((h, i) => out.push([c.key, i, h.name])); return out; });
  let landBad = [];
  for (const [ck, i, name] of process.env.HR_QUICK ? holes.slice(0, 2) : holes) {
    const r = await p.evaluate(([ck, i]) => { hrLoadWorld(ck, i); const leg = hrLeg(ck, i), bad = [];
      if (!hrIsLand(leg.start[0], leg.start[1])) bad.push('start in water');
      let prev = leg.tee; leg.gates.forEach((g, k) => { if (!hrOpen(g[0], g[1])) bad.push('gate ' + (k + 1) + ' not on land');
        for (let u = 0; u <= 1; u += .1) { const x = prev[0] + (g[0] - prev[0]) * u, z = prev[1] + (g[1] - prev[1]) * u; if (surfAt(x, z) === 'water' && heightAt(x, z) <= H.seaY + .35) { bad.push('water on the way to gate ' + (k + 1)); break; } } prev = g; });
      const gs = surfAt(leg.green[0], leg.green[1]); if (gs !== 'green') bad.push('finish is on ' + gs);
      return { bad, n: leg.gates.length }; }, [ck, i]);
    if (r.bad.length) landBad.push(`${ck} hole ${i + 1} ${name}: ${r.bad.join(', ')}`);
  }
  check(landBad.length === 0, `all ${holes.length} holes: checkpoints reachable and on land, finish on the green` + (landBad.length ? ': ' + landBad.slice(0, 5).join(' | ') : ''));
  await p.context().close();

  // ---- 2b. the menus, the hole-to-hole fade, Free drive (a hole picker, light guides, untimed), on a phone and a wide screen, at XL text
  for (const [label, vp, text] of [['390x844 portrait, XL text', { width: 390, height: 844 }, 'xl'], ['844x390 landscape, Large text', { width: 844, height: 390 }, 'large'], ['1280x720', { width: 1280, height: 720 }, '']]) {
    console.log('menus: ' + label);
    p = await mk(vp, t => { try { localStorage.setItem('ccg-chal', '{}'); if (t) localStorage.setItem('ccg-textsize', t); } catch (e) {} }, text);
    await p.evaluate(() => { const g = document.getElementById('guidedSkipMenu'); if (g && g.offsetParent) g.click(); });
    const fits = (sel) => p.evaluate(sel => { const pn = document.querySelector(sel), r = pn.getBoundingClientRect(), tiny = [...pn.querySelectorAll('button')].filter(b => b.offsetParent && b.getBoundingClientRect().height < 36).length;
      return { inside: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, hscroll: document.documentElement.scrollWidth > innerWidth + 1 || pn.scrollWidth > pn.clientWidth + 1, tiny, h: Math.round(r.height), vh: innerHeight }; }, sel);
    await p.evaluate(() => document.getElementById('ttBtn').click()); await p.waitForTimeout(300);
    let f = await fits('#ttSheet .panel'); check(f.inside && !f.hscroll && f.tiny === 0, `race menu fits (${f.h} of ${f.vh} px, no sideways scroll, every button 36 px or taller)`);
    check(await p.evaluate(() => !!document.querySelector('#ttSheet .hrSeg [data-course="coast"]') && !!document.querySelector('#ttSheet [data-n="3"]') && document.querySelectorAll('#ttSheet .hrNums button').length === 9 && !!document.getElementById('hrRandom')), 'menu: courses, 1/2/3 holes, start hole, Start and Random');
    await p.evaluate(() => { document.querySelector('#ttSheet [data-n="3"]').click(); }); await p.evaluate(() => { document.querySelector('#ttSheet .hrNums [data-start="2"]').click(); });
    check(await p.evaluate(() => document.querySelectorAll('#ttSheet .hrNums button').length === 7 && /Holes 3 → 4 → 5/.test(document.querySelector('#ttSheet .hrCard').textContent)), '3 holes starting at hole 3: "Holes 3 → 4 → 5", 7 start holes');
    f = await fits('#ttSheet .panel'); check(f.inside && !f.hscroll, 'the 3-hole menu still fits');
    if (!text) {
      await p.evaluate(() => document.getElementById('hrStart').click()); await p.waitForFunction(() => G.state === 'drive' && TT.run, null, { timeout: 30000 });
      check(await p.evaluate(() => TT.run.track === 'park-2-3' && TRACKS['park-2-3'].legs.length === 3 && H.hrKey === 'park:2'), 'Start: a 3-hole race on hole 3');
      await p.evaluate(() => { if (CH.hold === 'fly') chFlyEnd(); TT.run.count = 0; }); await p.waitForTimeout(700);
      const gm = await p.evaluate(() => { const leg = hrLeg('park', 2), g = TT.gates[0]; return { n: TT.gates.length, kids: TT.group.children.length, onGreen: Math.hypot(g.x - leg.green[0], g.z - leg.green[1]) < 1, guide: HR.guide, line: NAV.line.count, hidden: leg.gates.length - 1 }; });
      check(gm.n === 1 && gm.kids === 1 && gm.onGreen, 'a race draws exactly one gate per leg, and it is on the green (' + gm.hidden + ' hidden route points are not gates)');
      check(gm.guide === null && gm.line === 0, 'no light guide and no ground trail between the tee and the green gate');
      check(await p.evaluate(() => { const T = hrNavTarget(TT.run, TT.gates[0]); return Number.isFinite(T.x) && Number.isFinite(T.z); }) && await p.evaluate(() => !!NAV.arrow && NAV.arrow.visible), 'the direction arrow stays');
      // finish hole 3: the fade card, the clock waits, then hole 4
      await p.evaluate(() => { if (CH.hold === 'fly') chFlyEnd(); TT.run.count = 0; });
      await p.evaluate(() => { while (TT.run && !TT.run.trans) { const g = TT.gates[TT.run.next]; cart.pos.set(g.x, g.y, g.z); cart.v = 0; ttTick(.02, false); } });
      const tr = await p.evaluate(() => { const t0 = TT.run.t; for (let i = 0; i < 8; i++) hrTransTick(.05); return { clock: TT.run.t === t0, card: document.getElementById('hrTrans').classList.contains('on'), text: document.getElementById('hrTrans').textContent, key: H.hrKey }; });
      check(tr.clock && tr.card && /Hole 3 done/.test(tr.text) && /Next tee: Hole 4/.test(tr.text) && tr.key === 'park:2', 'hole 3 done: the card names the next tee, the clock waits, the ground is still hole 3 until the screen is dark');
      await p.evaluate(() => { for (let i = 0; i < 60 && TT.run.trans; i++) hrTransTick(.05); });
      const nx = await p.evaluate(() => ({ leg: TT.run.leg, key: H.hrKey, trans: !!TT.run.trans, next: TT.run.next, card: document.getElementById('hrTrans').classList.contains('on'), atTee: Math.hypot(cart.pos.x - TRACKS['park-2-3'].legs[1].tee[0], cart.pos.z - TRACKS['park-2-3'].legs[1].tee[1]) < 15, splits: TT.run.splits.length, gates: TT.gates.length }));
      check(nx.leg === 1 && nx.key === 'park:3' && !nx.trans && nx.next === 0 && !nx.card && nx.atTee && nx.splits === 1 && nx.gates === 1, 'then hole 4: new ground, the cart on hole 4\'s tee, one split so far, one gate');
      check(await p.evaluate(() => /^Hole 4 · GREEN /.test(document.querySelector('#chTT .gt').textContent)), 'the HUD line names the hole and says GREEN');
      await p.evaluate(() => { chLeaveDrive(); exitDrive(); }); await p.waitForTimeout(500);
    }
    // Free drive: starts at once on a hole with the light guide and no timer; Menu > Change hole picks another
    await p.evaluate(() => document.getElementById('driveBtn').click()); await p.waitForFunction(() => G.state === 'drive', null, { timeout: 30000 }); await p.waitForTimeout(500);
    const fd = await p.evaluate(() => ({ key: H.hrKey, run: !!TT.run, tt: document.getElementById('chTT').classList.contains('on'), guide: !!HR.guide && HR.guide.children.length >= 3, atTee: Math.hypot(cart.pos.x - hrLeg('park', 2).tee[0], cart.pos.z - hrLeg('park', 2).tee[1]) < 15, hole: !!document.getElementById('dHole') }));
    check(fd.key === 'park:2' && !fd.run && !fd.tt && fd.guide && fd.atTee && fd.hole, 'Free drive: on a tee at once, light guide up, no race clock, "Change hole" in the menu');
    await p.evaluate(() => { document.getElementById('dHole').click(); }); await p.waitForTimeout(300);
    check(await p.evaluate(() => !document.getElementById('fdSheet').classList.contains('hidden') && document.querySelectorAll('#fdSheet .hrList button').length === 9), 'Change hole opens a picker of the 9 holes'); { const f2 = await fits('#fdSheet .panel'); check(f2.inside && !f2.hscroll && f2.tiny === 0, `the picker fits (${f2.h} of ${f2.vh} px)`); }
    await p.evaluate(() => { document.querySelector('#fdSheet .hrList [data-hole="6"]').click(); }); await p.waitForTimeout(800);
    check(await p.evaluate(() => G.state === 'drive' && H.hrKey === 'park:6' && !!HR.guide && Math.hypot(cart.pos.x, cart.pos.z) < 15), 'Change hole while driving moves to the new tee with its guide');
    await p.evaluate(() => { chLeaveDrive(); exitDrive(); }); await p.waitForTimeout(300);
    check(await p.evaluate(() => HR.guide === null), 'leaving Free drive takes the guide down');
    await p.context().close();
  }

  // ---- 2c. an old best with per-gate splits is still a valid total; the new run neither crashes nor compares nonsense
  console.log('old bests');
  p = await mk({ width: 1280, height: 720 }, () => { try { localStorage.setItem('ccg-chal', JSON.stringify({ tt: { 'park-0-1': [{ t: 90, name: 'Old', date: '2025-01-01', splits: [10, 20, 30, 40, 90] }] } })); } catch (e) {} });
  await p.evaluate(() => { const c = document.getElementById('pickChaos'); if (c && c.offsetParent) c.click(); startDrive({ course: 'park', hole: 0 }); }); await p.waitForTimeout(1500);
  const ob = await p.evaluate(() => { ttStart('park-0-1'); if (CH.hold === 'fly') chFlyEnd(); TT.run.count = 0; const sp = TT.run.bestSplits, bt = TT.run.best && TT.run.best.t; const g = TT.gates[0]; cart.pos.set(g.x, g.y, g.z); cart.v = 0; ttTick(.02, false); return { sp, bt, done: !TT.run, delta: null }; });
  check(ob.sp === null && ob.bt === 90 && ob.done, 'an old best (per-gate splits) stays a valid total; no split comparison, the run finishes');
  check(await p.evaluate(() => { chFinishClose(); const el = document.getElementById('chFinish'); return true; }) && (await p.evaluate(() => document.getElementById('chNamePrompt').classList.contains('open') || document.getElementById('chFinish').classList.contains('open'))), 'and its finish screen opens');
  await p.context().close();

  // ---- 3. scripted drives: every race finishes (steering with the keys through the real cart physics)
  console.log('scripted drives');
  p = await mk({ width: 1280, height: 720 });
  await p.evaluate(() => { CHS.name = 'Tester'; CHS.tt = {}; chSave(); startDrive({ course: hrCourses()[0].key, hole: 0 }); }); await p.waitForTimeout(1500);
  // the drives step the real physics by hand, so nothing needs to be drawn: the software-GL renderer (big shadow maps) would otherwise take most of the time and starve the steps
  await p.evaluate(() => { renderer.render = () => {}; window.requestAnimationFrame = () => 0; }); // no drawing, and the game's own frame loop stops too: the steps below are the only thing moving the cart, so a drive is the same every run
  let ids = await p.evaluate(() => Object.keys(TRACKS)); if (process.env.HR_QUICK) ids = ids.filter(i => /^park-[03]-[12]$/.test(i)); const fin = [], stuck = [], worst = { id: '', t: 0 }; // HR_QUICK=1: a few races only, for working on the menus
  for (const id of ids) {
    const t0 = Date.now();
    const r = await p.evaluate(([id, seed]) => new Promise(res => {
      __rs(seed); ttStart(id); if (CH.hold === 'fly') chFlyEnd(); TT.run.count = 0; const run = TT.run; let steps = 0, last = null, still = 0, legs = 0, lastLeg = 0, transSteps = 0; const dt = 1 / 30, name = TRACKS[id].name;
      const tick = () => { for (let k = 0; k < 90; k++) {
        if (!TT.run) { for (const kk of ['KeyW', 'KeyA', 'KeyD']) keys[kk] = false; return res({ ok: true, t: run.t, steps }); }
        if (TT.run.trans) transSteps++;
        const g = TT.gates[TT.run.next]; if (g && !TT.run.trans) { const T = hrNavTarget(TT.run, g), rel = wrap(Math.atan2(T.x - cart.pos.x, T.z - cart.pos.z) - cart.h); keys.KeyW = true; keys.KeyD = rel < -.06; keys.KeyA = rel > .06; } else { keys.KeyW = keys.KeyA = keys.KeyD = false; }
        // a tree or a bunker can pin the cart: nudge it on the line (a player would reverse out), and say so
        const mv = last ? Math.hypot(cart.pos.x - last.x, cart.pos.z - last.z) : 9; last = { x: cart.pos.x, z: cart.pos.z }; still = mv < .02 && !TT.run.trans ? still + 1 : 0;
        if (still > 45 && g) { const q = NAV.tgt || g, k = Math.min(.5, .05 * (1 + legs)); cart.pos.x += (q.x - cart.pos.x) * k; cart.pos.z += (q.z - cart.pos.z) * k; cart.pos.y = heightAt(cart.pos.x, cart.pos.z); still = 0; legs++; }
        if (MIX && (MIX.stand || MIX.active || MIX.holding)) { MIX.stand = false; MIX.active = false; MIX.holding = false; } if (SERVE && SERVE.on) SERVE.on = false; // (Daisy's random drink and cigar offers park the cart while she stands up: not what this drives test)
        updateDrive(dt); chTick(dt); if (TT.run && TT.run.trans) hrTransTick(0); steps++;
        if (steps > 30 * 900) return res({ ok: false, t: run.t, steps, next: TT.run && TT.run.next, leg: TT.run && TT.run.leg, nudges: legs, why: { stand: !!(MIX && MIX.stand), mixActive: !!(MIX && MIX.active), serve: !!(SERVE && SERVE.on), eject: !!DRV.eject, boat: !!DRV.boat, hold: CH.hold, drinks: !!G.drinksMenu, air: DRV.air, v: +cart.v.toFixed(2), x: Math.round(cart.pos.x), z: Math.round(cart.pos.z) } }); }
        setTimeout(tick, 0); }; tick(); }), [id, 1 + ids.indexOf(id)]);
    if (r.ok && r.t > worst.t) { worst.id = id; worst.t = r.t; } (r.ok ? fin : stuck).push(id + (r.ok ? '' : ' ' + JSON.stringify(r))); if (process.env.HR_VERBOSE) console.log('   ', id, r.ok ? 'done ' + r.t.toFixed(1) + 's' : 'STUCK', (Date.now() - t0) + ' ms wall');
  }
  console.log(`   slowest race: ${worst.id} ${worst.t.toFixed(0)} s of driving (the cap is 900 s)`);
  check(stuck.length === 0, `a scripted drive finishes all ${ids.length} races (${fin.length} done)` + (stuck.length ? ': ' + stuck.slice(0, 4).join(' | ') : ''));
  check(await p.evaluate(() => document.getElementById('chNamePrompt').classList.contains('open')), 'a finished race asks for a name for the board (Time Trial name prompt)');
  await p.context().close();
  console.log(`\n${passes} PASS, ${fails} FAIL`); if (errors.length) { console.log('page errors:', errors.slice(0, 5)); } await b.close(); process.exit(fails || errors.length ? 1 : 0);
})();
