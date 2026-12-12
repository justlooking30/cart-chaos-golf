'use strict';
// Drinks on demand and Daisy's drinks station (cups, ice, pours, garnishes, cigars).

/* ---------------- Drinks on demand ---------------- */
/* The full list of drinks Daisy can make. The menu shows 4 of them each day (see drinksOfDay) plus the footlong. alc: contains alcohol. */
const DRINK_POOL = [
  { name: 'Ice water', price: 0, desc: 'On the house.', line: "Ice water, coming right up. Hydration first, hon!", mix: { liquid: 0xcfe9ff, clear: true, ice: true, garnish: 'lemon' } },
  { name: 'Fresh lemonade', price: 0, desc: 'Squeezed this morning.', line: 'One lemonade! Fresh squeezed, just for you.', mix: { liquid: 0xfff07a, ice: true, garnish: 'lemon' } },
  { name: 'Iced tea', price: 0, desc: 'Sweet or unsweet, your call.', line: "Iced tea! I made it sweet. You're welcome.", mix: { liquid: 0x9a5220, ice: true, garnish: 'lemon' } },
  { name: 'Half & half', price: 0, desc: 'Half iced tea, half lemonade.', line: 'Half tea, half lemonade. A classic choice.', mix: { liquid: 0xd39a3a, ice: true, garnish: 'lemon' } },
  { name: 'Sports drink', price: 0, desc: 'Your sprint lasts twice as long in your next chase.', perk: 'sprint', line: "Sports drink! You'll need it if you keep hitting it into the trees.", mix: { liquid: 0x3fa9ff, ice: true } },
  { name: 'Cold brew', price: 0, desc: 'Steady hands: the swing meter moves slower on your next shot.', perk: 'steady', line: 'Cold brew, extra strong. Steady hands now!', mix: { liquid: 0x3a2214, ice: true } },
  { name: 'Beer', alc: true, price: 0, desc: 'Ice cold, from the bottom of the cooler.', line: 'One cold beer. Pace yourself, champ!', mix: { liquid: 0xe3a52a, ice: false } },
  { name: 'Hard seltzer', alc: true, price: 0, desc: 'Lime, naturally.', line: 'Lime seltzer! Ooh, fancy.', mix: { liquid: 0xeef8dc, clear: true, ice: true, garnish: 'lime' } },
  { name: "Daisy's Special: Cart Path Cooler", alc: true, price: 0, desc: 'Her own recipe: watermelon, cucumber, honey-lime, a splash of gin and soda, with fresh mint.', line: "My Cart Path Cooler! Watermelon, cucumber and a little gin. I invented it myself.", mix: { liquid: 0xff6f8a, ice: true, garnish: 'mint' } },
  { name: 'Transfusion', alc: true, price: 0, desc: 'Vodka, grape juice, ginger ale and a squeeze of lime.', line: 'A Transfusion! Vodka, grape and ginger ale. The back nine favorite.', mix: { liquid: 0x8e3f86, ice: true, garnish: 'lime' } },
  { name: 'Virgin Transfusion', price: 0, desc: 'Grape juice, ginger ale and lime. No vodka.', line: 'Virgin Transfusion! All the grape, none of the vodka.', mix: { liquid: 0x9a4a90, ice: true, garnish: 'lime' } },
];
const FOOTLONG = { name: 'Footlong hot dog', price: 0, desc: 'A full twelve inches. Mustard already on it.', line: "One footlong! A full twelve inches, mustard's already on it." };
/* Cigars are not on the menu: when alcohol & cigars is on, Daisy sometimes offers one after an alcoholic drink (cigarOfferGate). */
const CIGARS = [
  { name: 'Cigar', alc: true, price: 8, desc: 'A mild one from her cedar box. She can light it for you.', line: 'One cigar, from the cedar box.', cigar: true },
  { name: 'Premium cigar', alc: true, price: 15, desc: 'Hand-rolled, darker wrapper, in its own cedar sleeve.', line: 'The premium one! Straight from the cedar box.', cigar: true },
];
const DRINKS = []; // the menu as shown right now (5 items); ui.js picks from it with keys 1-5
let OFFER_CHANCE = .3; // how often an alcoholic drink is followed by a cigar offer (when alcohol & cigars is on)
const MIX_LINES = {
  greet: ["Daisy's Special is on today. Want to try one?"],
  greetDrive: ['I can mix you something from the back. What sounds good?'],
  ice: ['Extra ice, coming up!', "Lots of ice. It's hot out here!", 'A big scoop of ice, just how you like it.'],
  noIce: ['Pouring it nice and slow, so it is not all foam.'],
  hand: ['Here you go, hon!', 'Fresh and cold. Enjoy!', "Cheers! Don't spill it on your scorecard."],
  cigarOffer: 'Want me to light it for you?',
  cigarYes: ['Okay, hold still. Mind the flame.', 'Sure thing. One second.'],
  cigarNo: ['No problem. Save it for the nineteenth hole.', "Okay! It's all yours."],
  cigarHand: ['There you go. Blow it away from my cart, please!', 'All lit. Enjoy the walk.'],
  busy: ["Hang on, hon, I'm still making the last one!"],
};
/* Today's menu: 4 drinks picked from the pool by a shuffle seeded with the local date (YYYY-MM-DD), so everyone sees the same four on a given day and they change at
   midnight. At least one is always alcohol-free; with alcohol off the pool is the alcohol-free drinks only. The footlong is always on, as item 5. */
