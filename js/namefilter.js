/* Name filter for the shared leaderboard. Plain script (loaded before challenges.js); also loads in Node for tests/namefilter.test.js.

   Blocklist: a hand-trimmed subset of "List of Dirty, Naughty, Obscene, and Otherwise Bad Words" (LDNOOBW), CC-BY-4.0,
   https://github.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words. Trimmed to single distinctive words (ambiguous ones such
   as "alabama", "baby", "foot", "violet" dropped), plus a few slurs, hate terms and impersonation names added for this game.

   How it works: the name is normalised (lowercase, accents and Unicode lookalikes folded, leetspeak mapped, everything but a-z dropped, repeated
   letters collapsed), then every allowlisted innocent word is blanked out ("Cassidy", "Dickens", "Sussex"), then what is left is searched for
   blocked substrings. Because it is substring based it will always over-block a little; the allowlist is the pressure valve.
   API: NameFilter.check(name) -> {ok, reason}; isClean(name); display(name, uid) -> name or "Golfer 1234"; random(); fallback(uid). */
(function (root) {
  'use strict';
  // Profanity, sexual terms, slurs and hate terms (lowercase a-z only). Matched as substrings of the normalised name.
  const BAD = ('anal anilingus anus apeshit arsehole asshole assmunch ass bastard bdsm beaner bestiality bitch blowjob bollocks bondage boner boob bukkake ' +
    'bullshit butthole buttcheeks camslut camwhore clit clusterfuck cock cornhole coon creampie cum cumshot cunt cunnilingus dick dildo dingleberry ' +
    'dominatrix ejaculat erotic faggot fag fellatio felch femdom fingerbang fisting fuck fudgepacker futanari gangbang genitals goatse gokkun handjob ' +
    'hardcore hentai horny incest jackoff jailbait jerkoff jigaboo jizz kike knobbing lolita masturbat milf motherfucker nambla negro nigga nigger ' +
    'nipple nsfw nude nympho orgasm orgy paedo paki pedo pedophile penis piss poof poon porn pthc pubes pussy queef quim raghead rape rapist rectum ' +
    'rimjob schlong scat semen sex shemale shit shota slut smut snatch sodom spic spunk strapon threesome tit titty titties tosser towelhead tranny twat ' +
    'twink vagina vibrator voyeur vulva wank wetback whore xxx yaoi zoophil ' +
    // slurs, hate terms and extremism added for this game
    'retard spaz mong kkk nazi hitler heilh whitepower gaytard dyke wog gook chink cracker ' +
    // impersonation: names that look official
    // common misspellings that the letter mappings do not reach
    'fck fcuk fuk fuq fuxk biatch biotch bytch kunt pusy shyt sheit niqq ' +
    'admin moderator anthropic apple').split(' ');
  // Innocent words and names that contain a blocked substring. Blanked out of the normalised name before the blocklist is searched.
  const OK = ('cassidy dickens dickson dickinson dickie hancock peacock cocktail cockpit cockney cockatoo cockatiel cockburn babcock woodcock hitchcock ' +
    'shiitake shitake sussex essex middlesex wessex scunthorpe class glass grass brass bass mass pass assist assume assassin assets assembl assess assign ' +
    'assoc assur assis massive passion passenger classic compass embassy harass canal analy banal cucumber document circum cumber cumin cumul accum succumb ' +
    'scum titan title titus tithe constitut entity petit mongoose mongolia mongo among grape drape scrape therap spice spicy suspic despic raccoon cocoon ' +
    'pineapple spoon harpoon typhoon pakistan spoof swank pissarro denude janus manus nigel nigeria sexton sextet grapes ' +
    'matsushita kishita yamashita hashita lipshitz penistone clitheroe arsenal cummings cassandra cassie hassan hassle sassy sass tassel vassar scatter dicker ankara cantata cumbria fukuoka fukushima fukui fukuda fukuyama fuqua ashtray').split(' ');
  // Unicode lookalikes (Cyrillic and Greek) folded to Latin; accents and fullwidth forms are handled by NFKD below.
  const LOOK = { 'а': 'a', 'в': 'b', 'с': 'c', 'е': 'e', 'н': 'h', 'і': 'i', 'ј': 'j', 'к': 'k', 'м': 'm', 'о': 'o', 'р': 'p', 'ѕ': 's', 'т': 't', 'у': 'y', 'х': 'x', 'ѵ': 'v',
    'α': 'a', 'β': 'b', 'ε': 'e', 'η': 'n', 'ι': 'i', 'κ': 'k', 'μ': 'u', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'τ': 't', 'υ': 'u', 'χ': 'x', 'ω': 'w', 'ɡ': 'g', 'ß': 'ss', 'ø': 'o', 'æ': 'ae', 'ł': 'l', 'đ': 'd',
    // Armenian and Latin-extended / small-capital lookalikes
    'ս': 'u', 'օ': 'o', 'ո': 'n', 'ց': 'g', 'հ': 'h', 'ա': 'w', 'ƒ': 'f', 'ꜰ': 'f', 'ı': 'i', 'ɪ': 'i', 'ʟ': 'l', 'ɴ': 'n', 'ᴜ': 'u', 'ᴋ': 'k', 'ᴄ': 'c', 'ᴅ': 'd', 'ᴛ': 't', 'ꜱ': 's',
    'ᴏ': 'o', 'ᴀ': 'a', 'ʙ': 'b', 'ɢ': 'g', 'ʜ': 'h', 'ᴊ': 'j', 'ᴍ': 'm', 'ᴘ': 'p', 'ʀ': 'r', 'ᴡ': 'w', 'ʏ': 'y', 'ᴢ': 'z', 'ᴇ': 'e', 'ǥ': 'g', 'ħ': 'h', 'ɗ': 'd', 'ɓ': 'b', 'ƈ': 'c', 'ƙ': 'k',
    'ƥ': 'p', 'ƭ': 't', 'ʋ': 'v', 'ɱ': 'm', 'ʃ': 'f', 'ɨ': 'i', 'ʉ': 'u', 'ɵ': 'o', 'ŧ': 't', 'ᵾ': 'u' };
  const LEET = { '0': 'o', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', '$': 's', '+': 't', '!': 'i' };
  const squash = (s, keep) => s.replace(/(.)\1+/g, keep === 2 ? '$1$1' : '$1'); // runs of one letter down to 'keep' copies
  function variants(name) { // one or two clean a-z strings; "1" and "|" can be i or l, so try both
    let s = String(name == null ? '' : name).normalize('NFKD').replace(/[̀-ͯ​-‏⁠﻿­]/g, '').toLowerCase();
    s = s.replace(/[^\x00-\x7f]/g, c => LOOK[c] || (/\p{L}/u.test(c) ? '?' : '')).replace(/[*#?%^~]/g, '?'); // '?' = a wildcard letter (symbol or an unknown lookalike)
    const out = [];
    for (const one of ['i', 'l']) {
      out.push(s.replace(/[01!|]/g, c => c === '0' ? 'o' : c === '!' ? 'i' : one).replace(/[3-8@$+]/g, c => LEET[c] || '').replace(/[^a-z?]/g, ''));
    }
    return out[0] === out[1] ? [out[0]] : out;
  }
  const OKRE = new RegExp(OK.join('|'), 'g'), OKRE1 = new RegExp(OK.map(w => squash(w, 1)).join('|'), 'g');
  const BAD2 = BAD.map(w => squash(w, 1)).filter(w => w.length >= 4); // collapsed forms only where they stay distinctive ("boob" -> "bob" is dropped)
  const ALT = [x => x, x => x.replace(/v/g, 'u'), x => x.replace(/ph/g, 'f'), x => x.replace(/l/g, 'i'), x => x.replace(/v/g, 'u').replace(/ph/g, 'f').replace(/l/g, 'i')]; // fvck, phuck, dlck
  function has(t, w, wild) { // substring test; with wild, one '?' in the text may stand for any one letter of a word of 4+ letters
    if (t.indexOf(w) >= 0) return true;
    if (!wild || w.length < 4) return false;
    for (let i = 0; i + w.length <= t.length; i++) { let q = 0, j = 0; for (; j < w.length; j++) { const c = t[i + j]; if (c === '?') { if (++q > 1) break; } else if (c !== w[j]) break; } if (j === w.length && q) return true; }
    return false;
  }
  function hit(n) {
    const wild = n.indexOf('?') >= 0;
    const forms = [[n, OKRE, BAD], [squash(n, 2), OKRE, BAD], [squash(n, 1), OKRE1, BAD2]]; // collapsed forms also collapse the allowlist ("caassidy" still passes)
    for (const [f, re, words] of forms) {
      const base = f.replace(re, '|'); // allowlist first, so the alternate spellings below cannot turn an innocent word into a bad one
      for (const alt of ALT) { const t = alt(base); for (const w of words) if (has(t, w, wild)) return w; }
    }
    return null;
  }
  function check(name) {
    const raw = String(name == null ? '' : name).trim();
    if (raw.length < 3 || raw.length > 12) return { ok: false, reason: 'length' };
    for (const v of variants(raw)) { const w = hit(v); if (w) return { ok: false, reason: 'blocked' }; }
    if ((raw.match(/\p{L}/gu) || []).length < 2) return { ok: false, reason: 'letters' }; // "!!!", "123"
    return { ok: true, reason: '' };
  }
  function hash(s) { let h = 2166136261; s = String(s == null ? '' : s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function fallback(uid) { return 'Golfer ' + String(1000 + hash(uid) % 9000); } // stable per user id
  function isClean(name) { return check(name).ok; }
  // invisible and direction-changing characters (zero-width, bidi override / isolate, soft hyphen, BOM) are removed from a name another player's client wrote: they can reorder the text or hide it, so a name could pose as someone else
  const INVIS = /[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0\u{e0000}-\u{e007f}]/gu, CTRL = /[\u0000-\u001f\u007f-\u009f]/g;
  function display(name, uid) { if (typeof name !== 'string' || !name) return ''; const n = name.replace(INVIS, '').replace(CTRL, '').replace(/[<>&"]/g, '').slice(0, 12).trim(); return isClean(n) ? n : fallback(uid); }
  const PRESETS = ['Birdy Bandit', 'Cart Crasher', 'Birdie Boss', 'Par Panda', 'Eagle Eye', 'Divot Duke', 'Chip Champ', 'Fairway Fox', 'Putt Pirate', 'Sand Shark', 'Mulligan Max', 'Bogey Buddy', 'Tee Tornado', 'Hole In One', 'Cart Kid', 'Green Ghost'];
  function random(not) { let n; do { n = PRESETS[Math.floor(Math.random() * PRESETS.length)]; } while (n === not && PRESETS.length > 1); return n; }
  const api = { check, isClean, display, fallback, random, normalize: variants, PRESETS, wordCount: BAD.length };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NameFilter = api;
})(typeof window !== 'undefined' ? window : globalThis);
