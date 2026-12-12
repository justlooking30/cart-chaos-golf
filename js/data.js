'use strict';
// Course data (holes, clubs, surfaces) and Daisy's lines.

/* ---------------- Course data (1 unit = 1 yard; holes run toward +z) ---------------- */
/* An original clifftop links course. The ocean lies east (+x) of each hole's coastline. */
const COAST_HOLES = [
  { name: "Gull's Rest", club: 'tee', knoll: [0, -10, 105, 6, 1], par: 4, pin: [-3, 376], green: [-4, 374, 14], fw: 19,
    fairway: [[0, 30], [6, 150], [1, 260], [-4, 350]], coast: [[48, -80], [52, 90], [38, 250], [34, 340], [30, 385], [4, 420], [-60, 445], [-130, 470]],
    bunkers: [[-24, 240, 8], [12, 360, 5], [-20, 382, 6]], water: [], seed: 21 },
  /* The signature hole: a par 3 over a sea inlet. The tee sits on one headland and the green on the next, with crashing surf, sea stacks and sheer
     cliffs between them. Short or left is the ocean; the safe miss is wide right (west, away from the sea) on the cliff top, round the head of the inlet.
     opts: sparse = keep the headlands open to the view; aim = where the default aim points; route = a land path round the head of the inlet for
     Daisy's cart (west side first); carry = how risky Paul finds the carry; stacks = [x, z, radius, tallness] rocks standing in the water. */
  { name: 'The Leap', par: 3, pin: [23, 140], green: [21.6, 141.1, 12], fw: 13, knoll: [0, -8, 50, 11], seaY: -17, camLift: 0, seed: 31, sparse: true, aim: [21.6, 141.1], carry: 1,
    tag: 'Carry the inlet. The safe miss is right, round the cliff.',
    fairway: [[0, 8], [1, 21]], coast: [[39.5, -75.3], [41.4, -9.4], [37.6, 18.8], [24.5, 33.9], [3.8, 43.3], [-18.8, 54.6], [-33.9, 69.6], [-32, 90.3], [-13.2, 107.3], [16.9, 118.6], [41.4, 128], [45.2, 244.6]],
    route: [[-43.3, 37.6], [-48.9, 80.9], [-37.6, 120.4]],
    stacks: [[18.8, 75.3, 5.5, 2.8], [-7.5, 90.3, 3.4, 1.9], [33.9, 90.3, 7, 3.4], [54.6, 65.9, 4.5, 2.2], [1.9, 65.9, 2.6, 1.6]],
    bunkers: [[5.6, 144.9, 5], [10.3, 130.8, 4.2], [34.8, 151.5, 5]], water: [] },
  { name: 'Long Shore', knoll: [0, -10, 105, 6, 1], par: 5, pin: [73, 516], green: [72, 514, 15], fw: 21,
    fairway: [[0, 30], [0, 200], [25, 330], [58, 440], [70, 494]], coast: [[42, -80], [46, 150], [78, 300], [112, 420], [122, 500], [110, 545], [60, 575], [0, 600], [-60, 640]],
    bunkers: [[-20, 215, 8], [48, 345, 7], [52, 520, 6], [90, 500, 5]], water: [], seed: 27 },
];
/* Parkland (HOLES) runs along the same sea, on a gentler shore (#184). Hole options: coast = the shoreline [[x, z], ...] (the sea is east, +x, the player's left; the line runs from before the tee to past
   the back of the hole), shore = 'beach' (sand sloping into the sea, seaY about -1.5) or 'bluff' (a low grassy bank above the sea, seaY about -5), dunes = [[x, z, r, h]] humps between the hole and the beach. */
