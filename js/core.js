'use strict';
// Small helpers shared by every other file: DOM lookup, maths, random numbers, direction vectors.

const $ = id => document.getElementById(id);
const V3 = THREE.Vector3;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const pick = arr => arr[Math.floor(Math.random() * arr.length)];
function rng(seed) { let a = seed * 9973; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Camera convention: yaw 0 looks toward -z. Forward = (-sin yaw, 0, -cos yaw).
const fwdOf = yaw => new V3(-Math.sin(yaw), 0, -Math.cos(yaw));
const rightOf = yaw => new V3(Math.cos(yaw), 0, -Math.sin(yaw));
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const d2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// Reduce motion: Settings > Reduce motion (Auto / On / Off, saved as ccg-motion). Auto follows the OS (prefers-reduced-motion); On or Off overrides it. Read live, so changing it applies at once.
// With it on: no white flash, a quarter of the camera shake, and the helpers below calm the camera (sweeps, the chase swing, Paul's cuts, the ball-follow bob) and the screen flashes. Daisy's chase and run-overs are unchanged.
const motionPref = () => { try { const v = localStorage.getItem('ccg-motion'); return v === 'on' || v === 'off' ? v : 'auto'; } catch (e) { return 'auto'; } };
const reduceMotion = () => { const m = motionPref(); if (m !== 'auto') return m === 'on'; try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const shakeK = () => reduceMotion() ? .25 : 1;
const calmLift = v => reduceMotion() ? 0 : v;       // a camera arc / bob height: none when reduced
const calmRate = r => reduceMotion() ? r * .4 : r;  // a camera easing rate: slower when reduced
const flashK = () => reduceMotion() ? .25 : 1;      // how strong a full-screen flash may be



/* A model wrapper (models/*.glb.js) -> the GLB's ArrayBuffer, or null if it did not arrive. Frees the base64 copy. tools/glb2js.py byte-transposes the vertex and index views so they
   gzip well, and lists them in asset.extras.ccgShuf; they are put back here. */
function glbBytes(key) {
  const b64 = (window.CCG_MODELS || {})[key]; if (!b64) return null; delete window.CCG_MODELS[key];
  const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const jlen = new DataView(buf.buffer).getUint32(12, true), doc = JSON.parse(new TextDecoder().decode(buf.subarray(20, 20 + jlen)));
  for (const [n, stride] of (doc.asset.extras || {}).ccgShuf || []) {
    const v = doc.bufferViews[n], at = 28 + jlen + (v.byteOffset || 0), src = buf.slice(at, at + v.byteLength), count = v.byteLength / stride;
    for (let k = 0, p = 0; k < stride; k++) for (let i = 0; i < count; i++) buf[at + i * stride + k] = src[p++];
  }
  return buf.buffer;
}

/* Fast start: the title needs only three.js and the scripts, so #loading (the screen in index.html; window.BOOT drives its bar until then) hides once the first frame is drawn (LOAD.start). The cart and Daisy models (and then her voice pack) load in the
   background afterwards. LOAD.ready flips when the models are in (or one fails, or 12 s pass: the game never waits on them for good); Daisy's entrance waits for it.
   A mode tapped before that is held by LOAD.gate(): the overlay comes back ("Getting Daisy ready…") and the tap runs the moment the models are in. */
const LOAD = {
  need: ['cart', 'daisy'], done: {}, started: false, finished: false, ready: false, t0: performance.now(), startAt: 0, readyAt: 0, q: [], held: [], after: [],
  go(fn) { if (this.started) return true; this.q.push(fn); return false; }, // run fn now if loading has begun, else when it does
  step(k) { if (this.done[k]) return; this.done[k] = 1; this.render(); },
  bar(f) { const el = document.getElementById('loading'); if (el) el.style.setProperty('--p', f.toFixed(3)); },
  render() {
    const n = this.need.filter(k => this.done[k]).length;
    if (this.finished && !this.ready) this.bar(.05 + .95 * n / this.need.length); // the screen is back up for an early tap: the bar now counts the models
    if (n === this.need.length) this.models();
  },
  finish() { // the title is usable
    if (this.finished) return; this.finished = true; this.finishedAt = performance.now();
    if (window.BOOT) { BOOT.set(1); BOOT.done = true; }
    const el = document.getElementById('loading'); if (el) { el.classList.add('done'); el.hidden = true; }
    document.body.classList.remove('loading');
  },
  start() { // the first frame of the title is on screen: hide the overlay, fetch the cart and Daisy now, then her voice
    if (this.started) return; this.started = true; this.startAt = performance.now(); this.finish();
    try { if (famOn()) this.need = ['cart', 'daisy_family']; } catch (e) {} // Family mode shows only her Family outfit, so the everyday one waits (LOAD.after)
    this.q.splice(0).forEach(f => { try { f(); } catch (e) {} });
    setTimeout(() => this.models(), 12000);
    this.render();
  },
  models() { // cart and Daisy are in
    if (this.ready) return; this.ready = true; this.readyAt = performance.now();
    const el = document.getElementById('loading'); if (el) { el.classList.add('done'); el.hidden = true; }
    this.held.splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } });
    this.after.splice(0).forEach(f => { try { f(); } catch (e) {} });
    setTimeout(() => { try { if (typeof daisyVoice !== 'undefined' && daisyVoice !== 'browser') loadVoicePack(daisyVoice); } catch (e) {} }, 300); // only the selected Daisy voice; Paul's loads when he is used
  },
  gate(fn) { // run fn now, or as soon as the models are in
    if (this.ready) { fn(); return; }
    this.held.push(fn); const el = document.getElementById('loading'), sub = el && el.querySelector('.lSub');
    if (sub) sub.textContent = 'Getting Daisy ready…'; if (el) { el.classList.remove('done'); el.hidden = false; } this.render();
    try { if (typeof daisyVoice !== 'undefined' && daisyVoice !== 'browser') loadVoicePack(daisyVoice); } catch (e) {}
  },
};
// A mode tapped before the models are in waits for them (overlay: "Getting Daisy ready…") and then runs as if tapped just now.
document.addEventListener('click', e => {
  const b = e.target && e.target.closest ? e.target.closest('#resumeBtn, #startBtn, #driveBtn, #ttBtn, #raceBtn, #rangeBtn, #dailyBtn') : null;
  if (!b || LOAD.ready || b.__loadHeld) return;
  e.stopImmediatePropagation(); e.preventDefault(); b.__loadHeld = true; LOAD.gate(() => { b.__loadHeld = false; b.click(); });
}, true);
window.addEventListener('keydown', e => {
  if (LOAD.ready || (e.code !== 'Space' && e.code !== 'Enter') || typeof G === 'undefined' || G.state !== 'title' || (e.target && /^(BUTTON|SELECT|INPUT)$/.test(e.target.tagName))) return;
  if (document.querySelector('#title .sheet:not(.hidden)') || !document.getElementById('premise').classList.contains('hidden') || document.body.classList.contains('gOffer')) return; // (the first-launch offer has its own Space / Enter handler, js/guided.js)
  try { if (typeof audioInit === 'function' && !AC) audioInit(); } catch (err) {} // this tap is the first gesture: music must still start on it, even though the handler that would normally do it is skipped
  e.stopImmediatePropagation(); e.preventDefault(); LOAD.gate(() => startGame());
}, true);
LOAD.render();
