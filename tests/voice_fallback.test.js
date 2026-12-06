/* Loads the game headless and asserts that no scripted Daisy / Paul line falls back to the browser's robotic speechSynthesis voice.
   Run: node tests/voice_fallback.test.js [GAME_ROOT]   (GAME_ROOT defaults to the repo; point it at a checkout of claude/preview to test all open PRs)
   Needs Playwright (require('playwright')) and, if the CDNs are blocked, the repo's vendor/three (or $CCG_THREE for an old checkout). */
const { chromium } = require('playwright'); const path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const { threePath } = require('./three_path');
const TABLES = ['LINES','MIX_LINES','DMG_LINES','RIDE_LINES','EJ_LINES','EJ_CRAWL','RIDE_CHAT','HELP_LINES','FISH_COACH_LINES','FLY_LINES','PAUL_LINES','PAUL_RIDE','RO_LINES','RANGE_LINES','FAMILY_LINES','FAMILY_MIX'];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage(), errors = [];
  await p.route('**/*', r => {
    const u = r.request().url();
    if (/three(\.min)?\.js/.test(u) && /r128|three@0\.128/.test(u) && !/GLTF/.test(u)) return r.fulfill({ path: threePath(root, 'three'), contentType: 'text/javascript' });
    if (/GLTFLoader/.test(u)) return r.fulfill({ path: threePath(root, 'gltf'), contentType: 'text/javascript' });
    return u.startsWith('file:') ? r.continue() : r.abort();
  });
  p.on('crash', () => console.log('PAGE CRASH')); p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(m => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, process.env.CCG_MODE === 'family' ? 'family' : 'chaos'); // CCG_MODE=family runs the whole check in Family mode
  await p.addInitScript(() => { window.__fallbacks = []; const o = SpeechSynthesis.prototype.speak; SpeechSynthesis.prototype.speak = function (u) { window.__fallbacks.push(u.text); return o.apply(this, arguments); }; });
  await p.goto('file://' + root + '/index.html'); await p.waitForTimeout(2500);
  const ev = (f, a) => p.evaluate(f, a);
  const take = async label => { const f = await ev(() => { const x = window.__fallbacks.slice(); window.__fallbacks.length = 0; return x; }); return f.map(t => `${label}: ${t}`); };
  let bad = [], total = 0; const log = m => process.env.VERBOSE && console.log(m);
  // 1. every clip pack loads
  for (const v of ['heart', 'nicole']) {
    await ev(v => { loadVoicePack(v); }, v);
    await p.waitForFunction(v => !!(window.DAISY_CLIPS && window.DAISY_CLIPS[v]), v, { timeout: 20000 }).catch(() => bad.push(`voice pack ${v} did not load`));
  }
  await ev(() => { loadPaulVoice(); }); await p.waitForFunction(() => !!window.PAUL_CLIPS, null, { timeout: 15000 }).catch(() => bad.push('Paul voice pack did not load'));
  // 2. a short round and the drinks, for each Daisy voice
  for (const v of ['heart', 'nicole']) {
    log('voice ' + v); await ev(v => { daisyVoice = v; voiceOn = true; muted = false; }, v);
    if (v === 'heart') {
    await ev(() => { if (!document.getElementById('title').classList.contains('hidden')) document.getElementById('startBtn').click(); else startGame(); }); await p.waitForTimeout(800);
      for (let i = 0; i < 4; i++) { await p.keyboard.press('Space'); await p.waitForTimeout(700); }
      bad.push(...await take(v + ' round'));
      await ev(() => { if (typeof startDrive === 'function') startDrive(); }); await p.waitForTimeout(800);
    }
    // drinks: order each one in Free Drive (Daisy's greeting + the drink line), then every line in every table
    const r = await p.evaluate(async ([TABLES, driving]) => { window.__drive = driving;
      const sleep = ms => new Promise(r => setTimeout(r, ms)), bad = [], take = label => { window.__fallbacks.splice(0).forEach(t => bad.push(`${label}: ${t}`)); }; let n = 0;
      const menu = []; if (typeof DRINK_POOL !== 'undefined') menu.push(...DRINK_POOL); else if (typeof menuToday === 'function') menu.push(...menuToday());
      if (typeof FOOTLONG !== 'undefined') menu.push(FOOTLONG); if (typeof CIGARS !== 'undefined') menu.push(...CIGARS);
      for (const d of (window.__drive ? menu : [])) {
        G.drinksMenu = false; if (typeof MIX !== 'undefined') { MIX.active = false; MIX.holding = false; }
        try { openDrinks(); } catch (e) {} await sleep(60); take(`drink menu greeting before "${d.name}"`);
        try { chooseDrink(d); } catch (e) { bad.push('chooseDrink threw ' + e.message); } await sleep(120); n++; take(`drink "${d.name}"`);
      }
      const lines = [], walk = (x, who, tn) => { if (typeof x === 'string') lines.push([x, who]); else if (Array.isArray(x)) x.forEach(y => walk(y, who, tn)); else if (x) for (const k in x) walk(x[k], (tn === 'PAUL_LINES' || tn === 'PAUL_RIDE' || /paul/i.test(k) || (tn === 'RO_LINES' && ['flee', 'wham', 'thanks', 'hid'].includes(k))) ? 'paul' : who, tn); };
      for (const tn of TABLES) { try { walk((0, eval)(tn), 'daisy', tn); } catch (e) {} }
      for (const d of menu) lines.push([d.line, 'daisy']);
      for (const [t, who] of lines) { voiceOn = true; muted = false; (who === 'paul' ? speakPaul : speak)(t); n++; take(`${who} line "${t}"`); }
      return { n, bad };
    }, [TABLES, v === 'heart']);
    log(v + ' done ' + r.n + ' bad ' + r.bad.length); total += r.n; bad.push(...r.bad.map(x => v + ' ' + x));
  }
  // 2b. Flo's pack and her lines (secret island), spoken the way floSay() does
  await ev(() => { loadVoicePack('flo'); }); await p.waitForFunction(() => !!(window.DAISY_CLIPS && window.DAISY_CLIPS.flo), null, { timeout: 20000 }).catch(() => bad.push('voice pack flo did not load'));
  const rf = await p.evaluate(() => { const bad = []; const lines = Object.values(FLO_LINES).flat(); voiceOn = true; muted = false; for (const t of lines) { window.__fallbacks.length = 0; SIP.floNow = true; speak(t); SIP.floNow = false; if (window.__fallbacks.length) bad.push('flo line "' + t + '"'); } return { n: lines.length, bad }; });
  total += rf.n; bad.push(...rf.bad);
  await ev(() => { loadPaulVoice(); }); await p.waitForFunction(() => !!window.PAUL_CLIPS, null, { timeout: 15000 }).catch(() => {});
  const ri = await p.evaluate(() => { const bad = []; const lines = Object.values(IPAUL_LINES); voiceOn = true; muted = false; for (const t of lines) { window.__fallbacks.length = 0; speakPaul(t); if (window.__fallbacks.length) bad.push('Island Paul line "' + t + '"'); } return { n: lines.length, bad }; });
  total += ri.n; bad.push(...ri.bad);
  // 3. Paul as the passenger in Free Drive: everything goes through say(); Paul's own lines use his clips, Daisy-only lines (drink menu, mixing...) her recorded voice
  await ev(() => { daisyVoice = 'heart'; voiceOn = true; muted = false; if (typeof setPax === 'function') setPax('paul'); else G.pax = 'paul'; if (G.state !== 'drive' && typeof startDrive === 'function') startDrive(); G.pax = 'paul'; });
  await p.waitForTimeout(500);
  const rp = await p.evaluate(async TABLES => {
    const sleep = ms => new Promise(r => setTimeout(r, ms)), bad = [], take = label => { window.__fallbacks.splice(0).forEach(t => bad.push(`${label}: ${t}`)); }; let n = 0;
    if (G.pax !== 'paul' || G.state !== 'drive') bad.push(`could not set up Paul as passenger (state ${G.state}, pax ${G.pax})`);
    const menu = []; if (typeof DRINK_POOL !== 'undefined') menu.push(...DRINK_POOL); if (typeof FOOTLONG !== 'undefined') menu.push(FOOTLONG); if (typeof CIGARS !== 'undefined') menu.push(...CIGARS);
    for (const d of menu) {
      G.drinksMenu = false; if (typeof MIX !== 'undefined') { MIX.active = false; MIX.holding = false; }
      try { openDrinks(); } catch (e) {} await sleep(60); take(`Paul passenger: drink menu greeting`);
      try { chooseDrink(d); } catch (e) { bad.push('chooseDrink threw ' + e.message); } await sleep(120); n++; take(`Paul passenger: drink "${d.name}"`);
    }
    const lines = [], walk = x => { if (typeof x === 'string') lines.push(x); else if (Array.isArray(x)) x.forEach(walk); else if (x) Object.values(x).forEach(walk); };
    for (const tn of TABLES) { if (tn === 'IPAUL_LINES') continue; try { walk((0, eval)(tn)); } catch (e) {} } // (Island Paul speaks through speakPaul on the island only)
    for (const d of menu) lines.push(d.line);
    for (const t of lines) { voiceOn = true; muted = false; say(t, 1); n++; take(`Paul passenger: say "${t}"`); }
    return { n, bad };
  }, TABLES);
  total += rp.n; bad.push(...rp.bad);
  await b.close();
  console.log(`${total} scripted lines/drinks spoken, ${bad.length} browser-voice fallbacks`); bad.forEach(x => console.log('  FALLBACK ' + x));
  if (errors.length) console.log('page errors (not fatal):', [...new Set(errors)].slice(0, 5));
  process.exit(bad.length ? 1 : 0);
})();
