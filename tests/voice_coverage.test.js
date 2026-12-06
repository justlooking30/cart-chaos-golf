/* Fails if any spoken line has no recorded Kokoro clip (it would fall back to the browser voice). Issue #79.
   Static: every string literal passed to say()/paulSay()/speak()/startEncounter()... in js/*.js. Dynamic: every string in the game's line tables (LINES, MIX_LINES, DRINK_POOL,
   FOOTLONG, CIGARS, FAMILY_* when present, Paul's tables ...), read from a headless page. Run: node tests/voice_coverage.test.js [GAME_ROOT]. Needs python3, Playwright and local three r128. */
const { spawnSync } = require('child_process'); const path = require('path'), os = require('os'), fs = require('fs');
const root = path.resolve(process.argv[2] || path.join(__dirname, '..')), tools = path.join(__dirname, '..', 'tools');
const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ccg-vc-')), 'tables.json');
let r = spawnSync('node', [path.join(tools, 'dump_voice_tables.js'), root, out], { encoding: 'utf8', env: { ...process.env, NODE_PATH: process.env.NODE_PATH || '' } });
if (r.status !== 0 || !fs.existsSync(out)) { console.log('FAIL could not dump the line tables:\n' + r.stderr); process.exit(1); }
r = spawnSync('python3', ['-I', path.join(tools, 'check_voice_coverage.py'), path.join(root, 'js'), path.join(root, 'voices'), out, '--strict'], { encoding: 'utf8' });
console.log(r.stdout.trim());
const n = +(r.stdout.match(/^(\d+) candidate lines/) || [0, 0])[1];
if (r.status !== 0) { console.log('FAIL spoken lines without a recorded clip (add them to tools/daisy_lines.json / paul_lines.json and rebuild the voices)'); process.exit(1); }
if (n < 100) { console.log('FAIL suspiciously few candidate lines: ' + n); process.exit(1); }
console.log('ok: every spoken line has a clip'); process.exit(0);
