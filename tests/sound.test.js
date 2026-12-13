/* Sound pass (#144): every sfx plays with a mocked AudioContext, every music track compiles and loops, music starts only after a gesture,
   stops on mute / Off, pauses when the tab is hidden, switches by scene (chase ends with a jingle), ducks under voice lines, ambience follows the place,
   and the Music / Effects volumes persist. Run: node tests/sound.test.js   (Playwright; three.js is vendored)  */
const { launch, ROOT, reloadKeepStorage } = require('./lib');
const fails = [];
const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails.push(msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// A fake AudioContext: every node/param is a recording Proxy, so any call the sound code makes either works or throws here.
const MOCK = () => {
  const calls = { start: 0, connect: 0, created: 0 }; window.__mock = calls;
  const PARAMS = new Set(['frequency', 'gain', 'Q', 'detune', 'delayTime', 'playbackRate', 'threshold', 'ratio']);
  const param = () => new Proxy({ value: 0 }, { get: (t, k) => k in t ? t[k] : () => undefined, set: (t, k, v) => { t[k] = v; return true; } });
  const node = () => { calls.created++; const store = {}; return new Proxy(store, {
    get(t, k) { if (k in t) return t[k]; if (PARAMS.has(k)) return t[k] = param(); if (k === 'connect') return n => { calls.connect++; return n; }; if (k === 'start') return () => { calls.start++; }; if (k === 'getChannelData') return () => new Float32Array(64); return () => undefined; },
    set(t, k, v) { t[k] = v; return true; } }); };
  class Ctx { constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.destination = node(); setInterval(() => { this.currentTime += .1; }, 100); }
    createBuffer(c, n) { return { getChannelData: () => new Float32Array(n) }; } resume() { return Promise.resolve(); } suspend() { return Promise.resolve(); } }
  for (const m of ['createOscillator', 'createGain', 'createBiquadFilter', 'createBufferSource', 'createConvolver', 'createDelay', 'createDynamicsCompressor', 'createStereoPanner', 'createWaveShaper']) Ctx.prototype[m] = function () { return node(); };
  window.AudioContext = window.webkitAudioContext = Ctx;
};

