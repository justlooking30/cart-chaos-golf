'use strict';
// The secret island, the visit: landing, the welcome scene (Flo, Island Paul and the lei), playing Lava Lagoon with Flo as the cheerful
// host, the lock on leaving until the hole is done, the Goals unlock (Aloha) and flying home. The world itself is in island.js.
//
// Flow: Free Drive -> fly over the crater and down at the lagoon island -> siBegin() fades out, loads the island hole in Free Drive
// mode (G.state stays 'drive': you can drive and swim round the island) and plays the landing and welcome scene -> "Tee off" starts the
// hole (G.secret, state 'aim', Flo's cart does the congratulating) -> holing out gives the card, the Goals unlock and the cart cosmetics
// -> "Fly home" (locked until then) loads Free Drive again and takes off. Exit to title always works (siExitTitle).
// Test hooks: window.SIP (the visit), siBegin(), siStartHole(), siFlyHome().

/* ---------------- Lines (every one is recorded: tools/flo_lines.json for Flo, tools/paul_lines.json for Island Paul) ---------------- */
const FLO_LINES = {
  hi: 'Aloha! You flew all the way out here? Welcome to Lava Lagoon!',
  meet: "I'm Flo. Yes, Daisy's sister. No, I do not drive nearly as fast as she does.",
  hold: 'Hold still, this is the best part.',
  lei: 'There! A real flower lei, picked this morning. Very hard to get past customs.',
  rule: 'House rule: nobody leaves this island without finishing the hole.',
  tee: 'The tee is right over there. Mind the lagoon, it loves golf balls.',
  back: 'Welcome back! The hole is all yours, no pressure.',
  locked: ['Not so fast! Finish the hole first.', 'Aloha means hello and goodbye, but only after the hole!', 'The volcano says you cannot leave yet. Finish the hole!'],
  good: ['Nice shot! Aloha, golfer!', 'Ooh, that one is going to make the volcano jealous.', 'Beautiful! Even the palm trees are clapping.', 'Smooth swing! Coconut water is on the house.'],
  great: ['Wow! The whole lagoon just gasped!', 'Spectacular! I am telling every coconut crab I know.'],
  bad: ['Oops! The lagoon says thank you for the ball.', 'Do not worry, the fish were getting hungry.', 'Oh no! A sea turtle just borrowed your ball.', 'Shake it off! The volcano has had worse days.'],
  holed: ['You did it! Lava Lagoon is yours!', 'The volcano is doing a little happy dance! Aloha, champion!'],
  bye: ['You can fly home any time. Tell Daisy I still have her sunglasses!', 'Come back soon! The lagoon will miss you.'],
  fly: 'Wings out, golfer! Fly safe!',
};
const IPAUL_LINES = {
  hi: 'Aloha. Yes, it is me. No, I do not know how I got here either.',
  land: 'Splendid landing. Though I do prefer runways without coconuts.',
  shirt: 'Flo made me wear this shirt. I find it rather liberating.',
  hole: 'A par three over a lagoon. Positively civilised.',
  lei: 'Lovely lei. It suits you better than it suits me.',
  good: 'Marvellous! I would clap, but I am holding a coconut.',
  holed: 'Bravo! I shall write a postcard to the Queen.',
  bye: 'Safe travels, old chap. Mind the pigeons.',
};
const FLO_ALL = new Set(Object.values(FLO_LINES).flat()), RIDE_ALL = new Set(Object.values(RIDE_LINES).flat());

/* ---------------- State ---------------- */
const SIP = { phase: '', t: 0, script: false, lock: true, play: false, leiOn: false, leiK: 0, leiShow: 0, figs: null, prev: null, lastLock: 0, said: 0, flo: null, ip: null, skip: false, prevLook: null };
const siFrozen = () => SIP.phase === 'glide' || SIP.phase === 'roll' || SIP.phase === 'greet' || SIP.phase === 'walk' || SIP.phase === 'tocart' || SIP.phase === 'fadeout';
const siLocked = () => SI.on && !SI.done && !SIP.holed; // on the island, the hole not yet done (once you have done it, ever, you are free to go)
try { SIP.leiOn = false; } catch (e) {}

/* ---------------- Voices: Flo's recorded pack stands in for Daisy's whenever Flo is the one speaking ---------------- */
{
  const baseSpeak = speak, baseSay = say;
  speak = function (text, mood, force) {
    if (!(G.secret || SIP.floNow)) return baseSpeak(text, mood, force);
    const d = daisyVoice; daisyVoice = 'flo'; loadVoicePack('flo');
    try { return baseSpeak(text, mood, force); } finally { daisyVoice = d; }
  };
  say = function (text, secs, angry) { // on the island Daisy's drive-by quips would have no recording: Flo congratulates instead
    if (SI.on && !G.secret && RIDE_ALL.has(text)) return; // (no ride chatter on the island itself; Daisy's drink lines and everything else still go through)
    if (G.secret && !FLO_ALL.has(text)) text = pick(FLO_LINES.good);
    return baseSay(text, secs, angry);
  };
}
function floSay(text, secs = 3.4, angry = false) {
  SIP.who = 'Flo · Island Host'; SIP.floNow = true; loadVoicePack('flo'); bubble.text = text; bubble.until = performance.now() / 1000 + secs; bubble.angry = angry;
  try { speak(text, angry ? 'angry' : 'happy'); } finally { SIP.floNow = false; }
}
function ipSay(text, secs = 3.4) {
  SIP.who = 'Island Paul'; loadPaulVoice(); bubble.text = text; bubble.until = performance.now() / 1000 + secs; bubble.angry = false; speakPaul(text);
}
const lineSecs = t => Math.max(2.2, t.length * .058 + .4);

