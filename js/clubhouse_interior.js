'use strict';
// Clubhouse (#185): a lobby with a pro-shop counter, two playable golf-simulator bays and a sauna, behind the first tee.
// The interior is its own three.js scene (models/clubhouse_interior.glb, built by tools/build_clubhouse_interior.py), fetched the first time the player goes in.
// The bays reuse the real engine: the course (or the range) is drawn into a render target that is the bay's impact screen, and the shot is the game's own
// swing meter, physics and wind. Nothing here changes how a course round plays; the hooks in other files are small, guarded `typeof CLUBI` checks.
// Entry: the "Clubhouse" button on the title screen, or the door on Cliffside hole 1 (and the Warm-Up hole): near it, before or after the tee shot, "Enter the clubhouse" appears; leaving puts you back on the tee or ball with the hole intact (CI_DOOR below). Loaded after golfmenu.js.

/* ---------------- Where the front door is (world coordinates). The exterior model may override it with window.CCG_CLUBHOUSE_DOOR = { x, z, yaw, r } ---------------- */
const CI_DOOR = Object.assign({ x: -1.5, z: -26.6, yaw: 0, r: 40 }, window.CCG_CLUBHOUSE_DOOR || {}); // r: how close the ball must be (yards) for the Enter button; the exterior (#183) sets the real door

const CLUBI = { on: false, mode: 'off', view: 'lobby', ready: false, failed: false, loadMs: 0, from: 'title', bay: 1, zoomed: false, zoomAuto: true, direct: false, scene: null, cam: null, waiters: null, tw: null, save: null,
  lines: 0, sim: null, last: null, relaxSet: false, t: 0 };
const B = (x, y, z) => new V3(x, z, -y); // Blender (x, y, z up) -> glTF / three (x, y up, z)
const SCR_W = 4.8, SCR_H = 3.0, BAY_X = { 1: -3.9, 2: 3.9 };
const ciEl = id => document.getElementById(id);
const ciPhone = () => innerWidth < 700 || innerHeight < 520;

/* ---------------- DOM ---------------- */
(function ciDom() {
  const ui = document.createElement('div'); ui.id = 'ciUI'; ui.className = 'hidden';
  ui.innerHTML = `
  <div id="ciLoad" role="status" aria-live="polite" hidden><div class="lTitle">Clubhouse</div><div class="lTrack"><div id="ciLoadBar"></div></div><div class="lSub">Opening the doors…</div><button id="ciLoadCancel" type="button">Cancel</button></div>
  <div id="ciHead"><div id="ciTop"><button id="ciBack" type="button" aria-label="Back"><span aria-hidden="true">◀</span> <span id="ciBackTxt">Leave</span></button>
    <div id="ciTitle"><b id="ciTitleMain">Clubhouse</b><small id="ciTitleSub"></small></div>
    <button id="ciZoom" type="button" aria-label="Zoom the screen" hidden><span aria-hidden="true">🔍</span> <span id="ciZoomTxt">Zoom</span></button></div>
  <div id="ciStack"><div id="ciInfo" class="card" hidden></div><div id="ciLaunch" class="card" hidden role="status" aria-live="polite"></div><div id="ciBubble" hidden><span class="who" id="cbWho"></span><span id="cbTxt"></span></div></div></div>
  <div id="ciNav" role="group" aria-label="Clubhouse"><button type="button" data-go="bay1">Bay 1</button><button type="button" data-go="bay2">Bay 2</button><button type="button" data-go="sauna">Sauna</button><button type="button" data-go="shop">Pro shop</button><button type="button" data-go="bar">Bar</button><button type="button" data-go="scores">Scores</button></div>
  <div id="ciPills" aria-hidden="false"></div>
  <div id="ciSauna" class="card" hidden>
    <div class="sHead"><b id="saTemp">60°C</b><span id="saState">Door open</span></div>
    <div class="saBar" role="meter" aria-label="Heat" aria-valuemin="0" aria-valuemax="100"><i id="saFill"></i><u id="saZone"></u></div>
    <div class="saRow"><span id="saTimer">Sit down to start the sand timer</span></div>
    <div class="saBtns"><button type="button" id="saSit">Sit down</button><button type="button" id="saLadle" disabled>Ladle water 💦</button><button type="button" id="saLeave">Step out</button></div>
  </div>
  <div id="ciPanel" class="overlay hidden" role="dialog" aria-modal="true" aria-labelledby="ciPanelH"><div class="panel" id="ciPanelBody"></div></div>
  <div id="ciHeat" aria-hidden="true"></div>`;
  document.body.appendChild(ui);
  const door = document.createElement('button'); door.id = 'ciDoor'; door.type = 'button'; door.className = 'hidden'; door.innerHTML = 'Enter the clubhouse <kbd>E</kbd>'; document.body.appendChild(door);
})();

/* ---------------- Loading the interior GLB (lazy) ---------------- */
function ciLoad() {
  return new Promise(res => {
    if (CLUBI.ready || CLUBI.failed) return res(CLUBI.ready);
    if (CLUBI.waiters) { CLUBI.waiters.push(res); return; }
    CLUBI.waiters = [res]; const t0 = performance.now();
    const done = ok => { CLUBI.loadMs = Math.round(performance.now() - t0); CLUBI.ready = ok; CLUBI.failed = !ok; const w = CLUBI.waiters; CLUBI.waiters = null; w.forEach(f => f(ok)); };
    try {
      if (!THREE.GLTFLoader || window.CCG_NO_CLUBHOUSE_GLB) return done(false);
      if (typeof ccgModel === 'function') { ccgModel('clubhouse_interior', gltf => { try { ciBuild(gltf.scene); done(true); } catch (e) { console.warn('clubhouse model not used:', e && e.message); done(false); } }, () => done(false)); return; } // the shared lazy model loader (core.js), once it is on main
      const s = document.createElement('script'); s.src = 'models/clubhouse_interior.glb.js'; s.onerror = () => done(false);
      s.onload = () => {
        const M = window.CCG_MODELS || {}, b64 = M.clubhouse_interior; if (!b64) return done(false);
        const yieldTo = () => new Promise(r => setTimeout(r, 24)); // one frame between the heavy steps, so the page keeps moving and the Cancel button answers
        (async () => {
          await yieldTo(); const bin = atob(b64), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i += 65536) { const e = Math.min(bin.length, i + 65536); for (let k = i; k < e; k++) buf[k] = bin.charCodeAt(k); } delete M.clubhouse_interior; // (free the base64 copy)
          await yieldTo(); new THREE.GLTFLoader().parse(buf.buffer, '', async gltf => { try { await yieldTo(); ciBuild(gltf.scene); await yieldTo(); try { renderer.compile(CLUBI.scene, CLUBI.cam); } catch (e) {} done(true); } catch (e) { console.warn('clubhouse model not used:', e && e.message); done(false); } }, () => done(false));
        })();
      };
      document.head.appendChild(s);
    } catch (e) { done(false); }
  });
}

