'use strict';
// Ocean surface. One big flat plane with a small water shader: two scrolling normal maps (waternormals.jpg), the game's own sky reflected with a Fresnel mix, a sun glint,
// colour that goes from shallow turquoise to deep blue by water depth, and a foam band that laps in and out along the shore. The depth comes from a small texture baked
// from the terrain around the coast (oceanBake, called from loadHole), so it follows the real shoreline of every hole, cliffs and beaches alike.
// There is no reflection render pass: the sky is reflected analytically, so High and Low cost about the same. Low (LOWQ) just takes one normal sample, no foam noise
// and a softer glint. The ripples fade with distance and, from the air, with altitude (flight.js calls oceanRipple), which keeps the water calm instead of sparkling.
const oceanU = {
  uTime: { value: 0 }, uRip: { value: 1 }, uMap: { value: null }, uDepth: { value: null }, uRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uDepthOn: { value: 0 },
  uSea: { value: -1e5 }, uHaze: { value: new THREE.Color(SKY_HORIZON) }, uHazeDens: { value: .0005 }, uShallow: { value: lin(0x3cd0bc) }, uMid: { value: lin(0x1796ae) }, uDeep: { value: lin(0x0d5a8c) },
  zenith: skyU.zenith, mid: skyU.mid, horizon: skyU.horizon, ground: skyU.ground, sunDir: skyU.sunDir, sunCol: skyU.sunCol,
};
{ // the normal map: the procedural ripples at first, the real one once it has decoded
  oceanU.uMap.value = rippleTex; const img = new Image();
  img.onload = () => { const t = new THREE.Texture(img); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = LOWQ ? 2 : renderer.capabilities.getMaxAnisotropy(); t.needsUpdate = true; oceanU.uMap.value = t; };
  img.src = OCEAN_NORMALS_URI;
}
const oceanMat = new THREE.ShaderMaterial({
  // oceanU's uniform objects are shared, not cloned, so updating them updates the material
  uniforms: oceanU,
  // not the scene fog: the scene's fog colour is solved to come out right after ACES tone mapping and so is over-bright when mixed into an untone-mapped output; the water mixes into the sky's own horizon colour below
  fog: false,
  transparent: true,
  // the sky it reflects is authored in display colours (skyMat is toneMapped:false too), so the water is not tone-mapped either
  toneMapped: false,
  defines: { OCEAN_HIGH: LOWQ ? 0 : 1 },
  vertexShader: `varying vec3 vWP;
  void main(){ vec4 wp = modelMatrix * vec4(position, 1.); vWP = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
  }`,
  fragmentShader: `uniform float uTime, uRip, uDepthOn, uHazeDens; uniform vec3 uHaze; uniform sampler2D uMap, uDepth; uniform vec4 uRect; uniform vec3 uShallow, uMid, uDeep, zenith, mid, horizon, ground, sunDir, sunCol; varying vec3 vWP;
  vec3 skyCol(vec3 d){ float up = clamp(d.y, 0., 1.); vec3 c = mix(horizon, mid, smoothstep(0., .28, up)); c = mix(c, zenith, smoothstep(.12, .85, up));
    float sd = max(dot(d, sunDir), 0.); c += sunCol * (pow(sd, 8.) * .12 + pow(sd, 64.) * .26) * (1. - up * .5); return mix(c, horizon * 1.04, pow(1. - up, 9.) * .55); }
  void main(){
    vec3 V = cameraPosition - vWP; float dist = length(V); V /= dist; vec2 p = vWP.xz;
    vec2 uv = (p - uRect.xy) * uRect.zw; float dep = 24.;
    vec2 dd = vec2(0., 12.); bool inside = uv.x >= 0. && uv.x <= 1. && uv.y >= 0. && uv.y <= 1.; // outside the baked patch: open water, no shore
    if (uDepthOn > .5 && inside) { vec2 t = texture2D(uDepth, uv).ra; dep = t.x * 24.; dd = vec2(t.y * 12., 0.); }
    vec2 s = texture2D(uMap, p / 21. + vec2(uTime * .011, uTime * .007)).xy * 2. - 1.;
    #if OCEAN_HIGH
    s += (texture2D(uMap, p / 6.7 - vec2(uTime * .016, -uTime * .010)).xy * 2. - 1.) * .6;
    #endif
    float calm = mix(1., .3, smoothstep(120., 1100., dist)); // far water is calmer: no shimmer on the horizon
    vec2 sw = texture2D(uMap, p / 83. + vec2(uTime * .004, -uTime * .003)).xy * 2. - 1.; // a long slow swell: gives the open sea its broad light and dark patches even from high up, where the ripples have faded
    vec3 N = normalize(vec3(s.x * .26 * uRip * calm + sw.x * .06, 1., s.y * .26 * uRip * calm + sw.y * .06));
    float ndv = max(dot(N, V), 0.); float fres = .02 + .98 * pow(1. - ndv, 5.);
    vec3 R = reflect(-V, N); R.y = abs(R.y) * .92 + .04;
    vec3 refl = skyCol(normalize(R));
    float dk = smoothstep(.15, 2.2, dep);
    vec3 body = mix(mix(uShallow, uMid, smoothstep(0., 1.1, dep)), uDeep, smoothstep(.9, 2.3, dep)) * (.7 + .5 * max(sunDir.y, 0.));
    body += uMid * .3 * (1. - dk * .6) * pow(max(dot(N, sunDir), 0.), 2.); // sunlit shallows glow a little
    vec3 col = mix(body, refl, clamp(fres, 0., 1.));
    float glint = pow(max(dot(R, sunDir), 0.), ${LOWQ ? '180.' : '700.'}); col += sunCol * glint * ${LOWQ ? '2.5' : '4.'};
    // foam: laps in and out along the shore (waterline = zero depth), broken up by the ripple map
    float sd = inside ? dd.x : 12.; // metres from the waterline
    float lap = .5 + .5 * sin(uTime * .85 + p.y * .045 + p.x * .02), w = .35 + 1.05 * lap, a = mix(.6, .97, dk) * smoothstep(0., .4, dep);
    if (uDepthOn > .5 && (dep < 2.5 || sd < 5.)) {
      #if OCEAN_HIGH
      float nz = texture2D(uMap, p / 3.3 + vec2(uTime * .03, 0.)).x * .6 + texture2D(uMap, p / 1.7 - vec2(0., uTime * .02)).y * .4;
      #else
      float nz = texture2D(uMap, p / 3.3 + vec2(uTime * .03, 0.)).x;
      #endif
      float w2 = .5 + 1.7 * lap, band = max(1. - smoothstep(w * .35, w, dep), 1. - smoothstep(w2 * .3, w2, sd)), trail = max((1. - smoothstep(w * 1.2, w * 2.4, dep)) * smoothstep(w * .9, w * 1.5, dep), (1. - smoothstep(w2 * 1.2, w2 * 2.4, sd)) * smoothstep(w2 * .9, w2 * 1.5, sd)) * .55;
      float foam = clamp((band + trail) * (.35 + 1.3 * nz), 0., 1.) * (1. - smoothstep(3., 6., sd)); // foam only within a few metres of the waterline, never out over the open sea
      col = mix(col, vec3(.96, .98, .97), foam * .92); a = max(a, foam * .9);
    }
    gl_FragColor = vec4(col, uDepthOn > .5 ? a : .96);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
    float haze = 1. - exp(-pow(dist * uHazeDens * 1.4, 2.)); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, haze); // far water melts into the sky's horizon colour, so the sea has no bright band at the horizon
  }`,
});
function oceanRipple(f) { oceanU.uRip.value = f; } // 1 = full ripples; flight.js lowers it with altitude
function oceanBake() { // a coarse water-depth texture around the coast of the current hole (depth in the red channel, 0 to 24 m), so the shader can find the waterline
  oceanU.uHazeDens.value = scene.fog.density;
  oceanU.uSea.value = H.coastal ? H.seaY : -1e5; // the terrain shader (world.js) darkens the wet sand just above this level
  if (!H.coastal) { oceanU.uDepthOn.value = 0; return; }
  const c0 = H.coast[0][1] - 150, c1 = H.coast[H.coast.length - 1][1] + 150, cell = 2; let xa = 1e9, xb = -1e9;
  for (let z = c0; z <= c1; z += 20) { const x = coastX(z); xa = Math.min(xa, x); xb = Math.max(xb, x); }
  const x0 = Math.floor((xa - (H.cs < 0 ? 150 : 60)) / cell) * cell, x1 = Math.ceil((xb + (H.cs < 0 ? 60 : 150)) / cell) * cell, w = Math.round((x1 - x0) / cell), h = Math.round((c1 - c0) / cell), data = new Uint8Array(w * h * 2), dist = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const d = clamp((H.seaY - heightAt(x0 + (i + .5) * cell, c0 + (j + .5) * cell)) / 24, 0, 1); data[(j * w + i) * 2] = Math.round(d * 255); dist[j * w + i] = d > .001 ? 1e3 : 0; }
  // distance (in metres) from the waterline for every water texel, by a two-pass chamfer sweep: the foam band follows steep cliffs too, where the depth changes too fast to use
  const D1 = cell, D2 = cell * 1.414, at = (i, j) => (i < 0 || j < 0 || i >= w || j >= h) ? 1e3 : dist[j * w + i];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; dist[k] = Math.min(dist[k], at(i - 1, j) + D1, at(i, j - 1) + D1, at(i - 1, j - 1) + D2, at(i + 1, j - 1) + D2); }
  for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const k = j * w + i; dist[k] = Math.min(dist[k], at(i + 1, j) + D1, at(i, j + 1) + D1, at(i + 1, j + 1) + D2, at(i - 1, j + 1) + D2); }
  for (let k = 0; k < w * h; k++) data[k * 2 + 1] = Math.round(clamp(dist[k] / 12, 0, 1) * 255);
  const t = new THREE.DataTexture(data, w, h, THREE.LuminanceAlphaFormat, THREE.UnsignedByteType); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true;
  if (oceanU.uDepth.value) oceanU.uDepth.value.dispose(); oceanU.uDepth.value = t; oceanU.uRect.value.set(x0, c0, 1 / (w * cell), 1 / (h * cell)); oceanU.uDepthOn.value = 1;
}
