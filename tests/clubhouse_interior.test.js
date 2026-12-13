/* Clubhouse (#185), headless Chromium over file://. Run: node tests/clubhouse_interior.test.js   (CH_ONLY=func,family,fallback,layout  CH_VIEWS=p390,l844  CH_SIZES=normal,large,xl  narrow the run; CH_SHOTS=<dir> saves screenshots)
   func: enter from the title and leave; the interior GLB is only fetched on first entry; a shot in each bay and each mode (range, closest to the pin, long drive, a hole) with launch data;
         hot-seat turns between the two bays and the shared scoreboard; stats and bests saved and still there after a reload; the sauna (sit, ladle, bonus, "too hot" exit) and the relaxed bonus in a round.
   family: Family and Classic keep their own lines.   fallback: the clubhouse still works when the model cannot load.
   layout: no overlapping clubhouse boxes, meter or touch controls at 390x844 and 844x390 at Normal, Large and XL (lobby, bay menu, aiming, launch data, sauna). */
const { chromium, devices } = require('playwright'); const path = require('path'), fs = require('fs');
const lib = require('./lib');
const ROOT = path.resolve(__dirname, '..'), URL = 'file://' + ROOT + '/index.html';
const ARGS = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'];
const only = (k, all) => (process.env[k] ? process.env[k].split(',') : all);
const SHOTS = process.env.CH_SHOTS || '';
const results = []; const ok = (name, pass, info) => { results.push({ name, pass: !!pass }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };
const VIEWS = { d1280: [1280, 720, 0], p390: [390, 844, 1], l844: [844, 390, 1] };

async function open(browser, vp, o = {}) {
  const [w, h, t] = VIEWS[vp] || VIEWS.d1280;
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!t, isMobile: !!t });
  await ctx.addInitScript(([m, ts, noglb]) => { try { localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-textsize', ts); localStorage.setItem('ccg-guided', '1'); } catch (e) {} if (noglb) window.CCG_NO_CLUBHOUSE_GLB = true; }, [o.mode || 'chaos', o.ts || 'normal', !!o.noglb]);
  const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard|clubhouse)/.test(m.text())) errors.push(m.text()); });
  const requests = []; await page.route('**/*', r => { const u = r.request().url(); requests.push(u); return u.startsWith('file:') ? r.continue() : r.abort(); });
  await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf); await page.waitForFunction(() => LOAD.ready, null, { timeout: 240000 }).catch(() => {});
  return { ctx, page, errors, requests, touch: !!t };
}
const nr = (page, on) => page.evaluate(on => { const r = __golf.renderer; if (!r.__orig) r.__orig = r.render.bind(r); r.render = on ? () => {} : r.__orig; }, on);
const enter = async page => { await page.evaluate(() => document.getElementById('ciBtn').click()); await page.waitForFunction(() => __ci.CLUBI.mode === 'lobby' && document.getElementById('ciLoad').hidden); };
const swing = (page, p = .9) => page.evaluate(p => { swingPress(); G.meter.v = p; swingPress(); G.meter.v = 0; swingPress(); G.ff = true; }, p);
const stopped = page => page.waitForFunction(() => G.state === 'clubwait' || __ci.CLUBI.mode === 'bay-done', null, { timeout: 120000 });
const quick = page => page.evaluate(() => { if (__ci.sim) __ci.sim.wait = Math.min(__ci.sim.wait, .05); });
const shot = async (page, name) => { if (!SHOTS) return; await nr(page, false); await page.waitForTimeout(1500); fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); await nr(page, true); };
const state = page => page.evaluate(() => ({ st: G.state, mode: __ci.CLUBI.mode, bay: __ci.CLUBI.bay, turn: __ci.sim && __ci.sim.turn, shots: __ci.sim && __ci.sim.players.map(p => p.shots.length), last: __ci.CLUBI.last }));
const vis = (page, sel) => page.evaluate(sel => { const e = document.querySelector(sel); if (!e) return false; const c = getComputedStyle(e), r = e.getBoundingClientRect(); return !e.hidden && c.display !== 'none' && c.visibility !== 'hidden' && r.width > 1 && r.height > 1; }, sel);
const midShot = async (page, name) => { if (!SHOTS) return; await page.evaluate(() => { __ci.CLUBI.zoomAuto = false; __ci.CLUBI.zoomed = false; swingPress(); G.meter.v = .9; swingPress(); G.meter.v = 0; swingPress(); }); await nr(page, false); await page.waitForFunction(() => G.state === 'flight' && G.flightT > 1.2, null, { timeout: 120000 }); await page.waitForTimeout(400); fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); await page.evaluate(() => { G.ff = true; }); await nr(page, true); await stopped(page); await quick(page); };
const prog = page => page.evaluate(() => JSON.parse(localStorage.getItem('ccg-progress') || '{}').sim);

