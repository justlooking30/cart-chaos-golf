/* #140: Settings / About reachable on every phone and desktop size, accessibility. For phone 390x844, 375x667, 844x390 and desktop 1280x720, in Classic (chaos) and Family
   mode, at Text size Normal, Large and XL: Done is always on screen and the list scrolls, About links are 44 px targets, the storage keys are tucked in a closed
   details, dialogs have roles and take / return focus, HUD text is >= 13 px at Normal, button labels follow Text size, reduced motion is honoured.
   Screenshots go to $SHOTS (default /tmp). Run: node tests/settings_a11y.test.js [GAME_ROOT] */
const { chromium } = require('playwright'); const path = require('path');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..')), SHOTS = process.env.SHOTS || '/tmp';
const VPS = [['phone-390x844', 390, 844, true], ['small-375x667', 375, 667, true], ['land-844x390', 844, 390, true], ['desk-1280x720', 1280, 720, false]];
const ONLY = process.env.VP ? process.env.VP.split(',') : null;
let fails = 0; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails++; };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  const tbtnSize = {};
  for (const [vn, w, h, touch] of VPS) { if (ONLY && !ONLY.includes(vn.split('-')[0])) continue;
    for (const mode of ['chaos', 'family']) for (const ts of ['normal', 'large', 'xl']) {
      const tag = `${vn} ${mode} ${ts}`, errors = [];
      const c = await b.newContext({ viewport: { width: w, height: h }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 1 });
      await c.addInitScript(([m, s]) => { try { localStorage.setItem('ccg-mode', m); localStorage.setItem('ccg-textsize', s); } catch (e) {} }, [mode, ts]);
      const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message));
      await p.goto('file://' + root + '/index.html', { timeout: 180000 }); await p.waitForTimeout(2200);
      const full = ts !== 'large'; // the focus / zoom / screenshot checks run once per mode+viewport (Normal and XL); Large gets the geometry checks
      for (const id of ['settingsSheet', 'aboutSheet']) {
        const opener = `[data-open="${id}"]`;
        await p.focus(opener); await p.keyboard.press('Enter'); await p.waitForTimeout(250);
        const r = await p.evaluate(id => { const s = document.getElementById(id), pan = s.querySelector('.panel'), body = s.querySelector('.sheetBody'), d = s.querySelector('.sheetClose').getBoundingClientRect(), pr = pan.getBoundingClientRect();
          const links = [...s.querySelectorAll('a')].map(a => a.getBoundingClientRect().height);
          return { role: s.getAttribute('role'), modal: s.getAttribute('aria-modal'), name: s.getAttribute('aria-labelledby') || s.getAttribute('aria-label'), done: [d.top, d.bottom], inside: pr.top >= 0 && pr.bottom <= innerHeight && pr.left >= 0 && pr.right <= innerWidth,
            scrolls: body.scrollHeight > body.clientHeight, bodyScrolls: getComputedStyle(body).overflowY, focusIn: s.contains(document.activeElement), links, text: s.innerText, vh: innerHeight, meta: document.querySelector('meta[name=viewport]').content }; }, id);
        check(r.done[0] >= 0 && r.done[1] <= r.vh && r.inside, `${tag}: ${id} fits the screen and Done is on screen without scrolling (Done ${Math.round(r.done[0])}..${Math.round(r.done[1])} of ${r.vh})`);
        check(r.bodyScrolls === 'auto', `${tag}: ${id} list scrolls inside the panel${r.scrolls ? '' : ' (not needed at this size)'}`);
        check(r.role === 'dialog' && r.modal === 'true' && !!r.name, `${tag}: ${id} is a labelled modal dialog`);
        if (id === 'aboutSheet') {
          check(r.links.length >= 9 && Math.min(...r.links) >= 44, `${tag}: About links are >= 44 px tall (min ${Math.round(Math.min(...r.links))}, n=${r.links.length})`);
          check(!/ccg-/.test(r.text), `${tag}: About does not show the raw storage keys until Technical details is opened`);
          check(/What is saved/.test(r.text), `${tag}: About has the plain-language summary of what is saved`);
        }
        if (full) {
          check(r.focusIn, `${tag}: focus moves into ${id} when it opens`);
          check(/maximum-scale=4/.test(r.meta) && /user-scalable=yes/.test(r.meta), `${tag}: pinch zoom allowed while ${id} is open`);
          // Tab wraps inside the dialog
          const wrap = await p.evaluate(id => { const s = document.getElementById(id), f = [...s.querySelectorAll('button:not([hidden]), a[href], summary, select')].filter(x => x.getClientRects().length); f[f.length - 1].focus(); return f.length; }, id);
          await p.keyboard.press('Tab');
          check(await p.evaluate(id => document.getElementById(id).contains(document.activeElement), id), `${tag}: Tab from the last control stays inside ${id} (${wrap} controls)`);
          if (ts === 'normal' && mode === 'chaos') await p.screenshot({ path: `${SHOTS}/${id}-${vn}-top.png` });
        }
        // scroll to the bottom: Done stays put, the last content is reachable
        await p.evaluate(id => { const b = document.querySelector('#' + id + ' .sheetBody'); b.scrollTop = b.scrollHeight; }, id); await p.waitForTimeout(100);
        check(await p.evaluate(id => { const d = document.querySelector('#' + id + ' .sheetClose').getBoundingClientRect(); return d.top >= 0 && d.bottom <= innerHeight; }, id), `${tag}: ${id} Done still on screen after scrolling the list to the end`);
        if (full && ts === 'xl' && mode === 'chaos') await p.screenshot({ path: `${SHOTS}/${id}-${vn}-bottom-xl.png` });
        if (full) { await p.keyboard.press('Escape'); await p.waitForTimeout(250);
          check(await p.evaluate(sel => document.activeElement === document.querySelector(sel), opener), `${tag}: Esc closes ${id} and focus returns to its button`);
          check(await p.evaluate(() => /maximum-scale=1/.test(document.querySelector('meta[name=viewport]').content)), `${tag}: zoom locked again after ${id} closes`);
        } else { await p.click(`#${id} .sheetClose`); await p.waitForTimeout(200); }
      }
      { // Stats & goals sheet (js/progress.js): dialog, scrolling body, Done always on screen, in every tab
        if (full) { await p.focus('#progLine').catch(() => {}); await p.keyboard.press('Enter'); } else await p.evaluate(() => { progReload(); progTab = 'goals'; progRender(); openSheet('progSheet'); });
        await p.waitForTimeout(300);
        const focusIn = await p.evaluate(() => document.getElementById('progSheet').contains(document.activeElement));
        for (const tab of ['goals', 'stats', 'bests', 'extras']) {
          await p.evaluate(t => { progTab = t; progRender(); }, tab); await p.waitForTimeout(100);
          const r = await p.evaluate(() => { const s = document.getElementById('progSheet'), pan = s.querySelector('.panel'), pane = s.querySelector('.progPane'), d = s.querySelector('.sheetClose').getBoundingClientRect(), pr = pan.getBoundingClientRect();
            return { role: s.getAttribute('role'), modal: s.getAttribute('aria-modal'), name: s.getAttribute('aria-label'), done: [d.top, d.bottom], inside: pr.top >= 0 && pr.bottom <= innerHeight && pr.left >= 0 && pr.right <= innerWidth, ov: pane && getComputedStyle(pane).overflowY, focusIn: s.contains(document.activeElement), vh: innerHeight }; });
          check(r.done[0] >= 0 && r.done[1] <= r.vh && r.inside, `${tag}: Stats sheet (${tab}) fits and Done is on screen (Done ${Math.round(r.done[0])}..${Math.round(r.done[1])} of ${r.vh})`);
          if (tab === 'goals') { check(r.role === 'dialog' && r.modal === 'true' && !!r.name, `${tag}: Stats sheet is a labelled modal dialog`); check(r.ov === 'auto', `${tag}: Stats list scrolls inside the panel`); if (full) check(focusIn, `${tag}: focus moves into the Stats sheet`); }
        }
        if (full) { check(await p.evaluate(() => document.getElementById('progSheet').contains(document.activeElement)), `${tag}: focus stays in the Stats sheet after a tab redraw`); await p.keyboard.press('Escape'); await p.waitForTimeout(250); check(await p.evaluate(() => document.activeElement && document.activeElement.id === 'progLine'), `${tag}: Esc closes the Stats sheet and focus returns to its button`); }
        else { await p.evaluate(() => closeSheets()); await p.waitForTimeout(150); }
      }
      // About: the technical list is there, in a closed details, and still matches the keys (about_sheet.test.js checks every key)
      check(await p.evaluate(() => { const d = document.querySelector('#aboutSheet details.privTech'); return !!d && !d.open && /ccg-mode/.test(d.textContent); }), `${tag}: technical key list kept in a collapsed details`);
      if (full && ts === 'xl') { // in-game: HUD text size and labels
        await p.click('#startBtn'); await p.waitForTimeout(500);
        if (await p.evaluate(() => !document.getElementById('premise').classList.contains('hidden'))) { await p.click('#premiseGo'); }
        await p.waitForFunction(() => window.__golf && window.__golf.G.state === 'aim', null, { timeout: 90000 }).catch(() => {});
        await p.waitForTimeout(800);
        const hud = await p.evaluate(() => { const out = []; for (const e of document.querySelectorAll('#tl *, #tr *')) { if (!e.childElementCount && e.textContent.trim() && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden') out.push(parseFloat(getComputedStyle(e).fontSize)); }
          return { min: Math.min(...out), n: out.length, ts: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ts')) }; });
        check(hud.n >= 4 && hud.min >= 13 * hud.ts - .01, `${tag}: HUD text in #tl/#tr is >= 13px x text size (min ${hud.min}px, scale ${hud.ts}, n=${hud.n})`);
        { const ov = await p.evaluate(() => { const R = s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width ? r : null; }, bad = [];
            const names = ['#tl', '#tr', '#drinkBtn', '#bagBtn', '#golfMenuBtn', '#meterWrap'], rs = names.map(R);
            for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (!a || !b) continue; if ((names[i] === '#tr' && names[j] === '#bagBtn') || (names[i] === '#tl' && names[j] === '#golfMenuBtn')) continue; if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(names[i] + '/' + names[j]); }
            return bad; });
          check(!ov.length, `${tag}: aim HUD (cards, drink, Bag, Menu, meter) has no overlaps${ov.length ? ': ' + ov.join(', ') : ''}`); }
        if (touch) {
          const tb = await p.evaluate(() => [...document.querySelectorAll('.tbtn')].filter(e => e.getClientRects().length).map(e => { const cs = getComputedStyle(e), r = e.getBoundingClientRect(); return { id: e.id, fs: parseFloat(cs.fontSize), fits: e.scrollWidth <= e.clientWidth + 1 && r.right <= innerWidth && r.bottom <= innerHeight }; }));
          check(tb.length >= 3 && tb.every(x => x.fits), `${tag}: button labels fit their buttons at XL (${tb.map(x => x.id + ':' + x.fs).join(' ')})`);
          tbtnSize[vn + mode] = tb.find(x => x.id === 'tSwing').fs;
        }
        await p.screenshot({ path: `${SHOTS}/hud-${vn}-${mode}-xl.png` });
      }
      check(!errors.length, `${tag}: no JS errors${errors.length ? ': ' + errors[0] : ''}`);
      await c.close();
    }
  }
  for (const [vw, vh] of [[375, 667], [390, 844]]) { // putting gardens HUD at XL on a portrait phone: no overlaps, the meter makes room
    const c = await b.newContext({ viewport: { width: vw, height: vh }, isMobile: true, hasTouch: true }); await c.addInitScript(() => { localStorage.setItem('ccg-mode', 'chaos'); localStorage.setItem('ccg-textsize', 'xl'); });
    const p = await c.newPage(); await p.goto('file://' + root + '/index.html', { timeout: 180000 }); await p.waitForTimeout(2200);
    await p.click('#startBtn'); await p.waitForTimeout(500); if (await p.evaluate(() => !document.getElementById('premise').classList.contains('hidden'))) await p.click('#premiseGo');
    await p.waitForFunction(() => window.__golf && window.__golf.G.state === 'aim', null, { timeout: 90000 }).catch(() => {});
    await p.evaluate(() => volcEnter()); await p.waitForFunction(() => G.volc && H.volcg && G.state === 'aim', null, { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1500);
    const ov = await p.evaluate(() => { const R = s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return r.width ? r : null; }, bad = [], names = ['#tl', '#tr', '#drinkBtn', '#bagBtn', '#golfMenuBtn', '#meterWrap'], rs = names.map(R);
      for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], q = rs[j]; if (!a || !q) continue; if ((names[i] === '#tr' && names[j] === '#bagBtn') || (names[i] === '#tl' && names[j] === '#golfMenuBtn')) continue; if (a.left < q.right - 1 && q.left < a.right - 1 && a.top < q.bottom - 1 && q.top < a.bottom - 1) bad.push(names[i] + '/' + names[j]); }
      return { bad, gardens: !!(G.volc && H.volcg), shown: rs.filter(Boolean).length }; });
    check(ov.gardens && ov.shown >= 3, `gardens ${vw}x${vh} XL: in the putting gardens in aim (${ov.shown} HUD pieces shown)`);
    check(!ov.bad.length, `gardens ${vw}x${vh} XL: HUD has no overlaps${ov.bad.length ? ': ' + ov.bad.join(', ') : ''}`);
    await p.screenshot({ path: `${SHOTS}/gardens-${vw}x${vh}-xl.png` }); await c.close();
  }
  { // golf Menu (js/golfmenu.js): same dialog semantics and focus handling as the sheets, text scales
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await c.addInitScript(() => { localStorage.setItem('ccg-mode', 'chaos'); localStorage.setItem('ccg-textsize', 'xl'); });
    const p = await c.newPage(); await p.goto('file://' + root + '/index.html', { timeout: 180000 }); await p.waitForTimeout(2200);
    await p.click('#startBtn'); await p.waitForTimeout(500); if (await p.evaluate(() => !document.getElementById('premise').classList.contains('hidden'))) await p.click('#premiseGo');
    await p.waitForFunction(() => window.__golf && window.__golf.G.state === 'aim', null, { timeout: 90000 }).catch(() => {}); await p.waitForTimeout(600);
    await p.click('#golfMenuBtn'); await p.waitForTimeout(300);
    const g = await p.evaluate(() => { const m = document.getElementById('golfMenu'), r = m.querySelector('.panel').getBoundingClientRect(); return { role: m.getAttribute('role'), modal: m.getAttribute('aria-modal'), name: m.getAttribute('aria-label') || m.getAttribute('aria-labelledby'), focusIn: m.contains(document.activeElement), fs: parseFloat(getComputedStyle(m.querySelector('#gmResume')).fontSize), inside: r.top >= 0 && r.bottom <= innerHeight }; });
    check(g.role === 'dialog' && g.modal === 'true', 'golf Menu is a modal dialog' + (g.name ? '' : ' (no name)')); check(g.focusIn, 'focus moves into the golf Menu'); check(g.fs >= 20 * 1.3 - .5, `golf Menu button text scales with Text size (${g.fs}px at XL)`); check(g.inside, 'golf Menu panel fits the screen');
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    check(await p.evaluate(() => document.activeElement && document.activeElement.id === 'golfMenuBtn'), 'closing the golf Menu returns focus to its Menu button');
    await c.close();
  }
  { // loading overlay: no bar animation with reduced motion
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }); const p = await c.newPage(); await p.goto('file://' + root + '/index.html', { timeout: 180000 });
    const t = await p.evaluate(() => { const e = document.getElementById('loadBar'), d = getComputedStyle(e).transitionDuration; return parseFloat(d) * (/ms/.test(d) ? .001 : 1); });
    check(t < .01, `reduced motion: loading bar transition is ${t}s`); await c.close();
  }
  { // button labels scale with Text size: SWING label is bigger at XL than at Normal
    const sizes = {}; for (const ts of ['normal', 'xl']) {
      const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await c.addInitScript(s => { localStorage.setItem('ccg-mode', 'chaos'); localStorage.setItem('ccg-textsize', s); }, ts);
      const p = await c.newPage(); await p.goto('file://' + root + '/index.html', { timeout: 180000 }); await p.waitForTimeout(1500);
      sizes[ts] = await p.evaluate(() => parseFloat(getComputedStyle(document.getElementById('tSwing')).fontSize)); await c.close(); }
    check(sizes.xl > sizes.normal, `button labels scale with Text size (SWING ${sizes.normal}px -> ${sizes.xl}px)`);
  }
  { // reduced motion: CSS animations and transitions are effectively off
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' }); await c.addInitScript(() => localStorage.setItem('ccg-mode', 'chaos'));
    const p = await c.newPage(); await p.goto('file://' + root + '/index.html', { timeout: 180000 }); await p.waitForTimeout(1500);
    const rm = await p.evaluate(() => { const e = document.getElementById('fade'), cs = getComputedStyle(e); return { t: parseFloat(cs.transitionDuration) * (/ms/.test(cs.transitionDuration) ? .001 : 1), shake: shakeK() }; });
    check(rm.t < .01, `reduced motion: #fade transition is ${rm.t}s`); check(rm.shake <= .25, `reduced motion: camera shake scaled to ${rm.shake}`); await c.close();
  }
  await b.close(); console.log(fails ? fails + ' failed' : 'all passed'); process.exit(fails ? 1 : 0);
})();
