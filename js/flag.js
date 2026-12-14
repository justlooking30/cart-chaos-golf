'use strict';
// Realistic flagstick, flag and cup (#78). Built by loadHole() through buildPin(); the flag waves from the game's wind (wind.js) each frame via flagUpdate().
// Only free, local assets: the pole bands, the hole-number cloth and the cup are drawn on canvases. Low quality / phones get a simpler version.
const FLAG_COLS = { coast: 0xffb000, parkland: 0xff2a3a }, FLAG_HOLE_COLS = { 'The Leap': 0xff5200 }; // per course; named holes can override
// World units are yards: a real stick is ~7 ft (2.33 yd) with a 20x14 in (.56x.39 yd) flag. This one is a touch cartoonish (2.4 yd, .9x.56 yd) so the number still reads, but it never grows with distance (#181).
const POLE_H = 2.4, FLAG_W = .9, FLAG_HT = .56, PIN_MARK_FROM = 50, PIN_MARK_FULL = 105;
const flagState = { cloth: null, geo: null, base: null, group: null, seg: [0, 0], phase: 0, yaw: 0 };
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function poleTex(col) { // alternating white / colour bands along the pole (v runs up the cylinder)
  const c = cv(8, 256), x = c.getContext('2d'), band = 32; for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#' + col.toString(16).padStart(6, '0') : '#f6f6f2'; x.fillRect(0, i * band, 8, band); }
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
function clothTex(col, num) { // cloth colour, soft seam shading at the hoist, a hem, and the hole number
  const c = cv(256, 160), x = c.getContext('2d'), hex = '#' + col.toString(16).padStart(6, '0');
  x.fillStyle = hex; x.fillRect(0, 0, 256, 160);
  let g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(0,0,0,.28)'); g.addColorStop(.18, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.12)'); x.fillStyle = g; x.fillRect(0, 0, 256, 160); // shadow near the pole, light fall-off at the fly end
  g = x.createLinearGradient(0, 0, 0, 160); g.addColorStop(0, 'rgba(255,255,255,.1)'); g.addColorStop(1, 'rgba(0,0,0,.18)'); x.fillStyle = g; x.fillRect(0, 0, 256, 160);
  x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(0, 0, 14, 160); x.fillStyle = 'rgba(0,0,0,.18)'; x.fillRect(14, 0, 2, 160); // hoist sleeve
  if (num) { x.font = '800 96px "Arial Black", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineWidth = 8; x.strokeStyle = 'rgba(0,0,0,.35)'; x.strokeText(String(num), 140, 84); x.fillStyle = '#fff'; x.fillText(String(num), 140, 84); }
  for (let i = 0; i < 700; i++) { x.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.04)' : 'rgba(0,0,0,.05)'; x.fillRect(Math.random() * 256, Math.random() * 160, 1, 2 + Math.random() * 3); } // weave
  x.strokeStyle = 'rgba(35,18,0,.7)'; x.lineWidth = 7; x.strokeRect(3.5, 3.5, 249, 153); // a dark edge: the flag reads against sky and foliage
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
}
function cupTex() { // white plastic liner rim, crisp edge, dark interior with a lit far wall
  const S = 128, c = cv(S, S), x = c.getContext('2d'), m = S / 2;
  x.fillStyle = 'rgba(20,30,10,.35)'; x.beginPath(); x.arc(m, m, m * .98, 0, 7); x.fill(); // soft turf shadow round the lip
  x.fillStyle = '#f4f4ee'; x.beginPath(); x.arc(m, m, m * .86, 0, 7); x.fill(); // liner rim
  x.fillStyle = '#c9c9c0'; x.beginPath(); x.arc(m, m, m * .72, 0, 7); x.fill(); // rim inner edge
  const g = x.createRadialGradient(m, m * .8, 2, m, m, m * .68); g.addColorStop(0, '#5b5b55'); g.addColorStop(.35, '#1b1b1a'); g.addColorStop(1, '#050505'); x.fillStyle = g; x.beginPath(); x.arc(m, m, m * .68, 0, 7); x.fill();
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t;
}
function buildPin(holeGroup, holeIdx) {
  const st = flagState, low = LOWQ, x = H.pin[0], z = H.pin[1], y = H.pinV.y;
  const col = (typeof progFlagCol === 'function' && progFlagCol()) || FLAG_HOLE_COLS[H.name] || FLAG_COLS[H.coastal && !(H.shore && !H.drive) ? 'coast' : 'parkland']; // the golden flag is a golf-goal unlock (progress.js)
  const g = new THREE.Group(); g.position.set(x, y, z); holeGroup.add(g); solidCircle(x, z, .12, { y0: y - 1, y1: y + POLE_H, soft: true, name: 'flagstick' }); // soft: the chase's cart still parks beside a ball at the pin
  // pole: tapered fiberglass, banded, with a little sheen; a metal ferrule at the base and a finial on top
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.02, .036, POLE_H, low ? 6 : 10), new THREE.MeshStandardMaterial({ map: poleTex(col), roughness: .28, metalness: .08 }));
  pole.position.y = POLE_H / 2; pole.castShadow = !low; g.add(pole);
  if (!low) {
    const fer = new THREE.Mesh(new THREE.CylinderGeometry(.044, .05, .11, 10), new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: .3, metalness: .85 })); fer.position.y = .055; g.add(fer);
    const top = new THREE.Mesh(new THREE.SphereGeometry(.03, 10, 8), new THREE.MeshStandardMaterial({ color: 0xb9bec4, roughness: .3, metalness: .85 })); top.position.y = POLE_H + .012; g.add(top);
  }
  // cup: a liner lip sitting a hair above the green with a dark interior (the terrain can't be cut, so it is drawn)
  const cup = new THREE.Mesh(new THREE.CircleGeometry(.2, low ? 16 : 28), new THREE.MeshBasicMaterial({ map: cupTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  cup.rotation.x = -Math.PI / 2; cup.position.y = .025; cup.renderOrder = 2; g.add(cup);
  // flag: cloth plane hung from the top of the pole; front and back share the vertices, the back has a mirrored texture so the number reads on both sides
  const sx = low ? 5 : 12, sy = low ? 2 : 5, geo = new THREE.PlaneGeometry(FLAG_W, FLAG_HT, sx, sy); geo.translate(FLAG_W / 2, -FLAG_HT / 2, 0);
  const num = H.range || H.drive ? 0 : holeIdx + 1, front = clothTex(col, num), back = front.clone(); back.needsUpdate = true; back.wrapS = THREE.RepeatWrapping; back.repeat.x = -1; back.offset.x = 1;
  const mk = (map, side) => new THREE.MeshStandardMaterial({ map, side, roughness: .85, metalness: 0, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .55 }); // lit by its own texture too: stays bright in shade
  const fr = new THREE.Mesh(geo, mk(front, THREE.FrontSide)), bk = new THREE.Mesh(geo, mk(back, THREE.BackSide)); fr.castShadow = bk.castShadow = !low;
  const cloth = new THREE.Group(); cloth.position.set(.035, POLE_H - .04, 0); cloth.add(fr, bk); g.add(cloth);
  Object.assign(st, { cloth, geo, base: geo.attributes.position.array.slice(), group: g, col, cup, seg: [sx, sy], phase: Math.random() * 6 });
  flag = cloth; // legacy global: main.js only checks it exists
}
function flagUpdate(t) {
  const st = flagState; if (!flag || !st.geo) return;
  const gp = st.group.position, dist = Math.hypot(cam.pos.x - gp.x, cam.pos.z - gp.z), w = windOf(), s = clamp(w.mph / 12, 0, 1), k = .3 + s * .7; // k: 0.3 = a calm day's breath, 1 = the strongest wind in the game
  // The flag leans downwind (local +x points where the wind blows) but always shows its face to whoever is looking: it is kept at least ~55 degrees off the camera's line to the pin, never edge-on.
  const view = Math.atan2(-(gp.z - cam.pos.z), gp.x - cam.pos.x); let m = wrap((w.mph ? Math.atan2(-w.z, w.x) : view + 1.2) - view);
  if (Math.abs(m) <= Math.PI / 2) m = (m < 0 ? -1 : 1) * Math.max(Math.abs(m), .96); else m = (m < 0 ? -1 : 1) * Math.min(Math.abs(m), Math.PI - .96);
  st.yaw = lerpAngle(st.yaw, view + m, .1); st.cloth.rotation.y = st.yaw + Math.sin(t * .6 + st.phase) * .06 * (1 - s * .5);
  const sc = 1 + clamp((dist - 150) / 450, 0, 1) * .35;                              // the pin stays true size: at most +35% from a very long tee (it used to balloon to x7); the pin marker (below) finds it from far away
  st.group.scale.setScalar(sc); st.cup.scale.setScalar(1 / sc); pinMarkUpdate(dist, sc);
  if (dist > (LOWQ ? 260 : 600)) return;                                             // too far to see the ripples: skip the vertex wave
  const p = st.geo.attributes.position, b = st.base, n = p.count, W = FLAG_W, Hh = FLAG_HT, om = 2.4 + 6 * k, amp = .05 + .2 * k, drape = (1 - s) * .38 + .06;
  for (let i = 0; i < n; i++) {
    const bx = b[i * 3], by = b[i * 3 + 1], u = bx / W, v = -by / Hh;                 // u: 0 hoist .. 1 fly, v: 0 top .. 1 bottom
    const ph = t * om - u * 5.2 + v * 1.3 + st.phase, wave = Math.sin(ph) * amp * u * (.55 + .45 * v) + Math.sin(ph * 1.9 + 1.3) * amp * .25 * u * u;
    p.array[i * 3] = bx * (1 - Math.abs(wave) * .35);
    p.array[i * 3 + 1] = by - drape * u * u * (.6 + .4 * v) + Math.sin(ph * .8) * amp * .12 * u; // hangs and droops more when calm
    p.array[i * 3 + 2] = wave;
  }
  p.needsUpdate = true; if (!LOWQ) st.geo.computeVertexNormals();                  // real cloth shading on desktop; phones keep the baked texture shading
}

/* Pin marker: from far away a small flag icon in the course colour floats above the pin, like the ball marker, and fades out inside ~50 yd */
const pinMark = document.createElement('div'); pinMark.id = 'pinMark'; pinMark.textContent = '\u2691'; pinMark.setAttribute('aria-hidden', 'true'); $('hud').appendChild(pinMark);
function pinMarkUpdate(dist, sc) {
  const show = H && !H.range && (!H.drive || H.isle) && (G.state === 'aim' || G.state === 'flight' || G.state === 'paul' || G.state === 'walk') && dist > PIN_MARK_FROM;
  if (!show) { if (pinMark.style.display !== 'none') pinMark.style.display = 'none'; return; }
  const gp = flagState.group.position, p = project(new V3(gp.x, gp.y + POLE_H * sc + 1.5 * sc, gp.z));
  if (p.behind) { pinMark.style.display = 'none'; return; }
  pinMark.style.display = 'block'; pinMark.style.left = p.x + 'px'; pinMark.style.top = p.y + 'px'; pinMark.style.opacity = clamp((dist - PIN_MARK_FROM) / (PIN_MARK_FULL - PIN_MARK_FROM), 0, 1) * .95;
  pinMark.style.color = '#' + flagState.col.toString(16).padStart(6, '0');
}