const dateKey = d => { d = d || new Date(); const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
function drinksOfDay(key, alcoholOn) {
  let h = 2166136261; for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); }
  let seed = h >>> 0; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = DRINK_POOL.filter(d => alcoholOn || !d.alc);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  const pick = a.slice(0, 4);
  if (!pick.some(d => !d.alc)) pick[3] = a.find(d => !d.alc);
  return pick;
}
function menuToday() { return [...drinksOfDay(dateKey(), ADULT.alcohol), FOOTLONG]; }
function showDrinkMenu() {
  if (G.state !== 'drive') touchMode('none'); // the aim controls (arrows, CLUB, SWING) hide during an order and handover; endEncounter() puts 'aim' back
  DRINKS.length = 0; DRINKS.push(...menuToday());
  const list = $('drinkList'); list.textContent = '';
  DRINKS.forEach((d, i) => {
    const b = document.createElement('button'); b.type = 'button';
    const nm = document.createElement('b'); nm.textContent = `${i + 1}. ` + d.name;
    const pr = document.createElement('span'); pr.className = 'price'; pr.textContent = d.price ? '$' + d.price : 'On the house';
    const ef = document.createElement('span'); ef.className = 'eff'; ef.textContent = d.desc;
    b.append(pr, nm, ef); b.onclick = () => chooseDrink(d); list.appendChild(b);
  });
  $('drinkMenu').classList.remove('hidden'); G.drinksMenu = true;
}
function hideDrinkMenu() { $('drinkMenu').classList.add('hidden'); G.drinksMenu = false; }
const drinkMoving = () => G.state === 'drive' && !DRV.boat && (Math.abs(cart.v) > 1.5 || DRV.air > 0);
function openDrinks() {
  if (G.drinksMenu) return;
  if (G.state === 'drive') {
    if (isTouch && drinkMoving()) { showMsg('Stop the cart first', 'Then tap 🍹 to order a drink', 1.8); return; } // on a phone the menu covers the stick: only while parked
    if (MIX.active || MIX.holding) { say(MIX_LINES.busy[0], 2); return; }
    say(pick(["Thirsty? I've got the cooler right here.", 'What can I get you, driver?', ...MIX_LINES.greetDrive]), 60); showDrinkMenu(); return;
  }
  if (rideActive()) { rideOrder(); return; } // riding to the ball with Daisy: she pulls over
  if (G.state !== 'aim' || G.meter.phase !== 0) return;
  G.savedAim = { yaw: G.aimYaw, club: G.club };
  startEncounter('order', pick(['What can I get you, hon?', 'Somebody order a drink? What sounds good?', 'Cart girl at your service! What are we having?', ...(drinksOfDay(dateKey(), ADULT.alcohol).some(d => /Special/.test(d.name)) ? MIX_LINES.greet : [])]));
}
function chooseDrink(d) {
  hideDrinkMenu(); dmgDrink(d); if (d.price) G.tab += d.price; else G.served++; /* food and drink are on the house; only a cigar is still charged */ if (d.perk) G.perks[d.perk] = true; sfx.cheer();
  const made = !!(d.mix || d.cigar);
  MIX.offer = ADULT.alcohol && !!d.alc && !d.cigar && Math.random() < OFFER_CHANCE; // after the handover she may offer a cigar
  if (G.state === 'drive') {
    say(d.line, 3); showMsg(d.name + (d.price ? ` · $${d.price}` : ' · on the house'), d.perk ? d.desc : '', 2.4);
    const after = () => cigarOfferDrive(); // Free Drive: once the drink has been handed over she may offer a cigar
    if (made) startMix(d, () => { if (!serveBegin(null, after)) { DRV.serveT = 2.4; setTimeout(after, 3000); } }); else { DRV.serveT = 2.4; setTimeout(after, 3000); } // on foot when parked (see serveBegin), else across from the seat
    return;
  }
  if (G.enc && G.enc.type === 'order') {
    const e = G.enc; e.t = 0; e.foot = undefined; e.offered = !!d.cigar || !MIX.offer; say(d.line, 3); showMsg(d.name + (d.price ? ` · $${d.price}` : ' · on the house'), d.perk ? d.desc : '', 2.6);
    if (made) { e.phase = 'mix'; startMix(d, () => { if (G.enc === e) { e.phase = 'serve'; e.t = 0; } }); } else e.phase = 'serve';
  }
}
function cancelDrinks() {
  hideDrinkMenu(); say(pick(['No worries! Holler if you change your mind.', "Okay! I'll be around."]), 2.2);
  if (G.enc && G.enc.type === 'order') { G.enc.phase = 'serve'; G.enc.t = 2.2; }
}

/* ---------------- Daisy makes it: cup, ice, pour, garnish (or a cigar, lit if you like) ---------------- */
const mixProps = new THREE.Group(); cart.group.add(mixProps);
const MIX = { active: false, holding: false, asking: false, d: null, steps: [], i: 0, t: 0, dir: -1, front: 1, back: 0, onDone: null,
  props: {}, cupArm: -1, cigArm: -1, scoopArm: -1, bottleArm: -1, lighterArm: -1, ice: 0, level: 0, tilt: 0, roll: 0, smoking: false, smokeT: 0, falling: [], puffs: [] };
{
  const P = MIX.props;
  // the cup she builds the drink in: clear plastic, liquid that fills up, ice cubes, garnish and a straw
  const cup = new THREE.Group();
  const shell = new THREE.Mesh(new THREE.LatheGeometry([[.001, 0], [.036, 0], [.049, .14], [.052, .142], [.049, .143]].map(([x, y]) => new THREE.Vector2(x, y)), 22),
    new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .04, metalness: 0, transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false }));
  shell.renderOrder = 3; cup.add(shell);
  const liqGeo = new THREE.CylinderGeometry(.047, .035, 1, 20); liqGeo.translate(0, .5, 0);
  const liquid = new THREE.Mesh(liqGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .15, transparent: true, opacity: .85 })); liquid.position.y = .004; liquid.scale.y = .001; liquid.visible = false; liquid.renderOrder = 2; cup.add(liquid);
  const iceM = new THREE.MeshPhysicalMaterial({ color: 0xbfe4ff, roughness: .05, transparent: true, opacity: .9, clearcoat: 1, emissive: 0x1d3442 });
  const cubes = new THREE.InstancedMesh(new THREE.BoxGeometry(.026, .026, .026), iceM, 6), dm = new THREE.Object3D();
  [[-.012, .016, -.01], [.013, .017, .01], [-.004, .02, .016], [.01, .04, -.012], [-.014, .043, .008], [.003, .066, 0]].forEach(([x, y, z], k) => { dm.position.set(x, y, z); dm.rotation.set(k * .9, k * 1.3, k * .4); dm.updateMatrix(); cubes.setMatrixAt(k, dm.matrix); });
  cubes.count = 0; cubes.renderOrder = 1; cup.add(cubes);
  const garnish = new THREE.Group(); garnish.position.set(.04, .136, 0); cup.add(garnish);
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(.005, .005, .2, 8), M(0xff5fa2, { roughness: .5 })); straw.position.set(-.014, .12, .008); straw.rotation.z = .18; straw.visible = false; cup.add(straw);
  cup.userData = { liquid, cubes, garnish, straw }; P.cup = cup;
  P.scoop = makeScoop();
  const bottle = new THREE.Group(), bMesh = new THREE.Mesh(cart.station.bottleGeo, new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: .08, transparent: true, opacity: .6, clearcoat: 1 }));
  bMesh.position.y = -.12; bottle.add(bMesh); bottle.userData = { mesh: bMesh, mouth: new V3(0, .18, 0) }; P.bottle = bottle;
  const sGeo = new THREE.CylinderGeometry(.005, .007, 1, 6); sGeo.translate(0, -.5, 0);
  P.stream = new THREE.Mesh(sGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .1, transparent: true, opacity: .8 }));
  P.cigar = makeCigar(); P.lighter = makeLighter();
  for (const k of ['cup', 'scoop', 'bottle', 'stream', 'cigar', 'lighter']) { P[k].visible = false; mixProps.add(P[k]); }
  // ice that drops from the scoop into the cup
  for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.BoxGeometry(.03, .03, .03), iceM); m.visible = false; mixProps.add(m); MIX.falling.push({ m, on: false, v: new V3() }); }
  // a few soft smoke puffs off the cigar tip
  const smokeTex = canvasTex(64, (x, S) => { const gr = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(235,235,235,.9)'); gr.addColorStop(.5, 'rgba(220,220,220,.35)'); gr.addColorStop(1, 'rgba(220,220,220,0)'); x.fillStyle = gr; x.fillRect(0, 0, S, S); }, false);
  for (let k = 0; k < 8; k++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 })); sp.visible = false; mixProps.add(sp); MIX.puffs.push({ sp, age: 9, v: new V3() }); }
}
sfx.clink = () => { const f = 2500 + Math.random() * 900; tone(f, .07, 'sine', .09); tone(f * 1.48, .05, 'triangle', .04, 0, .018); };
sfx.rattle = () => { noise(.16, .12, 2600); for (let k = 0; k < 3; k++) tone(1900 + Math.random() * 1400, .04, 'sine', .05, 0, .03 + k * .05); };
sfx.pour = () => { noise(1.0, .07, 900); tone(380, .9, 'sine', .03, 160); };
sfx.lighter = () => { tone(2300, .02, 'square', .05); noise(.45, .06, 700); };

