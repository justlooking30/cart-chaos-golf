/* Renders the generated sound offline (OfflineAudioContext) and measures it, since nobody can listen in CI: every music track and every sfx must be
   non-silent, finite, not clipping at the output, free of DC offset, and music must sit well below the effects. Prints a level table.
   Run: node tests/sound_render.test.js */
const { launch } = require('./lib'); const { pageRender } = require('./flight_render_lib');
const fails = []; const check = (ok, msg) => { console.log((ok ? '  ok   ' : '  FAIL ') + msg); if (!ok) fails.push(msg); };
(async () => {
  const { browser, page, log } = await launch();
  const res = await page.evaluate(async () => {
    const SR = 22050, out = { music: {}, sfx: {}, amb: {} };
    const fresh = secs => { AC = null; const oc = new OfflineAudioContext(2, Math.ceil(SR * secs), SR); audioVol.music = 2; audioVol.fx = 2; muted = false; audioInit(oc); audioApplyVol(); engGain.disconnect(); /* the live game loop would otherwise drive the engine of this offline context */ return oc; };
    const stats = buf => { const d = buf.getChannelData(0), n = d.length; let pk = 0, sq = 0, sum = 0, bad = 0, clip = 0; for (let i = 0; i < n; i++) { const v = d[i]; if (!isFinite(v)) { bad++; continue; } const a = Math.abs(v); if (a > pk) pk = a; if (a >= .999) clip++; sq += v * v; sum += v; }
      // loudest 100 ms window, for effects that are short
      let wmax = 0; const w = Math.floor(SR * .1); for (let i = 0; i + w <= n; i += w) { let s2 = 0; for (let j = 0; j < w; j++) s2 += d[i + j] * d[i + j]; wmax = Math.max(wmax, Math.sqrt(s2 / w)); }
      return { peak: pk, rms: Math.sqrt(sq / n), dc: Math.abs(sum / n), bad, clip, win: wmax }; };
    for (const id of Object.keys(MUSIC)) {
      const def = MUSIC[id], sd = 60 / def.bpm / 4, loop = def.c.len * sd, oc = fresh(loop + 4);
      const trk = trackStart(id, .01); clearInterval(trk.timer); for (let s = 0; s < def.c.len; s++) trackStep(trk, s, .6 + s * sd);
      const buf = await oc.startRendering(); const st = stats(buf); const d = buf.getChannelData(0); // the tail after the last step must have died away well before the buffer ends
      let tail = 0; for (let i = d.length - SR * .3 | 0; i < d.length; i++) tail = Math.max(tail, Math.abs(d[i])); st.tail = tail; out.music[id] = st;
    }
    const names = Object.keys(sfx);
    for (const n of names) { const oc = fresh(3.2); sfx[n](); const buf = await oc.startRendering(); out.sfx[n] = stats(buf); }
    for (const [k, f] of [['thwack-wood', 0], ['thwack-iron', 4], ['thwack-wedge', 9]]) { const oc = fresh(2); G.club = f; sfx.thwack(); out.sfx[k] = stats(await oc.startRendering()); }
    for (const k of ['turf', 'rough', 'green', 'sand', 'water']) { const oc = fresh(2); landSound(k, 1); out.sfx['land-' + k] = stats(await oc.startRendering()); }
    { const oc = fresh(6); for (let i = 0; i < 8; i++) birdCall(.05); gullCall(.05); out.amb.birdsAndGulls = stats(await oc.startRendering()); }
    { const oc = fresh(6); ambBuild(); const A = AMB.n; for (const k of ['wind', 'surf', 'rumble', 'fly', 'skid', 'boat']) A[k].g.gain.value = { wind: .16, surf: .2, rumble: .16, fly: .3, skid: .18, boat: .22 }[k]; A.rumbleOsc.gain.value = .12; out.amb.allBeds = stats(await oc.startRendering()); }
    return out;
  });
  const db = x => x > 0 ? (20 * Math.log10(x)).toFixed(1) : '-inf';
  console.log('music (dBFS at the output, loop only; Music High)');
  for (const [id, s] of Object.entries(res.music)) { console.log(`   ${id.padEnd(8)} peak ${db(s.peak).padStart(6)}  rms ${db(s.rms).padStart(6)}  dc ${s.dc.toExponential(1)}  tail ${s.tail.toExponential(1)}`);
    check(s.bad === 0 && s.clip === 0 && s.peak > .02 && s.peak < .8 && s.rms > .004 && s.rms < .2 && s.dc < .01 && s.tail < .02, `${id}: finite, audible, not clipping, no DC, tail decays`); }
  const mrms = Object.values(res.music).map(s => s.rms);
  console.log('effects (peak / loudest 100 ms rms)');
  for (const [n, s] of Object.entries(res.sfx)) { console.log(`   ${n.padEnd(14)} peak ${db(s.peak).padStart(6)}  win ${db(s.win).padStart(6)}`);
    check(s.bad === 0 && s.clip === 0 && s.peak > .003 && s.peak < .95 && s.dc < .02, `sfx ${n}: finite, audible, not clipping`); }
  for (const [n, s] of Object.entries(res.amb)) check(s.bad === 0 && s.clip === 0 && s.peak > .003 && s.peak < .6, `ambience ${n}: finite, audible, quiet (${db(s.peak)} dB peak)`);
  const lowRms = Math.max(...mrms) * .5; // measured at Music High; the default is Low (half the gain)
  check(lowRms < .03 && lowRms > .004, `at the default Music Low the music's average level (${db(lowRms)} dBFS) is background-quiet but audible`);
  // the flight bed ("Softer flight sound"): about 40-50 % of the old level, a low rumble rather than a hiss, under the music, a soft short take-off
  { const old = await page.evaluate(pageRender, { which: 'old', secs: 16, SR: 32000 }), nw = await page.evaluate(pageRender, { which: 'new', secs: 16, SR: 32000 }), ratio = nw.bedRms / old.bedRms;
    console.log(`flight bed: rms ${db(old.bedRms)} -> ${db(nw.bedRms)} dBFS (${(ratio * 100).toFixed(0)} % of before), centroid ${old.bedCentroid.toFixed(0)} -> ${nw.bedCentroid.toFixed(0)} Hz, take-off peak ${db(old.takePeak)} -> ${db(nw.takePeak)} dBFS`);
    check(ratio > .35 && ratio < .55, `flight bed is 35-55 % of the old level (${(ratio * 100).toFixed(0)} %)`);
    check(nw.bedCentroid > 200 && nw.bedCentroid < 800 && nw.bedCentroid < old.bedCentroid / 3, `flight bed spectral centroid is a low rumble (${nw.bedCentroid.toFixed(0)} Hz, was ${old.bedCentroid.toFixed(0)})`);
    check(nw.bedRms < lowRms, `flight bed (${db(nw.bedRms)} dBFS) is quieter than the music at Low (${db(lowRms)} dBFS)`);
    check(nw.takePeak < old.takePeak * .4 && nw.takePeak < .1, `take-off burst is much softer (peak ${db(nw.takePeak)} dBFS, was ${db(old.takePeak)})`); }
  check(!log.errors.length, 'no page errors' + (log.errors.length ? ': ' + log.errors[0] : ''));
  await browser.close(); console.log(fails.length ? fails.length + ' failed' : 'all passed'); process.exit(fails.length ? 1 : 0);
})();
