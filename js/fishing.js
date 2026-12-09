'use strict';
// The amphibious cart (pontoons, outboard, wake) and fishing from the boat.

/* ---------------- Amphibious cart: pontoons, outboard, wake ---------------- */
const boatParts = new THREE.Group(); cart.group.add(boatParts); boatParts.scale.set(1, .001, 1); boatParts.visible = false;
{
  const hullM = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0xf2f2ee).convertSRGBToLinear(), roughness: .3, clearcoat: .8 }), stripeM = M(0xff5fa2, { roughness: .5 });
  for (const sx of [-.72, .72]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(.26, .26, 2.6, 24), hullM); tube.rotation.x = Math.PI / 2; tube.position.set(sx, .22, 0); boatParts.add(tube);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(.26, .7, 24), hullM); nose.rotation.x = Math.PI / 2; nose.position.set(sx, .22, 1.65); boatParts.add(nose);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(.265, .265, .12, 24), stripeM); band.rotation.x = Math.PI / 2; band.position.set(sx, .22, .9); boatParts.add(band);
  }
  const motor = new THREE.Group(); motor.position.set(0, .55, -1.45); boatParts.add(motor);
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(.34, .42, .4), M(0x222222, { roughness: .4, metalness: .3 })); cowl.position.y = .2; motor.add(cowl);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .7, 12), M(0x555555, { metalness: .6, roughness: .4 })); shaft.position.y = -.3; motor.add(shaft);
  const prop = new THREE.Mesh(new THREE.BoxGeometry(.28, .04, .06), M(0x888888, { metalness: .8, roughness: .3 })); prop.position.set(0, -.62, -.04); motor.add(prop);
  boatParts.userData.prop = prop;
  shadowy(boatParts);
}
const wakeGeo = new THREE.CircleGeometry(1, 20); wakeGeo.rotateX(-Math.PI / 2);
const wakes = Array.from({ length: 40 }, () => { const m = new THREE.Mesh(wakeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); m.visible = false; scene.add(m); return { m, t: 9 }; });
let wakeI = 0, wakeT = 0;
function waterLevelAt(x, z) { // the water surface here, or null on dry land
  if (H.isle) return heightAt(x, z) < H.seaY ? H.seaY : null; // the secret island: sea and lagoon are one water level
  if (H.coastal && coastX(z) - x < 3) return H.seaY;
  for (let p = 0; p < H.water.length; p++) { const [px, pz, pr] = H.water[p]; if (Math.hypot(x - px, z - pz) < pr * 1.35 && surfAt(x, z) === 'water') return H.waterLevels[p]; }
  return null;
}
function enterBoat(vy) {
  DRV.boat = true; DRV.air = 0; cart.vy = 0; cart.v *= .65; sfx.splash(); if (vy < -6) { camShake = .6; sfx.splash(); }
  say(DRV.boatCount++ < 1 ? RIDE_LINES.boat[0] : pick(RIDE_LINES.boat), 2.4);
  const now = performance.now() / 1000; // a shoreline wobble can flip in and out of boat mode: only announce it once in a while
  if (now - (DRV.boatMsgT || -99) > 8) { DRV.boatMsgT = now; showMsg('Boat mode!', `${fishTouchUI() ? 'Tap FISH' : 'F'} to fish · drive back onto land to roll out`, 2.5); }
  if (!FT.seen && !FT.on) setTimeout(() => { if (DRV.boat && !FT.seen && !FT.on) fishTutStart(); }, 1600); // first time in boat mode: the coach appears
}
function leaveBoat() {
  DRV.boat = false; endFishing(); cart.pos.y = heightAt(cart.pos.x, cart.pos.z); say(pick(RIDE_LINES.land), 1.6);
}
function updateBoatLook(dt) {
  DRV.boatK = clamp((DRV.boatK || 0) + (DRV.boat ? dt : -dt) * 2.2, 0, 1);
  const k = sstep(0, 1, DRV.boatK);
  boatParts.visible = k > .01; boatParts.scale.set(1, Math.max(.001, k), 1);
  boatParts.userData.prop.rotation.z += cart.v * dt * 3;
  cart.wheels.forEach((w, i) => { w.position.y = .3 + k * .32; w.scale.setScalar(1 - k * .3); });
  // white foam behind the boat
  wakeT -= dt;
  if (DRV.boat && Math.abs(cart.v) > 2 && wakeT <= 0) {
    wakeT = .07; const w = wakes[wakeI++ % wakes.length], back = cart.pos.clone().addScaledVector(cartFwd(), -1.8);
    w.m.position.set(back.x, H ? waterLevelAt(back.x, back.z) ?? cart.pos.y : 0, back.z); w.m.position.y += .04; w.t = 0; w.m.visible = true;
  }
  for (const w of wakes) if (w.m.visible) { w.t += dt; const a = w.t / 1.8; if (a >= 1) { w.m.visible = false; continue; } w.m.scale.setScalar(.5 + a * 2.2); w.m.material.opacity = .55 * (1 - a); }
}