/* ---------------- Building the interior scene ---------------- */
function ciCanvasTex(w, h, flipY) { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.flipY = !!flipY; t.encoding = THREE.sRGBEncoding; return { c, t, g: c.getContext('2d') }; } // (glTF UVs have v flipped: flipY false)
function ciBuild(root) {
  const sc = new THREE.Scene(); sc.background = new THREE.Color(0x15110e); sc.add(root); CLUBI.scene = sc; CLUBI.root = root; CLUBI.by = {};
  root.traverse(o => {
    CLUBI.by[o.name] = o;
    if (!o.isMesh) return; const m = o.material;
    if (['window_view', 'screen_idle', 'tv_board'].includes(m.name)) { m.emissive = new THREE.Color(1, 1, 1); m.emissiveMap = m.map; m.emissiveIntensity = .9; }
    if (/^(led_|lamp_glow|stove_glow)/.test(m.name)) m.emissiveIntensity = 1;
    if (m.name === 'glass' || /^beam_light/.test(m.name)) { m.transparent = true; m.depthWrite = false; if (/^beam_light/.test(m.name)) { m.side = THREE.DoubleSide; m.opacity = .06; } }
  });
  const by = CLUBI.by;
  CLUBI.cam = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, .05, 80); CLUBI.camState = { pos: B(0, -4.55, 1.65), look: B(0, 2, 1.45), fov: 60 };
  // lights: soft hemisphere, warm ceiling lights, one cool light in front of each screen, and the sauna's lamp and stove glow
  sc.add(new THREE.HemisphereLight(0xfff0dc, 0x7c6650, .8));
  try { // a small bright room as the reflection environment, so metal, leather and varnish read as materials
    const es = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(24, 10, 24), new THREE.MeshBasicMaterial({ color: 0x8a7e70, side: THREE.BackSide })); es.add(box);
    for (const [x, z] of [[-6, -6], [6, -6], [-6, 6], [6, 6], [0, 0]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(5, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 4.6, 4), side: THREE.DoubleSide })); p.position.set(x, 4.8, z); p.rotation.x = Math.PI / 2; es.add(p); }
    const pm = new THREE.PMREMGenerator(renderer); sc.environment = pm.fromScene(es, .04).texture; pm.dispose();
    root.traverse(o => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial) o.material.envMapIntensity = /steel|brass|gold|hoop|chrome/.test(o.material.name) ? 1.1 : .45; });
  } catch (e) { console.warn('clubhouse env', e && e.message); }
  const L = (col, i, p, d, dec = 2) => { const l = new THREE.PointLight(col, i, d, dec); l.position.copy(p); sc.add(l); return l; };
  [[-5, -2.2], [0, -2.2], [5, -2.2], [-5, 1.8], [5, 1.8], [0, 1.8]].forEach(([x, y]) => L(0xffe4c0, .7, B(x, y, 3.4), 11));
  CLUBI.bayLight = { 1: L(0xdff0ff, 1.1, B(BAY_X[1], 2.4, 2.4), 9), 2: L(0xdff0ff, 1.1, B(BAY_X[2], 2.4, 2.4), 9) };
  CLUBI.lamp = L(0xffc07a, 1.3, B(9.0, 1.4, 2.0), 7); CLUBI.stoveLight = L(0xff7a2a, .9, B(11.6, -1.2, 1.1), 5); CLUBI.sauLight2 = L(0xffb066, .8, B(10.5, -.2, 1.9), 6);
  CLUBI.groups = { sauna: by.sauna, bay1: by.bay1, bay2: by.bay2, lobby: by.lobby };
  // the bay screens, launch-monitor displays and the lobby scoreboard take canvases / the render targets
  CLUBI.bayD = {};
  for (const n of [1, 2]) {
    const scr = by['screen_bay' + n], lm = by['lm_bay' + n]; const rtW = LOWQ ? 512 : 768, rtH = LOWQ ? 320 : 480;
    const rt = new THREE.WebGLRenderTarget(rtW, rtH, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); rt.texture.encoding = THREE.sRGBEncoding; rt.texture.repeat.y = -1; rt.texture.offset.y = 1; // (glTF UVs have v down)
    const idle = ciCanvasTex(512, 320), mon = ciCanvasTex(256, 176);
    scr.material = new THREE.MeshBasicMaterial({ map: idle.t, toneMapped: false }); lm.material = new THREE.MeshBasicMaterial({ map: mon.t, toneMapped: false });
    CLUBI.bayD[n] = { scr, lm, rt, idle, mon, live: false, ball: by['ball_bay' + n] };
  }
  const tv = by.board_lobby; CLUBI.board = ciCanvasTex(512, 288); tv.material = new THREE.MeshBasicMaterial({ map: CLUBI.board.t, toneMapped: false });
  // sauna parts: scale-anchored sand and mercury, the ladle, the figures
  const anchor = (n, bottom) => { const o = by[n]; if (!o) return null; o.geometry.computeBoundingBox(); const h = o.geometry.boundingBox.max.y - o.geometry.boundingBox.min.y; return { o, h, y0: o.position.y - h / 2 }; };
  CLUBI.sa = { sandTop: anchor('sand_top'), sandBot: anchor('sand_bot'), mercury: anchor('thermo_fill'), ladle: by.ladle, steamAt: by.steam_origin ? by.steam_origin.position.clone() : B(12.05, -1.25, 1.15), ladleHome: by.ladle ? by.ladle.position.clone() : null };
  if (CLUBI.sa.mercury) CLUBI.sa.mercury.h0 = CLUBI.sa.mercury.h;
  for (const n of ['daisy', 'paul']) if (by[n]) by[n].visible = false;
  // steam: a pool of soft sprites
  const sp = ciCanvasTex(64, 64, true); { const g = sp.g, gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); sp.t.needsUpdate = true; }
  const N = 140, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: .85, map: sp.t, transparent: true, opacity: .5, depthWrite: false, sizeAttenuation: true, color: 0xf2f6ff })); pts.frustumCulled = false; sc.add(pts);
  CLUBI.steam = { pts, geo, N, vel: new Float32Array(N * 3), life: new Float32Array(N), n: 0 }; geo.attributes.position.array.fill(-999);
  ciDrawBoard(); for (const n of [1, 2]) { ciDrawIdle(n); ciDrawMonitor(n); }
  by.sauna.visible = false;
}

/* ---------------- Canvas drawings: the idle screens, the launch monitors, the lobby scoreboard ---------------- */
function ciRoundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function ciDrawIdle(n, line) {
  const d = CLUBI.bayD && CLUBI.bayD[n]; if (!d) return; const { c, g, t } = d.idle, w = c.width, h = c.height;
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#2f7fd0'); gr.addColorStop(.6, '#9cd4f2'); gr.addColorStop(.61, '#4f9a3c'); gr.addColorStop(1, '#2c6a28'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, r] of [[90, 60, 26], [150, 52, 20], [380, 80, 30], [430, 70, 22]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(8,24,16,.55)'; ciRoundRect(g, 90, 108, w - 180, 104, 18); g.fill();
  g.fillStyle = '#ffd24a'; g.font = '700 46px Fredoka, Trebuchet MS, sans-serif'; g.textAlign = 'center'; g.fillText('BAY ' + n, w / 2, 160);
  g.fillStyle = '#fffdf6'; g.font = '600 26px Nunito, sans-serif'; g.fillText(line || 'Ready · step up and swing', w / 2, 196); t.needsUpdate = true;
}
function ciDrawMonitor(n, data) {
  const d = CLUBI.bayD && CLUBI.bayD[n]; if (!d) return; const { c, g, t } = d.mon, w = c.width, h = c.height;
  g.fillStyle = '#07140f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#2e8f60'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
  g.textAlign = 'left'; g.fillStyle = '#6cffb0'; g.font = '700 19px monospace'; g.fillText(data ? data.club.toUpperCase() : 'LAUNCH MONITOR', 14, 28);
  const rows = data ? [['BALL SPEED', data.speed + ' mph'], ['LAUNCH', data.launch + '°'], ['SPIN', data.spin + ' rpm'], ['CARRY', data.carry + ' yd'], ['TOTAL', data.total + ' yd']] : [['BALL SPEED', '--'], ['LAUNCH', '--'], ['SPIN', '--'], ['CARRY', '--'], ['TOTAL', '--']];
  rows.forEach(([k, v], i) => { g.fillStyle = '#3fbf84'; g.font = '600 15px monospace'; g.fillText(k, 14, 56 + i * 24); g.fillStyle = '#d8ffe9'; g.font = '700 19px monospace'; g.textAlign = 'right'; g.fillText(v, w - 14, 56 + i * 24); g.textAlign = 'left'; });
  t.needsUpdate = true;
}
function ciDrawBoard() {
  if (!CLUBI.board) return; const { c, g, t } = CLUBI.board, w = c.width, h = c.height; g.fillStyle = '#0c1a2a'; g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffd24a'; g.font = '700 34px Fredoka, Trebuchet MS, sans-serif'; g.textAlign = 'left'; g.fillText('SIMULATOR SCOREBOARD', 24, 46);
  const S = PROG.sim, lines = [['Driving range · longest carry', S.range.best ? S.range.best + ' yd' : '–'], ['Long drive · best', S.long.best ? S.long.best + ' yd' : '–'], ['Closest to the pin · best', ctpBest() != null ? ctpBest() + ' ft' : '–'], ['Holes played', String(Object.keys(S.holes).length)]];
  g.font = '600 25px Nunito, sans-serif'; lines.forEach(([k, v], i) => { g.fillStyle = '#cfe3f5'; g.textAlign = 'left'; g.fillText(k, 24, 98 + i * 40); g.fillStyle = '#7cf0a4'; g.textAlign = 'right'; g.fillText(v, w - 24, 98 + i * 40); });
  const sim = CLUBI.lastGame; g.textAlign = 'left'; g.fillStyle = '#ffd24a'; g.font = '700 22px Nunito, sans-serif';
  g.fillText(sim && sim.rows && sim.rows.length ? 'Last game: ' + sim.title : 'Last game: none yet', 24, 98 + 4 * 40 + 8);
  if (sim && sim.rows) { g.fillStyle = '#fffdf6'; g.font = '600 21px Nunito, sans-serif'; sim.rows.forEach((r, i) => g.fillText(`${r.name}: ${r.text}`, 24, 98 + 5 * 40 + i * 26)); }
  t.needsUpdate = true;
}
const ctpBest = () => { const v = Object.values(PROG.sim.ctp); return v.length ? Math.min(...v) : null; };

