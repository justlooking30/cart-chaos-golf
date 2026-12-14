'use strict';
// Sound effects, Daisy's voice packs and browser speech.

/* ---------------- Audio & voice ---------------- */
// The WebAudio graph, volumes, sound effects (sfx), music and ambience live in synth.js (loaded first). This file keeps Daisy's voices and the interruption handling.
let voiceOn = true;
// Music and Effects volume buttons in Settings (Off / Low / High, remembered in localStorage by setAudioVol)
document.querySelectorAll('.volBtn').forEach(b => { b.onclick = () => { setAudioVol(b.dataset.vol, +b.dataset.lvl); audioInit(); if (b.dataset.vol === 'fx') sfx.tap(); }; });
setAudioVol('music', audioVol.music, false); setAudioVol('fx', audioVol.fx, false);
// a soft tick on every menu button
document.addEventListener('pointerdown', e => { if (AC && !muted && e.target.closest && e.target.closest('.sheet button, .overlay button, #title button, .panel button') && !e.target.closest('.volBtn')) sfx.tap(); }, true);
let voice = null, voices = [];
/* Daisy's recorded voices: one script per voice holds every line as an MP3 clip, keyed by voiceKey(spoken text). */
let daisyVoice = 'heart'; try { const v = localStorage.getItem('ccg-daisy-voice'); if (v && /^[a-z0-9]{1,16}$/.test(v) && v !== 'browser') daisyVoice = v; } catch (e) {} // (the Browser choice is gone from the picker: an old saved one becomes Heart; the device's own voice is only the silent fallback when her recordings cannot load) // (saved value is a file name part: letters and digits only)
function voiceKey(t) { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); }
const voicePacks = {};
function loadVoicePack(id, done) {
  if (typeof id !== 'string' || !/^[a-z0-9]{1,16}$/.test(id)) { if (done) done(); return; } // never build a script URL from anything else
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
  if (test || LOAD.ready) loadVoicePack(id, test ? () => { voiceOn = true; speak(pick(LINES.good)); } : null); // at start-up the pack waits for the models (LOAD.models)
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
  const sel = $('voiceSel'); if (!sel) return; sel.textContent = ''; // (no picker any more; kept if a page has one)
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
  if (!clip && !force && daisyVoice !== 'browser' && !pack && (!vp || vp.el) && !(window.DAISY_CLIPS && window.DAISY_CLIPS[daisyVoice])) { // her voice pack is still downloading: hold the line for up to 2 s instead of dropping to the browser voice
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
/* One course of 18 holes (#201): holes 1-9 are Parkland's data (HOLES), holes 10-18 the coastal data (COAST_HOLES). G.len is the round: 'front9', 'back9' or 'full18' (the title's Round
   chip, saved as ccg-len), 'quick' (the Warm-Up hole), and two legacy lengths kept for old saves and tests: 'front3' (the first three holes) and 'full9' (nine holes of the course G.course names,
   which the clubhouse simulator and old saves set). roundOff() is where the round starts in the 18; courseNow() is the hole's style ('parkland' or 'coast'), which the terrain, flag colours, wind
   seeds and progress keys use: derived from the hole being played, unless the legacy lengths (or 'secret') set G.course by hand. */
const ROUND_LENS = { quick: 1, quickp: 1, front3: 3, coast3: 3, front9: 9, back9: 9, full18: 18, full9: 9 }; // (quick: the first Cliffside hole, quickp: the first Parkland hole, as an older game's online Quick match had them)
const NEW_LENS = { front3: 1, coast3: 1, front9: 1, back9: 1, full18: 1 }; // rounds whose holes (and style) follow from the length alone
const ROUND_NAMES = { quick: 'Quick', front3: '3 holes', coast3: '3 holes (Cliffside)', front9: 'Front 9', back9: 'Back 9', full18: 'Full 18', full9: 'Full 9' };
const TITLE_LENS = { quick: 1, front9: 1, back9: 1, full18: 1 }; // what the title's Round chip offers
const roundCount = (len = G.len) => ROUND_LENS[len] || 9;
const allHoles = () => HOLES.concat(COAST_HOLES);
const roundOff = (len = G.len) => len === 'back9' || len === 'coast3' ? HOLES.length : 0;
const holeNo = (i = G.hole) => G.quick ? 1 : roundOff() + i + 1; // the hole's number in the 18 (a Back 9 starts at hole 10)
const styleOf = abs => abs < HOLES.length ? 'parkland' : 'coast';
function lenFromOld(len, course) { // an old save's length and course -> a round of the one course. Old Cliffside rounds keep their holes: Full 9 becomes Back 9 and Front 3 becomes the hidden coast3
  if (len === 'quick') return course === 'parkland' ? 'quickp' : 'quick';
  if (len === 'full9') return course === 'coast' ? 'back9' : 'front9';
  if (len === 'front3') return course === 'coast' ? 'coast3' : 'front3';
  return ROUND_LENS[len] ? len : 'front9';
}
const QUICK_FIRST = { quick: () => COAST_HOLES[0], quickp: () => HOLES[0] };
const curHoles = () => { const c = G.course; return c === 'secret' ? SECRET_HOLES : G.quick ? [c === 'parkland' ? QUICK_HOLES.parkland : QUICK_HOLES.coast] : QUICK_FIRST[G.len] ? [QUICK_FIRST[G.len]()] : NEW_LENS[G.len] || !(c === 'coast' || c === 'parkland') ? allHoles().slice(roundOff(), roundOff() + roundCount()) : (c === 'coast' ? COAST_HOLES : HOLES).slice(0, roundCount()); }; // the quick round has its own short hole (data.js); the secret island its own (island.js)