/* ---------------- Characters: Flo (Daisy's rig, new look) and Island Paul (Paul's rig, aloha shirt and straw hat) ---------------- */
function siTex(draw, w = 256, h = 256) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function siFlower(g, x, y, r, col, rot = 0) { // a five-petal hibiscus with a pale throat and a bright centre
  for (let i = 0; i < 5; i++) { const a = rot + i / 5 * 6.283; g.fillStyle = col; g.beginPath(); g.ellipse(x + Math.cos(a) * r * .55, y + Math.sin(a) * r * .55, r * .55, r * .38, a, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,240,200,.9)'; g.beginPath(); g.arc(x, y, r * .28, 0, 7); g.fill(); g.fillStyle = '#ffd23a'; g.beginPath(); g.arc(x, y, r * .1, 0, 7); g.fill();
}
const FLO_TOP = () => siTex((g, w, h) => { g.fillStyle = '#16a3a8'; g.fillRect(0, 0, w, h); const r = rng(5); for (let i = 0; i < 14; i++) { g.fillStyle = '#0d7f80'; g.beginPath(); g.ellipse(r() * w, r() * h, 22, 8, r() * 3, 0, 7); g.fill(); } for (let i = 0; i < 9; i++) siFlower(g, r() * w, r() * h, 20 + r() * 8, ['#ff5a7d', '#ffb02e', '#ffffff', '#ff7bd0'][i % 4], r() * 6); });
const IP_SHIRT = () => siTex((g, w, h) => { g.fillStyle = '#fff3d6'; g.fillRect(0, 0, w, h); const r = rng(9); for (let i = 0; i < 12; i++) { g.fillStyle = '#2b9a5a'; g.beginPath(); g.ellipse(r() * w, r() * h, 26, 9, r() * 3, 0, 7); g.fill(); } for (let i = 0; i < 10; i++) siFlower(g, r() * w, r() * h, 22 + r() * 8, ['#e8452c', '#ff8f1f', '#2a74c8', '#e8452c'][i % 4], r() * 6); });
function siRecolour(root, kind, on) { // kind 'flo' on Daisy's materials, 'paul' on Paul's; on=false puts everything back
  root.traverse(o => {
    if (!o.isMesh) return; const m = o.material, n = (m && m.name) || ''; let rule = null;
    if (kind === 'flo') {
      if (/ponytail/i.test(n)) rule = { color: 0x8e2a1e, map: null };
      else if (/tank/i.test(n)) rule = { color: 0xffffff, map: 'FLO_TOP' };
      else if (/pleated|skirt/i.test(n)) rule = { color: 0xff8f5c, map: null };
      else if (/tennis/i.test(n)) rule = { color: 0xd9b27a, map: null };
      else if (/visor|sunglass/i.test(n)) rule = { hide: true };
    } else {
      if (/polo/i.test(n)) rule = { color: 0xffffff, map: 'IP_SHIRT' };
      else if (/cap|PaulCap/i.test(n) || /cap/i.test(o.name)) rule = { hide: true };
      else if (/trouser|short_2/i.test(n)) rule = { color: 0xe9d7a8, map: null };
    }
    if (!rule) return;
    if (!m.userData.orig) m.userData.orig = { map: m.map, color: m.color.getHex(), vis: o.visible };
    if (!on) { m.map = m.userData.orig.map; m.color.setHex(m.userData.orig.color); o.visible = m.userData.orig.vis; m.needsUpdate = true; return; }
    if (rule.hide) { o.visible = false; return; }
    m.color.copy(lin(rule.color)); m.map = rule.map ? (SIP.tex[rule.map] || (SIP.tex[rule.map] = rule.map === 'FLO_TOP' ? FLO_TOP() : IP_SHIRT())) : null; m.needsUpdate = true;
  });
}
SIP.tex = {};
function siStrawHat() { // a cartoon sun hat: a rounded crown that wraps the head, a gently drooping brim, a red band; it hangs off the head bone so it turns and bobs with him
  const g = new THREE.Group(), straw = M(lin(0xe2c46a), { roughness: .95, side: THREE.DoubleSide }), band = M(lin(0xd23a2a), { roughness: .8 });
  const crownP = [[0, .125], [.045, .122], [.082, .105], [.108, .072], [.116, .03], [.118, 0], [.0, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  const crown = new THREE.Mesh(new THREE.LatheGeometry(crownP, 28), straw); crown.position.y = .0; g.add(crown);
  const brimP = [[.112, .004], [.17, -.004], [.225, -.022], [.232, -.03], [.225, -.034], [.17, -.014], [.112, -.01]].map(([x, y]) => new THREE.Vector2(x, y));
  const brim = new THREE.Mesh(new THREE.LatheGeometry(brimP, 36), straw); brim.scale.set(1, 1, 1.1); g.add(brim);
  const rib = new THREE.Mesh(new THREE.CylinderGeometry(.1215, .1235, .03, 28, 1, true), band); rib.position.y = .02; g.add(rib);
  g.position.set(0, .078, -.012); g.rotation.x = -.08; g.scale.setScalar(.92); return g; // (just above the brow, tipped back a hair so the face stays in the light)
}
function siHairFlower() { // a hibiscus tucked behind the ear
  const g = new THREE.Group(), pet = M(lin(0xff4f86), { roughness: .6 });
  for (let i = 0; i < 5; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(.026, 10, 8), pet); p.scale.set(1, .35, 1.2); const a = i / 5 * 6.283; p.position.set(Math.cos(a) * .025, 0, Math.sin(a) * .025); p.rotation.y = -a; g.add(p); }
  const c = new THREE.Mesh(new THREE.SphereGeometry(.012, 8, 6), M(lin(0xffd23a))); c.position.y = .008; g.add(c); g.position.set(.095, .05, .01); g.rotation.z = -1.1; return g;
}
function siSarong() { // a floral wrap skirt over her stand-in's legs, for the standing Flo
  const prof = [[0, 0], [.205, 0], [.23, -.1], [.27, -.3], [.31, -.48], [0, -.48]].map(([x, y]) => new THREE.Vector2(x, y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), new THREE.MeshStandardMaterial({ map: FLO_TOP(), roughness: .9, side: THREE.DoubleSide })); m.scale.z = .8; m.position.y = .98; m.castShadow = true; return m;
}
function siTunic(tex) { // the longer top: a flared floral blouse from the chest down over the skirt's waistband, so no midriff shows in any pose (it rides the spine, so it follows every lean)
  const prof = [[0, -.13], [.2, -.13], [.192, -.02], [.194, .06], [.188, .15], [.178, .27], [.15, .31], [0, .31]].map(([x, y]) => new THREE.Vector2(x, y)); // (the hem stays inside the skirt's flare, so the two never share a surface: no z-fighting seam)
  const m = new THREE.Mesh(new THREE.LatheGeometry(prof, 28), new THREE.MeshStandardMaterial({ map: tex, roughness: .9, side: THREE.DoubleSide })); m.scale.z = .88; m.position.y = .0; m.castShadow = true; m.name = 'tunic'; return m;
}
function siMakeFigs() {
  if (SIP.figs) return SIP.figs;
  const flo = makeGirl(), ip = makeGuy(), figs = { flo, ip, floCfg: Object.assign({}, DAISY, { glb: null, modelRequested: false }), ipCfg: Object.assign({}, PAUL, { glb: null, modelRequested: false }), ready: 0 };
  for (const f of [flo, ip]) { f.visible = false; f.userData.standing = true; scene.add(f); }
  flo.userData.head.add(siHairFlower()); flo.userData.pelvis.add(siSarong()); flo.userData.spine.add(siTunic(FLO_TOP())); ip.userData.head.add(siStrawHat());
  const load = (fig, cfg, kind) => { // a second copy of the character model, parsed from the same file, then recoloured
    const key = cfg.GLB_URL.replace(/^.*\//, '').replace(/\.glb$/, ''); if (!THREE.GLTFLoader) return;
    const s = document.createElement('script'); s.src = cfg.GLB_URL + '.js';
    s.onload = () => { const b64 = (window.CCG_MODELS || {})[key]; if (!b64) return; const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i); delete window.CCG_MODELS[key];
      new THREE.GLTFLoader().parse(buf.buffer, '', gltf => { try { glbAttach(fig, cfg, gltf.scene); siRecolour(gltf.scene, kind, true); figs.ready++; } catch (e) { console.warn('island figure model not used:', e && e.message); } }, () => {}); };
    document.head.appendChild(s);
  };
  load(flo, figs.floCfg, 'flo'); load(ip, figs.ipCfg, 'paul');
  return (SIP.figs = figs);
}
function siFloLook(on) { // Daisy's cart girl wears Flo's look while Flo is the one who drives up after your shots
  if (on === !!SIP.floLook) return; const g = DAISY.glb; SIP.floLook = on; if (!g) return;
  siRecolour(g.root, 'flo', on); const hat = cart.girl.userData.head;
  if (on) { SIP.cgFlower = siHairFlower(); hat.add(SIP.cgFlower); } else if (SIP.cgFlower) { hat.remove(SIP.cgFlower); SIP.cgFlower = null; }
}
function siFigPose(fig, cfg, mode, t, ctx, over) { // (over: arm overrides such as the wave, applied BEFORE the model's bones copy the pose, or the model never shows them)
  poseGirl(fig, mode, t, ctx); if (over) over();
  const now = clock.elapsedTime, u = fig.userData, dt = Math.min(.1, Math.max(0, now - (u.siArmT || now))); u.siArmT = now; // arms ease between poses (rest, wave, both up for the lei) instead of snapping
  const k = 1 - Math.exp(-dt * 6), cur = u.siArm || (u.siArm = []); let j = 0;
  for (const a of u.arms) for (const b of [a.sh, a.elbow]) { const q = new THREE.Quaternion().setFromEuler(b.rotation), p = cur[j]; if (!p) cur[j] = q.clone(); else { p.slerp(q, k); b.quaternion.copy(p); } j++; }
  glbSync(fig, cfg);
}
function siWave(fig, now) { const A = fig.userData.arms[1]; A.sh.rotation.set(-.2, 0, 2.55 + Math.sin(now * 6) * .12); A.elbow.rotation.set(-.4 + Math.sin(now * 9) * .35, 0, 0); } // an arm up and waving, after poseGirl

/* ---------------- The lei: a ring of hibiscus on the camera (first person) and a chip on the HUD ---------------- */
function siBuildLei() {
  if (SIP.lei) return SIP.lei; scene.add(camera);
  const grp = new THREE.Group(), cols = ['#ff4f86', '#ff9a2e', '#fff3d6', '#ff6fd0', '#ffd23a'], mats = cols.map((c, k) => new THREE.MeshBasicMaterial({ map: siTex((g, w, h) => { g.clearRect(0, 0, w, h); siFlower(g, w / 2, h / 2, w * .4, c, k); }, 64, 64), transparent: true, depthTest: false, fog: false }));
  mats.forEach(m => { m.map.wrapS = m.map.wrapT = THREE.ClampToEdgeWrapping; });
  const leaf = new THREE.MeshBasicMaterial({ color: 0x2f9a45, depthTest: false, fog: false }), N = 30, geo = new THREE.PlaneGeometry(1, 1), leafGeo = new THREE.CircleGeometry(.5, 8);
  for (let i = 0; i < N; i++) { const t = i / (N - 1); const l = new THREE.Mesh(leafGeo, leaf); l.userData.t = t; l.userData.leaf = true; l.scale.set(.1, .05, 1); l.renderOrder = 998; grp.add(l); const f = new THREE.Mesh(geo, mats[i % 5]); f.userData.t = t; f.scale.set(.095, .095, 1); f.renderOrder = 999; grp.add(f); }
  grp.visible = false; camera.add(grp); return (SIP.lei = grp);
}
function siLeiUpdate(dt) { // k: 0 off screen above, 1 resting round the neck at the bottom of the view
  const want = SIP.leiOn && SIP.leiShow > 0 ? 1 : 0; SIP.leiK += clamp(want - SIP.leiK, -dt * 1.6, dt * .6); const grp = siBuildLei();
  grp.visible = SIP.leiK > .01; if (!grp.visible) return;
  const k = SIP.leiK, e = k * k * (3 - 2 * k), sway = Math.sin(performance.now() / 1000 * 1.7) * .006, hw = Math.min(.52, Math.max(.2, camera.aspect * .3)), now = performance.now() / 1000;
  grp.children.forEach(c => { const t = c.userData.t, u = t * 2 - 1, x = u * hw + sway, y = lerp(.62, -.5 + .56 * u * u, e) + (c.userData.leaf ? -.012 : 0) + Math.sin(now * 1.3 + t * 9) * .003; c.position.set(x, y, -.7 + (c.userData.leaf ? .002 : 0)); c.rotation.z = u * .5 + (c.userData.leaf ? 1 : 0); });
}
function siLeiChip(on) { const c = $('isleLei'); if (c) c.hidden = !on; }

/* ---------------- Cart cosmetics: a lei over the dashboard and a hula figure that sways with the road ---------------- */
function siCosmetics() {
  const own = chDone('aloha'); if (!own) { if (SIP.deco) SIP.deco.visible = false; return; }
  if (!SIP.deco) {
    const g = new THREE.Group(), cols = [0xff4f86, 0xff9a2e, 0xfff3d6, 0xff6fd0, 0xffd23a];
    for (let i = 0; i < 17; i++) { const u = i / 16 * 2 - 1, f = new THREE.Mesh(new THREE.SphereGeometry(.052, 8, 6), M(lin(cols[i % 5]), { roughness: .6 })); f.scale.set(1, .75, 1); f.position.set(u * .6, 1.93 - .2 * (1 - u * u), 1.04 - .05 * u * u); g.add(f); } // a garland hung from the roof's front edge
    const hula = new THREE.Group(); hula.position.set(-.3, 1.1, .6); hula.scale.setScalar(1.1);
    const skirt = new THREE.Mesh(new THREE.ConeGeometry(.075, .13, 10, 1, true), M(lin(0xf2c14a), { roughness: .95, side: THREE.DoubleSide })); skirt.position.y = .07; skirt.rotation.x = Math.PI; hula.add(skirt);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(.03, .04, .1, 8), M(lin(0xd9a06a))); body.position.y = .17; hula.add(body);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(.043, .043, .04, 8), M(lin(0xff4f86))); top.position.y = .19; hula.add(top);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.032, 10, 8), M(lin(0xd9a06a))); head.position.y = .255; hula.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(.036, 10, 8, 0, 6.283, 0, 1.6), M(lin(0x2a1a12))); hair.position.y = .262; hula.add(hair);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, .02, 12), M(lin(0x3a2a1c))); base.position.y = .01; hula.add(base); hula.userData.sk = skirt; g.add(hula); g.userData.hula = hula;
    cart.group.add(g); SIP.deco = g;
  }
  SIP.deco.visible = true; const h = SIP.deco.userData.hula, now = performance.now() / 1000; h.rotation.z = Math.sin(now * 5) * (.12 + Math.min(.4, Math.abs(cart.v) * .03)); h.userData.sk.rotation.z = Math.sin(now * 5 + 1) * .2; // sway, more on the move
}