/* ---------------- Camera poses and the tween between them ---------------- */
function ciPose(view) {
  const a = innerWidth / innerHeight, rad = d => d * Math.PI / 180, vf = (hf, vmax) => Math.min(vmax, 2 * Math.atan(Math.tan(rad(hf) / 2) / a) * 180 / Math.PI);
  if (view === 'lobby') return { pos: B(Math.sin(CLUBI.t * .25) * .25, -4.55, 1.65), look: B(0, 2, 1.45), fov: vf(82, 80) };
  if (view === 'shop') return { pos: B(-1.0, -1.3, 1.6), look: B(-6.5, -.6, 1.25), fov: vf(80, 70) };
  if (view === 'scores') return { pos: B(5.4, 0.3, 1.7), look: B(8, 3.3, 2.1), fov: vf(70, 66) };
  if (view === 'sauna') return { pos: B(8.7, -1.2, 1.5), look: B(12, .2, 1.0), fov: vf(84, 76) };
  if (view === 'seat') return a < 1 ? { pos: B(8.55, .2, 1.3), look: B(12.1, .15, 1.15), fov: vf(64, 100) } : { pos: B(9.35, .95, 1.22), look: B(12.3, .15, 1.1), fov: vf(88, 78) };
  const n = view === 'bay2' ? 2 : 1, cx = BAY_X[n], sy = 4.84;
  if (!CLUBI.zoomed) return { pos: B(cx, -.5, 2.3), look: B(cx, 4.6, 1.35), fov: vf(88, 76) };
  const vfov = a < 1 ? 76 : 55, hf = 2 * Math.atan(Math.tan(rad(vfov) / 2) * a), dw = SCR_W * 1.03 / 2 / Math.tan(hf / 2), dh = SCR_H * 1.02 / 2 / Math.tan(rad(vfov) / 2);
  const d = clamp(Math.max(dw, dh), 2.4, 7.6);
  return { pos: B(cx, sy - d, 2.05), look: B(cx, sy, 2.0), fov: vfov };
}
function ciGo(view, dur) {
  const cs = CLUBI.camState; if (CLUBI.ready) CLUBI.tw = { from: { pos: cs.pos.clone(), look: cs.look.clone(), fov: cs.fov }, t: 0, dur: dur == null ? 1.1 : dur };
  CLUBI.view = view; ciSyncGroups();
}
function ciSyncGroups() { if (!CLUBI.ready) return; const v = CLUBI.view; CLUBI.groups.sauna.visible = v === 'sauna' || v === 'seat' || (CLUBI.tw && CLUBI.tw.to === 'sauna'); }
function ciCamStep(dt) {
  const P = ciPose(CLUBI.view), cs = CLUBI.camState;
  if (CLUBI.tw) {
    const w = CLUBI.tw; w.t += dt; const k = clamp(w.t / w.dur, 0, 1), e = k * k * (3 - 2 * k);
    cs.pos.lerpVectors(w.from.pos, P.pos, e); cs.look.lerpVectors(w.from.look, P.look, e); cs.fov = lerp(w.from.fov, P.fov, e); if (k >= 1) CLUBI.tw = null;
  } else { cs.pos.copy(P.pos); cs.look.copy(P.look); cs.fov = P.fov; }
  const c = CLUBI.cam; c.position.copy(cs.pos); c.lookAt(cs.look); c.fov = cs.fov; c.aspect = innerWidth / innerHeight; c.updateProjectionMatrix();
}

/* ---------------- Per-frame: animation, the screens, the render ---------------- */
function ciRender(dt, t) {
  CLUBI.t += dt;
  if (!CLUBI.ready) { renderer.render(scene, camera); return; } // fallback: the course behind the panels
  ciCamStep(dt); ciAnimate(dt);
  if (CLUBI.mode === 'bay' && CLUBI.direct) { renderer.render(scene, camera); return; } // "full screen" view: the course itself, framed by the page
  if (CLUBI.mode === 'bay') {
    const d = CLUBI.bayD[CLUBI.bay], a0 = camera.aspect; camera.aspect = d.rt.width / d.rt.height; camera.updateProjectionMatrix();
    renderer.setRenderTarget(d.rt); renderer.render(scene, camera); renderer.setRenderTarget(null); camera.aspect = a0; camera.updateProjectionMatrix();
    if (!d.live) { d.live = true; d.scr.material.map = d.rt.texture; d.scr.material.needsUpdate = true; }
  }
  renderer.render(CLUBI.scene, CLUBI.cam);
}
function ciAnimate(dt) {
  const sa = CLUBI.sa, S = CLUBI.sauna; if (!sa) return;
  // projector beams flicker a little with the screen; the stove light flickers
  const f = .85 + .15 * Math.sin(CLUBI.t * 9) * Math.sin(CLUBI.t * 5.3);
  if (S) { const heat = S.heat / 100; CLUBI.stoveLight.intensity = (.7 + 1.4 * heat) * f; CLUBI.lamp.intensity = 1.1 + .4 * heat; }
  // steam
  const st = CLUBI.steam, p = st.geo.attributes.position.array; let live = 0;
  for (let i = 0; i < st.N; i++) {
    if (st.life[i] > 0) {
      st.life[i] -= dt; live++; p[i * 3] += st.vel[i * 3] * dt; p[i * 3 + 1] += st.vel[i * 3 + 1] * dt; p[i * 3 + 2] += st.vel[i * 3 + 2] * dt; st.vel[i * 3 + 1] *= .992; st.vel[i * 3] += (Math.random() - .5) * dt * .4;
      if (st.life[i] <= 0) { p[i * 3] = p[i * 3 + 1] = p[i * 3 + 2] = -999; }
    }
  }
  st.geo.attributes.position.needsUpdate = true; st.pts.material.opacity = .46; CLUBI.steamLive = live;
  // the ladle swings over to the stones and back
  if (sa.ladle && S && S.ladleT >= 0) {
    S.ladleT += dt; const k = S.ladleT / 1.1, away = Math.sin(clamp(k, 0, 1) * Math.PI), home = sa.ladleHome, over = B(12.05 - .1, -1.25 + .1, 1.3);
    sa.ladle.position.lerpVectors(home, over, away); sa.ladle.rotation.z = -.7 * away; if (S.ladleT > .45 && !S.poured) { S.poured = true; ciSteam(S.burst); }
    if (k >= 1) { S.ladleT = -1; sa.ladle.position.copy(home); sa.ladle.rotation.z = 0; }
  }
  // thermometer and sand timer follow the sauna state
  if (S) {
    const m = sa.mercury; if (m) { const h = .02 + .62 * clamp((S.heat - 40) / 70, 0, 1); m.o.scale.y = h / m.h; m.o.position.y = m.y0 + h / 2; }
    const sand = clamp(S.sit / S.timerLen, 0, 1); if (sa.sandTop) { const k = Math.max(.04, 1 - sand); sa.sandTop.o.scale.y = k; sa.sandTop.o.position.y = sa.sandTop.y0 + k * sa.sandTop.h / 2; }
    if (sa.sandBot) { const k = Math.max(.08, sand); sa.sandBot.o.scale.y = k; sa.sandBot.o.position.y = sa.sandBot.y0 + k * sa.sandBot.h / 2; }
  }
  // the lobby's idle screens and the on-screen overlay hotspots
  ciPillsUpdate();
}
function ciSteam(n) { // a burst of steam from the stones
  const st = CLUBI.steam, o = CLUBI.sa.steamAt; CLUBI.steamBursts = (CLUBI.steamBursts || 0) + 1;
  for (let k = 0; k < n; k++) {
    const i = st.n++ % st.N, p = st.geo.attributes.position.array; p[i * 3] = o.x + (Math.random() - .5) * .35; p[i * 3 + 1] = o.y + Math.random() * .1; p[i * 3 + 2] = o.z + (Math.random() - .5) * .35;
    st.vel[i * 3] = (Math.random() - .5) * .5 - .15; st.vel[i * 3 + 1] = .5 + Math.random() * .9; st.vel[i * 3 + 2] = (Math.random() - .5) * .5; st.life[i] = 2 + Math.random() * 1.6;
  }
}

/* ---------------- Hotspots over the lobby (desktop and tablets; the bar below does the same on phones) ---------------- */
const CLUB_PILLS = [['bay1', 'Bay 1', B(-3.9, 1.5, 3.1)], ['bay2', 'Bay 2', B(3.9, 1.5, 3.1)], ['sauna', 'Sauna', B(7.9, 0, 2.5)], ['shop', 'Pro shop', B(-7.6, -.2, 2.2)], ['bar', 'Bar', B(5.7, -3.2, 2.7)]];
(function () { const box = ciEl('ciPills'); CLUB_PILLS.forEach(([go, label]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.go = go; b.textContent = label; b.tabIndex = -1; box.appendChild(b); }); })();
const _pv = new V3();
function ciPillsUpdate() {
  const box = ciEl('ciPills'), show = CLUBI.on && CLUBI.mode === 'lobby' && CLUBI.ready && !CLUBI.tw && !ciPhone() && ciEl('ciPanel').classList.contains('hidden');
  box.style.display = show ? '' : 'none'; if (!show) return;
  [...box.children].forEach((b, i) => { _pv.copy(CLUB_PILLS[i][2]).project(CLUBI.cam); const vis = _pv.z < 1 && _pv.z > -1; b.style.display = vis ? '' : 'none'; if (vis) b.style.transform = `translate(${Math.round((_pv.x + 1) / 2 * innerWidth)}px, ${Math.round((1 - _pv.y) / 2 * innerHeight)}px) translate(-50%, -50%)`; });
}

