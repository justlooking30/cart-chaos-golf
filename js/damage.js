'use strict';
// Damage mode (optional): cart damage, injuries, yelps and their visuals.

/* ---------------- Damage mode (optional): cartoon dents, dizzy stars and yelps. Off by default. ---------------- */
/* Everything lives in these dmg* functions; the rest of the game only calls them from a few one-line hooks.
   With Damage OFF every hook returns immediately, so the game plays exactly as before. No blood, no gore: slapstick only. */
const DMG = {
  on: false, cart: 0, broken: false, hitCd: 0, screams: 0, log: [], t: 0, shown: -1, prevSpeed: 0, talkCd: 0,
  who: { player: { lvl: 0, stars: 0, ice: 0 }, daisy: { lvl: 0, stars: 0, ice: 0 } },
  emit: 0, emitS: 0, parts: null, ui: null, flash: 0,
};
try { DMG.on = localStorage.getItem('ccg-damage') === '1'; } catch (e) {}
if (!ADULT.crashes) DMG.on = false; // Settings > Adult content > Crashes off forces damage mode off
const DMG_LINES = {
  hurt: ['Ow! My head!', 'Owwie! That really hurt!', 'Ow, ow, ow!', "I'm seeing little stars!", "Ooh, that's gonna leave a bruise.", "Okay, I'm okay! I think I'm okay!"],
  cart: ['Uh oh, the cart is smoking!', 'That noise does not sound healthy.', "I think we're losing a wheel!", 'Is it supposed to lean like that?', 'Sparks! There are sparks!'],
  broke: ['The cart gave up! Press R and I will patch it up.'],
  chaseBroke: ["My cart just died! Don't you dare laugh!"],
  fixed: ['All patched up! Good as new, mostly.'],
  runOver: ["Oops. Did I do that? There's an ice pack in the cooler!"],
  heal: ['Ice water does wonders. Feel better?', 'Here, hold this ice pack on it.'],
};
const dmgLevel = lvl => lvl < 8 ? 'OK' : lvl < 35 ? 'Bruised' : lvl < 65 ? 'Hurt' : 'Dizzy';
const dmgOcc = () => { // who is sitting in the cart right now
  if (G.state === 'drive') return { player: true, daisy: true };
  if (G.state === 'chase' && G.enc && G.enc.phase === 'steal') return { player: true, daisy: false };
  if (G.state === 'chase' || G.state === 'cart') return { player: false, daisy: true };
  return { player: false, daisy: false };
};

/* --- voice: a formant-style cartoon yelp (sawtooth "voice box" through vowel filters, with a pitch sweep and wobble) --- */
function dmgVocalOn(ctx, dest, t0, base, kind, vol) {
  const K = { // pitch contour (multipliers at 0, 30% and 100% of the length), vowel formants start -> end
    aah: { dur: 1.15, p: [1, 1.9, 1.55], f0: [800, 1250, 2700], f1: [750, 1150, 2600] },
    ow: { dur: .38, p: [1.45, 1.2, .8], f0: [760, 1150, 2600], f1: [360, 800, 2400] },
    yeowch: { dur: .8, p: [.9, 2.0, 1.1], f0: [420, 2000, 2800], f1: [800, 1250, 2600] },
  }[kind];
  if (!K) return;
  const o = ctx.createOscillator(), vib = ctx.createOscillator(), vg = ctx.createGain(), env = ctx.createGain(), sum = ctx.createGain();
  o.type = 'sawtooth'; vib.frequency.value = kind === 'aah' ? 8 : 12; vg.gain.value = base * .045; vib.connect(vg); vg.connect(o.frequency);
  o.frequency.setValueAtTime(base * K.p[0], t0); o.frequency.linearRampToValueAtTime(base * K.p[1], t0 + K.dur * .3); o.frequency.linearRampToValueAtTime(base * K.p[2], t0 + K.dur);
  K.f0.forEach((f, i) => {
    const bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = 'bandpass'; bp.Q.value = 7 + i * 2;
    bp.frequency.setValueAtTime(f, t0); bp.frequency.linearRampToValueAtTime(K.f1[i], t0 + K.dur * .7);
    g.gain.value = [1, .7, .35][i]; o.connect(bp); bp.connect(g); g.connect(sum);
  });
  env.gain.setValueAtTime(.0001, t0); env.gain.linearRampToValueAtTime(vol, t0 + .04); env.gain.setValueAtTime(vol, t0 + K.dur * .55); env.gain.exponentialRampToValueAtTime(.001, t0 + K.dur);
  sum.connect(env); env.connect(dest); o.start(t0); vib.start(t0); o.stop(t0 + K.dur + .05); vib.stop(t0 + K.dur + .05);
  if (kind === 'yeowch') { // the "ch": a short breathy burst at the end
    const n = Math.floor(ctx.sampleRate * .12), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; hp.type = 'highpass'; hp.frequency.value = 2500; g.gain.value = vol * .5;
    s.connect(hp); hp.connect(g); g.connect(dest); s.start(t0 + K.dur - .05);
  }
}
function dmgScream(who, kind, delay = 0) {
  DMG.screams++; DMG.log.push(who + ':' + kind);
  if (!AC || !master || muted || !voiceOn) return; // respects M (mute) and the voice toggle
  dmgVocalOn(AC, master, AC.currentTime + .01 + delay, who === 'daisy' ? 330 : 150, kind, .55);
}