/* ---------------- Fishing from the boat ---------------- */
const FISH_OCEAN = [['Mackerel', .5, 2.5, .2, 5], ['Rockfish', 1, 6, .35, 5], ['Striped bass', 4, 30, .6, 3], ['Lingcod', 5, 40, .7, 2], ['Halibut', 8, 60, .8, 1.2], ['Leopard shark', 10, 40, .85, .8], ['Old boot', 1, 3, .05, 1, 'junk'], ['Lost golf ball', .1, .1, .02, 1.2, 'junk']];
const FISH_POND = [['Bluegill', .3, 1.2, .15, 5], ['Largemouth bass', 1, 8, .5, 3], ['Channel catfish', 2, 15, .6, 2], ['Carp', 3, 25, .65, 1.5], ['Lost golf ball', .1, .1, .02, 3, 'junk']];
const rod = new THREE.Group(); rod.position.set(.62, 1.05, .1); rod.rotation.set(-.9, 0, -.55); rod.visible = false; cart.group.add(rod);
{ const pole = new THREE.Mesh(new THREE.CylinderGeometry(.012, .025, 2.6, 8), M(0x2b2b2b, { roughness: .4 })); pole.position.y = 1.3; rod.add(pole);
  const reel = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .06, 16), M(0xaaaaaa, { metalness: .7, roughness: .3 })); reel.rotation.z = Math.PI / 2; reel.position.y = .35; rod.add(reel); }
const rodTip = new THREE.Object3D(); rodTip.position.y = 2.6; rod.add(rodTip);
const bobber = new THREE.Group(); bobber.visible = false; scene.add(bobber);
{ const top = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M(0xe8262e, { roughness: .4 })); bobber.add(top);
  const bot = new THREE.Mesh(new THREE.SphereGeometry(.09, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M(0xf8f8f8, { roughness: .4 })); bobber.add(bot); }
const lineGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(12 * 3), 3));
const fishLine = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xeeeeee, transparent: true, opacity: .8 })); fishLine.frustumCulled = false; fishLine.visible = false; scene.add(fishLine);
const caughtFish = new THREE.Group(); caughtFish.visible = false; scene.add(caughtFish);
{ const body = new THREE.Mesh(new THREE.SphereGeometry(.18, 20, 12), M(0x8a9aa0, { roughness: .35, metalness: .3 })); body.scale.set(.45, .8, 2); caughtFish.add(body);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(.16, .25, 3), M(0x6f7f86, { roughness: .4 })); tail.rotation.x = -Math.PI / 2; tail.position.z = -.42; tail.scale.set(.3, 1, 1); caughtFish.add(tail); caughtFish.userData.body = body; }
/* ---- tuning: one place for how forgiving fishing is. FISH_TUNE.tenGain scales how fast the line tightens while you reel (the challenges
   "Pro Rod" unlock can scale it further: see `gain` in updateFishing). ---- */
