'use strict';
// Free Drive progression: challenges that unlock cart features (radio, horns, nitro, paints, rod upgrade, crash replay, boost trail),
// a checkpoint time trial with splits, a ghost and a local leaderboard, and the panel that ties it together.
// Everything here is self-contained: its own styles and DOM, polled from chTick() once per frame (see the hooks listed in the commit).

/* ---------------- Saved progress ---------------- */
const CHS = { done: {}, sel: { radio: 0, horn: 0, paint: 0, trail: 1 }, tt: {}, name: '', best: { air: 0, mph: 0 }, ghost: {} };
const CH_KEY = 'ccg-chal';
try { const o = JSON.parse(localStorage.getItem(CH_KEY) || 'null'); if (o) { Object.assign(CHS.done, o.done); Object.assign(CHS.sel, o.sel); Object.assign(CHS.tt, o.tt); Object.assign(CHS.best, o.best); Object.assign(CHS.ghost, o.ghost); CHS.name = o.name || ''; } } catch (e) {}
function chSave() { try { localStorage.setItem(CH_KEY, JSON.stringify(CHS)); } catch (e) {} }

const CHAL = [
  { id: 'splash', icon: '💦', name: 'Make a splash', how: 'Drive into the sea or a pond until the cart floats.', unlock: 'Cart Radio', blurb: 'Three original stations while you drive (K to switch).' },
  { id: 'bigair', icon: '🛫', name: 'Big air', how: 'Stay in the air for 3 seconds or more.', unlock: 'Horn Collection', blurb: 'Honk with H and pick from five horns.' },
  { id: 'tonup', icon: '🏁', name: 'Ton up', how: 'Reach 100 mph.', unlock: 'Nitro Burst', blurb: 'N fires a short extra boost, and the meter recharges.' },
  { id: 'stunt', icon: '🤸', name: 'Stunt combo', how: 'Land 3 jumps within 20 seconds.', unlock: 'Paint Shop', blurb: 'Four new cart paints.' },
  { id: 'fish', icon: '🎣', name: 'Gone fishing', how: 'Catch a fish (not junk) from the boat.', unlock: 'Pro Rod', blurb: 'The line holds more tension, so big ones are easier.' },
  { id: 'survivor', icon: '🩹', name: 'Survivor', how: 'Be thrown out of the cart at 60 mph and walk away from it.', unlock: 'Crash Replay', blurb: 'An instant slow-motion replay of your last ejection.' },
  { id: 'lap', icon: '⏱️', name: 'Gate runner', how: 'Finish a time trial lap.', unlock: 'Boost Trail', blurb: 'Sparkles or smoke behind the cart.' },
];
const chDone = id => !!CHS.done[id];
const chHas = key => ({ radio: 'splash', horn: 'bigair', nitro: 'tonup', paint: 'stunt', rod: 'fish', replay: 'survivor', trail: 'lap' }[key] && chDone({ radio: 'splash', horn: 'bigair', nitro: 'tonup', paint: 'stunt', rod: 'fish', replay: 'survivor', trail: 'lap' }[key]));
const chRodK = () => chHas('rod') ? .6 : 1; // fishing.js: how fast the line tension builds

/* ---------------- Styles and DOM ---------------- */
const CH = { clock: 0, wasDrive: false, hold: null, toasts: [], toastT: 0, nitro: 1, nitroOn: 0, prevEject: false, replayData: null, jumpTimes: [], prevJumps: 0, prevBoat: false, panelOpen: false };
{
  const css = document.createElement('style');
  css.textContent = `
#chQuick { position: fixed; right: max(8px, env(safe-area-inset-right)); bottom: max(132px, calc(env(safe-area-inset-bottom) + 132px)); z-index: 7; display: none; flex-direction: column; flex-wrap: wrap-reverse; align-content: flex-end; justify-content: flex-end; max-height: calc(100vh - 250px); gap: 8px; pointer-events: none; }
@media (max-height: 520px) { #chQuick button span { display: none; } #chQuick button { min-width: 46px; padding: 0; justify-content: center; } #chQuick { bottom: max(120px, calc(env(safe-area-inset-bottom) + 120px)); } }
body.driving #chQuick { display: flex; }
#chQuick button { pointer-events: auto; min-width: 46px; height: 46px; padding: 0 12px; border-radius: 23px; border: 1px solid rgba(255,255,255,.35); background: rgba(14,38,30,.78); color: #fff; font: 700 14px var(--display, system-ui); display: inline-flex; align-items: center; gap: 6px; justify-content: center; position: relative; overflow: hidden; backdrop-filter: blur(4px); touch-action: manipulation; }
#chQuick button.on { background: rgba(255,200,60,.9); color: #2b1300; }
#chQuick button[hidden] { display: none; }
#chQuick .fill { position: absolute; left: 0; bottom: 0; height: 4px; background: #ffd24a; width: 0; }
#chToast { position: fixed; left: 50%; top: max(12px, env(safe-area-inset-top)); transform: translate(-50%, -140%); z-index: 90; transition: transform .35s cubic-bezier(.2,1.2,.4,1); background: linear-gradient(135deg, #ffd24a, #ff9d3a); color: #2b1300; border-radius: 16px; padding: 10px 18px; font: 800 17px var(--display, system-ui); text-align: center; box-shadow: 0 8px 24px rgba(0,0,0,.4); max-width: min(92vw, 420px); pointer-events: none; }
#chToast.show { transform: translate(-50%, 0); } #chToast small { display: block; font: 700 12px var(--body, system-ui); margin-top: 2px; opacity: .85; }
#chTT { position: fixed; left: 50%; top: max(10px, env(safe-area-inset-top)); transform: translateX(-50%); z-index: 6; display: none; align-items: center; gap: 10px; background: rgba(14,38,30,.82); color: #fff; border-radius: 999px; padding: 6px 16px; font: 800 18px var(--display, system-ui); pointer-events: none; white-space: nowrap; }
#chTT.on { display: flex; } #chTT .arr { display: inline-block; font-size: 22px; transition: transform .1s linear; color: #7dffb0; } #chTT .sp { font-size: 14px; min-width: 70px; text-align: left; } #chTT .gt { font-size: 13px; opacity: .8; }
#chTT .good { color: #7dffb0; } #chTT .bad { color: #ff8a8a; }
@media (pointer: coarse) { #chTT { top: calc(max(10px, env(safe-area-inset-top)) + 122px); } }
#chCount { position: fixed; left: 50%; top: 32%; transform: translate(-50%, -50%); z-index: 8; font: 900 96px var(--display, system-ui); color: #fff; text-shadow: 0 6px 0 rgba(0,0,0,.35), 0 0 30px rgba(0,0,0,.4); display: none; pointer-events: none; }
#chPanel, #chFinish { position: fixed; inset: 0; z-index: 80; background: rgba(6,18,14,.82); display: none; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: max(12px, env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) max(16px, env(safe-area-inset-bottom)) max(12px, env(safe-area-inset-left)); box-sizing: border-box; color: #fff; font-family: var(--body, system-ui); }
#chPanel.open, #chFinish.open { display: block; }
.chBox { max-width: 640px; margin: 0 auto; background: rgba(20,52,40,.96); border: 1px solid rgba(255,255,255,.18); border-radius: 18px; padding: 14px 16px 18px; }
.chBox h2 { margin: 2px 0 8px; font: 800 22px var(--display, system-ui); display: flex; justify-content: space-between; align-items: center; gap: 10px; }
.chBox h3 { margin: 16px 0 6px; font: 800 15px var(--display, system-ui); text-transform: uppercase; letter-spacing: .06em; color: #ffd24a; }
.chBox button, .chBox select { font: 700 15px var(--display, system-ui); min-height: 44px; min-width: 44px; padding: 8px 14px; border-radius: 12px; border: 1px solid rgba(255,255,255,.3); background: rgba(255,255,255,.1); color: #fff; touch-action: manipulation; cursor: pointer; }
.chBox button.pri { background: #ff5fa2; border-color: #ff5fa2; } .chBox button.on { background: #ffd24a; color: #2b1300; border-color: #ffd24a; } .chBox button[disabled] { opacity: .35; }
.chRow { display: flex; gap: 10px; align-items: center; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,.1); }
.chRow .ic { font-size: 26px; width: 34px; text-align: center; } .chRow .tx { flex: 1; min-width: 0; } .chRow .tx b { display: block; font-size: 15px; } .chRow .tx span { font-size: 12.5px; opacity: .78; display: block; }
.chRow .st { font: 800 12px var(--display, system-ui); padding: 4px 9px; border-radius: 999px; background: rgba(255,255,255,.12); white-space: nowrap; } .chRow .st.ok { background: #3fbf6a; color: #08210f; }
.chBtns { display: flex; flex-wrap: wrap; gap: 8px; margin: 6px 0; align-items: center; } .chBtns label { font-size: 13px; opacity: .85; min-width: 70px; }
.chSw { width: 44px; height: 44px; border-radius: 50%; border: 3px solid rgba(255,255,255,.35); padding: 0 !important; } .chSw.on { border-color: #fff; box-shadow: 0 0 0 3px #ffd24a; }
table.chLb { width: 100%; border-collapse: collapse; font-size: 14px; } table.chLb td, table.chLb th { padding: 5px 6px; text-align: left; border-bottom: 1px solid rgba(255,255,255,.1); } table.chLb th { font-size: 11px; text-transform: uppercase; opacity: .65; } table.chLb tr.me td { color: #ffd24a; font-weight: 800; }
.chBox input[type=text] { font: 700 16px var(--display, system-ui); min-height: 44px; padding: 6px 12px; border-radius: 12px; border: 2px solid #ffd24a; background: #0c241b; color: #fff; width: 9em; }
#chFinish .big { font: 900 44px var(--display, system-ui); text-align: center; margin: 6px 0; color: #ffd24a; }
`;
  document.head.appendChild(css);
  const mk = (tag, id, cls) => { const e = document.createElement(tag); if (id) e.id = id; if (cls) e.className = cls; return e; };
  const quick = mk('div', 'chQuick');
  const qb = (id, txt, title) => { const b = mk('button', id); b.type = 'button'; b.title = title; b.innerHTML = txt; return b; };
  quick.append(qb('chBtnReplay', '⏪ <span>Replay</span>', 'Replay your last crash (Y)'), qb('chBtnNitro', '⚡ <span>Nitro</span><i class="fill"></i>', 'Nitro burst (N)'), qb('chBtnHorn', '📯 <span>Horn</span>', 'Honk (H)'), qb('chBtnRadio', '📻 <span>Radio</span>', 'Radio (K)'), qb('chBtnGoals', '🏆 <span>Goals</span>', 'Challenges (G)'));
  ['chBtnReplay', 'chBtnNitro', 'chBtnHorn', 'chBtnRadio'].forEach(id => quick.querySelector('#' + id).hidden = true);
  const toast = mk('div', 'chToast'), tt = mk('div', 'chTT'), count = mk('div', 'chCount'), panel = mk('div', 'chPanel'), fin = mk('div', 'chFinish');
  tt.innerHTML = '<span class="arr">➤</span><span class="gt"></span><b class="tm">0:00.0</b><span class="sp"></span>';
  document.body.append(quick, toast, tt, count, panel, fin);
  // typing in a text box must not drive the game
  addEventListener('keydown', e => { if (e.target && e.target.tagName === 'INPUT') e.stopPropagation(); }, true);
}
const chEl = id => document.getElementById(id);

