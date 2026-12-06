// W6 PR#95 Time Trial name prompt: real Menu exit, Family mode, HUD overlap on phones. VP=phone|se|desktop  MODE=chaos|family
const path = require('path'); const { launch } = require('./lib');
(async () => {
  const vp = process.env.VP || 'phone', mode = process.env.MODE || 'chaos', OUT = process.env.OUT || '.';
  const dims = { phone: [390, 844], se: [375, 667], desktop: [1280, 720] }[vp]; if (vp === 'desktop') { process.env.VW = 1280; process.env.VH = 720; }
  const { browser, page, log } = await launch(vp === 'desktop' ? {} : { deviceName: vp === 'se' ? 'iPhone SE' : 'iPhone 14' }); await page.setViewportSize({ width: dims[0], height: dims[1] });
  const ev = (f, a) => page.evaluate(f, a), tag = `${vp}_${mode}`, R = {};
  const ok = (k, v, i) => console.log(tag, k, v ? 'PASS' : 'FAIL', i === undefined ? '' : String(JSON.stringify(i)).slice(0, 260));
  await ev(m => { try { localStorage.setItem('ccg-mode', m); } catch (e) {} }, mode); await page.reload(); await page.waitForFunction(() => window.__golf); await page.waitForTimeout(1500);
  await ev(() => { CHS.name = ''; CHS.tt = {}; chSave(); startDrive(); }); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(2000);
  const st = () => ev(() => ({ prompt: document.getElementById('chNamePrompt').classList.contains('open'), card: document.getElementById('chFinish').classList.contains('open'), name: CHS.name, run: !!TT.run, state: G.state, family: FAMILY.on }));
  const trial = async gates => { await ev(() => { chFinishClose(); if (CH.promptCancel) CH.promptCancel(); ttStart('fairway'); if (CH.hold === 'fly') chFlyEnd(); if (TT.run) TT.run.count = 0; }); await page.waitForFunction(() => TT.run && TT.run.count <= 0, null, { timeout: 30000 });
    const n = await ev(() => TT.gates.length), want = gates == null ? n : gates; for (let i = 0; i < want; i++) { await ev(i => { const g = TT.gates[i]; cart.pos.set(g.x, g.y, g.z); cart.v = 0; }, i); await page.waitForFunction(i => !TT.run || TT.run.next > i, i, { timeout: 30000 }); } };
  // quit mid-run through the real Menu button
  await trial(2); const vis = await ev(() => { const b = document.getElementById('dMenu'); const r = b.getBoundingClientRect(); return { w: r.width, x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  if (vis.w > 0) { if (vp === 'desktop') await page.mouse.click(vis.x, vis.y); else await page.touchscreen.tap(vis.x, vis.y); } else await ev(() => exitDrive());
  await page.waitForTimeout(800); let s = await st(); ok('quit via Menu mid-run: no prompt, no card, back on title', !s.prompt && !s.card && s.state === 'title', { s, menuVisible: vis.w > 0 });
  await ev(() => startDrive()); await page.waitForFunction(() => G.state === 'drive'); await page.waitForTimeout(1500);
  // finished run
  await trial(); await page.waitForTimeout(500); s = await st(); ok('finished run: prompt first, then (not yet) card', s.prompt && !s.card && s.family === (mode === 'family'), s);
  const lay = await ev(() => { const g = id => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vis: r.width > 0 && cs.display !== 'none' && cs.visibility !== 'hidden' }; };
    const card = document.querySelector('#chNamePrompt > *') ? document.querySelector('#chNamePrompt > *').getBoundingClientRect() : null; return { card: card && { l: card.left, t: card.top, r: card.right, b: card.bottom }, field: g('chPromptName'), ok: g('chPromptOk'), skip: g('chPromptSkip'), vw: innerWidth, vh: innerHeight }; });
  await page.screenshot({ path: path.join(OUT, `p95_${tag}_prompt.png`) });
  const inView = r => r && r.vis && r.l >= 0 && r.r <= lay.vw && r.t >= 0 && r.b <= lay.vh;
  ok('prompt: field, Submit, Skip all on screen and tappable; field in top half on phones', inView(lay.field) && inView(lay.ok) && inView(lay.skip) && (vp === 'desktop' || lay.field.b < lay.vh * .55), lay);
  // the prompt is a full-screen overlay (z 81): check nothing from the HUD is above it
  const top = await ev(() => { const f = document.getElementById('chPromptName').getBoundingClientRect(), o = document.getElementById('chPromptOk').getBoundingClientRect(); return [document.elementFromPoint(f.x + f.width / 2, f.y + f.height / 2).id, document.elementFromPoint(o.x + o.width / 2, o.y + o.height / 2).id]; });
  ok('prompt: nothing from the HUD sits over the field or Submit', top[0] === 'chPromptName' && top[1] === 'chPromptOk', top);
  // real taps: reject, then submit
  const tap = async sel => { const r = await ev(s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, sel); if (vp === 'desktop') await page.mouse.click(r[0], r[1]); else await page.touchscreen.tap(r[0], r[1]); await page.waitForTimeout(400); };
  await page.fill('#chPromptName', 'b1tch'); await tap('#chPromptOk'); s = await st(); ok('rejected name blocked', s.prompt && s.name === '', await ev(() => document.getElementById('chPromptErr').textContent));
  await page.fill('#chPromptName', 'Cassidy'); await tap('#chPromptOk'); s = await st(); ok('valid name saved, results card opens', !s.prompt && s.card && s.name === 'Cassidy', s); await page.screenshot({ path: path.join(OUT, `p95_${tag}_card.png`) });
  await trial(); await page.waitForTimeout(400); ok('saved name prefilled; one tap submits', await ev(() => document.getElementById('chPromptName').value === 'Cassidy')); await tap('#chPromptOk'); s = await st(); ok('one-tap submit', !s.prompt && s.card, s);
  await trial(); await page.waitForTimeout(400); await tap('#chPromptSkip'); s = await st(); ok('Skip -> results card, name kept', !s.prompt && s.card && s.name === 'Cassidy', s);
  if (vp === 'desktop') { await trial(); await page.waitForTimeout(400); await page.keyboard.press('Escape'); s = await st(); ok('Esc skips', !s.prompt && s.card, s); await trial(); await page.waitForTimeout(400); await page.fill('#chPromptName', 'Dana'); await page.keyboard.press('Enter'); await page.waitForTimeout(400); s = await st(); ok('Enter submits', !s.prompt && s.card && s.name === 'Dana', s); }
  ok('noJsErrors', !log.errors.length && !log.frame.length, { e: log.errors, f: log.frame }); await browser.close();
})().catch(e => { console.log('CRASH', e.message); process.exit(1); });
