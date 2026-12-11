'use strict';
// Opening cut scene (#186): a short, skippable flyover of the course and the ocean that plays while the cart and Daisy stream in. Everything it shows is procedural
// (terrain, sky, ocean), so it starts as soon as the scripts have run. The title is already usable underneath: a tap, click, Esc, Space or Enter ends the scene at once.
// Plays on the first launch per device (localStorage ccg-intro-seen) or every launch when Settings > Intro scene is on (ccg-intro-on). Never with reduced motion, never in an
// automated browser (navigator.webdriver) unless the URL has ?intro=1 (always) or ?intro=auto (the normal first-launch rules). When it ends the camera is already on the title's own pose, so the hand-off to the title and Daisy's
// entrance (js/entrance.js waits for INTRO.active to clear) has no cut.
const INTRO = { active: false, t: 0, dur: 7, T: new V3(), a0: 0, tp: null, played: false, ended: false, reason: '' };
const introLS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
const introTitlePose = t => ({ x: Math.sin(t * .05) * 30, y: 14, z: -30, yaw: Math.PI + Math.sin(t * .05) * .3, pitch: -.12 }); // = the title camera in js/main.js
INTRO.should = () => {
  if (reduceMotion()) return false;
  const force = /[?&]intro=1\b/.test(location.search), off = /[?&]intro=0\b/.test(location.search), auto = /[?&]intro=auto\b/.test(location.search); // ?intro=auto: real first-launch rules even under automation (tests)
  if (off || (navigator.webdriver && !force && !auto)) return false;
  return force || introLS.get('ccg-intro-seen') !== '1' || introLS.get('ccg-intro-on') === '1';
};
INTRO.build = () => {
  const st = document.createElement('style');
  st.textContent = `#intro{position:fixed;inset:0;z-index:98;cursor:pointer;overflow:hidden;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#intro .bar{position:absolute;left:0;right:0;height:11%;background:#06120a;transition:transform .6s ease-in}
#intro .bar.t{top:0;transform:translateY(0)}#intro .bar.b{bottom:0}
#intro.out .bar.t{transform:translateY(-100%)}#intro.out .bar.b{transform:translateY(100%)}
#intro .logo{position:absolute;left:0;right:0;top:19%;text-align:center;color:#fff8e4;font:700 clamp(30px,9vw,52px)/1.05 var(--display,Georgia,serif);letter-spacing:.03em;text-shadow:0 3px 0 #14301c,0 8px 24px rgba(0,0,0,.55);opacity:0;transform:translateY(8px);transition:opacity .9s,transform .9s}
#intro .logo small{display:block;margin-top:8px;font:700 clamp(13px,3.6vw,18px) var(--body,Georgia,serif);letter-spacing:.14em;text-transform:uppercase;color:#ffe08a}
#intro.on .logo{opacity:1;transform:none}#intro.out .logo{opacity:0;transition-duration:.4s}
#intro .skip{position:absolute;right:14px;bottom:calc(11% + 12px);min-height:44px;min-width:44px;padding:8px 16px;border:2px solid rgba(255,255,255,.7);border-radius:22px;background:rgba(10,30,16,.6);color:#fff;font:700 15px var(--display,Georgia,serif);cursor:pointer}
#intro .hint{position:absolute;left:0;right:0;bottom:calc(11% + 20px);text-align:center;color:#fff;font:700 13px var(--body,Georgia,serif);opacity:.8;text-shadow:0 1px 4px #000;pointer-events:none}
#intro.out{pointer-events:none}
body.introOn #title,body.introOn #hud{opacity:0!important;pointer-events:none!important}
#title{transition:opacity .5s}
@media (prefers-reduced-motion:reduce){#intro .bar,#intro .logo{transition:none}}`;
  document.head.appendChild(st);
  const el = INTRO.el = document.createElement('div'); el.id = 'intro'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Opening scene. Press Escape or tap to skip.');
  el.innerHTML = '<div class="bar t"></div><div class="bar b"></div><div class="logo">Cart Chaos Golf<small>Daisy’s cart is on its way</small></div><div class="hint">Tap anywhere to skip</div><button type="button" class="skip">Skip ▸</button>';
  document.body.appendChild(el);
  el.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); INTRO.end('tap'); });
  el.addEventListener('click', e => { e.stopPropagation(); INTRO.end('tap'); });
  INTRO.onKey = e => { if (!INTRO.active) return; if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter' || e.key === 'Escape') { e.stopImmediatePropagation(); e.preventDefault(); INTRO.end('key'); } };
  window.addEventListener('keydown', INTRO.onKey, true);
};
INTRO.begin = () => {
  if (INTRO.played || !INTRO.should()) return false;
  INTRO.played = true; introLS.set('ccg-intro-seen', '1');
  INTRO.build(); INTRO.active = true; INTRO.t = 0; INTRO.beganAt = performance.now();
  document.body.classList.add('introOn'); requestAnimationFrame(() => requestAnimationFrame(() => INTRO.el && INTRO.el.classList.add('on')));
  const tp = introTitlePose(0); INTRO.T.set(tp.x + Math.sin(tp.yaw + Math.PI) * 0, 9.2, tp.z + 40); // the point the title camera looks at (40 m ahead)
  INTRO.a0 = Math.atan2(tp.x - INTRO.T.x, tp.z - INTRO.T.z);
  return true;
};
INTRO.end = reason => {
  if (!INTRO.active) return; INTRO.active = false; INTRO.ended = true; INTRO.reason = reason || 'done'; INTRO.endedAt = performance.now();
  if (INTRO.el) { INTRO.el.classList.add('out'); setTimeout(() => { try { INTRO.el.remove(); } catch (e) {} INTRO.el = null; }, 700); }
  window.removeEventListener('keydown', INTRO.onKey, true); document.body.classList.remove('introOn');
};
// called from the title branch of the main loop in place of the idle pan; t = game clock. Returns true while it owns the camera.
INTRO.cam = (dt, t) => {
  if (!INTRO.active) return false;
  INTRO.t += dt; const s = clamp(INTRO.t / INTRO.dur, 0, 1), e = s * s * (3 - 2 * s), tp = introTitlePose(t);
  const th = INTRO.a0 + lerp(1.5, 0, e), R = lerp(120, 40, e), y = lerp(58, 14, e), T = INTRO.T;
  const fx = T.x + Math.sin(th) * R, fz = T.z + Math.cos(th) * R, hd = Math.hypot(T.x - fx, T.z - fz);
  const fyaw = yawTo(T.x - fx, T.z - fz), fpitch = Math.atan2(T.y - y, hd);
  const k = clamp((s - .78) / .22, 0, 1), m = k * k * (3 - 2 * k); // the last fifth settles onto the exact title pose
  cam.pos.set(lerp(fx, tp.x, m), lerp(y, tp.y, m), lerp(fz, tp.z, m)); cam.yaw = fyaw + wrap(tp.yaw - fyaw) * m; cam.pitch = lerp(fpitch, tp.pitch, m); cam.roll = 0;
  if (INTRO.t >= INTRO.dur) INTRO.end('done');
  return true;
};
{ // Settings > Intro scene: play it on every launch
  const b = document.getElementById('introBtn');
  if (b) { const sync = () => { const on = introLS.get('ccg-intro-on') === '1'; b.classList.toggle('on', on); b.textContent = on ? 'On' : 'Off'; b.setAttribute('aria-checked', on); };
    b.onclick = () => { introLS.set('ccg-intro-on', introLS.get('ccg-intro-on') === '1' ? '0' : '1'); sync(); }; sync(); }
}