const HOLES = [
  { name: 'The Welcome Mat', club: 'tee', knoll: [0, -10, 105, 6, 1], par: 4, pin: [12, 352], green: [10, 350, 15], fw: 20,
    fairway: [[0, 30], [0, 130], [14, 240], [10, 330]],
    bunkers: [[30, 336, 7], [-14, 250, 8], [-8, 366, 6]], water: [[-50, 175, 22]], seed: 3,
    shore: 'beach', seaY: -3.5, coast: [[56, -90], [56, 130], [69, 230], [66, 330], [66, 374], [33, 382], [10, 390], [-60, 410], [-160, 446]], dunes: [[36, 70, 13, 3.2], [44, 160, 14, 3.8], [58, 270, 14, 3.4]] },
  { name: 'Splash Zone', knoll: [0, -8, 55, 9, 1], carry: 1, sparse: true, drops: [[-26, 152]], route: [[-54, 40], [-56, 104], [-38, 140], [-14, 156]], tag: 'Carry the inlet. The safe miss is right, round the head.', par: 3, pin: [2, 166], green: [0, 165, 15], fw: 14,
    fairway: [[0, 20], [0, 62]],
    bunkers: [[-19, 171, 6], [12, 160, 5], [0, 186, 5]], water: [], seed: 7,
    shore: 'bluff', seaY: -9, coast: [[62, -80], [60, 10], [40, 30], [-20, 50], [-44, 76], [-44, 104], [-26, 128], [22, 148], [40, 172], [26, 196], [0, 206], [-60, 224], [-160, 260]] },
  { name: 'Cart Path Carnage', knoll: [0, -10, 105, 6, 1], par: 5, pin: [122, 500], green: [120, 498, 16], fw: 22,
    fairway: [[0, 30], [0, 230], [55, 330], [105, 430], [118, 478]],
    bunkers: [[-21, 225, 9], [84, 352, 8], [139, 506, 7], [100, 488, 6]], water: [[45, 262, 24]], seed: 11,
    shore: 'beach', seaY: -3.5, coast: [[56, -90], [56, 170], [103, 190], [103, 230], [114, 250], [114, 310], [116, 330], [126, 350], [131, 370], [161, 430], [172, 470], [174, 524], [144, 532], [120, 540], [50, 560], [-50, 596]] }, // the sea runs close along the left of the green: long-left is sand, then the sea; right is wide open
  /* Holes 4-9 (#142): the back six of the full nine. Same shape as above, plus optional: mounds [[x, z, r, h]] raised ground, plant [[x, z]] extra trees,
     aim [x, z] where the first shot points, tag = a one-line hint shown on the tee. Pars: 3 4 3 4 4 5 (the nine play to par 35). */
  { name: 'Lily Pad', knoll: [0, -8, 55, 9, 1], carry: 1, sparse: true, drops: [[24, 134]], route: [[60, 36], [64, 98], [40, 124], [16, 140]], par: 3, pin: [2, 152], green: [2, 150, 11], fw: 12, fairway: [[0, 20], [0, 50]], aim: [2, 150],
    tag: 'Carry the inlet to the green. The dry way is round the left.',
    bunkers: [[-16, 160, 5]], water: [], seed: 51,
    shore: 'bluff', seaY: -9, coastSide: -1, coast: [[-56, -80], [-54, 10], [-34, 30], [18, 48], [46, 78], [44, 100], [30, 118], [8, 128], [-22, 146], [-36, 172], [-22, 196], [0, 206], [60, 224], [160, 260]], dunes: [[46, 40, 12, 3.2], [60, 200, 14, 3.4]] },
  { name: 'Twin Pines', knoll: [0, -10, 105, 6, 1], par: 4, pin: [0, 378], green: [0, 376, 14], fw: 24, fairway: [[0, 30], [0, 150], [0, 270], [0, 345]], aim: [-17, 200],
    tag: 'The fairway splits round a grove and a pond. Pick a lane.',
    plant: [[0, 160], [1, 172], [-1, 184], [0, 196], [1, 208], [-1, 220], [0, 232], [1, 244]], bunkers: [[-24, 290, 8], [26, 330, 7], [-17, 390, 6], [18, 392, 6]], water: [[0, 262, 10]], seed: 53,
    shore: 'bluff', seaY: -9, coastSide: -1, coast: [[-44, -90], [-44, 230], [-46, 330], [-44, 396], [-22, 404], [0, 412], [70, 432], [170, 468]] },
  { name: 'Over the Top', knoll: [0, -10, 105, 6, 1], par: 3, pin: [0, 172], green: [0, 170, 12], fw: 14, fairway: [[0, 20], [0, 100], [0, 160]], aim: [0, 160], marker: [0, 181], camLift: .23,
    tag: 'Blind to the green. Aim at the tall striped marker.',
    mounds: [[0, 112, 30, 8], [0, 172, 16, 3]], bunkers: [[-16, 176, 6], [15, 162, 5], [0, 192, 6]], water: [], seed: 55,
    shore: 'beach', seaY: -3.5, coast: [[50, -90], [50, 196], [20, 204], [0, 212], [-70, 232], [-170, 268]], dunes: [[40, 70, 12, 3.4], [46, 150, 13, 4], [26, 215, 11, 3]] }, // the sea wraps round behind the green
  { name: "Gambler's Cut", knoll: [0, -8, 55, 9, 1], sparse: true, route: [[-56, 40], [-58, 104], [-40, 150], [-26, 196]], par: 4, pin: [22, 268], green: [22, 266, 13], fw: 18, fairway: [[0, 160], [-26, 200], [-10, 250], [20, 262]],
    tag: 'Carry the inlet off the tee, or swing round it to the right. Then the pond.',
    bunkers: [[-40, 225, 7], [40, 276, 6], [4, 288, 6]], water: [[22, 214, 17]], seed: 57,
    shore: 'bluff', seaY: -9, coast: [[48, -90], [48, 10], [34, 30], [-20, 50], [-44, 76], [-44, 104], [-26, 128], [22, 148], [40, 168], [44, 180], [62, 230], [65, 250], [89, 270], [68, 290], [68, 292], [43, 300], [22, 308], [-48, 328], [-148, 364]] },
  { name: 'Timber Run', knoll: [0, -10, 105, 6, 1], par: 4, pin: [-40, 412], green: [-40, 410, 13], fw: 13, fairway: [[0, 30], [0, 140], [-18, 250], [-44, 345], [-40, 396]],
    tag: 'A tight chute through the trees. Stay straight.',
    plant: [[-14, 100], [14, 130], [-16, 175], [16, 205], [-34, 262], [-26, 322]], bunkers: [[-60, 380, 7], [-20, 405, 6], [-40, 432, 6]], water: [[40, 190, 16]], seed: 59,
    shore: 'beach', seaY: -3.5, coastSide: -1, coast: [[-47, -90], [-47, 130], [-58, 210], [-65, 250], [-93, 350], [-91, 430], [-87, 436], [-61, 444], [-40, 452], [30, 472], [130, 508]], dunes: [[48, 80, 13, 3.4], [66, 250, 14, 3.6]] },
  { name: 'Bogey Falls', club: 'green', knoll: [0, -8, 45, 12, 1], sparse: true, route: [[-56, 40], [-58, 104], [-44, 150], [-26, 196]], par: 5, pin: [-8, 540], green: [-8, 538, 14], fw: 17, fairway: [[0, 160], [-22, 210], [-28, 330], [-8, 445], [-8, 515]],
    tag: 'An inlet off the tee, a stream across the middle, a pond in front. Lay up or go for it.',
    bunkers: [[26, 205, 8], [-44, 262, 7], [10, 470, 7], [-30, 540, 6]], water: [[-72, 293, 8], [-60, 290, 8], [-48, 292, 8], [-36, 294, 8], [-24, 291, 8], [-12, 293, 8], [0, 290, 8], [12, 292, 8], [24, 294, 8], [36, 291, 8], [48, 293, 8], [8, 500, 15]], seed: 61,
    shore: 'bluff', seaY: -9, coast: [[48, -90], [48, 10], [34, 30], [-20, 50], [-44, 76], [-44, 104], [-26, 128], [22, 148], [40, 168], [48, 182], [50, 190], [44, 230], [77, 250], [77, 290], [68, 330], [12, 350], [23, 410], [28, 430], [42, 450], [42, 550], [29, 558], [14, 566], [-8, 574], [-78, 594], [-178, 630]] },
];
/* The quick round's own short hole (#84): a gentle ~140 yd par 3, wide fairway, no water, bunkers to the sides only, so a new player finishes in a minute or two.
   One per course style (the cliffside version has the ocean far to the east). curHoles() returns it while G.quick is on. */