// points in cart space the hands work at, for the seat she is in
function mixFacing() { const a = MIX.dir * (MIX_TURN.ry + MIX_TURN.sy); return new V3(Math.sin(a), 0, Math.cos(a)); }
function mixSide(arm) { const a = MIX.dir * (MIX_TURN.ry + MIX_TURN.sy), sx = arm ? 1 : -1; return new V3(sx * Math.cos(a), 0, -sx * Math.sin(a)); }
function mixPoint(key) {
  const st = cart.station, gp = cart.girl.position, f = mixFacing(), hold = gp.clone().addScaledVector(f, MIX.stand ? .42 : .4).setY(MIX.stand ? 1.32 : 1.36); // shoulder height, clear of the sign on the back of the cabinet (the cup hangs .075 below the wrist)
  const bs = mixSide(MIX.back);
  switch (key) {
    case 'hold': return hold;
    case 'handoff': return hold.clone().addScaledVector(bs, .05).add(new V3(0, .03, 0));
    case 'overCup': return hold.clone().addScaledVector(bs, .1).add(new V3(0, MIX.stand ? .1 : .13, 0));
    case 'pourAt': return hold.clone().addScaledVector(bs, .17).add(new V3(0, MIX.stand ? .17 : .28, 0));
    case 'rim': return hold.clone().addScaledVector(bs, .05).add(new V3(0, .12, 0));
    case 'flame': return hold.clone().addScaledVector(bs, .075).add(new V3(0, -.06, 0)); // under the cigar's foot
    case 'cups': return st.cups.clone();
    case 'bin': return new V3(st.bin.x, st.bin.y, st.bin.z);
    case 'bottles': return new V3(st.bottles.x, st.bottles.y, st.bottles.z + .08);
    case 'tray': return st.tray.clone();
    case 'box': return st.box.clone();
    case 'lighter': return st.lighterAt.clone();
  }
  return hold;
}
function resetMix(keepOut) { // keepOut: drop the props but leave her where she is (the handover on foot)
  if (!keepOut) serveRestore();
  const P = MIX.props, st = cart.station;
  MIX.active = MIX.holding = MIX.asking = false; MIX.onDone = null; MIX.smoking = false; MIX.d = null; MIX.stand = false;
  MIX.cupArm = MIX.cigArm = MIX.scoopArm = MIX.bottleArm = MIX.lighterArm = -1;
  for (const k of ['cup', 'scoop', 'bottle', 'stream', 'cigar', 'lighter']) P[k].visible = false;
  MIX.falling.forEach(f => { f.on = false; f.m.visible = false; });
  MIX.puffs.forEach(p => { p.age = 9; p.sp.visible = false; });
  st.scoop.visible = true; st.lighter.visible = true; st.cigars.forEach(c => c.visible = true);
  $('cigarAsk').classList.add('hidden');
}
function startMix(d, onDone) {
  resetMix();
  const P = MIX.props, cu = P.cup.userData;
  Object.assign(MIX, { active: true, d, onDone, i: 0, t: 0, ice: 0, level: 0, tilt: 0, roll: 0 });
  MIX.dir = cart.girl.position.x > 0 ? -1 : 1; MIX.front = MIX.dir < 0 ? 1 : 0; MIX.back = 1 - MIX.front;
  cu.cubes.count = 0; cu.liquid.visible = false; cu.liquid.scale.y = .001; cu.straw.visible = false; cu.garnish.clear();
  P.cigar.userData.ember.material.emissiveIntensity = 0;
  const S = MIX.steps = [];
  if (d.cigar) {
    S.push({ mode: 'reach', dur: .5, back: 'box' });
    S.push({ mode: 'reach', dur: .4, back: 'box', end: () => { cart.station.cigars[0].visible = false; MIX.cigArm = MIX.back; snapProp(P.cigar); } });
    S.push({ mode: 'mix', dur: .5, front: 'hold', back: 'handoff', end: () => { MIX.cigArm = MIX.front; } });
    S.push({ mode: 'mix', dur: 0, front: 'hold', ask: true, on: () => { MIX.asking = true; MIX.askKind = 'light'; say(MIX_LINES.cigarOffer, 30); $('cigarAsk').classList.remove('hidden'); } });
  } else {
    const m = d.mix;
    cu.liquid.material.color.setHex(m.liquid); cu.liquid.material.opacity = m.clear ? .35 : .88;
    P.stream.material.color.setHex(m.liquid); P.stream.material.opacity = m.clear ? .45 : .85;
    P.bottle.userData.mesh.material.color.setHex(m.clear ? 0xeef6ff : m.liquid); P.bottle.userData.mesh.material.opacity = m.clear ? .45 : .75;
    S.push({ mode: 'reach', dur: .45, back: 'cups' });
    S.push({ mode: 'reach', dur: .35, back: 'cups', end: () => { MIX.cupArm = MIX.back; snapProp(P.cup); sfx.clink(); } });
    S.push({ mode: 'mix', dur: .45, front: 'hold', back: 'handoff', end: () => { MIX.cupArm = MIX.front; } });
    if (m.ice) {
      S.push({ mode: 'scoop', dur: .5, front: 'hold', back: 'bin', end: () => { cart.station.scoop.visible = false; MIX.scoopArm = MIX.back; MIX.roll = 0; P.scoop.userData.load.visible = true; P.scoop.userData.load.children.forEach(c => c.visible = true); snapProp(P.scoop); sfx.rattle(); } });
      S.push({ mode: 'scoop', dur: 1.05, front: 'hold', back: 'overCup', on: () => say(pick(MIX_LINES.ice), 2.2), tick: dumpIce });
      S.push({ mode: 'pour', dur: .4, front: 'hold', back: 'bin', end: () => { MIX.scoopArm = -1; P.scoop.visible = false; cart.station.scoop.visible = true; MIX.bottleArm = MIX.back; MIX.tilt = 0; snapProp(P.bottle); } });
    } else S.push({ mode: 'pour', dur: .45, front: 'hold', back: 'bottles', on: () => setTimeout(() => { if (MIX.d === d) say(MIX_LINES.noIce[0], 2.4); }, 1500), end: () => { MIX.bottleArm = MIX.back; MIX.tilt = 0; snapProp(P.bottle); } });
    S.push({ mode: 'pour', dur: 1.15, front: 'hold', back: 'pourAt', on: () => sfx.pour(), tick: pourTick });
    S.push({ mode: 'mix', dur: .35, front: 'hold', back: 'bottles', end: () => { MIX.bottleArm = -1; P.bottle.visible = false; P.stream.visible = false; } });
    if (m.garnish) {
      S.push({ mode: 'mix', dur: .4, front: 'hold', back: 'tray' });
      S.push({ mode: 'mix', dur: .35, front: 'hold', back: 'rim', end: () => { const gn = makeGarnish(m.garnish); if (m.garnish === 'mint') gn.position.set(-.01, -.01, 0); cu.garnish.add(gn); cu.straw.visible = true; } });
    } else S.push({ mode: 'mix', dur: .3, front: 'hold', back: 'rim', end: () => { cu.straw.visible = true; } });
  }
  if (serveCanMix()) { // on land with the cart stopped she gets out and works standing at the back of the cart, where she can reach everything
    MIX.stand = true; MIX.dir = 0; MIX.front = d.cigar ? 1 : 0; MIX.back = 1 - MIX.front; S.unshift({ custom: serveOutStep, mode: 'carry' });
  }
  if (S[0].on) S[0].on();
}
/* ---- the cigar offer: after an alcoholic drink (alcohol & cigars on) Daisy sometimes asks "Care for a cigar with that?". Yes starts a normal cigar order (which then
   asks whether to light it); No carries on. It reuses the "light it?" dialog and its Y / N keys. ---- */
