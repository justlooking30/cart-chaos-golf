// Runs inside the game page (classic script scope: sees the game's top-level consts such as camera, cam, scene, sun, G ...).
(() => {
  const r0 = renderer.render.bind(renderer);
  window.__t = 0; window.__camFn = null; window.__noRender = false;
  renderer.render = (s, c) => {
    if (window.__camFn) {
      const k = window.__camFn(window.__t);
      if (k) {
        camera.position.set(k.pos[0], k.pos[1], k.pos[2]); camera.up.set(0, 1, 0);
        camera.lookAt(k.look[0], k.look[1], k.look[2]);
        if (k.roll) camera.rotateZ(k.roll);
        if (k.fov && Math.abs(camera.fov - k.fov) > 1e-4) { camera.fov = k.fov; camera.updateProjectionMatrix(); }
        // keep the game's own camera (streaming, grass, shadow box) following
        cam.pos.set(k.pos[0], k.pos[1], k.pos[2]);
        const dx = k.look[0] - k.pos[0], dz = k.look[2] - k.pos[2]; cam.yaw = Math.atan2(-dx, -dz);
        camera.updateMatrixWorld(true);
      }
    }
    if (!window.__showGuide) { aimRing.visible = false; }
    if (!window.__noRender) r0(s, c);
  };
  { const og = window.aimGuideUpdate; window.aimGuideUpdate = s => og(window.__showGuide ? s : false); }
  // event log (voice lines and sfx) with the virtual time they happened, used to build the soundtrack
  window.__events = [];
  const ev = (k, d) => window.__events.push(Object.assign({ k, t: +window.__t.toFixed(3) }, d || {}));
  { const sp = window.speak; window.speak = (text, mood, force) => { ev('daisy', { text }); return sp(text, mood, force); };
    const spp = window.speakPaul; window.speakPaul = text => { ev('paul', { text }); return spp(text); };
    const fs0 = window.flightStart; window.flightStart = () => { ev('wings'); return fs0(); };
    for (const k of Object.keys(sfx)) { const o = sfx[k]; sfx[k] = (...a) => { ev('sfx', { name: k }); return o(...a); }; } }
  // catmull-rom through keyframes [[t, x, y, z], ...]
  window.__path = (keys, t) => {
    const n = keys.length; if (t <= keys[0][0]) return keys[0].slice(1); if (t >= keys[n - 1][0]) return keys[n - 1].slice(1);
    let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++;
    const k0 = keys[Math.max(0, i - 1)], k1 = keys[i], k2 = keys[i + 1], k3 = keys[Math.min(n - 1, i + 2)];
    let u = (t - k1[0]) / (k2[0] - k1[0]); u = Math.max(0, Math.min(1, u));
    const out = [];
    for (let a = 1; a <= 3; a++) { const p0 = k0[a], p1 = k1[a], p2 = k2[a], p3 = k3[a];
      out.push(.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u)); }
    return out;
  };
  window.__ff = (n, until) => { const nr = window.__noRender; window.__noRender = true; for (let i = 0; i < n; i++) { if (until && until()) break; __step(1 / 30); } window.__noRender = nr; };
  window.__ease = u => u * u * (3 - 2 * u);
  window.__lerp3 = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];
  const aces = c => {
    const m = (a, b, d) => [0.59719 * a + 0.35458 * b + 0.04823 * d, 0.076 * a + 0.90834 * b + 0.01566 * d, 0.0284 * a + 0.13383 * b + 0.83777 * d];
    let v = m(c[0], c[1], c[2]).map(q => q * renderer.toneMappingExposure / 0.6);
    v = v.map(q => (q * (q + 0.0245786) - 0.000090537) / (q * (0.983729 * q + 0.4329510) + 0.238081));
    return [1.60475 * v[0] - 0.53108 * v[1] - 0.07367 * v[2], -0.10208 * v[0] + 1.10813 * v[1] - 0.00605 * v[2], -0.00327 * v[0] - 0.07276 * v[1] + 1.07602 * v[2]].map(q => Math.min(.999, Math.max(1e-4, q)));
  };
  // Golden-hour grade, applied at runtime only (nothing is committed to the game).
  window.__golden = (o = {}) => {
    const sd = o.sun || [-0.78, 0.20, 0.42]; SUN_DIR.set(sd[0], sd[1], sd[2]).normalize(); skyU.sunDir.value.copy(SUN_DIR);
    sun.color.set(o.sunCol || 0xffb36b); sun.intensity = o.sunI || 3.3;
    hemi.color.set(o.hemiSky || 0xa9b8e8); hemi.groundColor.set(o.hemiGnd || 0x5c5a34); hemi.intensity = o.hemiI || .62;
    skyU.zenith.value.copy(lin(o.zenith || 0x2b4f9e)); skyU.mid.value.copy(lin(o.mid || 0x6f93cf));
    const hz = o.horizon || 0xf3c9a2; skyU.horizon.value.copy(lin(hz)); skyU.ground.value.copy(lin(o.ground || 0xc9a98f)); skyU.sunCol.value.copy(lin(o.skySun || 0xffc27a));
    renderer.toneMappingExposure = o.exp || .66;
    const tg = lin(hz), t = [tg.r, tg.g, tg.b]; let f = t.slice();
    for (let i = 0; i < 40; i++) { const q = aces(f); f = f.map((x, k) => Math.min(8, x * t[k] / q[k])); }
    scene.fog.color.setRGB(f[0], f[1], f[2]); scene.fog.density = o.fog || 0.0016;
    sun.shadow.bias = -0.0005;
  };
  window.__hideHud = on => { let s = document.getElementById('__hh'); if (!s) { s = document.createElement('style'); s.id = '__hh'; document.head.appendChild(s); }
    s.textContent = on ? '#hud, #msg, #bubble, #driveHud, #chaseHud, #stealPrompt, #drinkBtn, #fade, .tracerLbl {display:none !important}' : ''; };
})();
