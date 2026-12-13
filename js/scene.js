'use strict';
// Renderer, camera, sky, lights, procedural textures and the distant hills.

/* ---------------- Renderer & scene ---------------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
/* Graphics quality: Settings > Graphics (Auto / High / Low, saved as ccg-quality). Auto = Low on touch devices, low-memory devices (deviceMemory <= 4)
   or after a slow first few seconds (ccg-autolow, see qualityWatch in main.js). Changing it reloads the page from the title screen, because it sizes the grass, shadows and view distance. */
const QUALITY = (() => { try { const v = localStorage.getItem('ccg-quality'); return v === 'high' || v === 'low' || v === 'lowest' ? v : 'auto'; } catch (e) { return 'auto'; } })();
/* Lowest: everything Low does, plus no shadows at all, a much shorter view, and far fewer trees, grass and decorations drawn (the trees still collide). Chosen by hand, or by Auto after a second slow start (ccg-autolow = '2').
   Low and Lowest also draw at most 30 frames a second (FPSCAP in main.js); the physics step stays fixed whatever the frame rate. */
const AUTOLOW = (() => { try { return localStorage.getItem('ccg-autolow') || ''; } catch (e) { return ''; } })();
const LOWEST = QUALITY === 'lowest' || (QUALITY === 'auto' && AUTOLOW === '2');
const LOWQ = LOWEST || QUALITY === 'low' || (QUALITY === 'auto' && (matchMedia('(pointer: coarse)').matches || (navigator.deviceMemory && navigator.deviceMemory <= 4) || AUTOLOW === '1'));
renderer.setPixelRatio(LOWQ ? 1 : Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.64;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap; // soft on phones too (the tight cart box keeps it cheap)
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xbcd3e8, LOWEST ? 0.0024 : LOWQ ? 0.0013 : 0.0009);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.2, LOWEST ? 1600 : LOWQ ? 3500 : 6000);
camera.rotation.order = 'YXZ';
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// California sky: a custom gradient dome (deep blue zenith, pale coastal haze at the horizon, sun glow, soft high clouds).
// Sky.js was dropped: its shader already gamma-lifts its output (pow 1/2.4), and ACES + sRGB encoding then lift and desaturate it again, so it always came out pale grey-white.
const SUN_DIR = new V3(-0.5, 0.56, -0.7).normalize(); // sun behind the golfer: blue sky down the hole, shadows falling forward
const lin = h => new THREE.Color(h).convertSRGBToLinear();
const SKY_HORIZON = 0xd2e1ec; // display colour of the haze band; fog is solved to match it
const skyU = {
  zenith: { value: lin(0x1a56c0) }, mid: { value: lin(0x4a8fdc) }, horizon: { value: lin(SKY_HORIZON) }, ground: { value: lin(0xa9bfcd) },
  sunDir: { value: SUN_DIR.clone() }, sunCol: { value: lin(0xffe2a8) }, clouds: { value: null }, time: { value: 0 },
};
const cloudTex = (() => { // soft cumulus puffs in loose clusters, tileable; density in the red channel
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  const r = rng(21);
  const puff = (px, py, rad, a) => { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rad); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(.55, `rgba(255,255,255,${a * .45})`); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(px + ox - rad, py + oy - rad, rad * 2, rad * 2); } };
  for (let k = 0; k < 7; k++) { const cx = r() * S, cy = r() * S, w = 50 + r() * 60; for (let i = 0; i < 16; i++) puff(cx + (r() - .5) * w * 2.4, cy + (r() - .5) * w * .7, 16 + r() * 30, .55 + r() * .35); }
  for (let k = 0; k < 10; k++) puff(r() * S, r() * S, 14 + r() * 16, .35);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
})();
skyU.clouds.value = cloudTex;
const skyMat = new THREE.ShaderMaterial({
  uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
  vertexShader: 'varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }',
  fragmentShader: `uniform vec3 zenith, mid, horizon, ground, sunDir, sunCol; uniform sampler2D clouds; uniform float time; varying vec3 vDir;
  void main(){
    vec3 d = normalize(vDir); float e = d.y;
    float up = clamp(e, 0., 1.);
    vec3 col = mix(horizon, mid, smoothstep(0., .28, up));
    col = mix(col, zenith, smoothstep(.12, .85, up));
    col = mix(col, ground, smoothstep(0., -.25, e));
    float sd = max(dot(d, sunDir), 0.);
    col += sunCol * (pow(sd, 8.) * .12 + pow(sd, 64.) * .26) * (1. - up * .5);
    col = mix(col, horizon * 1.04, pow(1. - up, 9.) * .55);
    if (e > .02) {
      vec2 uv = d.xz / (e + .12) * .55 + vec2(time * .0035, time * .0012);
      float dn = texture2D(clouds, uv).r, dl = texture2D(clouds, uv + sunDir.xz * .03).r;
      float cov = smoothstep(.42, .8, dn) * smoothstep(.02, .22, e);
      float lit = clamp(.62 + (dn - dl) * 1.9, .35, 1.);
      vec3 cc = mix(vec3(.62, .70, .82), vec3(1., .98, .94), lit);
      col = mix(col, cc, cov * .92);
    }
    float disc = smoothstep(.99985, .99993, dot(d, sunDir));
    col = mix(col, vec3(1., .96, .86) * 6., disc);
    gl_FragColor = vec4(col, 1.);
    #include <encodings_fragment>
  }`,
});
const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), skyMat);
skyDome.scale.setScalar(2500); skyDome.renderOrder = -10; skyDome.frustumCulled = false; scene.add(skyDome);
{ // bake the same sky into the environment map so reflections (cart, water, ocean) match
  const pm = new THREE.PMREMGenerator(renderer); const envScene = new THREE.Scene(); const em = new THREE.Mesh(skyDome.geometry, skyMat); em.scale.setScalar(2500); envScene.add(em);
  scene.environment = pm.fromScene(envScene, 0, 0.1, 5000).texture; pm.dispose();
}
// Fog is mixed in after tone mapping and sRGB encoding (three r128 puts fog_fragment last), so its colour is a plain display colour: exactly the sky's horizon haze.
// (It used to be solved so that it "came out" right after ACES, which gave components above 1 that clamp to a glowing cyan band at the horizon.)
scene.fog.color.set(SKY_HORIZON);