function cigarOfferAsk(onYes, onNo) {
  MIX.asking = true; MIX.askKind = 'offer'; MIX.offerYes = onYes; MIX.offerNo = onNo; MIX.offer = false;
  const box = $('cigarAsk'); box.querySelector('b').textContent = 'Care for a cigar with that? ($8)'; box.setAttribute('aria-label', 'Cigar?'); box.classList.remove('hidden');
  say('Care for a cigar to go with that?', 30);
}
function cigarOfferGate(e) { // golf and ride-along: called when the encounter would end after a serve; true if the offer is up and the encounter waits for the answer
  if (!MIX.offer || e.offered || !ADULT.alcohol) return false;
  e.offered = true; e.phase = 'menu'; e.t = 0; poseGirl(cart.girl, 'sit', 0);
  cigarOfferAsk(() => chooseDrink(CIGARS[Math.random() < .25 ? 1 : 0]), () => { if (G.enc === e) { e.foot = false; e.phase = 'serve'; e.t = 3.3; } });
  return true;
}
function cigarOfferDrive() { // Free Drive
  if (!MIX.offer || !ADULT.alcohol || G.state !== 'drive' || DRV.boat || MIX.active || MIX.holding || SERVE.on || MIX.asking || G.drinksMenu) return;
  cigarOfferAsk(() => chooseDrink(CIGARS[Math.random() < .25 ? 1 : 0]), () => {});
}
function answerCigar(yes) {
  if (!MIX.asking) return;
  if (MIX.askKind === 'offer') {
    MIX.asking = false; MIX.askKind = ''; $('cigarAsk').classList.add('hidden'); $('cigarAsk').querySelector('b').textContent = 'Want me to light it for you?';
    const f = yes ? MIX.offerYes : MIX.offerNo; MIX.offerYes = MIX.offerNo = null; if (f) f(); return;
  }
  MIX.asking = false; $('cigarAsk').classList.add('hidden');
  const P = MIX.props, S = MIX.steps;
  if (yes) {
    say(pick(MIX_LINES.cigarYes), 2.2);
    S.push({ mode: 'light', dur: .5, front: 'hold', back: 'lighter', end: () => { cart.station.lighter.visible = false; MIX.lighterArm = MIX.back; snapProp(P.lighter); } });
    S.push({ mode: 'light', dur: 1.7, front: 'hold', back: 'flame', tick: lightTick });
    S.push({ mode: 'mix', dur: .45, front: 'hold', back: 'lighter', end: () => { MIX.lighterArm = -1; P.lighter.visible = false; P.lighter.userData.flame.visible = false; cart.station.lighter.visible = true; } });
    MIX.lit = true;
  } else { say(pick(MIX_LINES.cigarNo), 2.4); MIX.lit = false; }
  MIX.i++; MIX.t = 0; if (S[MIX.i] && S[MIX.i].on) S[MIX.i].on();
}
function dumpIce(k) {
  const P = MIX.props, load = P.scoop.userData.load.children;
  MIX.roll = k < .3 ? 0 : k < .8 ? MIX.dir * 1.9 : 0;
  // cubes slide off the scoop one by one once it tips
  const n = Math.floor(clamp((k - .36) / .38, 0, 1) * load.length + .001);
  for (let j = 0; j < load.length; j++) if (j < n && load[j].visible) {
    load[j].visible = false;
    const f = MIX.falling.find(o => !o.on); if (!f) continue;
    P.scoop.userData.bowl.getWorldPosition(f.m.position); cart.group.worldToLocal(f.m.position);
    f.m.position.y += .02; f.v.set((Math.random() - .5) * .3, .2, (Math.random() - .5) * .3); f.on = true; f.m.visible = true; f.m.rotation.set(j, j * 2, 0);
  }
}
function pourTick(k, dt) {
  const P = MIX.props, cu = P.cup.userData;
  MIX.tilt = k < .2 ? lerp(0, 2.05, k / .2) : k < .82 ? 2.05 : lerp(2.05, 0, (k - .82) / .18);
  const flowing = MIX.tilt > 1.55;
  P.stream.visible = flowing;
  if (flowing) { cu.liquid.visible = true; MIX.level = Math.min(.9, MIX.level + dt * 1.25); }
}
function lightTick(k) {
  const P = MIX.props, fl = P.lighter.userData.flame, on = k > .12 && k < .86;
  if (on && !fl.visible) sfx.lighter();
  fl.visible = on; if (on) { const fk = .85 + Math.random() * .3; fl.scale.set(fk, .9 + Math.random() * .25, fk); }
  P.cigar.userData.ember.material.emissiveIntensity = clamp((k - .3) / .4, 0, 1) * 1.6;
  if (k > .5) MIX.smoking = true;
}
/* ---------------- Grip: whatever she carries sits in her palm with the fingers around it ----------------
   The retargeted wrist is just the forearm's continuation, so a held item used to hang off the wrist point at a guessed offset. With the model on, after the bones are
   posed (mixAfterSync) each item's hand is turned so the thumb runs along the item's own axis (a cup's is up, the bottle's is its tilt, the cigar's and scoop's lie along
   them), the fingers are curled around it, and the item is placed against the palm: palm centre + palm normal * (item radius + skin). The hand rest vectors come from the
   rest pose captured in glbAttach, so it works the same on both outfits (same rig). Fingers go back to rest the moment the hand is free. */