/* ---------------- HUD: Tee off, Fly home (locked until the hole is done), Menu while playing, Skip during the scene ---------------- */
{
  const css = document.createElement('style');
  css.textContent = `
#isleBar { position: fixed; left: 50%; top: max(8px, env(safe-area-inset-top)); transform: translateX(-50%); z-index: 8; display: none; gap: 8px; flex-wrap: wrap; justify-content: center; max-width: calc(100vw - 16px); pointer-events: none; }
#isleBar.on { display: flex; }
#isleBar button, #isleBar .chip { pointer-events: auto; min-height: 40px; padding: 0 14px; border-radius: 20px; border: 1px solid rgba(255,255,255,.4); background: linear-gradient(180deg, rgba(255,150,80,.92), rgba(224,86,70,.92)); color: #fff; font: 800 14px var(--display, system-ui); display: inline-flex; align-items: center; gap: 6px; cursor: pointer; text-shadow: 0 1px 2px rgba(0,0,0,.4); }
#isleBar button.lock { background: rgba(40,60,66,.85); }
#isleBar button.go { background: linear-gradient(180deg, #3ed8b0, #12a18a); }
#isleBar .chip { cursor: default; background: rgba(255,255,255,.88); color: #7a2340; text-shadow: none; }
#isleBar [hidden] { display: none; }
#isleMenuPop { position: fixed; inset: 0; z-index: 60; display: none; align-items: center; justify-content: center; background: rgba(8,24,30,.55); }
#isleMenuPop.on { display: flex; }
#isleMenuPop .box { background: #fff8ea; color: #3a2a1c; border-radius: 18px; padding: 18px 22px; display: flex; flex-direction: column; gap: 10px; min-width: 240px; font: 700 16px var(--display, system-ui); text-align: center; }
#isleMenuPop button { min-height: 46px; border-radius: 14px; border: 0; font: 800 16px var(--display, system-ui); cursor: pointer; background: #12a18a; color: #fff; }
#isleMenuPop button.alt { background: #e6d8b8; color: #3a2a1c; }
#isleSkip { position: fixed; right: max(12px, env(safe-area-inset-right)); bottom: max(16px, env(safe-area-inset-bottom)); z-index: 9; display: none; min-height: 40px; padding: 0 16px; border-radius: 20px; border: 1px solid rgba(255,255,255,.5); background: rgba(10,30,36,.7); color: #fff; font: 800 14px var(--display, system-ui); cursor: pointer; }
#isleSkip.on { display: block; }
body.isleScene #hud .card, body.isleScene #drinkBtn { opacity: 0; pointer-events: none; }
body.isleScene #driveHud, body.isleScene .hcBar, body.isleScene #hcBar, body.isleScene #hcHint, body.isleScene #hcLegend { display: none !important; }
body.isleDrinks #isleBar, body.isleDrinks #msg, body.isleDrinks #hcNote, body.isleCard #isleLei { display: none !important; }
body.isleScene #touch, body.isleFoot #touch { visibility: hidden; }
body.isleFoot #driveHud, body.isleFoot .hcBar, body.isleFoot #hcBar, body.isleFoot #hcHint, body.isleFoot #hcLegend { display: none !important; }`;
  document.head.appendChild(css);
  const bar = document.createElement('div'); bar.id = 'isleBar';
  bar.innerHTML = '<span class="chip" id="isleLei" hidden>🌺 Lei</span><button type="button" id="isleTee" class="go">⛳ Tee off</button><button type="button" id="isleFly">✈ Fly home</button><button type="button" id="isleMenu">☰ Menu</button>';
  const pop = document.createElement('div'); pop.id = 'isleMenuPop'; pop.innerHTML = '<div class="box">Lava Lagoon<button type="button" id="isleKeep">Keep playing</button><button type="button" id="isleExit" class="alt">⏏ Exit to title</button></div>';
  const skip = document.createElement('button'); skip.id = 'isleSkip'; skip.type = 'button'; skip.textContent = 'Skip ▶';
  document.body.append(bar, pop, skip);
  $('isleTee').onclick = () => { if (SI.on && G.state === 'drive' && !siFrozen()) siStartHole(); };
  $('isleFly').onclick = () => { if (!SI.on || G.state !== 'drive' || siFrozen()) return; if (siLocked()) siLockedSay(true); else siFlyHome(); };
  $('isleMenu').onclick = () => pop.classList.add('on');
  $('isleKeep').onclick = () => pop.classList.remove('on');
  $('isleExit').onclick = () => { pop.classList.remove('on'); siExitTitle(); };
  skip.onclick = () => { SIP.skip = true; };
  addEventListener('keydown', e => { // Esc in the island's golf opens the little menu (in Free Drive the usual Menu has Exit to title); Space / Enter skip the welcome scene
    if (!SI.on) return;
    if (e.code === 'Escape' && !e.repeat && (G.state !== 'drive' || siFrozen()) && G.state !== 'title' && G.state !== 'card') { e.stopPropagation(); pop.classList.toggle('on'); }
    if ((e.code === 'Space' || e.code === 'Enter') && SIP.phase === 'greet') { e.stopPropagation(); SIP.skip = true; }
  }, true);
  $('dMenu').onclick = () => siExitTitle(); // Free Drive's Menu > Exit to title also tidies the island visit
}
function siLockedSay(force) { // Flo's friendly no
  const now = performance.now(); if (!force && now - SIP.lastLock < 4500) return; SIP.lastLock = now; const t = FLO_LINES.locked[SIP.said++ % FLO_LINES.locked.length];
  floSay(t, 3, true); showMsg('🔒 Not so fast!', 'Finish Lava Lagoon first. Flo says: house rule.', 2.6); sfx.bonk();
}
function siBoostBlocked() { if (!siLocked() || G.state !== 'drive') return false; siLockedSay(false); return true; } // the lock: no boost, so no wings, until the hole is done
{ const baseFS = flightStart; flightStart = function () { if (siLocked()) { siLockedSay(false); return; } if (!SI.seen) { SI.seen = true; try { localStorage.setItem('ccg-isle-seen', '1'); } catch (e) {} setTimeout(() => { try { chToast('A new mystery on your Goals list', '❓ Something is out there over the sea...'); } catch (e) {} }, 3500); } baseFS(); }; }
{ const baseFU = flightUpdate; flightUpdate = function (dt, boost) { if (SIP.script) { FL.t += dt; flWingAnim(dt); return true; } return baseFU(dt, boost); }; } // the landing is scripted: no physics
{ const baseRide = startRide; startRide = function () { return G.secret ? false : baseRide(); }; } // Flo does not give rides across the lagoon
function siGoalView() { // the Goals row: ??? until you have flown once, then the hint, then Aloha
  if (chDone('aloha')) return { icon: '🌺', name: 'Aloha', how: 'You landed on the secret island and finished Lava Lagoon.' };
  if (!SI.seen) return { icon: '❓', name: '???', how: '???', unlock: '', blurb: '' };
  return { icon: '🌋', name: 'Find the secret island', how: 'Smoke on the horizon out over the sea. Fly over the volcano and land on the island behind it.' };
}