/* --- hurting people and the cart --- */
function dmgHurt(who, amt, big) {
  const w = DMG.who[who]; if (!w || amt <= 0) return;
  w.lvl = Math.min(100, w.lvl + amt);
  if (amt >= 8) { w.stars = clamp(2.5 + amt / 12, 2.5, 6.5); dmgScream(who, amt > 40 || big ? 'aah' : amt > 22 ? 'yeowch' : 'ow', who === 'daisy' && DMG.who.player.stars > 0 ? .15 : 0); }
  if (who === 'daisy' && amt >= 8 && DMG.talkCd <= 0 && G.state !== 'title') { DMG.talkCd = 4; setTimeout(() => say(pick(DMG_LINES.hurt), 2.4, true), 450); }
  DMG.flash = Math.max(DMG.flash, Math.min(1, amt / 40));
}
function dmgCartHit(amt) {
  const before = DMG.cart; DMG.cart = Math.min(100, DMG.cart + amt);
  if (before < 100 && DMG.cart >= 100) {
    DMG.broken = true; showMsg('BROKEN DOWN!', G.state === 'drive' ? 'Press R (or Repair) to fix the cart' : 'The cart is toast', 3.5);
    setTimeout(() => say(pick(G.state === 'drive' ? DMG_LINES.broke : DMG_LINES.chaseBroke), 3, true), 700);
    if (G.state === 'chase' && G.enc) { // her cart dies mid-chase (or yours in a getaway): the chase is over
      if (G.enc.phase === 'hunt' || G.enc.phase === 'warn' || G.enc.phase === 'arrive') setTimeout(() => { if (G.state === 'chase' && G.enc && G.enc.phase !== 'splat') { showMsg('Her cart broke down! 🛺💨', 'You are safe. No penalty.', 3); sfx.cheer(); endChase(); } }, 1800);
      else if (G.enc.phase === 'steal') G.enc.t2 = Math.min(G.enc.t2, .01);
    }
  } else if (amt >= 4 && Math.floor(before / 25) !== Math.floor(DMG.cart / 25) && DMG.talkCd <= 0 && G.state === 'drive') { DMG.talkCd = 4; setTimeout(() => say(pick(DMG_LINES.cart), 2.4, true), 900); }
}
function dmgCrash(speed) { // tree crash (cart speed in m/s)
  if (!DMG.on || DMG.hitCd > 0) return; DMG.hitCd = .4;
  dmgCartHit(clamp((speed - 4) * 1.5, 3, 60));
  const occ = dmgOcc(), sev = clamp((speed - 9) * 2.6, 0, 70);
  if (sev > 0) { if (occ.player) dmgHurt('player', sev); if (occ.daisy) dmgHurt('daisy', sev * .85); }
}
function dmgLand(vy) { // hard landing after a jump (vy < 0)
  if (!DMG.on || DMG.hitCd > 0 || vy > -11) return; DMG.hitCd = .4;
  dmgCartHit(clamp((-vy - 9) * 2.2, 2, 55));
  const sev = clamp((-vy - 11) * 4.5, 0, 75), occ = dmgOcc();
  if (sev > 0) { if (occ.player) dmgHurt('player', sev, sev > 40); if (occ.daisy) dmgHurt('daisy', sev * .85); }
}
function dmgRunOver() { // golf mode: Daisy flattened you (cartoon-style)
  if (!DMG.on) return;
  dmgHurt('player', 60, true); DMG.who.player.ice = 0; dmgCartHit(8);
  setTimeout(() => { if (G.state === 'chase' && DMG.on) say(pick(DMG_LINES.runOver), 2.2); }, 1700);
}
function dmgDrink(d) { // ice water / sports drink heal a little, with an ice pack
  if (!DMG.on || !d) return;
  const heal = d.name === 'Ice water' ? 35 : d.name === 'Sports drink' ? 22 : 0, p = DMG.who.player; if (!heal || p.lvl <= 0) return;
  p.lvl = Math.max(0, p.lvl - heal); p.stars = Math.min(p.stars, 1); p.ice = 6; setTimeout(() => say(pick(DMG_LINES.heal), 2.4), 2600);
}
function dmgRepair() {
  if (!DMG.on || DMG.cart <= 0) return;
  DMG.cart = 0; DMG.broken = false; DMG.shown = -1; sfx.cheer(); tone(900, .05, 'square', .2); tone(1200, .05, 'square', .2, 0, .09); tone(900, .05, 'square', .2, 0, .18);
  showMsg('Cart repaired! 🔧', '', 1.8); if (G.state === 'drive') say(pick(DMG_LINES.fixed), 2.2);
}
function dmgBetweenHoles() { // fixed and healed between holes
  if (!DMG.on) return;
  const had = DMG.cart > 0 || DMG.who.player.lvl > 0 || DMG.who.daisy.lvl > 0;
  dmgReset(); if (had && G.hole > 0) setTimeout(() => showMsg('Everyone patched up 🩹', 'The cart is repaired too', 2.2), 400);
}
function dmgReset() { DMG.cart = 0; DMG.broken = false; DMG.shown = -1; DMG.hitCd = 0; DMG.sig = ''; DMG.prevSpeed = 0; for (const k in DMG.who) Object.assign(DMG.who[k], { lvl: 0, stars: 0, ice: 0 }); if (DMG.parts) dmgApplyCart(true); }
const dmgSpeedK = () => 1 - .65 * DMG.cart / 100;
const dmgLimpK = () => DMG.on && DMG.who.player.lvl >= 15 ? 1 - .4 * clamp(DMG.who.player.lvl / 100, 0, 1) : 1;

