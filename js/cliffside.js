'use strict';
// Cliffside Links, holes 4 to 9 (#143), and the scenery only they use. Loaded after course.js; data.js keeps holes 1-3 (Gull's Rest, The Leap, Long Shore).
// Every hole is an ordinary COAST_HOLES entry (see data.js for the fields). Extra fields used here:
//   dunes   = [x, z, radius, height] humps added to the ground (duneAt below); they also paint the sandy tone (dunePaint)
//   markers = [x, z, height] tall striped aim poles (cliffBuild): for a blind shot, or a bend whose flag is out of sight
//   drops   = [x, z] fair drop spots after a ball in the sea (dropFromWater in golf.js uses the nearest one; for a carry whose near bank has no way round)
//   sparse  = no lines of trees and a clear corridor from tee to pin (course.js), so a carry can be seen whole
//   cover   = [[x, z], ...] clumps of three windswept cypresses to hide behind in a chase (cliffCover), well off the line of play
//   knoll   = the tee headland (course.js), route = Daisy's land path round water (encounters.js), minWind = least wind in mph (wind.js)
// The ocean is always east (+x) of the coast line, which is the player's LEFT when facing down the hole (yaw: forward is -z, so a view toward +z has +x on the left). A cove is a coast that swings west (-x) across the line of play.
const CLIFF_HOLES = [
  /* 4. Fairway on the cliff edge: the short line hugs the drop, the whole inland side is safe. */
  { name: 'Tern Point', knoll: [0, -8, 55, 9, 1], par: 4, pin: [-6, 338], green: [-7, 336, 13], fw: 17, cover: [[-24, 150], [-26, 318], [26, 176], [-50, 108], [-30, 200], [-32, 262], [-46, 56], [-42, 136]], aim: [6, 170], seed: 51, minWind: 7,
    tag: 'Carry the inlet off the tee, or swing round it to the right.',
    fairway: [[4, 160], [4, 230], [-4, 315]], coast: [[44, -80], [44, 10], [30, 30], [-20, 50], [-40, 76], [-40, 104], [-24, 128], [16, 144], [32, 164], [26, 200], [24, 255], [38, 330], [44, 380], [10, 415], [-50, 435], [-100, 460]],
    stacks: [[66, 120, 5, 2.6], [62, 262, 4, 2]], route: [[-56, 40], [-56, 104], [-44, 150], [-14, 200], [-18, 300]],
    bunkers: [[-24, 190, 7], [-19, 300, 6], [8, 322, 5], [9, 346, 4]], water: [] },
  /* 5. Downhill par 3: tee on a high headland, green nearly at beach level with the surf on the right. */
  { name: 'Shell Beach', carry: 1, sparse: true, drops: [[-34, 120]], par: 3, pin: [-3, 127], green: [-4, 128, 17], fw: 16, cover: [[-26, 26]], aim: [-3, 128], seed: 53, minWind: 6, knoll: [0, -8, 50, 12], seaY: -6, camLift: -.1,
    tag: 'Carry the surf to the beach green. Right is the long way round.',
    fairway: [[0, 8], [1, 21]], coast: [[46, -80], [46, 20], [36, 36], [8, 50], [-30, 70], [-40, 92], [-30, 104], [30, 106], [42, 134], [38, 170], [40, 230]],
    stacks: [[58, 70, 4.5, 2.4], [52, 150, 3.4, 1.8]], route: [[-48, 50], [-50, 100], [-34, 122]],
    bunkers: [[-30, 126, 5], [-27, 147, 5], [4, 159, 5], [22, 152, 4]], water: [] },
  /* 6. Blind tee shot over a ridge of dunes: aim at the striped marker on the crest, the fairway is beyond. */
  { name: 'Heron Dunes', knoll: [0, -10, 105, 6, 1], par: 4, pin: [16, 348], green: [15, 346, 13], fw: 19, cover: [[28, 72], [32, 144], [-16, 178], [-19, 274], [-16, 308], [-18, 100], [-28, 40], [34, 196]], aim: [3, 90], seed: 57, minWind: 6,
    tag: 'Blind drive. Aim at the marker on the dune.',
    fairway: [[0, 30], [6, 150], [14, 250], [16, 320]], coast: [[56, -80], [56, 120], [58, 260], [60, 340], [56, 380], [10, 410], [-60, 425], [-120, 445]],
    dunes: [[2, 88, 16, 6.5], [-20, 88, 15, 5], [25, 88, 15, 5.2], [-42, 92, 14, 4], [40, 90, 14, 4], [-42, 190, 14, 4], [38, 205, 14, 4.5], [-38, 285, 12, 3.5], [44, 300, 12, 4], [-30, 380, 12, 3.5]],
    markers: [[2, 90, 9]], route: [[-30, 60], [-34, 200], [-10, 300]],
    bunkers: [[24, 232, 6], [-12, 262, 6], [-9, 340, 5], [32, 352, 5]], water: [] },
  /* 7. Carry the cove: the green stands on the far headland, the safe way is round the head of the cove, inland. */
  { name: 'Mussel Cove', par: 3, pin: [17, 164], green: [16, 168, 13], fw: 13, aim: [16, 164], seed: 128, minWind: 7, carry: 1, sparse: true, cover: [[-24, 18], [16, -4], [-40, 56], [-52, 112], [-34, 150], [-4, 192], [40, 124], [-16, 36]], knoll: [0, -8, 50, 7],
    tag: 'Carry the cove. Right is the long way round.',
    fairway: [[0, 8], [1, 21]], coast: [[40, -70], [40, 10], [28, 38], [6, 60], [-22, 82], [-34, 108], [-12, 134], [24, 144], [50, 156], [52, 260]],
    stacks: [[-8, 96, 4, 2.2], [-6, 106, 5, 2.6], [-24, 120, 3, 1.6]], route: [[-46, 40], [-52, 90], [-44, 130], [-20, 150]], drops: [[-20, 152]],
    bunkers: [[6, 153, 4.5], [31, 160, 4], [-9, 173, 5]], water: [] },
  /* 8. Green on a headland: the bay bites in on the right, so bend the approach round the corner or carry it. */
  { name: 'Gannet Head', knoll: [0, -10, 105, 6, 1], par: 4, pin: [72, 324], green: [70, 322, 13], fw: 18, cover: [[-30, 70], [-36, 170], [-28, 262], [-8, 300], [-20, 282], [86, 312], [-20, 168], [-28, 112], [-24, 216]], aim: [8, 190], seed: 61, minWind: 8,
    tag: 'The green sits out on the headland. Sea three sides.',
    fairway: [[0, 30], [2, 150], [12, 240], [40, 308]], coast: [[46, -80], [46, 150], [42, 200], [44, 280], [96, 291], [100, 345], [48, 356], [46, 440]],
    stacks: [[80, 240, 5, 2.6], [116, 304, 4, 2.2], [66, 380, 4.5, 2.4]], markers: [[34, 304, 16]], route: [[-6, 120], [10, 230], [36, 306]],
    bunkers: [[-22, 235, 7], [26, 322, 5], [88, 334, 5], [56, 340, 4]], water: [] },
  /* 9. The finisher: a par 5 that bends round a bay to a green on the far headland. Cut across the water if you dare. */
  { name: 'Cormorant Bay', club: 'green', knoll: [0, -10, 105, 6, 1], par: 5, pin: [46, 486], green: [45, 484, 14], fw: 19, cover: [[-50, 92], [-104, 238], [-122, 312], [-62, 118], [-92, 220], [-70, 160], [-11, 472], [-108, 280]], aim: [-52, 190], seed: 65, minWind: 8,
    tag: 'Round the bay, or take it on over the sea.',
    fairway: [[0, 30], [-30, 150], [-75, 270], [-62, 390], [-4, 445], [40, 470]],
    coast: [[46, -80], [48, 130], [34, 200], [-6, 250], [-30, 290], [-34, 340], [-14, 400], [30, 440], [62, 462], [80, 488], [72, 524], [40, 558], [30, 700]],
    stacks: [[10, 320, 6, 3], [38, 360, 4, 2], [-4, 280, 3, 1.6], [100, 520, 5, 2.6]], markers: [[-64, 236, 16]], route: [[-30, 150], [-75, 270], [-62, 390], [-4, 445]],
    bunkers: [[-96, 250, 8], [-98, 330, 7], [-30, 425, 7], [20, 440, 6], [68, 505, 5], [30, 506, 5]], water: [] }];