/* ---------------- Entering, leaving, moving around ---------------- */
function ciShowUI(parts) { // which of the clubhouse widgets are up
  for (const id of ['ciNav', 'ciInfo', 'ciLaunch', 'ciSauna', 'ciZoom']) { const e = ciEl(id); if (e) e.hidden = !parts.includes(id); }
  ciEl('ciTop').hidden = !parts.includes('ciTop');
}
function ciTitle(main, sub) { ciEl('ciTitleMain').textContent = main; ciEl('ciTitleSub').textContent = sub || ''; }
async function ciEnter(from) {
  if (CLUBI.on || CLUBI.entering) return; if (G.state !== 'title' && !(G.state === 'aim' && ciDoorOk())) return;
  CLUBI.entering = true; CLUBI.from = G.state === 'aim' ? 'round' : 'title'; audioInit();
  if (CLUBI.from === 'round') CLUBI.snap = { course: G.course, len: G.len, hole: G.hole, strokes: G.strokes, club: G.club, aimYaw: G.aimYaw, ball: G.ball.clone(), quick: G.quick, hudHidden: false };
  const ui = ciEl('ciUI'); ui.classList.remove('hidden'); const tok = CLUBI.tok = (CLUBI.tok || 0) + 1; const first = !CLUBI.ready && !CLUBI.failed; ciShowUI([]);
  if (first) { ciEl('ciLoad').hidden = false; ciEl('ciLoadBar').style.width = '30%'; ciEl('ciLoadCancel').focus({ preventScroll: true }); setTimeout(() => { if (!ciEl('ciLoad').hidden) ciEl('ciLoadBar').style.width = '65%'; }, 400); }
  const ok = await ciLoad(); ciEl('ciLoad').hidden = true; CLUBI.entering = false;
  if (CLUBI.tok !== tok) { if (CLUBI.snap) CLUBI.snap = null; return; } // backed out: the title (or the hole) is exactly as it was
  G.state = 'club'; CLUBI.on = true; CLUBI.mode = 'lobby'; CLUBI.view = 'lobby'; CLUBI.t = 0;
  CLUBI.save = { course: G.course, len: G.len };
  $('title').classList.add('hidden'); $('hud').classList.add('hidden'); document.body.classList.add('clubhouse'); touchMode('none');
  if (!CLUBI.on) return; // left again while it loaded
  if (ok) { ciSyncGroups(); CLUBI.camState.pos.copy(ciPose('lobby').pos); CLUBI.camState.look.copy(ciPose('lobby').look); }
  ciLobby(true);
}
function ciLobby(first) {
  ciSimStop(); ciSaunaStop(); CLUBI.mode = 'lobby'; CLUBI.view = 'lobby'; G.state = 'club'; $('hud').classList.add('hidden'); document.body.classList.remove('clubbay', 'clubsauna'); touchMode('none');
  ciShowUI(['ciTop', 'ciNav']); ciTitle('Clubhouse', CLUBI.ready ? 'Walk around, or pick a bay, the bar, the sauna or the shop' : 'Pick a bay, the bar, the sauna or the pro shop (simple view)'); ciEl('ciBackTxt').textContent = 'Leave'; ciEl('ciBack').setAttribute('aria-label', 'Leave the clubhouse');
  ciEl('ciBubble').hidden = true; ciEl('ciHeat').style.opacity = 0; ciPanelClose(); ciSyncGroups();
  if (CLUBI.ready) { CLUBI.groups.sauna.visible = false; if (!first) ciGo('lobby', 1); else CLUBI.tw = null; }
  ciDrawBoard(); if (first) ciBubbleSay(famOn() ? 'Welcome! Walk around: bays on the left and right, the bar in the corner, the sauna down the side.' : 'Welcome in! Bays left and right, the bar is mine, sauna down the side. Everything is on the house.', 'Gus', 5.5);
}
function ciLeave() {
  if (!CLUBI.on) return; ciSimStop(); ciSaunaStop(); ciPanelClose();
  CLUBI.on = false; CLUBI.mode = 'off'; ciEl('ciUI').classList.add('hidden'); document.body.classList.remove('clubhouse', 'clubbay', 'clubsauna'); ciEl('ciBubble').hidden = true;
  renderer.setRenderTarget(null); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  if (CLUBI.save) { G.course = CLUBI.save.course; G.len = CLUBI.save.len; CLUBI.save = null; }
  G.range = false; G.sim = null; G.enc = null; G.holed = false; tracerKill(); G.ballHidden = false; G.paused = false; document.body.classList.remove('ranging');
  if (CLUBI.from !== 'round') { G.strokes = 0; loadHole(0); G.ball.set(0, heightAt(0, 0) + BALL_R, 0); grass.count = CLUMPS; scatterGrass(new V3(1e5, 0, 1e5)); }
  if (CLUBI.from === 'round' && CLUBI.snap) { const n = CLUBI.snap; CLUBI.snap = null; G.quick = n.quick; G.course = n.course; G.len = n.len; G.hole = n.hole; loadHole(n.hole); holeEnv(n.course, n.hole); G.strokes = n.strokes; G.ball.copy(n.ball); G.ballHidden = false; G.range = false; enterAim(); G.club = n.club; G.aimYaw = n.aimYaw; Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); cam.roll = 0; $('hud').classList.remove('hidden'); touchMode('aim'); return; }
  if (false) { startDrive(); cart.pos.set(CI_DOOR.x + Math.sin(CI_DOOR.yaw) * 9, 0, CI_DOOR.z + Math.cos(CI_DOOR.yaw) * 9); cart.pos.y = heightAt(cart.pos.x, cart.pos.z); cart.h = CI_DOOR.yaw; cart.v = 0; cart.group.position.copy(cart.pos); }
  else { G.state = 'title'; $('title').classList.remove('hidden'); $('hud').classList.add('hidden'); touchMode('none'); syncResume(); }
}
function ciGoTo(what) {
  if (!CLUBI.on) return; if (CLUBI.mode === 'bay') ciSimStop(); if (CLUBI.mode === 'sauna') ciSaunaStop();
  if (what === 'bay1' || what === 'bay2') { CLUBI.bay = what === 'bay2' ? 2 : 1; CLUBI.mode = 'bay-menu'; ciGo(what); ciBayMenu(); }
  else if (what === 'sauna') ciSaunaEnter();
  else if (what === 'shop') ciShop();
  else if (what === 'scores') ciScores();
  else if (what === 'bar' && typeof ciBar === 'function') ciBar();
}
function ciBack() { // the top-left button
  if (!CLUBI.on) return; if (CLUBI.mode === 'lobby') { ciLeave(); return; }
  if (CLUBI.mode === 'sauna') { ciSaunaLeave(); return; }
  ciLobby(false);
}

/* ---------------- Panels ---------------- */
function ciPanelOpen(html, label) {
  const p = ciEl('ciPanel'); ciEl('ciPanelBody').innerHTML = html; p.setAttribute('aria-label', label || 'Clubhouse'); p.classList.remove('hidden'); ciEl('ciUI').classList.add('panelOpen'); const b = ciEl('ciPanelBody').querySelector('button'); if (b) b.focus({ preventScroll: true });
}
function ciPanelClose() { ciEl('ciPanel').classList.add('hidden'); ciEl('ciPanel').classList.remove('barside'); ciEl('ciUI').classList.remove('panelOpen'); }
const ciEsc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
function ciBubbleSay(text, who, secs = 4.5) {
  const b = ciEl('ciBubble'); ciEl('cbWho').textContent = who || ''; ciEl('cbTxt').textContent = text; b.hidden = false; b.dataset.mqHold = ''; delete b.dataset.mqHold; CLUBI.lines++;
  clearTimeout(ciBubbleSay.t); ciBubbleSay.t = setTimeout(() => { b.hidden = true; }, secs * 1000);
}
function ciShop() {
  CLUBI.mode = 'shop'; ciGo('shop'); ciTitle('Pro shop', 'Browse, then pick a game'); ciEl('ciBackTxt').textContent = 'Lobby';
  const S = PROG.sim, rows = [['Driving range · longest carry', S.range.best ? S.range.best + ' yds' : '–'], ['Long drive · best', S.long.best ? S.long.best + ' yds' : '–'], ['Closest to the pin · best', ctpBest() != null ? ctpBest() + ' ft' : '–'], ['Simulator games played', S.plays], ['Sauna visits', S.sauna.visits]];
  ciPanelOpen(`<h2 id="ciPanelH">Pro shop</h2><p class="sub">${famOn() ? 'Friendly staff, tidy shelves, free tees in the bowl.' : "Free tees in the bowl. Daisy says the polos are 'very you'."}</p>
    <div class="progRows">${rows.map(([k, v]) => `<div class="progRow"><span>${k}</span><b>${ciEsc(v)}</b></div>`).join('')}</div>
    <p class="sub">Simulator bests are kept apart from your course scores.</p><button class="go" type="button" data-act="lobby">Back to the lobby</button>`, 'Pro shop');
}
function ciScores() {
  CLUBI.mode = 'scores'; ciGo('scores'); ciTitle('Scoreboard', 'The lobby screen'); ciEl('ciBackTxt').textContent = 'Lobby'; ciDrawBoard();
  const sim = CLUBI.lastGame; ciPanelOpen(`<h2 id="ciPanelH">Scoreboard</h2>${sim && sim.rows ? `<p class="sub">${ciEsc(sim.title)}</p>${ciBoardHtml(sim)}` : '<p class="sub">No game yet. Pick a bay to play one.</p>'}<button class="go" type="button" data-act="lobby">Back to the lobby</button>`, 'Scoreboard');
}
ciEl('ciPanel').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const act = b.dataset.act;
  if (act === 'lobby') { ciPanelClose(); ciLobby(false); } else if (act === 'close') ciPanelClose();
  else if (act === 'mode') { CLUBI.pick = { mode: b.dataset.mode, np: CLUBI.pick ? CLUBI.pick.np : 1 }; ciBayMenu(CLUBI.pick); }
  else if (act === 'np') { CLUBI.pick = Object.assign(CLUBI.pick || {}, { np: +b.dataset.np }); ciBayMenu(CLUBI.pick); }
  else if (act === 'hole') { CLUBI.pick = Object.assign(CLUBI.pick || {}, { course: b.dataset.course, idx: +b.dataset.idx }); ciBayMenu(CLUBI.pick); }
  else if (act === 'start') { ciSimStart(CLUBI.pick); }
  else if (act === 'again') { ciSimStart(CLUBI.pick); } else if (act === 'menu') { CLUBI.mode = 'bay-menu'; ciSimStop(); ciGo('bay' + CLUBI.bay); ciBayMenu(CLUBI.pick); }
  else if (act === 'next') { ciPanelClose(); ciSimNextTurn(); }
});