/* --- physics tick: top speed, pull to one side, break down (called at the top of updateDrive and updateChase) --- */
function dmgTick(dt) {
  if (!DMG.on) return;
  DMG.hitCd = Math.max(0, DMG.hitCd - dt); DMG.talkCd = Math.max(0, DMG.talkCd - dt);
  const steal = G.state === 'chase' && G.enc && G.enc.phase === 'steal';
  if (steal) { const sp = Math.abs(cart.v); if (DMG.prevSpeed - sp > 4 && DMG.prevSpeed > 5) dmgCrash(DMG.prevSpeed); DMG.prevSpeed = sp; } else DMG.prevSpeed = 0;
  if (DMG.cart <= 0 || !((G.state === 'drive' && !DRV.boat) || G.state === 'chase')) return;
  const cap = (G.state === 'drive' ? 36 : 13) * dmgSpeedK();
  if (Math.abs(cart.v) > cap) cart.v *= Math.exp(-dt * 2.5);
  if (DMG.broken) { cart.v *= Math.exp(-dt * 4); if (Math.abs(cart.v) < .4) cart.v = 0; }
  if (DMG.cart >= 35 && (G.state !== 'drive' || DRV.air === 0)) cart.h = wrap(cart.h - clamp(cart.v / 18, -1.5, 1.5) * .22 * (DMG.cart - 25) / 75 * dt); // the bad wheel drags the cart to the right
}