const GRIP = { w: { l: 0, r: 0 }, want: { l: 0, r: 0 }, kind: { l: null, r: null }, t: 0, cache: new WeakMap() };
// curl angles (radians) at the 01 / 02 / 03 finger joints, and the thumb's, per kind of hold
const GRIP_CURL = { fist: { f: [.5, .85, .6], t: [.2, .35, .3] }, pinch: { f: [.7, 1.0, .7], t: [.25, .4, .3] } };
const _gq = new THREE.Quaternion(), _gq2 = new THREE.Quaternion(), _gm = new THREE.Matrix4(), _gm2 = new THREE.Matrix4(), _gv = new V3(), _gv2 = new V3(), _gv3 = new V3();
function gripSide(i) { const m = DAISY.glb; if (m) for (const sd of ['l', 'r']) if ((m.side['upperarm_' + sd] ?? (sd === 'l' ? 1 : 0)) === i && m.bones['hand_' + sd]) return sd; return null; }
function gripRest(m, sd) { // rest-pose frame of the hand in figure space: d fingers, s thumb side, n palm normal; the finger bones with their own curl axes
  const key = m.bones['hand_' + sd]; let r = GRIP.cache.get(key); if (r !== undefined) return r;
  const P = m.restP, B = m.bones; r = null;
  if (P['hand_' + sd] && P['middle_01_' + sd] && P['index_01_' + sd] && P['pinky_01_' + sd]) {
    const hp = P['hand_' + sd], d = P['middle_01_' + sd].clone().sub(hp), palmLen = d.length(); d.normalize();
    const s = P['index_01_' + sd].clone().sub(P['pinky_01_' + sd]); s.addScaledVector(d, -s.dot(d)).normalize();
    const n = new V3().crossVectors(d, s); if (n.x * hp.x > 0) n.negate(); // the palm faces the body at rest (toward the midline)
    r = { d, s, n, palmLen, sign: new V3().crossVectors(d, s).dot(n) > 0 ? 1 : -1, handRest: m.rest['hand_' + sd], fing: [] };
    for (const f of ['index', 'middle', 'ring', 'pinky', 'thumb']) for (let k = 1; k <= 3; k++) {
      const nm = f + '_0' + k + '_' + sd, b = B[nm]; if (!b || !m.rest[nm]) continue;
      const axis = new V3().crossVectors(d, n).normalize().applyQuaternion(_gq.copy(m.rest[nm]).invert()); // curl toward the palm, about the bone's own rest-frame axis
      r.fing.push({ b, q0: b.quaternion.clone(), axis, k, thumb: f === 'thumb' });
    }
  }
  GRIP.cache.set(key, r); return r;
}
/* Turn hand `i` to hold something whose axis is A (cart space), curl its fingers, and return the grip point (palm centre pushed out by rg along the palm normal), in cart space. */
function gripHold(i, A, rg, kind) {
  const m = DAISY.glb, sd = gripSide(i); if (!m || !sd) return null;
  const r = gripRest(m, sd); if (!r) return null;
  const B = m.bones, hand = B['hand_' + sd], low = B['lowerarm_' + sd]; if (!low) return null;
  const fig = cart.girl, cq = cart.group.getWorldQuaternion(new THREE.Quaternion()), fq = fig.getWorldQuaternion(new THREE.Quaternion());
  const s = A.clone().applyQuaternion(cq).normalize(); // thumb side runs along the item
  hand.parent.updateWorldMatrix(true, false);
  const hw = hand.getWorldPosition(new V3()), fw = hw.clone().sub(low.getWorldPosition(new V3())).normalize();
  let d = fw.clone().addScaledVector(s, -fw.dot(s)); if (d.lengthSq() < .1) d = new V3(0, -1, 0).addScaledVector(s, s.y); // forearm along the item: fingers point down instead
  d.normalize(); const n = new V3().crossVectors(d, s).multiplyScalar(r.sign);
  _gm.makeBasis(d, s, n); _gm2.makeBasis(_gv.copy(r.d).applyQuaternion(fq), _gv2.copy(r.s).applyQuaternion(fq), _gv3.copy(r.n).applyQuaternion(fq)); // target frame, rest frame (world)
  _gq.setFromRotationMatrix(_gm.multiply(_gm2.transpose())); // rotation taking the rest frame onto the target frame
  _gq2.copy(r.handRest).premultiply(fq).premultiply(_gq); // the hand's target world rotation
  const now = performance.now(), dt = clamp((now - (GRIP.t || now)) / 1000, 0, .1), w = GRIP.w[sd] = Math.min(1, GRIP.w[sd] + dt * 10); GRIP.t = now; GRIP.want[sd] = 1; GRIP.kind[sd] = kind;
  const cur = hand.getWorldQuaternion(new THREE.Quaternion()), tgt = cur.clone().slerp(_gq2, w), pq = hand.parent.getWorldQuaternion(new THREE.Quaternion());
  hand.quaternion.copy(pq.invert().multiply(tgt));
  gripFingers(r, sd, kind, w);
  hand.updateWorldMatrix(false, true);
  // palm centre and normal from the hand as it is now: the rest vectors turned by however far the hand has turned from its rest rotation
  const hq = hand.getWorldQuaternion(new THREE.Quaternion()), delta = hq.multiply(_gq.copy(r.handRest).premultiply(fq).invert());
  const dN = r.d.clone().applyQuaternion(fq).applyQuaternion(delta), nN = r.n.clone().applyQuaternion(fq).applyQuaternion(delta);
  const out = hand.getWorldPosition(new V3()).addScaledVector(dN, r.palmLen * .55).addScaledVector(nN, rg);
  return cart.group.worldToLocal(out);
}
function gripFingers(r, sd, kind, w) {
  const c = GRIP_CURL[kind] || GRIP_CURL.fist;
  for (const f of r.fing) { const a = (f.thumb ? c.t : c.f)[f.k - 1] * w; f.b.quaternion.copy(f.q0).multiply(_gq.setFromAxisAngle(f.axis, a)); }
}
function gripRelease() { // every frame: the hand that is not gripping eases its fingers open and goes back to the pose the retargeting gave it
  const m = DAISY.glb; if (!m) return;
  for (const sd of ['l', 'r']) {
    if (GRIP.want[sd]) { GRIP.want[sd] = 0; continue; }
    if (GRIP.w[sd] <= 0) continue;
    const now = performance.now(), dt = clamp((now - (GRIP.t || now)) / 1000, 0, .1); GRIP.w[sd] = Math.max(0, GRIP.w[sd] - dt * 10);
    const r = gripRest(m, sd); if (r) gripFingers(r, sd, GRIP.kind[sd], GRIP.w[sd]); // the wrist is re-posed by glbSync every frame
  }
}
/* The model's bones are posed in glbSync, which runs AFTER mixFollow in the frame (paulFrame is called later in main.js), so a prop placed from the wrist in
   mixFollow sat where the wrist was one frame earlier: a few cm while she stands, 30 cm or more when a frame is long and the hand is moving (the cigar on the walk).
   mixAfterSync() runs right after the bones are posed and puts every carried prop rigidly on this frame's wrist. */
