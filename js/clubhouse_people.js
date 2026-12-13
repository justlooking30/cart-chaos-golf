'use strict';
// Clubhouse interior, the people (#210): Gus Mulligan, the bartender at the 19th Hole bar, and Daisy's three sisters (Flo, Pippa, Willow) relaxing in the sauna in towels.
// Gus is his own rigged model (models/bartender.glb, built by tools/build_bartender_glb.py with MakeHuman, the same pipeline and skeleton as Daisy and Paul). The sisters are Daisy's model
// (models/daisy.glb, or daisy_family.glb in Family mode) recoloured with their looks from gardens_data.js (GD_SIS) and wrapped in towels. A small pose driver (below) bends the skeletons:
// limbs are aimed with two-bone IK, heads look at you; nothing is baked, so the idle loops, the serve and the sauna reactions are all code.
// Gus is an original cartoon character. Not based on anyone real. Text bubbles only: no new voice recordings (the sisters' own packs have no sauna lines).
// Bar: ciBar() (nav 'bar' / walk prompt) opens today's menu (drinksOfDay + the footlong; alcohol and cigars only with ADULT.alcohol on AND Family mode off), everything free, perks as from Daisy.
// Test hooks: window.__ciPeople { CP, menu(), order(i), gus, guests, barAlcohol() }.

const GUS = {
  name: 'Gus Mulligan', short: 'Gus', spot: { x: 5.7, y: -4.15 }, H: 1.78,
  classic: {
    greet: ["Evening! Gus Mulligan, keeper of the nineteenth hole. Everything's on the house.", "Pull up a stool. First one's free. So's the second. So's all of them.", 'Welcome in! Mind the sofas, they bite.'],
    near: ["Slice or hook? Don't tell me, I'll guess by how you walk.", "Mulligan's the name. Second chances are the game.", "Daisy's cooler is good. Mine has taps.", 'Hole in one gets you a round. Nothing gets you a round. It is all free, actually.', 'The glass is spotless. It was spotless an hour ago. I just like polishing.'],
    serve: ["There you go. Don't tell the other members.", 'One of those, coming up. Cheers!', "On the house, champ. Don't spill it on the scorecard.", 'Freshly poured. Slowly, like it should be.'],
    chat: ["I once saw a ball bounce off a seagull and into the cup. Cliffside, hole four. True story. Mostly.", "Rule one of bartending: never ask how the round went. Rule two: you can tell from the shoes.", "The sauna's through that door. Ladle gently. Pippa takes it personally.", 'Out of bounds is just a very long drive in a different postcode.'],
    cigar: ["Cigar with that? Humidor's behind me. I'll leave the lighting to you.", 'Fancy a cigar? From the cedar box, very mild.'],
    bye: ['Mind how you go!', 'Come back soon. I will be polishing.', "Catch you on the back nine."],
  },
  fam: {
    greet: ["Hello there! I'm Gus. Everything's on the house today.", 'Welcome in! Take a stool. What can I get you?', 'Hi! The lemonade is fresh squeezed.'],
    near: ["Mulligan's the name. Second chances are my specialty.", 'Try the lemonade. I made it this morning.', 'The glass is spotless. I just like polishing.', 'Careful on the stools, they spin!'],
    serve: ['Here you go! On the house.', 'One of those, coming up. Cheers!', 'Freshly poured, just for you.', 'Enjoy! Carefully on the stools.'],
    chat: ["I once saw a ball bounce off a seagull and into the cup. Hole four. Honest.", "The sauna's through that door. Ladle gently, the stones get excited.", 'Out of bounds is just a very long drive somewhere else.', 'My favourite shot is the one that comes back for a second try.'],
    cigar: ['Anything else? I have snacks too.'],
    bye: ['Mind how you go!', 'Come back soon!', 'See you on the back nine!'],
  },
};
const SAUNA_GUEST_LINES = { // short, light, towels-and-steam talk for the three sisters
  classic: {
    flo: { chat: ['Mmm. This is the good kind of warm.', 'Daisy says the sauna fixes everything. Daisy is usually right.', 'I could stay here until dinner.'], ladle: ['Ooh, steam! Lovely.', 'That one smelled like cedar. Nice.'], bonus: ['You look so relaxed. Love that for you.'], hot: ['That is plenty of heat, friend!'] },
    pippa: { chat: ['Is it getting hot in here or is it just me?', 'I brought a towel for my head AND my feet.', 'Quick! Somebody say something funny so I stop melting.'], ladle: ['WOO! Again! Again!', 'Hotter! No wait, colder! Hotter!'], bonus: ['Look at you, all zen! I am so proud.'], hot: ['Aaah! Too hot! Door! Door!'] },
    willow: { chat: ['Mm. Heat is just friendly sunshine in a box.', 'Ten more minutes. Then ten more after that.', 'The geometry of this bench is excellent.'], ladle: ['That was a lot of water. I approve.', 'Thermodynamics. Beautiful.'], bonus: ['Calm. Suspiciously calm. Well done.'], hot: ['That is more than enough. Out you pop.'] },
  },
  fam: {
    flo: { chat: ['Lovely and warm in here, isn\'t it?', 'This is such a relaxing spot.', 'Take your time. The next hole can wait.'], ladle: ['Ooh, steam! Lovely.', 'Nice splash!'], bonus: ['You look so relaxed. Lovely!'], hot: ['That is plenty of heat. Fresh air time!'] },
    pippa: { chat: ['I brought extra towels!', 'It is so cosy in here!', 'Tell me a joke, it is toasty!'], ladle: ['Woo! More steam!', 'Whoosh! Nice one!'], bonus: ['Look at you, all relaxed!'], hot: ['Okay, that is hot! Let us cool down!'] },
    willow: { chat: ['Nice and calm in here.', 'Heat is just sunshine in a box.', 'The cedar smells wonderful.'], ladle: ['That was a good splash.', 'Pleasant steam. I approve.'], bonus: ['Very peaceful. Well done.'], hot: ['That is plenty. Time for some air.'] },
  },
};
const CP = { gus: null, guests: [], loadingGus: false, loadingGuests: false, cache: {}, state: 'idle', t: 0, greeted: -99, last: null, served: 0, glassT: -1, glass: null, saunaT: 0, nextGuestLine: 9 };
const cpFam = () => typeof famOn === 'function' && famOn();
const cpAlcohol = () => !!(typeof ADULT !== 'undefined' && ADULT.alcohol) && !cpFam(); // alcohol and cigars: only with the setting on, and never in Family mode
const cpReduce = () => typeof reduceMotion === 'function' && reduceMotion();
const cpPick = a => a[Math.floor(Math.random() * a.length)];
const cpLines = () => cpFam() ? GUS.fam : GUS.classic;

