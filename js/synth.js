'use strict';
// All generated sound: the WebAudio graph and volumes, sound effects (sfx), the music sequencer and its six tracks, and the ambience beds.
// Nothing here is a recording and nothing is downloaded. It has no dependencies on the rest of the game except for READING game state (G, H, cart, DRV, keys ...)
// behind typeof guards, so audiotest.html can load this one file on its own. See docs/audio.md for every track and effect and how to tweak them.
// Daisy's voice clips, the browser voice and the mute/visibility handling are in audio.js.

/* ---------------- Graph, volumes ---------------- */
let AC = null, master = null, fxBus = null, musBus = null, musDuck = null, ambBus = null, revIn = null, noiseBuf = null, engGain = null, engOsc = null, muted = false;
const VOL_STEPS = [0, .5, 1];                                  // Off / Low / High
const VOL_NAMES = ['Off', 'Low', 'High'];
const MUSIC_BASE = .26, AMB_BASE = .5;                          // headroom: music sits well under the effects
const audioVol = { music: 1, fx: 2 };                           // levels (indexes of VOL_STEPS); defaults Low music, High effects
const VOL_KEYS = { music: 'ccg-vol-music', fx: 'ccg-vol-fx' };
(function () { try { for (const k of ['music', 'fx']) { const v = localStorage.getItem(VOL_KEYS[k]); if (v === '0' || v === '1' || v === '2') audioVol[k] = +v; } } catch (e) {} })();
const SND = { stats: { notes: 0, sfx: 0, chirps: 0 }, cur: null, duck: 1, duckOn: false, last: null };
function mf(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function audioApplyVol() {
  if (!AC || !master) return;
  const t = AC.currentTime;
  master.gain.setTargetAtTime(muted ? 0 : .5, t, .02);
  musBus.gain.setTargetAtTime(MUSIC_BASE * VOL_STEPS[audioVol.music], t, .05);
  fxBus.gain.setTargetAtTime(VOL_STEPS[audioVol.fx], t, .05);
  ambBus.gain.setTargetAtTime(AMB_BASE * VOL_STEPS[audioVol.fx], t, .05);
  if (muted || !VOL_STEPS[audioVol.music]) musicStop(muted ? .05 : .4);
}
function setAudioVol(kind, lvl, save = true) {
  if (!(kind in audioVol) || !(lvl >= 0 && lvl <= 2)) return; audioVol[kind] = lvl | 0;
  if (save) { try { localStorage.setItem(VOL_KEYS[kind], String(audioVol[kind])); } catch (e) {} }
  document.querySelectorAll('.volBtn').forEach(b => { if (b.dataset.vol !== kind) return; const on = +b.dataset.lvl === audioVol[kind]; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  audioApplyVol();
}
function audioInit(ctx) { // ctx: only tests pass one (an OfflineAudioContext, to render and measure the sound)
  if (AC) return;
  try {
    AC = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(AC.destination);
    master = AC.createGain(); master.gain.value = muted ? 0 : .5; master.connect(comp);
    fxBus = AC.createGain(); fxBus.connect(master);
    musBus = AC.createGain(); musDuck = AC.createGain(); musBus.connect(musDuck); musDuck.connect(master);
    ambBus = AC.createGain(); ambBus.connect(master);
    noiseBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    revIn = AC.createConvolver(); revIn.buffer = makeImpulse(1.9); const rg = AC.createGain(); rg.gain.value = 1; revIn.connect(rg); rg.connect(musBus);
    engineBuild(); audioApplyVol();
    if (!ctx) setInterval(audioTick, 100);
  } catch (e) { AC = null; }
}
function makeImpulse(sec) { // a soft, dark room: decaying stereo noise, smoothed
  const n = Math.floor(AC.sampleRate * sec), b = AC.createBuffer(2, n, AC.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { lp += ((Math.random() * 2 - 1) - lp) * .35; d[i] = lp * Math.pow(1 - i / n, 2.6); } }
  return b;
}
// first tap or key anywhere starts the audio (browsers only allow sound after a gesture); music begins from there
['pointerdown', 'touchend', 'keydown'].forEach(ev => addEventListener(ev, () => { if (!AC) audioInit(); }, { passive: true, capture: true }));

/* ---------------- Building blocks ---------------- */
function envGain(dest, t, a, peak, d) { const g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(Math.max(.0002, peak), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); g.connect(dest); return g; }
// red team: sound effects are capped at 96 live oscillators and 40 live noise bursts, so holding or spamming a horn, drink or nitro key cannot pile up thousands of audio nodes (a stuttering page and a growing graph)
const VOICES = { tone: [], noise: [] }; // end times (wall clock, ms) of the sounds still playing
function voiceRoom(list, cap, secs) { const now = performance.now(); while (list.length && list[0] <= now) list.shift(); if (list.length >= cap) return false; list.push(now + secs * 1000 + 40); list.sort((a, b) => a - b); return true; }
function tone(freq, dur, type = 'sine', vol = .25, slide = 0, delay = 0, dest) { // the long-standing helper: other files call it directly
  if (!AC || !(dur > 0) || !isFinite(freq) || !isFinite(vol) || !voiceRoom(VOICES.tone, 96, dur + delay)) return; const t0 = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.linearRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
  g.gain.setValueAtTime(.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + .004); g.gain.exponentialRampToValueAtTime(.001, t0 + dur); o.connect(g); g.connect(dest || fxBus); o.start(t0); o.stop(t0 + dur + .02);
}
function noise(dur, vol, freq, delay = 0, dest) { // a falling burst of noise through a low-pass
  if (!AC || !(dur > 0) || !isFinite(freq) || !isFinite(vol) || !voiceRoom(VOICES.noise, 40, dur + delay)) return; const t0 = AC.currentTime + delay, s = AC.createBufferSource(); s.buffer = noiseBuf; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur); s.connect(f); f.connect(g); g.connect(dest || fxBus); s.start(t0, Math.random(), dur + .02);
}
// a shaped noise burst: type/f (start) -> f2 (end) sweep, Q, attack
function nz(dur, vol, o = {}) {
  if (!AC) return; const t0 = AC.currentTime + (o.delay || 0), s = AC.createBufferSource(); s.buffer = noiseBuf; const f = AC.createBiquadFilter(); f.type = o.type || 'lowpass'; f.Q.value = o.q || .7;
  f.frequency.setValueAtTime(o.f || 2000, t0); if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t0 + dur);
  const g = AC.createGain(), a = o.a || .003; g.gain.setValueAtTime(.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + a); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur);
  s.connect(f); f.connect(g); g.connect(o.dest || fxBus); s.start(t0, Math.random(), dur + .05);
}
// a tone with a pitch sweep (exponential) and an optional low-pass
function pt(freq, dur, vol, o = {}) {
  if (!AC) return; const t0 = AC.currentTime + (o.delay || 0), os = AC.createOscillator(), g = AC.createGain(); os.type = o.type || 'sine';
  os.frequency.setValueAtTime(freq, t0); if (o.f2) os.frequency.exponentialRampToValueAtTime(Math.max(20, o.f2), t0 + dur);
  g.gain.setValueAtTime(.0001, t0); g.gain.linearRampToValueAtTime(vol, t0 + (o.a || .004)); g.gain.exponentialRampToValueAtTime(.0005, t0 + dur);
  let n = os; if (o.lp) { const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; os.connect(f); n = f; }
  n.connect(g); g.connect(o.dest || fxBus); os.start(t0); os.stop(t0 + dur + .03);
}
const clubKind = () => { const c = (typeof CLUBS !== 'undefined' && typeof G !== 'undefined' && CLUBS[G.club]) ? CLUBS[G.club].name : ''; return /Driver|Wood/.test(c) ? 'wood' : /Wedge/.test(c) ? 'wedge' : c === 'Putter' ? 'putter' : c ? 'iron' : 'iron'; };
function landKind(s) { return s === 'bunker' ? 'sand' : s === 'rough' ? 'rough' : s === 'green' ? 'green' : s === 'water' ? 'water' : 'turf'; }
function landSound(kind, vel = 1) { // a ball landing on the surface it lands on
  const v = Math.min(1, .35 + vel * .2);
  if (kind === 'sand') { nz(.22, .42 * v, { f: 1100, f2: 300 }); pt(95, .16, .3 * v, { f2: 55 }); }
  else if (kind === 'rough') { nz(.26, .3 * v, { type: 'bandpass', f: 1800, f2: 700, q: .8 }); pt(120, .12, .26 * v, { f2: 65 }); }
  else if (kind === 'green') { pt(210, .07, .2 * v, { f2: 120 }); nz(.05, .12 * v, { f: 3000 }); }
  else if (kind === 'water') { nz(.35, .35 * v, { f: 1600, f2: 300 }); }
  else { pt(140, .13, .34 * v, { f2: 62 }); nz(.1, .2 * v, { type: 'bandpass', f: 2400, f2: 1200, q: .9 }); } // fairway, tee, fringe
}
function toot(f, t, dur, vol) { // one horn note: two voices through a low-pass, soft attack
  for (const [m, ty, vv] of [[1, 'triangle', 1], [1.005, 'sawtooth', .35]]) pt(f * m, dur, vol * vv, { type: ty, delay: t, lp: 1700, a: .015 });
}