/* ---------------- Toasts ---------------- */
function chToast(title, sub) { CH.toasts.push([title, sub]); }
function chToastTick(dt) {
  const el = chEl('chToast');
  if (CH.toastT > 0) { CH.toastT -= dt; if (CH.toastT <= 0) el.classList.remove('show'); }
  else if (CH.toasts.length) { const [t, s] = CH.toasts.shift(); el.innerHTML = t + (s ? `<small>${s}</small>` : ''); void el.offsetWidth; el.classList.add('show'); CH.toastT = 4; chFanfare(); }
}
function chFanfare() { if (typeof tone !== 'function') return; [659, 784, 988, 1319].forEach((f, i) => tone(f, .2, 'triangle', .2, 0, i * .09)); tone(1568, .45, 'sine', .14, 0, .4); }
function chComplete(id) {
  if (CHS.done[id]) return; const c = CHAL.find(x => x.id === id); if (!c) return;
  CHS.done[id] = Date.now(); chSave(); chToast(`Unlocked: ${c.unlock}!`, `${c.icon} ${c.name} complete. ${c.blurb}`); chRefreshQuick();
}

/* ---------------- Original radio: three procedural stations ---------------- */
const RAD = { bus: null, timer: 0, next: 0, step: 0, station: 0, noiseBuf: null };
const rf = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
function radInit() {
  if (RAD.bus || !AC) return;
  RAD.bus = AC.createGain(); RAD.bus.gain.value = .5; RAD.lp = AC.createBiquadFilter(); RAD.lp.type = 'lowpass'; RAD.lp.frequency.value = 9000; RAD.bus.connect(RAD.lp); RAD.lp.connect(master);
  const n = AC.sampleRate; RAD.noiseBuf = AC.createBuffer(1, n, AC.sampleRate); const d = RAD.noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
}
function rNote(t, f, dur, type, vol, o = {}) {
  const osc = AC.createOscillator(), g = AC.createGain(); osc.type = type; osc.frequency.setValueAtTime(f, t); if (o.det) osc.detune.value = o.det; if (o.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f * o.slide), t + dur);
  let node = osc; if (o.lp) { const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = o.q || 1; lp.frequency.setValueAtTime(o.lp, t); if (o.lpEnd) lp.frequency.exponentialRampToValueAtTime(o.lpEnd, t + dur); osc.connect(lp); node = lp; }
  g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(vol, t + (o.a || .008)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  node.connect(g); g.connect(RAD.bus); osc.start(t); osc.stop(t + dur + .05);
  if (o.trem) { const l = AC.createOscillator(), lg = AC.createGain(); l.frequency.value = o.trem; lg.gain.value = vol * .5; l.connect(lg); lg.connect(g.gain); l.start(t); l.stop(t + dur + .05); }
}
function rNoise(t, dur, vol, hp, lpf) {
  const s = AC.createBufferSource(); s.buffer = RAD.noiseBuf; s.playbackRate.value = 1; const f = AC.createBiquadFilter(); f.type = hp ? 'highpass' : 'lowpass'; f.frequency.value = hp || lpf || 3000; const g = AC.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f); f.connect(g); g.connect(RAD.bus); s.start(t, Math.random() * .5, dur + .05);
}
const rKick = (t, v = .5) => rNote(t, 120, .22, 'sine', v, { slide: .35, a: .002 });
const rSnare = (t, v = .3) => { rNoise(t, .16, v, 1800); rNote(t, 190, .1, 'triangle', v * .6, { slide: .6, a: .002 }); };
const rHat = (t, v = .1, d = .05) => rNoise(t, d, v, 7000);
// each station: bpm, swing, and step(n, t) called for every sixteenth note
const STATIONS = [
  { name: 'Tide Runner', style: 'Surf rock', bpm: 142, swing: 0,
    step(n, t) { // E minor pentatonic riff with a spring-reverb twang, driving drums
      const bar = (n >> 4) % 4, s = n & 15, root = 40; // E2
      const riff = [0, 3, 0, 5, 3, 0, 7, 5, 0, 3, 0, 5, 7, 10, 7, 5], riff2 = [7, 7, 5, 3, 5, 3, 0, 3, 7, 7, 10, 7, 5, 3, 5, 0];
      const deg = (bar % 2 ? riff2 : riff)[s]; if (s % 2 === 0 || bar === 3) rNote(t, rf(root + 24 + deg), .22, 'sawtooth', .075, { lp: 3600, lpEnd: 900, q: 3, trem: 9, a: .004 });
      if (s % 2 === 0) rNote(t, rf(root + (bar === 2 ? 5 : bar === 3 ? 7 : 0)), .2, 'triangle', .18, { a: .004 });
      if (s === 0 || s === 8) rKick(t, .55); if (s === 4 || s === 12) rSnare(t, .3); if (s % 2 === 0) rHat(t, .08); if (s === 14 && bar === 3) rSnare(t, .2);
    } },
  { name: 'Poolside Sunset', style: 'Lounge', bpm: 96, swing: .18,
    step(n, t) { // jazzy electric-piano chords, a walking bass and brushes
      const bar = (n >> 4) % 4, s = n & 15, chords = [[52, 59, 62, 66, 71], [57, 61, 64, 67, 71], [50, 57, 61, 64, 69], [55, 59, 62, 66, 71]], bassRoot = [40, 45, 38, 43][bar];
      if (s === 0 || s === 6 || s === 10) for (const m of chords[bar]) rNote(t, rf(m), s === 0 ? 1.1 : .5, 'sine', .035, { a: .01 }), rNote(t, rf(m + 12), s === 0 ? .6 : .3, 'triangle', .012);
      if (s % 4 === 0) rNote(t, rf(bassRoot + [0, 4, 7, 5][(s >> 2)]), .38, 'triangle', .17, { a: .01 });
      if (s % 4 === 2) rHat(t, .05, .09); if (s % 4 === 0) rHat(t, .03, .12); if (s === 4 || s === 12) rNoise(t, .14, .07, 1500);
      const mel = [[0, 74], [7, 71], [12, 69], [3, 66]][bar]; if (s === mel[0]) rNote(t, rf(mel[1]), .9, 'sine', .05, { trem: 5.5, a: .03 }); if (s === (mel[0] + 5) % 16) rNote(t, rf(mel[1] - 3), .5, 'sine', .04, { trem: 5.5, a: .03 });
    } },
  { name: 'Neon Fairway', style: 'Synthwave', bpm: 112, swing: 0,
    step(n, t) { // pulsing bass, an arpeggio, big pads and a gated snare
      const bar = (n >> 4) % 4, s = n & 15, roots = [45, 41, 36, 43], r = roots[bar], ch = [[0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7]][bar];
      rNote(t, rf(r), .13, 'sawtooth', .13, { lp: 700, lpEnd: 300, q: 5, a: .004 });
      if (s % 2 === 0) rNote(t, rf(r + 24 + ch[(s >> 1) % 3] + ((s >> 1) % 3 === 0 && s > 7 ? 12 : 0)), .2, 'sawtooth', .05, { lp: 2800, lpEnd: 1000, a: .004, det: s % 4 ? 8 : -8 });
      if (s === 0) for (const d of ch) { rNote(t, rf(r + 36 + d), 1.9, 'sawtooth', .022, { lp: 1800, a: .35, det: -9 }); rNote(t, rf(r + 36 + d), 1.9, 'sawtooth', .022, { lp: 1800, a: .35, det: 9 }); }
      if (s % 4 === 0) rKick(t, .5); if (s === 4 || s === 12) { rSnare(t, .24); rNote(t, 300, .12, 'square', .03, { a: .002 }); } if (s % 4 === 2) rHat(t, .07, .04);
    } },
];
function radSched() {
  if (!AC || !RAD.bus || !CHS.sel.radio) return;
  const st = STATIONS[CHS.sel.radio - 1]; if (!st) return;
  if (RAD.station !== CHS.sel.radio) { RAD.station = CHS.sel.radio; RAD.step = 0; RAD.next = AC.currentTime + .1; }
  const spd = 60 / st.bpm / 4;
  while (RAD.next < AC.currentTime + .4) { const swing = (RAD.step & 1) ? st.swing * spd : 0; st.step(RAD.step, RAD.next + swing); RAD.next += spd; RAD.step++; }
}
function radPlay(on) {
  if (on) { audioInit(); radInit(); if (!RAD.bus) return; if (!RAD.timer) { RAD.next = AC.currentTime + .1; RAD.station = 0; RAD.timer = setInterval(radSched, 90); } }
  else if (RAD.timer) { clearInterval(RAD.timer); RAD.timer = 0; }
}
function chCycleRadio() {
  if (!chHas('radio')) return; CHS.sel.radio = (CHS.sel.radio + 1) % (STATIONS.length + 1); chSave(); radPlay(!!CHS.sel.radio && G.state === 'drive');
  showMsg(CHS.sel.radio ? `📻 ${STATIONS[CHS.sel.radio - 1].name}` : '📻 Radio off', CHS.sel.radio ? STATIONS[CHS.sel.radio - 1].style : '', 1.6); chRefreshQuick();
}

