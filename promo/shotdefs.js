// Shot definitions. All functions given as strings/functions run INSIDE the game page (they see the game's globals).
const setup = (body, gold) => `(() => { __golden(${JSON.stringify(gold || {})}); ${body} })()`;
const HIDE = '__hideHud(true);', SHOW = '__hideHud(false);';
// scripted flight: take off, then steer by writing the heading toward the volcano in Free Drive (nothing in the game is changed)
const FLY = `window.__flyAct = t => { keys.KeyW = !FL.on && t < 3; keys.ShiftLeft = t < 2.6 || (t > 5.0 && t < 12); keys.ArrowDown = keys.ArrowLeft = keys.ArrowRight = false;
  if (t > 3.0 && FL.on) { const tg = Math.atan2(700 - cart.pos.x, 345 - cart.pos.z), d = Math.atan2(Math.sin(tg - cart.h), Math.cos(tg - cart.h)); cart.h += Math.max(-1, Math.min(1, d * 2)) / 30; FL.r = Math.abs(d) > .05 ? -Math.sign(d) * .15 : 0; } };`;
// ball-follow camera helpers (page side) are inlined in each cam function
module.exports = {
  /* 1. cold open: low aerial push over the surf, sea stacks and the cliff of The Leap */
  s1_open: { id: 1, frames: 270, setup: setup(`startGame(); G.hole = 1; startHole(); ${HIDE}`),
    cam: function (t) {
      const u = t / 9;
      const P = __path([[0, 105, 9, 20], [3, 80, 9, 45], [6.5, 40, 16, 40], [9, 14, 24, 28]], t);
      const L = __path([[0, 22, 8, 80], [4, 18, 7, 90], [9, 22, 6, 138]], t);
      return { pos: P, look: L, fov: 52 - 6 * u };
    } },

  /* 2. the tee shot: low address cam, swing, ball chase with tracer, landing by the flag */
  s2_tee: { id: 2, frames: 215, setup: setup(`startGame(); G.hole = 1; startHole(); ${HIDE} G.club = 8; window.__showGuide = false;`),
    act: function (t, f) { if (f === 50) { G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); hit(.9, 0); } },
    cam: function (t) {
      const b = G.ball, d = new THREE.Vector3(H.pin[0] - 0, 0, H.pin[1] - 0).normalize(), r = new THREE.Vector3(-d.z, 0, d.x);
      if (G.state === 'aim' || (G.state === 'flight' && t < 1.75)) {
        const u = Math.min(1, t / 1.7), e = __ease(u);
        const g = b.y;
        const pos = [-d.x * 3.2 + r.x * (1.3 - e * .5) + d.x * e * 1.2, g + .45 + e * .1, -d.z * 3.2 + r.z * (1.3 - e * .5) + d.z * e * 1.2];
        return { pos, look: [d.x * 60, g + 4, d.z * 60], fov: 42 };
      }
      if (G.state === 'flight' && !(G.sim && G.sim.landed)) {
        const back = 13; this.pp = this.pp || [b.x - d.x * back + r.x * 3, b.y + 4.5, b.z - d.z * back + r.z * 3];
        this.pp = [this.pp[0] + (b.x - d.x * back + r.x * 3 - this.pp[0]) * .12, this.pp[1] + (b.y + 4.5 - this.pp[1]) * .12, this.pp[2] + (b.z - d.z * back + r.z * 3 - this.pp[2]) * .12];
        return { pos: this.pp, look: [b.x + d.x * 8, b.y + 1, b.z + d.z * 8], fov: 50 };
      }
      const pin = H.pinV; // after landing: wide, low, from the cliff edge to the left of the green
      return { pos: [pin.x - 20, pin.y + 2.2, pin.z - 22], look: [b.x, b.y + .6, b.z], fov: 38 };
    } },

  /* 3. Daisy drives up and congratulates (game camera: her cart arrives, then the eye-level close-up) */
  s3_daisy: { id: 3, frames: 185, setup: setup(`startGame(); G.hole = 1; startHole(); ${HIDE} G.club = 8;`),
    skip: function () { __ff(5); G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); hit(.9, 0); __ff(900, () => G.state === 'cart' && G.enc && G.enc.phase === 'arrive'); __ff(60); } },

  /* 4. a bad shot, Daisy's chase and a cartoon bump (game cameras) */
  s4_bad: { id: 4, frames: 330, setup: setup(`startGame(); G.hole = 0; startHole(); ${HIDE} G.club = 0; window.__showGuide = false;`),
    act: function (t, f) {
      if (G.state === 'flight') __ff(1);
      if (f === 36) { G.aimYaw = yawTo(H.pin[0] - G.ball.x, H.pin[1] - G.ball.z); hit(.95, -.25); }
      if (G.state === 'chase' && G.enc && G.enc.phase === 'arrive' && !window.__ffd) { window.__ffd = 1; __ff(400, () => G.enc.phase !== 'arrive'); }
      if (G.state === 'chase' && G.enc && G.enc.phase === 'warn' && G.enc.t > 1.5 && !window.__ffw) { window.__ffw = 1; __ff(400, () => G.enc.phase !== 'warn'); }
    },
    cam: function (t) {
      if (G.state === 'chase' && G.enc && (G.enc.phase === 'warn' || G.enc.phase === 'hunt')) { // eye level, long lens: Daisy's cart bears down on you
        const e = G.enc, dd = Math.hypot(cart.pos.x - cam.pos.x, cart.pos.z - cam.pos.z);
        return { pos: [cam.pos.x, cam.pos.y, cam.pos.z], look: [cart.pos.x, cart.pos.y + 1.3, cart.pos.z], fov: Math.max(26, Math.min(52, 14 + dd * .9)) };
      }
      if (G.state !== 'flight' && G.state !== 'aim') return null;
      const b = G.ball, d = new THREE.Vector3(Math.sin(G.aimYaw) * -1, 0, -Math.cos(G.aimYaw));
      if (G.state === 'aim') return { pos: [b.x - d.x * 3, .6, b.z - d.z * 3], look: [b.x + d.x * 60, 8, b.z + d.z * 60], fov: 46 };
      const back = 14; this.pp = this.pp || [b.x - d.x * back, b.y + 4, b.z - d.z * back];
      this.pp = [this.pp[0] + (b.x - d.x * back - this.pp[0]) * .12, this.pp[1] + (b.y + 4 - this.pp[1]) * .12, this.pp[2] + (b.z - d.z * back - this.pp[2]) * .12];
      return { pos: this.pp, look: [b.x + d.x * 8, b.y + 1, b.z + d.z * 8], fov: 52 };
    } },

  /* 5. Paul's swing and a British one-liner */
  s5_paul: { id: 5, frames: 210, wait: 4000, setup: setup(`setPartner('paul'); startGame(); G.hole = 0; startHole(); ${HIDE} `),
    skip: function () { paulBegin(); __ff(20); } },

  /* 6. Free Drive: boost, wings at 120 mph, a banking flight over the coast (steered by writing the heading, so the cart banks gently) */
  s6_fly: { id: 6, frames: 200, setup: setup(`startGame(); startDrive(); ${HIDE} cart.pos.set(14, heightAt(14, 120), 120); cart.h = .1; cart.v = 52; cart.group.position.copy(cart.pos); G.pax = 'daisy'; ${FLY}`),
    act: function (t, f) { __flyAct(t); },
    cam: function (t) {
      const h = cart.h, F = [Math.sin(h), Math.cos(h)], R = [-Math.cos(h), Math.sin(h)];
      const o = __path([[0, -1, 7.5, 1.5], [1.3, 2, 11, 2.0], [2.6, 0, 12, 2.4], [3.8, -8, 10, 3.2], [5.2, -13, 3, 4.6], [6.8, -15, -3, 5.6]], t);
      const c = cart.pos, up = FL.on ? 1.6 : 1.3;
      const pos = [c.x + F[0] * o[0] + R[0] * o[1], c.y + o[2], c.z + F[1] * o[0] + R[1] * o[1]];
      pos[1] = Math.max(pos[1], heightAt(pos[0], pos[2]) + 1.0);
      return { pos, look: [c.x + F[0] * 3, c.y + up, c.z + F[1] * 3], fov: 38 };
    } },

  /* 6b. the secret island beat: the same flight, fast-forwarded, passing over the smoking volcano */
  s6b_volcano: { id: 12, frames: 100, setup: setup(`startGame(); startDrive(); ${HIDE} cart.pos.set(14, heightAt(14, 120), 120); cart.h = .1; cart.v = 52; cart.group.position.copy(cart.pos); G.pax = 'daisy'; ${FLY}`),
    skip: function () { for (let i = 0; i < 285; i++) { window.__nf = i; __flyAct(i / 30); __ff(1); } },
    act: function (t, f) { __flyAct(285 / 30 + t); },
    cam: function (t) {
      const h = cart.h, F = [Math.sin(h), Math.cos(h)], R = [-Math.cos(h), Math.sin(h)];
      const o = __path([[0, -16, -9, 5], [1.4, -12, -10, 3.5], [3.3, -6, -12, 2.5]], t), c = cart.pos;
      const pos = [c.x + F[0] * o[0] + R[0] * o[1], c.y + o[2], c.z + F[1] * o[0] + R[1] * o[1]];
      return { pos, look: [c.x + F[0] * 4 + R[0] * 2, c.y - 1, c.z + F[1] * 4 + R[1] * 2], fov: 50 };
    } },

  /* 7a. boat + fishing catch */
  s7a_boat: { id: 7, frames: 80, wait: 2000, setup: setup(`startGame(); startDrive(); ${SHOW} cart.pos.set(88, heightAt(88, 130), 130); cart.h = Math.PI / 2; cart.v = 12; cart.group.position.copy(cart.pos); keys.KeyW = true; document.getElementById('driveHud').style.display='none';`),
    skip: function () {
      __ff(300, () => DRV.boat); keys.KeyW = false; __ff(90, () => Math.abs(cart.v) < 3); fishPress();
      __ff(200, () => DRV.fish.phase === 'wait'); DRV.fish.waitFor = .1; __ff(60, () => DRV.fish.phase === 'bite'); fishPress();
      keys.KeyF = true; __ff(900, () => DRV.catches > 0); keys.KeyF = false; __ff(3);
    },
    cam: function (t) {
      const h = cart.h, F = [Math.sin(h), Math.cos(h)], L = [Math.cos(h), -Math.sin(h)], c = cart.pos, u = t / 2.6;
      const pos = [c.x + L[0] * (6.5 - u * 1.5) + F[0] * 1.5, c.y + 1.9, c.z + L[1] * (6.5 - u * 1.5) + F[1] * 1.5];
      return { pos, look: [c.x + L[0] * .8 + F[0] * 1.0, c.y + 1.9, c.z + L[1] * .8 + F[1] * 1.0], fov: 42 };
    } },

  /* 7b. time-trial gates */
  s7b_trial: { id: 8, frames: 70, wait: 2000, setup: setup(`startGame(); startDrive(); ${SHOW} ttStart('beach');`),
    skip: function () { chFlyEnd(); TT.run.count = 0; keys.KeyW = true; keys.ShiftLeft = true; __ff(50); },
    act: function (t) { keys.KeyW = true; keys.ShiftLeft = true; } },

  /* 7c. leaderboard */
  s7c_board: { id: 9, frames: 60, dom: true, css: '#chFinish .chBox{zoom:2.1}', wait: 2000, setup: setup(`startGame(); startDrive(); ${SHOW} document.getElementById('driveHud').style.display='none';
      CHS.tt.beach = [{ t: 41.3, name: 'DemoDuck', date: '2026-11-02', splits: [] }, { t: 43.9, name: 'SampleSam', date: '2026-11-04', splits: [] }, { t: 45.2, name: 'TestTiger', date: '2026-11-07', splits: [] }, { t: 47.8, name: 'FakeFrank', date: '2026-11-09', splits: [] }, { t: 49.6, name: 'MockMaple', date: '2026-11-12', splits: [] }];
      chFinishOpen('beach', { t: 42.6, name: 'PlayerOne', date: '2026-12-01', splits: [8.1, 17.3, 26.9, 33.2, 38.8, 42.6] }, 1, false, false, null);`) },

  /* 7d. drinks menu */
  s7d_drinks: { id: 10, frames: 60, dom: true, css: '#drinkMenu .panel{zoom:1.9}', wait: 2000, setup: setup(`startGame(); G.hole = 1; startHole(); ${SHOW} openDrinks();`),
    skip: function () { __ff(200, () => G.enc && G.enc.phase === 'menu'); __ff(20); } },

  /* 8. end card over a sunset sea */
  s8_end: { id: 11, frames: 240, dom: true, wait: 2000,
    setup: setup(`startGame(); G.hole = 1; startHole(); ${HIDE}
      const d = document.createElement('div'); d.id = 'endcard';
      d.innerHTML = '<div class="t1">Cart Chaos Golf</div><div class="t2">Tee off. Dodge Daisy. Take flight.</div><div class="t3">Play free in your browser</div>';
      d.style.cssText = 'position:fixed;inset:0;z-index:50;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;font-family:Fredoka,Nunito,sans-serif;color:#fff;background:radial-gradient(ellipse at 50% 55%, rgba(20,10,30,.55), rgba(10,10,30,.1) 70%);pointer-events:none';
      document.body.appendChild(d);
      const st = document.createElement('style'); st.textContent = '#endcard .t1{font-weight:700;font-size:150px;line-height:1;letter-spacing:2px;text-shadow:0 6px 0 #c2410c,0 10px 30px rgba(0,0,0,.6);} #endcard .t2{font-weight:500;font-size:46px;margin-top:26px;text-shadow:0 3px 12px rgba(0,0,0,.7)} #endcard .t3{font-weight:700;font-size:40px;margin-top:70px;padding:16px 44px;border-radius:60px;background:#ffd24a;color:#3b2200;text-shadow:none;box-shadow:0 8px 24px rgba(0,0,0,.45)}'; document.head.appendChild(st);
      document.querySelectorAll('#endcard > div').forEach(e => { e.style.opacity = 0; });`, { sun: [-0.8, 0.12, 0.45], exp: .62 }),
    act: function (t) {
      const ks = [0.8, 1.6, 3.0]; document.querySelectorAll('#endcard > div').forEach((e, i) => { const u = Math.max(0, Math.min(1, (t - ks[i]) / .7)), k = u * u * (3 - 2 * u); e.style.opacity = k; e.style.transform = `translateY(${(1 - k) * 28}px) scale(${.96 + .04 * k})`; });
      document.getElementById('endcard').style.background = `radial-gradient(ellipse at 50% 55%, rgba(20,10,30,${Math.min(.55, t * .3)}), rgba(10,10,30,.1) 70%)`;
    },
    cam: function (t) {
      const P = __path([[0, 20, 14, 10], [8, 10, 11, 30]], t);
      return { pos: P, look: [60, 3, 130], fov: 50 };
    } },
};