/* ---------------- Sound effects (same names the game has always called) ---------------- */
const sfx = {
  thwack() { // club impact, by club type (reads the club in G.club)
    SND.stats.sfx++; const k = clubKind();
    if (k === 'wood') { nz(.07, .6, { type: 'highpass', f: 1400 }); pt(620, .1, .22, { type: 'triangle' }); pt(170, .16, .55, { f2: 70 }); nz(.14, .22, { f: 600 }); }
    else if (k === 'wedge') { nz(.09, .38, { type: 'bandpass', f: 2200, q: .8 }); pt(120, .12, .4, { f2: 60 }); pt(1500, .06, .05, { type: 'triangle' }); }
    else { nz(.05, .55, { type: 'highpass', f: 2600 }); pt(2300, .09, .12); pt(1400, .07, .1, { type: 'triangle' }); pt(150, .1, .42, { f2: 70 }); }
  },
  putt() { SND.stats.sfx++; pt(520, .05, .18, { type: 'triangle' }); nz(.04, .22, { f: 1800 }); pt(200, .07, .22, { f2: 110 }); },
  splash() { SND.stats.sfx++; nz(.9, .6, { f: 3000, f2: 280, a: .01 }); nz(.4, .3, { type: 'bandpass', f: 900, q: .6, delay: .05 }); for (let i = 0; i < 4; i++) pt(300 + Math.random() * 200, .09, .1, { f2: 700 + Math.random() * 400, delay: .12 + i * .1 + Math.random() * .05 }); },
  thud() { // the ball landing (by surface) or any heavy knock
    SND.stats.sfx++; if (typeof G !== 'undefined' && G.sim && G.state === 'flight' && typeof surfAt === 'function' && typeof H !== 'undefined' && H) { try { landSound(landKind(surfAt(G.ball.x, G.ball.z)), Math.abs(G.sim.vel ? G.sim.vel.y : 3) / 6); return; } catch (e) {} }
    pt(110, .2, .45, { f2: 48 }); nz(.14, .35, { f: 420 });
  },
  land() { SND.stats.sfx++; let k = 'turf'; try { k = landKind(surfAt(G.ball.x, G.ball.z)); } catch (e) {} landSound(k, 1); },
  horn() { SND.stats.sfx++; toot(415, 0, .17, .12); toot(523, 0, .17, .1); toot(415, .24, .26, .12); toot(523, .24, .26, .1); },
  splat() { SND.stats.sfx++; nz(.4, .8, { f: 900, f2: 200 }); pt(200, .42, .4, { f2: 55, type: 'triangle' }); for (let i = 0; i < 3; i++) pt(260 + i * 60, .08, .1, { f2: 120, delay: .06 + i * .07 }); },
  hiss() { // the clubhouse sauna: water on hot stones. A soft rising whoosh of filtered noise with a few crackle ticks (#185)
    nz(1.5, .2, { type: 'bandpass', f: 2600, f2: 5200, q: .6, a: .08 }); nz(2.4, .12, { type: 'highpass', f: 3800, f2: 6500, q: .5, a: .25 }); nz(.5, .1, { f: 400, f2: 160 });
    for (let i = 0; i < 6; i++) nz(.03, .07, { type: 'highpass', f: 3000, delay: .05 + Math.random() * 1.1 });
  },
  crackle() { // the stove: a tiny wood-fire tick or two, very quiet
    const n = 1 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) nz(.025 + Math.random() * .03, .035 + Math.random() * .03, { type: 'bandpass', f: 1200 + Math.random() * 2400, q: 1.2, delay: Math.random() * .5 });
  },
  creak() { // low wood creaking under you: two short falling groans
    const f = 90 + Math.random() * 50; pt(f, .35, .045, { type: 'sawtooth', f2: f * .8, lp: 260, a: .05 }); pt(f * 1.5, .22, .03, { type: 'triangle', f2: f * 1.25, lp: 300, delay: .12, a: .04 });
  },
  cheer() { // a crowd swell, a few claps and a little bell run
    SND.stats.sfx++; nz(1.0, .26, { type: 'bandpass', f: 1000, f2: 1600, q: .6, a: .25 });
    for (let i = 0; i < 7; i++) nz(.05, .2, { type: 'bandpass', f: 1800 + Math.random() * 900, q: 1.2, delay: .08 + i * .09 + Math.random() * .04 });
    [523, 659, 784, 1046].forEach((f, i) => { pt(f, .45, .15, { delay: i * .09, lp: 3500 }); pt(f * 2, .3, .04, { delay: i * .09 }); });
  },
  cup() { // the ball rattles round the cup, then drops
    SND.stats.sfx++; [[0, 1400, .24], [.07, 1100, .19], [.12, 1250, .14], [.17, 980, .1]].forEach(([d, f, v]) => { pt(f, .06, v, { delay: d, type: 'triangle' }); nz(.04, v * .6, { type: 'bandpass', f: 3000, q: 2, delay: d }); });
    pt(260, .16, .38, { f2: 140, delay: .24 }); nz(.12, .2, { f: 500, delay: .24 }); pt(1700, .12, .08, { delay: .3 });
  },
  bonk() { SND.stats.sfx++; pt(200, .28, .5, { f2: 62 }); nz(.14, .5, { f: 500 }); pt(540, .22, .1, { type: 'triangle', delay: .02 }); pt(815, .18, .07, { type: 'triangle', delay: .02 }); },
  meter() { SND.stats.sfx++; pt(1500, .04, .12); pt(3000, .02, .04, { type: 'triangle' }); },
  tap() { SND.stats.sfx++; pt(940, .05, .09, { f2: 700 }); nz(.02, .05, { type: 'highpass', f: 4000 }); },
  takeoff() { // wings out, in the style of the flight bed
    SND.stats.sfx++; const m = FLY_MIX[flySound] || FLY_MIX.c;
    if (m.sw) nz(.55, .1 * m.sw, { f: 280, f2: 760, a: .18, q: .5 }); // a soft rising swish
    if (m.ru) { nz(.8, .1 * m.ru, { f: 140, f2: 320, a: .3, q: .6 }); for (let i = 0; i < 5; i++) flyCrackle(FLY_TUNE.crackleVol * 1.2, .12 + i * .09); } // ignition: rumble swells, a few pops
  },
  flyland() { // wings folded away: the swish falls, the thrust is cut with a last pop or two
    SND.stats.sfx++; const m = FLY_MIX[flySound] || FLY_MIX.c;
    if (m.sw) nz(.5, .08 * m.sw, { f: 700, f2: 220, a: .05, q: .5 });
    if (m.ru) { nz(.45, .1 * m.ru, { f: 260, f2: 110, a: .05, q: .6 }); flyCrackle(FLY_TUNE.crackleVol, .05); flyCrackle(FLY_TUNE.crackleVol * .7, .22); }
  },
  skid() { SND.stats.sfx++; nz(.45, .22, { type: 'bandpass', f: 2200, f2: 1500, q: 3, a: .03 }); },
  gull() { SND.stats.sfx++; gullCall(.05); },
  reel() { SND.stats.sfx++; nz(.025, .2, { type: 'highpass', f: 3500 }); pt(1700, .03, .06, { type: 'square', lp: 2500 }); },
  clink() { SND.stats.sfx++; const f = 2500 + Math.random() * 900; pt(f, .12, .09); pt(f * 1.48, .08, .04, { type: 'triangle', delay: .018 }); },
  rattle() { SND.stats.sfx++; nz(.16, .12, { f: 2600 }); for (let k = 0; k < 3; k++) pt(1900 + Math.random() * 1400, .05, .05, { delay: .03 + k * .05 }); },
  pour() { SND.stats.sfx++; nz(1.0, .08, { type: 'bandpass', f: 1500, f2: 3000, q: .8, a: .08 }); pt(380, .9, .03, { f2: 540 }); },
  lighter() { SND.stats.sfx++; pt(2300, .03, .05, { type: 'square', lp: 3000 }); nz(.45, .06, { f: 900 }); },
};