/* ---------------- Horns ---------------- */
const HORNS = [
  { name: 'Classic beep', play() { tone(415, .28, 'square', .12); tone(523, .28, 'square', .12); } },
  { name: 'Ahooga', play() { tone(250, .35, 'sawtooth', .13, 0); tone(200, .1, 'sawtooth', .1, 0, .38); tone(430, .45, 'sawtooth', .14, -190, .4); } },
  { name: 'Air horn', play() { for (const f of [311, 392, 466]) tone(f, .9, 'sawtooth', .07); noise(.9, .12, 2500); } },
  { name: 'Goose', play() { tone(520, .16, 'sawtooth', .13, 200); tone(560, .22, 'sawtooth', .13, -250, .2); noise(.35, .05, 1800); } },
  { name: 'Fanfare', play() { [523, 523, 523, 659, 523, 659, 784].forEach((f, i) => tone(f, i === 6 ? .5 : .13, 'square', .09, 0, [0, .14, .28, .42, .62, .76, .9][i])); } },
];
function chHonk() { if (!chHas('horn')) return; audioInit(); HORNS[CHS.sel.horn % HORNS.length].play(); const b = chEl('chBtnHorn'); b.classList.add('on'); setTimeout(() => b.classList.remove('on'), 160); if (G.state === 'drive' && Math.random() < .5) say(pick(['Beep beep!', 'Move it, pigeons!', 'Honk honk!']), 1.2); }

