// Unit tests for js/namefilter.js. Run: node tests/namefilter.test.js
const assert = require('assert'); const NF = require('../js/namefilter.js');
let n = 0; const t = (name, fn) => { fn(); n++; };
const blocked = ['fuck', 'F U C K', 'f.u.c.k', 'fuuuuck', 'Fvck'.replace('v', 'u'), 'sh1t', 'SH!T', '$h1t', 'b1tch', 'a$$hole', '@sshole', 'a s s h o l e', 'c0ck', 'c o c k', 'p0rn', 'pu55y', 'cunt', 'cuntface', 'FUUUCKER', 'f_u_c_k_e_r', 'xXfuckXx', 'whore', 'sluuut', 's1ut', 'nigga', 'n1gg3r', 'ni99er'.replace('9', 'g'), 'faggot', 'f4gg0t', 'retard', 'r3t4rd', 'nazi', 'N4Z1', 'hitler', 'h1tl3r', 'kkk', 'admin', 'Admin1', '4dm1n', 'ADMIN', 'moderator', 'M0d3rat0r', 'apple', 'APPLE', 'Appl3', 'аdmin', 'fυck', 'ｆｕｃｋ', 'fúck', 'dick', 'D1ck', 'd i c k', 'pussy', 'blowjob', 'b10wj0b', 'masturbate', 'orgasm', 'sex', 'sexy', 'sexxx', 'tits', 'titties', 'wh0re', 'rapist', 'Paki', 'sp1c', 'tw4t', 'bull$hit', 'shiit', 'fu​ck'];
const allowed = ['Cassidy', 'Dickens', 'Dickson', 'Shitake', 'Shiitake', 'Sussex', 'Essex', 'Scunthorpe', 'Hancock', 'Peacock', 'Cocktail', 'Class Act', 'Glass', 'Grape', 'Assist', 'Assassin', 'Passenger', 'Pineapple', 'Spoon', 'Raccoon', 'Cucumber', 'Document', 'Titan', 'Nigel', 'Therapist', 'Canal', 'Analyst', 'Mongoose', 'Cart Crasher', 'Hitchcock', 'Spicy', 'Tiger', 'Bob', 'Boob'.replace('Boob', 'Bobby'), 'Eagle Eye', 'Daisy', 'Paul', 'Mulligan', 'Putt 4 Dough', 'Golf123', 'Kokoro', 'Jose Garcia', 'Zoë', 'Björn', 'ÅsaL', 'Zoë Lee'];

for (const b of blocked) t('blocked ' + b, () => { const nm = b.length > 12 ? b.slice(0, 12) : b; if (nm.trim().length < 3) return; assert.strictEqual(NF.isClean(nm), false, `"${nm}" should be blocked`); });
for (const a of allowed) t('allowed ' + a, () => assert.strictEqual(NF.check(a).ok, true, `"${a}" should be allowed (${JSON.stringify(NF.normalize(a))})`));
// follow-up: letter substitutions, wildcard symbols, misspellings, more lookalikes
for (const b of ['fvck', 'phuck', 'f*ck', 'f#ck', 'fcuk', 'fuk', 'fck', 'biatch', 'dlck', 'fսck', 'ƒuck', 'sh*t', 'c*nt', 'b*tch', 'ph*ck', 'ᴅɪᴄᴋ', 'fu©k', 'cvnt', 'kunt', 'shyt', 'pusy', 'Ph u c k', 'dIck', 'fuc*er'.replace('fuc*er', 'fu*ker')]) t('blocked2 ' + b, () => assert.strictEqual(NF.isClean(b), false, `"${b}" should be blocked`));
for (const a of ['José', 'Titan', 'Cucumber', 'Hancock', 'Scunthorpe', 'Sussex', 'Phil', 'Stephen', 'Dolphin', 'Little', 'Tilt', 'Savage', 'Calvin', 'Pickle', 'Slick', 'Click', 'Cliff', 'Alphabet', 'Elephant', 'Kévin', 'Fukuoka', 'Ashtray', 'Phoebe', 'Olivia', 'Vlad', '李小龍']) t('allowed2 ' + a, () => assert.strictEqual(NF.check(a).ok, true, `"${a}" should be allowed`));
for (const a of ['Matsushita', 'Kishita', 'Yamashita', 'Shiitake', 'Cockburn', 'Dickson', 'Hitchcock', 'Lipshitz', 'Penistone', 'Clitheroe', 'Arsenal', 'Hassan', 'Cassandra', 'Cummings', 'Sassy']) t('allowed3 ' + a, () => assert.strictEqual(NF.check(a).ok, true, `"${a}" should be allowed`));
for (const b of ['shit', 'sh1tass', 'yamashit', 'penis', 'clit', 'arsehole', 'ass hole', 'cassh1t', 'massfuck']) t('still blocked ' + b, () => assert.strictEqual(NF.isClean(b), false, `"${b}" should be blocked`));
t('length', () => { assert.strictEqual(NF.check('ab').reason, 'length'); assert.strictEqual(NF.check('abcdefghijklm').reason, 'length'); assert.strictEqual(NF.check('   ').ok, false); });
t('non-letters', () => { assert.strictEqual(NF.isClean('!!!!'), false); assert.strictEqual(NF.isClean('123456'), false); });
t('display placeholder is stable and clean', () => {
  const a = NF.display('fuck', 'user-abc'), b = NF.display('fuck', 'user-abc'), c = NF.display('fuck', 'user-xyz');
  assert.strictEqual(a, b); assert(/^Golfer \d{4}$/.test(a)); assert.notStrictEqual(a, c); assert(NF.isClean(a));
  assert.strictEqual(NF.display('Daisy', 'u1'), 'Daisy'); assert.strictEqual(NF.display(42, 'u1'), ''); assert.strictEqual(NF.display(null, 'u1'), '');
});
t('presets are valid names', () => { for (const p of NF.PRESETS) assert(NF.check(p).ok, p + ' must pass'); for (let i = 0; i < 20; i++) assert(NF.isClean(NF.random())); });
t('list stays small', () => assert(NF.wordCount < 300));
console.log(`namefilter: ${n} checks passed`);
