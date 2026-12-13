/* Match play against Paul (issue #108): the status maths, an early finish ("2 and 1"), halved holes and matches, the scorecard and HUD text, and the stake (drinks on the loser in
   Classic, lemonades in Family). Headless Chromium over file://, phone 390x844 (touch) and desktop 1280x720.
   Run: node tests/match_play.test.js [phone|desktop]   (no argument = both)   Needs Playwright (require('playwright')); three.js is vendored in vendor/. */
const { chromium, devices } = require('playwright'); const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..') + '/index.html';
const PROFILES = {
  phone: () => { const { defaultBrowserType, ...d } = devices['iPhone 14']; return { ...d, viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true }; },
  desktop: () => ({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }),
};
let fails = 0;
const ok = (name, pass, info) => { if (!pass) fails++; console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };

async function run(browser, profile, mode) {
  const ctx = await browser.newContext(PROFILES[profile]()), page = await ctx.newPage(); page.setDefaultTimeout(240000);
  const errors = []; page.on('pageerror', e => errors.push(String(e.stack || e))); page.on('console', m => { if (m.type() === 'error' && /^(frame|scorecard)/.test(m.text())) errors.push(m.text()); });
  await page.addInitScript(m => { window.__fallbacks = []; const o = SpeechSynthesis.prototype.speak; SpeechSynthesis.prototype.speak = function (u) { window.__fallbacks.push(u.text); return o.apply(this, arguments); };
    try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode);
  await page.route('**/*', r => r.request().url().startsWith('file:') ? r.continue() : r.abort());
  await page.goto(URL, { waitUntil: 'load' }); await page.waitForFunction(() => window.__golf);
  const tag = `${profile}/${mode}`;
  await page.evaluate(() => { loadPaulVoice(); }); await page.waitForFunction(() => !!window.PAUL_CLIPS, null, { timeout: 60000 }); // Paul's recorded clips, as when he is picked as the partner

  // 1. status maths (pure function, the 3-hole courses)
  const M = await page.evaluate(() => { const n = curHoles().length, f = (s, p) => { const r = matchState(s, p, n); return { up: r.up, played: r.played, remaining: r.remaining, over: r.over, label: r.label, final: r.final, result: r.result, res: r.res.map(x => x || '-').join('') }; };
    return { n, start: f([], []), w1: f([3], [4]), l1: f([5], [4]), h1: f([4], [4]), dormie: f([3, 4], [4, 4]), mixed: f([3, 5], [4, 4]), early: f([3, 3], [4, 4]), earlyPaul: f([5, 5], [4, 4]), last: f([3, 5, 3], [4, 4, 4]), halved: f([3, 5, 4], [4, 4, 4]), pLast: f([5, 4, 4], [4, 4, 4]) }; });
  const n = M.n;
  ok(`${tag}: the course has 3 holes (the maths below assumes it)`, n === 3, n);
  ok(`${tag}: before play it is all square`, M.start.label === 'All square' && !M.start.over && M.start.remaining === 3, M.start);
  ok(`${tag}: lower strokes wins the hole (W), higher loses (L), equal halves (H)`, M.w1.res === 'W--' && M.l1.res === 'L--' && M.h1.res === 'H--' && M.w1.up === 1 && M.l1.up === -1 && M.h1.up === 0, [M.w1, M.l1, M.h1]);
  ok(`${tag}: "You 1 UP" / "Paul 1 UP" / "All square" labels`, M.w1.label === 'You 1 UP' && M.l1.label === 'Paul 1 UP' && M.h1.label === 'All square', [M.w1.label, M.l1.label, M.h1.label]);
  ok(`${tag}: 1 up with 1 to play is dormie but not over`, /You 1 UP · dormie/.test(M.dormie.label) && !M.dormie.over, M.dormie);
  ok(`${tag}: mixed holes add up (a win and a loss is all square)`, M.mixed.res === 'WL-' && M.mixed.up === 0 && M.mixed.label === 'All square' && !M.mixed.over, M.mixed);
  ok(`${tag}: early finish "You win 2 and 1" after 2 holes won`, M.early.over && M.early.final === 'You win 2 and 1' && M.early.result === 'win', M.early);
  ok(`${tag}: early finish "Paul wins 2 and 1"`, M.earlyPaul.over && M.earlyPaul.final === 'Paul wins 2 and 1' && M.earlyPaul.result === 'lose', M.earlyPaul);
  ok(`${tag}: after the last hole a one-hole lead is "You win 1 up"`, M.last.over && M.last.final === 'You win 1 up', M.last);
  ok(`${tag}: a halved match (all square after the last hole)`, M.halved.over && M.halved.final === 'Match halved' && M.halved.result === 'tie' && M.halved.up === 0, M.halved);
  ok(`${tag}: Paul wins 1 up on the last hole`, M.pLast.over && M.pLast.final === 'Paul wins 1 up', M.pLast);

  // 2. a real card: winning holes 1 and 2 ends the match early
  const card = await page.evaluate(({ you, paul, mode }) => {
    G.course = 'parkland'; G.vsPaul = true; G.tab = 0; G.stakeDone = false; G.scores = []; G.pscores = []; G.hole = 0;
    const out = []; startHole(); // a fresh match
    for (let i = 0; i < you.length; i++) {
      G.hole = i; G.strokes = you[i]; G.pstrokes = paul[i]; G.holed = true; holeDone();
      out.push({ title: document.querySelector('#cardBody h2').textContent, match: document.querySelector('#cardBody .match').textContent, btn: document.getElementById('cardBtn').textContent, tab: G.tab, saved: !!localStorage.getItem('ccg-round'), marks: [...document.querySelectorAll('#cardBody td.mres')].map(e => e.textContent).join('') });
      document.getElementById('card').classList.add('hidden');
    }
    return out; }, { you: [3, 3], paul: [4, 4], mode });
  ok(`${tag}: after hole 1 the card says "You 1 UP" and the round carries on`, /You 1 UP/.test(card[0].match) && /Hole 1 done/.test(card[0].title) && card[0].btn === 'Next hole', card[0]);
  ok(`${tag}: after hole 2 the match is over early: "You win 2 and 1", "Match over!", Play again, the saved round is cleared`, /You win 2 and 1/.test(card[1].match) && card[1].title === 'Match over!' && card[1].btn === 'Play again' && !card[1].saved, card[1]);
  ok(`${tag}: the hole column marks the two wins as "You"`, card[1].marks === 'YouYou–', card[1].marks);
  const stakeTxt = await page.evaluate(() => document.querySelector('#cardBody .match').innerHTML);
  if (mode === 'family') ok(`${tag}: Family stake is wholesome (lemonades, no money)`, /lemonade/i.test(stakeTxt) && card[1].tab === 0 && !/tab/i.test(stakeTxt), [stakeTxt, card[1].tab]);
  else ok(`${tag}: Classic win: Paul buys the round, no money anywhere`, /Paul buys the round/.test(stakeTxt) && !/\$/.test(stakeTxt) && card[1].tab === 0, [stakeTxt, card[1].tab]);

  // 3. losing and halving never add money any more (drinks are on the house); the verdict is just bragging rights
  const lose = await page.evaluate(() => { G.vsPaul = true; G.tab = 5; G.stakeDone = false; G.hole = 0; G.scores = []; G.pscores = []; startHole();
    for (let i = 0; i < 3; i++) { G.hole = i; G.strokes = 5; G.pstrokes = 4; G.holed = true; holeDone(); if (G.state === 'card' && document.getElementById('cardBtn').textContent === 'Play again') break; document.getElementById('card').classList.add('hidden'); }
    return { tab: G.tab, txt: document.querySelector('#cardBody .match').textContent, html: document.querySelector('#cardBody .match').innerHTML, holeIdx: G.hole }; });
  ok(`${tag}: losing early ("Paul wins 2 and 1") costs nothing`, /Paul wins 2 and 1/.test(lose.txt) && lose.tab === 5 && !/\$/.test(lose.html), lose);
  const half = await page.evaluate(() => { G.tab = 0; G.stakeDone = false; G.hole = 0; G.scores = []; G.pscores = []; startHole(); const you = [3, 5, 4], paul = [4, 4, 4]; let t = '';
    for (let i = 0; i < 3; i++) { G.hole = i; G.strokes = you[i]; G.pstrokes = paul[i]; G.holed = true; holeDone(); t = document.querySelector('#cardBody .match').textContent; document.getElementById('card').classList.add('hidden'); }
    return { tab: G.tab, txt: t, title: '' }; });
  ok(`${tag}: a halved match is "Match halved" and adds no money`, /Match halved/.test(half.txt) && half.tab === 0 && !/\$/.test(half.txt), half);

  // 4. HUD status while playing
  await page.evaluate(() => { G.course = 'parkland'; G.scores = [3]; G.pscores = [4]; G.vsPaul = true; document.getElementById('startBtn').click(); });
  await page.waitForFunction(() => G.state === 'aim'); await page.evaluate(() => { G.scores = [3]; G.pscores = [4]; G.hole = 1; });
  await page.waitForTimeout(600);
  const hud = await page.evaluate(() => ({ t: document.getElementById('matchStat').textContent, vis: getComputedStyle(document.getElementById('paulHud')).display !== 'none' }));
  ok(`${tag}: the HUD shows "Match: You 1 UP"`, hud.vis && /Match: You 1 UP/.test(hud.t), hud);
  ok(`${tag}: no JS errors`, !errors.length, errors);
  ok(`${tag}: no line fell back to the browser voice`, !(await page.evaluate(() => window.__fallbacks)).length, await page.evaluate(() => window.__fallbacks));
  await ctx.close();
}
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const which = process.argv[2] ? [process.argv[2]] : ['phone', 'desktop'];
  for (const p of which) for (const m of ['chaos', 'family']) await run(browser, p, m);
  await browser.close(); console.log(fails ? `${fails} FAILED` : 'all passed'); process.exit(fails ? 1 : 0);
})();
