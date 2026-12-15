// Robust page load for the test suites. On a 4-CPU machine with software GL, two suites at once can push the first load of the game
// past Playwright's 30 s page.goto default, and the suite then dies before any assertion. gotoGame():
//   - loads with waitUntil 'domcontentloaded' (the 'load' event waits for every font and model request to settle) and a 90 s timeout (LOAD_TIMEOUT=ms to change it),
//   - then waits for the game's ready flag (window.__golf, set by the last script) under the same timeout,
//   - retries ONCE, and only when that load step timed out. Assertion failures, page errors and every other error are rethrown untouched,
//     and a second timeout is rethrown too, so a game that really does not load still fails the suite.
// Usage: const { gotoGame } = require('./gotogame'); await gotoGame(page, 'file://' + root + '/index.html' [, { ready: () => window.__golf && __golf.G.state === 'title' }]);
const isLoadTimeout = e => !!e && e.name === 'TimeoutError' && /page\.goto|page\.waitForFunction|waitForFunction|Timeout \d+ms exceeded/.test(String(e.message));
exports.isLoadTimeout = isLoadTimeout;
exports.gotoGame = async (page, url, opt = {}) => {
  const timeout = opt.timeout || +process.env.LOAD_TIMEOUT || 90000, ready = opt.ready || (() => window.__golf);
  for (let attempt = 0; ; attempt++) {
    const t0 = Date.now();
    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
      await page.waitForFunction(ready, null, { timeout });
      exports.lastLoadMs = Date.now() - t0; exports.retries = exports.retries || 0;
      return page;
    } catch (e) {
      if (attempt === 0 && isLoadTimeout(e)) { exports.retries = (exports.retries || 0) + 1; console.log(`[gotogame] load timed out after ${Date.now() - t0} ms; retrying once`); continue; }
      throw e;
    }
  }
};