const QUICK_HOLES = {
  coast: { name: 'Warm-Up', club: 'tee', par: 3, pin: [3, 140], green: [3, 139, 17], fw: 26, fairway: [[0, 16], [2, 100]], coast: [[78, -80], [84, 90], [76, 250]],
    bunkers: [[-24, 146, 6], [26, 130, 5]], water: [], seed: 41, tag: 'A short one to start. Aim at the flag.' },
  parkland: { name: 'Warm-Up', club: 'tee', par: 3, pin: [3, 140], green: [3, 139, 17], fw: 26, fairway: [[0, 16], [2, 100]],
    bunkers: [[-24, 146, 6], [26, 130, 5]], water: [], seed: 43, tag: 'A short one to start. Aim at the flag.',
    shore: 'beach', seaY: -3.5, coast: [[66, -80], [70, 90], [64, 160], [30, 205], [-40, 225], [-90, 260]] },
};
const CLUBS = [ // carry = nominal full-swing yards on Normal (see clubCarry() for the difficulty scale); a mid-handicap bag; spin = backspin on a full, clean strike from a good lie (0 none .. 1 the most: low for long clubs, rising through the irons to the wedges), see spinOf() in golf.js
  { name: 'Driver', carry: 225, loft: 12, spin: 0.04 },
  { name: '3 Wood', carry: 205, loft: 14, spin: 0.07 },
  { name: 'Hybrid', carry: 190, loft: 16, spin: 0.14 },
  { name: '5 Iron', carry: 175, loft: 19, spin: 0.26 },
  { name: '6 Iron', carry: 165, loft: 21, spin: 0.36 },
  { name: '7 Iron', carry: 155, loft: 24, spin: 0.48 },
  { name: '8 Iron', carry: 145, loft: 28, spin: 0.6 },
  { name: '9 Iron', carry: 135, loft: 32, spin: 0.76 },
  { name: 'Pitching Wedge', carry: 120, loft: 38, spin: 0.8 },
  { name: 'Gap Wedge', carry: 105, loft: 44, spin: 0.9 },
  { name: 'Sand Wedge', carry: 85, loft: 50, spin: 0.95 },
  { name: 'Putter', carry: 40, loft: 0, spin: 0 },
];
const PUTTER = CLUBS.length - 1;
const GRAV = 10.7;
const SURF = {
  rough:   { decel: 14, rest: .15, keep: .3, lie: .85, label: 'rough' },
  tee:     { decel: 7, rest: .25, keep: .42, lie: 1, label: 'tee box' },
  fairway: { decel: 7, rest: .25, keep: .42, lie: 1, label: 'fairway' },
  fringe:  { decel: 5, rest: .22, keep: .45, lie: .97, label: 'fringe' },
  green:   { decel: 2.8, rest: .2, keep: .5, lie: 1, label: 'green' },
  bunker:  { decel: 30, rest: 0, keep: 0, lie: .6, label: 'bunker' },
  water:   { decel: 99, rest: 0, keep: 0, lie: 0, label: 'water' },
  ob:      { decel: 13, rest: .2, keep: .45, lie: 0, label: 'out of bounds' },
};
const SPIN_LIE = { tee: 1, fairway: 1, green: 1, fringe: .55, rough: .12, bunker: .1, ob: 0, water: 0 }; // how much of a club's spin survives the lie it is hit from (rough and sand kill it)
const SPIN_LAND = { green: 1, tee: .6, fairway: .6, fringe: .3, rough: 0, bunker: 0, water: 0, ob: 0 }; // how much of it grips the surface the ball lands on (a firm green most)
const SPIN_DECAY = { green: .85, tee: 1.3, fairway: 1.3, fringe: 7, rough: 14, bunker: 99, water: 99, ob: 99 }; // 1/s: spin dies as the ball rolls (rough and fringe kill it)
const SPIN_PULL = .25, SPIN_ACC = 40; // live spin above SPIN_PULL pulls a rolling ball back toward the shooter at (spin - SPIN_PULL) x SPIN_ACC yd/s^2
const SPIN_BACK_MAX = 4.5; // yards: the farthest a ball can spin back, however much spin
const SURF_IDS = [[0, 'rough'], [30, 'tee'], [60, 'fairway'], [110, 'fringe'], [160, 'green'], [210, 'bunker'], [250, 'water']];

