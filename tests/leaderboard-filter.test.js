// Headless Playwright test: name entry is filtered, and bad names from the shared db render as "Golfer NNNN".
// Run: node tests/leaderboard-filter.test.js   (uses file://; three.js is vendored, so no routing; THREE128=<unpacked three@0.128.0 package> is an optional override)
const assert = require('assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), T3 = process.env.THREE128;
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ viewport: { width: 1100, height: 700 } })).newPage(); page.setDefaultTimeout(60000);
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errors.push(m.text()); });
  if (process.env.THREE128) await page.route(/three\.min\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(T3, 'build/three.min.js')) }));
  if (process.env.THREE128) await page.route(/GLTFLoader\.js/, r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(path.join(T3, 'examples/js/loaders/GLTFLoader.js')) }));
  await page.addInitScript(() => { try { if (!localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} }); // #77: skip the first-launch mode choice, these tests run Full chaos
  await page.goto('file://' + path.join(ROOT, 'index.html')); await page.waitForFunction(() => typeof NameFilter !== 'undefined' && typeof chFinishOpen === 'function' && window.__golf);
  await page.evaluate(() => { __golf.renderer.render = () => {}; }); // skip WebGL draws so the page stays responsive under software GL

  // (a) entry: finish dialog rejects a bad name, accepts a good one, dice button offers a clean preset
  await page.evaluate(() => chFinishOpen('park-0-1', { t: 50, name: '', date: '2026-01-01', splits: [10, 20] }, 0, true, true, null));
  await page.fill('#chName', 'sh1t head'); await page.click('#chSaveBtn');
  assert(/Pick another name/.test(await page.textContent('#chNameErr')), 'bad name rejected in finish dialog');
  assert.strictEqual(await page.evaluate(() => CHS.name), '', 'bad name not stored');
  await page.fill('#chName', 'f u c k'); await page.click('#chSaveBtn'); assert(/Pick another name/.test(await page.textContent('#chNameErr')), 'spaced name rejected');
  await page.click('#chRandBtn'); const preset = await page.inputValue('#chName'); assert(await page.evaluate(p => NameFilter.isClean(p), preset), 'dice gives a clean name: ' + preset);
  await page.click('#chSaveBtn'); assert.strictEqual(await page.evaluate(() => CHS.name), preset, 'preset saved');
  await page.evaluate(() => chFinishClose());

  // (a2) entry: menu panel name box
  await page.evaluate(() => chPanelOpen());
  // the name box lives on the Trials tab of the goals panel (js/hudclean.js): open it through the real tab button, as a player would
  { const tab = page.locator('.hcTabs button', { hasText: 'Trials' }); if (await tab.count()) await tab.click(); }
  assert(await page.isVisible('#chPName'), 'name box is visible to the player on the Trials tab');
  await page.fill('#chPName', 'Cassidy'); await page.click('#chPNameSave');
  assert.strictEqual(await page.evaluate(() => CHS.name), 'Cassidy', 'innocent name accepted');
  await page.fill('#chPName', 'b1tch'); await page.click('#chPNameSave');
  assert(/Pick another name/.test(await page.textContent('[data-shnote]')), 'bad name rejected in menu'); assert.strictEqual(await page.evaluate(() => CHS.name), 'Cassidy');
  await page.click('#chPNameRand'); assert(await page.evaluate(() => NameFilter.isClean(chEl('chPName').value)), 'menu dice name is clean');
  await page.evaluate(() => chPanelClose());

  // (b) display: inject a bad name into the shared data; the placeholder shows, the score is kept, nothing leaks
  const rows = await page.evaluate(() => {
    SB.db = {}; SB.status = 'live'; SB.uid = 'me';
    SB.docs = { u_bad: { name: 'f4gg0t', 'park-0-1': { ms: 40000, at: 1 } }, u_ok: { name: 'Daisy', 'park-0-1': { ms: 45000, at: 2 } }, u_ws: { name: 's h i t', 'park-0-1': { ms: 50000, at: 3 } }, u_num: { name: 12345, 'park-0-1': { ms: 55000, at: 4 } } };
    const div = document.createElement('div'); div.dataset.lbTrack = 'park-0-1'; document.body.appendChild(div); chLbRender(div, 'park-0-1');
    return { html: div.innerText, again: (chLbRender(div, 'park-0-1'), div.innerText), ph: NameFilter.fallback('u_bad'), ph2: NameFilter.fallback('u_ws') };
  });
  assert(!/f4gg0t|s h i t|shit/i.test(rows.html), 'bad names must not render:\n' + rows.html);
  assert(rows.html.includes(rows.ph) && rows.html.includes(rows.ph2) && /Golfer \d{4}/.test(rows.html), 'placeholders render:\n' + rows.html);
  assert(rows.html.includes('Daisy') && rows.html.includes('0:40') || rows.html.includes('40'), 'score kept:\n' + rows.html);
  assert.strictEqual(rows.html, rows.again, 'placeholder is stable across renders');
  assert.strictEqual((rows.html.match(/\n/g) || []).length >= 4, true, 'all four scores still listed');

  await browser.close();
  assert.deepStrictEqual(errors, [], 'no JS errors: ' + errors.join(' | '));
  console.log('leaderboard-filter: all checks passed');
})().catch(e => { console.error(e); process.exit(1); });