/* ---------------- The simulator bays ---------------- */
const SIM_MODES = [['range', 'Driving range', 'Unlimited balls, any club. Two players: six shots each.'], ['ctp', 'Closest to the pin', 'A par 3 of your choice. Three shots each, the closest counts.'], ['long', 'Long drive', 'Driver only. Three swings each, the longest counts.'], ['hole', 'Play a hole', 'Any hole from either course, wind and all.']];
function simHoles() { const o = []; [['coast', COAST_HOLES, 'Cliffside'], ['parkland', HOLES, 'Parkland']].forEach(([c, hs, nm]) => hs.forEach((h, i) => { if (!h.range) o.push({ course: c, idx: i, name: h.name, par: h.par, len: Math.round(Math.hypot(h.pin[0], h.pin[1])), cn: nm }); })); return o; }
function ciBayMenu(pick) {
  pick = CLUBI.pick = Object.assign({ mode: null, np: 1, course: 'coast', idx: 0 }, pick || CLUBI.pick || {}); CLUBI.mode = 'bay-menu';
  ciTitle('Bay ' + CLUBI.bay, 'Choose a game'); ciEl('ciBackTxt').textContent = 'Lobby'; ciShowUI(['ciTop']);
  const list = simHoles(), needHole = pick.mode === 'ctp' || pick.mode === 'hole', holes = pick.mode === 'ctp' ? list.filter(h => h.par === 3) : list;
  if (needHole && !holes.some(h => h.course === pick.course && h.idx === pick.idx)) { pick.course = holes[0].course; pick.idx = holes[0].idx; }
  const modeCards = SIM_MODES.map(([k, n, d]) => `<button type="button" class="modeCard${pick.mode === k ? ' on' : ''}" data-act="mode" data-mode="${k}" aria-pressed="${pick.mode === k}"><b>${n}</b><span>${d}</span></button>`).join('');
  const players = `<div class="seg" role="group" aria-label="Players"><button type="button" data-act="np" data-np="1" class="${pick.np === 1 ? 'on' : ''}" aria-pressed="${pick.np === 1}">1 player</button><button type="button" data-act="np" data-np="2" class="${pick.np === 2 ? 'on' : ''}" aria-pressed="${pick.np === 2}">2 players</button></div>${pick.np === 2 ? '<p class="sub">Take turns: Player 1 in Bay 1, Player 2 in Bay 2.</p>' : ''}`;
  const holeBtns = needHole ? `<h3>${pick.mode === 'ctp' ? 'Pick a par 3' : 'Pick a hole'}</h3><div class="ciHoles">${holes.map(h => `<button type="button" data-act="hole" data-course="${h.course}" data-idx="${h.idx}" class="${h.course === pick.course && h.idx === pick.idx ? 'on' : ''}" aria-pressed="${h.course === pick.course && h.idx === pick.idx}">${ciEsc(h.cn)} ${h.idx + 1} · ${ciEsc(h.name)}<small>Par ${h.par} · ${h.len} yds</small></button>`).join('')}</div>` : '';
  ciPanelOpen(`<h2 id="ciPanelH">Bay ${CLUBI.bay}</h2><div class="modeCards">${modeCards}</div>${players}${holeBtns}
    <button class="go" type="button" data-act="start" ${pick.mode ? '' : 'disabled'}>${pick.mode ? 'Start' : 'Pick a game'}</button><button class="go alt" type="button" data-act="lobby">Back to the lobby</button>`, 'Bay ' + CLUBI.bay);
}

let SIMB = null; // the running game (also CLUBI.sim)
function ciSimStop() {
  if (!CLUBI.sim && !SIMB) { return; }
  CLUBI.sim = SIMB = null; ciDrawBoard();
  G.range = false; G.sim = null; G.holed = false; G.pickUp = false; document.body.classList.remove('clubbay', 'ranging'); tracerKill(); G.ballHidden = false; G.state = CLUBI.on ? 'club' : G.state; $('hud').classList.add('hidden'); touchMode('none'); $('meterWrap').classList.add('hidden');
  ciEl('ciLaunch').hidden = true; ciEl('ciInfo').hidden = true; ciEl('ciZoom').hidden = true; CLUBI.direct = false;
}
function ciSimStart(pick) {
  if (!pick || !pick.mode) return; ciPanelClose(); audioInit();
  const np = pick.np === 2 ? 2 : 1, mode = pick.mode, bay = CLUBI.bay;
  const players = np === 2 ? [{ name: 'Player 1', bay: 1 }, { name: 'Player 2', bay: 2 }] : [{ name: 'You', bay }];
  players.forEach(p => { p.shots = []; p.best = null; p.strokes = null; p.done = false; });
  const S = SIMB = CLUBI.sim = { mode, np, players, turn: 0, shotNo: 0, perPlayer: mode === 'range' ? (np === 2 ? 6 : 0) : mode === 'hole' ? 1 : 3, course: pick.course, idx: pick.idx, over: false, rows: null, title: '', lock: mode === 'long' ? 0 : null, wait: 0, then: null };
  document.body.classList.remove('driving'); document.body.classList.add('clubhouse', 'clubbay'); cart.active = false; cart.group.visible = false; seatGirl(); G.enc = null; G.quick = false; G.vsPaul = false; G.pturn = false; G.online = false; G.holed = false; G.pickUp = false; G.sim = null;
  G.len = 'full9'; CLUBI.mode = 'bay'; CLUBI.bay = players[0].bay; $('card').classList.add('hidden'); $('hud').classList.remove('hidden'); ciEl('ciLaunch').hidden = true;
  const h = mode === 'range' || mode === 'long' ? null : simHoles().find(x => x.course === S.course && x.idx === S.idx); S.hole = h;
  S.title = (mode === 'range' ? 'Driving range' : mode === 'long' ? 'Long drive' : mode === 'ctp' ? `Closest to the pin · ${h.name}` : `Play a hole · ${h.name}`) + (np === 2 ? ' · 2 players' : '');
  ciSimLoad(); ciSimBeginTurn(true); ciShowUI(['ciTop', 'ciInfo', 'ciZoom']);
}
function ciSimLoad() { // the course (or the range) the bay shows
  const S = SIMB;
  if (S.mode === 'range' || S.mode === 'long') { G.range = true; document.body.classList.add('ranging'); G.rng = { shots: [], longest: 0, bestOff: null, sinceDaisy: 0, prevClub: 0 }; loadHole(0, { range: true }); }
  else { G.range = false; document.body.classList.remove('ranging'); G.course = S.course; G.hole = S.idx; loadHole(S.idx); holeEnv(S.course, S.idx); }
}
function ciSimTee() { // a fresh ball on the tee (or the mat)
  const S = SIMB; G.strokes = 0; G.ballHidden = false; G.holed = false; G.pickUp = false; G.ball.set(0, heightAt(0, 0) + BALL_R, 0); G.club = 0;
  G.aimYaw = S.mode === 'range' || S.mode === 'long' ? Math.PI : yawTo((H.aim || H.fairway[0])[0], (H.aim || H.fairway[0])[1]); Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); cam.roll = 0; enterAim();
  if (S.lock != null) G.club = S.lock;
}
function ciSimBeginTurn(first) {
  const S = SIMB, p = S.players[S.turn]; CLUBI.bay = p.bay; ciSimLoad(); ciSimTee();
  ciTitle(`Bay ${p.bay} · ${p.name}`, S.title); ciEl('ciBackTxt').textContent = 'Lobby';
  CLUBI.zoomed = ciPhone(); CLUBI.direct = !CLUBI.ready; ciZoomLabel();
  if (CLUBI.ready) { ciGo('bay' + p.bay, first ? 1.1 : 1.3); const d = CLUBI.bayD[p.bay]; d.live = false; d.scr.material.map = d.idle.t; d.scr.material.needsUpdate = true; ciDrawIdle(p.bay, p.name + ' · tee it up'); }
  if (S.np === 2 || first) showMsg(S.np === 2 ? `${p.name}, you're up` : S.title, S.np === 2 ? `Bay ${p.bay}` : '', 2.2);
  ciInfoUpdate(true);
}
function ciSimNextTurn() { // after a shot (or a finished hole): the next ball, which may be the other player's
  const S = SIMB; if (!S || S.over) return;
  if (S.mode === 'hole') {
    const p = S.players[S.turn]; if (p.done) { if (S.turn < S.np - 1) { S.turn++; ciSimBeginTurn(false); } else ciSimFinish(); return; }
    ciSimAim(); return;
  }
  if (S.mode === 'range' && S.np === 1) { ciSimTee(); return; }
  const per = S.perPlayer * S.np; if (S.shotNo >= per) { ciSimFinish(); return; }
  if (S.np === 2) { S.turn = S.shotNo % 2; ciSimBeginTurn(false); } else ciSimTee();
}
function ciSimAim() { G.holed = false; enterAim(); if (CLUBI.zoomAuto && !ciPhone() && CLUBI.zoomed) { CLUBI.zoomed = false; ciZoomLabel(); if (CLUBI.ready) ciGo(CLUBI.view, .9); } }