/* ---------------- Voices of the instruments (music) ---------------- */
// each: (t, freq, dur, vel, out) where out is the track bus; durations in seconds
const INST = {
  vibes(t, f, d, v, o) { const g = envGain(o, t, .004, .5 * v, Math.min(2.2, d * 1.8 + .5)); osc(f, 'sine', t, d + 2.4, g); const g2 = envGain(o, t, .003, .08 * v, .35); osc(f * 4, 'sine', t, .7, g2); },
  glock(t, f, d, v, o) { const g = envGain(o, t, .002, .34 * v, 1.3); osc(f, 'sine', t, 1.5, g); const g2 = envGain(o, t, .002, .09 * v, .5); osc(f * 3, 'sine', t, .7, g2); },
  pluck(t, f, d, v, o) { const lp = flt(o, 'lowpass', 3000, t); lp.frequency.exponentialRampToValueAtTime(700, t + .5); const g = envGain(lp, t, .004, .38 * v, .9); osc(f, 'triangle', t, 1.2, g, -5); osc(f, 'triangle', t, 1.2, g, 5); },
  uke(t, f, d, v, o) { const lp = flt(o, 'lowpass', 2600, t); lp.frequency.exponentialRampToValueAtTime(800, t + .3); const g = envGain(lp, t, .003, .3 * v, .5); osc(f, 'triangle', t, .7, g, -4); osc(f * 2, 'sine', t, .7, g, 3); },
  marimba(t, f, d, v, o) { const g = envGain(o, t, .003, .5 * v, .55); osc(f, 'sine', t, .7, g); const g2 = envGain(o, t, .002, .12 * v, .12); osc(f * 4.1, 'sine', t, .2, g2); },
  pad(t, f, d, v, o) { const a = Math.min(.5, d * .4), g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.16 * v, t + a); g.gain.setValueAtTime(.16 * v, t + Math.max(a, d - .1)); g.gain.exponentialRampToValueAtTime(.0001, t + d + .7);
    const lp = flt(o, 'lowpass', 1300, t); g.connect(lp); osc(f, 'sine', t, d + .75, g, -6); osc(f, 'sine', t, d + .75, g, 6); osc(f / 2, 'triangle', t, d + .75, g, 0); },
  bass(t, f, d, v, o) { const lp = flt(o, 'lowpass', 520, t), g = envGain(lp, t, .01, .55 * v, Math.max(.25, d * 1.1)); osc(f, 'sine', t, d * 1.1 + .3, g); osc(f, 'triangle', t, d * 1.1 + .3, g); },
  whistle(t, f, d, v, o) { const g = AC.createGain(); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(.2 * v, t + .06); g.gain.setValueAtTime(.2 * v, t + Math.max(.07, d - .1)); g.gain.exponentialRampToValueAtTime(.0001, t + d + .12); g.connect(o);
    const os = osc(f, 'sine', t, d + .2, g), l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(f * .007, t + .3); l.connect(lg); lg.connect(os.frequency); l.start(t); l.stop(t + d + .3); },
  zip(t, f, d, v, o) { const lp = flt(o, 'lowpass', 2400, t); lp.frequency.exponentialRampToValueAtTime(900, t + .18); const g = envGain(lp, t, .004, .26 * v, Math.min(.3, d * 1.3 + .08)); osc(f, 'triangle', t, .5, g); osc(f, 'square', t, .5, g, 4); },
  kick(t, f, d, v, o) { const os = AC.createOscillator(), g = envGain(o, t, .002, .8 * v, .24); os.frequency.setValueAtTime(135, t); os.frequency.exponentialRampToValueAtTime(42, t + .14); os.connect(g); os.start(t); os.stop(t + .3); },
  hat(t, f, d, v, o) { nzAt(o, t, .04, .1 * v, 'highpass', 7500); },
  shaker(t, f, d, v, o) { nzAt(o, t, .07, .12 * v, 'bandpass', 5200, 1, .012); },
  rim(t, f, d, v, o) { const g = envGain(o, t, .001, .2 * v, .04); osc(900, 'sine', t, .08, g); nzAt(o, t, .035, .12 * v, 'bandpass', 2600, 1.5); },
  snare(t, f, d, v, o) { nzAt(o, t, .15, .24 * v, 'bandpass', 1900, .8); const g = envGain(o, t, .002, .2 * v, .1); osc(185, 'triangle', t, .14, g); },
  wood(t, f, d, v, o) { const g = envGain(o, t, .001, .22 * v, .07); osc(f || 760, 'sine', t, .1, g); },
};
function osc(f, type, t, dur, dest, det = 0) { const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (det) o.detune.value = det; o.connect(dest); o.start(t); o.stop(t + dur); return o; }
function flt(dest, type, f, t) { const b = AC.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t); b.connect(dest); return b; }
function nzAt(dest, t, dur, vol, type, f, q = .7, a = .002) { const s = AC.createBufferSource(); s.buffer = noiseBuf; const b = AC.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = envGain(dest, t, a, vol, dur); s.connect(b); b.connect(g); s.start(t, Math.random(), dur + a + .05); }

