/* One message layer (#165), headless Chromium over file://. Run: node tests/msg_queue.test.js   (MQ_ONLY=aim,drive  MQ_VIEWS=p375  MQ_MODES=chaos  narrow the run; MQ_SHOTS=<dir> saves a screenshot per context)
   For each context (course aim / flight / Daisy's encounter / chase, Free Drive, boat + fishing, island, gardens, guided hole), each phone and desktop size and each mode (Classic = chaos, Family):
   fires Daisy's line + a goal toast + a banner + a tutorial tip + "New best!" + the fishing coach (where it applies) together, then checks:
     - no two visible message boxes overlap each other or a touch control (sampled every 60 ms after a 0.25 s settle)
     - a critical banner ("Too late!") fired in the middle of it is on screen within 0.3 s
     - every queued toast / New best shows exactly once and the queue drains. */
const { chromium } = require('playwright'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL = 'file://' + ROOT + '/index.html', SHOTS = process.env.MQ_SHOTS || '';
const VIEWS = { p375: [375, 667, 1], p390: [390, 844, 1], l844: [844, 390, 1], d1280: [1280, 720, 0] };
const only = k => (process.env[k] || '').split(',').filter(Boolean);
const CONTEXTS = ['aim', 'flight', 'encounter', 'chase', 'drive', 'boat', 'island', 'gardens', 'guided'];
const results = []; const ok = (name, pass, info) => { results.push(pass); console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };

// everything that can carry a message, and what must stay clear of it
const MSG_EL = ['#msg', '#hcNote', '#bubble', '#pbubble', '#gdBubble', '#guideTip', '#swingTut', '#fishCoach', '#flyHint', '#hcHint', '#chToast', '#progToast'];
const CTL_EL = ['#touch .tbtn', '#joyBase'];

async function setup(page, ctx, mode) {
  await page.evaluate(async ([ctx, mode]) => {
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    try { localStorage.removeItem('ccg-fish-tut'); } catch (e) {}
    if (ctx === 'aim' || ctx === 'flight' || ctx === 'encounter' || ctx === 'chase') {
      document.getElementById('startBtn').click(); while (G.state !== 'aim') await sleep(100); await sleep(500);
      if (ctx === 'flight') { hit(.5, 0); }
      if (ctx === 'encounter') { startEncounter('good', 'Nice shot, hon!'); }
      if (ctx === 'chase') { startEncounter(mode === 'family' ? 'good' : 'bad', 'Uh oh'); }
    } else if (ctx === 'drive' || ctx === 'boat') {
      startDrive(); await sleep(500); if (typeof HC !== 'undefined') HC.reset();
      if (ctx === 'boat') { cart.pos.set(500, H.seaY, 340); cart.h = Math.PI / 2; cart.v = 0; cart.vy = 0; enterBoat(0); await sleep(300); if (!DRV.boat) DRV.boat = true; FT.seen = false; FT.on = true; FT.fail = false; Object.assign(DRV.fish, { phase: 'wait', t: 1, ten: .4, dist: 12, slack: 0, reel: .3, target: cart.pos.clone().add(new V3(6, 0, 6)) }); }
    } else if (ctx === 'island') {
      if (typeof siReset === 'function') siReset(); startDrive(); await sleep(500); siLoadIsle(); await sleep(300); FL.on = false; FL.k = 0; FL.e = 0; flWings.visible = false; SIP.script = false; siMakeFigs(); siGreetEnd(); SIP.leiOn = true; SIP.holed = false; siStartHole(); await sleep(600);
    } else if (ctx === 'gardens') {
      if (typeof volcStartHole !== 'function') throw new Error('no gardens'); startDrive(); await sleep(300); volcEnter(); await sleep(1500);
    } else if (ctx === 'guided') {
      document.getElementById('guidedGo').click(); while (G.state !== 'aim') await sleep(100); await sleep(600);
    }
  }, [ctx, mode]);
}
// the combination: Daisy line, goal toast, banner, tutorial tip(s), New best, fishing coach
const FIRE = ctx => {
  const T = performance.now();
  try { if (G.state === 'drive' && !SI.on) { /* Daisy rides along */ } } catch (e) {}
  const say_ = (typeof SIP !== 'undefined' && SI.on) ? () => floSay(FLO_LINES.hold, 6) : () => say('Wow, what a day for it!', 6);
  say_();
  if (typeof GD !== 'undefined' && GD.on !== false && ctx === 'gardens' && typeof gdSay === 'function') { try { gdSay('Hole in one? Maybe next time.', 'joke'); } catch (e) {} }
  const t1 = typeof progToast === 'function' ? progToast('🏆 Goal: Test goal', 'Unlocked: A shiny thing') : 0;
  chToast('Unlocked: Paint Shop!', '🎨 Test complete');
  showMsg('Par 4 · 350 yds', 'Fairway ahead', 4);
  showMsg('New best: 3.2s air', '', 2.6);
  try { flyHintShow(); } catch (e) {}
  try { if (ctx === 'boat') { FT.on = true; fishCoachShow && fishCoachShow(); } } catch (e) {}
  return T;
};

async function probe(page, ctx, tag) {
  // in-page sampler: overlaps, toast visibility, critical latency
  await page.evaluate(([MSG, CTL]) => {
    const vis = e => { for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .05 || n.hidden || n.classList.contains('hidden')) return false; } return true; };
    const R = sel => [...document.querySelectorAll(sel)].filter(vis).map(e => ({ id: sel, e, r: e.getBoundingClientRect() })).filter(o => o.r.width > 2 && o.r.height > 2);
    const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
    window.__mq = { bad: [], seen: new Set(), fireT: 0, critAt: 0, critSeen: 0, samples: 0 };
    const S = window.__mq;
    S.timer = setInterval(() => {
      const now = performance.now(); S.samples++;
      const msgs = MSG.flatMap(R), ctls = CTL.flatMap(R);
      for (const m of msgs) { const t = m.e.textContent || ''; if (m.id === '#chToast' || m.id === '#progToast' || (m.id === '#msg' || m.id === '#hcNote') && /New best/.test(t)) S.seen.add(m.id + ':' + t.replace(/\s+/g, ' ').trim().slice(0, 40)); }
      if (S.critAt && !S.critSeen) { for (const m of msgs) if ((m.id === '#msg' || m.id === '#hcNote') && /Too late/.test(m.e.textContent)) S.critSeen = now; }
      if (now - S.fireT < 250 && !S.critAt) return;
      if (S.critAt && now - S.critAt < 250) return;
      for (let i = 0; i < msgs.length; i++) { for (let j = i + 1; j < msgs.length; j++) if (hit(msgs[i].r, msgs[j].r)) S.bad.push(`${msgs[i].id} x ${msgs[j].id}`);
        for (const c of ctls) if (hit(msgs[i].r, c.r)) S.bad.push(`${msgs[i].id} x control ${c.id}`); }
    }, 60);
  }, [MSG_EL, CTL_EL]);
  // fire the combination
  const fireT = await page.evaluate(`(${FIRE.toString()})('${ctx}')`); await page.evaluate(() => { window.__mq.fireT = performance.now(); });
  await page.waitForTimeout(1500);
  // a critical banner in the middle of it all
  await page.evaluate(() => { window.__mq.critAt = performance.now(); showMsg('Too late!', 'Tap SWING while the needle is in the white zone', 2.2); });
  await page.waitForTimeout(600);
  if (SHOTS) { try { require('fs').mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, tag.replace(/\//g, '-') + '.png') }); } catch (e) {} }
  // let the queue drain: the encounter / chase / flight ends first (a toast waits for it), and nothing speaks
  if (ctx === 'boat') await page.evaluate(() => { try { DRV.fish.phase = 'idle'; FT.on = false; FT.seen = true; fishCoachHide(); document.body.classList.remove('fcOn'); } catch (e) {} });
  if (ctx === 'encounter' || ctx === 'chase') await page.evaluate(() => { try { endEncounter(); } catch (e) {} });
  await page.evaluate(() => { try { bubble.until = 0; if (typeof PAUL !== 'undefined') PAUL.pb.until = 0; } catch (e) {} });
  let drained = false; for (let i = 0; i < 160 && !drained; i++) { await page.waitForTimeout(250); drained = await page.evaluate(() => { try { bubble.until = 0; } catch (e) {} return MQ.pending() === 0; }); }
  await page.waitForTimeout(700);
  return page.evaluate(() => { const S = window.__mq; clearInterval(S.timer); const log = MQ.log; const counts = {}; for (const l of log) if (l.act === 'show') counts[l.key] = (counts[l.key] || 0) + 1;
    return { bad: [...new Set(S.bad)], crit: S.critSeen ? S.critSeen - S.critAt : -1, seen: [...S.seen], counts, drained: MQ.pending() === 0, queued: log.filter(l => l.act === 'queue').map(l => l.key), holds: log.filter(l => l.act === 'hold').length, state: G.state, hq: typeof HC !== 'undefined' ? HC.queue.length : -1, shownHC: typeof HC !== 'undefined' ? [...HC.shown] : [] }; });
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  const modes = only('MQ_MODES').length ? only('MQ_MODES') : ['chaos', 'family'], views = only('MQ_VIEWS').length ? only('MQ_VIEWS') : Object.keys(VIEWS), ctxs = only('MQ_ONLY').length ? only('MQ_ONLY') : CONTEXTS;
  for (const mode of modes) for (const vn of views) for (const c of ctxs) {
    const [w, h, t] = VIEWS[vn], tag = `${c}/${mode}/${vn}`;
    if (c === 'chase' && mode === 'family') continue; // Family mode has no chase
    const bctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!t, isMobile: !!t });
    await bctx.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode);
    const page = await bctx.newPage(); page.setDefaultTimeout(120000); const errs = [];
    page.on('pageerror', e => errs.push(String(e.stack || e).slice(0, 200))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) errs.push(m.text().slice(0, 200)); });
    await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
    try {
      await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1000);
      await page.evaluate(() => { const r = __golf.renderer; r.__o = r.render.bind(r); r.render = () => {}; }); // logic only; screenshots re-enable it
      await setup(page, c, mode);
      if (SHOTS) await page.evaluate(() => { __golf.renderer.render = __golf.renderer.__o; });
      const d = await probe(page, c, tag);
      ok(`${tag}: no two message boxes overlap each other or the touch controls`, d.bad.length === 0, d.bad);
      ok(`${tag}: a critical banner is on screen within 0.3 s`, d.crit >= 0 && d.crit <= 300, d.crit);
      const once = Object.entries(d.counts).every(([, n]) => n === 1);
      if (c === 'drive' || c === 'boat') ok(`${tag}: the achievement toast and the goal toast both showed`, (d.seen.some(x => x.startsWith('#chToast:')) || d.shownHC.includes('🏆 Paint Shop unlocked')) && d.seen.some(x => x.startsWith('#progToast:')), { seen: d.seen, state: d.state, hq: d.hq, shownHC: d.shownHC });
      ok(`${tag}: queued toasts all show, exactly once, and the queue drains`, d.drained && once && d.queued.every(k => d.counts[k] === 1), d);
    } catch (e) { ok(`${tag}: ran`, false, String(e.message || e).slice(0, 300)); }
    ok(`${tag}: no page errors`, !errs.length, errs);
    await bctx.close();
  }
  await browser.close(); const f = results.filter(x => !x).length; console.log(f ? `${f} of ${results.length} FAILED` : `ALL ${results.length} PASSED`); process.exit(f ? 1 : 0);
})();
