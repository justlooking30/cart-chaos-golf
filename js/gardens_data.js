'use strict';
// Sunny Hilltop Putting Gardens v2 (#148): the 18 putt-putt holes, the three sisters and their lines. Data only; the physics, the building and the characters are in gardens.js.
// Every hole is a carpeted playing area (poly: a closed outline, tee at 0,0, the hole runs toward +z) with low rails round it, a few extra walls, and obstacles (obs):
//   post {x,z,r,s}                 a round bumper (s: pot, barrel, mushroom)
//   tunnel {x,z0,z1,w,ow}          a grassy hill with a tunnel (w = the tunnel's width, ow = the hill's half-width); the walls are in `walls`
//   mill {x,z,d,open,hub,len,w,om} a windmill: a building the ball rolls through, with turning sails in front that block the opening as a sail comes down
//   draw {x,z,d,open}              a castle gate with a drawbridge that goes up and down
//   pend {px,pz,len,a0,a1,om}      a swinging gate (pivot at the rail)
//   spin {x,z,len,om,n}            a pinwheel (n arms) that turns
//   slide {x0,x1,z,r,per,ph}       a bumper that slides across the lane
//   lava {c:[x,z,r]} | {r:[x0,z0,x1,z1]}   painted lava: a ball in it goes back to the tee (+1 stroke)
//   cone {x,z,r,h}                 a little cartoon volcano (also a bumper)
//   sun {x,z}                      a big smiling sun face wall (the ball rolls through its mouth)
//   gnome {x,z}                    scenery
// sis: optional [[right, forward] x3] where the sisters stand, in the camera's frame at the tee (right is the screen's right: world -x when facing +z; default: 2.5 yd out from the lane's centre line, 6 to 8 yd up it)
// Extras that volcano.js reads: bumps (mounds), bridge + water (a stream), ramps (raised platforms) and bank (a banked curve) are read by gardens.js.
const gdRibbon = (pts, hw) => { // the outline of a lane of half-width hw round a centre line (mitred corners)
  const L = [], R = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[Math.min(pts.length - 1, i + 1)];
    let d1 = [b[0] - a[0], b[1] - a[1]], d2 = [c[0] - b[0], c[1] - b[1]]; const l1 = Math.hypot(...d1) || 1, l2 = Math.hypot(...d2) || 1; d1 = [d1[0] / l1, d1[1] / l1]; d2 = [d2[0] / l2, d2[1] / l2];
    const n1 = [-d1[1], d1[0]], n2 = [-d2[1], d2[0]]; let nx = n1[0] + n2[0], nz = n1[1] + n2[1]; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    const k = hw / Math.max(.5, nx * n1[0] + nz * n1[1]); L.push([b[0] + nx * k, b[1] + nz * k]); R.push([b[0] - nx * k, b[1] - nz * k]);
  }
  return L.concat(R.reverse());
};
const gdArc = (cx, cz, R, a0, a1, n) => { const o = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; o.push([cx + R * Math.cos(a), cz + R * Math.sin(a)]); } return o; };
const gdRect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const gdStream = (z, x0 = -18, x1 = 18) => { const o = []; for (let x = x0; x <= x1; x += 6) o.push([x, z, 3.6]); return o; };
const GD_W = 1.9; // half the width of a lane
const GD_OUT = [[2.3, 6.6], [2.5, 8.0], [2.35, 9.3]]; // the lane bends toward +x (the left of the screen at the tee): the sisters all stand on the other side, the outside of the bend (x < 0; positive here is the screen's right in the camera's frame)
const GD_BEND = gdArc(7, 6, 7, 180, 90, 6);
const GD_HOLES = [
  { name: 'Flowerpot Slalom', par: 2, tag: 'Thread the needle between the big flowerpots.', pin: [0, 16], green: [0, 16, 2.4], fw: 3, fairway: [[0, 6], [0, 12]], seed: 701,
    poly: gdRect(-GD_W, -2.5, GD_W, 19), obs: [{ k: 'post', x: -.77, z: 9.5, r: .5, s: 'pot' }, { k: 'post', x: .77, z: 13, r: .5, s: 'pot' }] },
  { name: 'Daisy Swell', par: 2, tag: 'A grassy swell rolls through the middle.', pin: [0, 19], green: [0, 19, 2.4], fw: 3, fairway: [[0, 8], [0, 14]], seed: 702, bumps: [[0, 10, 4.2, .62]],
    poly: gdRect(-GD_W, -2.5, GD_W, 22), obs: [{ k: 'post', x: 0, z: 15.4, r: .55, s: 'mushroom' }] },
  { name: 'Little Bridge', par: 2, tag: 'Cross the stream on the little wooden bridge.', pin: [0, 21], green: [0, 21, 2.4], fw: 3, fairway: [[0, 8], [0, 16]], seed: 703, water: gdStream(12), bridge: { z0: 6.5, z1: 17.5, x: 0, w: 4.1 },
    poly: gdRect(-GD_W, -2.5, GD_W, 24), obs: [{ k: 'post', x: 0, z: 19.2, r: .55, s: 'barrel' }] },
  { name: 'Corner Bank', par: 2, tag: 'Bank it off the corner. Aim for the wall!', pin: [11, 11.9], green: [11, 11.9, 2.4], fw: 3, fairway: [[0, 8], [4, 11.9], [9, 11.9]], seed: 704,
    poly: [[-GD_W, -2.5], [GD_W, -2.5], [GD_W, 10], [13, 10], [13, 13.8], [-GD_W, 13.8]], walls: [[[-GD_W, 10], [GD_W, 13.8]]], obs: [{ k: 'gnome', x: -1.0, z: 13.2 }], sis: GD_OUT },
  { name: 'Mushroom Tunnel', par: 3, tag: 'Through the little hill, then round the mushroom.', pin: [0, 23], green: [0, 23, 2.4], fw: 3, fairway: [[0, 7], [0, 18]], seed: 705,
    poly: gdRect(-GD_W, -2.5, GD_W, 26),
    walls: [[[-GD_W, 9], [-.95, 9], [-.95, 16], [-GD_W, 16]], [[GD_W, 9], [.95, 9], [.95, 16], [GD_W, 16]]], obs: [{ k: 'tunnel', x: 0, z0: 9, z1: 16, w: 1.9, ow: 3.1 }, { k: 'post', x: 0, z: 19.5, r: .55, s: 'mushroom' }] },
  { name: 'Windmill Green', par: 2, tag: 'Time it. The sails block the way.', pin: [0, 25], green: [0, 25, 2.4], fw: 3, fairway: [[0, 8], [0, 19]], seed: 706,
    poly: gdRect(-GD_W, -2.5, GD_W, 28), obs: [{ k: 'mill', x: 0, z: 13, d: 2.6, open: .65, hub: 3.3, len: 3.45, w: 1.3, om: .95 }] },
  { name: 'Ramp to the Terrace', par: 3, tag: 'Roll up the ramp to the cup on top.', pin: [0, 33], green: [0, 33, 2.4], fw: 3, fairway: [[0, 9], [0, 22]], seed: 707, ramps: [{ z0: 14, z1: 24, h: 1.05, x0: -9, x1: 9 }],
    poly: gdRect(-GD_W, -2.5, GD_W, 36), obs: [] },
  { name: 'Swinging Gate', par: 2, tag: 'The gate swings. Wait for a gap.', pin: [0, 22], green: [0, 22, 2.4], fw: 3, fairway: [[0, 8], [0, 16]], seed: 708,
    poly: gdRect(-GD_W, -2.5, GD_W, 25), obs: [{ k: 'pend', px: -GD_W, pz: 12, len: 3.7, a0: 0, a1: Math.PI / 2, om: 2.0 }] },
  { name: 'Hot Spot', par: 3, tag: 'The lava is only painted, but go round it.', pin: [0, 27], green: [0, 27, 2.4], fw: 3, fairway: [[0, 6], [-3.2, 14], [0, 22]], seed: 709,
    poly: [[-GD_W, -2.5], [GD_W, -2.5], [GD_W, 6], [4.4, 9], [4.4, 19], [GD_W, 22], [GD_W, 30], [-GD_W, 30], [-GD_W, 22], [-4.4, 19], [-4.4, 9], [-GD_W, 6]], obs: [{ k: 'lava', c: [0, 14, 2.7] }], sis: [[-2.45, 4.4], [-2.65, 5.3], [-2.45, 6.1]] },
  { name: 'Castle Gate', par: 3, tag: 'Cross when the drawbridge is down.', pin: [0, 33], green: [0, 33, 2.4], fw: 3, fairway: [[0, 9], [0, 20]], seed: 710,
    poly: gdRect(-GD_W, -2.5, GD_W, 36), obs: [{ k: 'draw', x: 0, z: 15, d: 1.2, open: .8 }] },
  { name: 'Two Tunnels', par: 3, tag: 'Pick a tunnel. Left or right?', pin: [0, 31], green: [0, 31, 2.4], fw: 3, fairway: [[0, 5], [-2.9, 14], [-2.9, 24], [0, 28]], seed: 711,
    poly: [[-GD_W, -2.5], [GD_W, -2.5], [GD_W, 6], [4.8, 8.5], [4.8, 23.5], [GD_W, 26], [GD_W, 34], [-GD_W, 34], [-GD_W, 26], [-4.8, 23.5], [-4.8, 8.5], [-GD_W, 6]],
    walls: [[[-1, 10], [0, 8.2], [1, 10], [1, 22], [-1, 22], [-1, 10]], [[-4.8, 13], [-3.85, 13], [-3.85, 19], [-4.8, 19]], [[-1, 13], [-1.95, 13], [-1.95, 19], [-1, 19]], [[4.8, 13], [3.85, 13], [3.85, 19], [4.8, 19]], [[1, 13], [1.95, 13], [1.95, 19], [1, 19]]],
    obs: [{ k: 'tunnel', x: -2.9, z0: 13, z1: 19, w: 1.9, ow: 2.05 }, { k: 'tunnel', x: 2.9, z0: 13, z1: 19, w: 1.9, ow: 2.05 }], sis: [[-2.45, 4.4], [-2.65, 5.3], [-2.45, 6.1]] },
  { name: 'Sunshine Smile', par: 2, tag: 'Roll through the sun\'s big smile.', pin: [0, 25], green: [0, 25, 2.4], fw: 3, fairway: [[0, 8], [-.75, 16]], seed: 712,
    poly: gdRect(-GD_W, -2.5, GD_W, 28), walls: [[[-GD_W, 13], [-1.6, 13], [-1.6, 13.9], [-GD_W, 13.9], [-GD_W, 13]], [[.1, 13], [GD_W, 13], [GD_W, 13.9], [.1, 13.9], [.1, 13]]], obs: [{ k: 'sun', x: -.75, z: 13.5 }] },
  { name: 'Roller Bank', par: 4, tag: 'Lean into the banked curve.', pin: [15, 13], green: [15, 13, 2.4], fw: 3, fairway: [[0, 6], [2.5, 11], [8, 13]], seed: 713, bank: { cx: 7, cz: 6, Rc: 7, hw: GD_W, a0: 90, a1: 180, amt: .16 },
    poly: gdRibbon([[0, -2.5], ...GD_BEND, [17, 13]], GD_W), obs: [], sis: GD_OUT },
  { name: 'Bumper Buddies', par: 3, tag: 'Two bumpers slide across the lane.', pin: [0, 31], green: [0, 31, 2.4], fw: 3, fairway: [[0, 8], [0, 18]], seed: 714,
    poly: gdRect(-GD_W, -2.5, GD_W, 34), obs: [{ k: 'slide', x0: -1.15, x1: 1.15, z: 12, r: .55, per: 3.6, ph: 0 }, { k: 'slide', x0: 1.15, x1: -1.15, z: 20, r: .55, per: 3.2, ph: 0 }, { k: 'post', x: -.85, z: 26.5, r: .5, s: 'barrel' }, { k: 'post', x: .85, z: 26.5, r: .5, s: 'barrel' }] },
  { name: 'Wedge Rails', par: 3, tag: 'Angled rails. Bounce your way up.', pin: [0, 31], green: [0, 31, 2.4], fw: 3, fairway: [[0, 8], [0, 18]], seed: 715,
    poly: gdRect(-GD_W, -2.5, GD_W, 34), walls: [[[-GD_W, 9], [.3, 12]], [[GD_W, 18], [-.3, 21]]], obs: [] },
  { name: 'Garden Pinwheel', par: 3, tag: 'Slip past the spinning pinwheel.', pin: [0, 28], green: [0, 28, 2.4], fw: 3, fairway: [[0, 8], [0, 22]], seed: 716,
    poly: gdRect(-GD_W, -2.5, GD_W, 31), obs: [{ k: 'spin', x: -.2, z: 16.5, len: 1.25, om: 1.3, n: 3 }] },
  { name: 'Mini Volcano', par: 3, tag: 'Painted lava! Stay on the stone path.', pin: [0, 30], green: [0, 30, 2.4], fw: 3, fairway: [[0, 8], [0, 17]], seed: 717,
    poly: gdRect(-GD_W, -2.5, GD_W, 33), obs: [{ k: 'lava', r: [-GD_W, 11.2, -.7, 13.8] }, { k: 'lava', r: [.7, 11.2, GD_W, 13.8] }, { k: 'cone', x: 0, z: 22.5, r: .85, h: 2.1 }] },
  { name: 'Summit Switchback', par: 4, tag: 'Two banks, then up to the summit.', pin: [11.9, 38], green: [11.9, 38, 2.4], fw: 3, fairway: [[0, 8], [4, 11.9], [11.9, 16], [11.9, 26]], seed: 718, ramps: [{ z0: 25, z1: 33, h: 1.15, x0: 9, x1: 15 }],
    poly: [[-GD_W, -2.5], [GD_W, -2.5], [GD_W, 10], [13.8, 10], [13.8, 41], [10, 41], [10, 13.8], [-GD_W, 13.8]], walls: [[[-GD_W, 10], [GD_W, 13.8]], [[10, 10], [13.8, 13.8]]], obs: [{ k: 'gnome', x: -1.0, z: 13.2 }], sis: GD_OUT },
];
const GD_RAILS = [0x9a6a3e, 0xd7463a, 0x3e7fd0, 0xf0b73a, 0x2fa98c, 0xb15bd6, 0xe9e2cf, 0xe5703a]; // wood, then painted rails
GD_HOLES.forEach((h, i) => { h.bunkers = []; h.water = h.water || []; h.rail = i % 3 === 0 ? GD_RAILS[(i / 3 | 0) % GD_RAILS.length] : GD_RAILS[i % GD_RAILS.length]; });