/* ---------------- Arrival: fade, land and welcome ---------------- */
function siBegin() { if (SIP.phase || !siFdActive() || G.state !== 'drive') return; loadVoicePack('flo'); loadPaulVoice(); SIP.phase = 'fadeout'; SIP.t = 0; $('fade').style.opacity = 1; }
function siLoadIsle() {
  SIP.prev = { course: G.course, hole: G.hole, scores: G.scores, vsPaul: G.vsPaul, ball: G.ballHidden };
  flightReset(); DRV.boat = false; DRV.air = 0; endFishing(); cart.v = 0;
  loadHole(0, { drive: true, isle: true }); G.ballHidden = true; SIP.holed = false; SIP.leiOn = false; SIP.leiK = 0; SIP.lei && (SIP.lei.visible = false);
  const f = siMakeFigs(); f.flo.visible = f.ip.visible = true;
  cart.pos.set(-4, 14, -92); cart.h = 0; cart.v = 34; cart.vy = 0; cart.group.visible = true; cart.active = 'drive'; seatGirl(); scatterGrass(cart.pos);
  FL.on = true; FL.k = 1; FL.e = 1; flWings.visible = true; FL.p = -.08; FL.s = 34; FL.r = 0; SIP.script = true; SIP.phase = 'glide'; SIP.t = 0; SIP.leiShow = 0;
  f.flo.position.set(9, heightAt(9, 4), 4); f.ip.position.set(14, heightAt(14, 0), 0); f.flo.rotation.y = f.ip.rotation.y = -2.2;
  document.body.classList.add('isleScene'); SI.holeGroup = true; cam.pos.set(cart.pos.x + 7, 12, cart.pos.z - 12); cam.yaw = Math.PI * 1.15; cam.pitch = -.05; cam.roll = 0;
  if (SI.done) { SIP.skipHint = true; }
}
function siCamLook(from, to, dt, rate = 8) { const dx = to.x - from.x, dy = to.y - from.y, dz = to.z - from.z; cam.pos.copy(from); cam.yaw = lerpAngle(cam.yaw, yawTo(dx, dz), Math.min(1, dt * rate)); cam.pitch = lerp(cam.pitch, Math.atan2(dy, Math.hypot(dx, dz)), Math.min(1, dt * rate)); cam.roll = 0; }
const SI_SCRIPT = (() => { // the welcome scene: [time, who, line, secs]; the lei goes on at LEI_AT
  const L = FLO_LINES, P = IPAUL_LINES; let t = 1.6; const out = [], add = (who, text, gap = .5) => { const d = lineSecs(text); out.push({ t, who, text, d }); t += d + gap; }; // (the first line waits for the camera to settle on them)
  add('flo', L.hi, .25); add('flo', L.meet, .25); add('ip', P.hi, .25); add('ip', P.land, .25); add('flo', L.hold, .2); const leiAt = t; t += 2.4; add('flo', L.lei, .25); add('flo', L.rule, .25);
  return { lines: out, leiAt, end: t + .4 };
})();
const SI_SCRIPT_BACK = (() => { let t = 1.6; const out = [], add = (who, text, gap = .5) => { const d = lineSecs(text); out.push({ t, who, text, d }); t += d + gap; }; add('flo', FLO_LINES.back); add('flo', FLO_LINES.tee); return { lines: out, end: t + .2 }; })();

