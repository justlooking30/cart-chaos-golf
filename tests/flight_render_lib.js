// Offline renders of the flight sound, shared by tests/sound_render.test.js and tools/render_flight_preview.js.
// pageRender runs inside the game page: which = 'old' (the bed and take-off burst as they were before "Softer flight sound") or 'new' (the game's own code).
exports.pageRender = async function ({ which, secs, SR }) {
  AC = null; const oc = new OfflineAudioContext(2, Math.ceil(SR * secs), SR); audioVol.music = 1; audioVol.fx = 2; muted = false; audioInit(oc); audioApplyVol(); engGain.disconnect();
  const speed = t => 30 + 24 * Math.min(1, t / 6), lvOf = v => Math.min(1, .25 + v / 45), T0 = .5; // wings out at T0, speed climbing from 30 to 54 m/s (120 mph)
  if (which === 'old') {
    const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = AC.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = 900; b.Q.value = .6; const g = AC.createGain(); g.gain.value = 0; s.connect(b); b.connect(g); g.connect(ambBus); s.start(0);
    for (let t = T0; t < secs; t += .25) { const v = speed(t - T0), lv = lvOf(v); g.gain.setTargetAtTime(.3 * lv, t, .15); b.frequency.setTargetAtTime(500 + v * 22, t, .2); }
    // the old take-off burst: noise(.9,.3,2600) + tone(260 saw) + tone(520 triangle)
    const n = AC.createBufferSource(); n.buffer = noiseBuf; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; const ng = AC.createGain(); ng.gain.setValueAtTime(.3, T0); ng.gain.exponentialRampToValueAtTime(.001, T0 + .9); n.connect(f); f.connect(ng); ng.connect(fxBus); n.start(T0, 0, .92);
    const tn = (fr, d, ty, vol, sl, dl) => { const o = AC.createOscillator(), og = AC.createGain(); o.type = ty; o.frequency.setValueAtTime(fr, T0 + dl); o.frequency.linearRampToValueAtTime(fr + sl, T0 + dl + d); og.gain.setValueAtTime(.0001, T0 + dl); og.gain.linearRampToValueAtTime(vol, T0 + dl + .004); og.gain.exponentialRampToValueAtTime(.001, T0 + dl + d); o.connect(og); og.connect(fxBus); o.start(T0 + dl); o.stop(T0 + dl + d + .02); };
    tn(260, .8, 'sawtooth', .05, 900, 0); tn(520, .5, 'triangle', .06, 700, .1);
  } else {
    ambBuild(); const A = AMB.n; // exactly what audioTick does while flying
    for (let t = T0; t < secs; t += .25) { const v = speed(t - T0), fb = flyBed(lvOf(v), v); A.fly.g.gain.setTargetAtTime(fb.gain, t, .4); A.fly.b.frequency.setTargetAtTime(fb.freq, t, .6); }
    AC = new Proxy(AC, { get: (t, k) => k === 'currentTime' ? T0 : (typeof t[k] === 'function' ? t[k].bind(t) : t[k]) }); // sfx schedule from "now": make now = T0
    sfx.takeoff();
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
  const bed = win(3, secs), take = win(0, 1.6); let pk = 0; for (let i = 0; i < d.length; i++) pk = Math.max(pk, Math.abs(d[i]));
  const pcm = new Int16Array(d.length); for (let i = 0; i < d.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(d[i] * 32767)));
  let bin = ''; const u8 = new Uint8Array(pcm.buffer); for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 8192));
  return { bedRms: rms(bed), bedCentroid: centroid(bed), takeRms: rms(take), takePeak: Math.max(...Array.from(take).map(Math.abs)), peak: pk, pcm: btoa(bin) };
};