COAST_HOLES.push(...CLIFF_HOLES);

/* ---------------- Dunes and aim markers ---------------- */
function duneAt(x, z) { // ridges of dunes: smooth humps, the same shape as the tee knoll
  let h = 0; for (const [dx, dz, r, hh] of H.dunes) { const d = Math.hypot(x - dx, z - dz); if (d < r) h += hh * (1 - sstep(0, 1, d / r)); }
  return h;
}
function dunePaint(ctx, s, P, soft) { // sand-coloured crests, so a dune reads as a dune
  const r = rng(H.seed + 9);
  for (const [x, z, rad] of H.dunes) {
    soft(ctx, x, z, rad * 1.05, '203,184,128', .55); soft(ctx, x, z, rad * .6, '226,210,160', .5);
    for (let i = 0; i < rad * 14; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * rad * .9, [px, pz] = P(x + Math.cos(a) * d, z + Math.sin(a) * d); ctx.fillStyle = r() < .6 ? 'rgba(120,128,60,.5)' : 'rgba(236,224,176,.45)'; ctx.fillRect(px, pz, 1.5 + r() * 2, 2 + r() * 3); } // marram tufts and bare sand
  }
}
const markerTex = canvasTex(64, (x, S) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#d8362a' : '#f6f2e8'; x.fillRect(0, i * S / 8, S, S / 8); } });
markerTex.encoding = THREE.sRGBEncoding;
function cliffBuild() { // called by loadHole() once the ground exists: striped aim poles with an orange pennant
  for (const [x, z, h] of H.markers || []) {
    const y = heightAt(x, z), g = new THREE.Group(); g.position.set(x, y, z); holeGroup.add(g); solidCircle(x, z, .12 + h * .015, { y0: y - 2, y1: y + h, name: 'aim pole' });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.06 + h * .01, .1 + h * .015, h, 8), new THREE.MeshStandardMaterial({ map: markerTex, roughness: .6 })); pole.position.y = h / 2; pole.castShadow = true; g.add(pole);
    const pen = new THREE.Mesh(new THREE.PlaneGeometry(h * .2, h * .13), new THREE.MeshStandardMaterial({ color: 0xff7a00, side: THREE.DoubleSide, roughness: .7 })); pen.position.set(h * .1, h - h * .08, 0); g.add(pen);
    const top = new THREE.Mesh(new THREE.SphereGeometry(.12 + h * .012, 10, 8), M(0xfff1a8)); top.position.y = h + .1; g.add(top);
  }
}
/* Clumps for holes 1 to 3 (data.js is not touched): the same idea, in the same place as the new holes' own cover fields. */
const OLD_COVER = { "Gull's Rest": [[-22, 60], [-32, 310], [-31, 254], [-38, 340]], 'Long Shore': [[28, 470], [74, 404], [-18, 242], [-24, 174], [-4, 306], [-34, 64], [86, 446], [42, 482], [-26, 40], [-26, 200], [-14, 270], [-2, 350], [-26, 130]] };
function cliffCover() { // the hole's cover clumps as trees (three leaning cypresses each: trunks to stand behind)
  const out = [], r = rng(H.seed * 17 + 3);
  for (const [cx, cz] of H.cover || OLD_COVER[H.name] || []) for (let k = 0; k < 3; k++) {
    const a = k * 2.1 + r(), d = k ? 2.4 + r() * 1.6 : 0, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (['water', 'ob', 'bunker', 'green'].includes(surfAt(x, z)) || Math.hypot(x - H.pin[0], z - H.pin[1]) < H.green[2] + 5) continue;
    out.push({ x, z, y: heightAt(x, z), tr: .6 + r() * .2, cr: 3.6 + r() * 1.6, h: 8 + r() * 4, cypress: true, tint: r(), cover: [cx, cz] });
  }
  return out;
}