/* ---------------- Lines for Daisy ---------------- */
const LINES = {
  good: ['Nice shot, hon! 😍', 'Ooh, look at you go!', 'Wow! Cold drink on the house? 🍹', "That's going in my highlight reel!", 'Smooth swing, champ!', 'Pure! Did you hear that sound?!', 'Be still my heart... what a strike! 💖', "You're the best golfer I've seen all day!"],
  great: ['NO WAY! Drinks are on me! 🎉', "That's the best thing I've seen all week!", 'Marry me. Kidding! ...mostly. 💍', 'Legend! I\'m telling the whole clubhouse!'],
  bad: ['Ew. That was hideous.', 'You call that a golf swing?!', "That's it. I'm running you over. 🚗💨", 'Prepare to meet my bumper!', "I've seen better swings on a porch!", 'You owe me a new set of eyes. Hold still.'],
  chase: ['Beep beep! 😈', 'Hold still!', 'Come back here!', 'Nowhere to run, hacker!', 'This cart does 15 mph, baby!', 'FORE! 🏎️'],
  lost: ["Where'd you go?!", 'Hiding like your ball, huh?', 'I know you\'re out here...'],
  bonk: ['OW! Who put a tree there?!', 'My cart! My beautiful cart!'],
  steal: ["HEY! That's MY cart!", 'Get back here, you thief!', 'The drinks are in there!!'],
  splat: ['Gotcha! 💅', 'Fore! ...oops, too late.', 'Next time, hit the fairway. 😘'],
  hid: ['Ugh, fine. You win this time.', 'Hmph. I have drinks to sell anyway.'],
};