/* ---------------- Music data ---------------- */
// A track is data. 16 steps (sixteenth notes) per bar, `chords` has one name per bar. Parts:
//   lead  : 16 tokens per bar, space separated. A note (C5, F#4, Bb3), '.' rest, '-' hold the previous note one more step
//   chord : 'x' (full) / 'o' (soft) / '.' per step, 16 characters, repeated every bar. inst pad (held until next hit), strum/uke (quick strum), or arp (see below)
//   arp   : 16 characters per bar-pattern: digit = which chord tone (0 root,1 third,2 fifth,3 octave), '.' rest
//   bass  : 16 characters, repeated every bar: R root, 5 fifth, 8 octave, '.' rest
//   drum  : 16 characters, repeated every bar: x hit, o soft hit, '.' rest; inst is kick/hat/shaker/rim/snare/wood
const MUSIC = {
  menu: { name: 'Sunny Clubhouse', use: 'Title screen and menus', bpm: 84, key: 'C major', fade: 1.6,
    chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'Dm', 'G'],
    parts: [
      { k: 'lead', inst: 'vibes', vol: .55, echo: .3, pat: 'E5 - - - G5 - - - E5 - D5 - C5 - - - | C5 - - - E5 - - - D5 - C5 - A4 - - - | A4 - - - C5 - - - D5 - - - C5 - - - | D5 - - - G5 - - - E5 - D5 - . - . . | G5 - - - E5 - - - G5 - A5 - G5 - - - | E5 - - - C5 - - - E5 - - - D5 - - - | D5 - - - F5 - - - A5 - - - F5 - D5 - | G5 - - - . - - - D5 - - - . - . .' },
      { k: 'chord', inst: 'pad', vol: .8, pat: 'x...............' },
      { k: 'arp', inst: 'pluck', vol: .5, pat: '0.1.2.1.0.1.2.3.' },
      { k: 'bass', inst: 'bass', vol: .7, pat: 'R.......5.......' },
      { k: 'drum', inst: 'shaker', vol: .5, pat: 'o.o.o.o.o.o.o.o.' }, { k: 'drum', inst: 'rim', vol: .35, pat: '....o.......o...' },
    ] },
  golf: { name: 'Fairway Breeze', use: 'Playing a hole (Parkland, Cliffside, quick round, range)', bpm: 72, key: 'G major', fade: 2.2,
    chords: ['G', 'Em', 'C', 'D', 'G', 'Em', 'C', 'D'],
    parts: [
      { k: 'lead', inst: 'glock', vol: .5, echo: .35, pat: '. . . . B5 - - - . . . . A5 - - - | . . . . G5 - - - . . . . E5 - - - | . . . . E5 - - - G5 - - - . . . . | . . . . F#5 - - - A5 - - - . . . . | B5 - - - D6 - - - B5 - A5 - G5 - - - | E5 - - - . . . . G5 - - - A5 - - - | G5 - - - E5 - - - C5 - - - E5 - - - | A5 - - - F#5 - - - D5 - - - . . . .' },
      { k: 'chord', inst: 'pad', vol: .9, pat: 'x...............' },
      { k: 'arp', inst: 'pluck', vol: .42, pat: '0...1...2...1...' },
      { k: 'bass', inst: 'bass', vol: .6, pat: 'R...............' },
      { k: 'drum', inst: 'shaker', vol: .3, pat: '..o...o...o...o.' },
    ] },
  chase: { name: 'Daisy Pursuit', use: 'While Daisy chases you (plays until the chase ends, then a short resolving jingle)', bpm: 140, key: 'A minor', fade: .35,
    chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'Am'],
    parts: [
      { k: 'lead', inst: 'zip', vol: .6, echo: .22, pat: 'A4 . C5 . E5 . C5 . A4 . C5 . E5 . G5 . | F4 . A4 . C5 . A4 . F4 . A4 . C5 . D5 . | E4 . G4 . C5 . G4 . E4 . G4 . C5 . D5 . | D5 . B4 . G4 . B4 . D5 . E5 . D5 . B4 . | E5 . . E5 . D5 C5 . A4 . C5 . E5 . . . | C5 . . C5 . A4 F4 . A4 . C5 . A4 . . . | D5 . . D5 . B4 G4 . B4 . D5 . G5 . . . | A4 . C5 . E5 . A5 . . . . . . . . .' },
      { k: 'chord', inst: 'pad', vol: .5, pat: 'x.......x.......' },
      { k: 'bass', inst: 'bass', vol: .75, pat: 'R.R.R.R.R.R.R.R5' },
      { k: 'drum', inst: 'kick', vol: .85, pat: 'x...x...x...x...' }, { k: 'drum', inst: 'snare', vol: .5, pat: '....x.......x...' }, { k: 'drum', inst: 'hat', vol: .6, pat: 'x.o.x.o.x.o.x.ox' },
    ] },
  drive: { name: 'Open Road', use: 'Free Drive (a radio station, if you have one on, replaces it)', bpm: 108, key: 'C major', fade: 1.8,
    chords: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'],
    parts: [
      { k: 'lead', inst: 'whistle', vol: .5, echo: .3, pat: 'G5 - - - E5 - - - D5 - E5 - G5 - - - | D5 - - - . . B4 - D5 - - - . . . . | C5 - - - E5 - - - A5 - - - G5 - E5 - | F5 - - - E5 - - - C5 - - - . . . . | G5 - - - E5 - - - D5 - E5 - G5 - - - | B5 - - - A5 - G5 - D5 - - - . . . . | A5 - - - G5 - F5 - E5 - - - C5 - . . | D5 - - - G5 - - - . . . . . . . .' },
      { k: 'chord', inst: 'uke', vol: .55, pat: '....o..xo..x....' },
      { k: 'bass', inst: 'bass', vol: .65, pat: 'R.....8.R.....5.' },
      { k: 'drum', inst: 'kick', vol: .55, pat: 'x.....x...x.....' }, { k: 'drum', inst: 'shaker', vol: .45, pat: 'x.o.x.o.x.o.x.o.' }, { k: 'drum', inst: 'rim', vol: .3, pat: '........o.......' },
    ] },
  island: { name: 'Lagoon Strum', use: 'The secret island (Lava Lagoon)', bpm: 100, key: 'C major', fade: 1.6,
    chords: ['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'],
    parts: [
      { k: 'lead', inst: 'marimba', vol: .6, echo: .25, pat: 'E5 . G5 . E5 . D5 . C5 . . . . . . . | C5 . E5 . C5 . A4 . . . . . A4 . C5 . | A4 . C5 . A4 . F4 . . . . . . . . . | B4 . D5 . G5 . D5 . B4 . . . . . . . | G5 . E5 . G5 . A5 . G5 . . . E5 . . . | E5 . C5 . E5 . D5 . C5 . . . A4 . . . | F5 . A4 . C5 . A4 . F4 . . . . . . . | D5 . E5 . D5 . B4 . G4 . . . . . . .' },
      { k: 'chord', inst: 'uke', vol: .8, pat: 'x...o.o...o.o...' },
      { k: 'bass', inst: 'bass', vol: .55, pat: 'R.......5.......' },
      { k: 'drum', inst: 'wood', vol: .55, pat: '....o.......o..o' }, { k: 'drum', inst: 'shaker', vol: .4, pat: 'o.o.o.o.o.o.o.o.' },
    ] },
  gardens: { name: 'Hilltop Picnic', use: 'Sunny Hilltop Putting Gardens', bpm: 96, key: 'D major', fade: 1.6,
    chords: ['D', 'G', 'D', 'A', 'D', 'G', 'A', 'D'],
    parts: [
      { k: 'lead', inst: 'glock', vol: .6, echo: .3, pat: 'F#5 . A5 . F#5 . E5 . D5 . . . . . . . | B4 . D5 . G5 . D5 . B4 . . . . . . . | A5 . F#5 . D5 . F#5 . A5 . . . . . . . | E5 . A5 . E5 . C#5 . E5 . . . . . . . | F#5 . A5 . B5 . A5 . F#5 . . . D5 . . . | G5 . B5 . D6 . B5 . G5 . . . . . . . | E5 . F#5 . A5 . F#5 . E5 . . . C#5 . . . | D5 . F#5 . A5 . . . D6 . . . . . . .' },
      { k: 'arp', inst: 'uke', vol: .6, pat: '0.1.2.1.0.1.2.1.' },
      { k: 'chord', inst: 'pad', vol: .6, pat: 'x...............' },
      { k: 'bass', inst: 'bass', vol: .6, pat: 'R...R...5...R...' },
      { k: 'drum', inst: 'shaker', vol: .4, pat: 'x.o.x.o.x.o.x.o.' }, { k: 'drum', inst: 'rim', vol: .25, pat: '....o.......o...' },
    ] },
};
const NOTE_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
function noteMidi(s) { const m = /^([A-G])([#b]?)(-?\d)$/.exec(s); if (!m) throw new Error('bad note ' + s); return 12 * (+m[3] + 1) + NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); }
function chordTones(name) { // [root (bass register), then a closed voicing 55..66]
  const m = /^([A-G])([#b]?)(m?)(7?)$/.exec(name); if (!m) throw new Error('bad chord ' + name);
  const pc = NOTE_PC[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0), iv = [0, m[3] ? 3 : 4, 7].concat(m[4] ? [10] : []);
  const tones = iv.map(i => { let n = 48 + pc + i; while (n < 55) n += 12; while (n > 66) n -= 12; return n; }).sort((a, b) => a - b);
  let root = 36 + pc; if (root > 47) root -= 12; return { root, tones, pc };
}
function compileTrack(def) { // turn the data into one list of events per step; throws on a malformed pattern (tests call this for every track)
  const bars = def.chords.length, len = bars * 16, ev = Array.from({ length: len }, () => []);
  for (const p of def.parts) {
    if (p.k === 'lead') {
      const bs = p.pat.split('|').map(s => s.trim().split(/\s+/)); if (bs.length !== bars) throw new Error(def.name + ': lead has ' + bs.length + ' bars, wanted ' + bars);
      const toks = []; bs.forEach((b, i) => { if (b.length !== 16) throw new Error(def.name + ': lead bar ' + (i + 1) + ' has ' + b.length + ' steps'); toks.push(...b); });
      for (let s = 0; s < len; s++) { const t = toks[s]; if (t === '.' || t === '-') continue; let d = 1; while (s + d < len && toks[s + d] === '-') d++; ev[s].push({ p, m: noteMidi(t), d }); }
    } else {
      if (p.pat.length !== 16) throw new Error(def.name + ': ' + p.k + ' pattern must be 16 steps');
      for (let b = 0; b < bars; b++) {
        const ch = chordTones(def.chords[b]);
        for (let i = 0; i < 16; i++) {
          const c = p.pat[i], s = b * 16 + i; if (c === '.') continue;
          if (p.k === 'chord') { let d = 1; while (i + d < 16 && p.pat[i + d] === '.') d++; ev[s].push({ p, m: ch.tones, d, v: c === 'o' ? .6 : 1, chord: 1 }); }
          else if (p.k === 'arp') { const t4 = ch.tones.concat([ch.tones[0] + 12]); ev[s].push({ p, m: t4[+c % 4] + 12, d: 2 }); }
          else if (p.k === 'bass') ev[s].push({ p, m: ch.root + (c === '5' ? 7 : c === '8' ? 12 : 0), d: 2 });
          else if (p.k === 'drum') ev[s].push({ p, m: 0, d: 1, v: c === 'o' ? .55 : 1 });
        }
      }
    }
  }
  return { ev, bars, len };
}
for (const id in MUSIC) MUSIC[id].c = compileTrack(MUSIC[id]); // fail loudly at load if a pattern is malformed

/* ---------------- The sequencer ---------------- */
function trackStep(trk, s, t) { // schedule everything that happens on step s at time t
  const def = trk.def, sd = 60 / def.bpm / 4;
  for (const e of def.c.ev[s]) {
    const p = e.p, fn = INST[p.inst], v = (p.vol || 1) * (e.v || 1), d = e.d * sd;
    SND.stats.notes++;
    const bus = p.echo ? trk.busE : trk.bus;
    if (e.chord && (p.inst === 'uke' || p.inst === 'strum')) e.m.forEach((m, i) => fn(t + i * .018, mf(m), d, v * .9, bus));
    else if (e.chord) e.m.forEach(m => fn(t, mf(m), d, v, bus));
    else fn(t, p.k === 'drum' ? 0 : mf(e.m), d, v, bus);
  }
}
function trackStart(id, fade) {
  const def = MUSIC[id]; if (!def || !AC) return null;
  const out = AC.createGain(); out.gain.setValueAtTime(.0001, AC.currentTime); out.gain.linearRampToValueAtTime(1, AC.currentTime + fade); out.connect(musBus);
  const bus = AC.createGain(); bus.connect(out);
  const send = AC.createGain(); send.gain.value = .3; bus.connect(send); send.connect(revIn);
  // a dotted-eighth echo, quieter than the notes, for the lead
  const busE = AC.createGain(); busE.connect(bus); // parts with `echo` use this bus: dry + reverb + the delay below
  const dl = AC.createDelay(2); dl.delayTime.value = 60 / def.bpm * .75; const fb = AC.createGain(); fb.gain.value = .32; const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400;
  const eo = AC.createGain(); eo.gain.value = .22; busE.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(eo); eo.connect(out);
  const trk = { id, def, out, bus, busE, extra: [send, dl, fb, lp, eo, busE], step: 0, next: AC.currentTime + .08, dead: false };
  trk.timer = setInterval(() => trackPump(trk), 50); return trk;
}
function trackPump(trk) {
  if (trk.dead || !AC || AC.state !== 'running') { if (trk.dead) clearInterval(trk.timer); if (AC && AC.state !== 'running' && !trk.dead) trk.next = Math.max(trk.next, AC.currentTime); return; }
  const sd = 60 / trk.def.bpm / 4; if (trk.next < AC.currentTime - .5) trk.next = AC.currentTime + .05; // woke after a stall: do not burst
  while (trk.next < AC.currentTime + .6) { trackStep(trk, trk.step, trk.next); trk.next += sd; trk.step = (trk.step + 1) % trk.def.c.len; }
}
function trackStop(trk, fade) {
  if (!trk || trk.dead) return; trk.dead = true; const t = AC.currentTime; trk.out.gain.cancelScheduledValues(t); trk.out.gain.setValueAtTime(trk.out.gain.value, t); trk.out.gain.linearRampToValueAtTime(.0001, t + fade);
  setTimeout(() => { try { trk.out.disconnect(); trk.bus.disconnect(); trk.extra.forEach(n => n.disconnect()); } catch (e) {} }, (fade + 2.5) * 1000); // let the tails of the last notes ring out
}
function musicPlay(id, fade) {
  if (!AC || AC.state !== 'running') return; if (SND.cur && SND.cur.id === id && !SND.cur.dead) return;
  const def = MUSIC[id]; if (!def) return; const f = fade == null ? def.fade : fade;
  if (SND.cur) trackStop(SND.cur, Math.min(f, 1.2)); SND.cur = trackStart(id, f);
}
function musicStop(fade = .8) { if (AC && SND.cur) { trackStop(SND.cur, fade); SND.cur = null; } }
function musicStinger(kind) { // the chase is over: a short resolving figure (a rising C major arpeggio ending on a long chord) over the next track
  if (!AC || !musBus) return; const t = AC.currentTime + .05;
  [60, 64, 67, 72].forEach((m, i) => INST.glock(t + i * .11, mf(m + 12), .3, .7, musBus)); [48, 55, 64, 67].forEach(m => INST.pad(t + .4, mf(m), 1.4, 1, musBus)); SND.stats.notes += 8;
}

/* ---------------- Which music, which ambience ---------------- */
const g_ = () => (typeof G !== 'undefined' ? G : null), h_ = () => (typeof H !== 'undefined' ? H : null);
function wantedTrack() {
  const G_ = g_(); if (!G_) return null; const st = G_.state;
  if (typeof RAD !== 'undefined' && RAD.timer && st === 'drive') return null; // the radio is on: it is the music
  if (st === 'title' || (typeof CLUBI !== 'undefined' && CLUBI.on)) return 'menu'; // the clubhouse plays the menu track (js/clubhouse_interior.js)
  if (G_.volc) return 'gardens';
  if (G_.secret || (typeof SI !== 'undefined' && SI.on)) return 'island';
  if (st === 'chase') return 'chase';
  if (st === 'drive') return 'drive';
  return 'golf';
}
function voiceActive() { try { if (typeof clipAudio !== 'undefined' && clipAudio && !clipAudio.paused && !clipAudio.ended) return true; if (window.speechSynthesis && speechSynthesis.speaking) return true; } catch (e) {} return false; }
// The flight bed (wings out), three styles to choose from while the owner decides: ?flysound=a|b|c in the page URL (or setFlySound('a') in the console; audiotest.html has buttons).
//   a Swoosh: smooth low-passed noise, pitch and level follow airspeed and banking, like wind rushing past
//   b Rocket: a low rumbling thrust with soft crackle that swells when climbing or boosting and eases when gliding
//   c Blend (default): a light rumble under a quieter swoosh
// All low-pass: nothing above a few hundred Hz except the occasional soft crackle, and the level is always moving a little (slow gusts, thrust following the controls), so there is no constant drone.
const FLY_STYLES = { a: 'Swoosh', b: 'Rocket', c: 'Blend' };
let flySound = 'c'; try { const q = new URLSearchParams(location.search).get('flysound'); if (q && FLY_STYLES[q.toLowerCase()]) flySound = q.toLowerCase(); } catch (e) {}
function setFlySound(k) { if (FLY_STYLES[k]) flySound = k; return flySound; }
const FLY_MIX = { a: { sw: 1, ru: 0 }, b: { sw: 0, ru: 1 }, c: { sw: .62, ru: .8 } };
const FLY_TUNE = { swGain: .35, ruGain: .8, swF0: 230, swFSpan: 480, swFTurn: 110, ruF0: 85, ruFSpan: 70, crackleVol: .035 };
// what the bed does for one moment of flight. f = { s: airspeed m/s (22..95), p: pitch (+ climbing), r: bank (-1..1), boost: bool }
function flyFrame(style, f) {
  const mix = FLY_MIX[style] || FLY_MIX.c, sn = Math.max(0, Math.min(1, (f.s - 22) / 73)), turn = Math.min(1, Math.abs(f.r) / .6);
  const thrust = f.boost ? 1 : f.p > .08 ? .45 + .4 * Math.min(1, f.p / .35) : f.p > -.05 ? .2 : .08; // boosting > climbing > cruising > gliding
  return { swGain: mix.sw * FLY_TUNE.swGain * (.3 + .7 * sn) * (1 + .45 * turn), swFreq: FLY_TUNE.swF0 + FLY_TUNE.swFSpan * sn + FLY_TUNE.swFTurn * turn,
    ruGain: mix.ru * FLY_TUNE.ruGain * (.35 + .65 * thrust), ruFreq: FLY_TUNE.ruF0 + FLY_TUNE.ruFSpan * thrust,
    crackle: mix.ru * (thrust > .5 ? 4.5 * (thrust - .4) / .6 : thrust * 1.2) }; // crackles per second
}
function flyCrackle(vol, delay = 0) { // a soft pop or two, band-passed low
  if (!AC) return; const n = 1 + (Math.random() * 2 | 0);
  for (let i = 0; i < n; i++) nz(.03 + Math.random() * .02, vol * (.5 + Math.random() * .5), { type: 'bandpass', f: 500 + Math.random() * 900, q: 1.2, delay: delay + i * (.025 + Math.random() * .03), a: .004, dest: ambBus });
}
const AMB = { n: null, lv: { wind: 0, surf: 0, rumble: 0, birds: 0, gulls: 0, fly: 0, skid: 0, boat: 0 } };
function ambBuild() {
  const A = AMB.n = {}, mk = (type, f, q, swell, depth = .4, two = false) => { const s = AC.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = AC.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q || .7; const g = AC.createGain(); g.gain.value = 0;
    const sw = AC.createGain(); sw.gain.value = swell ? 1 - depth : 1; if (swell) { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = swell; lg.gain.value = depth; l.connect(lg); lg.connect(sw.gain); l.start(); } // a slow swell that scales the bed (never inverts it)
    let b2 = null; s.connect(b); if (two) { b2 = AC.createBiquadFilter(); b2.type = type; b2.frequency.value = f; b2.Q.value = q || .7; b.connect(b2); b2.connect(sw); } else b.connect(sw); sw.connect(g); g.connect(ambBus); s.start(0, Math.random()); return { s, b, b2, g }; };
  const lfo = (rate, depth, target) => { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = rate; lg.gain.value = depth; l.connect(lg); lg.connect(target); l.start(); return l; };
  A.wind = mk('bandpass', 520, .5, .11); lfo(.07, 180, A.wind.b.frequency);
  A.surf = mk('lowpass', 520, .6, .09); lfo(.1, 160, A.surf.b.frequency);
  A.rumble = mk('lowpass', 110, .8); { const o = AC.createOscillator(); o.frequency.value = 38; const g = AC.createGain(); g.gain.value = 0; o.connect(g); g.connect(ambBus); o.start(); A.rumbleOsc = g; lfo(.17, 8, o.frequency); }
  A.fly = mk('lowpass', FLY_TUNE.swF0, .5, .17, .22, true); lfo(.11, 35, A.fly.b.frequency); lfo(.11, 35, A.fly.b2.frequency); /* swoosh: two soft stages and a slow gust */
  A.rum = mk('lowpass', FLY_TUNE.ruF0, .7, .23, .3); lfo(.09, 12, A.rum.b.frequency); /* rocket: low rumble, uneven thrust */ A.skid = mk('bandpass', 1900, 3); A.boat = mk('lowpass', 380, .8);
}
function setAmb(node, v, tc = .4) { if (!Number.isFinite(v) || !Number.isFinite(tc)) return; node.gain.setTargetAtTime(v, AC.currentTime, tc); } // (a non-finite value would throw out of the audio timer)
function birdCall(vol) {
  SND.stats.chirps++; const n = 2 + (Math.random() * 3 | 0), base = 2400 + Math.random() * 1800, t0 = AC.currentTime + .02;
  for (let i = 0; i < n; i++) { const t = t0 + i * (.1 + Math.random() * .05), f = base * (1 + (Math.random() - .5) * .25), o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (Math.random() < .5 ? 1.35 : .8), t + .07); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + .08); o.connect(g); g.connect(ambBus); o.start(t); o.stop(t + .1); }
}
function gullCall(vol) {
  if (!AC) return; const n = 2 + (Math.random() * 2 | 0), t0 = AC.currentTime + .02, dest = ambBus || fxBus;
  for (let i = 0; i < n; i++) { const t = t0 + i * .36, o = AC.createOscillator(), g = AC.createGain(), o2 = AC.createOscillator(); o.type = 'triangle'; o2.type = 'sine'; const f = 1750 - Math.random() * 250;
    for (const x of [o, o2]) x.frequency.setValueAtTime(f * (x === o2 ? 2 : 1), t), x.frequency.exponentialRampToValueAtTime(f * (x === o2 ? 2 : 1) * .62, t + .3);
    const g2 = AC.createGain(); g2.gain.value = .25; o2.connect(g2); g2.connect(g); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + .05); g.gain.exponentialRampToValueAtTime(.0001, t + .32); o.connect(g); g.connect(dest); o.start(t); o.stop(t + .35); o2.start(t); o2.stop(t + .35); }
}
let _wasFlying = false, _tick = 0, _prevWant = null, _voiceDuck = 1;
function audioTick() {
  if (!AC) return; _tick++;
  const hidden = typeof document !== 'undefined' && document.visibilityState === 'hidden';
  if (AC.state !== 'running' || hidden) return;
  const G_ = g_(), H_ = h_(), lv = AMB.lv;
  // ---- music ----
  if (muted || !VOL_STEPS[audioVol.music]) { if (SND.cur) musicStop(.3); _prevWant = null; }
  else if (G_) {
    const want = wantedTrack(); SND.want = want;
    if (want !== _prevWant) {
      if (_prevWant === 'chase' && want && want !== 'chase') musicStinger();
      _prevWant = want; if (want) musicPlay(want); else musicStop(1);
    } else if (want && (!SND.cur || SND.cur.dead)) musicPlay(want);
  }
  // duck music and ambience under Daisy's voice
  const vd = voiceActive() ? .28 : 1; if (vd !== _voiceDuck) { _voiceDuck = vd; musDuck.gain.setTargetAtTime(vd, AC.currentTime, vd < 1 ? .08 : .6); ambBus.gain.setTargetAtTime(AMB_BASE * VOL_STEPS[audioVol.fx] * (vd < 1 ? .5 : 1), AC.currentTime, vd < 1 ? .08 : .6); }
  SND.duck = vd;
  // ---- ambience ----
  if (!VOL_STEPS[audioVol.fx] || muted || !G_ || !H_ || G_.state === 'title' || (typeof CLUBI !== 'undefined' && CLUBI.on)) { for (const k in lv) lv[k] = 0; }
  else {
    const st = G_.state, drive = st === 'drive', isle = !!(H_.isle || G_.secret || G_.volc);
    let pos = drive ? cart.pos : (st === 'chase' ? player.pos : (typeof G_.ball !== 'undefined' ? G_.ball : cart.pos));
    lv.wind = isle ? .5 : (H_.coastal ? .7 : .45); lv.birds = H_.coastal || (H_.isle) ? 0 : 1; if (G_.volc) lv.birds = 1;
    let surf = H_.coastal || H_.isle ? 1 : 0;
    if (H_.coastal && !H_.isle && typeof coastX === 'function' && pos) { const d = coastX(pos.z) - pos.x; surf = Math.max(.12, Math.min(1, 1 - d / (drive ? 260 : 400))); lv.birds = Math.max(0, Math.min(1, d / 120 - .2)) * (G_.volc ? 0 : 1); }
    if (H_.isle) surf = .75; if (G_.volc) surf = 0;
    lv.surf = surf; lv.gulls = surf > .25 ? surf : 0;
    let rum = 0; if (H_.isle || G_.secret) rum = .9; else if (H_.coastal && drive && typeof ISLE_FD !== 'undefined' && pos) rum = Math.max(0, Math.min(1, 1 - Math.hypot(pos.x - ISLE_FD.vx, pos.z - ISLE_FD.vz) / 650)) * .9; lv.rumble = rum;
    lv.fly = (typeof FL !== 'undefined' && FL.on && st === 'drive') ? 1 : 0;
    const braking = drive && DRV.air === 0 && !DRV.boat && Math.abs(cart.v) > 5.5 && ((keys.KeyS || keys.ArrowDown) && cart.v > 0), swerve = drive && DRV.air === 0 && !DRV.boat && Math.abs(cart.v) > 14 && (keys.KeyA || keys.KeyD || keys.ArrowLeft || keys.ArrowRight);
    lv.skid = braking ? Math.min(1, Math.abs(cart.v) / 14) : swerve ? .35 : 0;
    lv.boat = drive && DRV.boat ? Math.min(1, .3 + Math.abs(cart.v) / 14) : 0;
    // fishing reel: a ratchet while reeling
    if (drive && DRV.fish && DRV.fish.phase === 'reel' && (_tick % 2 === 0)) sfx.reel();
  }
  if (SND.force) for (const k in lv) lv[k] = SND.force[k] || 0; // audiotest.html pins the beds by hand
  if (lv.birds > .05 && Math.random() < .02 * lv.birds) birdCall(.04 + Math.random() * .03);
  if (lv.gulls > .05 && Math.random() < .005 * lv.gulls) gullCall(.045);
  if (!AMB.n) ambBuild(); const A = AMB.n;
  setAmb(A.wind.g, .16 * lv.wind); setAmb(A.surf.g, .2 * lv.surf); setAmb(A.rumble.g, .16 * lv.rumble); setAmb(A.rumbleOsc, .12 * lv.rumble, .6);
  { // flight bed: follows airspeed, bank, climb and boost (flyFrame); crackle pops are scheduled here
    const fr = lv.fly ? flyFrame(flySound, typeof FL !== 'undefined' ? { s: FL.s, p: FL.p, r: FL.r, boost: !!(typeof keys !== 'undefined' && (keys.ShiftLeft || keys.ShiftRight)) } : { s: 50, p: 0, r: 0, boost: false }) : null, t = AC.currentTime;
    setAmb(A.fly.g, fr ? fr.swGain : 0, .45); setAmb(A.rum.g, fr ? fr.ruGain : 0, .5);
    if (fr) { for (const n of [A.fly.b, A.fly.b2]) n.frequency.setTargetAtTime(fr.swFreq, t, .5); A.rum.b.frequency.setTargetAtTime(fr.ruFreq, t, .5); if (Math.random() < fr.crackle * .1) flyCrackle(FLY_TUNE.crackleVol); }
    if (_wasFlying && !lv.fly && !(typeof DRV !== 'undefined' && DRV.eject)) sfx.flyland(); _wasFlying = !!lv.fly; }
  setAmb(A.skid.g, .18 * lv.skid, .08); setAmb(A.boat.g, .22 * lv.boat, .2);
  engineTick(G_);
}
// the engine: engOsc/engGain keep their names (main.js drives their pitch and level from speed); this adds a sub, a chug and a filter that opens with speed
let engLP = null, engSub = null, engChug = null, engLfo = null;
function engineBuild() {
  engOsc = AC.createOscillator(); engOsc.type = 'sawtooth'; engOsc.frequency.value = 60;
  engLP = AC.createBiquadFilter(); engLP.type = 'lowpass'; engLP.frequency.value = 420;
  engGain = AC.createGain(); engGain.gain.value = 0; engChug = AC.createGain(); engChug.gain.value = .8;
  engSub = AC.createOscillator(); engSub.type = 'triangle'; engSub.frequency.value = 30; const sg = AC.createGain(); sg.gain.value = .6;
  engLfo = AC.createOscillator(); engLfo.frequency.value = 13; const lg = AC.createGain(); lg.gain.value = .22; engLfo.connect(lg); lg.connect(engChug.gain);
  engOsc.connect(engLP); engSub.connect(sg); sg.connect(engLP); engLP.connect(engGain); engGain.connect(engChug); engChug.connect(fxBus); engOsc.start(); engSub.start(); engLfo.start();
}
function engineTick(G_) {
  if (!engGain || !G_ || typeof cart === 'undefined') return; const sp = Math.abs(cart.v) || 0, boat = typeof DRV !== 'undefined' && DRV.boat && G_.state === 'drive', t = AC.currentTime;
  engSub.frequency.setTargetAtTime(engOsc.frequency.value * .5, t, .1);
  engLP.frequency.setTargetAtTime((boat ? 240 : 380) + sp * (boat ? 20 : 45), t, .15); engLfo.frequency.setTargetAtTime(boat ? 8 : 11 + sp * .9, t, .2);
}

/* ---------------- Test / audition hook ---------------- */
SND.api = {
  tracks: () => Object.keys(MUSIC), sfxNames: () => Object.keys(sfx), play: id => { audioInit(); musicPlay(id, .3); }, stop: () => musicStop(.3),
  stinger: () => musicStinger(), tick: audioTick,
};
