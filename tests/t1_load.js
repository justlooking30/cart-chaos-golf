const { launch, shot } = require('./lib');
(async () => {
  const { browser, page, log } = await launch();
  const ran = await page.evaluate(() => [...document.scripts].filter(s => /js\//.test(s.src)).map(s => s.src.split('/').pop()));
  const defs = await page.evaluate(() => ({ PAUL: typeof PAUL, POP: typeof POP, startRange: typeof startRange, startHelpUp: typeof startHelpUp, diff: G.diff, diffOn: [...document.querySelectorAll('.diffBtn.on')].map(b => b.dataset.diff) }));
  await shot(page, '01_title');
  console.log(JSON.stringify({ scripts: ran.length, ran, defs, errors: log.errors, console: log.console, aborted: log.aborted.length }, null, 1));
  await browser.close();
})();
