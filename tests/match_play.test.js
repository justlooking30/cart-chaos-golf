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

  // The match maths and the cards, over the real rounds of the one course: Front 9, Back 9 (holes 10 to 18) and Full 18. For n holes, the early finish is
  // k = floor(n / 2) + 1 holes won in a row ("You win k and n-k"), 1 up after the last hole is "You win 1 up", and so on.
  for (const len of ['front9', 'back9', 'full18']) {
  const tg = `${tag}/${len}`;
  // 1. status maths (pure function)
  const M = await page.evaluate(len => { setLen(len); const n = curHoles().length, first = holeNo(0), k = Math.floor(n / 2) + 1;
    const pat = spec => { const you = [], paul = []; for (const c of spec) { paul.push(4); you.push(c === 'W' ? 3 : c === 'L' ? 5 : 4); } return [you, paul]; };
    const f = spec => { const [y, p] = pat(spec), r = matchState(y, p, n); return { up: r.up, played: r.played, remaining: r.remaining, over: r.over, label: r.label, final: r.final, result: r.result, res: r.res.map(x => x || '-').join('') }; };
    return { n, first, k, start: f(''), w1: f('W'), l1: f('L'), h1: f('H'), dormie: f('W' + 'H'.repeat(n - 2)), mixed: f('WL'), early: f('W'.repeat(k)), earlyPaul: f('L'.repeat(k)), last: f('W' + 'H'.repeat(n - 1)), halved: f('WL' + 'H'.repeat(n - 2)), pLast: f('L' + 'H'.repeat(n - 1)) }; }, len);
  const n = M.n, k = M.k;
  ok(`${tg}: the round has ${len === 'full18' ? 18 : 9} holes (what the maths below runs over)`, n === (len === 'full18' ? 18 : 9), n);
  ok(`${tg}: before play it is all square`, M.start.label === 'All square' && !M.start.over && M.start.remaining === n, M.start);
  ok(`${tg}: lower strokes wins the hole (W), higher loses (L), equal halves (H)`, M.w1.res === 'W' + '-'.repeat(n - 1) && M.l1.res === 'L' + '-'.repeat(n - 1) && M.h1.res === 'H' + '-'.repeat(n - 1) && M.w1.up === 1 && M.l1.up === -1 && M.h1.up === 0, [M.w1, M.l1, M.h1]);
  ok(`${tg}: "You 1 UP" / "Paul 1 UP" / "All square" labels`, M.w1.label === 'You 1 UP' && M.l1.label === 'Paul 1 UP' && M.h1.label === 'All square', [M.w1.label, M.l1.label, M.h1.label]);
  ok(`${tg}: 1 up with 1 to play is dormie but not over`, /You 1 UP · dormie/.test(M.dormie.label) && !M.dormie.over && M.dormie.remaining === 1, M.dormie);
  ok(`${tg}: mixed holes add up (a win and a loss is all square)`, M.mixed.res === 'WL' + '-'.repeat(n - 2) && M.mixed.up === 0 && M.mixed.label === 'All square' && !M.mixed.over, M.mixed);
  ok(`${tg}: early finish "You win ${k} and ${n - k}" after ${k} holes won in a row (and not a hole sooner)`, M.early.over && M.early.final === `You win ${k} and ${n - k}` && M.early.result === 'win', M.early);
  ok(`${tg}: early finish "Paul wins ${k} and ${n - k}"`, M.earlyPaul.over && M.earlyPaul.final === `Paul wins ${k} and ${n - k}` && M.earlyPaul.result === 'lose', M.earlyPaul);
  ok(`${tg}: after the last hole a one-hole lead is "You win 1 up"`, M.last.over && M.last.final === 'You win 1 up', M.last);
  ok(`${tg}: a halved match (all square after the last hole)`, M.halved.over && M.halved.final === 'Match halved' && M.halved.result === 'tie' && M.halved.up === 0, M.halved);
  ok(`${tg}: Paul wins 1 up on the last hole`, M.pLast.over && M.pLast.final === 'Paul wins 1 up', M.pLast);

  // 2. a real card: winning the first k holes ends the match early
  const card = await page.evaluate(({ len, k, mode }) => {
    setLen(len); G.vsPaul = true; G.tab = 0; G.stakeDone = false; G.scores = []; G.pscores = []; G.hole = 0;
    const out = []; startHole(); // a fresh match
    for (let i = 0; i < k; i++) {
      G.hole = i; G.strokes = 3; G.pstrokes = 4; G.holed = true; holeDone();
      out.push({ title: document.querySelector('#cardBody h2').textContent, match: document.querySelector('#cardBody .match').textContent, btn: document.getElementById('cardBtn').textContent, tab: G.tab, saved: !!localStorage.getItem('ccg-round'), marks: [...document.querySelectorAll('#cardBody td.mres')].map(e => e.textContent).join('') });
      document.getElementById('card').classList.add('hidden');
    }
    return out; }, { len, k, mode });
  const last = card[k - 1];
  ok(`${tg}: after hole ${M.first} the card says "You 1 UP" and the round carries on`, /You 1 UP/.test(card[0].match) && card[0].title === `Hole ${M.first} done` && card[0].btn === 'Next hole', card[0]);
  ok(`${tg}: after ${k} wins the match is over early: "You win ${k} and ${n - k}", "Match over!", Play again, the saved round is cleared`, last.match.includes(`You win ${k} and ${n - k}`) && last.title === 'Match over!' && last.btn === 'Play again' && !last.saved, last);
  ok(`${tg}: the hole column marks the ${k} wins as "You" and the rest as not played`, last.marks === 'You'.repeat(k) + '–'.repeat(n - k), last.marks);
  const stakeTxt = await page.evaluate(() => document.querySelector('#cardBody .match').innerHTML);
  if (mode === 'family') ok(`${tg}: Family stake is wholesome (lemonades, no money)`, /lemonade/i.test(stakeTxt) && last.tab === 0 && !/tab/i.test(stakeTxt), [stakeTxt, last.tab]);
  else ok(`${tg}: Full chaos win: Paul buys the round, no money anywhere`, /Paul buys the round/.test(stakeTxt) && !/\$/.test(stakeTxt) && last.tab === 0, [stakeTxt, last.tab]);

  // 3. losing and halving never add money any more (drinks are on the house); the verdict is just bragging rights
  const lose = await page.evaluate(n => { G.vsPaul = true; G.tab = 5; G.stakeDone = false; G.hole = 0; G.scores = []; G.pscores = []; startHole();
    for (let i = 0; i < n; i++) { G.hole = i; G.strokes = 5; G.pstrokes = 4; G.holed = true; holeDone(); if (G.state === 'card' && document.getElementById('cardBtn').textContent === 'Play again') break; document.getElementById('card').classList.add('hidden'); }
    return { tab: G.tab, txt: document.querySelector('#cardBody .match').textContent, html: document.querySelector('#cardBody .match').innerHTML, holeIdx: G.hole }; }, n);
  ok(`${tg}: losing early ("Paul wins ${k} and ${n - k}") costs nothing`, lose.txt.includes(`Paul wins ${k} and ${n - k}`) && lose.tab === 5 && !/\$/.test(lose.html), lose);
  const half = await page.evaluate(n => { G.tab = 0; G.stakeDone = false; G.hole = 0; G.scores = []; G.pscores = []; startHole(); let t = '';
    for (let i = 0; i < n; i++) { G.hole = i; G.strokes = i === 0 ? 3 : i === 1 ? 5 : 4; G.pstrokes = 4; G.holed = true; holeDone(); t = document.querySelector('#cardBody .match').textContent; document.getElementById('card').classList.add('hidden'); }
    return { tab: G.tab, txt: t, title: '' }; }, n);
  ok(`${tg}: a halved match is "Match halved" and adds no money`, /Match halved/.test(half.txt) && half.tab === 0 && !/\$/.test(half.txt), half);
  }
  await page.evaluate(() => { setLen('front9'); });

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
