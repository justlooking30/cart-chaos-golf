/* About & credits sheet (issue #41): opens and closes on phone and desktop, nothing overlaps or overflows, the title still fits one screen,
   the Privacy text matches PRIVACY.md, no JS errors. Screenshots go to $SHOTS (default /tmp). Run: node tests/about_sheet.test.js [GAME_ROOT] */
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const { gotoGame } = require('./gotogame');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const { threePath } = require('./three_path'), SHOTS = process.env.SHOTS || '/tmp';
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
const norm = s => s.replace(/[`*]/g, '').replace(/\s+/g, ' ').trim();
async function run(name, opts) {
  console.log(name);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), c = await b.newContext(opts), p = await c.newPage(), errors = [];
  await p.route('**/*', r => { const u = r.request().url();
    if (/three(\.min)?\.js/.test(u) && /r128|three@0\.128/.test(u) && !/GLTF/.test(u)) return r.fulfill({ path: threePath(root, 'three'), contentType: 'text/javascript' });
    if (/GLTFLoader/.test(u)) return r.fulfill({ path: threePath(root, 'gltf'), contentType: 'text/javascript' });
    return u.startsWith('file:') ? r.continue() : r.abort(); });
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await p.addInitScript(() => { try { if (!localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} }); // #77: skip the first-launch mode choice, these tests run Full chaos
  await gotoGame(p, 'file://' + root + '/index.html'); await p.waitForTimeout(2500);
  const vp = p.viewportSize();
  // title fits one screen: the panel and all buttons lie inside the viewport, and nothing scrolls
  const fit = await p.evaluate(() => { const m = document.querySelector('#title .tmain').getBoundingClientRect(), L = [...document.querySelectorAll('#title .tIcons .iconBtn')].map(e => e.getBoundingClientRect());
    return { bottom: m.bottom, right: m.right, left: m.left, top: m.top, links: L.map(r => [Math.round(r.left), Math.round(r.right), Math.round(r.top)]), sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, n: L.length }; });
  check(fit.top >= 0 && fit.bottom <= vp.height && fit.left >= 0 && fit.right <= vp.width, `title fits ${vp.width}x${vp.height} (panel ${Math.round(fit.top)}..${Math.round(fit.bottom)})`);
  check(fit.sw <= vp.width && fit.sh <= vp.height, `no page scroll (${fit.sw}x${fit.sh})`);
  let ok = true; for (let i = 0; i < fit.links.length; i++) { if (fit.links[i][2] !== fit.links[0][2]) ok = false; if (i && fit.links[i][0] < fit.links[i - 1][1]) ok = false; if (fit.links[i][1] > vp.width || fit.links[i][0] < 0) ok = false; }
  check(ok && fit.n >= 4, `the ${fit.n} title icon buttons sit in one row without overlapping`);
  await p.screenshot({ path: `${SHOTS}/about-${name}-title.png` });
  await p.click('[data-open="aboutSheet"]'); await p.waitForTimeout(400);
  check(await p.evaluate(() => !document.getElementById('aboutSheet').classList.contains('hidden')), 'About opens');
  const pan = await p.evaluate(() => { const s = document.querySelector('#aboutSheet .panel'), r = s.getBoundingClientRect(), bad = [];
    s.querySelectorAll('*').forEach(e => { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.clientWidth) bad.push(e.tagName + ':' + (e.textContent || '').slice(0, 30)); });
    const done = s.querySelector('.sheetClose').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, scroll: s.scrollHeight > s.clientHeight, sw: s.scrollWidth, cw: s.clientWidth, bad, doneVisible: done.top >= 0 && done.bottom <= innerHeight, text: s.innerText, priv: [...s.querySelectorAll('.priv')].map(e => e.textContent) }; });
  check(pan.top >= 0 && pan.bottom <= vp.height && pan.left >= 0 && pan.right <= vp.width, 'sheet panel is inside the viewport');
  check(pan.sw <= pan.cw + 1 && !pan.bad.length, 'no horizontal overflow in the sheet' + (pan.bad.length ? ': ' + pan.bad[0] : ''));
  for (const w of ['MakeHuman', 'Elvaerwyn', 'MTKnife', 'punkduck', 'Kokoro-82M', 'Apache-2.0', 'three.js', 'MIT', 'OFL', 'LDNOOBW', 'CC-BY-4.0', 'Privacy']) check(pan.text.includes(w), 'sheet mentions ' + w);
  const md = fs.readFileSync(path.join(root, 'PRIVACY.md'), 'utf8').split(/\n\n/).map(norm);
  check(pan.priv.length >= 4 && pan.priv.every(t => md.includes(norm(t))), 'Privacy text in the sheet matches PRIVACY.md');
  { // every localStorage key the game uses must be listed in the Privacy text (and so in PRIVACY.md)
    const used = new Set(); for (const f of fs.readdirSync(path.join(root, 'js'))) if (f.endsWith('.js')) for (const m of fs.readFileSync(path.join(root, 'js', f), 'utf8').matchAll(/['"`](ccg-[a-z0-9-]+)['"`]/g)) used.add(m[1]);
    const miss = [...used].filter(k => !pan.priv.join(' ').includes(k + ',') && !pan.priv.join(' ').includes(k + '.'));
    check(!miss.length && used.size > 15, 'every ccg-* localStorage key in js/ is listed in the Privacy text' + (miss.length ? ': missing ' + miss.join(', ') : ''));
  }
  await p.screenshot({ path: `${SHOTS}/about-${name}-sheet-top.png` });
  await p.evaluate(() => { const s = document.querySelector('#aboutSheet .panel'); s.scrollTop = s.scrollHeight; }); await p.waitForTimeout(200);
  check(await p.evaluate(() => { const d = document.querySelector('#aboutSheet .sheetClose').getBoundingClientRect(); return d.top >= 0 && d.bottom <= innerHeight; }), 'Done button reachable by scrolling');
  await p.screenshot({ path: `${SHOTS}/about-${name}-sheet-bottom.png` });
  await p.click('#aboutSheet .sheetClose'); await p.waitForTimeout(300);
  check(await p.evaluate(() => document.getElementById('aboutSheet').classList.contains('hidden')), 'Done closes it');
  await p.click('[data-open="aboutSheet"]'); await p.waitForTimeout(200); await p.mouse.click(2, 2); await p.waitForTimeout(300);
  check(await p.evaluate(() => document.getElementById('aboutSheet').classList.contains('hidden')), 'tapping outside closes it');
  check(!errors.length, 'no JS errors' + (errors.length ? ': ' + errors[0] : ''));
  await b.close();
}
(async () => {
  const { devices } = require('playwright');
  await run('phone-390x844', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await run('desktop', { viewport: { width: 1280, height: 800 } });
  console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
