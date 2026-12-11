// Offline renders of the flight sound, shared by tests/sound_render.test.js and tools/render_flight_preview.js.
// pageRender runs inside the game page: which = 'old' (the bed and take-off burst as they were before "Softer flight sound") or 'new' (the game's own code).
exports.pageRender = async function ({ which, secs, SR, scen }) {
  AC = null; const oc = new OfflineAudioContext(2, Math.ceil(SR * secs), SR); audioVol.music = 1; audioVol.fx = 2; muted = false; audioInit(oc); audioApplyVol(); engGain.disconnect();
  // The story: wings out at 1 s, boosted climb to 8 s, glide to 12 s, bank left 12-15 s and right 15-18 s, glide down to 23.3 s, wings fold. (bed styles: 'old' = before #174, '174' = the low-pass bed of #174, 'a' 'b' 'c' = the game's own)
  const TK = 1, LAND = 23.3, secsEnd = secs, ramp = (t, a, b, x, y) => x + (y - x) * Math.min(1, Math.max(0, (t - a) / (b - a)));
  const frame = scen === 'cruise' ? () => ({ on: true, s: 60, p: -.05, r: 0, boost: false }) : t => {
    if (t < TK || t >= LAND) return { on: false, s: 50, p: 0, r: 0, boost: false };
    if (t < 8) return { on: true, s: ramp(t, TK, 8, 54, 82), p: .3, r: 0, boost: true };
    if (t < 12) return { on: true, s: ramp(t, 8, 12, 82, 66), p: -.08, r: 0, boost: false };
    if (t < 15) return { on: true, s: 62, p: -.05, r: -.6 * Math.min(1, (t - 12) / .6), boost: false };
    if (t < 18) return { on: true, s: 60, p: -.05, r: t < 15.6 ? -.6 + 1.2 * (t - 15) / .6 : .6, boost: false };
    return { on: true, s: ramp(t, 18, LAND, 60, 40), p: -.2, r: 0, boost: false };
  };
  const atTime = (t, fn) => { const real = AC; AC = new Proxy(real, { get: (o, k) => k === 'currentTime' ? t : (typeof o[k] === 'function' ? o[k].bind(o) : o[k]) }); try { fn(); } finally { AC = real; } };
  if (which === 'old' || which === '174') {
    const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = AC.createBiquadFilter(); b.type = which === 'old' ? 'bandpass' : 'lowpass'; b.frequency.value = which === 'old' ? 900 : 230; b.Q.value = which === 'old' ? .6 : .5; const g = AC.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(ambBus); s.start(0);
    if (which === '174') { const l = AC.createOscillator(), lg = AC.createGain(), sw = AC.createGain(); l.frequency.value = .17; lg.gain.value = .22; sw.gain.value = .78; l.connect(lg); lg.connect(sw.gain); l.start(); b.disconnect(); b.connect(sw); sw.connect(g); }
    for (let t = 0; t < secsEnd; t += .1) { const f = frame(t); if (!f.on) { g.gain.setTargetAtTime(0, t, .3); continue; } const lv = Math.min(1, .25 + f.s / 45);
      if (which === 'old') { g.gain.setTargetAtTime(.3 * lv, t, .15); b.frequency.setTargetAtTime(500 + f.s * 22, t, .2); } else { g.gain.setTargetAtTime(.4 * lv, t, .4); b.frequency.setTargetAtTime(Math.min(420, 230 + Math.min(f.s, 70) * 2.2), t, .6); } }
    atTime(TK, () => { // the take-off burst of that version
      const n = AC.createBufferSource(); n.buffer = noiseBuf; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; const ng = AC.createGain(); ng.gain.setValueAtTime(which === 'old' ? .3 : .1, TK); ng.gain.exponentialRampToValueAtTime(.001, TK + (which === 'old' ? .9 : .5)); n.connect(f); f.connect(ng); ng.connect(fxBus); n.start(TK, 0, .92); });
  } else {
    setFlySound(which); ambBuild(); const A = AMB.n;
    for (let t = 0; t < secsEnd; t += .1) { const f = frame(t); if (!f.on) { A.fly.g.gain.setTargetAtTime(0, t, .45); A.rum.g.gain.setTargetAtTime(0, t, .5); continue; }
      const fr = flyFrame(which, f); A.fly.g.gain.setTargetAtTime(fr.swGain, t, .45); A.rum.g.gain.setTargetAtTime(fr.ruGain, t, .5); for (const n of [A.fly.b, A.fly.b2]) n.frequency.setTargetAtTime(fr.swFreq, t, .5); A.rum.b.frequency.setTargetAtTime(fr.ruFreq, t, .5);
      if (Math.random() < fr.crackle * .1) atTime(t, () => flyCrackle(FLY_TUNE.crackleVol)); }
    atTime(TK, () => sfx.takeoff()); atTime(LAND, () => sfx.flyland());
  }
  const buf = await oc.startRendering(), d = buf.getChannelData(0);
  const win = (a, b) => d.subarray(Math.floor(a * SR), Math.floor(b * SR));
  const rms = x => { let q = 0; for (let i = 0; i < x.length; i++) q += x[i] * x[i]; return Math.sqrt(q / x.length); };
  const centroid = x => { // average spectral centroid (Hz) of 4096-point Hann windows, plain DFT-free radix-2 FFT
    const N = 4096; let num = 0, den = 0, cnt = 0; const re = new Float64Array(N), im = new Float64Array(N);
    for (let o = 0; o + N <= x.length; o += N * 2) { for (let i = 0; i < N; i++) { re[i] = x[o + i] * (.5 - .5 * Math.cos(2 * Math.PI * i / N)); im[i] = 0; }
      for (let i = 1, j = 0; i < N; i++) { let bit = N >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; } }
      for (let len = 2; len <= N; len <<= 1) { const ang = -2 * Math.PI / len; for (let i = 0; i < N; i += len) for (let k = 0; k < len / 2; k++) { const wr = Math.cos(ang * k), wi = Math.sin(ang * k), ur = re[i + k], ui = im[i + k], xr = re[i + k + len / 2] * wr - im[i + k + len / 2] * wi, xi = re[i + k + len / 2] * wi + im[i + k + len / 2] * wr; re[i + k] = ur + xr; im[i + k] = ui + xi; re[i + k + len / 2] = ur - xr; im[i + k + len / 2] = ui - xi; } }
      for (let k = 1; k < N / 2; k++) { const m = Math.hypot(re[k], im[k]); num += m * k * SR / N; den += m; } cnt++; }
    return den ? num / den : 0; };
  const seg = (a, b) => rms(win(a, b)), cv = (a, b) => { const v = []; for (let t = a; t + .25 <= b; t += .25) v.push(rms(win(t, t + .25))); const m = v.reduce((x, y) => x + y, 0) / v.length; return Math.sqrt(v.reduce((x, y) => x + (y - m) * (y - m), 0) / v.length) / m; };
  const bed = scen === 'cruise' ? win(2, secs) : win(3, 22), pkOf = (a, b) => { let p = 0; for (const v of win(a, b)) p = Math.max(p, Math.abs(v)); return p; };
  let pk = 0; for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
  const segs = scen === 'cruise' ? {} : { climb: seg(3, 7), glide: seg(9, 11.5), turn: seg(13, 14.5), down: seg(19, 22.5), takeoffPeak: pkOf(0.9, 2.6), landPeak: pkOf(23.2, 24.8) };
  const pcm = new Int16Array(d.length); for (let i = 0; i < d.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(d[i] * 32767)));
  let bin = ''; const u8 = new Uint8Array(pcm.buffer); for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  return { bedRms: rms(bed), bedCentroid: centroid(bed), cv: scen === 'cruise' ? cv(2, secs) : 0, segs, peak: pk, pcm: btoa(bin) };
};
