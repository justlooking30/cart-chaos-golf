/* Screenshots of the hole-to-hole races and the Free drive guides (390x844 phone, 1280x720 desktop; also 844x390 and Large / XL text).
   Run: node tools/hole_race_shots.js OUT_DIR [GAME_ROOT]. Needs Playwright; three.js comes from vendor/three. */
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs');
const { threePath } = require('../tests/three_path');
const out = path.resolve(process.argv[2] || 'shots'), root = path.resolve(process.argv[3] || path.join(__dirname, '..')); fs.mkdirSync(out, { recursive: true });
const SIZES = [{ n: '390x844', w: 390, h: 844, mobile: true, dsf: 2 }, { n: '1280x720', w: 1280, h: 720, mobile: false, dsf: 1 }, { n: '844x390', w: 844, h: 390, mobile: true, dsf: 2 }];
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const S of SIZES) for (const text of S.n === '390x844' ? ['', 'xl'] : ['']) {
    const c = await b.newContext({ viewport: { width: S.w, height: S.h }, deviceScaleFactor: S.dsf, isMobile: S.mobile, hasTouch: S.mobile }), p = await c.newPage(), tag = S.n + (text ? '-' + text : '');
    await p.route('**/*', r => { const u = r.request().url(); if (u.startsWith('file:')) return r.continue();
      if (/GLTFLoader/.test(u)) return r.fulfill({ path: threePath(root, 'gltf'), contentType: 'text/javascript' });
      if (/three(\.min)?\.js|r128/.test(u)) return r.fulfill({ path: threePath(root, 'three'), contentType: 'text/javascript' });
      return r.abort(); });
    await p.addInitScript(t => { try { localStorage.setItem('ccg-tt-seen', '1'); localStorage.setItem('ccg-hc-hint1', '1'); localStorage.setItem('ccg-hc-keys1', '1'); if (t) localStorage.setItem('ccg-textsize', t); } catch (e) {} }, text);
    await p.goto('file://' + root + '/index.html'); await p.waitForTimeout(3000);
    const shot = async name => { await p.waitForTimeout(900); await p.screenshot({ path: path.join(out, `${tag}-${name}.png`) }); console.log('shot', `${tag}-${name}`); };
    await p.evaluate(() => { const c = document.getElementById('pickChaos'); if (c && c.offsetParent) c.click(); }); await p.waitForTimeout(500);
    await p.evaluate(() => { const g = document.getElementById('guidedSkipMenu'); if (g && g.offsetParent) g.click(); });
    // 1. the race menu (and the same menu on the coast, 3 holes)
    await p.evaluate(() => document.getElementById('ttBtn').click()); await p.waitForTimeout(400); await shot('1-race-menu');
    await p.evaluate(() => { document.querySelector('#ttSheet .hrSeg [data-n="3"]').click(); }); await p.waitForTimeout(200);
    await p.evaluate(() => { document.querySelector('#ttSheet .hrNums [data-start="2"]').click(); }); await shot('1b-race-menu-3-holes');
    // 2. a race mid-hole: holes 2-3, a few gates in
    await p.evaluate(() => { document.querySelector('#ttSheet .hrSeg [data-n="2"]').click(); document.querySelector('#ttSheet .hrNums [data-start="1"]').click(); document.getElementById('hrStart').click(); });
    await p.waitForFunction(() => TT.run && G.state === 'drive', null, { timeout: 30000 });
    await p.evaluate(() => { if (CH.hold === 'fly') chFlyEnd(); TT.run.count = 0; TT.run.t = 14.2; const a = TT.gates[0], g = TT.gates[1], x = a.x + (g.x - a.x) * .45, z = a.z + (g.z - a.z) * .45; cart.pos.set(x, heightAt(x, z), z); cart.h = Math.atan2(g.x - x, g.z - z); cart.v = 8; TT.run.next = 1; TT.run.splits.push(9.8); }); await p.waitForTimeout(700);
    await p.evaluate(() => { const a = TT.gates[0], g = TT.gates[1], x = a.x + (g.x - a.x) * .5, z = a.z + (g.z - a.z) * .5; cart.pos.set(x, heightAt(x, z), z); cart.h = Math.atan2(g.x - x, g.z - z); cart.v = 8; }); await shot('2-mid-hole');
    // 3. hole to hole: the green of hole 2, the fade and the card
    await p.evaluate(() => { for (let i = TT.run.next; i < TT.gates.length; i++) { const g = TT.gates[TT.run.next]; if (!g || TT.run.trans) break; cart.pos.set(g.x, g.y, g.z); cart.v = 0; ttTick(.02, false); } });
    await p.waitForTimeout(150); await shot('3-hole-to-hole');
    await p.waitForFunction(() => TT.run && !TT.run.trans && TT.run.leg === 1, null, { timeout: 30000 }); await shot('3b-next-tee');
    // 4. the finish: through the last hole, name prompt skipped, the card
    await p.evaluate(() => { for (let i = 0; i < 40 && TT.run && !TT.run.trans; i++) { const g = TT.gates[TT.run.next]; if (!g) break; cart.pos.set(g.x, g.y, g.z); cart.v = 0; ttTick(.02, false); } });
    await p.waitForTimeout(600); const prompt = await p.evaluate(() => document.getElementById('chNamePrompt').classList.contains('open')); if (prompt) { await shot('4a-finish-name'); await p.evaluate(() => document.getElementById('chPromptSkip').click()); await p.waitForTimeout(500); }
    await shot('4-finish');
    await p.evaluate(() => chFinishClose());
    // 5. Free drive: pick a hole, then the light guide
    await p.evaluate(() => { chLeaveDrive(); exitDrive(); }); await p.waitForTimeout(800);
    await p.evaluate(() => document.getElementById('driveBtn').click()); await p.waitForFunction(() => G.state === 'drive', null, { timeout: 30000 }); await p.waitForTimeout(500);
    await p.evaluate(() => document.getElementById('dHole').click()); await p.waitForTimeout(400); await shot('5a-free-drive-picker');
    await p.evaluate(() => document.querySelector('#fdSheet .hrList [data-hole="3"]').click()); await p.waitForTimeout(2500);
    await shot('5-free-drive-guides'); await c.close();
  }
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
