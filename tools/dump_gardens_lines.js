// Writes tools/gardens_lines.json: every line the three sisters can say in the Putting Gardens (js/gardens_data.js), per voice pack, for tools/build_gardens_voices.py.
//   node tools/dump_gardens_lines.js > tools/gardens_lines.json
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../js/gardens_data.js'), 'utf8') + '\nreturn { GD_SIS, GD_JOKES };';
const { GD_SIS, GD_JOKES } = new Function(src)();
const VOICE = { flogarden: { voice: 'af_bella', speed: 0.98 }, pippa: { voice: 'af_sky', speed: 1.08 }, willow: { voice: 'bf_emma', speed: 0.94 } }; // Kokoro-82M voices (Apache-2.0)
const out = {};
GD_SIS.forEach((d, i) => {
  const say = d.say, lines = [say.intro, ...say.good, ...say.miss, ...say.holed, ...say.ace, say.end];
  GD_JOKES.forEach((j, h) => { if (h % 3 === i) lines.push(j); });
  out[d.pack] = Object.assign({ name: d.name, lines }, VOICE[d.pack]);
});
process.stdout.write(JSON.stringify(out, null, 1) + '\n');