/* ---------------- Paint, trail, nitro ---------------- */
const PAINTS = [{ name: 'Cream', hex: 0xe2d5be }, { name: 'Cherry', hex: 0xc4202c }, { name: 'Ocean', hex: 0x1d6fb8 }, { name: 'Lime', hex: 0x7bc62d }, { name: 'Sunset', hex: 0xf0833a }];
let chPaintMats = null, chPaintOrig = null;
function chFindPaint() {
  const mats = new Set(); // the GLB's 'paint_cream' material and the procedural cart's body paint
  if (typeof CART_GLB !== 'undefined' && CART_GLB.root) CART_GLB.root.traverse(o => { if (o.isMesh && o.material && /paint/i.test(o.material.name || '')) mats.add(o.material); });
  if (cart.proc) cart.proc.forEach(o => { if (o.isMesh && o.material && o.material.isMeshPhysicalMaterial && o.material.clearcoat) mats.add(o.material); });
  return [...mats];
}
function chApplyPaint() {
  const mats = chFindPaint(); if (!mats.length) return; if (!chPaintOrig) chPaintOrig = new Map(mats.map(m => [m, m.color.clone()]));
  for (const m of mats) { if (!chPaintOrig.has(m)) chPaintOrig.set(m, m.color.clone()); const i = chHas('paint') ? CHS.sel.paint : 0; if (i === 0) m.color.copy(chPaintOrig.get(m)); else m.color.setHex(PAINTS[i].hex).convertSRGBToLinear(); }
}
const TRAILS = ['Off', 'Sparkles', 'Smoke'];
const TR2 = { pts: null, n: 90, i: 0, tex: null };
function chTrailInit() {
  if (TR2.pts) return;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.4, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  TR2.tex = new THREE.CanvasTexture(c); TR2.life = new Float32Array(TR2.n); TR2.vel = Array.from({ length: TR2.n }, () => new V3());
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TR2.n * 3), 3)); geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TR2.n * 3), 3));
  TR2.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: .5, map: TR2.tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  TR2.pts.frustumCulled = false; scene.add(TR2.pts);
}
function chTrailTick(dt, boosting) {
  chTrailInit(); const P = TR2.pts.geometry.attributes.position, C = TR2.pts.geometry.attributes.color, mode = chHas('trail') ? CHS.sel.trail : 0, nit = CH.nitroOn > 0;
  const emitting = (nit || (boosting && mode)) && Math.abs(cart.v) > 3 && !DRV.boat;
  if (emitting) for (let k = 0; k < (nit ? 3 : 2); k++) {
    const i = TR2.i = (TR2.i + 1) % TR2.n; const p = new V3((Math.random() - .5) * .8, .35 + Math.random() * .3, -1.7); cart.group.localToWorld(p);
    P.setXYZ(i, p.x, p.y, p.z); TR2.life[i] = 1; TR2.vel[i].set((Math.random() - .5) * 1.6, .6 + Math.random() * 1.4, (Math.random() - .5) * 1.6).addScaledVector(cartFwd(), -cart.v * .15);
    const smoke = !nit && mode === 2; TR2.smoke = smoke;
    if (nit) C.setXYZ(i, 1, .55 + Math.random() * .3, .1); else if (smoke) C.setXYZ(i, .42, .42, .44); else { const c = new THREE.Color().setHSL(Math.random(), 1, .6); C.setXYZ(i, c.r, c.g, c.b); }
  }
  for (let i = 0; i < TR2.n; i++) {
    if (TR2.life[i] <= 0) { P.setXYZ(i, 0, -999, 0); continue; } TR2.life[i] -= dt * (TR2.smoke && !nit ? .7 : 1.6);
    P.setXYZ(i, P.getX(i) + TR2.vel[i].x * dt, P.getY(i) + TR2.vel[i].y * dt, P.getZ(i) + TR2.vel[i].z * dt);
    const l = Math.max(0, TR2.life[i]); C.setXYZ(i, C.getX(i) * (.97), C.getY(i) * (.97), C.getZ(i) * (.97)); void l;
  }
  TR2.pts.material.blending = TR2.smoke && !nit ? THREE.NormalBlending : THREE.AdditiveBlending; TR2.pts.material.size = TR2.smoke && !nit ? 1.4 : .55;
  P.needsUpdate = true; C.needsUpdate = true;
}
function chNitro() {
  if (!chHas('nitro') || G.state !== 'drive' || DRV.boat || CH.hold || DRV.eject) return;
  if (CH.nitro < .25) { showMsg('Nitro charging...', '', .9); return; } CH.nitroOn = Math.min(CH.nitro, 1) * 2.6; CH.nitro = 0; tone(180, .5, 'sawtooth', .12, 500); noise(.5, .25, 3000);
}
function chNitroTick(dt) {
  if (CH.nitroOn > 0) { CH.nitroOn -= dt; if (!DRV.eject) { const k = clamp(CH.nitroOn / .4, 0, 1) * .6 + .4; cart.v += (cart.v >= 0 ? 1 : -1) * 15 * dt * k; camShake = Math.max(camShake, .25); } }
  else CH.nitro = Math.min(1, CH.nitro + dt / 11);
  const b = chEl('chBtnNitro'); b.querySelector('.fill').style.width = (CH.nitroOn > 0 ? CH.nitroOn / 2.6 : CH.nitro) * 100 + '%'; b.classList.toggle('on', CH.nitroOn > 0); b.style.opacity = CH.nitro < .25 && CH.nitroOn <= 0 ? .6 : 1;
}

/* ---------------- Challenge detection (polled once per frame) ---------------- */
function chWatch(dt) {
  const mph = Math.abs(cart.v) * 2.045; CHS.best.mph = Math.max(CHS.best.mph, Math.round(mph));
  if (DRV.boat && !CH.prevBoat) chComplete('splash'); CH.prevBoat = DRV.boat;
  if (DRV.air >= 3) chComplete('bigair'); if (DRV.air > CHS.best.air) CHS.best.air = DRV.air;
  if (mph >= 100) chComplete('tonup');
  if (DRV.jumps > CH.prevJumps) { CH.jumpTimes.push(CH.clock); } CH.prevJumps = DRV.jumps;
  CH.jumpTimes = CH.jumpTimes.filter(t => CH.clock - t <= 20); if (CH.jumpTimes.length >= 3) chComplete('stunt');
  const ej = !!DRV.eject; if (ej && !CH.prevEject) chEjectStart(); if (!ej && CH.prevEject && G.state === 'drive') { chComplete('survivor'); chEjectEnd(); } CH.prevEject = ej;
}
// catching a fish: wrap the existing handler rather than editing it
{ const baseCaught = caught; caught = function (fish) { baseCaught(fish); if (fish && !fish.junk) chComplete('fish'); }; }

/* ---------------- Crash replay ---------------- */
const REC = { buf: [], acc: 0, ejStart: -1 };
function chRecord(dt) {
  REC.acc += dt; if (REC.acc < 1 / 30) return; REC.acc = 0;
  const pax = paxFig(), u = pax.userData, wp = new V3(), wq = new THREE.Quaternion(); pax.getWorldPosition(wp); pax.getWorldQuaternion(wq);
  const r3 = o => [o.rotation.x, o.rotation.y, o.rotation.z], j = [r3(u.spine), r3(u.head), r3(u.arms[0].sh), r3(u.arms[0].elbow), r3(u.arms[1].sh), r3(u.arms[1].elbow), r3(u.legs[0].hip), [u.legs[0].knee.rotation.x, 0, 0], r3(u.legs[1].hip), [u.legs[1].knee.rotation.x, 0, 0]];
  REC.buf.push({ t: CH.clock, c: [cart.pos.x, cart.pos.y, cart.pos.z, cart.h, DRV.pitch, DRV.roll], k: [cam.pos.x, cam.pos.y, cam.pos.z, cam.yaw, cam.pitch, cam.roll], p: [wp.x, wp.y, wp.z, wq.x, wq.y, wq.z, wq.w, u.pelvis.position.y], j });
  if (REC.buf.length > 330) { REC.buf.shift(); if (REC.ejStart > 0) REC.ejStart--; }
}
function chEjectStart() { REC.ejT = CH.clock; }
function chEjectEnd() { const t0 = REC.ejT; CH.replayData = REC.buf.filter(s => s.t >= t0 - 1.2 && s.t <= t0 + 3.8); REC.ejT = null; chRefreshQuick(); } // a second before the crash to a few seconds after the throw
function chReplayStart() {
  if (!chHas('replay') || !CH.replayData || !CH.replayData.length || CH.hold || G.state !== 'drive' || DRV.eject) return;
  CH.hold = 'replay'; CH.rp = { i: 0, saved: { pos: cart.pos.clone(), h: cart.h, v: cart.v, cam: { x: cam.pos.x, y: cam.pos.y, z: cam.pos.z, yaw: cam.yaw, pitch: cam.pitch, roll: cam.roll }, pitch: DRV.pitch, roll: DRV.roll }, pax: paxFig() };
  scene.add(CH.rp.pax); CH.rp.pax.userData.cur = CH.rp.pax.userData.cur || {}; showMsg('⏪ CRASH REPLAY', 'Slow motion · any key or tap to skip', 2); if (typeof tone === 'function') tone(300, .4, 'sine', .1, -150);
}
function chReplayStep(dt) {
  const R = CH.rp; R.i += dt * 30 * .6; const a = Math.floor(R.i), S = CH.replayData;
  if (a >= S.length - 1) { chReplayEnd(); return; }
  const f = R.i - a, A = S[a], B = S[a + 1], L = (x, y) => x + (y - x) * f;
  cart.pos.set(L(A.c[0], B.c[0]), L(A.c[1], B.c[1]), L(A.c[2], B.c[2])); cart.h = A.c[3]; cart.group.position.copy(cart.pos); cart.group.rotation.set(A.c[4], A.c[3], A.c[5]);
  cam.pos.set(L(A.k[0], B.k[0]), L(A.k[1], B.k[1]), L(A.k[2], B.k[2])); cam.yaw = A.k[3]; cam.pitch = A.k[4]; cam.roll = A.k[5];
  const fig = R.pax, u = fig.userData, q = new THREE.Quaternion(A.p[3], A.p[4], A.p[5], A.p[6]).slerp(new THREE.Quaternion(B.p[3], B.p[4], B.p[5], B.p[6]), f);
  fig.position.set(L(A.p[0], B.p[0]), L(A.p[1], B.p[1]), L(A.p[2], B.p[2])); fig.quaternion.copy(q);
  const J = (o, k) => o.rotation.set(L(A.j[k][0], B.j[k][0]), L(A.j[k][1], B.j[k][1]), L(A.j[k][2], B.j[k][2]));
  u.pelvis.position.y = L(A.p[7], B.p[7]); u.pelvis.rotation.set(0, 0, 0); J(u.spine, 0); J(u.head, 1); J(u.arms[0].sh, 2); J(u.arms[0].elbow, 3); J(u.arms[1].sh, 4); J(u.arms[1].elbow, 5); J(u.legs[0].hip, 6); u.legs[0].knee.rotation.x = L(A.j[7][0], B.j[7][0]); J(u.legs[1].hip, 8); u.legs[1].knee.rotation.x = L(A.j[9][0], B.j[9][0]);
}
function chReplayEnd() {
  const R = CH.rp, s = R.saved; CH.hold = null; CH.rp = null;
  DRV.eject = { bodies: [{ fig: R.pax }], pl: { p: cart.pos }, crashPos: s.pos.clone(), crashH: s.h }; ejectRestore(false); // puts her back in her seat
  cart.pos.copy(s.pos); cart.h = s.h; cart.v = s.v; DRV.pitch = s.pitch; DRV.roll = s.roll; cart.group.position.copy(cart.pos); cart.group.rotation.set(s.pitch, s.h, s.roll); Object.assign(cam, { pos: cam.pos.set(s.cam.x, s.cam.y, s.cam.z), yaw: s.cam.yaw, pitch: s.cam.pitch, roll: s.cam.roll });
  DRV.ejectCd = 0; showMsg('', '', .1);
}
addEventListener('keydown', e => { if (CH.hold === 'replay' && !e.repeat) { e.preventDefault(); e.stopPropagation(); chReplayEnd(); } }, true);
addEventListener('pointerdown', e => { if (CH.hold === 'replay') chReplayEnd(); }, true);


