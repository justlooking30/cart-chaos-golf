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
// prefers-reduced-motion: no white flash, and the camera shake is a quarter as strong (read live, so changing the setting applies at once)
const reduceMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const shakeK = () => reduceMotion() ? .25 : 1;


/* Fast start: the title needs only three.js and the scripts, so #loading hides at the first frame (LOAD.start). The cart and Daisy models (and then her voice pack) load in the
   background afterwards. LOAD.ready flips when the models are in (or one fails, or 12 s pass: the game never waits on them for good); Daisy's entrance waits for it.
   A mode tapped before that is held by LOAD.gate(): the overlay comes back ("Getting Daisy ready…") and the tap runs the moment the models are in. */
/* GLB streaming (#186): CCGM (inline in index.html) fetches models/<name>.glb as binary (base64 .glb.js only as the file:// fallback). Models are meshopt-compressed (EXT_meshopt_compression),
   so every GLTFLoader gets the vendored decoder. ccgModel(name, ok, fail) is the one call any model loader needs: it parses a private copy and hands back the glTF. */
// The decoder is WebAssembly. If the page's CSP or the browser refuses it, every compressed model fails to parse: the loader still finishes (each failure counts as a step), the built-in
// procedural cart, Daisy and Paul stay, and this says why once in the console instead of throwing an unhandled rejection.
const MESHOPT = { ok: null, why: '' };
if (window.MeshoptDecoder) {
  const bad = e => { if (MESHOPT.ok === false) return; MESHOPT.ok = false; MESHOPT.why = String(e && e.message || e || 'unsupported'); console.warn('Model decoder (WebAssembly) is not available (' + MESHOPT.why + '): using the built-in cart and characters instead of the Blender models.'); };
  try { if (MeshoptDecoder.supported === false || typeof WebAssembly === 'undefined') bad('no WebAssembly'); else Promise.resolve(MeshoptDecoder.ready).then(() => { MESHOPT.ok = true; }, bad); } catch (e) { bad(e); }
}
if (THREE.GLTFLoader && window.MeshoptDecoder) { const parse0 = THREE.GLTFLoader.prototype.parse; THREE.GLTFLoader.prototype.parse = function (...a) { if (!this.meshoptDecoder) this.setMeshoptDecoder(window.MeshoptDecoder); return parse0.apply(this, a); }; }
function ccgModel(name, ok, fail) {
  const bad = e => { try { fail && fail(e); } catch (err) {} };
  if (!window.CCGM || !THREE.GLTFLoader) { bad(new Error('no loader')); return; }
  CCGM.get(name).then(buf => { if (MESHOPT.ok === false) { bad(new Error('model decoder unavailable')); return; } new THREE.GLTFLoader().parse(buf, '', ok, e => { if (MESHOPT.ok === null) MESHOPT.ok = false; bad(e); }); }, bad);
}
const famOnSafe = () => { try { return famOn(); } catch (e) { return false; } };
const LOAD = {
  progress: 0,
  need: ['cart', 'daisy'], done: {}, started: false, finished: false, ready: false, t0: performance.now(), startAt: 0, readyAt: 0, q: [], held: [], after: [],
  go(fn) { if (this.started) return true; this.q.push(fn); return false; }, // run fn now if loading has begun, else when it does
  pill() { // while the title is up but the models are still streaming: a small real-progress chip, so the wait is visible (Play still waits behind LOAD.gate)
    let el = document.getElementById('loadPill');
    if (this.ready || !this.finished) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'loadPill'; el.setAttribute('aria-hidden', 'true'); document.body.appendChild(el); }
    el.textContent = (famOnSafe() ? 'Getting Daisy ready… ' : 'Getting Daisy and the cart ready… ') + Math.round(100 * this.progress) + '%';
  },
  step(k) { if (this.done[k]) return; this.done[k] = 1; this.render(); },
  render() { // the bar itself is CCGM's (index.html): half scripts that have run, half model bytes received; LOAD.progress mirrors it for the tests
    const n = this.need.filter(k => this.done[k]).length;
    try { if (window.CCGM) { CCGM.want = this.need.slice(); if (n === this.need.length) this.need.forEach(k => { CCGM.got[k] = CCGM.size[k] || CCGM.got[k] || 1; }); CCGM.render(); this.progress = CCGM.prog; } } catch (e) {}
    this.pill();
    if (n === this.need.length) this.models();
  },
  finish() { // the title is usable
    if (this.finished) return; this.finished = true; this.finishedAt = performance.now();
    const el = document.getElementById('loading'); if (el) { el.classList.add('done'); el.hidden = true; }
    document.body.classList.remove('loading'); try { CCGM.stopTips(); } catch (e) {}
  },
  start() { // scripts are in and the title is being drawn: fetch the cart and Daisy now, then her voice (the title DOM is already usable, so the overlay hides now)
    if (this.started) return; this.started = true; this.startAt = performance.now(); this.finish();
    try { if (famOn()) this.need = ['cart', 'daisy_family']; } catch (e) {} // Family mode shows only her Family outfit, so the everyday one waits (LOAD.after)
    this.q.splice(0).forEach(f => { try { f(); } catch (e) {} });
    setTimeout(() => this.models(), 12000);
    this.render();
  },
  models() { // cart and Daisy are in
    if (this.ready) return; this.ready = true; this.readyAt = performance.now(); this.progress = 1; try { CCGM.prog = 1; CCGM.render(); } catch (e) {} this.pill();
    const el = document.getElementById('loading'); if (el) { el.classList.add('done'); el.hidden = true; }
    this.held.splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } });
    this.after.splice(0).forEach(f => { try { f(); } catch (e) {} });
    setTimeout(() => { try { if (typeof daisyVoice !== 'undefined' && daisyVoice !== 'browser') loadVoicePack(daisyVoice); } catch (e) {} }, 300); // only the selected Daisy voice; Paul's loads when he is used
  },
  gate(fn) { // run fn now, or as soon as the models are in
    if (this.ready) { fn(); return; }
    this.held.push(fn); const el = document.getElementById('loading'), sub = el && el.querySelector('.lSub');
    if (sub) sub.textContent = 'Getting Daisy ready…'; if (el) { el.classList.remove('done'); el.hidden = false; }
    try { if (typeof daisyVoice !== 'undefined' && daisyVoice !== 'browser') loadVoicePack(daisyVoice); } catch (e) {}
  },
};
// A mode tapped before the models are in waits for them (overlay: "Getting Daisy ready…") and then runs as if tapped just now.
document.addEventListener('click', e => {
  const b = e.target && e.target.closest ? e.target.closest('#resumeBtn, #quickBtn, #startBtn, #driveBtn, #ttBtn, #rangeBtn, #dailyBtn') : null;
  if (!b || LOAD.ready || b.__loadHeld) return;
  e.stopImmediatePropagation(); e.preventDefault(); b.__loadHeld = true; LOAD.gate(() => { b.__loadHeld = false; b.click(); });
}, true);
window.addEventListener('keydown', e => {
  if (LOAD.ready || (typeof INTRO !== 'undefined' && INTRO.active) || (e.code !== 'Space' && e.code !== 'Enter') || typeof G === 'undefined' || G.state !== 'title' || (e.target && /^(BUTTON|SELECT|INPUT)$/.test(e.target.tagName))) return;
  if (document.querySelector('#title .sheet:not(.hidden)') || !document.getElementById('premise').classList.contains('hidden') || document.body.classList.contains('gOffer')) return; // (the first-launch offer has its own Space / Enter handler, js/guided.js)
  try { if (typeof audioInit === 'function' && !AC) audioInit(); } catch (err) {} // this tap is the first gesture: music must still start on it, even though the handler that would normally do it is skipped
  e.stopImmediatePropagation(); e.preventDefault(); LOAD.gate(() => startGame());
}, true);
LOAD.render();