/* --- visuals: dents, windshield, bent post, wobbly wheel, smoke and sparks, stars, bandage and ice pack --- */
function dmgMakeTex(draw) { const c = document.createElement('canvas'); c.width = c.height = 64; draw(c.getContext('2d')); return new THREE.CanvasTexture(c); }
function dmgInitParts() {
  if (DMG.parts) return DMG.parts;
  const kids = cart.group.children, body = kids[0], glass = kids.find(m => m.geometry && m.geometry.type === 'PlaneGeometry');
  const roof = kids.filter(m => m.geometry && m.geometry.type === 'ExtrudeGeometry')[1];
  const posts = kids.filter(m => m.geometry && m.geometry.type === 'CylinderGeometry' && Math.abs(m.position.z - .72) < .01 && Math.abs(Math.abs(m.position.x) - .58) < .01);
  const P = DMG.parts = { body, glass, roof, posts, orig: body.geometry.attributes.position.array.slice(), dents: [], rot: roof.rotation.clone(), paint: body.material, paint0: body.material.color.clone() };
  P.bodyMat = body.material = body.material.clone(); P.bodyMat.vertexColors = true; // the body gets its own paint so dents can carry dark scuffs
  body.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(body.geometry.attributes.position.count * 3).fill(1), 3));
  // dent sites: a few spots on the body, the first three at the front where trees hit
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const n = body.geometry.attributes.position.count, cand = [];
  for (let i = 0; i < 900; i++) cand.push(Math.floor(rnd() * n));
  const front = cand.filter(k => P.orig[k * 3 + 2] > .95 && P.orig[k * 3 + 1] > .35), rest = cand.filter(k => !front.includes(k));
  const nr0 = body.geometry.attributes.normal.array; // each dent pushes along ONE direction (the surface normal at its centre), so the mesh never tears
  [...front.slice(0, 3), ...rest.slice(0, 8)].forEach(k => P.dents.push({ x: P.orig[k * 3], y: P.orig[k * 3 + 1], z: P.orig[k * 3 + 2], nx: nr0[k * 3], ny: nr0[k * 3 + 1], nz: nr0[k * 3 + 2], r: .3 + rnd() * .25 }));
  // windshield cracks: a star of lines out from an impact point, in the glass's own plane
  const pts = [], cx = .22, cy = .08;
  for (let i = 0; i < 9; i++) { const a = i * .7 + rnd() * .3; let x = cx, y = cy; for (let s = 0; s < 3; s++) { const l = .16 + rnd() * .18, nx = x + Math.cos(a + (rnd() - .5) * .5) * l, ny = y + Math.sin(a + (rnd() - .5) * .5) * l; pts.push(x, y, .005, nx, ny, .005); x = nx; y = ny; } }
  for (let r = 1; r <= 2; r++) for (let i = 0; i < 8; i++) { const a0 = i * .785 + r, a1 = a0 + .6; pts.push(cx + Math.cos(a0) * r * .14, cy + Math.sin(a0) * r * .14, .005, cx + Math.cos(a1) * r * .14, cy + Math.sin(a1) * r * .14, .005); }
  const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  P.cracks = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .95 })); P.cracks.visible = false; P.cracksN = pts.length / 3; glass.add(P.cracks);
  // sprites: smoke, sparks and dizzy stars
  const soft = dmgMakeTex(c => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const star = dmgMakeTex(c => { c.translate(32, 33); c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 11 : 28, a = -Math.PI / 2 + i * Math.PI / 5; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); c.fillStyle = '#ffd84a'; c.fill(); c.lineWidth = 4; c.strokeStyle = '#fff6c0'; c.stroke(); });
  const mk = (map, color, blending, onTop) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, depthTest: !onTop, blending })); if (onTop) s.renderOrder = 10; s.visible = false; scene.add(s); return s; };
  P.smokeP = Array.from({ length: 36 }, () => ({ s: mk(soft, 0x777777, THREE.NormalBlending), life: 0, max: 1, v: new V3() }));
  P.sparkP = Array.from({ length: 28 }, () => ({ s: mk(soft, 0xffb040, THREE.AdditiveBlending), life: 0, max: 1, v: new V3() }));
  P.starsD = Array.from({ length: 3 }, () => mk(star, 0xffffff, THREE.NormalBlending, true));
  P.starsP = Array.from({ length: 3 }, () => mk(star, 0xffffff, THREE.NormalBlending, true));
  // Daisy's first aid: a bandage on her cheek and an ice pack on her head, plus a bruise tint on her skin
  const head = cart.girl.userData.head;
  P.bandage = new THREE.Mesh(new THREE.BoxGeometry(.05, .02, .006), new THREE.MeshStandardMaterial({ color: 0xffe9d6, roughness: .8 })); P.bandage.position.set(.06, -.02, .1); P.bandage.rotation.set(0, .5, .6); P.bandage.visible = false; head.add(P.bandage);
  P.ice = new THREE.Mesh(new THREE.BoxGeometry(.075, .06, .045), new THREE.MeshStandardMaterial({ color: 0x9fdcff, roughness: .3, emissive: 0x2a5a80, emissiveIntensity: .35 })); P.ice.position.set(-.07, .11, .05); P.ice.rotation.z = .5; P.ice.visible = false; head.add(P.ice);
  const skinHex = new THREE.Color(0xd9a487).getHex(); P.skin = []; cart.girl.traverse(o => { if (o.material && o.material.color && o.material.color.getHex() === skinHex && !P.skin.includes(o.material)) P.skin.push(o.material); });
  P.skin0 = P.skin.map(m => m.color.clone());
  return P;
}
function dmgApplyCart(force) { // shape changes only need redoing when the damage steps up
  const P = DMG.parts; if (!P) return; const d = DMG.on ? DMG.cart : 0, key = Math.floor(d / 4); if (!force && key === DMG.shown) return; DMG.shown = key;
  // dents: push body vertices inward around each dent site
  const arr = P.body.geometry.attributes.position.array, nd = Math.floor(d / 10), depth = .02 + d / 100 * .17;
  arr.set(P.orig); const col = P.body.geometry.attributes.color.array; col.fill(1);
  for (let k = 0; k < nd && k < P.dents.length; k++) {
    const D = P.dents[k], r2 = D.r * D.r;
    for (let i = 0; i < arr.length; i += 3) {
      const dx = arr[i] - D.x, dy = arr[i + 1] - D.y, dz = arr[i + 2] - D.z, q = dx * dx + dy * dy + dz * dz; if (q > r2) continue;
      const f = (1 - q / r2) * depth * (1 + .25 * Math.sin(arr[i] * 23 + arr[i + 1] * 17 + arr[i + 2] * 29)); arr[i] -= D.nx * f; arr[i + 1] -= D.ny * f; arr[i + 2] -= D.nz * f;
      const sh = 1 - Math.min(.6, (1 - q / r2) * (.35 + d / 100)); col[i] = Math.min(col[i], sh); col[i + 1] = Math.min(col[i + 1], sh); col[i + 2] = Math.min(col[i + 2], sh * .95);
    }
  }
  P.body.geometry.attributes.position.needsUpdate = true; P.body.geometry.attributes.color.needsUpdate = true;
  P.paint.color.copy(P.paint0).lerp(new THREE.Color(0x5a554c), clamp(d / 100, 0, 1) * .7); P.bodyMat.color.copy(P.paint.color); // scuffed, sooty paint
  // windshield: cracked at 30%, gone at 60%
  const gone = d >= 60; P.cracks.visible = d >= 30 && !gone; P.cracks.geometry.setDrawRange(0, Math.floor(P.cracksN * clamp((d - 20) / 35, .3, 1) / 2) * 2); P.glass.visible = !gone;
  // bent roof post (45%) and a tilted roof (70%); a wobbly then missing wheel (50% / 85%)
  P.posts.forEach((p, i) => { p.rotation.z = d >= 45 ? (i === 0 ? .22 : d >= 70 ? -.14 : 0) : 0; p.rotation.x = d >= 45 && i === 0 ? .1 : 0; });
  P.roof.rotation.z = P.rot.z + (d >= 70 ? .09 : d >= 45 ? .04 : 0); P.roof.rotation.x = P.rot.x + (d >= 70 ? -.03 : 0);
  cart.wheels[0].visible = d < 85;
}
function dmgSpawnSmoke(P, dark) {
  const p = P.smokeP.find(q => q.life <= 0); if (!p) return;
  const w = new V3((Math.random() - .5) * .5, .95, 1.0 + Math.random() * .2); cart.group.localToWorld(w);
  p.s.position.copy(w); p.life = p.max = 1.3 + Math.random() * .8; p.v.set((Math.random() - .5) * .5, 1.3 + Math.random() * .6, (Math.random() - .5) * .5); p.s.visible = true; p.s.material.color.setHex(dark > .6 ? 0x2c2a28 : 0x8a8a8a);
}
function dmgSpawnSpark(P) {
  const p = P.sparkP.find(q => q.life <= 0); if (!p) return;
  const w = new V3(Math.random() < .5 ? -.62 : .3, .25 + Math.random() * .5, .9 + Math.random() * .4); cart.group.localToWorld(w);
  p.s.position.copy(w); p.life = p.max = .35 + Math.random() * .3; p.v.set((Math.random() - .5) * 4, 1 + Math.random() * 3, (Math.random() - .5) * 4); p.s.visible = true; p.s.scale.setScalar(.12 + Math.random() * .12);
}
function dmgOrbit(sprites, c, on, now, rad, size) {
  sprites.forEach((s, i) => { s.visible = on; if (!on) return; const a = now * 4.2 + i * 2.094; s.position.set(c.x + Math.cos(a) * rad, c.y + Math.sin(a * 1.3) * .04, c.z + Math.sin(a) * rad * .8); s.scale.setScalar(size * (.85 + .15 * Math.sin(now * 9 + i))); s.material.rotation = a * .5; });
}
/* Daisy's 'hurt' body language, layered onto whatever she is doing (or used directly as poseGirl mode 'hurt'):
   a free hand to her head, a wince, and a wobbly head while the stars are out */
