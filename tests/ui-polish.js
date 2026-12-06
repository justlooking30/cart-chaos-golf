// #50: UI polish (toast sliver, fishing HUD overlap, help text, mph readout, reduced motion, aria-label). node tests/ui-polish.js
const { launch, shot } = require('./lib');
const SIZES = [['iPhone 390x844', 390, 844, 'iphone'], ['SE 375x667', 375, 667, 'iphone'], ['iPad 1024x1366', 1024, 1366, 'ipad'], ['desktop 1280x800', 1280, 800, null]];
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } else console.log('ok  ', m); };
const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
(async () => {
  for (const [name, w, h, kind] of SIZES) {
    const { browser, page, log } = await launch(kind === 'iphone' ? { device: 'iphone' } : kind === 'ipad' ? { deviceName: 'iPad Pro 11' } : {});
    await page.setViewportSize({ width: w, height: h });
    // 1. the hidden toast paints nothing (no orange sliver at the top centre)
    const t = await page.evaluate(() => { const e = document.getElementById('chToast'); return e ? getComputedStyle(e).visibility : 'none'; });
    ok(t === 'hidden' || t === 'none', name + ': #chToast is hidden when not shown (' + t + ')');
    // 6. aria-label
    ok(await page.$eval('#tSprint', e => !!e.getAttribute('aria-label')), name + ': #tSprint has an aria-label');
    // 3. help text matches the button
    const help = await page.$eval('.touchHelp', e => e.textContent);
    ok(!/🍹 Drink/.test(help) && /🍹/.test(help), name + ': help text no longer says "🍹 Drink"');
    await page.evaluate(() => startDrive()); await page.waitForTimeout(2000);
    await page.evaluate(() => { const f = document.getElementById('fishHud'); f.classList.remove('hidden'); document.body.classList.add('boat'); document.getElementById('driveHud').classList.add('hcDim'); });
    await page.waitForTimeout(800);
    const r = await page.evaluate(() => { const q = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom, w: b.width, vis: getComputedStyle(e).display !== 'none' }; };
      return { fish: q('#fishHud'), drink: q('#drinkBtn'), bar: q('#hcBar'), op: +getComputedStyle(document.getElementById('driveHud')).opacity, fs: parseFloat(getComputedStyle(document.getElementById('dSpeed')).fontSize), touch: document.body.classList.contains('touch') }; });
    if (r.touch) {
      ok(!overlap(r.fish, r.drink) && !overlap(r.fish, r.bar), name + ': fishing HUD clear of the drink and Menu buttons');
      ok(r.op >= .99, name + ': fishing HUD not dimmed (' + r.op + ')');
      if (w >= 700) ok(r.fs >= 34, name + ': mph readout is large on iPad (' + r.fs + 'px)');
      ok(r.fs >= 28, name + ': mph readout size ' + r.fs);
    }
    await page.evaluate(() => { document.body.classList.remove('boat'); }); await page.waitForTimeout(300);
    const op2 = await page.evaluate(() => +getComputedStyle(document.getElementById('driveHud')).opacity);
    ok(op2 >= .7, name + ': idle mph readout stays readable (opacity ' + op2 + ')');
    await shot(page, 'polish-' + w);
    ok(log.errors.length === 0, name + ': no page errors ' + log.errors.join('|'));
    await browser.close();
  }
  // 5. reduced motion
  const { browser, page, log } = await launch({});
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const rm = await page.evaluate(() => { koFlash(); const f = document.getElementById('flash'); return { op: f.style.opacity, bg: f.style.background, k: shakeK() }; });
  ok(rm.op === '' || rm.op === '0', 'reduced motion: koFlash does not flash (opacity "' + rm.op + '")');
  ok(rm.k === .25, 'reduced motion: shake scaled to ' + rm.k);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const nm = await page.evaluate(() => { koFlash(); return { op: document.getElementById('flash').style.opacity, k: shakeK() }; });
  ok(nm.op === '0.9' && nm.k === 1, 'normal motion: flash and full shake still work (' + JSON.stringify(nm) + ')');
  ok(log.errors.length === 0, 'no page errors');
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