/* the real engine hooks: launch data at the swing, the result at the stop */
{
  const baseHit = hit; hit = function (power, acc) {
    baseHit.apply(this, arguments);
    try {
      if (CLUBI.on && SIMB && G.sim) {
        const club = CLUBS[G.club], v = G.sim.vel, speed = Math.hypot(v.x, v.y, v.z) * 2.237, side = G.sim.err || 0;
        const spin = Number.isFinite(G.sim.spinRpm) ? G.sim.spinRpm : club.loft ? Math.round((2300 + (club.loft - 12) * 175) / 10) * 10 : 0; // #179's real spin when the engine has it, else an estimate from the loft
        G.sim.cl = { club: club.name, speed: Math.round(speed), launch: club.loft ? Math.round(Math.atan2(v.y, Math.hypot(v.x, v.z)) * 180 / Math.PI * 10) / 10 : 0, spin, side: Math.round(-side * 1800) };
        SIMB.shotNo++; ciEl('ciLaunch').hidden = true;
        if (CLUBI.zoomAuto && CLUBI.ready && !CLUBI.zoomed && !ciPhone()) { CLUBI.zoomed = true; ciZoomLabel(); ciGo(CLUBI.view, .8); } // lean in to watch the shot on the screen
        if (CLUBI.bayD && CLUBI.bayD[CLUBI.bay]) CLUBI.bayD[CLUBI.bay].scr.material.opacity = 1;
      }
      if (CLUBI.relaxSet) { CLUBI.relaxSet = false; const r = PROG.sim; if (r.relax > 0) { r.relax--; progSave(); } }
    } catch (e) { console.error('clubhouse hit', e); }
  };
  const baseStop = ballStop; ballStop = function (res) {
    if (!(CLUBI.on && SIMB && CLUBI.mode === 'bay')) return baseStop.apply(this, arguments);
    try { simStop(res); } catch (e) { console.error('clubhouse shot', e); SIMB.wait = 1.5; SIMB.then = 'next'; G.state = 'clubwait'; }
  };
  const baseAim = enterAim; enterAim = function () {
    baseAim.apply(this, arguments);
    if (!CLUBI.on && !G.online && !G.range && PROG.sim.relax > 0) { G.perks.steady = true; CLUBI.relaxSet = true; } // the sauna's "Relaxed" bonus (see ciSaunaBonus)
    if (SIMB && CLUBI.on && SIMB.lock != null) G.club = SIMB.lock;
  };
}
function simStop(res) {
  const S = SIMB, s = G.sim, p = S.players[S.turn]; s.result = res; tracerEnd();
  const f = G.shotFrom, b = G.ball, rt = rightOf(G.aimYaw), dx = b.x - f.x, dz = b.z - f.z, total = Math.hypot(dx, dz), off = dx * rt.x + dz * rt.z, cl = s.cl || { club: CLUBS[G.club].name, speed: 0, launch: 0, spin: 0, side: 0 };
  const carry = s.putt || !s.landed ? total : s.carry, out = res === 'ob' || res === 'water';
  const d = Object.assign({}, cl, { carry: Math.round(carry), total: Math.round(total), off, res, dpin: H && H.pinV ? d2(b, H.pinV) : 0, shank: !!s.shank, player: S.turn }); CLUBI.last = d;
  ciShowLaunch(d); ciDrawMonitor(p.bay, d); const offTxt = Math.abs(off) < .5 ? 'on line' : Math.abs(off).toFixed(0) + ' yds ' + (off > 0 ? 'right' : 'left');
  const sv = PROG.sim; let banner = '', sub = '', next = 'next', wait = 3;
  if (S.mode === 'range') {
    p.shots.push(d); p.best = Math.max(p.best || 0, d.carry); banner = `${d.carry} yd carry`; sub = `${d.total} total · ${offTxt}${out ? ' · out of bounds' : ''}`;
    if (!out || res === 'ob') { sv.range.shots++; if (!out && d.carry > sv.range.best) { sv.range.best = d.carry; showMsg(`New best: ${d.carry} yds`, 'Simulator range record', 2.6); } }
  } else if (S.mode === 'long') {
    const val = out ? 0 : d.total; d.val = val; p.shots.push(d); p.best = Math.max(p.best || 0, val); banner = out ? 'Out of bounds' : `${d.total} yds`; sub = out ? 'No distance for that one' : `${d.carry} carry · ${offTxt}`;
    sv.long.n++; if (val > sv.long.best) { sv.long.best = val; showMsg(`New best: ${val} yds`, 'Simulator long drive record', 2.6); }
  } else if (S.mode === 'ctp') {
    const ft = out ? null : Math.round(d.dpin * 3); d.ft = ft; p.shots.push(d); if (ft != null && (p.best == null || ft < p.best)) p.best = ft;
    banner = out ? (res === 'water' ? 'SPLASH! 💦' : 'Out of bounds') : `${ft} ft from the pin`; sub = out ? 'No score for that one' : `${d.total} yds · ${offTxt}`;
    const key = `${S.course}|${S.idx}`; if (ft != null && (sv.ctp[key] == null || ft < sv.ctp[key])) { sv.ctp[key] = ft; showMsg(`New best: ${ft} ft`, `Closest to the pin, ${S.hole.name}`, 2.6); }
  } else { // a hole: the same rules as a round
    if (res === 'holed') { G.holed = true; G.ballHidden = true; sfx.cup(); banner = holeScoreName(G.strokes - H.par, G.strokes); sub = `${G.strokes} stroke${G.strokes > 1 ? 's' : ''}`; p.done = true; p.strokes = G.strokes; }
    else if (res === 'water') { sfx.splash(); G.strokes++; dropFromWater(); banner = 'SPLASH! 💦'; sub = 'Water hazard · +1 penalty stroke'; }
    else if (res === 'ob') { G.strokes++; G.ball.copy(G.shotFrom); banner = 'Out of bounds!'; sub = 'Stroke and distance · +1'; }
    else { banner = `${d.total} yds`; sub = `${Math.round(d2(G.ball, H.pinV))} to go`; }
    if (!p.done && G.strokes >= H.par + 6) { p.done = true; p.strokes = H.par + 6; sub = 'Pick up: ' + (H.par + 6) + ' counts'; }
    if (p.done) { const key = `${S.course}|${S.idx}`; if (sv.holes[key] == null || p.strokes < sv.holes[key]) { sv.holes[key] = p.strokes; showMsg(`New best: ${p.strokes}`, `${S.hole.name} on the simulator`, 2.6); } }
  }
  showMsg(banner, sub, 2.2); progSave(); ciDrawBoard();
  G.state = 'clubwait'; S.wait = wait; S.then = next;
}
function ciShowLaunch(d) {
  const el = ciEl('ciLaunch'), off = Math.abs(d.off) < .5 ? 'on line' : Math.abs(d.off).toFixed(0) + ' yd ' + (d.off > 0 ? 'right' : 'left');
  el.innerHTML = `<div class="lcHead"><b>${ciEsc(d.club)}</b><span>${off}</span></div><div class="lcGrid"><div><b>${d.speed}</b><span>Ball speed mph</span></div><div><b>${d.launch}°</b><span>Launch</span></div><div><b>${d.spin}</b><span>Spin rpm</span></div><div><b>${d.carry}</b><span>Carry yds</span></div><div><b>${d.total}</b><span>Total yds</span></div></div>`;
  el.hidden = false; CLUBI.launchUntil = CLUBI.t + 9;
}
function ciZoomLabel() { ciEl('ciZoomTxt').textContent = CLUBI.zoomed ? 'Room' : 'Zoom'; ciEl('ciZoom').setAttribute('aria-pressed', CLUBI.zoomed); ciEl('ciZoom').setAttribute('aria-label', CLUBI.zoomed ? 'Show the whole bay' : 'Zoom in on the screen'); }
ciEl('ciZoom').onclick = () => { CLUBI.zoomAuto = false; CLUBI.zoomed = !CLUBI.zoomed; ciZoomLabel(); if (CLUBI.ready) ciGo(CLUBI.view, .8); };
function ciInfoUpdate(force) {
  const el = ciEl('ciInfo'); if (!SIMB || !CLUBI.on || CLUBI.mode !== 'bay') return;
  const w = (typeof windOf === 'function' && H) ? windOf() : null, mph = w ? Math.round(w.mph) : 0, ang = w && mph ? Math.round((yawTo(w.x, w.z) - G.aimYaw) * 180 / Math.PI) : 0;
  const S = SIMB, p = S.players[S.turn], dpin = H && H.pinV ? Math.round(d2(G.ball, H.pinV)) : 0, parts = [];
  parts.push(`<b>${ciEsc(CLUBS[G.club].name)}</b>`);
  if (S.mode === 'hole' || S.mode === 'ctp') parts.push(`${dpin} yds to pin`);
  if (S.mode === 'hole') parts.push(`Stroke ${G.strokes + 1}`);
  else if (S.mode === 'range' && S.np === 1) parts.push(`${p.shots.length} shots`);
  else parts.push(`Shot ${Math.min(S.perPlayer, Math.floor(p.shots.length) + 1)} of ${S.perPlayer}`);
  parts.push(`Wind ${mph} mph <span class="wArrow" style="display:inline-block;transform:rotate(${ang}deg)">↑</span>`);
  const html = parts.join(' · '); if (force || el.dataset.h !== html) { el.innerHTML = html; el.dataset.h = html; } el.hidden = false;
}
function ciBoardHtml(S) {
  const best = r => r.text; return `<div class="progRows">${S.rows.map(r => `<div class="progRow"><span>${ciEsc(r.name)}</span><b>${ciEsc(best(r))}</b></div>`).join('')}</div>`;
}
function ciSimFinish() {
  const S = SIMB; S.over = true; G.state = 'club'; $('hud').classList.add('hidden'); touchMode('none'); document.body.classList.remove('ranging');
  const fam = famOn(); let rows = [], verdict = '';
  const rank = (arr, hi) => { const v = arr.map(p => p.best).filter(x => x != null); return v.length ? (hi ? Math.max(...v) : Math.min(...v)) : null; };
  S.players.forEach(p => {
    let text = '–';
    if (S.mode === 'range') text = p.shots.length ? `${p.best} yd best carry · ${p.shots.length} shots` : 'no shots';
    else if (S.mode === 'long') text = p.best ? `${p.best} yds (${p.shots.map(s => s.val).join(' · ')})` : '–';
    else if (S.mode === 'ctp') text = p.best != null ? `${p.best} ft (${p.shots.map(s => s.ft == null ? 'miss' : s.ft + ' ft').join(' · ')})` : 'no score';
    else text = p.strokes != null ? `${p.strokes} stroke${p.strokes === 1 ? '' : 's'} (${relName(p.strokes - S.hole.par)})` : '–';
    rows.push({ name: `${p.name} · Bay ${p.bay}`, text });
  });
  if (S.np === 2) {
    const hi = S.mode === 'range' || S.mode === 'long', a = S.players[0], b = S.players[1], va = S.mode === 'hole' ? a.strokes : a.best, vb = S.mode === 'hole' ? b.strokes : b.best;
    if (va == null && vb == null || va === vb) verdict = fam ? "A tie! Well played, you two." : "A tie! Daisy says that's what handshakes are for.";
    else { const aWin = va != null && (vb == null || (hi ? va > vb : va < vb)); const w = aWin ? a : b; verdict = fam ? `${w.name} wins. Great game, both of you!` : `${w.name} wins! The first round is on the house, as ever. 🍹`; }
  } else verdict = fam ? 'Nice work! Have another go any time.' : 'Not bad, hon. Not bad at all.';
  S.rows = rows; S.verdict = verdict; CLUBI.lastGame = { title: S.title, rows, verdict }; PROG.sim.plays++; progSave(); ciDrawBoard();
  ciEl('ciLaunch').hidden = true; ciEl('ciInfo').hidden = true; ciEl('ciZoom').hidden = true; ciGo('bay' + CLUBI.bay, .8); CLUBI.zoomed = false; ciZoomLabel();
  ciPanelOpen(`<h2 id="ciPanelH">${ciEsc(S.title)}</h2>${ciBoardHtml(S)}<p class="verdict">${ciEsc(verdict)}</p>
    <button class="go" type="button" data-act="again">Play again</button><button class="go alt" type="button" data-act="menu">Another game</button><button class="go alt" type="button" data-act="lobby">Back to the lobby</button>`, 'Results');
  CLUBI.mode = 'bay-done'; document.body.classList.remove('clubbay');
}
function ciSimTick(dt) { // waits between shots
  const S = SIMB; if (!S || !CLUBI.on || CLUBI.mode !== 'bay') return;
  if (G.state === 'clubwait') { lookAtSmooth(G.ball, dt, 2); S.wait -= dt; if (S.wait <= 0) { G.state = 'idle'; ciSimNextTurn(); } }
  if (S.lock != null && G.state === 'aim' && G.meter.phase === 0 && G.club !== S.lock) G.club = S.lock;
  if (G.state === 'aim' && G.meter.phase > 0) ciEl('ciLaunch').hidden = true; else if (CLUBI.launchUntil && CLUBI.t > CLUBI.launchUntil) { ciEl('ciLaunch').hidden = true; CLUBI.launchUntil = 0; }
  ciInfoUpdate(false);
}

