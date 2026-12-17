'use strict';
// Cart Race data (js/race.js): the circuit, its hills, the two rivals and their lines. Loaded before racephys.js / race.js.

/* The route, clockwise round "Paper Clip Park": north up the first straight, a sweeping right over to the east side, south down the long straight, an S-bend through the
   infield, and home along the bottom. Waypoints (x, z) in metres; race.js smooths them into the racing line. The start line is on the first straight, grid behind it. */
const RACE_ROUTE = [[0, 30], [0, 70], [3, 115], [20, 155], [55, 183], [100, 194], [145, 185], [176, 160], [186, 120], [170, 86], [140, 70], [112, 56], [100, 30], [80, 2], [45, -14], [12, -22], [-14, -12], [-14, 10]];
const RACE_START_Z = 62; // the line is across the first straight at this z (x = 0); the grid is behind it
const RACE_CFG = { laps: 2, cps: 6, half: 6.4 }; // laps, checkpoints per lap (the start line is the first), half the width of the road that counts as "on the course" for the AI's lanes
/* The course for loadHole(): a fairway ribbon along the route (the green sits in the infield; its flag is hidden), a pond and bunkers in the infield, fixed hills. hills: [x, z, radius, height, ramp?] */
const RACE_HOLE = {
  name: 'Paper Clip Park', par: 4, pin: [96, 118], green: [96, 118, 16], fw: 8.5, seed: 57, tag: 'Two laps. Mind the corners.',
  fairway: RACE_ROUTE.slice(1).concat([RACE_ROUTE[0]]), /* no repeated point: the terrain code divides by segment length */
  club: 'spot', clubAt: { x: 42, z: 100, rot: -2.38, toX: 0, toZ: 45 }, // the clubhouse (exterior only, js/clubhouse.js) on level ground in the infield, ahead and to the left of the start: its veranda faces the start, 19+ m clear of the racing line
  bunkers: [[60, 110, 7], [128, 130, 6], [70, 160, 5]], water: [[110, 100, 14]],
  fixedHills: [
    [150, 150, 20, 6.5], [60, 40, 18, 5.5], [158, 52, 17, 6], [-30, 110, 24, 7], [40, 150, 14, 5],   // rolling hills round the circuit; the ones by the road are the side slopes
    [0, 96, 5, .55, true], [150, 190, 5, .5, true], [135, 40, 5, .5, true],                               // three low bumps: a little air, no more
  ],
};
/* The rivals. Paul: calm, dry. Flo: Daisy's cheerful sister from the island (js/isleplay.js), here as a competitive driver with her usual look (teal hibiscus top, orange skirt, hibiscus in her hair) and a cart in her red-orange. A cartoon: nobody real. */
const RACERS = [
  { id: 'paul', name: 'Paul', short: 'PAUL', cart: 0x2f5da8, accent: '#2f5da8', skill: .93, aggr: .45, grid: [2.3, -4.5], sound: 'paul' },
  { id: 'flo', name: 'Flo', short: 'FLO', cart: 0xc4452a, accent: '#c4452a', skill: .97, aggr: .8, grid: [-2.3, -9], sound: 'flo' },
];
/* Lines: RACE_LINES[who][event] is what they say in Classic; RACE_LINES_FAM[who][event] is the toned-down set for Family mode (any event missing there uses the Classic one). Every one is recorded
   (voices/voice-race.js: Kokoro-82M, see tools/build_race_voice.py, which reads tools/race_lines.json, dumped from this table by tools/dump_race_lines.js). Events:
   grid (before the start), go, lead (took the lead), behind (dropped back), bump (they bumped someone / were bumped), tip (they rolled), playerTip (you rolled), lap (last lap), win, lose, mid. */
const RACE_LINES = {
  paul: {
    grid: ["Do try to keep it on the path.", "Ready when you are. Not that I'm in a hurry."],
    go: ["And we're off. Terribly exciting.", "Let's see who's the better driver."],
    lead: ["Terribly sorry about the dust.", "Lovely weather for being in front."],
    behind: ["I'm saving my best driving for later.", "Do carry on. I'll catch you in a moment."],
    bump: ["Was that deliberate? Because it was rude.", "Ah. Contact. Noted.", "Mind the paintwork, please."],
    tip: ["Well. That's upside down.", "Gravity has opinions, it seems.", "I meant to do that. Mostly."],
    playerTip: ["Ooh. Are you alright? Take your time.", "That looked uncomfortable."],
    lap: ["Final lap. Do try to stay upright.", "One more lap. Let's not embarrass ourselves."],
    win: ["Victory. How unexpected. I'm delighted.", "Well, that went rather well for me."],
    lose: ["Well driven. You win. I shall sulk quietly.", "You beat me fair and square. Annoying."],
    mid: ["Second place. Respectable. Not thrilling.", "A fine race. I'll take the middle step."],
  },
  flo: {
    grid: ["Ooh, I love a race! Ready to lose?", "Buckle up, buttercup!"],
    go: ["Go go go go go!", "Catch me if you can!"],
    lead: ["Whee! Look at me go!", "I'm in front! Don't look back!"],
    behind: ["Oh, it's on now!", "You're in my way. For now!"],
    bump: ["Bump! Sorry, not sorry!", "Ooh, bumper carts!", "Move over, speedy!"],
    tip: ["Whoa-oa-oa! Okay, ouch. I'm fine!", "That's not how wheels work!"],
    playerTip: ["Oh no! Are you okay?!", "Wheels up! Pun absolutely intended."],
    lap: ["Last lap! Eyes on the prize!", "Final lap! Nobody catches Flo!"],
    win: ["I won! I won! Victory dance later!", "Number one! Told you so!"],
    lose: ["Good race! Rematch, right now!", "You got me this time. Next time is mine!"],
    mid: ["Not first, not last. I'll take it!", "Good race, everybody!"],
  },
};
const RACE_LINES_FAM = {
  paul: {
    bump: ["Oops. Pardon me.", "Sorry about that. Terribly sorry.", "A gentle bump. Nobody minds."],
    tip: ["Whoops. That went sideways. Literally.", "Oh dear. Wheels, where are you?"],
    lose: ["Well driven. You win. Lovely race.", "You beat me fair and square. Well done."],
    behind: ["Do carry on. I'm enjoying the scenery.", "I'll catch you in a moment, I hope."],
  },
  flo: {
    bump: ["Oops! Hi there!", "Sorry, friend! Bumper carts!", "Boop! Sorry!"],
    tip: ["Whee-oops! I'm okay!", "Whoa! That was a roll!"],
    lose: ["Good race! Let's do it again!", "You were great! Next time is mine!"],
    behind: ["Oh, you're quick! Here I come!", "Keep going! I'm right behind you!"],
  },
};
