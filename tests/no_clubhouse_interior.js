/* The clubhouse interior is gone (the exterior building on the course stays). Run: node tests/no_clubhouse_interior.js
   Checks: no Clubhouse button on the title; no "Enter the clubhouse" prompt near the door on the first Cliffside tee; no interior scripts, models or styles loaded; the exterior clubhouse still builds;
   and an old save that still carries clubhouse simulator and sauna data (progress "sim", a Relaxed bonus) loads cleanly: no errors, the other stats kept, the old keys ignored and dropped on the next save. */
const lib = require('./lib');
const results = []; const ok = (name, pass, info) => { results.push({ name, pass: !!pass }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };
(async () => {
  const { browser, page, log } = await lib.launch();
  // an old save, written before the page loads again
  const old = { v: 1, bests: {}, holes: {}, stats: { started: 7 }, goals: {}, sim: { range: { best: 250, shots: 40 }, long: { best: 301, n: 3 }, ctp: { 'coast|2': 12 }, holes: { 'parkland|1': 3 }, plays: 9, relax: 3, sauna: { visits: 4, best: 31, hot: 1 } } };
  await page.evaluate(o => { localStorage.setItem('ccg-progress', JSON.stringify(o)); }, old);
  await lib.reloadKeepStorage(page); await page.waitForFunction(() => window.__golf && LOAD.ready, null, { timeout: 240000 }).catch(() => {});
  const t = await page.evaluate(() => ({
    btn: !!document.getElementById('ciBtn') || [...document.querySelectorAll('#title button')].some(b => /clubhouse/i.test(b.textContent + (b.getAttribute('aria-label') || ''))),
    door: !!document.getElementById('ciDoor'), ui: !!document.getElementById('ciUI'),
    scripts: [...document.scripts].map(s => s.src).filter(s => /clubhouse_(interior|walk|people)|bartender/.test(s)),
    css: [...document.styleSheets].map(s => s.href || '').filter(h => /clubhouse_interior/.test(h)),
    globals: ['CLUBI', 'ciEnter', 'ciRender', 'CW', 'CP'].filter(n => { try { return typeof eval(n) !== 'undefined'; } catch (e) { return false; } }),
    prog: { ok: typeof PROG === 'object', rounds: PROG.stats.started, sim: 'sim' in PROG }, ext: typeof CLUB === 'object' && typeof clubBuild === 'function', help: /simulator|sauna/i.test(document.body.innerText)
  }));
  ok('no Clubhouse button on the title', !t.btn, t);
  ok('no interior DOM (door prompt, #ciUI)', !t.door && !t.ui, t);
  ok('no interior scripts, models or styles are loaded', t.scripts.length === 0 && t.css.length === 0 && t.globals.length === 0, t);
  ok('the exterior clubhouse code is still there', t.ext, t);
  ok('an old save with simulator and sauna data loads cleanly (other stats kept, old section ignored)', t.prog.ok && t.prog.rounds === 7 && !t.prog.sim, t.prog);
  ok('no help or about text mentions the simulators or the sauna', !t.help, t);
  // the tee: no enter prompt, even right beside the door
  await page.evaluate(() => { G.course = 'coast'; document.getElementById('startBtn').click(); }); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 60000 });
  await page.waitForTimeout(1500); const d = await page.evaluate(() => { const e = document.getElementById('ciDoor'); const dr = window.CCG_CLUBHOUSE_DOOR; if (dr) { G.ball.set(dr.x, heightAt(dr.x, dr.z) + BALL_R, dr.z + 3); } return { el: !!e, door: !!dr, text: /enter the clubhouse/i.test(document.body.innerText) }; });
  await page.keyboard.press('KeyE'); await page.waitForTimeout(600);
  const after = await page.evaluate(() => ({ st: G.state, text: /enter the clubhouse/i.test(document.body.innerText), saved: JSON.parse(localStorage.getItem('ccg-progress') || '{}') }));
  ok('no "Enter the clubhouse" prompt on the first tee, and E at the door does nothing', !d.el && !d.text && !after.text && after.st !== 'club', { d, st: after.st });
  await page.evaluate(() => { try { progSave(); } catch (e) {} }); const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ccg-progress') || '{}'));
  ok('the next save drops the old simulator and sauna keys', !('sim' in saved), Object.keys(saved));
  ok('no page errors', log.errors.length === 0, log.errors.slice(0, 3));
  const fails = results.filter(r => !r.pass).length; console.log(`\n${results.length - fails}/${results.length} passed`); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
