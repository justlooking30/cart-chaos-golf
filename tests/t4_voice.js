const { launch } = require('./lib');
(async () => {
  const { browser, page, log } = await launch();
  await page.evaluate(() => { startGame(); });
  const r = await page.evaluate(async () => {
    for (const id of ['heart','nicole']) { await new Promise(r => { const s = document.createElement('script'); s.src = 'voices/voice-' + id + '.js'; s.onload = s.onerror = r; document.head.appendChild(s); }); }
    const out = { paulClipsAtLoad: !!window.PAUL_CLIPS };
    loadPaulVoice(); await new Promise(r => setTimeout(r, 3000));
    out.paulClips = !!window.PAUL_CLIPS; out.paulClipCount = window.PAUL_CLIPS ? Object.keys(window.PAUL_CLIPS).length : 0;
    out.paulKeyedLine = typeof voiceKey === 'function' ? !!(window.PAUL_CLIPS && Object.keys(window.PAUL_CLIPS).length) : 'no voiceKey';
    // Daisy packs: which exist, do they contain keys for HELP_LINES
    const clean = t => t.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\.\.\./g, ', ').replace(/\b([A-Z]{2,})\b/g, w => w === 'I' ? w : w.toLowerCase()).replace(/\s+/g, ' ').trim();
    const lines = Object.entries(HELP_LINES).flatMap(([k, a]) => a.map(t => [k, t]));
    out.packs = {};
    for (const [name, pack] of Object.entries(window.DAISY_CLIPS || {})) out.packs[name] = { n: Object.keys(pack).length, missing: lines.filter(([k, t]) => !pack[voiceKey(clean(t))]).map(([k, t]) => k + ': ' + t) };
    out.daisyLoaded = Object.keys(window.DAISY_CLIPS || {});
    return out;
  });
  console.log(JSON.stringify({ r, errors: log.errors }, null, 1));
  await browser.close();
})();