async function func(browser) {
  const { ctx, page, errors, requests } = await open(browser, 'd1280'); const T = 'func';
  // 1. getting in and out; the model only loads on first entry
  ok(`${T}: the interior GLB is not fetched before the first visit`, !requests.some(u => /clubhouse_interior\.glb/.test(u)), requests.filter(u => /clubhouse/.test(u)));
  ok(`${T}: the title has a Clubhouse button`, await vis(page, '#ciBtn'));
  ok(`${T}: the Clubhouse entry is an icon in the title's bottom row (the panel does not grow)`, await page.evaluate(() => !!document.querySelector('#title .tIcons #ciBtn') && !document.querySelector('#title .tSecondary #ciBtn')));
  // backing out of the loading screen leaves the title as it was
  await page.evaluate(() => { document.getElementById('ciBtn').click(); }); await page.waitForFunction(() => !document.getElementById('ciLoad').hidden, null, { timeout: 5000 }).catch(() => {});
  const mid = await page.evaluate(() => ({ load: !document.getElementById('ciLoad').hidden, title: !document.getElementById('title').classList.contains('hidden'), cancel: !!document.getElementById('ciLoadCancel') }));
  await page.evaluate(() => { const b = document.getElementById('ciLoadCancel'); if (!document.getElementById('ciLoad').hidden) b.click(); });
  ok(`${T}: the loading screen has a Cancel button and the title stays up underneath until the room is ready`, mid.cancel && (!mid.load || mid.title), mid);
  await page.waitForTimeout(1500); const afterCancel = await page.evaluate(() => ({ st: G.state, on: __ci.CLUBI.on, title: !document.getElementById('title').classList.contains('hidden'), load: document.getElementById('ciLoad').hidden }));
  ok(`${T}: after Cancel (or a fast load) nothing is half-open`, (afterCancel.st === 'title' && !afterCancel.on && afterCancel.title && afterCancel.load) || (afterCancel.st === 'club' && afterCancel.on), afterCancel);
  if (afterCancel.on) await page.evaluate(() => document.getElementById('ciBack').click());
  await nr(page, true); await enter(page);
  const info = await page.evaluate(() => ({ ready: __ci.CLUBI.ready, ms: __ci.CLUBI.loadMs, st: G.state, titleHidden: document.getElementById('title').classList.contains('hidden'), hud: document.getElementById('hud').classList.contains('hidden') }));
  ok(`${T}: entering from the title shows the lobby (model loaded in ${info.ms} ms)`, info.ready && info.st === 'club' && info.titleHidden, info);
  ok(`${T}: the GLB was fetched once, on entry`, requests.filter(u => /clubhouse_interior\.glb\.js$/.test(u)).length === 1, requests.filter(u => /clubhouse/.test(u)));
  await shot(page, 'lobby-desktop'); await page.evaluate(() => __ci.go('shop')); await shot(page, 'proshop-desktop'); await page.evaluate(() => document.getElementById('ciBack').click());
  ok(`${T}: the lobby has a nav bar with both bays, the sauna and the pro shop`, (await page.evaluate(() => [...document.querySelectorAll('#ciNav button')].map(b => b.textContent))).join() === 'Bay 1,Bay 2,Sauna,Pro shop,Bar,Scores');
  await page.evaluate(() => __ci.go('shop')); ok(`${T}: the pro shop opens`, await vis(page, '#ciPanel'));
  await page.keyboard.press('Escape'); ok(`${T}: Esc closes the pro shop back to the lobby`, (await state(page)).mode === 'lobby');
  await page.evaluate(() => document.getElementById('ciBack').click());
  const out = await page.evaluate(() => ({ st: G.state, title: !document.getElementById('title').classList.contains('hidden'), ui: document.getElementById('ciUI').classList.contains('hidden'), on: __ci.CLUBI.on }));
  ok(`${T}: Leave returns to the title`, out.st === 'title' && out.title && out.ui && !out.on, out);
  // the door on Cliffside hole 1: offered near it, the hole is intact when you come back
  await page.evaluate(() => { setLen('back9'); document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim');
  await page.waitForFunction(() => !document.getElementById('ciDoor').classList.contains('hidden'), null, { timeout: 20000 });
  ok(`${T}: on Cliffside hole 1 the tee shows "Enter the clubhouse"`, await vis(page, '#ciDoor'));
  const before = await page.evaluate(() => ({ hole: G.hole, strokes: G.strokes, club: G.club, yaw: G.aimYaw, x: G.ball.x, z: G.ball.z }));
  await page.keyboard.press('KeyE'); await page.waitForFunction(() => __ci.CLUBI.mode === 'lobby' && document.getElementById('ciLoad').hidden);
  ok(`${T}: pressing E at the door goes inside`, await page.evaluate(() => G.state === 'club' && !!__ci.CLUBI.on));
  await page.evaluate(() => { __ci.go('bay1'); __ci.simStart({ mode: 'hole', np: 1, course: 'parkland', idx: 1 }); }); await page.waitForFunction(() => G.state === 'aim');
  await page.evaluate(() => { document.getElementById('ciBack').click(); document.getElementById('ciBack').click(); }); await page.waitForFunction(() => G.state === 'aim' && !__ci.CLUBI.on);
  const after = await page.evaluate(() => ({ hole: G.hole, strokes: G.strokes, club: G.club, yaw: G.aimYaw, x: G.ball.x, z: G.ball.z, course: G.course, hud: !document.getElementById('hud').classList.contains('hidden') }));
  ok(`${T}: leaving returns to the same hole, tee, club and aim, even after a simulator game`, after.course === 'coast' && after.hud && Math.abs(after.yaw - before.yaw) < 1e-6 && after.hole === before.hole && after.strokes === before.strokes && after.club === before.club && Math.hypot(after.x - before.x, after.z - before.z) < .01, [before, after]);
  await page.evaluate(() => { document.getElementById('ciBack').click; golfQuit(); }); await page.waitForFunction(() => G.state === 'title');
  await page.evaluate(() => { setLen('front9'); document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim');
  await page.waitForTimeout(400); ok(`${T}: the door is also offered on hole 1 of the front nine`, await vis(page, '#ciDoor'));
  await page.evaluate(() => { G.hole = 1; startHole(); }); await page.waitForFunction(() => G.state === 'aim'); await page.waitForTimeout(400);
  ok(`${T}: no Enter button on the other holes' tees`, !(await vis(page, '#ciDoor')));
  await page.evaluate(() => golfQuit()); await page.waitForFunction(() => G.state === 'title'); await page.evaluate(() => { setLen('back9'); });
  await enter(page);

  await page.evaluate(() => { localStorage.removeItem('ccg-round'); localStorage.removeItem('ccg-progress'); progReload(); }); // (the round started for the door check is not part of the simulator checks)
  // 2. every mode in a bay
  const play = async (cfg, n) => { await page.evaluate(c => { __ci.go(c.bay || 'bay1'); __ci.simStart(c); }, cfg); for (let i = 0; i < n; i++) { await page.waitForFunction(() => G.state === 'aim' || __ci.CLUBI.mode === 'bay-done', null, { timeout: 60000 }); if (await page.evaluate(() => __ci.CLUBI.mode === 'bay-done')) break; await swing(page); await stopped(page); await quick(page); } };
  await play({ mode: 'range', np: 1 }, 1);
  let s = await state(page), L = s.last;
  ok(`${T}: range: a shot ran on the real engine and the bay shows launch data (speed, launch, spin, carry, total)`, L && L.speed > 60 && L.launch > 5 && L.spin > 1000 && L.carry > 100 && L.total >= L.carry, L);
  ok(`${T}: range: the launch readout is on screen with five numbers`, await vis(page, '#ciLaunch') && (await page.evaluate(() => document.querySelectorAll('#ciLaunch .lcGrid b').length)) === 5);
  await shot(page, 'bay-launch');
  await quick(page); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 60000 }); await swing(page, .5); await stopped(page);
  const rs = await state(page); ok(`${T}: range: a second shot is counted (solo range has no limit)`, rs.shots[0] === 2, rs);
  await page.evaluate(() => { __ci.CLUBI.zoomed = false; });
  // closest to the pin on a par 3
  const par3 = await page.evaluate(() => __ci.simHoles().filter(h => h.par === 3));
  ok(`${T}: both courses offer par 3s for closest to the pin`, par3.some(h => h.course === 'coast') && par3.some(h => h.course === 'parkland'), par3.length);
  await play({ mode: 'ctp', np: 1, course: par3[0].course, idx: par3[0].idx }, 3);
  await page.waitForFunction(() => __ci.CLUBI.mode === 'bay-done', null, { timeout: 60000 });
  s = await page.evaluate(() => ({ mode: __ci.CLUBI.mode, rows: __ci.CLUBI.lastGame && __ci.CLUBI.lastGame.rows, shots: __ci.sim.players[0].shots.map(x => x.ft) }));
  ok(`${T}: closest to the pin: three shots then the results panel`, s.mode === 'bay-done' && s.shots.length === 3 && s.rows.length === 1, s);
  await page.evaluate(() => document.querySelector('#ciPanel [data-act=lobby]').click());
  // long drive: driver only
  await page.evaluate(() => { __ci.go('bay2'); __ci.simStart({ mode: 'long', np: 1 }); }); await page.waitForFunction(() => G.state === 'aim');
  await page.evaluate(() => { G.club = 5; }); await page.waitForTimeout(400);
  ok(`${T}: long drive keeps the driver in your hands`, await page.evaluate(() => G.club === 0), await page.evaluate(() => G.club));
  await swing(page, 1); await stopped(page); const ld = await state(page); ok(`${T}: long drive: a drive is scored (${ld.last && ld.last.total} yds) in Bay 2`, ld.last && ld.last.total > 100 && ld.bay === 2, ld);
  await shot(page, 'bay2-longdrive');
  // play a hole
  const hole = (await page.evaluate(() => __ci.simHoles())).find(h => h.course === 'parkland' && h.par === 4) || (await page.evaluate(() => __ci.simHoles()))[0];
  await page.evaluate(h => { __ci.go('bay1'); __ci.simStart({ mode: 'hole', np: 1, course: h.course, idx: h.idx }); }, hole);
  for (let i = 0; i < 12; i++) { await page.waitForFunction(() => G.state === 'aim' || __ci.CLUBI.mode === 'bay-done', null, { timeout: 60000 }); if (await page.evaluate(() => __ci.CLUBI.mode === 'bay-done')) break; await swing(page, .8); await stopped(page); await quick(page); }
  s = await page.evaluate(() => ({ mode: __ci.CLUBI.mode, p: __ci.sim.players[0].strokes, rows: __ci.CLUBI.lastGame.rows[0].text }));
  ok(`${T}: play a hole: a full hole is scored (${s.rows}) under the real rules (penalties, drops, pick-up)`, s.mode === 'bay-done' && s.p >= 1, s);
  ok(`${T}: the simulator never touches the saved course round or the course stats`, await page.evaluate(() => !localStorage.getItem('ccg-round') && PROG.stats.holes === 0 && PROG.stats.started === 0 && Object.keys(PROG.bests).length === 0));
  await page.evaluate(() => document.querySelector('#ciPanel [data-act=lobby]').click());

  // 3. hot-seat: two players, Bay 1 vs Bay 2, shared scoreboard
  await page.evaluate(h => { __ci.go('bay1'); __ci.simStart({ mode: 'ctp', np: 2, course: h.course, idx: h.idx }); }, par3[0]);
  const seq = [];
  for (let i = 0; i < 6; i++) { await page.waitForFunction(() => G.state === 'aim', null, { timeout: 60000 }); seq.push(await page.evaluate(() => [__ci.sim.turn, __ci.CLUBI.bay, document.getElementById('ciTitleMain').textContent])); if (SHOTS && i < 2) { await midShot(page, 'bay' + (i + 1) + '-midshot'); continue; } await swing(page, .7 + (i % 2) * .15); await stopped(page); await quick(page); }
  await page.waitForFunction(() => __ci.CLUBI.mode === 'bay-done', null, { timeout: 60000 });
  ok(`${T}: hot-seat: the turn passes Player 1 (Bay 1), Player 2 (Bay 2), ... for six shots`, JSON.stringify(seq.map(x => [x[0], x[1]])) === JSON.stringify([[0, 1], [1, 2], [0, 1], [1, 2], [0, 1], [1, 2]]) && /Bay 2/.test(seq[1][2]), seq);
  const board = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#ciPanel .progRow')].map(r => r.textContent), verdict: (document.querySelector('#ciPanel .verdict') || {}).textContent }));
  ok(`${T}: hot-seat: the scoreboard lists both players and a result line`, board.rows.length === 2 && /Player 1/.test(board.rows[0]) && /Player 2/.test(board.rows[1]) && !!board.verdict, board);
  await shot(page, 'scoreboard');
  await page.evaluate(() => document.querySelector('#ciPanel [data-act=lobby]').click()); await page.evaluate(() => __ci.go('scores'));
  ok(`${T}: the shared scoreboard stays on the lobby Scores screen`, (await page.evaluate(() => document.querySelectorAll('#ciPanel .progRow').length)) === 2);
  await page.evaluate(() => document.querySelector('#ciPanel [data-act=lobby]').click());

  // 4. bests saved, and still there after a reload
  const sv = await prog(page);
  ok(`${T}: simulator bests are saved apart from course bests (range ${sv.range.best} yd, long ${sv.long.best} yd, ${Object.keys(sv.ctp).length} closest, ${Object.keys(sv.holes).length} hole)`, sv.range.best > 100 && sv.long.best > 100 && Object.keys(sv.ctp).length === 1 && Object.keys(sv.holes).length === 1 && sv.plays >= 3, sv);
  await lib.reloadKeepStorage(page); await page.waitForFunction(() => window.__golf);
  const sv2 = await prog(page); ok(`${T}: ...and reloaded intact`, JSON.stringify(sv2) === JSON.stringify(sv), [sv, sv2]);
  const loaded = await page.evaluate(() => PROG.sim); ok(`${T}: ...and read back by the game after the reload`, JSON.stringify(loaded) === JSON.stringify(sv), loaded);
  await page.evaluate(() => { progRender(); progTab = 'bests'; progRender(); });
  ok(`${T}: the Stats & goals sheet shows a Clubhouse simulator block`, await page.evaluate(() => /Clubhouse simulator/.test(document.getElementById('progSheet').textContent) && /longest carry/.test(document.getElementById('progSheet').textContent)));
  await page.evaluate(() => { localStorage.setItem('ccg-progress', JSON.stringify({ v: 1, sim: { range: { best: -5, shots: 'x' }, ctp: { 'evil|1': 5, 'coast|2': 40 }, holes: { 'coast|2': 1e9 }, relax: 99, sauna: null } })); progReload(); });
  ok(`${T}: a damaged simulator record is cleaned, not trusted`, await page.evaluate(() => PROG.sim.range.best === 0 && !PROG.sim.ctp['evil|1'] && PROG.sim.ctp['coast|2'] === 40 && PROG.sim.relax === 0 && PROG.sim.sauna.visits === 0 && !PROG.sim.holes['coast|2']));
  await page.evaluate(() => { localStorage.removeItem('ccg-progress'); progReload(); });

  // 5. the sauna
  await nr(page, true); await enter(page);
  await page.evaluate(() => __ci.go('sauna')); let sa = await page.evaluate(() => ({ mode: __ci.CLUBI.mode, vis: __ci.CLUBI.groups.sauna.visible, heat: __ci.sauna.heat }));
  ok(`${T}: the sauna opens with a heat meter`, sa.mode === 'sauna' && sa.vis && await vis(page, '#ciSauna #saFill'), sa);
  ok(`${T}: the ladle is not usable until you sit`, await page.evaluate(() => document.getElementById('saLadle').disabled));
  await page.evaluate(() => document.getElementById('saSit').click()); await page.waitForTimeout(300);
  ok(`${T}: sitting enables the ladle and starts the sand timer`, await page.evaluate(() => !document.getElementById('saLadle').disabled && __ci.sauna.sitting));
  const h0 = await page.evaluate(() => __ci.sauna.heat); await page.evaluate(() => document.getElementById('saLadle').click()); await page.waitForFunction(() => __ci.CLUBI.steamBursts >= 1, null, { timeout: 10000 });
  const h1 = await page.evaluate(() => ({ heat: __ci.sauna.heat, live: __ci.CLUBI.steamLive, bursts: __ci.CLUBI.steamBursts }));
  ok(`${T}: ladling makes a burst of steam and the heat rises (${h0.toFixed(1)} -> ${h1.heat.toFixed(1)})`, h1.heat > h0 + 3 && h1.bursts >= 1, h1);
  await page.waitForTimeout(600); ok(`${T}: the steam is really drawn (${await page.evaluate(() => __ci.CLUBI.steamLive)} live sprites)`, (await page.evaluate(() => __ci.CLUBI.steamLive)) > 10);
  await shot(page, 'sauna-steam');
  ok(`${T}: no bonus yet after a few seconds`, await page.evaluate(() => !__ci.sauna.bonus && PROG.sim.relax === 0));
  await page.evaluate(() => { __ci.sauna.speed = 40; }); await page.waitForFunction(() => __ci.sauna.bonus, null, { timeout: 20000 }); await page.evaluate(() => { __ci.sauna.speed = 1; });
  ok(`${T}: staying the sand timer out earns the Relaxed bonus (3 steadier swings)`, await page.evaluate(() => PROG.sim.relax === 3 && JSON.parse(localStorage.getItem('ccg-progress')).sim.relax === 3));
  await page.evaluate(() => document.getElementById('saLeave').click()); ok(`${T}: stepping out returns to the lobby`, (await state(page)).mode === 'lobby');
  // too hot: keep ladling and sitting
  await page.evaluate(() => __ci.go('sauna')); await page.evaluate(() => { __ci.saunaSit(); __ci.sauna.speed = 25; });
  await page.evaluate(() => { window.__lad = setInterval(() => { if (__ci.sauna.sitting) { __ci.sauna.cool = 0; __ci.saunaLadle(); } }, 120); });
  await page.waitForFunction(() => __ci.sauna.over, null, { timeout: 60000 }); await page.evaluate(() => clearInterval(window.__lad));
  const hot = await page.evaluate(() => ({ msg: document.getElementById('msg').textContent, hot: PROG.sim.sauna.hot })); ok(`${T}: leaving it too late is a "Too hot!" exit (${hot.msg.replace(/\s+/g, ' ')})`, /Too hot/.test(hot.msg) && hot.hot === 1, hot);
  await page.waitForFunction(() => __ci.CLUBI.mode === 'lobby', null, { timeout: 20000 }); ok(`${T}: ...and drops you back in the lobby`, true);
  ok(`${T}: the Relaxed bonus survives the too-hot exit`, await page.evaluate(() => PROG.sim.relax === 3));
  // the relaxed bonus works in a round: three steadier swings
  await page.evaluate(() => document.getElementById('ciBack').click());
  await page.evaluate(() => { setLen('back9'); document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim');
  const steady = await page.evaluate(() => { const o = []; for (let i = 0; i < 4; i++) { enterAim(); o.push([G.perks.steady, PROG.sim.relax]); G.meter.phase = 0; hit(.5, 0); } return o; });
  const left = steady[3][1];
  ok(`${T}: the Relaxed bonus makes the next 3 swings steadier, then runs out (${JSON.stringify(steady)})`, steady[0][0] && steady[1][0] && steady[2][0] && !steady[3][0] && left === 0, steady);
  ok(`${T}: no page errors`, errors.length === 0, errors.slice(0, 3));
  await ctx.close();
}

async function family(browser) {
  const T = 'family'; const got = {};
  for (const mode of ['chaos', 'family']) {
    const { ctx, page, errors } = await open(browser, 'd1280', { mode }); await nr(page, true); await enter(page);
    got[mode] = await page.evaluate(() => ({ fam: famOn() }));
    // really trigger the cameos and read the bubble text
    await page.evaluate(() => { __ci.go('sauna'); __ci.saunaSit(); });
    const said = new Set(); for (let i = 0; i < 24; i++) { const t = await page.evaluate(k => { ciSaunaLine(k); return document.getElementById('cbTxt').textContent + '|' + document.getElementById('cbWho').textContent; }, ['chat', 'ladle', 'bonus', 'hot'][i % 4]); said.add(t); }
    got[mode].said = [...said]; await page.evaluate(() => { document.getElementById('ciBack').click(); });
    // hot-seat verdict line (a tie) in each mode
    await page.evaluate(() => { __ci.go('bay1'); __ci.simStart({ mode: 'long', np: 2 }); });
    for (let i = 0; i < 6; i++) { await page.waitForFunction(() => G.state === 'aim' || __ci.CLUBI.mode === 'bay-done', null, { timeout: 60000 }); if (await page.evaluate(() => __ci.CLUBI.mode === 'bay-done')) break; await swing(page, .8); await stopped(page); await quick(page); }
    await page.waitForFunction(() => __ci.CLUBI.mode === 'bay-done', null, { timeout: 60000 });
    got[mode].verdict = await page.evaluate(() => document.querySelector('#ciPanel .verdict').textContent);
    got[mode].errors = errors; await ctx.close();
  }
  const flirt = /\b(babe|sexy|naked|undress|kiss|hot stuff|marry|date|body|bare)\b/i, cls = /(hon\b|dare you|gossip|tab\b|lobster|Behave)/;
  ok(`${T}: Family mode has Family lines only: friendly, no flirting (${got.family.said.length} lines seen)`, got.family.fam && got.family.said.length > 6 && got.family.said.every(s => !flirt.test(s) && !/hon\b|dare you|gossip|lobster/.test(s)), got.family.said);
  ok(`${T}: Classic mode has Daisy's playful lines (${got.chaos.said.length} seen), still no nudity or medical talk`, !got.chaos.fam && got.chaos.said.some(s => cls.test(s)) && got.chaos.said.every(s => !/naked|nude|undress|doctor|medical|health|cure|dehydrat/i.test(s)), got.chaos.said);
  ok(`${T}: the two line sets are different and the Family tie / win line is friendly (${got.family.verdict})`, got.chaos.said.join() !== got.family.said.join() && !/🍹|buys/.test(got.family.verdict) && !/Daisy says/.test(got.family.verdict), [got.chaos.verdict, got.family.verdict]);
  ok(`${T}: the Classic verdict keeps Daisy's tone (${got.chaos.verdict})`, /Daisy|🍹|tie|wins/i.test(got.chaos.verdict), got.chaos.verdict);
  ok(`${T}: no page errors`, !got.chaos.errors.length && !got.family.errors.length, [got.chaos.errors, got.family.errors]);
}

async function fallback(browser) {
  const T = 'fallback'; const { ctx, page, errors } = await open(browser, 'd1280', { noglb: true }); await nr(page, true); await enter(page);
  const r = await page.evaluate(() => ({ ready: __ci.CLUBI.ready, failed: __ci.CLUBI.failed, mode: __ci.CLUBI.mode, nav: !!document.getElementById('ciNav') && !document.getElementById('ciNav').hidden }));
  ok(`${T}: without the model the lobby still opens with its menu`, !r.ready && r.failed && r.mode === 'lobby' && r.nav, r);
  await page.evaluate(() => { __ci.go('bay2'); __ci.simStart({ mode: 'range', np: 1 }); }); await page.waitForFunction(() => G.state === 'aim'); await swing(page); await stopped(page);
  ok(`${T}: a bay shot still plays and gives launch data`, await page.evaluate(() => __ci.CLUBI.last && __ci.CLUBI.last.carry > 50 && __ci.CLUBI.direct));
  await page.evaluate(() => document.getElementById('ciBack').click()); await page.evaluate(() => __ci.go('sauna')); await page.evaluate(() => { __ci.saunaSit(); __ci.saunaLadle(); });
  ok(`${T}: the sauna still works (heat, steam, hiss) without the model`, await page.evaluate(() => __ci.sauna.heat > 55 && __ci.CLUBI.steamBursts >= 1));
  ok(`${T}: no page errors`, errors.length === 0, errors.slice(0, 3)); await ctx.close();
}

const rectOf = (page, sels) => page.evaluate(sels => sels.map(s => [...document.querySelectorAll(s)].filter(e => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return !e.hidden && c.display !== 'none' && c.visibility !== 'hidden' && +c.opacity > .05 && r.width > 1 && r.height > 1 && !e.closest('[hidden], .hidden') && !e.hasAttribute('data-mq-hold'); }).map(e => { const r = e.getBoundingClientRect(); return { s: s + (e.id ? '' : ':' + (e.textContent || '').trim().slice(0, 8)), l: r.left, t: r.top, r: r.right, b: r.bottom }; })).flat(), sels);
const overlaps = (rs, tol = 1) => { const o = []; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > tol && Math.min(a.b, b.b) - Math.max(a.t, b.t) > tol) o.push(a.s + ' x ' + b.s); } return o; };
const inside = (rs, w, h) => rs.filter(r => r.l < -1 || r.t < -1 || r.r > w + 1 || r.b > h + 1).map(r => r.s);
async function layout(browser, vp, ts) {
  const T = `layout ${vp}/${ts}`, [w, h] = VIEWS[vp]; const { ctx, page, errors } = await open(browser, vp, { ts }); await nr(page, true); await enter(page);
  const shotN = (pg, n) => (ts === 'normal' ? shot(pg, n) : null); // (screenshots at Normal text only)
  const ctl = ['#ciTop #ciBack', '#ciTop #ciTitle', '#ciTop #ciZoom', '#ciNav button', '#ciInfo', '#ciLaunch', '#ciSauna', '#ciBubble', '#meterWrap', '.tbtn', '#ciPills button'];
  const check = async (what, extra = []) => { await page.waitForTimeout(450); const rs = await rectOf(page, ctl.concat(extra)); const ov = overlaps(rs), out = inside(rs, w, h);
    const small = await page.evaluate(() => [...document.querySelectorAll('#ciUI button, #ciDoor')].filter(b => { const r = b.getBoundingClientRect(), c = getComputedStyle(b); return r.width > 1 && c.display !== 'none' && c.visibility !== 'hidden' && !b.closest('[hidden]') && (r.height < 43.5 || r.width < 43.5); }).map(b => b.textContent.trim().slice(0, 12)));
    ok(`${T}: ${what}: no overlap, nothing off screen, targets 44 px (${rs.length} boxes)`, !ov.length && !out.length && !small.length, { ov, out, small }); };
  await check('lobby with Daisy', []); await page.evaluate(() => { document.getElementById('ciBubble').hidden = true; });
  await check('lobby'); await shotN(page, `lobby-${vp}-${ts}`);
  await page.evaluate(() => __ci.go('bay1')); await check('bay menu', ['#ciPanel .panel']);
  const fitsPanel = await page.evaluate(() => { const p = document.querySelector('#ciPanel .panel'); const r = p.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top >= -1 && r.width <= innerWidth + 1; }); ok(`${T}: bay menu panel fits the screen (it scrolls inside if needed)`, fitsPanel);
  await page.evaluate(() => { const p = document.querySelector('#ciPanel [data-act=mode][data-mode=range]'); p.click(); document.querySelector('#ciPanel [data-act=start]').click(); }); await page.waitForFunction(() => G.state === 'aim'); await page.evaluate(() => { document.getElementById('swingTut') && (document.getElementById('swingTut').style.display = 'none'); });
  await check('bay aiming', ['#msg']); await shotN(page, `bay-aim-${vp}-${ts}`);
  await swing(page); await stopped(page); await page.evaluate(() => { document.getElementById('msg').style.opacity = 0; });
  await check('bay launch data'); await shotN(page, `bay-launch-${vp}-${ts}`);
  await page.evaluate(() => { __ci.CLUBI.zoomed = !__ci.CLUBI.zoomed; }); await check('bay (the other zoom)');
  await page.evaluate(() => document.getElementById('ciBack').click()); await page.evaluate(() => __ci.go('sauna')); await page.evaluate(() => { __ci.saunaSit(); __ci.saunaLadle(); }); await page.waitForTimeout(1500);
  { await page.waitForTimeout(1500); const fr = await page.evaluate(() => { const o = {}, cam = __ci.CLUBI.cam; cam.updateMatrixWorld(true); const v = new THREE.Vector3(); for (const n of ['daisy', 'paul']) { __ci.CLUBI.by[n].getWorldPosition(v); const q = v.clone().project(cam); o[n] = [+q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2)]; } const q = __ci.CLUBI.sa.steamAt.clone().project(cam); o.steam = [+q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2)]; return o; });
    ok(`${T}: the sauna framing keeps Daisy, Paul and the steam on screen (${JSON.stringify(fr)})`, Object.values(fr).every(q => Math.abs(q[0]) < .98 && Math.abs(q[1]) < .98 && q[2] < 1), fr); }
    await check('sauna (sitting, ladled)'); await shotN(page, `sauna-${vp}-${ts}`);
  // on the tee of hole 1 the Enter button keeps clear of the round controls
  await page.evaluate(() => { document.getElementById('ciBack').click(); document.getElementById('ciBack').click(); }); await page.evaluate(() => { setLen('back9'); document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim');
  await page.waitForFunction(() => !document.getElementById('ciDoor').classList.contains('hidden'), null, { timeout: 20000 }); await page.evaluate(() => { const t = document.getElementById('swingTut'); if (t) t.style.display = 'none'; }); await page.waitForTimeout(500);
  { const rs = await rectOf(page, ['#ciDoor', '.tbtn', '#tl', '#tr', '#meterWrap', '#msg', '#drinkBtn', '#golfMenuBtn', '#bagBtn']); const ov = overlaps(rs).filter(x => /ciDoor/.test(x)), out = inside(rs, w, h);
    ok(`${T}: the tee's door button is clear of the round controls (${rs.length} boxes)`, !ov.length && !out.length, { ov, out }); }
  await shotN(page, `door-${vp}-${ts}`);
  ok(`${T}: no page errors`, errors.length === 0, errors.slice(0, 3)); await ctx.close();
}

(async () => {
  const browser = await chromium.launch({ args: ARGS }); const which = only('CH_ONLY', ['func', 'family', 'fallback', 'layout']);
  try {
    if (which.includes('func')) await func(browser);
    if (which.includes('family')) await family(browser);
    if (which.includes('fallback')) await fallback(browser);
    if (which.includes('layout')) for (const vp of only('CH_VIEWS', ['p390', 'l844'])) for (const ts of only('CH_SIZES', ['normal', 'large', 'xl'])) await layout(browser, vp, ts);
  } finally { await browser.close(); }
  const bad = results.filter(r => !r.pass).length; console.log(`\n${results.length - bad}/${results.length} passed`); process.exit(bad ? 1 : 0);
})();