/* ---------------- Shared leaderboard (artifact db) with a local fallback ---------------- */
/* One document per player in collection "laps": { name, park: { ms, at }, coast: { ms, at } }. Everyone reads all of them (one onSnapshot),
   and a player writes only their own document, and only when a lap beats their stored best for that course. When the db capability is not
   there (a saved file, signed out, not granted) everything below is skipped and the localStorage board is used exactly as before. */
const SB = { db: null, uid: null, docs: {}, status: 'local', loaded: false, timer: 0, unsub: null, chain: Promise.resolve(), note: '', noteT: 0, writes: 0 };
async function chSharedInit() { // once, at load; never writes
  try {
    if (!window.claude || typeof window.claude.use !== 'function') return;
    const db = await window.claude.use('db'); if (!db) return;
    let uid = null; try { const user = await window.claude.use('user'); uid = user ? await user.id() : null; } catch (e) {}
    SB.db = db; SB.uid = uid; SB.status = 'loading';
    SB.timer = setTimeout(() => { if (SB.status === 'loading') { SB.status = 'offline'; chLbRefresh(); } }, 10000);
    SB.unsub = db.collection('laps').onSnapshot(snap => {
      const next = {}; for (const d of snap.docs) { const v = d.data(); if (v) next[d.id] = v; }
      SB.docs = next; if (!snap.metadata || !snap.metadata.fromCache) { SB.loaded = true; SB.status = 'live'; clearTimeout(SB.timer); } else if (SB.status === 'loading') SB.status = 'cached';
      chLbRefresh();
    }, () => { SB.status = 'offline'; clearTimeout(SB.timer); chLbRefresh(); });
  } catch (e) { SB.db = null; SB.status = 'local'; }
}
function chSharedEntries(course) { // everyone's best for a course, fastest first (names are untrusted: only ever shown with textContent)
  const out = []; for (const id in SB.docs) { const d = SB.docs[id], c = d && d[course]; if (c && typeof c.ms === 'number' && isFinite(c.ms) && c.ms > 0) out.push({ id, name: typeof d.name === 'string' ? d.name.slice(0, 12) : '', t: c.ms / 1000, at: c.at, me: id === SB.uid }); }
  return out.sort((a, b) => a.t - b.t);
}
function chShNote(text) { SB.note = text; SB.noteT = performance.now(); document.querySelectorAll('[data-shnote]').forEach(e => { e.textContent = text; }); }
// the player's lap: written only if it beats their stored best for this course, one write at a time
function chSharedSubmit(course, ms, name) {
  if (!SB.db || !SB.uid) return Promise.resolve('local');
  SB.chain = SB.chain.then(async () => {
    const ref = SB.db.collection('laps').doc(SB.uid); let cur = SB.docs[SB.uid];
    if (!SB.loaded) { try { const sn = await ref.get(); cur = sn.exists ? sn.data() : undefined; } catch (e) {} }
    const prev = cur && cur[course] && cur[course].ms;
    if (prev != null && ms >= prev) { chShNote('Your shared best is still ' + chFmt(prev / 1000)); return 'kept'; }
    const body = { name }; for (const k of ['park', 'coast']) if (cur && cur[k]) body[k] = { ms: cur[k].ms, at: cur[k].at }; body[course] = { ms, at: Date.now() };
    SB.writes++; await ref.set(body); chShNote('Saved to the shared board'); return 'saved';
  }).catch(() => { chShNote("Couldn't save to the shared board. Your best is kept on this device."); return 'failed'; });
  return SB.chain;
}
function chSharedRename(name) { // changing your name updates your own document, if you have one
  if (!SB.db || !SB.uid) return;
  SB.chain = SB.chain.then(async () => { const cur = SB.docs[SB.uid]; if (!cur || cur.name === name) return; SB.writes++; await SB.db.collection('laps').doc(SB.uid).update({ name }); chShNote('Name updated on the shared board'); }).catch(() => chShNote("Couldn't save to the shared board."));
}
chSharedInit();