/* ---------------- The three sisters and what they say ----------------
   Flo (Daisy's sister from the island, warm and easygoing), Pippa (loud, bubbly cheerleader), Willow (quiet, dry, deadpan). They stand beside the hole you are playing.
   Every line is recorded (tools/build_gardens_voices.py reads tools/gardens_lines.json, written by tools/dump_gardens_lines.js from this file). */
const GD_SIS = [
  { id: 'flo', name: 'Flo', role: 'Cheer Squad', pack: 'flogarden', hair: 0x8e2a1e, top: 'flo', skirt: 0xff8f5c, shoe: 0xd9b27a, say: {
    intro: 'Hi, I am Flo, Daisy\'s sister. Welcome to the Sunny Hilltop Putting Gardens!',
    good: ['Lovely putt!', 'That rolled beautifully.', 'Nice and easy, friend!', 'Yes! Right on line!', 'Smooth as a sunny day.'],
    miss: ['Oh, so close. You have got this.', 'Aw, the rail got you.', 'No worries, friend. Try again.', 'That one wanted to wander.', 'Shake it off. You are doing great.'],
    holed: ['In the cup! Wonderful!', 'That is the way, friend!', 'Hole done! Beautiful.', 'Aloha, little ball. In you go!'],
    ace: ['A hole in one! I cannot believe it!', 'One shot! Daisy will never believe this!', 'Wow wow wow, a hole in one!'],
    end: 'All eighteen holes! What a lovely round.' } },
  { id: 'pippa', name: 'Pippa', role: 'Cheer Squad', pack: 'pippa', hair: 0xe6c35c, top: 'pippa', skirt: 0xffd23f, shoe: 0xff6f9c, say: {
    intro: 'And I am Pippa! The loud sister. You are going to be amazing!',
    good: ['Woo! Nice one!', 'Yes yes yes!', 'Look at that roll!', 'You are so good at this!', 'Go ball, go!'],
    miss: ['Ooh! So unlucky!', 'Noooo! But that is okay!', 'Aww, the ball had other plans!', 'Ouch! Brush it off!', 'Next one! I believe in you!'],
    holed: ['Woohoo, it is in!', 'Boom! Nailed it!', 'I am cheering so loud right now!', 'That was perfect!'],
    ace: ['Hole in one! Hole in one! Aaaah!', 'Did you see that? One shot! One!', 'I am screaming! A hole in one!'],
    end: 'You did it! All eighteen! Group hug!' } },
  { id: 'willow', name: 'Willow', role: 'Cheer Squad', pack: 'willow', hair: 0x2d2038, top: 'willow', skirt: 0x3b5a9a, shoe: 0x7a4fb0, say: {
    intro: 'Willow. The quiet sister. I brought good vibes and a very good view.',
    good: ['Nicely done.', 'Impressive. Truly.', 'That was suspiciously good.', 'Solid roll. I approve.', 'The geometry worked out.'],
    miss: ['Hm. Unfortunate geometry.', 'I felt that one.', 'The rail has opinions.', 'Statistically, the next one is better.', 'Sorry. That looked promising.'],
    holed: ['And it drops. Lovely.', 'In. As expected. Okay, I am excited.', 'That is a hole. Well done.', 'Satisfying.'],
    ace: ['One shot. I need to sit down.', 'A hole in one. I am speechless. Almost.', 'Frame that scorecard.'],
    end: 'Eighteen holes. I would call that a good day.' } },
];
// one short, clean joke for each hole, told at the tee by Flo, Pippa and Willow in turn
const GD_JOKES = [
  'Why do flowers love mini golf? They are always hoping for a bloom in one!',
  'What did the golf ball say to the little hill? I am just rolling with it.',
  'What did the stream say to the little bridge? I will be right under you if you need me!',
  'Why did the golf ball open an account? It wanted to make a bank shot!',
  'Why did the ball roll into the tunnel? It heard there was a light at the end of the fairway.',
  'Why was the windmill so good at mini golf? It had a great fan base.',
  'Why did the golf ball take the ramp? It wanted to go up in the world.',
  'Why does the swinging gate never get lost? It always knows when to swing by!',
  'Why did the golf ball avoid the lava? It did not want to be a hot shot!',
  'Why did the golfer visit the castle? To get a royal tee time.',
  'Which tunnel did the golf ball pick? The one with the hole lot more fun!',
  'Why did the sun love mini golf? Every day is a hole in sun!',
  'Why did the golf ball love the curve? It could really bank on it.',
  'What did the bumper say to the golf ball? Do not worry, I will always bounce you back!',
  'Why was the rail so good at geometry? It always knew the right angle.',
  'Why did the pinwheel win at golf? It always knew which way the wind was blowing.',
  'Why did the volcano take a golf lesson? It needed to learn to keep its cool.',
  'Why did the golf ball smile at the last hole? It had a ball!',
];