/* ---------------- Family / Classic golf: Daisy's lines with no flirting and nothing suggestive ---------------- */
/* famApply() (js/family.js) swaps these in for LINES and FOOTLONG while Family mode is on, and back again for Full chaos. Every line is recorded with Kokoro
   (tools/daisy_lines.json), so none of them falls back to the browser voice. Bad shots get a light, friendly reaction instead of a chase. */
const FAMILY_LINES = {
  good: ['Nice shot! 🌟', 'Ooh, look at you go!', 'Wow! Cold drink on the house? 🍹', "That's going in my highlight reel!", 'Smooth swing, champ!', 'Pure! Did you hear that sound?!', 'What a strike! Great job!', "You're the best golfer I've seen all day!"],
  great: ['NO WAY! Drinks are on me! 🎉', "That's the best thing I've seen all week!", 'Hole in one energy! Amazing!', "Legend! I'm telling the whole clubhouse!"],
  bad: ["Oof! Shake it off, you've got this.", "Happens to everyone, hon. The next one's yours!", "Tough break! Let's get you back out there.", 'Whoops! The course got you that time.', "No worries! Hop in and I'll give you a ride."],
  chase: ['Cart coming through!', 'Beep beep!'],
  lost: ["Where'd you go?"],
  bonk: ['Oops! Tree!'],
  steal: ['Hey, that is my cart!'],
  splat: ['Oops! Are you okay?'],
  hid: ['Okay! See you at the next tee.'],
};
const FAMILY_FOOTLONG = { desc: 'A big hot dog, mustard already on it.', line: "One footlong hot dog, mustard's on it!" };
const FAMILY_VIRGIN = { name: 'Grape fizz', desc: 'Grape juice, ginger ale and lime.', line: 'Grape fizz! Grape juice, ginger ale and lime.' }; // no mention of vodka in Family
const FAMILY_SPORTS = 'Cold and fruity. Good for a hot day.';
const FAMILY_MIX = { greet: ["Today's special is a cold one. Want to try it?"] };