function dmgPose(girl, T, mode, now) {
  if (!DMG.on || girl !== cart.girl) return;
  const w = DMG.who.daisy, k = mode === 'hurt' ? 1 : clamp(w.lvl / 55, 0, 1) * (w.lvl >= 18 ? 1 : 0); if (k <= 0) return;
  T.hz += (.22 + Math.sin(now * 2.6) * (w.stars > 0 ? .12 : .03)) * k; T.hx += .14 * k; T.sx += .07 * k; if (w.stars > 0) T.hy += Math.sin(now * 1.9) * .12 * k;
  if (mode === 'run') return;
  const mix = (key, v) => { T[key] += (v - T[key]) * k; };
  mix('a1x', -2.55); mix('a1z', .35); mix('e1x', -2.3); mix('e1z', .2);
}
function dmgBuildUI() {
  if (DMG.ui) return;
  const css = document.createElement('style');
  /* Damage indicator (#114): a compact chip strip pinned to the top-left under the HUD card, out of the play area (never over the ball, pin, road, cart or Daisy).
     Resting = three icon + slim bar chips (cart, you, Daisy), shown only while something is hurt. For ~3.5 s after each change the chips add their text.
     Repair is a 44px wrench at the end of the strip while the cart is damaged. Golf / chase / range: fixed under the top-left card (dmgPlace moves it clear of the
     card, the chase bar and the meter). Free Drive: it lives inside the speed column (#hcTL), right under the speedo. */
  css.textContent = `html body #dmgHud { position: fixed; left: max(8px, var(--sal, 0px)); top: max(8px, var(--sat, 0px)); right: auto; bottom: auto; transform: none; z-index: 5; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 7px; width: max-content; position: fixed; max-width: min(300px, calc(100vw - 16px)); box-sizing: border-box; padding: 3px 8px; border: 0; border-radius: 11px; background: rgba(18,44,30,.66); box-shadow: none; pointer-events: none; font: 600 calc(11.5px * var(--ts, 1))/1.2 var(--body); }
html body.driving #hcTL #dmgHud { position: relative; top: auto; left: auto; max-width: min(calc(100% - 12px), 200px); }
#dmgHud.dmgClean { display: none !important; }
#dmgHud .r { display: flex; align-items: center; gap: 4px; margin: 0; min-height: 0; } #dmgHud .ic { font-size: calc(13px * var(--ts, 1)); line-height: 1; }
#dmgHud .bar { width: 32px; height: 5px; margin: 0; flex: none; } #dmgHud .t { display: none; color: var(--dim); white-space: nowrap; }
#dmgHud.dmgOpen { background: rgba(18,44,30,.86); } #dmgHud.dmgOpen .t { display: inline; } #dmgHud.dmgOpen .bar { width: 40px; height: 6px; }
#dmgHud button { pointer-events: auto; font: 700 12px var(--display); border: 1px solid var(--line); background: var(--pink); color: #fff; cursor: pointer; }
#dmgHud.dmgRep { padding-right: 54px; } #dmgHud.dmgTight .t { display: none !important; } #dmgHud.dmgTight.dmgRep { padding-right: 8px; } #dmgHud.dmgTight #dmgRepair { right: -50px; } #dmgHud #dmgRepair { position: absolute; right: 4px; top: 50%; margin-top: -22px; width: 44px; height: 44px; min-width: 44px; min-height: 44px; padding: 0; border-radius: 50%; font-size: 0; box-shadow: 0 3px 10px rgba(0,0,0,.35); }
#dmgHud #dmgRepair::before { content: '🔧'; font-size: 22px; line-height: 42px; } #dmgHud #dmgRepair kbd { display: none; }
#dmgHud.dmgBroke #dmgRepair { animation: dmgPulse .6s infinite alternate; } @keyframes dmgPulse { to { transform: scale(1.12); } }
#dmgHud button[hidden] { display: none; } #dmgCartFill { background: #ffb347; } #dmgHud.dmgBroke #dmgCartFill { background: #ff5a4d; } #dmgYouFill, #dmgDaisyFill { background: #c58bff; }
#dmgDizzy { position: fixed; left: 0; right: 0; top: 0; height: 30vh; pointer-events: none; z-index: 5; } #dmgDizzy span { position: absolute; font-size: clamp(22px, 4vw, 38px); filter: drop-shadow(0 2px 2px rgba(0,0,0,.4)); }
#dmgTint { position: fixed; inset: 0; pointer-events: none; opacity: 0; background: radial-gradient(ellipse at 50% 50%, rgba(255,240,150,0) 35%, rgba(255,225,90,.5) 100%); z-index: 4; }
#dmgToggle.dmgOn { background: var(--gold); color: #2b1300; border-color: var(--gold); }`;
  document.head.appendChild(css);
  const hud = document.createElement('div'); hud.id = 'dmgHud'; hud.className = 'card hidden';
  hud.innerHTML = `<div class="r" title="Cart"><span class="ic" aria-label="Cart">🛺</span><div class="bar"><div id="dmgCartFill"></div></div><span class="t" id="dmgCartTxt">0%</span></div>
<div class="r" title="You"><span class="ic" aria-label="You">🧍</span><div class="bar"><div id="dmgYouFill"></div></div><span class="t" id="dmgYouTxt">OK</span></div>
<div class="r" title="Daisy"><span class="ic" aria-label="Daisy">💁</span><div class="bar"><div id="dmgDaisyFill"></div></div><span class="t" id="dmgDaisyTxt">OK</span></div>
<button id="dmgRepair" type="button" hidden>Repair <kbd>R</kbd></button>`;
  $('hud').appendChild(hud);
  const dz = document.createElement('div'); dz.id = 'dmgDizzy'; dz.className = 'hidden'; for (let i = 0; i < 5; i++) { const s = document.createElement('span'); s.textContent = i % 2 ? '⭐' : '💫'; dz.appendChild(s); } document.body.appendChild(dz);
  const tint = document.createElement('div'); tint.id = 'dmgTint'; document.body.appendChild(tint);
  DMG.ui = { hud, dz, tint, cartFill: $('dmgCartFill'), cartTxt: $('dmgCartTxt'), repair: $('dmgRepair'), youFill: $('dmgYouFill'), youTxt: $('dmgYouTxt'), daisyFill: $('dmgDaisyFill'), daisyTxt: $('dmgDaisyTxt') };
  $('dmgRepair').setAttribute('aria-label', 'Repair the cart'); $('dmgRepair').title = 'Repair the cart (R)';
  $('dmgRepair').onclick = () => { audioInit(); dmgRepair(); };
  // the title-screen switch, styled like the voice buttons
  const row = document.createElement('div'); row.className = 'voiceRow'; row.innerHTML = '<span>Slapstick mode</span><button id="dmgToggle" type="button" role="switch"></button><span class="sub" style="flex:1 1 180px">Dents, dizzy stars and yelps. Cartoon only, no blood.</span>';
  document.querySelector('.courseRow').before(row);
  const sync = () => { const b = $('dmgToggle'); b.textContent = 'Damage & injuries: ' + (DMG.on ? 'On' : 'Off'); b.disabled = !ADULT.crashes; b.classList.toggle('dmgOn', DMG.on); b.setAttribute('aria-checked', DMG.on); };
  $('dmgToggle').onclick = () => { if (!ADULT.crashes) return; DMG.on = !DMG.on; try { localStorage.setItem('ccg-damage', DMG.on ? '1' : '0'); } catch (e) {} dmgReset(); sync(); if (DMG.on) audioInit(); };
  sync(); adultApply(); // adultApply greys the switch out while Crashes is off
  addEventListener('keydown', e => { if (e.code === 'KeyR' && !e.repeat && DMG.on && G.state !== 'title' && !G.drinksMenu) dmgRepair(); });
}
function dmgPlace(hud) { // keep the strip in the top-left, clear of the HUD card / chase bar / meter; in Free Drive it sits inside the speed column
  const drive = G.state === 'drive', col = $('hcTL'), dh = $('driveHud');
  if (drive && col && dh) { if (hud.parentNode !== col) col.insertBefore(hud, dh.nextSibling); hud.style.top = ''; return; }
  if (hud.parentNode !== $('hud')) $('hud').appendChild(hud);
  if (hud.classList.contains('dmgClean') || hud.classList.contains('hidden')) return;
  const left = hud.getBoundingClientRect().left; let top = 0, cap = 0, tlSeen = false;
  for (const id of ['tl', 'chaseHud', 'rangeHud', 'meterWrap']) {
    const e = $(id); if (!e || e.classList.contains('hidden')) continue; const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = e.getBoundingClientRect(); if (!r.width || r.top > innerHeight * .45) continue;
    if (id === 'tl') { tlSeen = true; cap = Math.max(150, r.width); top = Math.max(top, r.bottom + 4); continue; } // never wider than the card above it, so it can't run under the right-hand card
    if (r.right > left && r.left < left + 300) { const room = r.left - left - 8; if (room >= 130) cap = cap ? Math.min(cap, room) : room; else top = Math.max(top, r.bottom + 6); } // squeeze in beside it if there is room, else sit just below it
  }
  const tight = !tlSeen && top > 0; // pushed below a full-width bar (chase): icons and bars only, narrow, so it stays out of the middle
  hud.classList.toggle('dmgTight', tight); { const w = Math.min(tight ? Math.min(300, innerWidth * .38) : 1e9, cap || 1e9); hud.style.maxWidth = w < 1e9 ? Math.round(w) + 'px' : ''; }
  hud.style.top = top ? Math.round(top) + 'px' : '';
}
function dmgFrame(dt) { // once per frame, after the camera is set: visuals, HUD and the injured-camera wobble
  if (!DMG.ui) dmgBuildUI();
  const U = DMG.ui, P0 = DMG.parts;
  if (!DMG.on) { // switched off: put everything back (only happens on the title screen)
    if (!U.hud.classList.contains('hidden')) { U.hud.classList.add('hidden'); U.dz.classList.add('hidden'); U.tint.style.opacity = 0; if (P0) { dmgApplyCart(true); P0.smokeP.concat(P0.sparkP).forEach(p => p.s.visible = false); P0.starsD.concat(P0.starsP).forEach(s => s.visible = false); P0.bandage.visible = P0.ice.visible = false; P0.skin.forEach((m, i) => m.color.copy(P0.skin0[i])); } }
    return;
  }
  const P = dmgInitParts(), now = performance.now() / 1000, W = DMG.who, inGame = G.state !== 'title';
  for (const k in W) { const w = W[k]; w.stars = Math.max(0, w.stars - dt); w.ice = Math.max(0, w.ice - dt); w.lvl = Math.max(0, w.lvl - dt * .6); }
  dmgApplyCart(false);
  const d = DMG.cart, vis = cart.group.visible && inGame;
  // wobbly wheel, a sagging corner when it falls off
  if (d >= 50 && d < 85 && vis) { const wob = Math.sin(now * (6 + Math.abs(cart.v) * .3)) * .3 * clamp(d / 70, 0, 1); cart.wheels[0].rotation.z = wob; cart.wheels[0].rotation.y = wob * .5; } else if (cart.wheels[0].rotation.z) { cart.wheels[0].rotation.z = 0; cart.wheels[0].rotation.y = 0; }
  if (d >= 85 && vis && G.state === 'drive' && !DRV.boat) { cart.group.rotation.z -= .08; cart.group.rotation.x += .05; }
  // smoke (from 40%) then sparks (from 80%)
  if (vis && d >= 40) { DMG.emit += dt * (4 + (d - 40) * .25); while (DMG.emit > 1) { DMG.emit--; dmgSpawnSmoke(P, d / 100); } }
  if (vis && d >= 80) { DMG.emitS += dt * (6 + (d - 80) * .6 + Math.abs(cart.v) * .1); while (DMG.emitS > 1) { DMG.emitS--; dmgSpawnSpark(P); } }
  for (const p of P.smokeP) { if (p.life <= 0) continue; p.life -= dt; const a = 1 - p.life / p.max; p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(.5 + a * 1.6); p.s.material.opacity = Math.max(0, (1 - a) * .6 * Math.min(1, a * 8)); if (p.life <= 0) p.s.visible = false; }
  for (const p of P.sparkP) { if (p.life <= 0) continue; p.life -= dt; p.v.y -= 9 * dt; p.s.position.addScaledVector(p.v, dt); p.s.material.opacity = clamp(p.life / p.max * 1.5, 0, 1); if (p.life <= 0) p.s.visible = false; }
  // dizzy stars over Daisy's head and over the driver's seat (third person); a screen overlay covers first person
  const hp = new V3(); cart.girl.userData.head.getWorldPosition(hp); hp.y += .2;
  dmgOrbit(P.starsD, hp, vis && W.daisy.stars > 0, now, .2, .17);
  const seat = new V3(.3, 1.82, -.05); cart.group.localToWorld(seat);
  const firstPerson = G.state === 'chase' || (G.state === 'drive' && (DRV.camMode === 'seat' || !!DRV.eject));
  dmgOrbit(P.starsP, seat, vis && W.player.stars > 0 && G.state === 'drive' && !firstPerson, now, .26, .22);
  // Daisy's first aid and bruise tint
  P.bandage.visible = W.daisy.lvl >= 18; P.ice.visible = W.daisy.lvl >= 45;
  const bru = clamp(W.daisy.lvl / 100, 0, 1) * .5; P.skin.forEach((m, i) => m.color.copy(P.skin0[i]).lerp(new THREE.Color(0x9a6aa8), bru));
  // HUD
  U.hud.classList.toggle('hidden', !inGame || G.state === 'card');
  if (inGame) {
    // touch: the meter only shows for ~4s after something changes (hit, run-over, crash, heal), then fades out
    const tot = d + W.player.lvl + W.daisy.lvl, last = DMG.lastTot == null ? tot : DMG.lastTot; // show on new damage or a real heal, not the slow natural recovery
    if (tot > last + .5 || tot < last - 5 || DMG.broken !== DMG.lastBroken) { DMG.hudAt = performance.now(); DMG.lastTot = tot; DMG.lastBroken = DMG.broken; } else if (tot < last) DMG.lastTot = tot;
    const clean = tot < 1 && !DMG.broken && d <= 0; // nothing hurt: no indicator at all; otherwise slim bars, opened for ~3.5 s after each change
    U.hud.classList.toggle('dmgClean', clean); U.hud.classList.toggle('dmgOpen', !clean && performance.now() - (DMG.hudAt || 0) < 3500); U.hud.classList.toggle('dmgBroke', DMG.broken);
    dmgPlace(U.hud);
    U.cartFill.style.width = d + '%'; U.cartTxt.textContent = DMG.broken ? 'BROKEN' : Math.round(d) + '%'; U.repair.hidden = d <= 0; U.hud.classList.toggle('dmgRep', d > 0);
    const ic = w => (w.lvl >= 15 ? '🩹' : '') + (w.ice > 0 ? '🧊' : '') + (w.lvl >= 40 ? '🩼' : '') + (w.stars > 0 ? '💫' : '');
    U.youFill.style.width = W.player.lvl + '%'; U.youTxt.textContent = dmgLevel(W.player.lvl) + ' ' + ic(W.player);
    U.daisyFill.style.width = W.daisy.lvl + '%'; U.daisyTxt.textContent = dmgLevel(W.daisy.lvl) + ' ' + ic(W.daisy);
  }
  const dz = W.player.stars > 0 && inGame && firstPerson; U.dz.classList.toggle('hidden', !dz);
  if (dz) Array.from(U.dz.children).forEach((s, i) => { const a = now * 3.4 + i * 1.256; s.style.left = (50 + Math.cos(a) * 24) + 'vw'; s.style.top = (8 + Math.sin(a) * 4) + 'vh'; s.style.opacity = clamp(W.player.stars, 0, 1); });
  DMG.flash = Math.max(0, DMG.flash - dt * 1.8); U.tint.style.opacity = Math.max(DMG.flash * .8 * flashK(), clamp((W.player.lvl - 40) / 120, 0, .35) * (.7 + .3 * Math.sin(now * 3)));
  // the injured player's view: a limping bob and a woozy tilt (applied to the camera object only, so nothing accumulates)
  const pl = W.player.lvl;
  if (pl >= 10 && (firstPerson || G.state === 'drive')) {
    const sev = clamp(pl / 100, 0, 1), moving = G.state === 'chase' ? ((keys.KeyW || keys.ArrowUp || keys.KeyS || keys.KeyA || keys.KeyD) ? 1 : 0) : clamp(Math.abs(cart.v) / 10, 0, 1), fp = firstPerson ? 1 : .35;
    const rm = shakeK(); // reduce motion: a quarter of the limp, tilt and sway
    camera.rotation.z += (Math.sin(now * 5.2) * .035 * sev * moving + (W.player.stars > 0 ? Math.sin(now * 1.7) * .07 : 0)) * fp * rm;
    camera.position.y += Math.sin(now * 10.4) * .06 * sev * moving * fp * rm;
    if (W.player.stars > 0) camera.rotation.x += Math.sin(now * 1.3) * .03 * fp * rm;
  }
}