/* ---------------- The sauna ---------------- */
const SAUNA_T = 30;                // seconds on the sand timer: sit this long for the "Relaxed" bonus
CLUBI.sauna = { heat: 55, sit: 0, sitting: false, ladleT: -1, ladles: 0, bonus: false, over: false, timerLen: SAUNA_T, burst: 40, poured: false, cool: 0, speed: 1, nextLine: 6, lineNo: 0, cameo: null, boost: 0, hotT: 0 };
const SAUNA_HOT = 100, SAUNA_ZONE = 85;
function ciSaunaEnter() {
  CLUBI.mode = 'sauna'; const S = CLUBI.sauna; Object.assign(S, { heat: 55, sit: 0, sitting: false, ladleT: -1, ladles: 0, bonus: false, over: false, poured: false, cool: 0, nextLine: 6, lineNo: 0, boost: 0, hotT: 0, t: 0 });
  document.body.classList.add('clubsauna'); G.state = 'club'; ciPanelClose();
  if (CLUBI.ready) { CLUBI.groups.sauna.visible = true; ciGo('sauna', 1.3); }
  ciShowUI(['ciTop', 'ciSauna']); ciTitle('Sauna', 'Cedar benches, hot stones'); ciEl('ciBackTxt').textContent = 'Step out'; PROG.sim.sauna.visits++; progSave();
  ciEl('saSit').textContent = 'Sit down'; ciEl('saSit').disabled = false; ciEl('saLadle').disabled = true; ciSaunaHud(); ciSaunaSound(true);
  ciBubbleSay(famOn() ? 'Towels are on the hook. Sit down when you are ready.' : 'Robe on, hon? Good. Sit down and sweat a little.', 'Daisy', 4.5);
  CLUBI.sauna.cameo = null; if (CLUBI.ready) { CLUBI.by.daisy.visible = false; CLUBI.by.paul.visible = false; }
}
function ciSaunaStop() { if (CLUBI.mode !== 'sauna' && !document.body.classList.contains('clubsauna')) return; ciSaunaSound(false); document.body.classList.remove('clubsauna'); ciEl('ciHeat').style.opacity = 0; if (CLUBI.ready) { CLUBI.by.daisy.visible = false; CLUBI.by.paul.visible = false; } CLUBI.sauna.sitting = false; }
function ciSaunaSit() {
  const S = CLUBI.sauna; if (S.over) return; S.sitting = !S.sitting;
  if (CLUBI.ready) ciGo(S.sitting ? 'seat' : 'sauna', 1.2);
  ciEl('saSit').textContent = S.sitting ? 'Stand up' : 'Sit down'; ciEl('saLadle').disabled = !S.sitting; if (S.sitting) ciCreak();
  ciSaunaHud();
}
function ciSaunaLadle() {
  const S = CLUBI.sauna; if (!S.sitting || S.over || S.cool > 0) return; S.cool = 1.6; S.ladles++; S.ladleT = CLUBI.ready ? 0 : -1; S.poured = false; S.burst = 36 + Math.round(S.heat / 4);
  if (!CLUBI.ready) { ciSteamFx(); } // (without the 3D room the heat and the hiss still happen)
  S.boost += 6; S.heat = Math.min(SAUNA_HOT + 2, S.heat + 6); ciHiss(); if (S.ladles === 1 || S.ladles % 3 === 0) ciSaunaLine('ladle'); ciSaunaHud();
}
function ciSteamFx() { CLUBI.steamBursts = (CLUBI.steamBursts || 0) + 1; }
function ciSaunaBonus() {
  const S = CLUBI.sauna; if (S.bonus) return; S.bonus = true; const sv = PROG.sim; sv.relax = 3; sv.sauna.best = Math.max(sv.sauna.best, Math.round(S.sit)); progSave();
  showMsg('Relaxed 🧖', 'Your next 3 swings run a little steadier', 4); ciSaunaLine('bonus');
}
function ciSaunaTooHot() {
  const S = CLUBI.sauna; if (S.over) return; S.over = true; PROG.sim.sauna.hot++; progSave();
  showMsg('Too hot! 🥵', famOn() ? 'Out you pop for some fresh air' : 'You bolt for the door like a startled flamingo', 3.5); ciSaunaLine('hot');
  if (CLUBI.ready) CLUBI.cam.position.y += 0; ciEl('ciHeat').style.opacity = 1; ciSteam && CLUBI.ready && ciSteam(70);
  setTimeout(() => { if (CLUBI.mode === 'sauna') { ciSaunaStop(); ciLobby(false); showMsg(CLUBI.sauna.bonus ? 'Fresh air at last' : 'Too hot!', CLUBI.sauna.bonus ? 'Still feeling relaxed' : 'Stay a little less next time', 3); } }, 1600);
}
function ciSaunaLeave() {
  const S = CLUBI.sauna; ciSaunaStop(); ciLobby(false);
  if (S.bonus) showMsg('Feeling relaxed', `Steadier swings: ${PROG.sim.relax} left`, 2.8); else if (S.sit > 3) showMsg('Quick sit', `Stay ${SAUNA_T}s for the Relaxed bonus`, 2.6);
}
function ciSaunaLine(kind) { // a few light, playful lines: Daisy and Paul pop in
  const fam = famOn(), L = fam ? CLUB_LINES.fam : CLUB_LINES.classic; const arr = L[kind] || L.chat; const who = kind === 'ladle' || kind === 'hot' ? (Math.random() < .5 ? 'paul' : 'daisy') : (CLUBI.sauna.lineNo % 2 ? 'paul' : 'daisy'); CLUBI.sauna.lineNo++;
  const text = pick(arr[who] || arr.daisy || arr.paul);
  if (CLUBI.ready && CLUBI.by[who]) { CLUBI.by.daisy.visible = who === 'daisy'; CLUBI.by.paul.visible = who === 'paul'; clearTimeout(ciSaunaLine.t); ciSaunaLine.t = setTimeout(() => { if (CLUBI.ready) { CLUBI.by.daisy.visible = false; CLUBI.by.paul.visible = false; } }, 7000); }
  ciBubbleSay(text, who === 'daisy' ? 'Daisy' : 'Paul', 5); CLUBI.sauna.cameo = who;
}
const CLUB_LINES = {
  classic: {
    chat: { daisy: ["Don't mind me, hon, just checking the stones. They're hot. So is the gossip.", "Your drinks are on the house, hon. Members' privileges. A very warm one.", "Robe's on, towel's on. Nobody sees anything, it's all very classy in here."], paul: ["Is it meant to be this warm? ...I'm told that's the point.", "I came in for a quick sit. That was a while ago.", "Daisy brought a towel. Mine is the small one."] },
    ladle: { daisy: ["Ooh, a proper burst of steam! Do it again, I dare you.", "More water! Make it sizzle!"], paul: ["That's a lot of steam. Very dramatic.", "I felt that one in my eyebrows."] },
    bonus: { daisy: ["Look at you, all relaxed. I love that for you.", "Now THAT is a chilled-out golfer."], paul: ["You look calmer. It suits you.", "Nicely done. Very serene."] },
    hot: { daisy: ["Too hot for you, hon? Out you go!", "Whoa, you're glowing! Door's that way!"], paul: ["I would leave now. Like, now.", "That's a lobster impression. Good one."] } },
  fam: {
    chat: { daisy: ["Hi there! I brought extra towels. Take your time!", "Lovely and warm in here, isn't it?", "Sit back and relax. The next hole can wait."], paul: ["Nice and toasty. I'm told this is relaxing.", "Good spot for a sit before the next hole.", "I like the cedar smell."] },
    ladle: { daisy: ["Nice splash! Lovely steam.", "Ooh, that was a good one!"], paul: ["That's a lot of steam. Very impressive.", "Warm! Very warm. Good warm."] },
    bonus: { daisy: ["You look so relaxed. Lovely!", "A calm golfer is a happy golfer."], paul: ["You look rested. Nicely done.", "Very peaceful. I approve."] },
    hot: { daisy: ["That's plenty of heat! Time for some fresh air.", "Let's cool down. Out we go!"], paul: ["Perhaps a breather? Fresh air is nice too.", "I think we're done. Cool down time."] } },
};
function ciSaunaHud() {
  const S = CLUBI.sauna, hot = S.heat >= SAUNA_ZONE; ciEl('saTemp').textContent = Math.round(S.heat) + '°C'; ciEl('saFill').style.width = clamp((S.heat - 40) / 70 * 100, 0, 100) + '%'; ciEl('saFill').classList.toggle('hot', hot);
  ciEl('ciSauna').querySelector('.saBar').setAttribute('aria-valuenow', Math.round(S.heat)); ciEl('ciSauna').classList.toggle('hot', hot);
  ciEl('saState').textContent = S.over ? 'Too hot!' : !S.sitting ? 'Standing' : hot ? 'Getting very hot…' : S.bonus ? 'Relaxed ✓' : 'Warm';
  ciEl('saTimer').textContent = !S.sitting && S.sit === 0 ? 'Sit down to start the sand timer' : S.bonus ? 'Relaxed bonus earned. Stay or step out' : `Sand timer ${Math.max(0, Math.ceil(S.timerLen - S.sit))}s${S.sit < S.timerLen ? '' : ''}`;
}
function ciSaunaTick(dt) {
  const S = CLUBI.sauna; if (CLUBI.mode !== 'sauna' || S.over) return; dt *= S.speed; S.t += dt; if (S.cool > 0) S.cool -= dt;
  if (S.sitting) {
    S.sit += dt; S.heat += (.38 + S.sit * .004) * dt; // the stove slowly warms the room, faster the longer you stay
    if (S.boost > 0) { const b = Math.min(S.boost, 1.2 * dt); S.boost -= b; } if (S.heat < 55) S.heat = 55;
    if (!S.bonus && S.sit >= S.timerLen) ciSaunaBonus();
    if (S.sit >= S.nextLine) { S.nextLine = S.sit + 14; ciSaunaLine(S.heat > SAUNA_ZONE ? 'hot' : 'chat'); }
    if (S.heat >= SAUNA_HOT) ciSaunaTooHot();
  } else if (S.heat > 55) S.heat = Math.max(55, S.heat - 2.2 * dt);
  const k = clamp((S.heat - 70) / 30, 0, 1); ciEl('ciHeat').style.opacity = (k * .5).toFixed(2);
  ciSaunaHud();
}
/* sounds: hiss, crackle, creak: soft, synthesised (synth.js: sfx.hiss / sfx.crackle / sfx.creak) */
let ciAmb = null;
function ciSaunaSound(on) {
  if (!on) { if (ciAmb) { clearInterval(ciAmb); ciAmb = null; } return; }
  if (ciAmb) return; ciAmb = setInterval(() => { if (CLUBI.mode !== 'sauna' || !AC) return; if (Math.random() < .55) sfx.crackle(); if (Math.random() < .12) sfx.creak(); }, 900);
}
function ciHiss() { try { if (AC) sfx.hiss(); } catch (e) {} }
function ciCreak() { try { if (AC) sfx.creak(); } catch (e) {} }

