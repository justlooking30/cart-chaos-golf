/* Security regression: untrusted data (shared leaderboard docs written by other players' clients, and tampered localStorage) must never
   break rendering, reach innerHTML, or change a prototype. Run: node tests/security_hostile_data.test.js [GAME_ROOT]. Needs Playwright. */
const { chromium } = require('playwright'); const path = require('path');
const { threePath } = require('./three_path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), c = await b.newContext({ viewport: { width: 480, height: 270 } }), p = await c.newPage(), errors = [];
  await p.route('**/*', r => { const u = r.request().url();
    if (u.startsWith('file:')) return r.continue();
    if (/GLTFLoader/.test(u)) return r.fulfill({ path: threePath(root, 'gltf'), contentType: 'text/javascript' });
    if (/three(\.min)?\.js|r128/.test(u)) return r.fulfill({ path: threePath(root, 'three'), contentType: 'text/javascript' });
    return r.abort(); });
  p.on('pageerror', e => errors.push(e.message));
  // tampered saved state, loaded before any game script runs
  await p.addInitScript(() => { try {
    localStorage.setItem('ccg-chal', '{"__proto__":{"polluted":1},"tt":{"__proto__":{"evil":1},"park-0-1":[]},"sel":{"constructor":1},"name":"<img src=x onerror=window.__xss=1>"}');
    localStorage.setItem('ccg-diff', 'constructor'); localStorage.setItem('ccg-round', '{"v":1,"course":"coast","hole":0,"scores":[],"diff":"constructor","strokes":0}');
  } catch (e) {} });
  await p.goto('file://' + root + '/index.html'); await p.waitForTimeout(2500);
  const r = await p.evaluate(() => {
    const o = {}; o.polluted = ({}).polluted === 1; o.ttProto = Object.getPrototypeOf(CHS.tt) === Object.prototype; o.diff = G.diff; o.resume = roundLoad() === null;
    // hostile shared docs: bad timestamps, wrong types, markup in names
    SB.db = {}; SB.status = 'live';
    SB.docs = { a: { name: '<img src=x onerror=window.__xss=1>', 'park-0-1': { ms: 61000, at: 1e20 } }, b: { name: 'Ok Golfer', 'park-0-1': { ms: 62000, at: 'garbage' } }, c: { name: { x: 1 }, 'park-0-1': { ms: 63000, at: -5 } }, d: { name: 'Fine Name', 'park-0-1': { ms: 64000, at: Date.now() } }, e: null, f: 7 };
    const el = document.createElement('div'); document.body.appendChild(el);
    try { chLbRender(el, 'park-0-1'); o.threw = false; } catch (e) { o.threw = String(e); }
    o.rows = el.querySelectorAll('tr').length; o.imgs = el.querySelectorAll('img').length; o.xss = window.__xss === 1;
    return o;
  });
  check(!r.polluted, 'stored __proto__ key does not pollute Object.prototype');
  check(r.ttProto, 'stored tt.__proto__ does not replace the board prototype');
  check(r.diff !== 'constructor', 'prototype key in ccg-diff is ignored');
  check(r.resume, 'saved round with a prototype-key difficulty is rejected');
  check(!r.threw, 'hostile shared docs render without throwing' + (r.threw ? ': ' + r.threw : ''));
  check(r.rows >= 5, 'rows still render (' + r.rows + ')');
  check(!r.imgs && !r.xss, 'markup in a shared name is text, not DOM');
  check(!errors.length, 'no JS errors' + (errors.length ? ': ' + errors[0] : ''));
  await b.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