const siFootAt = (c, side = 1.7) => { const fw = cartFwd(), r = new V3(fw.z, 0, -fw.x); const p = c.clone().addScaledVector(r, side).addScaledVector(fw, -.1); p.y = heightAt(p.x, p.z) + 1.65; return p; }; // where you stand after stepping out on the driver's side
function siFacing(fig, pos, dt, rate = 8) { fig.rotation.y = lerpAngle(fig.rotation.y, Math.atan2(pos.x - fig.position.x, pos.z - fig.position.z), Math.min(1, dt * rate)); }
function siStepTo(fig, goal, speed, dt) { const d = new V3(goal.x - fig.position.x, 0, goal.z - fig.position.z), L = d.length(); if (L < .06) return false; d.multiplyScalar(Math.min(1, speed * dt / L)); fig.position.x += d.x; fig.position.z += d.z; fig.position.y = heightAt(fig.position.x, fig.position.z); if (L > 1.3) fig.rotation.y = lerpAngle(fig.rotation.y, Math.atan2(d.x, d.z), Math.min(1, dt * 8)); return L > .25; }
function siGreetTick(dt) {
  const f = siMakeFigs(), S = SIP.back ? SI_SCRIPT_BACK : SI_SCRIPT, now = performance.now() / 1000, t = SIP.t; if (SIP.skip) { SIP.t = t > S.end ? t : S.end; SIP.skip = false; }
  const c = cart.pos, fwd = cartFwd(), right = new V3(fwd.z, 0, -fwd.x), P = siFootAt(c); // you have stepped out of the cart: Flo and Island Paul stand ahead of you, facing you
  const leiNear = !SIP.back && t >= S.leiAt - 1.6 && t < S.leiAt + 1.8;
  // side by side at the same distance, with a gap that keeps both fully in frame and clear of each other: a portrait phone gets them a little farther back, a wide screen a little closer
  const portrait = camera.aspect < 1, D = portrait ? 3.5 : 2.8, w = portrait ? .42 : .8, floGoal = new V3().copy(P).addScaledVector(fwd, D).addScaledVector(right, .3 - w), ipGoal = new V3().copy(P).addScaledVector(fwd, D).addScaledVector(right, .3 + w);
  if (!SIP.placed) { // they are already there when the scene opens, and the camera is already on them
    SIP.placed = true; for (const [g, goal] of [[f.flo, floGoal], [f.ip, ipGoal]]) { g.position.copy(goal); g.position.y = heightAt(goal.x, goal.z); siFacing(g, P, 1, 99); }
    const l0 = floGoal.clone().lerp(ipGoal, .5); l0.y += 1.3; const dx = l0.x - P.x, dy = l0.y - P.y, dz = l0.z - P.z; cam.pos.copy(P); cam.yaw = yawTo(dx, dz); cam.pitch = Math.atan2(dy, Math.hypot(dx, dz)); cam.roll = 0;
  }
  const pax = paxFig(); pax.visible = t >= 1.6; // (the passenger's waving arm is hidden while the camera is still next to the seat)
  const walkF = siStepTo(f.flo, floGoal, 3.2, dt), walkP = siStepTo(f.ip, ipGoal, 2.8, dt);
  if (!walkF || f.flo.position.distanceTo(floGoal) < 1.3) siFacing(f.flo, P, dt, 12); if (!walkP || f.ip.position.distanceTo(ipGoal) < 1.3) siFacing(f.ip, P, dt, 12); // face you as soon as they are close
  for (const l of S.lines) if (!l.done && t >= l.t) { l.done = true; if (l.who === 'flo') floSay(l.text, l.d + .3); else ipSay(l.text, l.d + .3); }
  const talking = S.lines.find(l => l.done && t < l.t + l.d);
  if (!SIP.back && t >= S.leiAt && !SIP.leiOn) { SIP.leiOn = true; SIP.leiShow = 1; siLeiChip(true); sfx.cheer(); tone(880, .3, 'sine', .08, 0, .05); }
  poseGirl(paxFig(), 'wave', now, {}); // the passenger waves to her sister
  siFigPose(f.flo, f.floCfg, walkF ? 'walk' : 'stand', t, {}, () => {
    if (!walkF && t < S.leiAt - 1.6) siWave(f.flo, now);
    if (!walkF && leiNear) { const A = f.flo.userData.arms; for (const a of A) { a.sh.rotation.set(-2.1, 0, a === A[1] ? .35 : -.35); a.elbow.rotation.set(-.6, 0, 0); } } // both hands up to lower the lei over your head
  });
  siFigPose(f.ip, f.ipCfg, walkP ? 'walk' : 'stand', t, {}, () => { if (!walkP && talking && talking.who === 'ip') siWave(f.ip, now + 1); });
  f.flo.userData.lookT = now; f.flo.userData.lookYaw = 0;
  // camera: from the seat, stepping out to the spot beside the cart, then an eye-level look at the two of them (the cart is behind you, nothing between)
  const seat = new V3(.3, 1.62, -.05).applyEuler(cart.group.rotation).add(c), k = clamp((t - .2) / 1.2, 0, 1), e = k * k * (3 - 2 * k), at = seat.clone().lerp(P, e); at.y += Math.sin(k * Math.PI) * .08;
  const look = f.flo.position.clone().lerp(f.ip.position, .5); look.y += 1.3; siCamLook(P, look, dt, 14);
  SIP.footPos = P.clone(); SIP.leiShow = SIP.leiOn && t < S.leiAt + 2.4 ? 1 : 0.0001;
  if (t >= S.end) { SIP.phase = 'walk'; SIP.t = 0; SIP.walkFrom = P.clone(); pax.visible = true; }
}
const SI_PARK = { flo: [8, -2], ip: [12, -5] }; // where they wait while you tee off
function siWalkTick(dt) { // on foot to the tee; Flo and Island Paul stroll off to their spots beside it (no jump when the scene ends)
  const f = siMakeFigs(), T = new V3(0, heightAt(0, -1) + 1.65, -1), D = 4.6, k = clamp(SIP.t / D, 0, 1), e = k * k * (3 - 2 * k), now = performance.now() / 1000;
  if (SIP.skip) { SIP.skip = false; SIP.t = D; }
  const at = SIP.walkFrom.clone().lerp(T, e); at.y += Math.abs(Math.sin(SIP.t * 5.2)) * .05 * (1 - k);
  const aim = new V3(H.aim[0], 0, H.aim[1]); cam.pos.copy(at); cam.yaw = lerpAngle(cam.yaw, yawTo(aim.x - at.x, aim.z - at.z), Math.min(1, dt * 3)); cam.pitch = lerp(cam.pitch, -.12, Math.min(1, dt * 3)); cam.roll = 0;
  if (!SIP.parkFrom) SIP.parkFrom = { flo: f.flo.position.clone(), ip: f.ip.position.clone() };
  for (const [key, g, cfg] of [['flo', f.flo, f.floCfg], ['ip', f.ip, f.ipCfg]]) {
    const goal = new V3(SI_PARK[key][0], 0, SI_PARK[key][1]), from = SIP.parkFrom[key], sp = Math.max(1.2, Math.hypot(goal.x - from.x, goal.z - from.z) / (D * .8)), moving = siStepTo(g, goal, sp, dt);
    if (!moving) g.rotation.y = lerpAngle(g.rotation.y, -1.6, Math.min(1, dt * 3));
    siFigPose(g, cfg, moving ? 'walk' : 'stand', now, {}, key === 'flo' && !moving ? () => siWave(f.flo, now) : null);
  }
  poseGirl(paxFig(), 'sit', now, {});
  if (k >= 1) siGreetEnd();
}
function siGreetEnd() {
  SIP.parkFrom = null; SIP.phase = 'free'; SIP.script = false; SIP.foot = true; SIP.footPos = new V3(0, heightAt(0, -1) + 1.65, -1); SIP.footYaw = yawTo(H.aim[0], H.aim[1]); $('isleSkip').classList.remove('on'); document.body.classList.remove('isleScene'); document.body.classList.add('isleFoot'); SIP.back = false; SIP.leiShow = 0; bubble.until = 0; PAUL.pb.until = 0;
  const f = siMakeFigs(); f.flo.position.set(8, heightAt(8, -2), -2); f.ip.position.set(12, heightAt(12, -5), -5); f.flo.rotation.y = f.ip.rotation.y = -1.6; poseGirl(paxFig(), 'sit', 0, {});
  showMsg('Lava Lagoon · Par 3', 'Tee off, or fly home after the hole.', 4);
}
function siRollTick(dt) {
  const t = SIP.t, c = cart.pos, f = siMakeFigs();
  if (SIP.phase === 'glide') {
    const D = 2.9, k = clamp(t / D, 0, 1), e = k * k * (3 - 2 * k), gz = -92 + 84 * k, gy = heightAt(-4, gz) + .9;
    cart.pos.set(-4, lerp(15, gy, Math.pow(k, 1.6)), gz); cart.h = 0; FL.on = true; FL.p = lerp(-.1, .02, k);
    cart.group.position.copy(cart.pos); cart.group.rotation.set(-FL.p, cart.h, Math.sin(t * 1.4) * .05 * (1 - k)); poseGirl(paxFig(), 'ride', performance.now() / 1000, { air: true, lat: 0, accel: 0, bump: 0 });
    const want = new V3(c.x + 8.5 - e * 3, c.y + 3.2 - k * 1.4, c.z - 10 + e * 4); cam.pos.lerp(want, Math.min(1, dt * 3)); siCamLook(cam.pos.clone(), c.clone().add(new V3(0, 1, 5)), dt, 5);
    flTrailTick(dt, true); if (SIP.t > .3 && !SIP.said1) { SIP.said1 = true; }
    if (t >= D) { flFold('land'); cart.pos.y = heightAt(cart.pos.x, cart.pos.z); cart.v = 12; sfx.thud(); sfx.thud(); camShake = .5; flTrailTick(0, false); SIP.phase = 'roll'; SIP.t = 0; showMsg('Touchdown! 🌺', 'Lava Lagoon', 1.6); }
  } else {
    cart.v = Math.max(0, cart.v - dt * 11); const f2 = cartFwd(); cart.pos.addScaledVector(f2, cart.v * dt); cart.pos.y = heightAt(cart.pos.x, cart.pos.z);
    DRV.pitch = lerp(DRV.pitch, 0, Math.min(1, dt * 5)); DRV.roll = lerp(DRV.roll, 0, Math.min(1, dt * 5)); cart.group.position.copy(cart.pos); cart.group.rotation.set(DRV.pitch, cart.h, DRV.roll); cart.wheels.forEach(w => w.rotation.x += cart.v * dt / .3);
    poseGirl(paxFig(), 'ride', performance.now() / 1000, { air: false, lat: 0, accel: 0, bump: 0 });
    cam.pos.lerp(new V3(c.x + 6.5, c.y + 2.4, c.z - 7.5), Math.min(1, dt * 2)); siCamLook(cam.pos.clone(), c.clone().add(new V3(0, 1, 3)), dt, 5);
    for (const g of [f.flo, f.ip]) { siFigPose(g, g === f.flo ? f.floCfg : f.ipCfg, 'stand', t, {}); }
    if (cart.v <= .05 && t > .5) { SIP.script = false; SIP.phase = 'greet'; SIP.t = 0; SIP.placed = false; $('isleSkip').classList.add('on'); SIP.back = !!SI.done; SI_SCRIPT.lines.forEach(l => l.done = false); SI_SCRIPT_BACK.lines.forEach(l => l.done = false); SIP.visited = true; SIP.landSaid = false; }
  }
}

