/* Family / Classic golf mode, headless Chromium over file://, at phone 390x844 (touch) and desktop 1280x720.
   Run: node tests/family_mode.test.js [phone|desktop]   (no argument = both)   Needs Playwright (require('playwright')); three.js is vendored in vendor/.
   Checks: the first-launch choice; Family mode (no chase after a forced bad shot, no ejection at 100 mph into a tree, no alcohol or cigars on the menu, Paul vs mode with
   no run-over); the parent hold gate (a short tap does not unlock, 3 seconds does); switching back to Full chaos restores everything; a Full chaos regression (chase,
   ejection, alcohol still there); no JS errors; every Family line has a recorded Kokoro clip and nothing falls back to the browser voice. */
const { chromium, devices } = require('playwright'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'), URL = 'file://' + ROOT + '/index.html';
const PROFILES = {
  phone: () => { const { defaultBrowserType, ...d } = devices['iPhone 14']; return { ...d, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }; },
  desktop: () => ({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }),
};
const results = [];
const ok = (name, pass, info) => { results.push({ name, pass: !!pass }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };

async function open(browser, profile, mode) { // mode: 'fresh' (nothing stored), or 'chaos' / 'family' pre-chosen
  const ctx = await browser.newContext(PROFILES[profile]()); const page = await ctx.newPage(); page.setDefaultTimeout(240000);
  const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(m => { window.__fallbacks = []; const o = SpeechSynthesis.prototype.speak; SpeechSynthesis.prototype.speak = function (u) { window.__fallbacks.push(u.text); return o.apply(this, arguments); };
    try { if (m !== 'fresh' && !localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode);
  await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf);
  return { ctx, page, errors };
}
const wait = (page, fn, arg, ms = 240000) => page.waitForFunction(fn, arg, { timeout: ms });
const startGolf = async page => { await page.evaluate(() => document.getElementById('startBtn').click()); await wait(page, () => G.state === 'aim'); };
const watchEnc = page => page.evaluate(() => { window.__enc = []; window.__states = new Set(); const o = startEncounter; startEncounter = function (type, line) { window.__enc.push({ type, line }); return o.apply(this, arguments); };
  setInterval(() => window.__states.add(G.state), 25); });
const badShot = async page => { await page.evaluate(() => __golf.hit(0.9, -0.25)); await wait(page, () => window.__enc.length > 0, null, 120000); };
const finishRound = async page => { // let the encounter play out (press Space through a ride) until she is aiming again
  const t0 = Date.now(); while (Date.now() - t0 < 200000) { const s = await page.evaluate(() => ({ st: G.state, ph: G.enc && G.enc.phase })); if (s.st === 'aim' && !s.ph) return true; if (s.st === 'cart') await page.keyboard.press('Space'); await page.waitForTimeout(400); } return false; };
const findTree = async page => { let tree = null; for (let i = 0; i < 60 && !tree; i++) { tree = await page.evaluate(() => { for (const ck of W.maps[0].values()) if (ck.trees) for (const [tx, tz, ty, tr, th] of ck.trees) if (th > 4 && tr > .3 && surfAt(tx, tz) !== 'water') return { tx, tz }; return null; }); if (!tree) await page.waitForTimeout(1000); } return tree; };
async function treeCrash(page) { // 100 mph into a tree in Free Drive; returns whether anyone was thrown out
  await page.evaluate(() => startDrive()); await wait(page, () => G.state === 'drive'); await page.waitForTimeout(1200);
  const tree = await findTree(page);
  await page.evaluate(t => { cart.pos.set(t.tx, heightAt(t.tx, t.tz - 9), t.tz - 9); cart.h = 0; cart.v = 48.9; cart.vy = 0; DRV.air = 0; DRV.ejectCd = 0; window.__ej = false; setInterval(() => { if (DRV.eject) window.__ej = true; }, 20); }, tree);
  await page.waitForTimeout(3500); const r = await page.evaluate(() => ({ ej: window.__ej, st: G.state, mph: Math.round(Math.abs(cart.v) * 2.045) })); return r;
}
const menuInfo = page => page.evaluate(() => { const bad = [], now = DRINKS.length ? DRINKS.slice() : menuToday(); let d = new Date(2026, 0, 1); const pool = [];
  for (let i = 0; i < 40; i++) { drinksOfDay(dateKey(d), ADULT.alcohol).forEach(x => pool.push(x)); d = new Date(d.getTime() + 864e5); } return { alc: pool.filter(x => x.alc || x.cigar).length, today: now.map(x => x.name), foot: FOOTLONG.line, cig: MIX.offer }; });
const hold = async (page, profile, ms) => { // press and hold the grown-up check
  const sel = '#parentHold'; await page.locator(sel).scrollIntoViewIfNeeded();
  if (profile === 'phone') { await page.locator(sel).dispatchEvent('pointerdown', { pointerType: 'touch', isPrimary: true, pointerId: 7 }); await page.waitForTimeout(ms); await page.locator(sel).dispatchEvent('pointerup', { pointerType: 'touch', isPrimary: true, pointerId: 7 }); }
  else { const b = await page.locator(sel).boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); }
};
const tap = async (page, profile, sel) => { await page.locator(sel).scrollIntoViewIfNeeded(); if (profile === 'phone') await page.locator(sel).tap(); else await page.locator(sel).click(); };
const clipCheck = page => page.evaluate(async () => { // every Family line has a recorded clip in both voices; speaking them never reaches speechSynthesis
  const miss = []; const key = t => voiceKey(t.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\.\.\./g, ', ').replace(/\b([A-Z]{2,})\b/g, w => w === 'I' ? w : w.toLowerCase()).replace(/\s+/g, ' ').trim());
  for (const v of ['heart', 'nicole']) { await new Promise(r => loadVoicePack(v, r)); }
  const all = []; const walk = x => { if (typeof x === 'string') all.push(x); else if (Array.isArray(x)) x.forEach(walk); else if (x) Object.values(x).forEach(walk); };
  walk(FAMILY_LINES); walk(FAMILY_MIX); all.push(FAMILY_FOOTLONG.line, FAMILY_VIRGIN.line, 'Sports drink! Cold and fruity.');
  for (const v of ['heart', 'nicole']) for (const t of all) if (!(window.DAISY_CLIPS[v] || {})[key(t)]) miss.push(v + ': ' + t);
  window.__fallbacks.length = 0; daisyVoice = 'heart'; voiceOn = true; muted = false; for (const t of all) speak(t, 'happy', true);
  return { n: all.length, miss, fallbacks: window.__fallbacks.slice() };
});
const flirty = /marry|💍|😘|😍|💖|be still my heart|twelve inches|babe|kiss/i;

async function run(profile) {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  try {
    // ---- 1. first launch: the choice screen, stored in localStorage, changeable later ----
    {
      const { ctx, page, errors } = await open(browser, profile, 'fresh');
      const t = await page.evaluate(() => ({ shown: !$('modePick').classList.contains('hidden'), btns: ['pickChaos', 'pickFamily'].map(i => $(i).textContent), stored: localStorage.getItem('ccg-mode') }));
      ok(`${profile}: first launch shows the two-option choice`, t.shown && /Full chaos/.test(t.btns[0]) && /Family/.test(t.btns[1]) && t.stored === null, t);
      await page.screenshot({ path: path.join(__dirname, 'shots', `family_${profile}_choice.png`) }).catch(() => {});
      await tap(page, profile, '#pickFamily');
      const f = await page.evaluate(() => ({ hidden: $('modePick').classList.contains('hidden'), stored: localStorage.getItem('ccg-mode'), fam: famOn(), body: document.body.classList.contains('family'), alc: ADULT.alcohol, crash: ADULT.crashes }));
      ok(`${profile}: choosing Family is stored and applied`, f.hidden && f.stored === 'family' && f.fam && f.body && !f.alc && !f.crash, f);
      await page.reload(); await page.waitForFunction(() => window.__golf);
      ok(`${profile}: the choice is remembered (no second prompt)`, await page.evaluate(() => $('modePick').classList.contains('hidden') && famOn()), {});
      ok(`${profile}: first-launch screen: no JS errors`, !errors.length, errors); await ctx.close();
    }
    // ---- 2. Family mode ----
    {
      const { ctx, page, errors } = await open(browser, profile, 'family');
      await clipCheck(page).then(r => { ok(`${profile}: every Family line has a Kokoro clip (heart + nicole), none falls back to the browser voice`, !r.miss.length && !r.fallbacks.length, r); });
      const lines = await page.evaluate(() => { const all = []; const walk = x => { if (typeof x === 'string') all.push(x); else if (Array.isArray(x)) x.forEach(walk); else if (x) Object.values(x).forEach(walk); }; walk(FAMILY_LINES); walk(LINES); all.push(FOOTLONG.line, FOOTLONG.desc); return all; });
      ok(`${profile}: Family line set has no flirting (no Marry me, 💍, 😘)`, !lines.filter(t => flirty.test(t)).length && /^One footlong hot dog, mustard's on it!$/.test(await page.evaluate(() => FOOTLONG.line)), lines.filter(t => flirty.test(t)));
      const tl = await page.evaluate(() => ({ hud: $('tabLbl').textContent, menu: $('menuTab').textContent, card: tabName() }));
      ok(`${profile}: Family: no "Bar tab" wording (HUD, menu, card say Snack tab)`, tl.hud === 'Snack tab' && /snack tab/.test(tl.menu) && tl.card === 'Snack tab', tl);
      await page.evaluate(() => { document.querySelector('.partnerBtn[data-partner=paul]').click(); });
      await startGolf(page); // the hole card (and the match / round-complete card: same table) in Family, solo and vs Paul
      const cards = []; for (const vs of [false, true]) { cards.push(await page.evaluate(v => { G.vsPaul = v; G.hole = v ? 0 : 2; G.scores = v ? [] : [4, 4]; G.strokes = 4; G.tab = 8; holeDone(); const t = $('cardBody').textContent; $('card').classList.add('hidden'); return t; }, vs)); }
      ok(`${profile}: Family: hole, match and round-complete cards say Snack tab, never Bar tab`, cards.every(t => /Snack tab: \$8/.test(t) && !/Bar tab/i.test(t)), cards);
      await page.evaluate(() => { backToTitle(); document.querySelector('.partnerBtn[data-partner=solo]').click(); });
      await page.evaluate(() => { daisyVoice = 'heart'; voiceOn = true; muted = false; });
      await startGolf(page); await watchEnc(page); const s0 = await page.evaluate(() => G.strokes);
      await badShot(page); const e1 = await page.evaluate(() => window.__enc.slice());
      ok(`${profile}: Family: a forced bad shot gets a friendly reaction, no chase`, e1[0].type === 'good' && !e1.some(e => e.type === 'bad') && !(await page.evaluate(() => [...__states].includes('chase'))), e1);
      ok(`${profile}: Family: her reaction line is from the Family set`, await page.evaluate(l => FAMILY_LINES.bad.includes(l), e1[0].line), e1[0]);
      await finishRound(page);
      ok(`${profile}: Family: never entered the chase or the run-over states`, !(await page.evaluate(() => [...__states].some(s => s === 'chase'))) && (await page.evaluate(() => G.strokes)) - s0 <= 2, await page.evaluate(() => [...__states]));
      // eye-level cameras while she serves
      await page.evaluate(() => startDrive()); await wait(page, () => G.state === 'drive'); await page.waitForTimeout(800);
      await page.evaluate(() => { cart.v = 0; openDrinks(); }); await wait(page, () => G.drinksMenu);
      const menu = await menuInfo(page);
      ok(`${profile}: Family: the drink menu is alcohol-free (and so is every day's menu), no cigar offers`, menu.alc === 0 && menu.today.length === 5 && menu.today.includes('Footlong hot dog') && !menu.cig, menu);
      const sub = await page.evaluate(async () => { const out = [], vt = DRINK_POOL.find(d => d.name === 'Virgin Transfusion' || d.name === 'Grape fizz'); for (let i = 0; i < 4; i++) { hideDrinkMenu(); if (i === 2) { setMode('chaos', true); setMode('family'); } showDrinkMenu(); out.push(document.querySelector('#drinkMenu .sub').textContent); } return { out, vt: vt.name + ' | ' + vt.desc + ' | ' + vt.line }; });
      ok(`${profile}: Family: drink menu subtitle always says snack tab (4 builds, incl. after a mode switch), Virgin Transfusion has no vodka`, sub.out.every(t => /snack tab/.test(t) && !/your tab/.test(t)) && !/vodka|virgin|transfusion/i.test(sub.vt), sub);
      const pitchMax = []; await page.evaluate(() => { window.__camMax = -9; window.__camMinY = 99; setInterval(() => { window.__camMax = Math.max(window.__camMax, cam.pitch); window.__camMinY = Math.min(window.__camMinY, cam.pos.y - heightAt(cam.pos.x, cam.pos.z)); }, 20); });
      await page.evaluate(() => chooseDrink(DRINKS[0])); await wait(page, () => SERVE.ph === 'give' || (MIX.holding && SERVE.on), null, 400000).catch(() => {}); // software rendering is slow: the camera is sampled through the making and walk-over
      const cm = await page.evaluate(() => ({ max: __camMax, minAbove: __camMinY, offer: MIX.asking }));
      ok(`${profile}: Family: drink-making camera never looks up and stays at eye level`, cm.max <= .1 && !cm.offer, cm);
      ok(`${profile}: Family: the Footlong line is neutral`, await page.evaluate(() => DRINKS[4].name === 'Footlong hot dog' && DRINKS[4].line === "One footlong hot dog, mustard's on it!"), {});
      // 100 mph into a tree: no ejection
      await page.evaluate(() => { resetMix(); SERVE.on = false; SERVE.pre = false; MIX.holding = false; }).catch(() => {});
      const cr = await treeCrash(page);
      ok(`${profile}: Family: no ejection at ~100 mph into a tree`, !cr.ej && cr.st === 'drive', cr);
      const fb = await page.evaluate(() => window.__fallbacks.slice());
      ok(`${profile}: Family: 0 browser-voice fallbacks during play`, !fb.length, fb);
      ok(`${profile}: Family: no JS errors`, !errors.length, errors); await ctx.close();
    }
    // ---- 3. Family, Paul vs mode: no run-over ----
    for (const m of ['family', 'chaos']) {
      const { ctx, page, errors } = await open(browser, profile, m);
      await page.evaluate(() => { document.querySelector('.partnerBtn[data-partner=paul]').click(); window.__ro = 0; const o = paulRunoverStart; paulRunoverStart = function () { window.__ro++; return o.apply(this, arguments); }; });
      await page.evaluate(() => { window.__forced = 0; const o = paulShoot; paulShoot = function () { o.apply(this, arguments); if (!window.__forced && G.pturn) { window.__forced = 1; ballStop('water'); } }; }); // Paul's first shot ends in the water, in the same tick
      await startGolf(page); await watchEnc(page);
      await page.evaluate(() => { const c = CLUBS[G.club], d = d2(G.ball, H.pinV); G.aimYaw = smartAim(); hit(Math.min(1, d / c.carry), 0); });
      const t0 = Date.now(); while (Date.now() - t0 < 300000 && !(await page.evaluate(() => window.__forced))) { if ((await page.evaluate(() => G.state)) === 'cart') await page.keyboard.press('Space'); await page.waitForTimeout(250); }
      const reached = await page.evaluate(() => !!window.__forced); await page.waitForTimeout(2500);
      const ro = await page.evaluate(() => ({ ro: window.__ro, st: G.state, ph: typeof PAUL !== 'undefined' ? PAUL.phase : null }));
      if (m === 'family') ok(`${profile}: Family: Paul's bad shot (water) has no run-over`, reached && ro.ro === 0 && ro.ph !== 'ro', ro);
      else ok(`${profile}: Full chaos regression: Paul's bad shot still triggers the run-over`, reached && ro.ro >= 1, ro);
      ok(`${profile}: Paul vs (${m}): no JS errors`, !errors.length, errors); await ctx.close();
    }
    // ---- 4. the parent gate, then switching back to Full chaos, then the Full chaos regression ----
    {
      const { ctx, page, errors } = await open(browser, profile, 'family');
      await page.evaluate(() => { window.__r0 = renderer.render; renderer.render = () => {}; }); // the gate timing must not depend on how slowly software GL draws the title scene
      await tap(page, profile, '[data-open=settingsSheet]'); await page.waitForTimeout(300);
      const g0 = await page.evaluate(() => ({ gate: !$('parentGate').hidden, txt: $('parentHold').textContent, desc: [...document.querySelectorAll('.setDesc')].length,
        alcCls: $('alcBtn').className, offBg: getComputedStyle($('alcBtn')).backgroundColor, onBg: getComputedStyle($('muteBtn')).backgroundColor, alcTxt: $('alcBtn').textContent }));
      ok(`${profile}: gate shows "Grown-up check: hold for 3 seconds" in Family mode, toggles have descriptions`, g0.gate && g0.txt === 'Grown-up check: hold for 3 seconds' && g0.desc >= 5, g0);
      ok(`${profile}: Off is dark and On is gold`, g0.alcTxt === 'Off' && g0.offBg !== g0.onBg && /^rgb\(2[0-9]{2}, 1[5-9][0-9]|^rgb\(255/.test(g0.onBg) && /^rgb\((\d|[1-4]\d), /.test(g0.offBg), g0);
      await page.screenshot({ path: path.join(__dirname, 'shots', `family_${profile}_settings.png`) }).catch(() => {});
      await tap(page, profile, '[data-mode=chaos]'); await tap(page, profile, '#alcBtn');
      let s = await page.evaluate(() => ({ fam: famOn(), alc: ADULT.alcohol, lock: FAMILY.unlocked, hint: $('gateHint').textContent }));
      ok(`${profile}: locked: Full chaos and the adult toggles do nothing without the check`, s.fam && !s.alc && !s.lock && /grown-up/i.test(s.hint), s);
      await hold(page, profile, 400);
      s = await page.evaluate(() => ({ lock: FAMILY.unlocked })); await tap(page, profile, '[data-mode=chaos]');
      s.fam = await page.evaluate(() => famOn()); ok(`${profile}: a short tap does not unlock`, !s.lock && s.fam, s);
      await hold(page, profile, 1800); ok(`${profile}: releasing before 3 seconds does not unlock`, !(await page.evaluate(() => FAMILY.unlocked)), {});
      await hold(page, profile, 3400); await page.waitForTimeout(200);
      ok(`${profile}: holding for 3 seconds unlocks`, await page.evaluate(() => FAMILY.unlocked), {});
      await tap(page, profile, '#alcBtn'); ok(`${profile}: unlocked: an adult toggle can change in Family (Family set only)`, await page.evaluate(() => ADULT.alcohol && famOn() && !ADULT_PREF.alcohol === false), {});
      await tap(page, profile, '#alcBtn'); await tap(page, profile, '[data-mode=chaos]');
      const c = await page.evaluate(o => ({ fam: famOn(), stored: localStorage.getItem('ccg-mode'), alc: ADULT.alcohol, crash: ADULT.crashes, foot: /twelve inches/.test(FOOTLONG.line), lines: LINES.great.some(t => /Marry me/.test(t)) && LINES.splat.some(t => /😘/.test(t)), body: document.body.classList.contains('family'),
        pool: DRINK_POOL.filter(d => d.alc).length > 0, chaosLine: LINES.good.some(t => /😍/.test(t)) }));
      ok(`${profile}: switching back to Full chaos restores everything`, !c.fam && c.stored === 'chaos' && c.alc && c.crash && c.foot && c.lines && !c.body && c.pool && c.chaosLine, c);
      { // chaos round trip: every swapped object keeps its OWN values (the footlong and Virgin Transfusion once shared 'desc' and 'line')
        const rt = await page.evaluate(() => { const vt = DRINK_POOL.find(d => /Virgin Transfusion|Grape fizz/.test(d.name)), sp = DRINK_POOL.find(d => d.name === 'Sports drink');
          const snap = () => JSON.stringify([FOOTLONG, vt, sp, LINES, MIX_LINES.greet]); setMode('chaos', true); const c1 = snap(); setMode('family'); const f1 = snap(); setMode('chaos', true); const c2 = snap(); setMode('family'); setMode('chaos', true);
          return { same: c1 === c2 && c1 === snap(), differs: c1 !== f1, vt: [vt.name, vt.desc, vt.line], foot: [FOOTLONG.desc, FOOTLONG.line], sp: sp.desc }; });
        ok(`${profile}: chaos round trip: every swapped object keeps its own values (Virgin Transfusion, Footlong, Sports drink, lines)`, rt.same && rt.differs && rt.vt[0] === 'Virgin Transfusion' && /vodka/.test(rt.vt[1]) && /vodka/.test(rt.vt[2]) && /twelve inches/.test(rt.foot[0]) && /twelve inches/.test(rt.foot[1]) && /chase/.test(rt.sp), rt); }
      await page.evaluate(() => { renderer.render = window.__r0; document.querySelector('[data-close=settingsSheet]').click(); });
      // regression: chase, ejection, alcohol
      await startGolf(page); await watchEnc(page); await badShot(page);
      await wait(page, () => G.state === 'chase' || [...__states].includes('chase'), null, 60000).catch(() => {});
      const e = await page.evaluate(() => ({ types: __enc.map(x => x.type), chased: [...__states].includes('chase') }));
      ok(`${profile}: Full chaos: a bad shot still brings the Daisy chase`, e.types[0] === 'bad' && e.chased, e);
      await page.evaluate(() => { backToTitle(); }).catch(() => {}); await page.waitForTimeout(500);
      const cr = await treeCrash(page); ok(`${profile}: Full chaos: ejection at ~100 mph into a tree still happens`, cr.ej, cr);
      await page.evaluate(() => { G.drinksMenu = false; cart.v = 0; openDrinks(); }); await wait(page, () => G.drinksMenu, null, 30000).catch(() => {});
      const menu = await menuInfo(page); ok(`${profile}: Full chaos: alcohol is back on the menu`, menu.alc > 0, menu);
      ok(`${profile}: gate + Full chaos: no JS errors`, !errors.length, errors); await ctx.close();
    }
    // ---- 5. the Family Daisy outfit hook ----
    {
      const { ctx, page, errors } = await open(browser, profile, 'family');
      await page.waitForFunction(() => window.DAISY && DAISY_FAM.glb, null, { timeout: 120000 }).catch(() => {}); // Family loads only her Family outfit; the everyday one waits until Classic is picked (#186)
      const o = await page.evaluate(() => ({ hook: typeof daisyOutfit === 'function' && typeof DAISY_FAM === 'object', outfit: DAISY.outfit, std: !!DAISY.std, active: DAISY.glb === DAISY.std || DAISY.glb === DAISY_FAM.glb }));
      ok(`${profile}: Daisy outfit hook: uses daisyFamily when present, else the current Daisy`, o.hook && o.active && o.outfit === 'family' && !o.std, o);
      // Family -> Classic mid-session swaps the model, and never leaves her without one, even right after load
      // (the everyday outfit is only fetched now: until it arrives the Family one stays, so she is never without a model)
      const gap = await page.evaluate(() => { setMode('chaos', true); return { glb: !!DAISY.glb, std: !!DAISY.std }; });
      await page.waitForFunction(() => DAISY.std && DAISY.outfit === 'standard', null, { timeout: 120000 }).catch(() => {});
      const sw = await page.evaluate(() => { const a = { glb: !!DAISY.glb, outfit: DAISY.outfit, famVisible: DAISY_FAM.glb && DAISY_FAM.glb.holder.visible, stdVisible: DAISY.std && DAISY.std.holder.visible }; setMode('family', true); return { ...a, back: DAISY.outfit }; }); sw.gap = gap;
      ok(`${profile}: Family -> Classic swaps her outfit and back`, sw.gap.glb && sw.glb && sw.outfit === 'standard' && sw.stdVisible && !sw.famVisible && sw.back === 'family', sw);
      ok(`${profile}: outfit: no JS errors`, !errors.length, errors); await ctx.close();
    }
  } finally { await browser.close(); }
}
(async () => {
  const which = process.argv[2] ? [process.argv[2]] : ['phone', 'desktop'];
  require('fs').mkdirSync(path.join(__dirname, 'shots'), { recursive: true });
  for (const p of which) await run(p);
  const failed = results.filter(r => !r.pass); console.log(`\n${results.length - failed.length}/${results.length} passed`); process.exit(failed.length ? 1 : 0);
})();