/* ---------------- Time trial ---------------- */
const TRACKS = {
  fairway: { course: 'park', name: 'Fairway Loop', desc: 'Out along the fairway, round the far side and back to the tee.', gates: [[0, 110], [6, 215], [52, 320], [105, 425], [120, 470], [68, 400], [20, 300], [-28, 170]], start: [0, 10] },
  beach: { course: 'coast', name: 'Beach Run', desc: 'Cut across to the surf line, run the beach to the far turn and come home the same way.', gates: [[42, 54], [120, 132], [174, 192], [150, 300], [162, 246], [100, 112], [48, 60]], start: [0, 10] },
};
const TT = { run: null, gates: [], group: null, ghost: null, ghostTrace: null };
const chFmt = t => { const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`; };
function chBoard(track) { return (CHS.tt[track] = CHS.tt[track] || []); }
function ttBuild(track) {
  ttClear(); const tr = TRACKS[track]; TT.group = new THREE.Group(); scene.add(TT.group); TT.gates = [];
  const pts = [...tr.gates, tr.start]; // the last gate is the finish, back at the tee
  pts.forEach(([x, z], i) => {
    const y = heightAt(x, z), nx = pts[(i + 1) % pts.length], dir = i === pts.length - 1 ? new V3(tr.gates[0][0] - x, 0, tr.gates[0][1] - z) : new V3(nx[0] - x, 0, nx[1] - z);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(5.2, .42, 10, 40), new THREE.MeshBasicMaterial({ color: 0x46e0ff, transparent: true, opacity: .9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, 70, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x46e0ff, transparent: true, opacity: .22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const g = new THREE.Group(); ring.position.y = 4.4; beam.position.y = 35; g.add(ring, beam); g.position.set(x, y, z); ring.rotation.y = Math.atan2(dir.x, dir.z); // the ring faces along the route
    g.visible = i !== pts.length - 1; // the finish ring (at the tee) appears once the last gate is behind you
    TT.group.add(g); TT.gates.push({ x, z, y, g, ring, beam, finish: i === pts.length - 1 });
  });
}
function ttClear() { if (TT.group) { scene.remove(TT.group); TT.group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); TT.group = null; } TT.gates = []; if (TT.ghost) TT.ghost.visible = false; }
function ttGhostMake() {
  if (TT.ghost) return; const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0x9be7ff, transparent: true, opacity: .38, depthWrite: false });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.2, .7, 2.6), m); body.position.y = .65; g.add(body); const roof = new THREE.Mesh(new THREE.BoxGeometry(1.3, .08, 1.6), m); roof.position.set(0, 2.1, -.1); g.add(roof);
  for (const [x, z] of [[-.6, .8], [.6, .8], [-.6, -.8], [.6, -.8]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.3, .3, .2, 12), m); w.rotation.z = Math.PI / 2; w.position.set(x, .3, z); g.add(w); }
  g.visible = false; g.rotation.order = 'YXZ'; scene.add(g); TT.ghost = g;
}
function ttStart(track) {
  if (G.state !== 'drive') { showMsg('Start Free Drive first', 'Choose Free Drive on the title screen', 2); return; }
  chPanelClose(); chFinishClose(); if (DRV.eject) return;
  ttBuild(track); const tr = TRACKS[track], a = tr.gates[0];
  endFishing(); DRV.boat = false; cart.pos.set(tr.start[0], heightAt(tr.start[0], tr.start[1]), tr.start[1]); cart.h = Math.atan2(a[0] - tr.start[0], a[1] - tr.start[1]); cart.v = 0; cart.vy = 0; DRV.air = 0;
  cart.group.position.copy(cart.pos); cam.pos.copy(cart.pos).addScaledVector(new V3(-Math.sin(cart.h), 0, -Math.cos(cart.h)), 7.5); cam.pos.y += 3.2; cam.yaw = cart.h + Math.PI; cam.pitch = -.15; cam.roll = 0;
  const best = chBoard(track)[0];
  TT.run = { track, next: 0, t: 0, count: 3.2, splits: [], last: null, trace: [], tAcc: 0, best, bestSplits: best && best.splits, delta: null, deltaT: 0 };
  TT.ghostTrace = CHS.ghost[track] || null; if (TT.ghostTrace) { ttGhostMake(); }
  chEl('chTT').classList.add('on'); showMsg(TRACKS[track].name, 'Drive through every glowing ring, then back to the tee', 2.6);
}
function ttStop() { TT.run = null; ttClear(); chEl('chTT').classList.remove('on'); chEl('chCount').style.display = 'none'; }
function ttGate(i) { const t = TT.run, g = TT.gates[i]; if (g) { g.g.visible = false; } t.last = { x: g ? g.x : 0, z: g ? g.z : 0, h: cart.h }; }
function ttResetToGate() { // thrown out of the cart: back to the last gate (or the start)
  const t = TT.run, tr = TRACKS[t.track], from = t.last ? [t.last.x, t.last.z] : tr.start, to = TT.gates[t.next] || { x: tr.start[0], z: tr.start[1] };
  const x = from[0] + (to.x - from[0]) * .04, z = from[1] + (to.z - from[1]) * .04;
  cart.pos.set(x, heightAt(x, z), z); cart.h = Math.atan2(to.x - x, to.z - z); cart.v = 0; cart.vy = 0; DRV.air = 0; DRV.pitch = DRV.roll = 0; cart.group.position.copy(cart.pos);
  cam.pos.copy(cart.pos).addScaledVector(new V3(-Math.sin(cart.h), 0, -Math.cos(cart.h)), 7.5); cam.pos.y += 3.2; cam.yaw = cart.h + Math.PI; cam.pitch = -.15; cam.roll = 0;
  showMsg('Back to the last gate', 'Keep it on the road next time', 1.6);
}
function ttTick(dt, ej) { // ej: thrown out of the cart: the clock keeps running, but nothing else
  const t = TT.run; if (!t) return; const el = chEl('chTT');
  if (t.count > 0) { // 3, 2, 1, GO: the cart is held on the line
    t.count -= dt; cart.v = 0; const c = chEl('chCount'), n = Math.ceil(t.count);
    if (t.count > 0) { if (c.textContent !== String(n)) { c.textContent = String(n); tone(660, .12, 'square', .1); } c.style.display = 'block'; }
    else { c.textContent = 'GO!'; c.style.display = 'block'; tone(990, .35, 'square', .12); setTimeout(() => { c.style.display = 'none'; }, 700); }
  } else {
    t.t += dt; t.tAcc += dt; if (t.tAcc >= .25) { t.tAcc = 0; t.trace.push([+cart.pos.x.toFixed(1), +cart.pos.y.toFixed(1), +cart.pos.z.toFixed(1), +cart.h.toFixed(2)]); }
    const g = TT.gates[t.next];
    if (ej) { el.querySelector('.tm').textContent = chFmt(t.t); return; }
    if (g && Math.hypot(cart.pos.x - g.x, cart.pos.z - g.z) < 9 && Math.abs(cart.pos.y - g.y) < 10) {
      t.splits.push(t.t); const bs = t.bestSplits && t.bestSplits[t.next]; t.delta = bs != null ? t.t - bs : null; t.deltaT = 2.5; ttGate(t.next); tone(880, .1, 'triangle', .16); tone(1320, .15, 'triangle', .14, 0, .08);
      t.next++; if (t.next >= TT.gates.length) { ttFinish(); return; }
    }
    el.querySelector('.tm').textContent = chFmt(t.t);
  }
  // gate styling: the next ring pulses, the rest are dim
  const now = performance.now() / 1000; if (t.next === TT.gates.length - 1) TT.gates[t.next].g.visible = true;
  TT.gates.forEach((g, i) => { if (!g.g.visible) return; const nxt = i === t.next, pulse = .7 + .3 * Math.sin(now * 5); g.ring.material.opacity = nxt ? .95 * pulse + .05 : .32; g.beam.visible = nxt || g.finish && t.next > TT.gates.length - 3; g.ring.material.color.setHex(nxt ? (g.finish ? 0xffd24a : 0x7dffb0) : 0x46e0ff); g.beam.material.color.copy(g.ring.material.color); });
  const g = TT.gates[t.next]; if (g) {
    const dx = g.x - cart.pos.x, dz = g.z - cart.pos.z, rel = wrap(Math.atan2(dx, dz) - cart.h); el.querySelector('.arr').style.transform = `rotate(${-rel * 57.3}deg)`; el.querySelector('.gt').textContent = (g.finish ? 'FINISH ' : `GATE ${t.next + 1}/${TT.gates.length - 1} `) + Math.round(Math.hypot(dx, dz)) + ' yd';
  }
  const sp = el.querySelector('.sp'); if (t.deltaT > 0) { t.deltaT -= dt; sp.textContent = t.delta == null ? 'split' : (t.delta <= 0 ? '' : '+') + t.delta.toFixed(1); sp.className = 'sp ' + (t.delta == null ? '' : t.delta <= 0 ? 'good' : 'bad'); } else sp.textContent = '';
  // the ghost: best run replayed, translucent
  if (TT.ghost && TT.ghostTrace && t.count <= 0) { const tr = TT.ghostTrace, k = t.t / .25, a = Math.floor(k); if (a >= tr.length - 1) TT.ghost.visible = false; else { const A = tr[a], B = tr[a + 1], f = k - a; TT.ghost.visible = true; TT.ghost.position.set(A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f, A[2] + (B[2] - A[2]) * f); TT.ghost.rotation.y = A[3] + wrap(B[3] - A[3]) * f; } }
}
function ttFinish() {
  const t = TT.run, track = t.track, total = t.t, board = chBoard(track); tone(1046, .3, 'triangle', .2); chFanfare();
  const rank = board.filter(e => e.t < total).length, qualifies = rank < 10 || (!!SB.db && !CHS.name), prevBest = board[0] && board[0].t, newBest = !board.length || total < prevBest;
  ttStop(); if (G.state === 'drive') chComplete('lap');
  const entry = { t: total, name: CHS.name || '', date: new Date().toISOString().slice(0, 10), splits: t.splits };
  t.trace.push([cart.pos.x, cart.pos.y, cart.pos.z, cart.h]);
  chFinishOpen(track, entry, rank, qualifies, newBest, newBest ? t.trace : null);
}
function chFinishOpen(track, entry, rank, qualifies, newBest, trace) {
  const el = chEl('chFinish'), tr = TRACKS[track], board = chBoard(track); CH.hold = 'ui';
  const prev = board[0]; el.innerHTML = `<div class="chBox"><h2>${tr.name} <span style="font-size:13px;opacity:.7">finished</span></h2><div class="big">${chFmt(entry.t)}</div>
  <div style="text-align:center;font-size:14px;opacity:.85">${newBest ? '🏅 New personal best!' : prev ? `Best ${chFmt(prev.t)} · ${entry.t - prev.t >= 0 ? '+' : ''}${(entry.t - prev.t).toFixed(1)}` : ''} ${rank < 10 ? `· #${rank + 1} on your board` : '· not in your top 10'}</div>
  ${qualifies ? `<div class="chBtns" style="justify-content:center;margin-top:10px"><label for="chName">Your name</label><input id="chName" type="text" maxlength="12" minlength="3" autocomplete="off" placeholder="3-12 letters" value="${(CHS.name || '').replace(/"/g, '')}"><button class="pri" id="chSaveBtn" type="button">Save time</button></div><div id="chNameErr" style="text-align:center;color:#ff9a9a;font-size:13px;min-height:18px"></div>` : ''}
  <div data-shnote="1" style="text-align:center;font-size:12.5px;opacity:.85;min-height:16px"></div>
  <h3>Splits</h3><div style="font-size:13px;opacity:.85">${entry.splits.map((s, i) => `G${i + 1} ${chFmt(s)}`).join(' · ')}</div>
  <h3>Top 10</h3><div id="chLb"></div><div class="chBtns" style="justify-content:center;margin-top:12px"><button id="chRetry" type="button">Retry</button><button class="pri" id="chDone" type="button">Keep driving</button></div></div>`;
  el.classList.add('open'); chLbRender(chEl('chLb'), track, qualifies && rank < 10 ? entry : null);
  const finish = () => { chFinishClose(); }, save = () => {
    if (qualifies) { const nm = chEl('chName').value.trim(); if (nm.length < 3 || nm.length > 12) { chEl('chNameErr').textContent = 'Please use 3 to 12 characters'; return false; } entry.name = nm.replace(/[<>&"]/g, ''); CHS.name = entry.name; if (rank < 10) { board.push(entry); board.sort((a, b) => a.t - b.t); board.length = Math.min(board.length, 10); } }
    else entry.name = CHS.name || 'Driver';
    chSharedSubmit(tr.course, Math.round(entry.t * 1000), CHS.name || entry.name);
    if (newBest && trace) CHS.ghost[track] = trace.map(p => [+p[0].toFixed(1), +p[1].toFixed(1), +p[2].toFixed(1), +p[3].toFixed(2)]); chSave(); return true;
  };
  chShNote(''); let saved = !qualifies; if (!qualifies) save();
  chEl('chDone').onclick = () => { if (!saved) { if (!save()) return; saved = true; } finish(); };
  chEl('chRetry').onclick = () => { if (!saved) { if (!save()) return; saved = true; } finish(); ttStart(track); };
  if (qualifies) { chEl('chSaveBtn').onclick = () => { if (save()) { saved = true; chLbRender(chEl('chLb'), track, null, entry); chEl('chNameErr').textContent = 'Saved!'; } }; setTimeout(() => { try { chEl('chName').focus(); chEl('chName').select(); } catch (e) {} }, 50); }
}
function chFinishClose() { chEl('chFinish').classList.remove('open'); if (CH.hold === 'ui') CH.hold = null; }
function chLbRender(el, track, pending, mark) {
  el.dataset.lbTrack = track; el.textContent = '';
  const course = TRACKS[track].course, shared = (SB.status === 'live' || SB.status === 'cached') && SB.db;
  let rows;
  if (shared) rows = chSharedEntries(course).map(e => ({ name: e.name, t: e.t, date: e.at ? new Date(e.at).toISOString().slice(0, 10) : '', me: e.me }));
  else rows = chBoard(track).map(e => ({ name: e.name, t: e.t, date: e.date, me: true }));
  if (pending) { rows.push({ ...pending, pending: true, me: true }); rows.sort((x, y) => x.t - y.t); }
  const note = document.createElement('div'); note.style.cssText = 'font-size:12px;opacity:.65;margin:0 0 4px';
  note.textContent = shared ? 'Shared board: everyone who plays this page' : SB.status === 'loading' ? 'Loading the shared board...' : SB.status === 'offline' ? 'Offline: local scores only' : SB.db ? 'Local scores' : 'Local scores on this device';
  const tbl = document.createElement('table'); tbl.className = 'chLb';
  const hr = tbl.insertRow(); for (const h of ['#', 'Name', 'Time', 'Date']) { const th = document.createElement('th'); th.textContent = h; hr.appendChild(th); }
  rows.slice(0, 10).forEach((e, i) => {
    const r = tbl.insertRow(); if (e.pending || e === mark || (shared && e.me)) r.className = 'me';
    [i + 1, (e.name || '—') + (shared && e.me ? ' (you)' : ''), chFmt(e.t), e.date || ''].forEach(v => { r.insertCell().textContent = String(v); });
  });
  if (!rows.length) { const r = tbl.insertRow(), c = r.insertCell(); c.colSpan = 4; c.style.opacity = .6; c.textContent = 'No times yet. Be the first!'; }
  el.append(note, tbl);
}
function chLbRefresh() { document.querySelectorAll('[data-lb-track]').forEach(el => { if (el.isConnected) chLbRender(el, el.dataset.lbTrack); }); }

/* ---------------- The challenges panel ---------------- */
function chRefreshQuick() {
  chEl('chBtnRadio').hidden = !chHas('radio'); chEl('chBtnHorn').hidden = !chHas('horn'); chEl('chBtnNitro').hidden = !chHas('nitro'); chEl('chBtnReplay').hidden = !(chHas('replay') && CH.replayData);
  const r = chEl('chBtnRadio'); r.querySelector('span').textContent = CHS.sel.radio ? STATIONS[CHS.sel.radio - 1].name.split(' ')[0] : 'Radio'; r.classList.toggle('on', !!CHS.sel.radio);
}
function chPanelOpen() {
  if (CH.hold === 'replay') return; CH.panelOpen = true; if (!CH.hold) CH.hold = 'panel'; const el = chEl('chPanel'); chPanelRender(); el.classList.add('open');
}
function chPanelClose() { chEl('chPanel').classList.remove('open'); CH.panelOpen = false; if (CH.hold === 'panel') CH.hold = null; }
function chPanelRender() {
  const el = chEl('chPanel'), n = CHAL.filter(c => chDone(c.id)).length;
  const rows = CHAL.map(c => `<div class="chRow"><div class="ic">${c.icon}</div><div class="tx"><b>${c.name}</b><span>${c.how}</span><span>Unlocks: <b style="display:inline">${c.unlock}</b> · ${c.blurb}</span></div><div class="st ${chDone(c.id) ? 'ok' : ''}">${chDone(c.id) ? 'DONE' : 'LOCKED'}</div></div>`).join('');
  const sel = (arr, cur, attr) => arr.map((a, i) => `<button type="button" class="${i === cur ? 'on' : ''}" data-${attr}="${i}">${a}</button>`).join('');
  const feats = `
    <h3>Your features</h3>
    <div class="chBtns"><label>Radio</label>${chHas('radio') ? sel(['Off', ...STATIONS.map(s => s.name)], CHS.sel.radio, 'radio') : '<span style="opacity:.6">Locked: Make a splash</span>'}</div>
    <div class="chBtns"><label>Horn (H)</label>${chHas('horn') ? sel(HORNS.map(h => h.name), CHS.sel.horn, 'horn') + '<button type="button" data-honk="1">Test</button>' : '<span style="opacity:.6">Locked: Big air</span>'}</div>
    <div class="chBtns"><label>Paint</label>${chHas('paint') ? PAINTS.map((p, i) => `<button type="button" class="chSw ${i === CHS.sel.paint ? 'on' : ''}" data-paint="${i}" title="${p.name}" style="background:#${p.hex.toString(16).padStart(6, '0')}"></button>`).join('') : '<span style="opacity:.6">Locked: Stunt combo</span>'}</div>
    <div class="chBtns"><label>Boost trail</label>${chHas('trail') ? sel(TRAILS, CHS.sel.trail, 'trail') : '<span style="opacity:.6">Locked: Gate runner</span>'}</div>
    <div class="chBtns"><label>Nitro (N)</label><span style="opacity:.8;font-size:13px">${chHas('nitro') ? 'Unlocked. A short extra boost that recharges.' : 'Locked: Ton up'}</span></div>
    <div class="chBtns"><label>Pro rod</label><span style="opacity:.8;font-size:13px">${chHas('rod') ? 'Unlocked. Easier reeling in the boat.' : 'Locked: Gone fishing'}</span></div>
    <div class="chBtns"><label>Replay (Y)</label><span style="opacity:.8;font-size:13px">${chHas('replay') ? (CH.replayData ? 'Your last crash is ready.' : 'Crash at 60+ mph to record one.') : 'Locked: Survivor'}</span> ${chHas('replay') && CH.replayData ? '<button type="button" data-replay="1">Play it</button>' : ''}</div>`;
  const tts = Object.keys(TRACKS).map(k => `<h3>${TRACKS[k].name}</h3><div style="font-size:13px;opacity:.8;margin-bottom:6px">${TRACKS[k].desc}</div><div class="chBtns"><button class="pri" type="button" data-tt="${k}">Start time trial</button>${chBoard(k)[0] ? `<span>Best <b>${chFmt(chBoard(k)[0].t)}</b></span>` : ''}</div><div data-lb="${k}"></div>`).join('');
  el.innerHTML = `<div class="chBox"><h2><span>🏆 Challenges <span style="font-size:13px;opacity:.7">${n}/${CHAL.length}</span></span><button type="button" id="chClose" aria-label="Close">✕</button></h2>${rows}${feats}<h2 style="margin-top:18px">⏱️ Time trials</h2>${tts}<div class="chBtns" style="margin-top:12px"><label for="chPName">Your name</label><input id="chPName" type="text" maxlength="12" minlength="3" autocomplete="off" placeholder="3-12 letters"><button type="button" id="chPNameSave">Save name</button></div><div data-shnote="1" style="font-size:12.5px;opacity:.85;min-height:16px"></div><div style="font-size:12px;opacity:.6;margin-top:12px">Keys: G goals · K radio · H horn · N nitro · Y replay</div></div>`;
  el.querySelectorAll('[data-lb]').forEach(d => chLbRender(d, d.dataset.lb));
  { const inp = chEl('chPName'); inp.value = CHS.name || ''; chEl('chPNameSave').onclick = () => { const nm = inp.value.trim().replace(/[<>&"]/g, ''); if (nm.length < 3 || nm.length > 12) { chShNote('Please use 3 to 12 characters'); return; } if (nm !== CHS.name) { CHS.name = nm; chSave(); chSharedRename(nm); chShNote(SB.db ? 'Saving your name...' : 'Name saved on this device'); } }; if (SB.note) chShNote(SB.note); }
  chEl('chClose').onclick = chPanelClose;
  el.querySelectorAll('[data-radio]').forEach(b => b.onclick = () => { CHS.sel.radio = +b.dataset.radio; chSave(); radPlay(!!CHS.sel.radio); chRefreshQuick(); chPanelRender(); });
  el.querySelectorAll('[data-horn]').forEach(b => b.onclick = () => { CHS.sel.horn = +b.dataset.horn; chSave(); audioInit(); HORNS[CHS.sel.horn].play(); chPanelRender(); });
  el.querySelectorAll('[data-honk]').forEach(b => b.onclick = () => { audioInit(); HORNS[CHS.sel.horn].play(); });
  el.querySelectorAll('[data-paint]').forEach(b => b.onclick = () => { CHS.sel.paint = +b.dataset.paint; chSave(); chApplyPaint(); chPanelRender(); });
  el.querySelectorAll('[data-trail]').forEach(b => b.onclick = () => { CHS.sel.trail = +b.dataset.trail; chSave(); chPanelRender(); });
  el.querySelectorAll('[data-tt]').forEach(b => b.onclick = () => ttStart(b.dataset.tt));
  el.querySelectorAll('[data-replay]').forEach(b => b.onclick = () => { chPanelClose(); chReplayStart(); });
}

/* ---------------- Controls ---------------- */
chEl('chBtnGoals').onclick = () => (CH.panelOpen ? chPanelClose() : chPanelOpen());
chEl('chBtnRadio').onclick = chCycleRadio; chEl('chBtnHorn').onclick = chHonk; chEl('chBtnNitro').onclick = chNitro; chEl('chBtnReplay').onclick = chReplayStart;
addEventListener('keydown', e => {
  if (G.state !== 'drive' || e.ctrlKey || e.metaKey || e.altKey) return;
  if (CH.panelOpen && e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); chPanelClose(); return; }
  if (CH.hold === 'ui' || CH.hold === 'replay' || e.repeat) return;
  const k = e.code; let used = true;
  if (k === 'KeyG') (CH.panelOpen ? chPanelClose() : chPanelOpen()); else if (CH.panelOpen) used = false;
  else if (k === 'KeyK') chCycleRadio(); else if (k === 'KeyH') chHonk(); else if (k === 'KeyN') chNitro(); else if (k === 'KeyY') chReplayStart(); else used = false;
  if (used) { e.preventDefault(); e.stopPropagation(); }
}, true);
// the Free Drive menu row gets a Goals button too
{ const row = document.querySelector('#driveHud .dBtns'); if (row && !document.getElementById('dChal')) { const b = document.createElement('button'); b.id = 'dChal'; b.type = 'button'; b.textContent = '🏆 Goals'; b.onclick = () => (CH.panelOpen ? chPanelClose() : chPanelOpen()); row.insertBefore(b, row.lastElementChild); } }

/* ---------------- Per-frame ---------------- */
function chEnterDrive() { chRefreshQuick(); chApplyPaint(); CH.prevJumps = 0; CH.jumpTimes = []; CH.prevBoat = false; CH.prevEject = false; REC.buf.length = 0; REC.ejStart = -1; CH.nitro = 1; CH.nitroOn = 0; if (chHas('radio') && CHS.sel.radio) radPlay(true); }
function chLeaveDrive() { radPlay(false); ttStop(); chPanelClose(); chFinishClose(); CH.hold = null; if (CH.rp) { try { chReplayEnd(); } catch (e) {} } if (TR2.pts) TR2.pts.visible = false; }
function chHoldActive() { return !!CH.hold; }
function chHoldStep(dt) { if (CH.hold === 'replay') chReplayStep(dt); cart.v = cart.v; }
function chTick(dt) {
  CH.clock += dt; chToastTick(dt);
  const inDrive = G.state === 'drive';
  if (!inDrive) { if (CH.wasDrive) chLeaveDrive(); CH.wasDrive = false; return; }
  if (!CH.wasDrive) { CH.wasDrive = true; chEnterDrive(); }
  if (CH.hold) return;
  if (TR2.pts) TR2.pts.visible = true;
  chRecord(dt); chWatch(dt); chNitroTick(dt); chTrailTick(dt, !!(keys.ShiftLeft || keys.ShiftRight) && Math.abs(cart.v) > 5);
  if (TT.run) { ttTick(dt, !!DRV.eject); if (CH.prevEjectTT && !DRV.eject) ttResetToGate(); CH.prevEjectTT = !!DRV.eject; } else CH.prevEjectTT = false;
  if (CHS.best.mph && CH.clock - (CH.lastSave || 0) > 10) { CH.lastSave = CH.clock; chSave(); }
}