/* ---------------- Playing the hole ---------------- */
function siStartHole() {
  if (!SI.on || SIP.play) return; SIP.play = true; G.secret = true; G.course = 'secret'; G.hole = 0; G.scores = []; G.vsPaul = false; G.quick = false; G.enc = null; G.holed = false; G.pickUp = false;
  SIP.foot = false; document.body.classList.remove('isleFoot'); SIP.cartSpot = { x: cart.pos.x, z: cart.pos.z, h: cart.h }; cart.group.visible = false; cart.active = false; cart.v = 0; document.body.classList.remove('driving'); document.body.classList.remove('isleScene'); seatGirl(); siFloLook(true); $('isleSkip').classList.remove('on');
  dmgBetweenHoles(); holeEnv('secret', 0); G.strokes = 0; G.ballHidden = false; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.club = 0; G.aimYaw = yawTo(H.aim[0], H.aim[1]);
  Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); cam.roll = 0; $('driveHud').classList.remove('open');
  const f = siMakeFigs(); f.flo.visible = f.ip.visible = false;
  showMsg('Lava Lagoon', `Par ${H.par} · ${H.length} yds<br>${H.tag}`, 4.5); enterAim(); loadVoicePack('flo');
  setTimeout(() => { if (G.secret && G.state === 'aim' && G.strokes === 0) ipSay(IPAUL_LINES.shirt, 3.2); }, 4800);
}
{ // after a shot Flo is the one who drives up, so every encounter gets Flo's lines, land to spawn on, and no chase
  const baseStart = startEncounter;
  startEncounter = function (type, line) {
    if (!G.secret) return baseStart(type, line);
    const holed = G.holed, bad = type === 'bad', great = !bad && FLO_LINES.great.includes(line) || (!bad && /^NO WAY|best thing|Marry|Legend/.test(line));
    line = holed ? pick(FLO_LINES.holed) : bad ? pick(FLO_LINES.bad) : great ? pick(FLO_LINES.great) : pick(FLO_LINES.good);
    baseStart('good', line);
    const b = G.ball, onGreenSide = b.z > 95, dry = (x, z) => heightAt(x, z) > .5 && surfAt(x, z) !== 'water';
    let stop = null; for (let r = 4; r < 22 && !stop; r += 2) for (let a = 0; a < 12; a++) { const x = b.x + Math.cos(a / 12 * 6.283 + 2.4) * r, z = b.z + Math.sin(a / 12 * 6.283 + 2.4) * r; if (dry(x, z) && Math.hypot(x - H.pin[0], z - H.pin[1]) > 1) { stop = [x, z]; break; } }
    stop = stop || [b.x, b.z]; const spawn = onGreenSide ? [-10, 188] : [46, 12];
    cart.pos.set(spawn[0], heightAt(spawn[0], spawn[1]), spawn[1]); cart.h = Math.atan2(stop[0] - spawn[0], stop[1] - spawn[1]); cart.target.set(stop[0], 0, stop[1]); G.enc.stop = new V3(stop[0], 0, stop[1]);
    if (!bad) { sfx.cheer(); const ip = siMakeFigs().ip; void ip; if (Math.random() < .4) setTimeout(() => { if (G.secret && !G.holed) ipSay(IPAUL_LINES.good, 3); }, 3800); }
  };
}
{ // holing out: the scorecard, Aloha, the way home
  const baseDone = holeDone;
  holeDone = function () { if (!G.secret) return baseDone(); siHoled(); };
}
function siHoled() {
  G.scores[0] = Math.min(G.strokes, H.par + 6); const first = !SI.done; SI.done = true; SIP.holed = true; try { localStorage.setItem('ccg-isle-done', '1'); } catch (e) {} chComplete('aloha');
  const rel = G.scores[0] - H.par; G.state = 'card'; touchMode('none'); sfx.cheer();
  const verdict = G.scores[0] === 1 ? 'A hole in one! The coconuts are going wild.' : rel <= -1 ? 'Under par over a volcano. Flo is making you a plaque.' : rel === 0 ? 'Par! The lagoon lets you leave.' : 'The lagoon got some practice balls. You are free to go!';
  $('cardBody').innerHTML = `<h2>🌺 Lava Lagoon · Aloha!</h2><table class="sc"><tr><th>Hole</th><th>Par</th><th>Score</th></tr><tr><td>1. Lava Lagoon</td><td>${H.par}</td><td class="${rel < 0 ? 'under' : rel > 0 ? 'over' : ''}">${G.scores[0]}</td></tr></table>
    <p>${verdict}</p><p class="sub">${first ? 'Unlocked: <b>Lei &amp; Hula Dashboard</b> for your cart. ' : ''}Wings are unlocked on the island, so you can fly home.</p><button class="go" id="cardBtn">Back to the island</button>`;
  document.body.classList.add('isleCard'); $('card').classList.remove('hidden'); $('cardBtn').onclick = () => { document.body.classList.remove('isleCard'); siBackToIsland(); };
}
function siRestoreRound() { SIP.play = false; G.secret = false; if (SIP.prev) { G.course = SIP.prev.course; G.hole = SIP.prev.hole; G.scores = SIP.prev.scores; G.vsPaul = SIP.prev.vsPaul; } siFloLook(false); }
function siBackToIsland() {
  $('card').classList.add('hidden'); siRestoreRound(); G.state = 'drive'; G.holed = false; G.pickUp = false; G.ballHidden = true; G.enc = null; document.body.classList.add('driving'); document.body.classList.add('isleFoot');
  cart.group.visible = true; cart.active = 'drive'; seatGirl(); cart.pos.set(8, heightAt(8, 176), 176); cart.h = 0; cart.v = 0; cart.vy = 0; DRV.air = 0; DRV.boat = false; touchMode('drive'); bubble.until = 0;
  const P = new V3(0, heightAt(0, 168) + 1.65, 168); SIP.foot = true; SIP.footPos = P; SIP.footYaw = yawTo(1, 6);
  const f = siMakeFigs(); f.flo.visible = f.ip.visible = true; f.flo.position.set(1.8, heightAt(1.8, 171.5), 171.5); f.ip.position.set(-1.2, heightAt(-1.2, 172), 172); siFacing(f.flo, P, 1, 99); siFacing(f.ip, P, 1, 99);
  cam.pos.copy(P); cam.yaw = SIP.footYaw; cam.pitch = -.05; cam.roll = 0; SIP.bye = 1; SIP.byeT = 0;
  showMsg('Aloha! 🌺', 'Fly home when you are ready', 3.5);
}
function siFlyHome() {
  if (!SI.on || siLocked() || SIP.phase === 'out' || SIP.phase === 'tocart') return;
  SIP.wall = performance.now(); // (a wall-clock guard: if the frames crawl, the walk and the fade still finish)
  if (SIP.foot) { SIP.phase = 'tocart'; SIP.t = 0; SIP.walkFrom = (SIP.footPos || cam.pos).clone(); SIP.bye = 0; return; } // walk back to the cart first
  SIP.phase = 'out'; SIP.t = 0; $('fade').style.opacity = 1; floSay(FLO_LINES.fly, 3);
}
function siToCartTick(dt) { // on foot back to the cart, then in
  const seat = new V3(.3, 1.62, -.05).applyEuler(cart.group.rotation).add(cart.pos), D = 2.4, k = clamp(SIP.t / D, 0, 1), e = k * k * (3 - 2 * k), now = performance.now() / 1000, at = SIP.walkFrom.clone().lerp(seat, e); at.y += Math.abs(Math.sin(SIP.t * 5.2)) * .05 * (1 - k);
  cam.pos.copy(at); cam.yaw = lerpAngle(cam.yaw, yawTo(cart.pos.x - at.x, cart.pos.z - at.z), Math.min(1, dt * 4)); cam.pitch = lerp(cam.pitch, -.1, Math.min(1, dt * 3)); cam.roll = 0;
  const f = siMakeFigs(); for (const g of [f.flo, f.ip]) siFigPose(g, g === f.flo ? f.floCfg : f.ipCfg, 'stand', now, {}); siWave(f.flo, now);
  if (k >= 1 || performance.now() - SIP.wall > 8000) { SIP.foot = false; document.body.classList.remove('isleFoot'); SIP.phase = 'out'; SIP.t = 0; SIP.wall = performance.now(); $('fade').style.opacity = 1; floSay(FLO_LINES.fly, 3); }
}
function siLoadHome() {
  DRV.talkT = 14 + Math.random() * 10; DRV.fast = 0;
  flightReset(); loadHole(2, { drive: true }); G.ballHidden = true; G.state = 'drive'; document.body.classList.add('driving'); document.body.classList.remove('isleScene'); document.body.classList.remove('isleFoot'); SIP.foot = false;
  cart.group.visible = true; cart.active = 'drive'; seatGirl(); cart.pos.set(ISLE_FD.lx - 70, H.seaY + 85, ISLE_FD.lz); cart.h = -Math.PI / 2; cart.v = 36; cart.vy = 0; DRV.boat = false; DRV.air = 0; DRV.eject = null;
  scatterGrass(cart.pos); cam.pos.set(cart.pos.x + 9, cart.pos.y + 3, cart.pos.z); flightStart(); SIP.phase = ''; SIP.leiShow = 0; SIP.bye = 0; SIP.script = false; SIP.away = false; touchMode('drive');
  const f = siMakeFigs(); f.flo.visible = f.ip.visible = false; $('fade').style.opacity = 0; showMsg('Aloha! 🌺', 'Fly west to the coast', 3);
}
function siReset() {
  DRV.talkT = 14 + Math.random() * 10; DRV.fast = 0;
  try { paxFig().visible = true; } catch (e) {} // everything back to normal: used by Exit to title and by the flight home
  SIP.foot = false; document.body.classList.remove('isleFoot'); SIP.phase = ''; SIP.script = false; SIP.play = false; SIP.bye = 0; SIP.skip = false; SIP.leiShow = 0; SIP.leiK = 0; SIP.leiOn = false; if (SIP.lei) SIP.lei.visible = false; SIP.back = false;
  if (SIP.prev && G.secret) { G.course = SIP.prev.course; G.hole = SIP.prev.hole; G.scores = SIP.prev.scores; G.vsPaul = SIP.prev.vsPaul; }
  G.secret = false; siFloLook(false); if (SIP.figs) SIP.figs.flo.visible = SIP.figs.ip.visible = false;
  document.body.classList.remove('isleScene'); $('isleSkip').classList.remove('on'); $('isleMenuPop').classList.remove('on'); $('fade').style.opacity = 0; siLeiChip(false);
}
function siExitTitle() { document.body.classList.remove('isleCard', 'isleDrinks'); // Exit to title from anywhere on the island (golf, drive, the welcome scene) goes cleanly to the title screen
  const was = SI.on; siReset(); G.holed = false; G.pickUp = false; G.sim = null; G.enc = null; G.drinksMenu = false; try { hideDrinkMenu(); } catch (e) {} $('meterWrap').classList.add('hidden'); $('card').classList.add('hidden'); $('chaseHud').classList.add('hidden'); $('stealPrompt').classList.add('hidden');
  try { tracerEnd(); } catch (e) {} cart.v = 0; exitDrive(); void was;
}