function mixAfterSync() {
  if (!(MIX.active || MIX.holding)) { gripRelease(); return; }
  MIX.rigid = true; try { mixFollow(0); } finally { MIX.rigid = false; }
  gripRelease();
}
function snapProp(o) { o.userData.snap = true; o.visible = true; }
// runs the timeline and poses Daisy; returns true on the frame the drink is ready to hand over
function updateMix(dt, ctx = {}) {
  if (!MIX.active) return false;
  const S = MIX.steps, s = S[MIX.i];
  if (!s) return finishMix();
  if (MIX.stand) cart.v = 0; // parked while she is out
  if (s.custom) { if (s.custom(dt)) { MIX.i++; MIX.t = 0; if (MIX.i >= S.length) return finishMix(); if (S[MIX.i].on) S[MIX.i].on(); } return false; }
  if (!s.ask) MIX.t += dt;
  const k = s.dur ? clamp(MIX.t / s.dur, 0, 1) : 0;
  if (s.tick) s.tick(k, dt);
  const u = cart.girl.userData;
  poseGirl(cart.girl, s.mode, MIX.t, { stand: MIX.stand, dir: MIX.dir, frontArm: MIX.front, front: s.front ? mixPoint(s.front) : null, back: s.back ? mixPoint(s.back) : null,
    lookYaw: s.ask ? (ctx.lookYaw != null ? ctx.lookYaw : u.lookYaw) : null });
  if (!s.ask && MIX.t >= s.dur) {
    if (s.end) s.end();
    MIX.i++; MIX.t = 0;
    if (MIX.i >= S.length) return finishMix();
    if (S[MIX.i].on) S[MIX.i].on();
  }
  return false;
}
function finishMix() { // ready: she turns to hand it over
  MIX.active = false; MIX.holding = true;
  const cb = MIX.onDone; MIX.onDone = null;
  if (!MIX.d.cigar) say(pick(MIX_LINES.hand), 2.4); else if (MIX.lit) say(pick(MIX_LINES.cigarHand), 2.6);
  if (cb) cb();
  return true;
}
function clearMix() { resetMix(); }

/* ---------------- serving on foot: she climbs out, works standing at the back of the cart, carries the drink to you and climbs back in ----------------
   Only on land with the cart stopped (a golf visit, or Free Drive parked or nearly stopped), and not for Paul. In the water or while moving she works from
   the seat and hands it across as before. The prop stays in her hand (it follows her wrist every frame, rigidly while she walks) until the handover.
   Any key or tap skips the walk. Everything is in cart space while she works at the back, in world space while she walks. */
