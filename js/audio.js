'use strict';
// Sound effects, Daisy's voice packs and browser speech.

/* ---------------- Audio & voice ---------------- */
let AC = null, master = null, engGain = null, engOsc = null, muted = false, voiceOn = true;
function audioInit() {
  if (AC) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = muted ? 0 : .5; master.connect(AC.destination);
    engOsc = AC.createOscillator(); engOsc.type = 'sawtooth'; engOsc.frequency.value = 60;
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 500;
    engGain = AC.createGain(); engGain.gain.value = 0; engOsc.connect(lp); lp.connect(engGain); engGain.connect(master); engOsc.start();
  } catch (e) { AC = null; }
}
function tone(freq, dur, type = 'sine', vol = .25, slide = 0, delay = 0) {
  if (!AC) return; const t0 = AC.currentTime + delay; const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0); if (slide) o.frequency.linearRampToValueAtTime(Math.max(20, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(.001, t0 + dur); o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + .02);
}
function noise(dur, vol, freq) {
  if (!AC) return; const n = AC.sampleRate * dur, buf = AC.createBuffer(1, n, AC.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = AC.createBufferSource(); s.buffer = buf; const f = AC.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; const g = AC.createGain(); g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master); s.start();
}
const sfx = {
  thwack: () => { noise(.07, .7, 4000); tone(950, .05, 'square', .15); },
  putt: () => tone(700, .05, 'triangle', .25),
  splash: () => noise(.7, .6, 900),
  thud: () => noise(.15, .5, 300),
  horn: () => { tone(415, .28, 'square', .12); tone(523, .28, 'square', .12); },
  splat: () => { noise(.35, .9, 500); tone(140, .45, 'sawtooth', .35, -90); },
  cheer: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .18, 'triangle', .22, 0, i * .09)),
  cup: () => { tone(1300, .08, 'sine', .3); tone(900, .12, 'sine', .25, 0, .08); },
  bonk: () => { noise(.2, .8, 250); tone(90, .3, 'square', .25, -40); },
  meter: () => tone(1200, .04, 'sine', .12),
};
let voice = null, voices = [];
/* Daisy's recorded voices: one script per voice holds every line as an MP3 clip, keyed by voiceKey(spoken text). */
let daisyVoice = 'heart'; try { daisyVoice = localStorage.getItem('ccg-daisy-voice') || 'heart'; } catch (e) {}
function voiceKey(t) { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
const voicePacks = {};
function loadVoicePack(id, done) {
  if (id === 'browser') { if (done) done(); return; }
  if (window.DAISY_CLIPS && window.DAISY_CLIPS[id]) { if (done) done(); return; }
  const p = voicePacks[id] || (voicePacks[id] = { cbs: [], el: null });
  if (done) p.cbs.push(done);
  if (p.el) return;
  p.el = document.createElement('script'); p.el.src = `voices/voice-${id}.js`;
  p.el.onload = () => { p.cbs.splice(0).forEach(cb => cb()); };
  p.el.onerror = () => { p.el = null; p.cbs.splice(0).forEach(cb => cb()); }; // falls back to the browser voice
  document.head.appendChild(p.el);
}
let clipAudio = null;
function stopClip() { if (clipAudio) { clipAudio.pause(); clipAudio = null; } }
// iPhone/iPad only let an <audio> element play from code once that element has been started by a tap, so Daisy and Paul share one element: unlocked on the first touch, then reused for every clip.
let voiceEl = null;
function unlockVoiceAudio() {
  if (voiceEl) return; voiceEl = new Audio();
  voiceEl.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; // silent 0-sample wav
  const p = voiceEl.play(); if (p && p.then) p.then(() => voiceEl.pause()).catch(() => {});
}
['pointerdown', 'touchend', 'keydown'].forEach(ev => addEventListener(ev, unlockVoiceAudio, { once: true, passive: true }));
/* Interruptions (phone call, Siri, alarm, tab switch, lock screen): iOS/Safari move the AudioContext to 'interrupted' or 'suspended' and do not bring it back by themselves.
   Hidden: pause the voice clip and suspend the context so nothing plays in the background. Visible/pageshow/focus: resume it and re-arm the shared voice <audio> element.
   A context that is still not 'running' at the next tap is resumed inside that gesture, which is the only place iOS allows it.
   Native iOS wrapper (not in this repo): set the AVAudioSession category to .ambient so the silent switch is respected and other apps' audio is not cut off. */
const SILENT_WAV = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
function audioIsLive() { return !!AC && AC.state === 'running'; }
function audioRearmVoice() { // the shared element can be left errored or paused by an interruption: touch it again (silently) unless a clip is playing
  if (!voiceEl || (clipAudio && !clipAudio.paused && !clipAudio.ended)) return;
  if (voiceEl.error || voiceEl.paused) { voiceEl.src = SILENT_WAV; const p = voiceEl.play(); if (p && p.then) p.then(() => { if (!clipAudio) voiceEl.pause(); }).catch(() => {}); }
}
function audioResume() {
  if (AC && AC.state !== 'running') { try { const p = AC.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  audioRearmVoice();
}
function audioPause() {
  stopClip(); if (window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) {}
  if (AC && AC.state === 'running') { try { const p = AC.suspend(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') audioPause(); else audioResume(); });
addEventListener('pageshow', () => { if (document.visibilityState !== 'hidden') audioResume(); });
addEventListener('pagehide', audioPause);
addEventListener('focus', () => { if (document.visibilityState !== 'hidden') audioResume(); });
['pointerdown', 'touchend', 'keydown'].forEach(ev => addEventListener(ev, () => { if (AC && AC.state !== 'running') audioResume(); else if (voiceEl && voiceEl.error) audioRearmVoice(); }, { passive: true, capture: true }));
function playClip(src) { stopClip(); if (!voiceEl) voiceEl = new Audio(); clipAudio = voiceEl; voiceEl.src = src; voiceEl.volume = .95; voiceEl.play().catch(() => {}); }
function setDaisyVoice(id, test) {
  if (id !== daisyVoice && window.DAISY_CLIPS && window.DAISY_CLIPS[daisyVoice]) { delete window.DAISY_CLIPS[daisyVoice]; voicePacks[daisyVoice] = null; } // free the pack we are leaving (a few MB); it reloads if picked again
  daisyVoice = id; try { localStorage.setItem('ccg-daisy-voice', id); } catch (e) {}
  document.querySelectorAll('.vbtn').forEach(b => { b.classList.toggle('on', b.dataset.v === id); b.setAttribute('aria-checked', b.dataset.v === id); });
  const row = document.getElementById('browserVoiceRow'); if (row) row.hidden = id !== 'browser';
  loadVoicePack(id, test ? () => { voiceOn = true; speak(pick(LINES.good)); } : null);
}
// Rank the browser's voices: neural "Natural" voices (Edge), Google and Apple premium/enhanced voices first
function voiceScore(v) {
  const n = v.name; if (!/^en/i.test(v.lang)) return -1; let sc = 0;
  if (/natural|neural/i.test(n)) sc += 100; if (/premium/i.test(n)) sc += 70; if (/enhanced/i.test(n)) sc += 50; if (/siri/i.test(n)) sc += 45;
  if (/google/i.test(n)) sc += 55; if (/online/i.test(n)) sc += 30;
  if (/aria|jenny|ava|emma|michelle|sonia|libby|samantha|allison|susan|zira|female|serena|kate|moira|karen|victoria|tessa|joanna|salli|nicky|zoe/i.test(n)) sc += 20;
  if (/\b(guy|davis|tony|ryan|daniel|alex|fred|david|mark|james|thomas|christopher|eric|roger|steffan|male)\b/i.test(n) && !/female/i.test(n)) sc -= 40;
  if (/en[-_]US/i.test(v.lang)) sc += 8;
  if (/whisper|bells|bubbles|bad news|good news|boing|cellos|zarvox|trinoids|albert|jester|organ|superstar|wobble|hysterical|deranged|bahh|junior|ralph|kathy|princess|grandma|grandpa|rocko|shelley|flo|eddy|reed|sandy/i.test(n)) sc -= 300;
  return sc;
}
function pickVoice() {
  if (!window.speechSynthesis) return;
  voices = speechSynthesis.getVoices().filter(v => voiceScore(v) > -100).sort((a, b) => voiceScore(b) - voiceScore(a));
  let saved = null; try { saved = localStorage.getItem('ccg-voice'); } catch (e) {}
  voice = voices.find(v => v.name === saved) || voices[0] || null;
  const sel = $('voiceSel'); if (!sel) return; sel.textContent = '';
  if (!voices.length) { const o = document.createElement('option'); o.textContent = 'No voices available'; sel.appendChild(o); sel.disabled = true; return; }
  sel.disabled = false;
  voices.forEach(v => { const o = document.createElement('option'); o.value = v.name; o.textContent = v.name.replace(/^Microsoft /, '').replace(/ - English.*$/, '') + (voiceScore(v) >= 100 ? ' ★' : ''); if (voice && v.name === voice.name) o.selected = true; sel.appendChild(o); });
}
if (window.speechSynthesis) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; setTimeout(pickVoice, 800); }
// Speak sentence by sentence with a mood: chirpy for praise, clipped and fast when she's angry
let daisyHold = null;
function speak(text, mood = 'happy', force = false) {
  if (!voiceOn || muted) return;
  let clean = text.replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').replace(/\.\.\./g, ', ').replace(/\b([A-Z]{2,})\b/g, w => w === 'I' ? w : w.toLowerCase()).replace(/\s+/g, ' ').trim();
  if (!clean) return;
  const pack = daisyVoice !== 'browser' && window.DAISY_CLIPS && window.DAISY_CLIPS[daisyVoice], clip = pack && pack[voiceKey(clean)];
  const vp = voicePacks[daisyVoice];
  if (!clip && !force && daisyVoice !== 'browser' && !pack && vp && vp.el) { // her voice pack is still downloading: hold the line for up to 2 s instead of dropping to the browser voice
    const h = daisyHold = { text, mood }; loadVoicePack(daisyVoice, () => { if (daisyHold === h) { daisyHold = null; speak(text, mood, true); } });
    setTimeout(() => { if (daisyHold === h) { daisyHold = null; speak(text, mood, true); } }, 2000); return;
  }
  if (clip) { if (window.speechSynthesis) speechSynthesis.cancel(); playClip(clip); return; }
  if (!window.speechSynthesis) return;
  const parts = clean.match(/[^.!?]+[.!?]*/g) || [clean];
  speechSynthesis.cancel();
  parts.forEach((p, i) => {
    const u = new SpeechSynthesisUtterance(p.trim()); if (voice) { u.voice = voice; u.lang = voice.lang; }
    const jit = (Math.random() - .5) * .06;
    if (mood === 'angry') { u.pitch = 1; u.rate = 1.12; u.volume = 1; }
    else { u.pitch = 1; u.rate = .98 + jit; u.volume = .95; }
    speechSynthesis.speak(u);
  });
}
const ROUND_LENS = { quick: 1, front3: 3, full9: 9 }; // round lengths offered on the title screen; G.len holds the choice (saved as ccg-len)
const roundCount = (len = G.len) => ROUND_LENS[len] || 3;
const curHoles = () => G.course === 'secret' ? SECRET_HOLES : G.quick ? [G.course === 'coast' ? QUICK_HOLES.coast : QUICK_HOLES.parkland] : (G.course === 'coast' ? COAST_HOLES : HOLES).slice(0, roundCount()); // the quick round has its own short hole (data.js); the secret island its own (island.js)