function siHudLayout() { // runs after updateHud each frame, so the cards, the tip and the banner already have this frame's size
  const bar = $('isleBar'), inDrive = G.state === 'drive', show = SI.on && G.state !== 'title' && !siFrozen() && SIP.phase !== 'out';
  bar.classList.toggle('on', !!show);
  if (show) {
    $('isleTee').hidden = !(inDrive && !SIP.holed); $('isleFly').hidden = !inDrive; $('isleMenu').hidden = (inDrive && !SIP.foot) || G.state === 'card';
    const lk = siLocked(); $('isleFly').classList.toggle('lock', lk); $('isleFly').textContent = lk ? '🔒 Fly home' : '✈ Fly home'; siLeiChip((SIP.leiOn || chDone('aloha')) && SI.on);
  } else if (!SI.on) siLeiChip(false);
  { // what must stay visible: the ball and the pin (screen points); and what is on screen that the bar must not cover
    const pts = []; try { camera.position.copy(cam.pos); camera.rotation.set(cam.pitch, cam.yaw, cam.roll); camera.updateMatrixWorld(true); if (['aim', 'cart', 'flight'].includes(G.state) && !G.ballHidden) { const q = project(G.ball); if (!q.behind) pts.push([q.x, q.y]); } if (['aim', 'cart'].includes(G.state) && H && H.pinV) { const q = project(H.pinV.clone().setY(H.pinV.y + 1)); if (!q.behind) pts.push([q.x, q.y]); } } catch (e) {} SIP.pts = pts;
    const hit = (r, m = 14) => pts.some(([x, y]) => x > r.left - m && x < r.right + m && y > r.top - m && y < r.bottom + m);
    const liveRect = id => { const el = $(id); if (!el || !el.getClientRects().length) return null; for (let n = el; n && n !== document.body; n = n.parentElement) { const cs = getComputedStyle(n); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < .05) return null; } const r = el.getBoundingClientRect(); return r.height > 2 && r.width > 2 ? r : null; };
    // the swing meter (with its first-swing tip) steps up or down off the ball and pin; the tip hides if it still cannot; a banner that would cover anything hides
    const uni = ids => { const rs = ids.map(liveRect).filter(Boolean); if (!rs.length) return null; return { left: Math.min(...rs.map(r => r.left)), top: Math.min(...rs.map(r => r.top)), right: Math.max(...rs.map(r => r.right)), bottom: Math.max(...rs.map(r => r.bottom)) }; }, union = () => uni(['meter', 'meterHelp', 'swingTut']); // (the wrapper itself is a big transparent box: only what is drawn counts)
    const w = $('meterWrap'), tip = $('swingTut'), m = $('msg'); if (w) w.style.translate = ''; if (tip) tip.style.visibility = ''; if (m) m.style.visibility = '';
    const fixed = ['tl', 'tr', 'tAimL', 'tAimR', 'tClub', 'tSwing', 'drinkBtn'].map(liveRect).filter(Boolean), clash = (r, list) => list.some(o => r.right > o.left - 2 && r.left < o.right + 2 && r.bottom > o.top - 2 && r.top < o.bottom + 2);
    if (SI.on && w) { // find the smallest vertical shift of the meter that keeps it clear of the ball, the pin and the other controls; without its tip if the tip is what does not fit
      const solve = withTip => { const u = withTip ? union() : uni(['meter', 'meterHelp']); if (!u) return 0; const ok = dy => { const r = { left: u.left, right: u.right, top: u.top + dy, bottom: u.bottom + dy }; return r.top >= 4 && r.bottom <= innerHeight - 4 && !hit(r, 20) && !clash(r, fixed); };
        if (ok(0)) return 0; for (let d = 6; d < innerHeight; d += 6) for (const dy of [-d, d]) if (ok(dy)) return dy; return null; };
      let dy = solve(true); if (dy === null) { tip.style.visibility = 'hidden'; dy = solve(false); }
      if (dy) w.style.translate = `0 ${dy}px`; }
    if (SI.on && m) { m.style.translate = ''; const r = liveRect('msg'), u = union(), hp = $('meterHelp'), others = ['tl', 'tr'].map(liveRect).filter(Boolean); // a banner steps up or down off the ball, pin, meter and cards (it never hides while it can move: a result must be readable); hides only when nowhere is clear
      if (u && hp && hp.scrollHeight) { const hr = hp.getBoundingClientRect(); u.bottom = Math.max(u.bottom, hr.top + 2 * hp.scrollHeight); } // the caption can wrap to a second line (it changes with the swing step): keep two lines clear
      const bad = dy => { const q = { left: r.left, right: r.right, top: r.top + dy, bottom: r.bottom + dy }; return q.top < 4 || q.bottom > innerHeight - 4 || hit(q, 8) || (u && q.right > u.left && q.left < u.right && q.bottom > u.top && q.top < u.bottom) || others.some(o => q.right > o.left && q.left < o.right && q.bottom > o.top && q.top < o.bottom); };
      if (r && bad(0)) { let dy = null; for (let d = 12; d < innerHeight && dy === null; d += 12) for (const k of [d, -d]) if (!bad(k)) { dy = k; break; } if (dy === null) m.style.visibility = 'hidden'; else m.style.translate = `0 ${dy}px`; } }
    if (show) { // the bar sits in the first clear spot: top centre, else below the cards, else to the left or right; never over the cards, bubble, meter, tip, banner, ball or pin
      const br = bar.getBoundingClientRect(), bw = br.width, bh = br.height, obs = ['tl', 'tr', 'hcTL', 'hcBar', 'bubble', 'swingTut', 'meter', 'meterHelp', 'msg'].map(liveRect).filter(Boolean);
      const ys = [8, ...obs.map(r => r.bottom + 6)].sort((x, y) => x - y), xs = [(innerWidth - bw) / 2, 10, innerWidth - 10 - bw]; let best = null;
      for (const y of ys) { for (const x of xs) { if (y + bh > innerHeight - 8) continue; const box = { left: x, top: y, right: x + bw, bottom: y + bh }; if (obs.some(r => box.right > r.left - 2 && box.left < r.right + 2 && box.bottom > r.top - 2 && box.top < r.bottom + 2) || hit(box, 12)) continue; best = box; break; } if (best) break; }
      best = best || { left: xs[0], top: ys[ys.length - 1], right: 0, bottom: ys[ys.length - 1] + bh };
      bar.style.left = Math.round(best.left) + 'px'; bar.style.top = Math.round(best.top) + 'px'; bar.style.transform = 'none'; SIP.barBottom = best.top + bh; SIP.barBox = best;
    } else { bar.style.left = bar.style.top = bar.style.transform = ''; SIP.barBottom = 0; }
  }
  { const dk = $('drinkBtn'); // on a phone, the drink button's usual spot is right where the ball sits during island golf: park it under the bar at the right edge instead
    if (show && G.state !== 'drive') { const tr = $('tr').getBoundingClientRect(); dk.style.top = Math.round(Math.max(SIP.barBottom, tr.height ? tr.bottom : 0) + 8) + 'px'; dk.style.right = '10px'; dk.style.bottom = 'auto'; dk.style.left = 'auto'; } else if (dk.style.top) { dk.style.top = dk.style.right = dk.style.bottom = dk.style.left = ''; } }
}
{ const baseHud = updateHud; updateHud = function (dt) { baseHud(dt); try { siHudLayout(); } catch (e) { console.error('island hud', e); } }; }
/* ---------------- Per frame ---------------- */
function siTick(dt) {
  isleVolcanoUpdate(dt); siCosmetics(); siLeiUpdate(dt);
  if (SI.on && SIP.foot && (SIP.phase === 'free' || SIP.phase === '') && G.state === 'drive') { // on foot: a still eye-level view; Shift or BOOST is answered by Flo while the hole is not done
    cam.pos.copy(SIP.footPos).y += Math.sin(performance.now() / 1700) * .012; cam.yaw = lerpAngle(cam.yaw, SIP.footYaw, Math.min(1, dt * 3)); cam.pitch = lerp(cam.pitch, -.06, Math.min(1, dt * 3)); cam.roll = 0;
    if (siLocked() && (keys.ShiftLeft || keys.ShiftRight)) siLockedSay(false);
  }
  if (SI.torches.length && SI.flameMat && SI.on) { SI.flameMat.color.setRGB(1, .55 + Math.sin(performance.now() / 90) * .12, .1); }
  if (!SI.on) SIP.who = ''; else if (!SIP.who || G.secret) SIP.who = 'Flo · Island Host';
  // Free Drive: the first flight reveals the goal; the dash to the island starts when you come down low over the lagoon
  if (siFdActive() && FL.on && !SIP.phase) {
    const dx = cart.pos.x - ISLE_FD.lx, dz = cart.pos.z - ISLE_FD.lz, dv = Math.hypot(cart.pos.x - ISLE_FD.vx, cart.pos.z - ISLE_FD.vz);
    const dL = Math.hypot(dx, dz); if (SIP.away === false && dL > 120) SIP.away = true; // a flight home does not land you straight back
    if (SIP.away !== false && dL < 62 && cart.pos.y - H.seaY < 62) siBegin();
    else if (dv < 330 && !SIP.hinted && SI.seen) { SIP.hinted = true; showMsg('A volcano! 🌋', 'What is hiding behind it?', 2.8); }
  }
  if (!siFdActive() && !SI.on) SIP.hinted = false;
  if (!SIP.phase) return;
  SIP.t += dt;
  if (SIP.phase === 'fadeout') { if (SIP.t > .55) siLoadIsle(); }
  else if (SIP.phase === 'glide' || SIP.phase === 'roll') { if (SIP.t === dt) $('fade').style.opacity = 0; siRollTick(dt); if (SIP.phase === 'glide' && SIP.t > .15) $('fade').style.opacity = 0; }
  else if (SIP.phase === 'greet') siGreetTick(dt);
  else if (SIP.phase === 'walk') siWalkTick(dt);
  else if (SIP.phase === 'tocart') siToCartTick(dt);
  else if (SIP.phase === 'out') { if (SIP.t > .5 || performance.now() - (SIP.wall || 0) > 4000) siLoadHome(); }
  if (SIP.bye && SI.on && G.state === 'drive') { // Flo and Island Paul say goodbye once you are back on the island's wheels
    SIP.byeT += dt; const f = siMakeFigs(), now = performance.now() / 1000; siFigPose(f.flo, f.floCfg, 'stand', now, {}); siWave(f.flo, now); siFigPose(f.ip, f.ipCfg, 'stand', now, {});
    if (SIP.bye === 1 && SIP.byeT > 1.2) { SIP.bye = 2; floSay(FLO_LINES.bye[0], 5); } else if (SIP.bye === 2 && SIP.byeT > 6.5) { SIP.bye = 3; ipSay(IPAUL_LINES.bye, 3.4); } else if (SIP.bye === 3 && SIP.byeT > 10.5) { SIP.bye = 4; floSay(FLO_LINES.bye[1], 3.6); }
  }
  if (SIP.phase === 'free' && SI.on && SIP.figs && SIP.figs.flo.visible) { const f = SIP.figs, now = performance.now() / 1000; siFigPose(f.flo, f.floCfg, 'stand', now, {}); siFigPose(f.ip, f.ipCfg, 'stand', now, {}); }
}
window.SIP = SIP;

{ // ordering a drink on the island: the island buttons and the banner step aside, and the menu sits below Flo's bubble instead of under it
  const baseShow = showDrinkMenu, baseHide = hideDrinkMenu;
  const fit = () => { const m = $('drinkMenu'), b = $('bubble'), vis = SI.on && b && !b.classList.contains('hidden') && bubble.until > performance.now() / 1000; m.style.paddingTop = vis ? Math.ceil(b.getBoundingClientRect().bottom + 6) + 'px' : ''; };
  const keep = () => { if (document.body.classList.contains('isleDrinks')) { fit(); requestAnimationFrame(keep); } }; // (Flo's bubble can grow after the menu opens)
  showDrinkMenu = function () { baseShow(); if (SI.on) { document.body.classList.add('isleDrinks'); fit(); requestAnimationFrame(keep); } };
  hideDrinkMenu = function () { baseHide(); document.body.classList.remove('isleDrinks'); $('drinkMenu').style.paddingTop = ''; };
}