const SERVE = { on: false, pre: false, ph: '', t: 0, wp: [], bk: [], wi: 0, arm: 1, exit: new V3(), stand: new V3(), rear: new V3(), seatW: new V3(), outFrom: new V3(), dest: new V3(), onDone: null, seatX: .3 };
const serveSpeed = 1.75, serveGround = p => heightAt(p.x, p.z), serveEase = k => k * k * (3 - 2 * k);
const serveLP = (lx, lz) => cart.pos.clone().add(huLocal(lx, lz, cart.h)); // a point beside the cart, cart-local offset on the ground
function serveCanMix() {
  if (DRV.boat || G.pax === 'paul' || SERVE.on || !cart.group.visible) return false;
  if (G.state === 'cart') return true;
  return G.state === 'drive' && Math.abs(cart.v) < 2.5 && DRV.air === 0;
}
function serveToCart(g) { cart.group.updateMatrixWorld(true); const lp = cart.group.worldToLocal(g.position.clone()); scene.remove(g); cart.group.add(g); g.position.copy(lp); g.rotation.set(0, wrap(g.rotation.y - cart.h), 0); }
function serveToWorld(g) { const wp = new V3(); g.getWorldPosition(wp); const yaw = cart.h + g.rotation.y; cart.group.remove(g); scene.add(g); g.position.copy(wp); g.rotation.set(0, yaw, 0); }
function serveRestore() { // anything that ends the order early puts her back in her seat
  const g = cart.girl; if (!SERVE.on && !SERVE.pre && !g.userData.standing && g.parent === cart.group) return;
  SERVE.on = SERVE.pre = false; SERVE.ph = ''; g.userData.standing = false;
  if (g.parent !== cart.group) { scene.remove(g); cart.group.add(g); }
  g.position.set(SERVE.seatX, 0, -.12); g.rotation.set(0, 0, 0); g.userData.cur = null;
}
// the first step of a standing order: out of the seat, round the back of the cart to the station
function serveOutStep(dt) {
  const g = cart.girl, S = SERVE, face = (yaw, r) => { g.rotation.y = lerpAngle(g.rotation.y, yaw, Math.min(1, dt * r)); };
  if (!S.pre) {
    S.pre = true; S.ph = 'out'; S.t = 0; S.seatX = g.position.x; const side = Math.sign(g.position.x) || 1; S.side = side;
    S.exit = serveLP(side * 1.2, -.12); S.exit.y = serveGround(S.exit); S.rear = serveLP(0, -1.56);
    S.pw = [serveLP(side * 1.3, -1.85), S.rear]; S.pw.forEach(p => { p.y = serveGround(p); }); S.wi = 0;
    const wp = new V3(); g.getWorldPosition(wp); S.outFrom = wp.clone();
    cart.group.remove(g); scene.add(g); g.position.copy(wp); g.rotation.set(0, cart.h + g.rotation.y, 0); g.userData.cur = null; g.userData.holdArm = MIX.front;
  }
  S.t += dt;
  const pose = (wk) => poseGirl(g, 'carry', S.t, { walk: wk, arm: MIX.front });
  if (S.ph === 'out') {
    const k = serveEase(clamp(S.t / .9, 0, 1)); g.position.lerpVectors(S.outFrom, S.exit, k); g.position.y += Math.sin(k * Math.PI) * .2;
    face(Math.atan2(S.pw[0].x - S.exit.x, S.pw[0].z - S.exit.z), 6); pose(.6 * k); if (S.t >= .9) { S.ph = 'walk'; S.t = 0; }
  } else {
    const to = S.pw[S.wi], d = to.clone().sub(g.position).setY(0), L = d.length();
    if (L > .06) { g.position.addScaledVector(d.normalize(), Math.min(L, serveSpeed * dt)); g.position.y = serveGround(g.position); face(Math.atan2(d.x, d.z), 9); }
    pose(1);
    if (L <= .08) { if (S.wi < S.pw.length - 1) S.wi++; else { // at the station: into the cart's frame, facing it
      g.rotation.y = lerpAngle(g.rotation.y, cart.h, 1); serveToCart(g); g.rotation.set(0, 0, 0); g.position.set(0, 0, -1.56); g.userData.standing = true; g.userData.cur = null; S.pre = false; S.ph = 'station'; return true; } }
  }
  return false;
}
function serveBegin(dest, onDone) { // dest: where the customer is (world), for a golfer; null in Free Drive (the driver's side)
  const g = cart.girl, u = g.userData, S = SERVE; if (!MIX.holding || !MIX.stand || !u.standing) return false;
  const side = S.side || 1; let custSide = -side;
  if (dest) { const rel = dest.clone().sub(cart.pos), r = huLocal(1, 0, cart.h); custSide = Math.sign(rel.x * r.x + rel.z * r.z) || side; }
  if (dest) { const dir = S.exit.clone().sub(dest).setY(0); if (dir.lengthSq() < .01) dir.set(0, 0, 1); S.stand = dest.clone().setY(0).addScaledVector(dir.normalize(), 1.1); S.dest = dest.clone(); }
  else { S.stand = serveLP(custSide * 1.35, .05); S.dest = serveLP(custSide * .3, 0); }
  S.wp = [serveLP(custSide * 1.3, -1.85), S.stand];
  S.bk = custSide === side ? [serveLP(side * 1.3, -1.85), S.exit] : [serveLP(custSide * 1.3, -1.85), serveLP(side * 1.3, -1.85), S.exit];
  [...S.wp, ...S.bk].forEach(p => { p.y = serveGround(p); }); S.wi = 0;
  serveToWorld(g); u.standing = false; u.cur = null;
  const wp = new V3(); g.getWorldPosition(wp); S.arm = MIX.front;
  Object.assign(S, { on: true, ph: 'walk', t: 0, onDone: onDone || null }); S.seatW = serveSeatWorld();
  return true;
}
function serveSeatWorld() { const l = new V3(SERVE.seatX, 0, -.12); cart.group.updateMatrixWorld(true); return cart.group.localToWorld(l); }
function serveHand(g, reach) { // world point for the holding hand: the chest, in front and a little to the side of the holding arm; reach 0..1 holds it out
  const f = new V3(Math.sin(g.rotation.y), 0, Math.cos(g.rotation.y)), r = new V3(Math.cos(g.rotation.y), 0, -Math.sin(g.rotation.y)), sd = SERVE.arm ? 1 : -1;
  return g.position.clone().addScaledVector(f, lerp(.28, .43, reach)).addScaledVector(r, lerp(.1, .06, reach) * sd).add(new V3(0, lerp(1.06, 1.16, reach), 0)); // held out in front, elbow a little bent
}
function serveFinish() {
  const g = cart.girl; SERVE.on = false; SERVE.ph = '';
  clearMix(); seatGirl(); g.position.x = SERVE.seatX; poseGirl(g, 'sit', 0); g.userData.cur = null;
  const cb = SERVE.onDone; SERVE.onDone = null; if (cb) cb();
}
// returns true while she is still on foot
function serveUpdate(dt, skip) {
  if (!SERVE.on) return false;
  const g = cart.girl, S = SERVE; S.t += dt; cart.v = 0;
  if (skip || S.skipReq || S.t > 40) { S.skipReq = false; serveFinish(); return false; }
  const face = (yaw, r) => { g.rotation.y = lerpAngle(g.rotation.y, yaw, Math.min(1, dt * r)); };
  const walkTo = to => { const d = to.clone().sub(g.position).setY(0), L = d.length(); if (L > .06) { g.position.addScaledVector(d.normalize(), Math.min(L, serveSpeed * dt)); g.position.y = serveGround(g.position); face(Math.atan2(d.x, d.z), 9); } return L; };
  if (S.ph === 'walk') {
    const L = walkTo(S.wp[S.wi]); poseGirl(g, 'carry', S.t, { hand: serveHand(g, 0), walk: 1, arm: S.arm });
    if (L <= .08) { if (S.wi < S.wp.length - 1) S.wi++; else { S.ph = 'give'; S.t = 0; say(pick(MIX_LINES.hand), 2.4); } }
  } else if (S.ph === 'give') { // turns to face you and holds the drink out
    face(Math.atan2(S.dest.x - g.position.x, S.dest.z - g.position.z), 7);
    const k = serveEase(clamp(S.t / .5, 0, 1)), kb = serveEase(clamp((S.t - 1.7) / .35, 0, 1));
    poseGirl(g, 'present', S.t, { hand: serveHand(g, k * (1 - kb)), walk: 0, arm: S.arm });
    if (S.t > 1.85 && MIX.holding) resetMix(true); // handed over
    if (S.t > 2.2) { S.ph = 'back'; S.t = 0; S.wi = 0; }
  } else if (S.ph === 'back') { // free hands, back to her door
    const L = walkTo(S.bk[S.wi]); poseGirl(g, 'carry', S.t, { walk: 1, arm: S.arm });
    if (L <= .08) { if (S.wi < S.bk.length - 1) S.wi++; else { S.ph = 'in'; S.t = 0; S.outFrom = g.position.clone(); S.seatW = serveSeatWorld(); } }
  } else if (S.ph === 'in') { // climbs back in
    const k = serveEase(clamp(S.t / .9, 0, 1)); g.position.lerpVectors(S.outFrom, S.seatW, k); g.position.y += Math.sin(k * Math.PI) * .2;
    face(cart.h, 6); poseGirl(g, 'carry', S.t, { walk: .5 * (1 - k), arm: S.arm });
    if (S.t >= .9) { serveFinish(); return false; }
  }
  return true;
}
// every frame: keep the props in her hands, drop the ice, drift the smoke
const _mv = new V3(), _mw = new V3();
function daisyWrist(i, out) { // the wrist: the model's own bone when the GLB is on, else the stand-in's joint
  const m = DAISY.glb;
  if (m) for (const sd of ['l', 'r']) if ((m.side['upperarm_' + sd] ?? (sd === 'l' ? 1 : 0)) === i && m.bones['hand_' + sd]) return m.bones['hand_' + sd].getWorldPosition(out);
  return cart.girl.userData.arms[i].hand.getWorldPosition(out);
}
function mixFollow(dt) {
  const P = MIX.props, u = cart.girl.userData;
  const any = MIX.active || MIX.holding || MIX.falling.some(f => f.on) || MIX.puffs.some(p => p.age < 2);
  if (!any) { for (const k of ['cup', 'scoop', 'bottle', 'stream', 'cigar', 'lighter']) if (P[k].visible) P[k].visible = false; return; } // no order in progress: nothing of hers is in the air or in a hand
  cart.group.updateMatrixWorld(true);
  const handAt = (i, out) => { daisyWrist(i, out); return cart.group.worldToLocal(out); };
  const reachDir = i => { const h = handAt(i, new V3()), s = u.arms[i].sh.getWorldPosition(new V3()); cart.group.worldToLocal(s); const d = h.sub(s).setY(0); return d.lengthSq() > 1e-6 ? d.normalize() : mixFacing(); };
  const kf = 1 - Math.exp(-dt * 28);
  const place = (o, target) => { if (o.userData.snap || SERVE.on || MIX.rigid) { o.position.copy(target); o.userData.snap = false; } else o.position.lerp(target, kf); }; // on foot the prop is rigid in her hand, no lag
  const holdArm = MIX.holding ? u.holdArm : -1;
  const cupArm = MIX.holding && !MIX.d.cigar ? holdArm : MIX.cupArm, cigArm = MIX.holding && MIX.d.cigar ? holdArm : MIX.cigArm;
  const up = _ikY, rigid = MIX.rigid && DAISY.glb; // with the model on, every carried item is gripped (see gripHold); the stand-in keeps the old wrist offsets
  if (cupArm >= 0) {
    P.cup.visible = true; const gp = rigid && gripHold(cupArm, up, .042, 'fist'), h = gp ? gp.addScaledVector(up, -.05) : handAt(cupArm, _mv).addScaledVector(reachDir(cupArm), .045);
    if (!gp) h.y -= .075; place(P.cup, h); P.cup.rotation.set(0, 0, 0);
    const cu = P.cup.userData; cu.cubes.count = MIX.ice; cu.liquid.scale.y = Math.max(.001, MIX.level * .125);
  }
  const cupTop = P.cup.position.clone(); cupTop.y += .14;
  if (MIX.scoopArm >= 0) {
    const to = cupTop.clone().sub(P.scoop.position), yaw = Math.atan2(to.x, to.z), roll = lerp(P.scoop.rotation.z, MIX.roll, 1 - Math.exp(-dt * 10));
    const axis = new V3(0, 0, 1).applyEuler(new THREE.Euler(0, yaw, roll)), gp = rigid && gripHold(MIX.scoopArm, axis, .022, 'fist'); // the handle runs along its +z
    place(P.scoop, gp || handAt(MIX.scoopArm, _mv)); P.scoop.rotation.set(0, yaw, roll);
  }
  if (MIX.bottleArm >= 0) {
    const to = cupTop.clone().sub(P.bottle.position).setY(0); if (to.lengthSq() < 1e-6) to.set(0, 0, 1); to.normalize();
    const ax = new V3(Math.sin(MIX.tilt) * to.x, Math.cos(MIX.tilt), Math.sin(MIX.tilt) * to.z);
    const gp = rigid && gripHold(MIX.bottleArm, ax, .048, 'fist'); place(P.bottle, gp || handAt(MIX.bottleArm, _mv)); // held by the body (the group's origin is on it)
    P.bottle.quaternion.setFromUnitVectors(_ikY, ax);
    if (P.stream.visible) {
      const mouth = P.bottle.userData.mouth.clone().applyQuaternion(P.bottle.quaternion).add(P.bottle.position);
      const bottom = P.cup.position.clone(); bottom.y += .01 + MIX.level * .125;
      const d = bottom.clone().sub(mouth), L = d.length();
      P.stream.position.copy(mouth); P.stream.scale.set(1, Math.max(.01, L), 1); P.stream.quaternion.setFromUnitVectors(new V3(0, -1, 0), d.normalize());
    }
  }
  if (cigArm >= 0) {
    P.cigar.visible = true; const rd = reachDir(cigArm), f = MIX.holding ? rd : mixSide(MIX.back), gp = rigid && gripHold(cigArm, f, .02, 'pinch');
    place(P.cigar, gp || handAt(cigArm, _mv).addScaledVector(rd, .01)); P.cigar.rotation.set(0, Math.atan2(f.x, f.z), 0);
  }
  if (MIX.lighterArm >= 0) {
    const gp = rigid && gripHold(MIX.lighterArm, up, .02, 'pinch');
    const h = gp ? gp.addScaledVector(up, -.025) : handAt(MIX.lighterArm, _mv); if (!gp) h.y -= .03; place(P.lighter, h); P.lighter.rotation.set(0, 0, 0);
  }
  // falling ice: a short drop that homes in on the cup, then a clink
  for (const f of MIX.falling) {
    if (!f.on) continue;
    f.v.y -= 9.8 * dt; f.m.position.addScaledVector(f.v, dt);
    const c = P.cup.position, a = 1 - Math.exp(-dt * 9);
    f.m.position.x += (c.x - f.m.position.x) * a; f.m.position.z += (c.z - f.m.position.z) * a; f.m.rotation.x += dt * 6;
    if (f.m.position.y <= c.y + .02 + MIX.ice * .008) { f.on = false; f.m.visible = false; MIX.ice = Math.min(6, MIX.ice + 1); sfx.clink(); }
  }
  // smoke from a lit cigar
  if (MIX.smoking && P.cigar.visible) {
    MIX.smokeT -= dt;
    if (MIX.smokeT <= 0) {
      MIX.smokeT = .28; const p = MIX.puffs.find(q => q.age >= 1.8);
      if (p) { p.age = 0; P.cigar.localToWorld(_mw.copy(P.cigar.userData.tip)); cart.group.worldToLocal(_mw); p.sp.position.copy(_mw); p.v.set((Math.random() - .5) * .05, .2 + Math.random() * .08, (Math.random() - .5) * .05); p.sp.visible = true; }
    }
  }
  for (const p of MIX.puffs) {
    if (p.age >= 1.8) { p.sp.visible = false; continue; }
    p.age += dt; p.sp.position.addScaledVector(p.v, dt); const s = .025 + p.age * .07; p.sp.scale.set(s, s, s);
    p.sp.material.opacity = Math.max(0, .45 * (1 - p.age / 1.8)) * Math.min(1, p.age * 6);
  }
}