/* ---------------- Loading models (the same .glb.js wrapper the game uses; each is fetched once) ---------------- */
function cpModel(key) {
  if (CP.cache[key]) return CP.cache[key];
  return CP.cache[key] = new Promise((res, rej) => {
    const decode = () => {
      const M = window.CCG_MODELS || {}, b64 = M[key]; if (!b64) return rej(new Error('no model ' + key));
      const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 65536) { const e = Math.min(bin.length, i + 65536); for (let k = i; k < e; k++) buf[k] = bin.charCodeAt(k); } delete M[key];
      new THREE.GLTFLoader().parse(buf.buffer, '', gltf => res(gltf.scene), err => rej(err || new Error('parse ' + key)));
    };
    if (window.CCG_MODELS && window.CCG_MODELS[key]) return decode();
    if (!THREE.GLTFLoader) return rej(new Error('no loader'));
    const s = document.createElement('script'); s.src = 'models/' + key + '.glb.js'; s.onload = () => setTimeout(decode, 24); s.onerror = () => rej(new Error('load ' + key)); document.head.appendChild(s);
  }).catch(e => { delete CP.cache[key]; throw e; });
}
function cpCloneSkinned(src) { // a second copy of a rigged model that has its own skeleton
  const c = src.clone(true), sb = [], db = [], sm = [], dm = []; src.traverse(o => { if (o.isBone) sb.push(o); if (o.isSkinnedMesh) sm.push(o); }); c.traverse(o => { if (o.isBone) db.push(o); if (o.isSkinnedMesh) dm.push(o); });
  const map = new Map(sb.map((b, i) => [b, db[i]]));
  sm.forEach((m, i) => { const d = dm[i]; d.skeleton = new THREE.Skeleton(m.skeleton.bones.map(b => map.get(b)), m.skeleton.boneInverses); d.bind(d.skeleton, m.bindMatrix); d.material = Array.isArray(m.material) ? m.material.map(x => x.clone()) : m.material.clone(); });
  return c;
}

/* ---------------- The pose driver: aims bones in the figure's own space (+Z forward, +Y up, +X the character's left) ---------------- */
const CP_BONES = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', 'upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r', 'thigh_l', 'calf_l', 'thigh_r', 'calf_r'];
const CP_CHILD = { upperarm_l: 'lowerarm_l', lowerarm_l: 'hand_l', upperarm_r: 'lowerarm_r', lowerarm_r: 'hand_r', thigh_l: 'calf_l', calf_l: 'foot_l', thigh_r: 'calf_r', calf_r: 'foot_r' };
const _cq = new THREE.Quaternion(), _cq2 = new THREE.Quaternion(), _cv = new V3(), _cv2 = new V3(), _cqi = new THREE.Quaternion();
function cpRig(scene, H, name) {
  const fig = new THREE.Group(); fig.name = name; const holder = new THREE.Group(); holder.add(scene); fig.add(holder);
  let loose = 0; scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh) loose++; }); if (loose) throw new Error(loose + ' meshes are not skinned');
  fig.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(scene), h = box.max.y - box.min.y; if (!(h > .05)) throw new Error('empty model');
  scene.scale.multiplyScalar(H / h); scene.updateMatrixWorld(true); box.setFromObject(scene); scene.position.x -= (box.min.x + box.max.x) / 2; scene.position.z -= (box.min.z + box.max.z) / 2; scene.position.y -= box.min.y;
  scene.traverse(o => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = false; } });
  fig.updateMatrixWorld(true);
  const bones = {}; scene.traverse(o => { if (o.isBone) bones[o.name.toLowerCase()] = o; }); if (!bones.head || !bones.pelvis) throw new Error('no rig');
  const R = { fig, scene, bones, restLocal: {}, restQ: {}, restP: {}, dir: {}, len: {}, H, props: {} };
  for (const n of Object.keys(bones)) { R.restLocal[n] = bones[n].quaternion.clone(); R.restQ[n] = bones[n].getWorldQuaternion(new THREE.Quaternion()); R.restP[n] = bones[n].getWorldPosition(new V3()); }
  for (const [n, c] of Object.entries(CP_CHILD)) if (bones[n] && bones[c]) { const d = R.restP[c].clone().sub(R.restP[n]); R.len[n] = d.length(); R.dir[n] = d.normalize(); }
  return R;
}
function cpReset(R) { R.acc = {}; for (const n of CP_BONES) if (R.bones[n]) R.bones[n].quaternion.copy(R.restLocal[n]); R.fig.updateMatrixWorld(true); }
function cpSetWorld(R, n, qw) { // set a bone's rotation from a world quaternion in figure space
  const b = R.bones[n]; if (!b) return; b.parent.updateWorldMatrix(true, false); b.parent.getWorldQuaternion(_cq); R.fig.getWorldQuaternion(_cqi).invert(); _cq.premultiply(_cqi); b.quaternion.copy(_cq.invert()).multiply(qw); b.updateMatrixWorld(true);
}
function cpAim(R, n, dir) { _cq2.setFromUnitVectors(R.dir[n], _cv2.copy(dir).normalize()); cpSetWorld(R, n, _cq2.multiply(R.restQ[n])); }
function cpTurn(R, n, e, frac = 1) { // rotate a bone by an euler delta (figure space), a fraction of it
  const d = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0] * frac, e[1] * frac, e[2] * frac, 'YXZ')); if (R.acc[n]) d.multiply(R.acc[n]); R.acc[n] = d; cpSetWorld(R, n, d.clone().multiply(R.restQ[n])); // (turns on the same bone add up)
}
const cpPos = (R, n, out) => { const o = out || new V3(); R.bones[n].getWorldPosition(o); return R.fig.worldToLocal(o); };
function cpIK(R, side, target, pole, upper = 'upperarm_', lower = 'lowerarm_') { // two bones reach for `target` (figure space); `pole` says which way the middle joint bends
  const u = upper + side, l = lower + side; if (!R.bones[u]) return;
  const S = cpPos(R, u, new V3()), L1 = R.len[u], L2 = R.len[l], t = target.clone().sub(S); let d = t.length() || .001; const dir = t.clone().divideScalar(d); d = Math.min(Math.max(d, Math.abs(L1 - L2) + .02), L1 + L2 - .004);
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d), hgt = Math.sqrt(Math.max(L1 * L1 - a * a, 0)), pp = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const E = S.clone().addScaledVector(dir, a).addScaledVector(pp, hgt), T = S.clone().addScaledVector(dir, d);
  cpAim(R, u, E.clone().sub(S)); cpAim(R, l, T.clone().sub(E));
}
function cpLookAt(R, worldPoint, maxYaw, maxPitch, k) { // turn the head (and a little of the neck) toward a world point
  const hp = cpPos(R, 'head', new V3()), fp = R.fig.worldToLocal(worldPoint.clone()), d = fp.sub(hp); if (d.lengthSq() < 1e-4) return;
  let yaw = Math.atan2(d.x, d.z), pit = Math.atan2(d.y, Math.hypot(d.x, d.z)); yaw = Math.max(-maxYaw, Math.min(maxYaw, yaw)) * k; pit = Math.max(-maxPitch, Math.min(maxPitch, pit)) * k;
  cpTurn(R, 'neck_01', [-pit * .35, yaw * .35, 0]); cpTurn(R, 'head', [-pit * .75, yaw * .75, 0]);
}