(async () => {
  /* ---- 1. every sfx with a mocked AudioContext ---- */
  console.log('sfx with a mocked AudioContext');
  {
    const { browser, page, log } = await launch(); await page.close();
    const p2 = await browser.newPage(); await p2.addInitScript(MOCK); await p2.addInitScript(() => { try { localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} });
    const errs = []; p2.on('pageerror', e => errs.push(e.message)); await p2.goto('file://' + ROOT + '/index.html'); await p2.waitForFunction(() => window.__golf);
    await p2.mouse.click(200, 200); await p2.waitForTimeout(400);
    const r = await p2.evaluate(() => {
      const names = ['thwack', 'putt', 'splash', 'thud', 'horn', 'splat', 'cheer', 'cup', 'bonk', 'meter', 'tap', 'skid', 'land', 'gull', 'reel', 'clink', 'rattle', 'pour', 'lighter'];
      const missing = names.filter(n => typeof sfx[n] !== 'function'), thrown = []; const s0 = window.__mock.start;
      for (const n of names) { try { sfx[n](); } catch (e) { thrown.push(n + ': ' + e.message); } }
      for (const c of [0, 3, 9, 11]) { G.club = c; try { sfx.thwack(); } catch (e) { thrown.push('thwack club ' + c + ': ' + e.message); } }
      for (const k of ['turf', 'rough', 'green', 'sand', 'water']) { try { landSound(k, 1); } catch (e) { thrown.push('land ' + k + ': ' + e.message); } }
      for (const h of HORNS) { try { h.play(); } catch (e) { thrown.push('horn ' + h.name + ': ' + e.message); } }
      try { birdCall(.05); gullCall(.05); musicStinger(); } catch (e) { thrown.push('ambience: ' + e.message); }
      return { missing, thrown, started: window.__mock.start - s0 };
    });
    check(!r.missing.length, 'every sfx name exists' + (r.missing.length ? ': ' + r.missing : ''));
    check(!r.thrown.length, 'every sfx, club type, landing surface and horn plays without error' + (r.thrown.length ? ': ' + r.thrown[0] : ''));
    check(r.started > 60, 'the effects actually create sound sources (' + r.started + ')');
    check(!errs.length, 'no page errors with the mock' + (errs.length ? ': ' + errs[0] : ''));
    await browser.close();
  }

  /* ---- 2. tracks are well formed ---- */
  const { browser, page, log } = await launch();
  console.log('music data');
  const td = await page.evaluate(() => Object.keys(MUSIC).map(id => { const t = MUSIC[id]; return { id, bars: t.chords.length, len: t.c.len, secs: t.c.len * 60 / t.bpm / 4, events: t.c.ev.reduce((a, e) => a + e.length, 0), insts: t.parts.map(p => p.inst).filter(i => !INST[i]) }; }));
  check(td.length === 6 && ['menu', 'golf', 'chase', 'drive', 'island', 'gardens'].every(i => td.some(t => t.id === i)), 'six tracks: ' + td.map(t => t.id).join(', '));
  for (const t of td) check(t.len === t.bars * 16 && t.secs > 10 && t.secs < 40 && t.events > 50 && !t.insts.length, `${t.id}: ${t.bars} bars, ${t.secs.toFixed(1)} s loop, ${t.events} events, instruments exist`);
  const bad = await page.evaluate(() => { try { compileTrack({ name: 'x', bpm: 100, chords: ['C'], parts: [{ k: 'lead', inst: 'pad', pat: 'C5 C5' }] }); return false; } catch (e) { return true; } });
  check(bad, 'a malformed lead pattern is rejected');

  /* ---- 3. music starts only after a gesture ---- */
  console.log('gesture, mute, hidden');
  check(await page.evaluate(() => AC === null && SND.cur === null), 'no AudioContext and no music before the first tap');
  await page.mouse.click(300, 200); await page.waitForFunction(() => SND.cur && SND.cur.id === 'menu', null, { timeout: 15000 }).catch(() => {});
  check(await page.evaluate(() => AC && AC.state === 'running' && SND.cur && SND.cur.id === 'menu'), 'title theme starts after the first tap');
  const notes = () => page.evaluate(() => SND.stats.notes);
  let n0 = await notes(); await page.waitForFunction(n => SND.stats.notes > n, n0, { timeout: 15000 }).catch(() => {}); check(await notes() > n0, 'the sequencer keeps scheduling notes'); // (waits for a note, not a fixed 1.8 s: a starved CI runner schedules late)
  // M mutes everything
  await page.evaluate(() => toggleMute()); await sleep(900); // (the M key is checked below, in a round: the title ignores keys while a button has focus)
  check(await page.evaluate(() => muted && !SND.cur && master.gain.value < .01), 'muting stops the music and zeroes the master gain');
  n0 = await notes(); await sleep(1200); check(await notes() === n0, 'no notes are scheduled while muted');
  await page.evaluate(() => toggleMute()); await page.waitForFunction(() => SND.cur && SND.cur.id === 'menu', null, { timeout: 8000 }).catch(() => {});
  check(await page.evaluate(() => !muted && SND.cur && SND.cur.id === 'menu' && master.gain.value > .3), 'unmuting brings the music back');
  // hidden tab: the context is suspended and nothing is scheduled
  await page.evaluate(() => { window.__vis = 'hidden'; Object.defineProperty(document, 'visibilityState', { get: () => window.__vis, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(600); check(await page.evaluate(() => AC.state === 'suspended'), 'hiding the tab suspends the audio');
  n0 = await notes(); await sleep(1200); check(await notes() === n0, 'no notes are scheduled while the tab is hidden');
  await page.evaluate(() => { window.__vis = 'visible'; document.dispatchEvent(new Event('visibilitychange')); }); await sleep(1500);
  check(await page.evaluate(() => AC.state === 'running') && await notes() > n0, 'showing the tab again resumes the music');

  /* ---- 4. scenes, jingle, ducking, ambience (state is set and read inside one task, so no frame sees it) ---- */
  console.log('scenes');
  await page.evaluate(() => document.getElementById('startBtn').click()); await page.waitForFunction(() => G.state === 'aim', null, { timeout: 120000 });
  await page.waitForFunction(() => SND.cur && SND.cur.id === 'golf', null, { timeout: 10000 }).catch(() => {});
  check(await page.evaluate(() => SND.cur && SND.cur.id === 'golf'), 'a hole plays the calm round bed');
  const sc = await page.evaluate(() => {
    const keep = { st: G.state, enc: G.enc, vol: G.volc, sec: G.secret }, out = {};
    G.state = 'chase'; out.chase = wantedTrack(); G.state = 'drive'; out.drive = wantedTrack(); G.volc = true; out.gardens = wantedTrack(); G.volc = false; G.secret = true; out.island = wantedTrack(); G.secret = false; G.state = 'title'; out.title = wantedTrack();
    G.state = 'chase'; audioTick(); out.chaseNow = SND.cur && SND.cur.id; const n = SND.stats.notes; G.state = keep.st; audioTick(); out.after = SND.cur && SND.cur.id; out.jingle = SND.stats.notes - n; G.enc = keep.enc; G.volc = keep.vol; G.secret = keep.sec;
    return out;
  });
  check(sc.chase === 'chase' && sc.drive === 'drive' && sc.gardens === 'gardens' && sc.island === 'island' && sc.title === 'menu', 'scene -> track: ' + JSON.stringify([sc.chase, sc.drive, sc.gardens, sc.island, sc.title]));
  check(sc.chaseNow === 'chase' && sc.after === 'golf' && sc.jingle >= 8, `the chase cue starts, then resolves with a jingle and back to the round bed (${sc.chaseNow} -> ${sc.after}, +${sc.jingle} notes)`);
  const dk = await page.evaluate(async () => { clipAudio = { paused: false, ended: false }; audioTick(); const on = SND.duck; clipAudio = null; audioTick(); return { on, off: SND.duck }; });
  check(dk.on < .5 && dk.off === 1, `music ducks while a voice line plays and returns after (${dk.on} / ${dk.off})`);
  await page.waitForTimeout(300);
  // #184: Parkland runs along the sea too, so every hole has the surf, the gulls and the breeze (with some birdsong inland of the shore)
  const amb = await page.evaluate(() => { const k = G.course, kl = G.len, o = { parkland: [] }; G.course = 'parkland'; G.len = 'full9'; for (let h = 0; h < HOLES.length; h++) { loadHole(h); audioTick(); o.parkland.push({ ...AMB.lv }); } G.course = k; G.len = kl; loadHole(G.hole); return o; });
  check(amb.parkland.length === 9 && amb.parkland.every(l => l.surf > .1 && l.gulls > 0 && l.wind > 0), 'Parkland: surf, gulls and breeze on every hole ' + JSON.stringify(amb.parkland.map(l => +l.surf.toFixed(2))));
  const co = await page.evaluate(() => { const k = { c: G.course }; G.course = 'coast'; loadHole(0); audioTick(); const o = { ...AMB.lv }; G.course = k.c; loadHole(G.hole); return { o }; }).catch(e => ({ err: String(e) }));
  check(co.o && co.o.surf > .1 && co.o.gulls > 0, 'Cliffside: surf and gulls ' + JSON.stringify(co.o || co.err));
  const rum = await page.evaluate(() => { const k = G.secret; G.secret = true; audioTick(); const a = AMB.lv.rumble; G.secret = k; audioTick(); return a; });
  check(rum > .5, 'secret island: volcano rumble (' + rum + ')');

  /* ---- 5. volumes persist ---- */
  await page.evaluate(() => { document.getElementById('premise').classList.add('hidden'); document.activeElement && document.activeElement.blur(); }); await page.keyboard.press('KeyM'); await sleep(700); // (the premise card swallows keys)
  check(await page.evaluate(() => muted && !SND.cur && master.gain.value < .01), 'the M key silences everything in a round');
  await page.keyboard.press('KeyM'); await sleep(300);
  console.log('volume settings');
  await page.evaluate(() => { document.querySelector('.volBtn[data-vol=music][data-lvl="2"]').click(); document.querySelector('.volBtn[data-vol=fx][data-lvl="1"]').click(); });
  check(await page.evaluate(() => localStorage.getItem('ccg-vol-music') === '2' && localStorage.getItem('ccg-vol-fx') === '1' && audioVol.music === 2 && audioVol.fx === 1), 'Music High and Effects Low are saved');
  await sleep(300);
  const gains = await page.evaluate(() => ({ m: musBus.gain.value, f: fxBus.gain.value }));
  check(gains.m > .24 && gains.f > .4 && gains.f < .6, 'the buses follow the levels ' + JSON.stringify(gains));
  await page.evaluate(() => document.querySelector('.volBtn[data-vol=music][data-lvl="0"]').click()); await sleep(900);
  check(await page.evaluate(() => !SND.cur), 'Music Off stops the music');
  await reloadKeepStorage(page); await page.waitForFunction(() => window.__golf && typeof audioVol !== 'undefined' && document.querySelector('.volBtn[data-vol=music][data-lvl="0"]') && document.querySelector('.volBtn[data-vol=music].on'), null, { timeout: 15000 }).catch(() => {}); // wait for the buttons to show the level, not only for audioVol
  { const d = await page.evaluate(() => ({ m: audioVol.music, f: audioVol.fx, on: document.querySelector('.volBtn[data-vol=music][data-lvl="0"]').classList.contains('on'), ls: [localStorage.getItem('ccg-vol-music'), localStorage.getItem('ccg-vol-fx')] })); check(d.m === 0 && d.f === 1 && d.on, 'levels survive a reload and the buttons show them ' + JSON.stringify(d)); }
  check(!log.errors.length, 'no page errors' + (log.errors.length ? ': ' + log.errors[0] : ''));
  check(!log.frame.length, 'no frame errors' + (log.frame.length ? ': ' + log.frame[0] : ''));
  /* ---- 6. the audition page ---- */
  console.log('audiotest.html');
  { const p3 = await browser.newPage(), errs = []; p3.on('pageerror', e => errs.push(e.message)); await p3.goto('file://' + ROOT + '/audiotest.html'); await p3.mouse.click(100, 100); await sleep(500);
    const n = await p3.evaluate(() => ({ tracks: document.querySelectorAll('#tracks button').length, fx: document.querySelectorAll('#fx button').length, sfx: Object.keys(sfx).length }));
    check(n.tracks === 6 && n.fx === n.sfx && n.fx >= 15, `lists ${n.tracks} tracks and ${n.fx} effects`);
    await p3.evaluate(() => { document.querySelectorAll('#tracks button, #clubs button, #lands button, #fx button, #amb button, #stinger').forEach(b => b.click()); }); await sleep(1500);
    check(await p3.evaluate(() => SND.cur && SND.cur.id === 'island') || await p3.evaluate(() => !!SND.cur), 'clicking every button works and music plays');
    check(!errs.length, 'no errors on the audition page' + (errs.length ? ': ' + errs[0] : '')); }
  await browser.close();
  console.log(fails.length ? fails.length + ' failed' : 'all passed'); process.exit(fails.length ? 1 : 0);
})();
