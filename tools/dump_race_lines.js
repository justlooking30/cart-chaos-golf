// Dumps every Cart Race line (Classic and Family) from js/racedata.js into tools/race_lines.json: [{who:'paul'|'flo', t:'...'}], one per distinct text.
// Run: node tools/dump_race_lines.js   (no browser needed: racedata.js is plain data)
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '..');
const src = fs.readFileSync(root + '/js/racedata.js', 'utf8') + '\n;({RACE_LINES, RACE_LINES_FAM})';
const { RACE_LINES, RACE_LINES_FAM } = vm.runInNewContext(src);
const out = [], seen = new Set();
for (const tab of [RACE_LINES, RACE_LINES_FAM]) for (const who of Object.keys(tab)) for (const ev of Object.keys(tab[who])) for (const t of tab[who][ev]) { const k = who + '|' + t; if (!seen.has(k)) { seen.add(k); out.push({ who, t }); } }
fs.writeFileSync(root + '/tools/race_lines.json', JSON.stringify(out, null, 1) + '\n');
console.log(out.length, 'lines');