/* ---------------- Gus ---------------- */
function cpGlassMesh(liquid, clear, garnish) { // a tall tumbler (clear shell, liquid, optional garnish), origin at the base
  const g = new THREE.Group(), shell = new THREE.Mesh(new THREE.LatheGeometry([[.001, 0], [.034, 0], [.047, .13], [.05, .132], [.047, .134]].map(([x, y]) => new THREE.Vector2(x, y)), 16),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .05, transparent: true, opacity: .32, side: THREE.DoubleSide, depthWrite: false }));
  shell.renderOrder = 3; g.add(shell); const lg = new THREE.CylinderGeometry(.044, .034, 1, 16); lg.translate(0, .5, 0);
  const liq = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({ color: liquid, roughness: .2, transparent: true, opacity: clear ? .4 : .88 })); liq.position.y = .006; liq.scale.y = .1; g.add(liq); g.userData.liq = liq;
  if (garnish && typeof makeGarnish === 'function') { try { const gn = makeGarnish(garnish); gn.position.set(.04, .13, 0); g.add(gn); } catch (e) {} }
  return g;
}
function cpServeItem(d) { // what lands on the counter: a glass, the footlong on a plate, or a cigar on a little tray
  if (d.cigar && typeof makeCigar === 'function') { const g = new THREE.Group(), tray = new THREE.Mesh(new THREE.CylinderGeometry(.09, .085, .012, 18), new THREE.MeshStandardMaterial({ color: 0xcfd3d8, roughness: .3, metalness: .8 })); g.add(tray); const c = makeCigar(); c.position.set(0, .02, -.04); c.scale.setScalar(1.6); g.add(c); return g; }
  if (!d.mix) { const g = new THREE.Group(), plate = new THREE.Mesh(new THREE.CylinderGeometry(.13, .12, .012, 20), new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: .4 })); g.add(plate);
    const bun = new THREE.Mesh(new THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(.03, .24, 4, 10) : new THREE.CylinderGeometry(.03, .03, .3, 10), new THREE.MeshStandardMaterial({ color: 0xe0b872, roughness: .8 })); bun.rotation.z = Math.PI / 2; bun.position.y = .04; g.add(bun);
    const dog = new THREE.Mesh(new THREE.CylinderGeometry(.017, .017, .32, 10), new THREE.MeshStandardMaterial({ color: 0xb3523a, roughness: .6 })); dog.rotation.z = Math.PI / 2; dog.position.y = .068; g.add(dog);
    const must = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .3, 6), new THREE.MeshStandardMaterial({ color: 0xf2c300, roughness: .6 })); must.rotation.z = Math.PI / 2; must.position.y = .086; g.add(must); return g; }
  const g = cpGlassMesh(d.mix.liquid, !!d.mix.clear, d.mix.garnish); g.userData.liq.scale.y = .1; return g;
}
async function cpLoadGus() {
  if (CP.gus || CP.loadingGus || !CLUBI.ready) return; CP.loadingGus = true;
  try {
    const sc = await cpModel('bartender'); if (!CLUBI.ready || !CLUBI.scene) return; const R = cpRig(sc, GUS.H, 'gus');
    R.fig.position.copy(B(GUS.spot.x, GUS.spot.y, 0)); R.fig.rotation.y = Math.PI; CLUBI.scene.add(R.fig); R.fig.visible = true;
    const light = new THREE.PointLight(0xffdca8, .9, 7, 2); light.position.copy(B(5.7, -3.3, 2.55)); CLUBI.scene.add(light); CP.barLight = light;
    // props: the glass and the cloth he polishes with (positioned each frame from his hands, upright), and the serving spot's glass
    R.props.glass = cpGlassMesh(0xcfe9ff, true); R.props.glass.userData.liq.visible = false; R.fig.add(R.props.glass);
    R.props.cloth = new THREE.Mesh(new THREE.BoxGeometry(.11, .012, .09), new THREE.MeshStandardMaterial({ color: 0xf1ece2, roughness: .95 })); R.fig.add(R.props.cloth);
    CP.gus = R; CP.t = 0; CP.state = 'polish'; CP.stateT = 0; ciBarBoard(); gusPose(0);
  } catch (e) { console.warn('bartender model not used:', e && e.message); } finally { CP.loadingGus = false; }
}
function gusHandsAt(R, name) { return cpPos(R, 'hand_' + name, new V3()); }
function gusPose(dt) {
  const R = CP.gus; if (!R) return; CP.t += dt; CP.stateT += dt; const amp = cpReduce() ? .3 : 1, t = CP.t, S = R.H / 1.78, V = (x, y, z) => new V3(x * S, y * S, z * S);
  cpReset(R);
  // the camera's place in his space, for looking at you
  const cam = CLUBI.cam ? CLUBI.cam.position : new V3(5.7, 1.6, 2), dist = cam.distanceTo(R.fig.position), near = dist < 5.2 ? 1 : 0;
  if (CP.state === 'polish' && CP.stateT > 6.5) { CP.state = 'look'; CP.stateT = 0; } else if (CP.state === 'look' && CP.stateT > 3.2) { CP.state = 'polish'; CP.stateT = 0; }
  if (CP.state === 'serve') { gusServe(R, S, V, amp); return; }
  const br = Math.sin(t * 1.7) * .012 * amp; cpTurn(R, 'spine_02', [br, Math.sin(t * .4) * .04 * amp, 0]); cpTurn(R, 'spine_03', [br * 1.5, Math.sin(t * .4) * .05 * amp, 0]);
  const rP = new V3(-.1, .85, .26).multiplyScalar(S);
  if (CP.state === 'polish' || CP.wave > 0) {
    const wipe = t * 5.2 * amp, hr = V(-.16, 1.27, .34), hl = V(.03 + Math.cos(wipe) * .022, 1.26 + Math.sin(wipe) * .012, .33 + Math.sin(wipe) * .02);
    if (CP.wave > 0) { CP.wave -= dt; cpIK(R, 'l', V(.34, 1.62 + Math.sin(t * 9) * .04, .2), new V3(0, -.4, -1)); cpIK(R, 'r', hr, new V3(-.7, -1, -.3)); }
    else { cpIK(R, 'r', hr, new V3(-.7, -1, -.3)); cpIK(R, 'l', hl, new V3(.7, -1, -.3)); }
    const mid = hr.clone().lerp(V(.03, 1.27, .33), .5); R.props.glass.position.copy(mid).add(new V3(0, .0, 0)); R.props.glass.rotation.set(0, 0, 0); R.props.glass.visible = CP.wave <= 0;
    R.props.cloth.position.set(hl.x, hl.y + .07 * S, hl.z + .01); R.props.cloth.visible = CP.wave <= 0; R.props.glass.position.y -= .03 * S;
    const glance = near && Math.sin(t * .9) > .55 ? 1 : 0; // now and then a look up at you
    cpLookAt(R, glance ? cam : R.fig.localToWorld(new V3(-.08 * S, 1.25 * S, .36 * S)), .9, .5, glance ? .9 : .7);
  } else { // 'look': hands on the bar, eyes on you, a nod
    cpIK(R, 'r', V(-.2, 1.14, .46), new V3(-.8, -.6, -.3)); cpIK(R, 'l', V(.2, 1.14, .46), new V3(.8, -.6, -.3)); R.props.glass.visible = false; R.props.cloth.visible = false;
    cpLookAt(R, cam, 1.0, .6, 1); cpTurn(R, 'head', [Math.sin(t * 2.4) * .05 * amp, 0, 0], 1);
  }
  if (CP.glass && CP.glassT >= 0) { CP.glassT += dt; if (CP.glassT > 14) { CP.glass.visible = false; CP.glassT = -1; } }
}
function gusServe(R, S, V, amp) {
  const T = CP.stateT, d = CP.order, p = R.props, dur = cpReduce() ? 2.2 : 3.6, k = T / dur;
  const place = V(0, 1.15, .78), back = V(-.5, 1.25, -.25), front = V(-.06, 1.3, .36), side = V(-.16, 1.22, .42), pour = V(.18, 1.2, .45);
  let hr, hl, look = 'glass', tilt = 0; const e = x => x * x * (3 - 2 * x), lerp3 = (a, b, u) => a.clone().lerp(b, e(Math.max(0, Math.min(1, u))));
  if (k < .22) { hr = lerp3(side, back, k / .22); hl = V(.2, 1.14, .46); p.glass.visible = false; cpTurn(R, 'spine_02', [0, -.5 * e(k / .22) * amp, 0], 1); look = 'back'; }
  else if (k < .46) { const u = (k - .22) / .24; hr = lerp3(back, front, u); hl = lerp3(V(.2, 1.14, .46), pour, u); p.glass.visible = true; p.glass.userData.liq.visible = true; p.glass.userData.liq.scale.y = .1 + .9 * Math.max(0, (u - .4) / .6); cpTurn(R, 'spine_02', [0, -.5 * (1 - e(u)) * amp, 0], 1); tilt = .35 * Math.sin(u * Math.PI); }
  else if (k < .74) { const u = (k - .46) / .28; hr = lerp3(front, place.clone().add(V(0, .06, 0)), u); hl = lerp3(pour, V(.2, 1.14, .46), u); p.glass.visible = true; look = 'glass'; }
  else { const u = (k - .74) / .26; hr = lerp3(place.clone().add(V(0, .06, 0)), V(-.2, 1.14, .46), u); hl = V(.2, 1.14, .46); p.glass.visible = true; look = 'you'; }
  cpIK(R, 'r', hr, new V3(-.8, -.7, -.2)); cpIK(R, 'l', hl, new V3(.8, -.7, -.2));
  const holdG = k < .74 ? hr : place; if (k < .74) { p.glass.position.copy(hr).add(new V3(0, -.06 * S, 0)); p.glass.rotation.set(0, 0, tilt); } else { p.glass.position.copy(place); p.glass.rotation.set(0, 0, 0); }
  void holdG; p.glass.scale.setScalar(1); p.cloth.visible = false;
  const cam = CLUBI.cam ? CLUBI.cam.position : new V3(5.7, 1.6, 2);
  cpLookAt(R, look === 'you' ? cam : look === 'back' ? R.fig.localToWorld(new V3(-.4 * S, 1.3 * S, -.5 * S)) : R.fig.localToWorld(p.glass.position.clone().add(new V3(0, .05, 0))), 1.0, .6, 1);
  if (!CP.servedShown && k >= .74) { CP.servedShown = true; CP.glass = CP.counterItem; if (CP.glass) { CP.glass.visible = true; CP.glassT = 0; } p.glass.visible = false; sfx.clink && sfx.clink(); }
  if (k >= .74 && CP.counterItem) p.glass.visible = false;
  if (T >= dur) { CP.state = 'look'; CP.stateT = 0; CP.busy = false; ciBarDone(); }
}
function ciBarDone() { // the drink is on the bar: the perk applies, the menu comes back
  const d = CP.order; CP.order = null; if (!d) return;
  G.served++; if (d.perk) G.perks[d.perk] = true; try { if (typeof dmgDrink === 'function') dmgDrink(d); } catch (e) {} try { sfx.cheer(); } catch (e) {}
  CP.served++; CP.last = { name: d.name, perk: d.perk || null, alc: !!d.alc, t: CLUBI.t };
  showMsg(d.name + ' · on the house', d.perk ? d.desc : '', 2.6);
  if (cpAlcohol() && d.alc && !d.cigar && Math.random() < .3) ciBubbleSay(cpPick(cpLines().cigar), GUS.short, 4.5);
  if (CLUBI.mode === 'bar') barMenuOpen(true);
}
function ciBarOrder(i) {
  const list = barMenu(), d = list[i]; if (!d || CP.busy) return false; if (d.alc && !cpAlcohol()) return false;
  CP.busy = true; CP.order = d; ciPanelClose();
  ciBubbleSay(barLine(d), GUS.short, 4);
  if (CP.counterItem) { CP.counterItem.parent && CP.counterItem.parent.remove(CP.counterItem); CP.counterItem = null; }
  if (CP.gus) {
    const item = cpServeItem(d); if (item.userData.liq) item.userData.liq.scale.y = .72; item.position.copy(CP.gus.props.glass ? new V3(0, 1.15 * CP.gus.H / 1.78, .78 * CP.gus.H / 1.78) : new V3()); item.visible = false; CP.gus.fig.add(item); CP.counterItem = item; CP.servedShown = false;
    // the glass he carries looks like the order too
    const gp = CP.gus.props; CP.gus.fig.remove(gp.glass); gp.glass = cpGlassMesh(d.mix ? d.mix.liquid : 0xcfe9ff, !!(d.mix && d.mix.clear), d.mix && d.mix.garnish); gp.glass.visible = false; CP.gus.fig.add(gp.glass);
    CP.state = 'serve'; CP.stateT = 0;
  } else setTimeout(() => { CP.busy = false; ciBarDone(); }, 1200); // (no model yet: the drink still arrives)
  return true;
}
function barLine(d) {
  const L = cpLines(), nm = d.name.replace(/^Daisy's Special: /, '');
  return Math.random() < .5 ? `${nm}, on the house. ` + cpPick(L.serve) : cpPick(L.serve);
}
const BAR_DESC_FAM = { 'Footlong hot dog': 'A long hot dog with mustard already on it.' };
const BAR_DESC = { 'Cigar': 'A mild one from the humidor behind the bar.', 'Premium cigar': 'Hand-rolled, darker wrapper, from the top shelf of the humidor.', "Daisy's Special: Cart Path Cooler": "Daisy's own recipe, mixed by Gus: watermelon, cucumber, honey-lime, a splash of gin and soda, fresh mint." };
function barMenu() { // today's menu: the day's four from drinksOfDay, the footlong, and cigars only when alcohol is allowed
  const a = cpAlcohol(), list = [...drinksOfDay(dateKey(), a), FOOTLONG]; if (a) list.push(...CIGARS); return list;
}
function barMenuOpen(again) {
  const list = barMenu(), alc = cpAlcohol();
  ciEl('ciPanel').classList.add('barside'); ciPanelOpen(`<h2 id="ciPanelH">The 19th Hole</h2><p class="sub">${again ? 'Anything else?' : cpFam() ? 'Gus Mulligan. Everything is on the house.' : 'Gus Mulligan, bartender. Everything is on the house.'}</p>
    <div class="barList">${list.map((d, i) => `<button type="button" class="barItem" data-act="drink" data-i="${i}"><b>${i + 1}. ${ciEsc(d.name)}</b><span class="price">On the house</span><small>${ciEsc((cpFam() && BAR_DESC_FAM[d.name]) || BAR_DESC[d.name] || d.desc)}</small></button>`).join('')}</div>
    <button class="go alt" type="button" data-act="chat">Have a chat with Gus</button><button class="go alt" type="button" data-act="lobby">Back to the lobby</button>`, 'The 19th Hole'); CP.menuAlc = alc;
}
function ciBar() {
  CLUBI.mode = 'bar'; ciGo('bar'); ciTitle('The 19th Hole', 'Gus Mulligan, bartender'); ciEl('ciBackTxt').textContent = 'Lobby'; ciShowUI(['ciTop']); ciBarBoard();
  if (!CP.gus) cpLoadGus();
  ciBubbleSay(cpPick(cpLines().greet), GUS.short, 4.5); CP.wave = cpReduce() ? 0 : 1.6; barMenuOpen(false);
}
ciEl('ciPanel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || CLUBI.mode !== 'bar') return;
  if (b.dataset.act === 'drink') ciBarOrder(+b.dataset.i); else if (b.dataset.act === 'chat') { ciBubbleSay(cpPick(cpLines().chat), GUS.short, 6); CP.state = 'look'; CP.stateT = 0; }
});
addEventListener('keydown', e => { // 1-9 picks from the menu while it is open
  if (!CLUBI.on || CLUBI.mode !== 'bar' || ciEl('ciPanel').classList.contains('hidden')) return; const n = parseInt(e.key, 10);
  if (n >= 1 && n <= 9) { e.preventDefault(); e.stopImmediatePropagation(); ciBarOrder(n - 1); }
}, true);
function ciBarBoard() { // today's menu, chalked onto the board on the east wall
  const by = CLUBI.by; if (!by || !by.bar_menu_board) return; const o = by.bar_menu_board;
  if (!CP.board) { CP.board = ciCanvasTex(512, 448); o.material = new THREE.MeshBasicMaterial({ map: CP.board.t, toneMapped: false }); }
  const { c, g, t } = CP.board, list = barMenu(); g.fillStyle = '#1d2c24'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = '#c9a14a'; g.lineWidth = 6; g.strokeRect(8, 8, c.width - 16, c.height - 16);
  g.fillStyle = '#ffd24a'; g.font = '700 38px Fredoka, Trebuchet MS, sans-serif'; g.textAlign = 'center'; g.fillText('THE 19TH HOLE', c.width / 2, 58); g.fillStyle = '#e8f0e4'; g.font = '600 22px Nunito, sans-serif'; g.fillText('today · everything on the house', c.width / 2, 90);
  g.textAlign = 'left'; g.font = '700 26px Nunito, sans-serif'; list.slice(0, 8).forEach((d, i) => { g.fillStyle = d.alc ? '#ffb27a' : '#cfe9ff'; g.fillText(d.name.replace(/^Daisy's Special: /, 'Special: ').slice(0, 26), 28, 140 + i * 38); });
  t.needsUpdate = true;
}

/* ---------------- The sauna guests: Flo, Pippa and Willow ---------------- */
const SAUNA_SEATS = [{ x: 10.1, y: .95 }, { x: 10.8, y: .95 }, { x: 11.5, y: .95 }], SAUNA_BENCH_Z = .53;
function cpTerry(hex) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), col = new THREE.Color(hex); g.fillStyle = '#' + col.getHexString(); g.fillRect(0, 0, 64, 64); for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * .12})`; g.fillRect(Math.random() * 64, Math.random() * 64, 2, 2); } g.fillStyle = 'rgba(255,255,255,.38)'; g.fillRect(0, 48, 64, 5); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function cpSlice(R, y0, y1) { // body width and depth at a height, from the bind-pose vertices
  let xm = 0, zmin = 9, zmax = -9; const v = new V3();
  R.scene.traverse(o => { if (!o.isSkinnedMesh || !/base|body|tank|polo|capri|skirt|pleat/i.test(o.name + ((o.material && o.material.name) || ''))) return; const p = o.geometry.attributes.position; for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); R.fig.worldToLocal(v); if (v.y > y0 && v.y < y1 && Math.abs(v.x) < .2) { xm = Math.max(xm, Math.abs(v.x)); zmin = Math.min(zmin, v.z); zmax = Math.max(zmax, v.z); } } });
  return { rx: xm || .15, cz: (zmin + zmax) / 2 || 0, rz: Math.max((zmax - zmin) / 2, .08) };
}
function cpGuestsClear() { for (const R of CP.guests) { if (R.fig.parent) R.fig.parent.remove(R.fig); } CP.guests = []; }
async function cpLoadGuests() {
  if (CP.guests.length && CP.guestFam !== cpFam()) cpGuestsClear(); // the mode changed since they were built: Family wears full robes, a different model
  if (CP.guests.length || CP.loadingGuests || !CLUBI.ready) return; CP.loadingGuests = true;
  try {
    const fam = cpFam(), key = fam ? 'daisy_family' : 'daisy', sc = await cpModel(key); if (!CLUBI.ready || !CLUBI.scene || cpFam() !== fam) return; CP.guestKey = key; CP.guestFam = fam;
    GD_SIS.forEach((d, i) => {
      const src = i === 0 ? sc : cpCloneSkinned(sc), R = cpRig(src, [1.64, 1.6, 1.62][i], d.id); R.d = d; R.i = i; CP.guests.push(R);
      const towel = [0xff8f5c, 0xf6a6c1, 0x8a7fd0][i], tex = cpTerry(towel), mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex, roughness: .95, side: THREE.DoubleSide });
      R.scene.traverse(o => { // recolour: hair from the sister's look, her top and bottom wrapped in her towel's colour, slippers white; no visor or sunglasses
        if (!o.isMesh) return; const m = o.material, n = ((m && m.name) || '') + ' ' + o.name;
        if (/ponytail|hair/i.test(n)) { m.color.set(d.hair); m.map = null; m.needsUpdate = true; } else if (/tank|polo|shirt|top/i.test(n)) { m.color.set(0xffffff); m.map = null; m.needsUpdate = true; }
        else if (/pleated|skirt|capri|pant|short/i.test(n)) { m.color.set(towel); m.map = null; m.needsUpdate = true; } else if (/tennis|shoe/i.test(n)) { m.color.set(0xf4f1ea); m.map = null; m.needsUpdate = true; }
        else if (/visor|sunglass/i.test(n)) o.visible = false;
      });
      // sit: hips on the bench, facing the middle of the room
      const S = R.H / 1.64, hip = R.restP.pelvis.y, seatY = SAUNA_BENCH_Z + .075;
      R.fig.position.copy(B(SAUNA_SEATS[i].x, SAUNA_SEATS[i].y, 0)); R.fig.position.y = seatY - hip + .02;
      const tx = 9.3 - SAUNA_SEATS[i].x, tz = -(.1 - SAUNA_SEATS[i].y); R.fig.rotation.y = Math.atan2(tx, tz); R.S = S; R.hip = hip;
      // the towel wrap over the torso (a lathe from just under the arms to below the hips), a lap towel, a turban (Willow) and the others' accessories
      const sY = R.restP.spine_03 ? R.restP.spine_03.y : hip + .45, ua = R.restP.upperarm_l ? R.restP.upperarm_l.y : sY + .26, top = fam ? ua + .03 : ua - .1, bot = hip - .1, sl = cpSlice(R, hip - .12, ua - .1), pr = [];
      for (let k = 0; k <= 6; k++) { const u = k / 6, y = bot + (top - bot) * u; pr.push(new THREE.Vector2(sl.rx * (1.1 + .04 * Math.sin(u * 3.1)) + .012, y)); }
      if (fam) pr.push(new THREE.Vector2(sl.rx * .8, top + .02), new THREE.Vector2(.115, top + .06), new THREE.Vector2(.082, top + .095)); // Family: a full robe, up over the shoulders to the neck
      const wrap = new THREE.Mesh(new THREE.LatheGeometry(pr, 24), mat); wrap.scale.z = Math.max(.55, sl.rz / sl.rx); wrap.position.z = sl.cz; wrap.position.y = 0; R.fig.add(wrap);
      const band = new THREE.Mesh(new THREE.TorusGeometry(sl.rx * 1.14, .012, 6, 24), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .9 })); band.rotation.x = Math.PI / 2; band.scale.set(1, Math.max(.55, sl.rz / sl.rx), 1); band.position.set(0, hip + .1, sl.cz); R.fig.add(band);
      if (fam) { // sleeves and knee-length skirt of the robe follow the arm and thigh bones; a shawl collar at the neck
        R.robe = []; const lim = (a, b, r0, r1) => { const g = new THREE.CylinderGeometry(r1, r0, 1, 12, 1, true), m = new THREE.Mesh(g, mat); m.userData = { a, b }; R.fig.add(m); R.robe.push(m); };
        for (const sd of ['l', 'r']) { lim('upperarm_' + sd, 'lowerarm_' + sd, .066, .06); lim('lowerarm_' + sd, 'hand_' + sd, .062, .052); lim('thigh_' + sd, 'calf_' + sd, .105, .09); }
        const col = new THREE.Mesh(new THREE.TorusGeometry(.09, .022, 8, 20), mat); col.rotation.x = Math.PI / 2; col.position.set(0, top + .07, sl.cz + .01); R.fig.add(col);
      } else {
        const lap = new THREE.Mesh(new THREE.BoxGeometry(sl.rx * 2.1, .03, .3), mat); lap.position.set(0, hip + .09, sl.cz + sl.rz + .08); lap.rotation.x = .2; R.fig.add(lap);
      }
      if (i === 2) { const tb = new THREE.Mesh(new THREE.SphereGeometry(.125, 14, 10), mat); tb.scale.set(1, .85, 1.1); R.head = tb; R.fig.add(tb); const tb2 = new THREE.Mesh(new THREE.SphereGeometry(.07, 10, 8), mat); tb2.position.set(0, .09, -.02); tb.add(tb2); }
      else if (i === 0) { const fl = new THREE.Group(), pet = new THREE.MeshStandardMaterial({ color: 0xff5d8f, roughness: .6 }); for (let k = 0; k < 5; k++) { const p = new THREE.Mesh(new THREE.SphereGeometry(.026, 8, 6), pet); p.scale.set(1.4, 1, .5); const a = k / 5 * Math.PI * 2; p.position.set(Math.cos(a) * .03, Math.sin(a) * .03, 0); fl.add(p); } const c = new THREE.Mesh(new THREE.SphereGeometry(.017, 8, 6), new THREE.MeshStandardMaterial({ color: 0xffd23f })); fl.add(c); R.head = fl; R.fig.add(fl); }
      else { const bow = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: 0xe8344e, roughness: .6 }); for (const sd of [-1, 1]) { const w = new THREE.Mesh(new THREE.SphereGeometry(.035, 10, 8), red); w.scale.set(1.5, 1, .6); w.position.set(sd * .036, 0, 0); bow.add(w); } bow.add(new THREE.Mesh(new THREE.SphereGeometry(.02, 8, 6), red)); R.head = bow; R.fig.add(bow); }
      R.rt = { react: 0, fan: 0, nextFan: 3 + i * 4, kind: '' }; R.tick = 0; CLUBI.groups.sauna.add(R.fig);
    });
    CP.guests.forEach(R => guestPose(R, 0)); if (CLUBI.mode === 'sauna') cpGuestsSync();
  } catch (e) { console.warn('sauna guests not used:', e && e.message); } finally { CP.loadingGuests = false; }
}
function cpGuestsSync() { /* the figures live in the sauna group, which the room already shows and hides */ }
function guestPose(R, dt) {
  R.tick += dt; const t = R.tick + R.i * 1.7, amp = cpReduce() ? .3 : 1, S = R.S, hip = R.hip, V = (x, y, z) => new V3(x * S, y, z * S), rt = R.rt;
  cpReset(R);
  // legs: knees forward and a little down, shins hanging
  const spread = R.i === 1 ? .09 : .065;
  cpAim(R, 'thigh_l', new V3(spread, -.22, 1)); cpAim(R, 'thigh_r', new V3(-spread, -.22, 1)); cpAim(R, 'calf_l', new V3(.02, -1, -.16)); cpAim(R, 'calf_r', new V3(-.02, -1, -.16));
  const br = Math.sin(t * 1.5) * .014 * amp; cpTurn(R, 'spine_02', [br - .03, 0, 0]); cpTurn(R, 'spine_03', [br * 1.4 - .02, 0, 0]);
  if (rt.react > 0) rt.react -= dt; if (rt.fan > 0) rt.fan -= dt; else { rt.nextFan -= dt; if (rt.nextFan <= 0) { rt.fan = 3.2; rt.nextFan = 11 + R.i * 3 + Math.random() * 6; } }
  const lapL = V(.11, hip + .02, .34), lapR = V(-.11, hip + .02, .34), reacting = rt.react > 0;
  if (reacting) { // a squeal, a shrug: hands up by the chest, shoulders up
    const k = Math.sin(Math.min(1, rt.react / 1.6) * Math.PI);
    cpIK(R, 'l', V(.1, hip + .38 + .05 * k, .2), new V3(.8, -.6, -.2)); cpIK(R, 'r', V(-.1, hip + .38 + .05 * k, .2), new V3(-.8, -.6, -.2));
  } else if (rt.fan > 0 && R.i !== 2) { // fanning her face with a hand
    const w = Math.sin(t * 9) * .035 * amp; cpIK(R, R.i === 0 ? 'r' : 'l', V((R.i === 0 ? -1 : 1) * (.09 + w), hip + .56, .2), new V3(R.i === 0 ? -.8 : .8, -.6, -.1)); cpIK(R, R.i === 0 ? 'l' : 'r', R.i === 0 ? lapL : lapR, new V3(R.i === 0 ? .8 : -.8, -.5, .1));
  } else if (R.i === 2) { // Willow: arms crossed, eyes closed-ish (head tipped back a touch)
    cpIK(R, 'l', V(-.09, hip + .34, .17), new V3(.5, -1, .1)); cpIK(R, 'r', V(.09, hip + .31, .17), new V3(-.5, -1, .1));
  } else { cpIK(R, 'l', lapL, new V3(.8, -.5, .1)); cpIK(R, 'r', lapR, new V3(-.8, -.5, .1)); }
  // head: toward you (the camera), with a lazy drift while nobody is looking
  const cam = CLUBI.cam ? CLUBI.cam.position : new V3(9, 1.5, 0), drift = Math.sin(t * .35) * .25 * amp, look = reacting ? .5 : R.i === 2 ? .35 : .75;
  cpLookAt(R, cam, .9, .4, look); cpTurn(R, 'head', [R.i === 2 ? -.12 : 0, drift * .5, Math.sin(t * .5) * .03 * amp], 1);
  if (R.robe) { const a = new V3(), b = new V3(), up = new V3(0, 1, 0), d = new V3(); for (const m of R.robe) { cpPos(R, m.userData.a, a); cpPos(R, m.userData.b, b); d.copy(b).sub(a); const L = d.length() || .01; m.position.copy(a).addScaledVector(d, .5); m.scale.set(1, L * 1.04, 1); m.quaternion.setFromUnitVectors(up, d.divideScalar(L)); } }
  if (R.head) { // follow the head bone: the turban sits on it, the flower and bow at her hair
    const hp = cpPos(R, 'head', new V3()), hq = R.bones.head.getWorldQuaternion(new THREE.Quaternion()); R.fig.getWorldQuaternion(_cqi).invert(); hq.premultiply(_cqi);
    const dq = hq.clone().multiply(R.restQ.head.clone().invert()), off = R.i === 2 ? new V3(0, .075 * S + .015, -.01) : R.i === 0 ? new V3(.085 * S, .055 * S, .045 * S) : new V3(0, .12 * S, -.045 * S);
    R.head.position.copy(hp).add(off.applyQuaternion(dq)); R.head.quaternion.copy(dq);
    if (R.i === 0) R.head.rotation.y += .5; // the flower faces forward
  }
}
function cpGuestsReact(kind) {
  if (!CP.guests.length) return; CP.guests.forEach((R, i) => { R.rt.react = 1.4 + i * .25; R.rt.kind = kind; });
}
function cpGuestSay(kind) {
  if (!CP.guests.length) return; const set = cpFam() ? SAUNA_GUEST_LINES.fam : SAUNA_GUEST_LINES.classic, i = CP.saunaTurn = ((CP.saunaTurn || 0) + 1 + (Math.random() < .4 ? 1 : 0)) % 3, d = GD_SIS[i], arr = set[d.id][kind] || set[d.id].chat;
  ciBubbleSay(cpPick(arr), d.name, 4.8); CP.lastGuest = d.id;
}

/* ---------------- Per-frame ---------------- */
function cpFrame(dt) {
  if (CP.gus) { if (CP.gus.fig.visible = CLUBI.mode !== 'sauna') { gusPose(dt); gusNear(dt); } }
  if (CP.guests.length && CLUBI.groups && CLUBI.groups.sauna.visible) { CP.guests.forEach(R => guestPose(R, dt)); }
  const S = CLUBI.sauna; if (CLUBI.mode === 'sauna' && S && S.sitting && !S.over && CP.guests.length) { CP.saunaT += dt; if (CP.saunaT > CP.nextGuestLine) { CP.saunaT = 0; CP.nextGuestLine = 13 + Math.random() * 5; cpGuestSay(S.heat > SAUNA_ZONE ? 'hot' : 'chat'); } }
}
function gusNear(dt) {
  if (!CP.guests.length && typeof CW !== 'undefined' && CW.active && Math.hypot(CW.x - 7.2, CW.y) < 5.5) cpLoadGuests(); // walking toward the sauna: fetch Flo, Pippa and Willow now // walking up to the bar: Gus looks up, says hello, and now and then a line
  if (!(typeof CW !== 'undefined' && CW.active && CLUBI.mode === 'lobby')) return; const d = Math.hypot(CW.x - GUS.spot.x, CW.y - GUS.spot.y);
  CP.near = d < 3.4; if (!CP.near) { CP.greeted = Math.min(CP.greeted, CLUBI.t - 20); return; }
  if (CLUBI.t - CP.greeted > 26 && ciEl('ciBubble').hidden) { CP.greeted = CLUBI.t; CP.wave = cpReduce() ? 0 : 1.6; ciBubbleSay(cpPick(Math.random() < .45 ? cpLines().near : cpLines().greet), GUS.short, 4.5); }
}
{
  const baseCam = ciCamStep; ciCamStep = function (dt) { try { cpFrame(dt); } catch (e) { console.error('clubhouse people', e); } return baseCam.apply(this, arguments); };
  const basePose = ciPose; ciPose = function (view) {
    if (view === 'bar') { const a = innerWidth / innerHeight, rad = d => d * Math.PI / 180, vf = Math.min(70, 2 * Math.atan(Math.tan(rad(66) / 2) / a) * 180 / Math.PI); return { pos: B(a < 1 ? 5.7 : 4.9, a < 1 ? -.9 : -1.15, 1.6), look: B(a < 1 ? 5.7 : 5.9, -4.2, a < 1 ? 1.0 : 1.4), fov: vf }; }
    return basePose.apply(this, arguments);
  };
  const baseLoad = ciLoad; ciLoad = function () { return baseLoad.apply(this, arguments).then(ok => { if (ok && !window.CCG_NO_PEOPLE) { cpLoadGus(); setTimeout(() => { if (CLUBI.on) cpLoadGuests(); }, 20000); } return ok; }); };
  const baseSE = ciSaunaEnter; ciSaunaEnter = function () { baseSE.apply(this, arguments); CP.saunaT = 0; CP.nextGuestLine = 9; if (CLUBI.ready && !window.CCG_NO_PEOPLE) cpLoadGuests(); };
  const baseSL = ciSaunaLadle; ciSaunaLadle = function () { const n = CLUBI.sauna.ladles; baseSL.apply(this, arguments); const S = CLUBI.sauna; if (S.ladles > n) { cpGuestsReact('ladle'); if (S.ladles % 3 === 2) setTimeout(() => { if (CLUBI.mode === 'sauna') cpGuestSay('ladle'); }, 900); } };
  const baseHot = ciSaunaTooHot; ciSaunaTooHot = function () { const was = CLUBI.sauna.over; baseHot.apply(this, arguments); if (!was) { cpGuestsReact('hot'); cpGuestSay('hot'); } };
  const baseBonus = ciSaunaBonus; ciSaunaBonus = function () { const was = CLUBI.sauna.bonus; baseBonus.apply(this, arguments); if (!was) setTimeout(() => { if (CLUBI.mode === 'sauna') cpGuestSay('bonus'); }, 1400); };
}
ciEl('saLadle').onclick = ciSaunaLadle; if (window.__ci) Object.assign(window.__ci, { saunaLadle: ciSaunaLadle, bar: ciBar });
window.__ciPeople = { famLines: () => ({ gus: GUS.fam, guests: SAUNA_GUEST_LINES.fam }), BAR_DESC_FAM, CP, GUS, menu: barMenu, order: ciBarOrder, bar: ciBar, get gus() { return CP.gus; }, get guests() { return CP.guests; }, barAlcohol: cpAlcohol, loadGus: cpLoadGus, loadGuests: cpLoadGuests, guestSay: cpGuestSay, board: ciBarBoard };
