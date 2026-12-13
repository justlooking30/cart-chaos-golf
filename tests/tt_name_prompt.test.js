/* Time Trial name prompt (issue #92): a FINISHED run asks for a name; quitting or leaving before the finish does not.
   Prefilled saved name submits in one tap, Skip works, a rejected name is blocked, Enter submits / Esc skips, game keys are ignored while typing,
   the field sits above where a phone keyboard would be, and a run that can reach no board (offline, outside the local top 10) is not asked.
   Run: node tests/tt_name_prompt.test.js [GAME_ROOT]. Needs Playwright; three.js comes from vendor/three. */
const { chromium, devices } = require('playwright'); const path = require('path');
const { threePath } = require('./three_path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
const dev = n => { const { defaultBrowserType, ...d } = devices[n]; return d; };
async function run(name, opts) {
  console.log(name);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), c = await b.newContext(opts), p = await c.newPage(), errors = [];
  await p.route('**/*', r => { const u = r.request().url();
    if (u.startsWith('file:')) return r.continue();
    if (/GLTFLoader/.test(u)) return r.fulfill({ path: threePath(root, 'gltf'), contentType: 'text/javascript' });
    if (/three(\.min)?\.js|r128/.test(u)) return r.fulfill({ path: threePath(root, 'three'), contentType: 'text/javascript' });
    return r.abort(); });
  await p.addInitScript(() => { try { localStorage.setItem('ccg-quality', 'low'); } catch (e) {} }); // Low graphics: this test is about the name prompt, and software GL spends most of a page load on the big shadow map
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(m.text()); });
  await p.goto('file://' + root + '/index.html'); await p.waitForTimeout(2500);
  await p.evaluate(() => { const c = document.getElementById('pickChaos'); if (c && c.offsetParent) c.click(); }); // the first-launch content choice would otherwise sit over the title and swallow Enter and Esc
  await p.evaluate(() => { CHS.name = ''; CHS.tt = {}; chSave(); document.getElementById('driveBtn').click(); }); await p.waitForTimeout(2500);
  const open = sel => p.evaluate(s => document.getElementById(s).classList.contains('open'), sel);
  // start a trial and drive through the gates; `gates` = how many to cross (default all). Returns after the frames have run.
  const trial = async gates => { await p.evaluate(() => { chFinishClose(); if (CH.promptCancel) CH.promptCancel(); ttStart('park-0-1'); if (CH.hold === 'fly') chFlyEnd(); if (TT.run) TT.run.count = 0; }); // skip the flyover and the 3-2-1: the page renders slowly in software GL
    await p.waitForFunction(() => TT.run && TT.run.count <= 0, null, { timeout: 15000 });
    const n = await p.evaluate(() => TT.gates.length); const want = gates == null ? n : gates;
    for (let i = 0; i < want; i++) { await p.evaluate(i => { const g = TT.gates[i]; cart.pos.set(g.x, g.y, g.z); cart.v = 0; }, i); await p.waitForFunction(i => !TT.run || TT.run.next > i, i, { timeout: 8000 }); } };
  const state = () => p.evaluate(() => ({ prompt: document.getElementById('chNamePrompt').classList.contains('open'), card: document.getElementById('chFinish').classList.contains('open'), name: CHS.name, run: !!TT.run }));
  // 1. quit before the start line / mid-run: no prompt
  await trial(0); await p.evaluate(() => ttStop()); await p.waitForTimeout(300); let s = await state(); check(!s.prompt && !s.card, 'quitting a run (ttStop) shows no prompt');
  await trial(0); await p.evaluate(() => { chLeaveDrive(); }); await p.waitForTimeout(300); s = await state(); check(!s.prompt && !s.card, 'leaving the drive mid-race (green gate not reached) shows no prompt');
  await p.evaluate(() => { document.getElementById('driveBtn').click(); }); await p.waitForTimeout(1500);
  if (!(await p.evaluate(() => G.state === 'drive'))) await p.evaluate(() => startDrive());
  await p.waitForTimeout(1500);
  // 2. finished, no saved name: prompt shows the time, empty field; a rejected name is blocked, then a good one is accepted
  await trial(); await p.waitForTimeout(300); s = await state(); check(s.prompt && !s.card, 'a finished run shows the name prompt first');
  check(await p.evaluate(() => /\d:\d\d/.test(document.querySelector('#chNamePrompt .big').textContent)), 'the prompt shows the run time');
  check(await p.evaluate(() => document.getElementById('chPromptName').value === ''), 'no saved name: the field is empty');
  const rect = await p.evaluate(() => { const r = document.getElementById('chPromptName').getBoundingClientRect(); return { b: r.bottom, vh: innerHeight, vw: innerWidth, l: r.left, r: r.right }; });
  check(rect.b < rect.vh * .55 && rect.l >= 0 && rect.r <= rect.vw, `the field sits in the top half, above a phone keyboard (bottom ${Math.round(rect.b)} of ${rect.vh})`);
  await p.fill('#chPromptName', 'b1tch'); await p.click('#chPromptOk'); await p.waitForTimeout(200); s = await state();
  check(s.prompt && s.name === '' && /Pick another/.test(await p.textContent('#chPromptErr')), 'a rejected name is blocked with the filter message and not saved');
  await p.fill('#chPromptName', 'ab'); await p.click('#chPromptOk'); check((await p.textContent('#chPromptErr')).includes('3 to 12'), 'a too-short name is blocked');
  // game keys are ignored while typing
  const before = await p.evaluate(() => ({ muted, v: cart.v }));
  await p.fill('#chPromptName', ''); await p.keyboard.type('wasdm', { delay: 20 });
  const after = await p.evaluate(() => ({ muted, v: cart.v, val: document.getElementById('chPromptName').value }));
  check(after.val === 'wasdm' && after.muted === before.muted, 'typing W A S D M goes into the field and does not drive or mute');
  await p.fill('#chPromptName', 'Cassidy'); await p.click('#chPromptOk'); await p.waitForTimeout(400); s = await state();
  check(!s.prompt && s.card && s.name === 'Cassidy', 'a clean name is saved and the results card opens');
  check(await p.evaluate(() => chBoard('park-0-1').some(e => e.name === 'Cassidy')), 'the run is on the local board under that name');
  // 3. prefilled saved name: one tap
  await trial(); await p.waitForTimeout(300);
  check(await p.evaluate(() => document.getElementById('chPromptName').value === 'Cassidy'), 'the saved name is prefilled');
  await p.click('#chPromptOk'); await p.waitForTimeout(400); s = await state(); check(!s.prompt && s.card, 'one tap on Submit with the prefilled name');
  check(await p.evaluate(() => chBoard('park-0-1').filter(e => e.name === 'Cassidy').length >= 2), 'the second run was added under the saved name');
  // 4. Skip: no name change, results card still opens
  await p.evaluate(() => { CHS.name = 'Cassidy'; }); await trial(); await p.waitForTimeout(300);
  await p.fill('#chPromptName', 'Zed Zed'); await p.click('#chPromptSkip'); await p.waitForTimeout(300); s = await state();
  check(!s.prompt && s.card && s.name === 'Cassidy', 'Skip closes the prompt, keeps the saved name and opens the results');
  // 5. Esc skips, Enter submits
  await trial(); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(300); s = await state();
  check(!s.prompt && s.card && s.name === 'Cassidy', 'Esc skips');
  await trial(); await p.waitForTimeout(300); await p.fill('#chPromptName', 'Dana'); await p.keyboard.press('Enter'); await p.waitForTimeout(400); s = await state();
  check(!s.prompt && s.card && s.name === 'Dana', 'Enter submits');
  // 6. no board to reach (offline and outside the local top 10): not asked
  await p.evaluate(() => { chBoard('park-0-1').length = 0; for (let i = 0; i < 10; i++) chBoard('park-0-1').push({ t: .01 + i * .001, name: 'Fast' + i, date: '2020-01-01', splits: [1] }); });
  await trial(); await p.waitForTimeout(300); s = await state(); check(!s.prompt && s.card, 'offline and not in the local top 10: no prompt, the results card opens');
  check(!errors.length, 'no JS errors' + (errors.length ? ': ' + errors[0] : ''));
  await b.close();
}
(async () => {
  await run('phone 390x844', { ...dev('iPhone 14'), viewport: { width: 390, height: 844 } });
  await run('phone SE 375x667', { ...dev('iPhone SE'), viewport: { width: 375, height: 667 } });
  await run('desktop 1280x720', { viewport: { width: 1280, height: 720 } });
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