/* ---------------- The relaxed bonus is read by enterAim above; the door in Free Drive; buttons and keys ---------------- */
const ciDoor = () => Object.assign({}, CI_DOOR, window.CCG_CLUBHOUSE_DOOR || {}); // the exterior (#183) sets the hook when its building is built and removes it when the hole changes
const ciDoorOk = () => !CLUBI.on && G.state === 'aim' && G.meter.phase === 0 && !G.range && !G.vsPaul && !G.online && !G.pturn && !G.paused && typeof CLUB !== 'undefined' && CLUB.on && !!H && !H.isle && (() => { const d = ciDoor(); return Math.hypot(G.ball.x - d.x, G.ball.z - d.z) < Math.max(d.r, 40); })(); // (the tee counts as near)
function ciDoorTick() { const near = ciDoorOk(); ciEl('ciDoor').classList.toggle('hidden', !near); CLUBI.doorNear = near; }
{
  const bu = updateHud; updateHud = function (dt) {
    if (CLUBI.on) { ciDoorOff(); try { ciSimTick(dt); ciSaunaTick(dt); } catch (e) { console.error('clubhouse tick', e); } if (CLUBI.mode !== 'bay') return; } // (the lobby and sauna have no course HUD; the bay keeps the game's meter and touch controls, its cards are hidden by css)
    bu.apply(this, arguments); try { ciDoorTick(); } catch (e) {}
  };
  const ciDoorOff = () => { ciEl('ciDoor').classList.add('hidden'); };
}
ciEl('ciDoor').onclick = () => { if (CLUBI.doorNear) ciEnter('round'); };
ciEl('ciBack').onclick = ciBack;
ciEl('ciLoadCancel').onclick = () => { CLUBI.tok++; ciEl('ciLoad').hidden = true; CLUBI.entering = false; ciEl('ciUI').classList.add('hidden'); };
ciEl('ciNav').addEventListener('click', e => { const b = e.target.closest('button[data-go]'); if (b) ciGoTo(b.dataset.go); });
ciEl('ciPills').addEventListener('click', e => { const b = e.target.closest('button[data-go]'); if (b) ciGoTo(b.dataset.go); });
ciEl('saSit').onclick = ciSaunaSit; ciEl('saLadle').onclick = ciSaunaLadle; ciEl('saLeave').onclick = ciSaunaLeave;
{
  const cb = document.getElementById('ciBtn'); if (cb) cb.onclick = () => ciEnter('title');
  addEventListener('keydown', e => {
    if (e.code === 'KeyE' && !e.repeat && CLUBI.doorNear && !CLUBI.on) { e.preventDefault(); ciEnter('round'); return; }
    if (!CLUBI.on) return;
    if (e.code === 'Escape' && !e.repeat) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (!ciEl('ciPanel').classList.contains('hidden') && CLUBI.mode !== 'bay-done' && CLUBI.mode !== 'bay-menu') { ciPanelClose(); if (CLUBI.mode === 'shop' || CLUBI.mode === 'scores' || CLUBI.mode === 'bar') ciLobby(false); return; }
      ciBack(); return;
    }
    if (CLUBI.mode === 'lobby' || CLUBI.mode === 'sauna' || CLUBI.mode === 'bay-menu' || CLUBI.mode === 'bay-done' || CLUBI.mode === 'shop' || CLUBI.mode === 'scores') { if (e.code === 'Space' || e.code === 'Enter') { if (e.target && e.target.tagName === 'BUTTON') return; if (CLUBI.mode === 'sauna') { e.preventDefault(); e.stopImmediatePropagation(); } } }
  }, true);
  // a click on the room (not a button) in the lobby: nothing; in a bay on desktop the game's own click-to-swing already runs from the canvas
}

/* ---------------- Small hooks the other files call ---------------- */
window.__ci = { CLUBI, enter: ciEnter, leave: ciLeave, go: ciGoTo, load: ciLoad, get sim() { return SIMB; }, sauna: CLUBI.sauna, simStart: ciSimStart, saunaSit: ciSaunaSit, saunaLadle: ciSaunaLadle, saunaLeave: ciSaunaLeave, pose: ciPose, lines: CLUB_LINES, door: CI_DOOR, simHoles };