const FISH_TUNE = { waitMin: 1.4, waitSpan: 2.4, biteWin: 2.8, tenGain: .34, tenStart: .25, tenDrop: 1, surge: .25, redAt: .85, slackMax: 4.2, escDist: 36, pull: .7, junkW: .3, power: .85, fightBase: 9, fightWt: .5,
  firstWait: 1.2, firstSpan: .6, firstBiteWin: 6, firstGain: .6 }; // the first-timer's cast bites quickly and the fish is a small, weak one

/* ---- first-time coach: Tap FISH / wait for the dip / hold to reel / landed it. Remembered in localStorage; the "?" in the fishing HUD replays it. ---- */
const FT = { seen: false, on: false, doneT: 0, fail: false, said: {}, el: null };
try { FT.seen = localStorage.getItem('ccg-fish-tut') === '1'; } catch (e) {}
const fishTouchUI = () => typeof isTouch !== 'undefined' && isTouch;
const FISH_COACH_LINES = { // Daisy's chimes (browser voice for now; new lines to generate later)
  cast: ['Tap FISH to cast your line!', 'Press F to cast your line!'], dip: ['There! Now hook it!'], reel: ['Hold to reel, let go when it goes red!'], done: ["You caught your first fish! I'm so proud of you!"],
};
function fishTutMark() { FT.seen = true; try { localStorage.setItem('ccg-fish-tut', '1'); } catch (e) {} }
function fishTutStart(replay) { FT.on = true; FT.doneT = 0; FT.fail = false; FT.said = {}; if (replay) FT.replay = true; }
function fishTutEnd() { FT.on = false; FT.doneT = 0; FT.replay = false; fishTutMark(); fishCoachHide(); }
function fishCoachInit() {
  if (FT.el) return;
  const st = document.createElement('style'); st.id = 'fishStyle';
  st.textContent = `
#fishCoach{position:fixed;z-index:9;left:50%;top:max(16px,env(safe-area-inset-top));transform:translateX(-50%);width:min(440px,calc(100vw - 24px));box-sizing:border-box;padding:10px 14px 10px 14px;border-radius:16px;background:rgba(18,44,30,.93);border:2px solid var(--gold);color:var(--ink);font:700 16px/1.3 var(--display);text-align:center;box-shadow:0 6px 22px rgba(0,0,0,.45);pointer-events:none}
#fishCoach.hidden{display:none}
#fishCoach .fcStep{font:700 11px var(--display);letter-spacing:.08em;color:var(--gold);text-transform:uppercase;margin-bottom:2px}
#fishCoach .fcTxt{font-size:16px}
#fishCoach kbd.fcKey{display:inline-block;font-size:16px;padding:2px 10px;border-color:var(--gold);color:var(--gold);animation:fcPulse 1s ease-in-out infinite}
#fishCoach .fcX{pointer-events:auto;margin-top:6px;min-height:36px;padding:0 16px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.14);color:var(--ink);font:700 13px var(--display);cursor:pointer}
body.touch #fishCoach{top:auto;bottom:max(14px,calc(env(safe-area-inset-bottom) + 10px));width:clamp(220px,calc(100vw - 2*(max(16px,env(safe-area-inset-right) + 12px) + 184px)),400px);padding:8px 12px}
body.touch #fishCoach .fcTxt{font-size:15px} body.touch #fishCoach .fcX{min-height:44px}
@media (max-width:700px){body.touch #fishCoach{bottom:auto;top:calc(max(6px,env(safe-area-inset-top)) + 176px);left:max(10px,env(safe-area-inset-left));transform:none;width:min(300px,calc(100vw - 20px));padding:6px 12px}body.touch #fishCoach .fcX{margin-top:2px;min-height:44px}}
@media (max-width:700px) and (orientation:portrait){body.touch #fishCoach{top:auto;bottom:calc(max(14px,env(safe-area-inset-bottom)) + 205px)}} /* portrait phones: above the joystick, clear of the top-left column (fish HUD, Daisy) */
@media (orientation:landscape){html body.driving.touch.fcOn #hcNote{bottom:calc(max(14px,env(safe-area-inset-bottom)) + 132px)}} /* landscape: the banner rides above the coach card instead of under it */
body.touch.fcOn #fishHelp{display:none}
#tFish.fcPulse{animation:fcRing 1s ease-in-out infinite;border-color:var(--gold);background:rgba(255,210,74,.45)}
@keyframes fcRing{0%,100%{box-shadow:0 0 0 0 rgba(255,210,74,.9)}50%{box-shadow:0 0 0 12px rgba(255,210,74,0)}}
@keyframes fcPulse{0%,100%{box-shadow:0 0 0 0 rgba(255,210,74,.8)}50%{box-shadow:0 0 0 7px rgba(255,210,74,0)}}
#fishHud{position:relative}
#fishHud .bar.tension{background:linear-gradient(90deg,rgba(124,240,164,.35) 0 ${FISH_TUNE.redAt * 100}%,rgba(255,97,89,.6) ${FISH_TUNE.redAt * 100}% 100%)}
#fishHud .fLbl{display:flex;justify-content:space-between;gap:8px;font:700 11px/1.2 var(--display);color:var(--dim);margin-top:5px;text-align:left}
#fishQ{position:absolute;right:-4px;top:2px;width:36px;height:36px;border-radius:50%;pointer-events:auto;cursor:pointer;border:1px solid var(--line);background:rgba(255,255,255,.16);color:var(--ink);font:700 18px var(--display);padding:0}
#fishHelp{min-height:16px;padding-right:34px}
body.touch #fishHud .bar{height:14px;border-radius:7px} body.touch #fishHud .bar>div{border-radius:7px}
body.touch.fishing #driveHud .dRow,body.touch.fishing #driveHud .dBtns,body.touch.fishing #driveHud .dTouchKeys{display:none} /* while fishing on a phone the HUD is just the fishing panel, clear of the stick and the FISH button */
body.touch #fishQ{width:44px;height:44px;right:-8px;top:-4px} body.touch #fishHelp{font-size:13px;line-height:1.25} body.touch #fishHud .fLbl{font-size:12px}`;
  document.head.appendChild(st);
  const el = document.createElement('div'); el.id = 'fishCoach'; el.className = 'hidden'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<div class="fcStep"></div><div class="fcTxt"></div><button class="fcX" type="button">Got it, skip</button>';
  el.querySelector('.fcX').addEventListener('click', ev => { ev.stopPropagation(); fishTutEnd(); });
  document.body.appendChild(el); FT.el = el;
  // fishing HUD: labels on the two bars and a "?" that replays the coach
  const tb = document.querySelector('#fishHud .bar.tension'), rb = $('reelFill').parentNode, hud = $('fishHud');
  const l1 = document.createElement('div'); l1.className = 'fLbl'; l1.innerHTML = '<span>Line tension</span><span>stay out of the red</span>'; hud.insertBefore(l1, tb);
  const l2 = document.createElement('div'); l2.className = 'fLbl'; l2.innerHTML = '<span>Fish distance</span><span>fill it to land the catch</span>'; hud.insertBefore(l2, rb);
  const q = document.createElement('button'); q.id = 'fishQ'; q.type = 'button'; q.textContent = '?'; q.setAttribute('aria-label', 'How to fish'); q.title = 'How to fish';
  q.addEventListener('click', ev => { ev.stopPropagation(); fishTutStart(true); FT.said = {}; }); hud.appendChild(q);
  setInterval(() => { if (FT.el && !FT.el.classList.contains('hidden') && !(G.state === 'drive' && DRV.boat)) fishCoachHide(); }, 250);
}
function fishCoachHide() { document.body.classList.remove('fcOn'); if (FT.el) FT.el.classList.add('hidden'); const b = $('tFish'); if (b) b.classList.remove('fcPulse'); }
function fishCoachSay(key, text) { if (FT.said[key]) return; FT.said[key] = 1; setTimeout(() => { if (FT.on && G.state === 'drive') say(text, 2.6); }, 350); }
function fishCoachTick(dt) {
  fishCoachInit();
  document.body.classList.toggle('fishing', DRV.fish.phase !== 'idle');
  if (!FT.on || !DRV.boat || G.state !== 'drive') { fishCoachHide(); return; }
  const F = DRV.fish, touch = fishTouchUI(), tap = touch ? 'Tap FISH' : 'Press <kbd class="fcKey">F</kbd>', hold = touch ? 'Hold FISH' : 'Hold <kbd class="fcKey">F</kbd>';
  let step = 1, txt, pulse = false;
  if (FT.doneT > 0) { step = 4; txt = 'Landed it! 🐟 Nice fishing.'; FT.doneT -= dt; if (FT.doneT <= 0) { fishTutEnd(); return; } }
  else if (F.phase === 'idle' || F.phase === 'cast') {
    step = 1; pulse = F.phase === 'idle';
    txt = FT.fail ? `No worries, it happens! ${tap} to cast again.` : touch ? 'Tap FISH to cast.' : 'Press <kbd class="fcKey">F</kbd> to cast.';
    if (F.phase === 'idle') fishCoachSay('cast', FISH_COACH_LINES.cast[touch ? 0 : 1]);
  } else if (F.phase === 'wait') { step = 2; txt = 'Wait for the bobber to dip…'; }
  else if (F.phase === 'bite') { step = 2; pulse = true; txt = `Wait for the bobber to dip… <b>now ${touch ? 'tap FISH' : 'press <kbd class="fcKey">F</kbd>'} to hook it!</b>`; fishCoachSay('dip', FISH_COACH_LINES.dip[0]); }
  else if (F.phase === 'reel') { step = 3; pulse = true; txt = `${hold} to reel. Let go when the line goes red, or it'll snap.`; fishCoachSay('reel', FISH_COACH_LINES.reel[0]); }
  const el = FT.el; el.classList.remove('hidden'); document.body.classList.add('fcOn'); // the coach already says what to do: the fishing HUD drops its own hint line
  el.querySelector('.fcStep').textContent = `How to fish · step ${step} of 4`; el.querySelector('.fcTxt').innerHTML = txt;
  const b = $('tFish'); if (b) b.classList.toggle('fcPulse', touch && pulse);
}
function fishPress() {
  const F = DRV.fish;
  if (!DRV.boat) { showMsg('Drive into the water first', 'Deep water turns the cart into a boat', 1.6); return; }
  if (!FT.seen && !FT.on) fishTutStart(); // first time pressing FISH: coach starts
  if (F.phase === 'idle') {
    if (Math.abs(cart.v) > 7) { showMsg('Slow down to cast', 'Let off the throttle for a moment', 1.4); return; }
    const side = new V3(Math.cos(cart.h), 0, -Math.sin(cart.h)); // cart's left, the driver's side
    const tgt = cart.pos.clone().addScaledVector(cartFwd(), 7 + Math.random() * 6).addScaledVector(side, 4 + Math.random() * 4);
    FT.fail = false; Object.assign(F, { phase: 'cast', t: 0, target: tgt, inOcean: H.coastal && coastX(cart.pos.z) - cart.pos.x < 3 }); rod.visible = true; tone(500, .25, 'triangle', .08, 700);
  } else if (F.phase === 'wait' || F.phase === 'cast') endFishing('Reeled in.');
  else if (F.phase === 'bite') {
    const first = !FT.seen, pool0 = F.inOcean ? FISH_OCEAN : FISH_POND, pool = first ? pool0.filter(f => f[5] !== 'junk' && f[3] <= .2) : pool0; // a first-timer's fish is small, weak and never junk
    const wgt = f => f[4] * (f[5] === 'junk' ? FISH_TUNE.junkW : 1), tot = pool.reduce((a, f) => a + wgt(f), 0); let q = Math.random() * tot, sp = pool[0];
    for (const f of pool) { q -= wgt(f); if (q <= 0) { sp = f; break; } }
    const wt = sp[1] + (sp[2] - sp[1]) * Math.random() ** 3;
    Object.assign(F, { phase: 'reel', t: 0, fish: { name: sp[0], wt, power: sp[3], junk: sp[5] === 'junk', first }, dist: FISH_TUNE.fightBase + wt * FISH_TUNE.fightWt, ten: FISH_TUNE.tenStart, slack: 0 }); F.dist0 = F.dist;
    sfx.thwack(); showMsg('Fish on!', `${fishTouchUI() ? 'Hold FISH' : 'Hold F'} to reel. Let go when the line goes red!`, 2);
  }
}
function endFishing(msg) {
  const F = DRV.fish; if (F.phase === 'idle') return;
  F.phase = 'idle'; rod.visible = false; bobber.visible = false; fishLine.visible = false; $('fishHud').classList.add('hidden');
  if (msg) showMsg(msg, '', 1.2);
}
function updateFishing(dt) {
  const F = DRV.fish, now = performance.now() / 1000; fishCoachTick(dt);
  if (F.showT > 0) { F.showT -= dt; const tip = new V3(); rodTip.getWorldPosition(tip); caughtFish.position.copy(tip).add(new V3(0, -.6, 0)); caughtFish.rotation.set(0, now * 2, Math.sin(now * 14) * .4); if (F.showT <= 0) { caughtFish.visible = false; rod.visible = false; } }
  if (F.phase === 'idle') return;
  F.t += dt;
  const tip = new V3(); rodTip.getWorldPosition(tip);
  const lvl = waterLevelAt(F.target.x, F.target.z) ?? cart.pos.y;
  let bob = F.target.clone(); bob.y = lvl + .05 + Math.sin(now * 2.4) * .03;
  if (F.phase === 'cast') { // the bobber flies out in an arc
    const a = clamp(F.t / .7, 0, 1); bob = tip.clone().lerp(bob, a); bob.y += Math.sin(a * Math.PI) * 3;
    if (a >= 1) { F.phase = 'wait'; F.t = 0; F.waitFor = FT.seen ? FISH_TUNE.waitMin + Math.random() * FISH_TUNE.waitSpan : FISH_TUNE.firstWait + Math.random() * FISH_TUNE.firstSpan; sfx.putt(); }
  } else if (F.phase === 'wait') {
    if (F.t > F.waitFor) { F.phase = 'bite'; F.t = 0; tone(300, .15, 'square', .12); tone(240, .2, 'square', .12, 0, .15); say(pick(RIDE_LINES.bite), 1.6); }
  } else if (F.phase === 'bite') {
    bob.y -= .2 + Math.abs(Math.sin(now * 18)) * .1; // the bobber dunks under
    if (F.t > (FT.seen ? FISH_TUNE.biteWin : FISH_TUNE.firstBiteWin)) { endFishing(); FT.fail = true; say(pick(RIDE_LINES.escape), 2); showMsg('Too slow!', 'It stole the bait. Try again!', 1.6); }
  } else if (F.phase === 'reel') { // keep the line tight but not too tight
    const reeling = keys.KeyF, p = F.fish.power * FISH_TUNE.power, surge = Math.sin(now * (2 + p * 3)) > .85 ? p * 1.4 * FISH_TUNE.surge : 0;
    let gain = (.5 + p * .55) * FISH_TUNE.tenGain * (F.fish.first ? FISH_TUNE.firstGain : 1) * (typeof chRodK === 'function' ? chRodK() : 1); // chRodK: the Pro Rod unlock; how fast the line tightens while you reel: the one number to scale (e.g. a better rod)
    F.ten += ((reeling ? gain : -FISH_TUNE.tenDrop) + surge) * dt; F.ten = Math.max(0, F.ten);
    F.dist += (reeling ? -(2.6 - p * 1.1) : p * .9 * FISH_TUNE.pull) * dt;
    F.slack = F.ten < .08 ? F.slack + dt : 0;
    const d0 = F.dist0 || (FISH_TUNE.fightBase + F.fish.wt * FISH_TUNE.fightWt);
    bob = cart.pos.clone().lerp(F.target, clamp(F.dist / d0, .05, 1.2)); bob.y = lvl - .05 + Math.sin(now * 9) * .06 * p;
    if (F.ten >= 1) { endFishing(); FT.fail = true; sfx.bonk(); say(pick(RIDE_LINES.snap), 2); showMsg('SNAP!', 'The line broke. Let go when the bar turns red.', 2); }
    else if (F.slack > FISH_TUNE.slackMax || F.dist > FISH_TUNE.escDist) { endFishing(); FT.fail = true; say(pick(RIDE_LINES.escape), 2); showMsg('It got away!', 'Keep a little tension on the line.', 2); }
    else if (F.dist <= 0) caught(F.fish);
    $('tenFill').style.width = clamp(F.ten, 0, 1) * 100 + '%'; $('reelFill').style.width = clamp(1 - F.dist / d0, 0, 1) * 100 + '%';
  }
  if (F.phase === 'idle') return;
  bobber.visible = true; bobber.position.copy(bob);
  // the line, with a little sag
  const pa = lineGeo.attributes.position; for (let i = 0; i < 12; i++) { const a = i / 11, p = tip.clone().lerp(bob, a); p.y -= Math.sin(a * Math.PI) * (F.phase === 'reel' ? .3 * (1 - F.ten) : .8); pa.setXYZ(i, p.x, p.y, p.z); }
  pa.needsUpdate = true; fishLine.visible = true;
  $('fishHud').classList.remove('hidden');
  $('fishTitle').textContent = F.phase === 'reel' ? `Reeling... ${F.fish.junk ? 'feels light' : F.fish.power > .6 ? 'it is a big one!' : 'fighting!'}` : F.phase === 'bite' ? `BITE! ${fishTouchUI() ? 'Tap FISH' : 'Press F'}!` : 'Waiting for a bite...';
  $('fishHelp').textContent = F.phase === 'reel' ? (fishTouchUI() ? 'Hold FISH to reel · let go in the red' : 'Hold F to reel · let go when the yellow tension bar reaches the red') : F.phase === 'bite' ? '' : `${fishTouchUI() ? 'Tap FISH' : 'Press F'} to reel in`;
}
function caught(fish) {
  endFishing(); if (FT.on) { FT.doneT = 3.4; fishCoachSay('done', FISH_COACH_LINES.done[0]); } if (!FT.seen) fishTutMark(); DRV.catches++; sfx.cheer();
  const lb = fish.junk ? '' : `${fish.wt.toFixed(1)} lb `;
  if (!fish.junk && fish.wt > (DRV.bestFish ? DRV.bestFish.wt : 0)) { DRV.bestFish = { name: fish.name, wt: fish.wt }; try { localStorage.setItem('ccg-best-fish', JSON.stringify(DRV.bestFish)); } catch (e) {} }
  showMsg(`You caught a ${lb}${fish.name}!`, DRV.bestFish ? `Biggest so far: ${DRV.bestFish.wt.toFixed(1)} lb ${DRV.bestFish.name}` : '', 3);
  say(pick(fish.junk ? RIDE_LINES.junk : fish.wt > 8 ? RIDE_LINES.catchBig : RIDE_LINES.catchSmall), 2.4);
  rod.visible = true; caughtFish.visible = true; const sz = fish.junk ? .5 : clamp(.6 + fish.wt / 25, .6, 2.6); caughtFish.scale.setScalar(sz);
  caughtFish.userData.body.material.color.set(fish.junk ? 0x5a4a3a : fish.name.includes('shark') ? 0x9aa3a8 : fish.name.includes('bass') ? 0x7f8f6a : 0x8a9aa0);
  DRV.fish.showT = 2.4;
}