const hemi = new THREE.HemisphereLight(0x8fbaf5, 0x4f6a2e, 0.66); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe0ae, 2.8);
sun.castShadow = true; sun.shadow.mapSize.set(LOWQ ? 1536 : 3072, LOWQ ? 1536 : 3072);
const SHADOW_HALF = 52; // half the width of the shadow box in yards (it was 65): fixed, so nothing pops; with a bigger map (below) a shadow texel is about 2x smaller than before, which is what makes the cart's shadow edge clean
{ const sc = sun.shadow.camera; sc.left = -SHADOW_HALF; sc.right = SHADOW_HALF; sc.top = SHADOW_HALF; sc.bottom = -SHADOW_HALF; sc.near = 1; sc.far = 600; }
sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.04;
scene.add(sun, sun.target);
if (LOWEST) { renderer.shadowMap.enabled = false; sun.castShadow = false; sun.shadow.mapSize.set(1, 1); } // Lowest: no shadow map at all

const M = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, metalness: 0 }, o));
const shadowy = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };

/* ---------------- Procedural textures ---------------- */
function canvasTex(size, draw, repeat = true) {
  const c = document.createElement('canvas'); c.width = c.height = size; draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c); if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
const grassDetailTex = canvasTex(256, (x, S) => {
  x.fillStyle = '#7a7a7a'; x.fillRect(0, 0, S, S); const r = rng(5);
  for (let i = 0; i < 12000; i++) {
    const v = 70 + r() * 120 | 0; x.strokeStyle = `rgba(${v},${v},${v},.5)`; x.lineWidth = .5 + r() * .9;
    const px = r() * S, py = r() * S, a = r() * Math.PI * 2, l = 1.5 + r() * 4;
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l); x.stroke(); }
  }
});
const grassMacroTex = canvasTex(256, (x, S) => { // broad blotches of light and dark, wrapped so it tiles; the ground shader reads it at two scales
  x.fillStyle = '#808080'; x.fillRect(0, 0, S, S); const r = rng(41);
  for (let i = 0; i < 520; i++) {
    const px = r() * S, py = r() * S, rad = 6 + r() * r() * 46, v = r() < .5 ? 40 + r() * 50 : 170 + r() * 60, a = .08 + r() * .22;
    for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S], [S, S], [-S, -S], [S, -S], [-S, S]]) { const g = x.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rad); g.addColorStop(0, `rgba(${v},${v},${v},${a})`); g.addColorStop(1, `rgba(${v},${v},${v},0)`); x.fillStyle = g; x.fillRect(px + ox - rad, py + oy - rad, rad * 2, rad * 2); }
  }
});
const rippleTex = (() => { // normal map from summed sine waves
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'); const img = x.createImageData(S, S);
  const r = rng(17); const waves = Array.from({ length: 9 }, () => ({ kx: Math.round((r() - .5) * 16), ky: Math.round((r() - .5) * 16), p: r() * 6.28, a: .3 + r() }));
  const h = (i, j) => waves.reduce((s, w) => s + w.a * Math.sin((w.kx * i + w.ky * j) / S * Math.PI * 2 + w.p), 0);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const dx = h(i + 1, j) - h(i - 1, j), dy = h(i, j + 1) - h(i, j - 1); const n = new V3(-dx * 2, -dy * 2, 1).normalize(); const k = (j * S + i) * 4;
    img.data[k] = (n.x * .5 + .5) * 255; img.data[k + 1] = (n.y * .5 + .5) * 255; img.data[k + 2] = (n.z * .5 + .5) * 255; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
})();
const leafTex = canvasTex(512, (x, S) => { // a leafy spray: twigs radiating from the centre, each carrying many small leaves
  const r = rng(23);
  // a dense, irregular core so the spray stays solid when it is small and far away
  for (let k = 0; k < 40; k++) { const a = r() * 6.28, d = r() * S * .16; x.fillStyle = `rgb(${38 + r() * 20 | 0},${70 + r() * 25 | 0},${22 + r() * 12 | 0})`; x.beginPath(); x.arc(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, S * (.07 + r() * .07), 0, 7); x.fill(); }
  for (let tw = 0; tw < 22; tw++) {
    const a0 = tw / 22 * Math.PI * 2 + r() * .3, len = S * (.28 + r() * .17);
    x.strokeStyle = 'rgba(70,55,35,.9)'; x.lineWidth = 2; x.beginPath(); x.moveTo(S / 2, S / 2);
    const ex = S / 2 + Math.cos(a0) * len, ey = S / 2 + Math.sin(a0) * len; x.quadraticCurveTo(S / 2 + Math.cos(a0 + .3) * len * .5, S / 2 + Math.sin(a0 + .3) * len * .5, ex, ey); x.stroke();
    for (let k = 0; k < 55; k++) {
      const t = Math.sqrt(r()), px = S / 2 + (ex - S / 2) * t + (r() - .5) * 30, py = S / 2 + (ey - S / 2) * t + (r() - .5) * 30;
      const L = 12 + r() * 12, Wd = L * (.42 + r() * .15), ang = a0 + (r() - .5) * 2.2;
      const g = 95 + r() * 70 | 0, yel = r() * 30 | 0;
      x.save(); x.translate(px, py); x.rotate(ang);
      const grd = x.createLinearGradient(-L, 0, L, 0); grd.addColorStop(0, `rgb(${g * .42 + yel | 0},${g * .8 | 0},${g * .28 | 0})`); grd.addColorStop(1, `rgb(${g * .52 + yel | 0},${g},${g * .36 | 0})`);
      x.fillStyle = grd; x.beginPath(); x.moveTo(-L, 0); x.quadraticCurveTo(0, -Wd, L, 0); x.quadraticCurveTo(0, Wd, -L, 0); x.fill();
      x.strokeStyle = 'rgba(30,45,15,.45)'; x.lineWidth = .8; x.beginPath(); x.moveTo(-L, 0); x.lineTo(L * .9, 0); x.stroke();
      x.restore();
    }
  }
}, false);
const barkTex = canvasTex(128, (x, S) => {
  x.fillStyle = '#5b4a3a'; x.fillRect(0, 0, S, S); const r = rng(31);
  for (let i = 0; i < 400; i++) { const v = 40 + r() * 60 | 0; x.fillStyle = `rgba(${v},${v * .85 | 0},${v * .7 | 0},.6)`; x.fillRect(r() * S, r() * S, 1 + r() * 3, 8 + r() * 30); }
});
const hairTex = canvasTex(128, (x, S) => {
  x.fillStyle = '#c9a368'; x.fillRect(0, 0, S, S); const r = rng(41);
  for (let i = 0; i < 900; i++) { const v = r(); x.strokeStyle = v < .5 ? 'rgba(120,85,40,.35)' : 'rgba(250,225,170,.35)'; x.lineWidth = .7; const px = r() * S; x.beginPath(); x.moveTo(px, 0); x.lineTo(px + (r() - .5) * 6, S); x.stroke(); }
});

// Distant wooded hills, softened by the fog
const farMat = M(0x4d6b2b, { roughness: 1 });
const hillMeshes = [];
{
  const r = rng(99);
  for (let i = 0; i < 22; i++) {
    const a = r() * Math.PI * 2, dist = 700 + r() * 500;
    const hill = new THREE.Mesh(new THREE.SphereGeometry(110 + r() * 120, 48, 24), M(r() < .5 ? 0x2c4a22 : 0x34532a, { roughness: 1 }));
    hill.scale.y = .25 + r() * .25; hill.position.set(Math.cos(a) * dist + 60, -15, Math.sin(a) * dist + 250); scene.add(hill); hillMeshes.push(hill);
  }
}
