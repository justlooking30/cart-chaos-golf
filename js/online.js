'use strict';
// Online 1v1 (#167): "Online match", a remote two-player match on the claude.ai artifact page. Everything here is inert unless the page runs inside the artifact
// runtime (window.claude): outside it (a saved copy, file://, the iOS build) the title entry stays hidden and the game is exactly as before.
//
// How it works. Both players join one named room (ccg-match-<code>) of the runtime's `room` capability. Each swings on their own device with their own physics;
// after every shot the shooter emits it (club, aim, power, accuracy, start / landing / rest / final positions, result, strokes) and the opponent's screen replays
// the ball from start to the reported rest spot. The host is authoritative: it holds the match record M (hole, whose turn, strokes, balls, scores), rebroadcasts
// it after every change and whenever someone joins or asks (`sync`). Whoever is farther from the hole plays next, ties go to the host. Wind and green tilt are seeded
// per hole (wind.js), so both players see the same conditions. Daisy's visits, chases, run-overs, drinks and damage stay on the shooter's own device.
//
// Topics (all need opening to "interact" when the artifact is published): state, shot, cue, sync. Lobby details (nickname, ready, settings) travel as presence.
// Every message is { v: 1, s: sender id, q: sender sequence number, c: code, r: 'h' | 'g', ... }: duplicates and stale ones are ignored, and all numbers are clamped.

const ONL_KEY = 'ccg-online', ONL_ALPHA = 'ABCDEFGHJKMNPRSTWXYZ', ONL_TOPICS = ['state', 'shot', 'cue', 'sync'];
const ONL = {
  avail: 'none',          // 'none' (not on claude.ai: no entry), 'norom' (claude.ai without the room), 'ok'
  root: null, room: null, code: '', role: '', sid: '', gid: '', name: '', view: 'menu', status: '', full: false,
  q: 0, lastQ: Object.create(null), peers: [], conn: true, M: null, slot: '', joinedAt: 0, saved: null,
  rep: null, q2: [], vb: new V3(), vbOn: false, oppGoneAt: 0, afterEnc: false, counted: -1, lastSync: 0, lastShot: null, swing: null, banned: Object.create(null), mismatch: false, prev: null, rm: false,
  unsub: [], msgTimer: 0, cap: { text: '', until: 0 }, cardKey: '', hostWait: 0, here: true, opp: null, seenN: 0, seen: Object.create(null), lastSyncReply: 0, lastStateAt: 0, stateTimer: 0, rejects: 0, pendingShot: null, lastResync: 0, notes: 0, rejectedNow: false, rollback: false, forceNext: 0, removedMe: false, endMs: 60000, exitMs: 300000, stallMs: 120000, heardAt: 0, flood: 0, rate: Object.create(null),
};
const onlIsObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const onlRand = (n, a) => { let s = ''; for (let i = 0; i < n; i++) s += a[Math.floor(Math.random() * a.length)]; return s; };
const onlInt = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? clamp(Math.round(v), lo, hi) : d);
const onlIn = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : -1); // a whole number in range, else -1 (rejected, not bent into range)
const onlR2 = v => Math.round(v * 100) / 100;
const onlOpp = r => (r === 'h' ? 'g' : 'h');
const onlMe = () => (ONL.role === 'host' ? 'h' : 'g');
const onlOn = () => !!(G.online && ONL.M);
ONL.sid = onlRand(10, 'abcdefghjkmnpqrstuvwxyz23456789');

/* ---------------- Names and codes ---------------- */
const ONL_BAD_CH = /[\u0000-\u001F\u007F-\u009F\u00AD\u061C\u180E\u200B-\u200F\u2028-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF\uFFF9-\uFFFB<>&"'`\\]/g; // controls, invisible and bidi characters, and anything that means something in HTML
function onlCleanName(n, uid) { const s = typeof n === 'string' ? n.replace(ONL_BAD_CH, '').trim().slice(0, 12) : ''; return s && NameFilter.isClean(s) ? s : NameFilter.fallback(uid || s || 'x'); }
const onlEsc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]); // showMsg() takes HTML: room text only ever goes through this or textContent
function onlNewCode() { return onlRand(6, ONL_ALPHA); }
function onlCodeIn(v) { const c = String(v || '').toUpperCase().replace(/[^A-Z]/g, ''); return c.length === 6 && [...c].every(ch => ONL_ALPHA.includes(ch)) ? c : ''; }
const onlRoomName = code => 'ccg-match-' + code.toLowerCase();

/* ---------------- Saved session (to rejoin the same code after a reload) ---------------- */
function onlSaveLoad() {
  try { const o = JSON.parse(localStorage.getItem(ONL_KEY) || 'null'); if (!onlIsObj(o) || o.v !== 1) return {}; return o; } catch (e) { return {}; }
}
function onlSaveWrite(patch) {
  try { const o = Object.assign(onlSaveLoad(), { v: 1 }, patch); localStorage.setItem(ONL_KEY, JSON.stringify(o)); } catch (e) {}
}
function onlSession() { // a recent match that can be rejoined: { code, role, gid, name, M? }
  const o = onlSaveLoad(); if (!o.code || !onlCodeIn(o.code) || (o.role !== 'host' && o.role !== 'guest') || typeof o.gid !== 'string' || !(Date.now() - (+o.at || 0) < 4 * 3600e3)) return null; return o;
}
function onlPersist() { if (ONL.code) onlSaveWrite({ code: ONL.code, role: ONL.role, gid: ONL.gid, slot: ONL.slot || '', ob: ONL.opp && ONL.opp.by || '', og: ONL.opp && ONL.opp.gid || '', name: ONL.name, at: Date.now(), M: ONL.M || null }); }
function onlForget() { onlSaveWrite({ code: '', role: '', slot: '', at: 0, M: null }); }

/* ---------------- Availability ---------------- */
async function onlProbe() {
  try { if (!window.claude || typeof window.claude.use !== 'function') return; } catch (e) { return; }
  ONL.avail = 'norom'; onlTitleSync();
  try { const r = await window.claude.use('room'); if (r && typeof r.join === 'function') { ONL.root = r; ONL.avail = 'ok'; } } catch (e) {}
  onlTitleSync();
}

/* ---------------- Match record (the same pure functions run on both devices) ---------------- */
/* One course of 18 holes (#201): a match is a round (len: quick, front9, back9 or full18) and a level. Two-course games sent { course, len: front3 | full9 | quick, diff }: those are still understood (lenFromOld),
   and a Front 9 or Back 9 goes out as Parkland / Cliffside Full 9 (`course`, `len`) next to the new `len2`, so an older game plays the same holes. Full 18 has no old form: an older game cannot read it,
   so the lobby says so and the host cannot start it (presence `pv` is the game's protocol, 2 from this change). */
const ONL_PV = 2;
function onlSet(s) {
  if (!onlIsObj(s) || !DIFFS[s.diff]) return null;
  if (s.len === 'front3' && !s.len2) return null; // an older game's 3-hole match: there is no such round here (the lobby of this game never offers one)
  const len = ROUND_LENS[s.len2] && s.len2 !== 'full9' ? s.len2 : (s.course === 'coast' || s.course === 'parkland') ? lenFromOld(s.len, s.course) : s.len;
  return ROUND_LENS[len] && len !== 'full9' ? { len, diff: s.diff } : null;
}
function onlWireSet(set) { // what an older game can read, plus the new form
  const o = onlSet(set); if (!o) return null; const w = { len2: o.len, diff: o.diff };
  if (o.len === 'front9' || o.len === 'back9') { w.course = o.len === 'back9' ? 'coast' : 'parkland'; w.len = 'full9'; }
  else if (o.len === 'quick' || o.len === 'quickp') { w.course = o.len === 'quickp' ? 'parkland' : 'coast'; w.len = 'quick'; }
  return w;
}
const onlHolesOf = set => QUICK_FIRST[set.len] ? [QUICK_FIRST[set.len]()] : allHoles().slice(roundOff(set.len), roundOff(set.len) + (ROUND_LENS[set.len] || 9));
const onlPar = (M, i) => onlHolesOf(M.set)[i].par;
function onlNewM(set, e, nm) {
  const n = onlHolesOf(set).length;
  return { e, seq: 0, phase: 'play', why: '', set, n, hole: 0, turn: 'h', st: { h: 0, g: 0 }, ball: { h: [0, 0], g: [0, 0] }, done: { h: false, g: false }, sc: { h: new Array(n).fill(null), g: new Array(n).fill(null) }, nm: { h: nm.h, g: nm.g } };
}
function onlDist(M, who) { const h = onlHolesOf(M.set)[M.hole]; return Math.hypot(h.pin[0] - M.ball[who][0], h.pin[1] - M.ball[who][1]); }
function onlTurnOf(M) { // the player farther from the hole plays; a tie goes to the host; nobody once both are done
  if (M.done.h && M.done.g) return null; if (M.done.h) return 'g'; if (M.done.g) return 'h';
  return onlDist(M, 'g') > onlDist(M, 'h') ? 'g' : 'h';
}
function onlPos(p, M, dflt) { // a [x, z] from the wire, clamped to a box round the hole
  const pin = onlHolesOf(M.set)[M.hole].pin;
  if (!Array.isArray(p) || p.length !== 2 || typeof p[0] !== 'number' || typeof p[1] !== 'number' || !isFinite(p[0]) || !isFinite(p[1])) return dflt || null;
  return [onlR2(clamp(p[0], pin[0] - 600, pin[0] + 600)), onlR2(clamp(p[1], -250, pin[1] + 500))];
}
function onlSettle(M) { // both done: record the hole and move on (or end the match); then whose turn
  if (M.phase !== 'play') return;
  if (M.done.h && M.done.g) {
    const par = onlPar(M, M.hole);
    M.sc.h[M.hole] = Math.min(M.st.h, par + 6); M.sc.g[M.hole] = Math.min(M.st.g, par + 6);
    if (matchState(M.sc.h, M.sc.g, M.n).over) M.phase = 'over';
    else { M.hole++; M.st = { h: 0, g: 0 }; M.ball = { h: [0, 0], g: [0, 0] }; M.done = { h: false, g: false }; }
  }
  M.turn = onlTurnOf(M) || 'h';
}
const onlD = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function onlShotOk(M, who, s) { // a shot must be possible from the record: it starts where the ball is, goes no farther than the club can, and only a ball that ends in the cup can be holed. Real play always passes; anything else is ignored (and counted).
  const h = onlHolesOf(M.set)[M.hole], par = h.par, pen = s.res === 'water' || s.res === 'ob' ? 1 : 0, C = CLUBS[s.club], carry = C.carry * (s.club === PUTTER ? 1 : (DIFFS[M.set.diff] || DIFFS.easy).dist);
  // How far a swing of power pw can send the ball, from a sweep of every club, power, level and tee / fairway point on all 18 holes through the real physics (tests/online_1v1.test.js, section reach):
  // about pw x carry (x 1.3 for wind), the roll (a good part of the carry, more at full power), the drop (a ball that comes down lower than it left flies farther by drop / tan(loft)) and a margin.
  let drop = 0; if (G.hole === s.hole && typeof H !== 'undefined' && H) drop = Math.min(27, Math.max(0, heightAt(s.from[0], s.from[1]) - heightAt(s.to[0], s.to[1]))); // (the receiver's own terrain, never a reported drop; for a hole that is not loaded here there is no drop allowance at all: an honest downhill shot that fails is put right by the resync)
  const cot = C.loft > 0 ? Math.min(8, 1 / Math.tan(C.loft * Math.PI / 180)) : 0; let reach = Math.max(.1, s.pw) * carry * 1.3 + clamp(.55 - (s.pw - .5) * 1.2, .12, .55) * carry + 15 + drop * 1.3 * cot; reach = Math.min(reach, 1.5 * carry + 10); if (s.club === PUTTER) reach = G.hole === s.hole && typeof H !== 'undefined' && H && surfAt(s.from[0], s.from[1]) === 'green' ? Math.max(.1, s.pw) * carry * 1.15 + 10 : Math.min(Math.max(.1, s.pw) * carry * 2.5 + 10, carry * 1.45); // a putt on the green rolls about its own distance (the green's tilt is inside the 1.15); anywhere else a slope can double a soft one, but no putt travels farther than about 1.45 x the putter's carry (both checked by the sweep, with putts from rings round every pin) // (a hard cap: even the longest real downhill shots in the sweep are about 1.4 x the carry (the sweep test checks it); roll: a big share of a soft shot's distance, little of a full one's)
  if (s.n < M.st[who] || s.n > M.st[who] + 1 || s.st !== s.n + 1 + pen) return false; // (one missed run-over stroke is allowed for)
  if (onlD(s.from, M.ball[who]) > 8) return false; // (a free drop from a trunk can move the ball a few yards)
  if (onlD(s.from, s.to) > reach || onlD(s.from, s.end) > reach + 10) return false;
  { /* a putt is exempt: it can curve a long way on a slope */ const dx = s.to[0] - s.from[0], dz = s.to[1] - s.from[1]; if (s.club !== PUTTER && Math.hypot(dx, dz) > 12) { const bearing = yawTo(dx, dz), d = Math.abs(((s.yaw - bearing + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI); if (d > (Math.hypot(dx, dz) < 60 ? 1.2 : .8)) return false; } } // the ball goes about where it was aimed: past 60 yd hooks, slices and wind bend it by well under .8 rad (the sweep's worst is .57); a short, soft swing with a big hook or slice ends much farther off the line (worst .86 rad at 40 yd), so under 60 yd the bound is 1.2
  if ((s.res === 'rest' || s.res === 'holed') && onlD(s.to, s.end) > .5) return false;
  if (s.res === 'holed' && (onlD(s.to, h.pin) > 1.5 || onlD(s.end, h.pin) > 1.5)) return false;
  void par; return true;
}
function onlApplyShot(M, who, s) { // true if it changed the record. Stale, out-of-turn or impossible shots change nothing.
  if (M.phase !== 'play' || s.hole !== M.hole || M.done[who] || M.turn !== who) return false;
  if (!onlShotOk(M, who, s)) { if (s.n >= M.st[who]) { ONL.rejectedNow = true; ONL.rejects++; console.debug('online: ignored an impossible shot', who, s.res, s.st); } return false; }
  const par = onlPar(M, M.hole);
  M.st[who] = onlInt(s.st, M.st[who] + 1, Math.min(par + 8, M.st[who] + 3), M.st[who] + 1);
  M.ball[who] = s.end;
  if (s.res === 'holed' || M.st[who] >= par + 6) M.done[who] = true;
  M.seq++; onlSettle(M); return true;
}
function onlApplyStrokes(M, who, hole, st) { // a run-over penalty added after the shot was reported
  if (M.phase !== 'play' || hole !== M.hole || M.done[who] || st !== M.st[who] + 1) return false;
  M.st[who] = st; if (st >= onlPar(M, M.hole) + 6) M.done[who] = true;
  M.seq++; onlSettle(M); return true;
}
function onlSanitizeM(d) { // a whole record from the wire, or null
  if (!onlIsObj(d)) return null; const set = onlSet(d.set); if (!set) return null;
  const n = onlHolesOf(set).length, hole = onlInt(d.hole, 0, n - 1, -1); if (hole < 0 || !onlIsObj(d.st) || !onlIsObj(d.ball) || !onlIsObj(d.done) || !onlIsObj(d.sc) || !onlIsObj(d.nm)) return null;
  const M = { e: onlInt(d.e, 0, 1e9, -1), seq: onlInt(d.seq, 0, 1e9, -1), phase: d.phase === 'over' ? 'over' : 'play', why: d.why === 'ended' || d.why === 'left' ? d.why : '', set, n, hole, turn: 'h', st: {}, ball: {}, done: {}, sc: {}, nm: {} };
  if (M.e < 0 || M.seq < 0) return null;
  for (const w of ['h', 'g']) {
    M.st[w] = onlInt(d.st[w], 0, onlPar(M, hole) + 8, 0); M.ball[w] = onlPos(d.ball[w], M, [0, 0]); M.done[w] = d.done[w] === true;
    M.sc[w] = []; for (let i = 0; i < n; i++) { const v = Array.isArray(d.sc[w]) ? d.sc[w][i] : null; M.sc[w][i] = typeof v === 'number' && isFinite(v) ? onlInt(v, 1, onlPar(M, i) + 6, null) : null; }
    M.nm[w] = onlCleanName(d.nm[w], w);
  }
  M.turn = onlTurnOf(M) || 'h'; return M;
}
function onlSanitizeShot(d, M) { // a shot from the wire, or null
  if (!onlIsObj(d) || !onlIsObj(M)) return null;
  const inr = onlIn; // (the hole, the stroke it was and the club must be real: they are rejected, not bent into range; strokes and positions are clamped)
  const s = { hole: inr(d.hole, 0, M.n - 1), n: inr(d.n, 0, 40), club: inr(d.club, 0, PUTTER), res: ['rest', 'water', 'ob', 'holed'].includes(d.res) ? d.res : '', st: onlInt(d.st, 1, 40, -1) };
  if (s.hole < 0 || s.n < 0 || s.club < 0 || !s.res || s.st < 0) return null;
  s.yaw = typeof d.yaw === 'number' && isFinite(d.yaw) ? d.yaw : 0; s.pw = typeof d.pw === 'number' && isFinite(d.pw) ? clamp(d.pw, 0, 1) : 0; s.ac = typeof d.ac === 'number' && isFinite(d.ac) ? clamp(d.ac, -1, 1) : 0;
  const probe = Object.assign({}, M, { hole: s.hole }); // (positions are boxed round the hole the shot was played on)
  s.from = onlPos(d.from, probe); s.to = onlPos(d.to, probe); s.end = onlPos(d.end, probe); s.land = d.land ? onlPos(d.land, probe) : null;
  if (!s.from || !s.to || !s.end) return null; return s;
}
const onlRel = (sc, n) => { let s = 0; const hs = onlHolesOf(ONL.M.set); for (let i = 0; i < n; i++) if (sc[i] != null) s += sc[i] - hs[i].par; return s; };

/* ---------------- Transport ---------------- */
function onlErr(e) { const c = e && (e.code || e.message); ONL.status = c === 'rate_limited' ? 'Too many messages: slowing down…' : c === 'not_permitted' ? 'This game page has not opened online play yet.' : 'The connection hiccuped. Trying again…'; onlRender(); }
function onlSend(topic, body) {
  const r = ONL.room; if (!r || !ONL.role) return null;
  const msg = Object.assign({}, body, { v: 1, s: ONL.sid, q: ++ONL.q, c: ONL.code, r: onlMe() }); // (the envelope wins: a resent shot gets a fresh sequence number)
  try { const p = r.emit(topic, msg); if (p && p.catch) p.catch(onlErr); } catch (e) { onlErr(e); }
  return msg;
}
function onlPresence(patch) { try { const p = ONL.room && ONL.room.presence(patch); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
function onlPeerList() { try { return ONL.room ? Array.from(ONL.room.peers() || []) : []; } catch (e) { return []; } }
function onlPres() { // everyone's presence, as clean records. peer / by come from the runtime (never from the sender's own claims); role, gid, sid and at are only what a peer says about itself
  const out = []; for (const p of onlPeerList()) { const x = p && p.presence; if (!p || typeof p.peer !== 'string' || !onlIsObj(x) || (x.role !== 'host' && x.role !== 'guest') || typeof x.sid !== 'string' || typeof x.gid !== 'string') continue;
    if (!ONL.seen[p.peer]) { if (Object.keys(ONL.seen).length > 40) ONL.seen = Object.create(null); ONL.seen[p.peer] = ++ONL.seenN; }
    out.push({ peer: p.peer.slice(0, 64), by: typeof p.by === 'string' ? p.by.slice(0, 64) : '', sid: x.sid.slice(0, 24), gid: x.gid.slice(0, 24), role: x.role, name: onlCleanName(x.name, x.gid), ready: x.ready === true, fam: x.fam === true, rm: x.rm === true, at: onlInt(x.at, 0, 4e12, 0), g: typeof x.g === 'string' ? x.g.slice(0, 24) : '', set: onlSet(x.set), pv: onlInt(x.pv, 1, 99, 1), bn: Array.isArray(x.bn) ? x.bn.filter(v => typeof v === 'string').slice(0, 8).map(v => v.slice(0, 70)) : [], sq: onlInt(x.sq, 0, 1e9, 0), e: onlInt(x.e, 0, 1e9, 0), me: p.isMe === true && x.sid === ONL.sid, first: ONL.seen[p.peer] }); }
  return out;
}
const onlByFirst = (a, b) => a.first - b.first; // who the runtime showed us first (a local count: nobody can claim to be earlier)
function onlHostP() { // the pinned host, else the first host claimant seen
  const l = onlPres().filter(p => p.role === 'host' && !p.me); if (ONL.role === 'guest' && ONL.opp) return l.find(p => p.peer === ONL.opp.peer) || null;
  return l.sort(onlByFirst)[0] || null;
}
function onlGuestP() { // the guest in the slot: the pinned peer (host side), or me
  if (ONL.role === 'guest') return onlPres().find(p => p.me) || null;
  return ONL.opp ? onlPres().find(p => p.peer === ONL.opp.peer && p.role === 'guest') || null : null;
}
const onlOppP = () => (ONL.role === 'host' ? onlGuestP() : onlHostP());
const onlOppName = () => (ONL.M ? ONL.M.nm[onlOpp(onlMe())] : (onlOppP() || {}).name || 'Friend');
function onlMyPresence(extra) {
  const base = { pv: ONL_PV, sid: ONL.sid, role: ONL.role, gid: ONL.gid, name: ONL.name, ready: !!ONL.ready, fam: famOn(), rm: !!ONL.rm, at: ONL.joinedAt };
  if (ONL.role === 'host') Object.assign(base, { bn: Object.keys(ONL.banned).slice(-8), g: ONL.slot || null, set: onlWireSet(ONL.set), sq: ONL.M ? ONL.M.seq : 0, e: ONL.M ? ONL.M.e : 0 });
  onlPresence(Object.assign(base, extra || {}));
}
function onlRecv(topic, m) {
  const d = m && m.data; if (!onlIsObj(d) || d.v !== 1 || d.c !== ONL.code || !ONL.role || ONL.full || typeof m.peer !== 'string' || m.peer.length > 64) return;
  const peer = m.peer, by = typeof m.by === 'string' ? m.by : '';
  if (m.isMe === true && m.sameTab === true) return; // my own echo
  // Identity is the runtime's peer (and by), pinned when the match is set up: a message is heard only from the other player's pinned peer. Self-asserted sid / role / gid never decide trust.
  if (!ONL.opp) { // (the guest before the first record: only the first host claimant seen, and only a `state`)
    if (ONL.role !== 'guest' || topic !== 'state') return; const hp = onlPres().filter(p => p.role === 'host' && !p.me).sort(onlByFirst)[0]; if (!hp || hp.peer !== peer) return; ONL.opp = { peer, by, gid: hp.gid };
  } else if (ONL.opp.peer !== peer) return;
  if (!Number.isInteger(d.q) || d.q < 0 || d.q > 1e9) return;
  { const now = performance.now(), r = ONL.rate[peer] || (ONL.rate[peer] = { t: now, n: 30 }); r.n = Math.min(30, r.n + (now - r.t) / 1000 * 8); r.t = now; // at most about 8 messages a second from the other player (a burst of 30), the rest is dropped
    if (r.n < 1) { ONL.flood++; return; } r.n--; }
  try { if (JSON.stringify(d).length > 4096) return; } catch (e) { return; }
  if (d.q <= (ONL.lastQ[peer] === undefined ? -1 : ONL.lastQ[peer])) return; // a duplicate or an old one
  ONL.lastQ[peer] = d.q; ONL.heardAt = performance.now();
  try {
    if (topic === 'state') onlOnState(d); else if (topic === 'shot') onlOnShot(d, ONL.role === 'host' ? 'g' : 'h'); else if (topic === 'cue') onlOnCue(d, ONL.role === 'host' ? 'g' : 'h'); else if (topic === 'sync') onlOnSync(d);
  } catch (e) { console.error('online', e); }
}
function onlSendState() { // (coalesced: at most about 4 full records a second, the last one always goes out)
  if (ONL.role !== 'host' || !ONL.M) return; const now = performance.now(), wait = 250 - (now - ONL.lastStateAt);
  if (wait > 0) { if (!ONL.stateTimer) ONL.stateTimer = setTimeout(() => { ONL.stateTimer = 0; onlSendState(); }, wait); return; }
  ONL.lastStateAt = now; onlSend('state', { m: Object.assign({}, ONL.M, { set: onlWireSet(ONL.M.set) }) }); onlMyPresence();
}
function onlAskSync() { if (ONL.role !== 'guest' || ONL.full) return; const now = performance.now(); if (now - ONL.lastSync < 1200) return; ONL.lastSync = now; onlSend('sync', { e: ONL.M ? ONL.M.e : 0, seq: ONL.M ? ONL.M.seq : 0 }); }

function onlOnSync(d) { // the guest asks for the record: answered at most once every 1.5 s
  if (ONL.role !== 'host') return; const now = performance.now(); if (now - ONL.lastSyncReply < 1500) return; ONL.lastSyncReply = now;
  onlSendState();
}
function onlLacksMyShot(M) { // the host's record is at the same number as mine but does not hold my unacknowledged shot (a host that reloaded while I shot restarts one above its saved record, which is where my own count had got to): the shot must be sent again
  const ps = ONL.pendingShot; return !!ps && (M.hole < ps.hole || (M.hole === ps.hole && M.st[onlMe()] < ps.st));
}
function onlOnState(d) { // the host's record (guest side)
  if (ONL.role !== 'guest') return; const M = onlSanitizeM(d.m); if (!M) return;
  if (ONL.pendingShot && ONL.M && M.e === ONL.M.e && (M.hole !== ONL.pendingShot.hole || M.st[onlMe()] >= ONL.pendingShot.st || M.phase === 'over')) ONL.pendingShot = null; // (the record has my shot: acknowledged)
  { const ps = ONL.pendingShot, me = onlMe(), old = ONL.M; // a rewind is honoured only for my own shot that the record does not have yet, and only inside the same hole with nothing finished moved back
    if (ONL.forceNext && performance.now() - ONL.forceNext < 5000 && ps && old && M.e === old.e && M.hole === old.hole && M.hole === ps.hole && M.phase === old.phase && old.st[me] >= ps.st && M.st[me] < ps.st && JSON.stringify(M.sc) === JSON.stringify(old.sc) && onlOwnOk(old, M, me)) { ONL.forceNext = 0; ONL.pendingShot = null; ONL.M = M; ONL.rollback = true; onlPersist(); return; } } // (the host refused my last shot: take its record, which can only be behind mine)
  if (ONL.M && (M.e < ONL.M.e || (M.e === ONL.M.e && M.seq <= ONL.M.seq))) { if (M.e === ONL.M.e && (M.seq < ONL.M.seq || (M.seq === ONL.M.seq && onlLacksMyShot(M))) && (ONL.lastShot || (ONL.pendingShot && ONL.pendingShot.cue)) && performance.now() - (ONL.resentAt || 0) > 1500) { ONL.resentAt = performance.now(); if (ONL.pendingShot && ONL.pendingShot.cue) onlSend('cue', { k: 'runover', hole: ONL.pendingShot.hole, st: ONL.pendingShot.st }); else onlSend('shot', ONL.lastShot); } return; } // (ahead of the host: my last shot may not have got there)
  if (M.phase === 'over' && !G.online) return; // (a match that is already finished: nothing to join)
  if (M.e > (ONL.M ? ONL.M.e + 3 : 50) || M.seq > (ONL.M && ONL.M.e === M.e ? ONL.M.seq + 400 : 2000)) return; // (a record that jumps far ahead is not a real one: it would lock out the real host)
  if (ONL.M ? (ONL.M.e !== M.e && !(ONL.M.phase === 'over' && !ONL.M.why && M.e === ONL.M.e + 1 && onlIsFresh(M) && JSON.stringify(M.set) === JSON.stringify(ONL.M.set))) : (!ONL.restoring && !onlIsFresh(M))) { ONL.mismatch = true; ONL.status = 'Score mismatch, match paused'; return; } // (a new match is only ever an empty one, right after a finished match or at the start)
  if (ONL.M && ONL.M.e === M.e && (!onlOwnOk(ONL.M, M, onlMe()) || !onlNoRegress(ONL.M, M, onlMe()))) { ONL.mismatch = true; ONL.status = 'Score mismatch, match paused'; return; } // the host may not rewrite what I played
  const fresh = !ONL.M || ONL.M.e !== M.e;
  if (ONL.pendingShot && (M.e !== (ONL.M ? ONL.M.e : M.e) || M.hole !== ONL.pendingShot.hole || M.st[onlMe()] >= ONL.pendingShot.st || M.phase === 'over')) ONL.pendingShot = null;
  ONL.M = M; ONL.status = ''; onlPersist();
  if (!G.online || fresh) onlBeginLocal(); else onlChanged();
}
const onlIsFresh = M => M.phase === 'play' && M.hole === 0 && !M.why && M.st.h === 0 && M.st.g === 0 && !M.done.h && !M.done.g && M.sc.h.every(v => v == null) && M.sc.g.every(v => v == null) && M.ball.h[0] === 0 && M.ball.h[1] === 0 && M.ball.g[0] === 0 && M.ball.g[1] === 0; // exactly what onlNewM makes
function onlOwnOk(old, M, me) { // my own strokes, finished holes, done flag and ball are what I played: a record may lag behind me (a lost message) but never say more than I did
  if (JSON.stringify(M.set) !== JSON.stringify(old.set)) return false; // the course, round and level never change inside a match
  for (let i = 0; i < old.n; i++) if (M.sc[me][i] != null && M.sc[me][i] !== old.sc[me][i]) return false;
  if (M.hole > old.hole && !old.done[me]) return false;
  if (M.hole === old.hole) { if (M.st[me] > old.st[me]) return false; if (M.done[me] && !old.done[me]) return false; if (M.st[me] === old.st[me] && onlD(M.ball[me], old.ball[me]) > .05) return false; }
  return true;
}
function onlNoRegress(old, M, me) { // a newer record may not hold less of my own play than I have (only my one unacknowledged shot can be undone, and that goes through the rewind above)
  for (let i = 0; i < old.n; i++) if (old.sc[me][i] != null && M.sc[me][i] == null) return false;
  if (M.hole < old.hole) return false;
  if (M.hole === old.hole && !(ONL.pendingShot && ONL.pendingShot.hole === M.hole)) { if (M.st[me] < old.st[me] || (old.done[me] && !M.done[me])) return false; }
  return true;
}
function onlOnShot(d, who) { // the other player's shot: record it and queue the replay
  const M = ONL.M; if (!M) return; const s = onlSanitizeShot(d, M); if (!s) return;
  ONL.rejectedNow = false; const ok = onlApplyShot(M, who, s);
  if (!ok) { if (ONL.rejectedNow && ONL.role === 'host' && performance.now() - ONL.lastResync > 1500) { ONL.lastResync = performance.now(); onlSend('cue', { k: 'resync' }); onlSendState(); } return; } // (at most one resync every 1.5 s, like sync: a guest spamming bad shots cannot flood the host) // (an impossible shot: the shooter is told to go back to the agreed spot)
  ONL.q2.push({ who, s, hole: s.hole }); if (ONL.q2.length > 6) ONL.q2.shift();
  onlPersist(); if (ONL.role === 'host') onlSendState();
}
function onlOnCue(d, who) {
  if (d.k === 'resync' && who === 'h') { ONL.forceNext = performance.now(); return; }
  if (d.k === 'removed' && who === 'h') { const was = G.online; onlLeave(true); if (was) backToTitle(); ONL.status = 'The host removed you from the match.'; ONL.view = 'menu'; onlOpen(); return; } // (in the lobby or mid-match)
  const M = ONL.M; if (!M || typeof d.k !== 'string') return; const n = onlOppName();
  const fam = famOn() && (d.k === 'chase' || d.k === 'runover'); // a Family player never sees chase or run-over content, whatever the other side sends: each client words its own captions from enums
  if (d.k === 'runover') { const hole = onlIn(d.hole, 0, M.n - 1), st = onlIn(d.st, 1, 40); if (onlApplyStrokes(M, who, hole, st)) { onlPersist(); if (ONL.role === 'host') onlSendState(); } if (!fam) onlCaption(`${n} got run over! +1`); }
  else if (d.k === 'chase') { if (!fam) onlCaption(`Daisy is chasing ${n}!`); }
  else if (d.k === 'cheer') onlCaption(`Daisy is cheering for ${n}`);
  else if (d.k === 'pep') onlCaption(`Daisy is cheering ${n} up`);
  else if (d.k === 'left' && M.phase === 'over' && !M.why) { M.why = 'left'; onlPersist(); if (G.state === 'card') onlCard(true); }
  else if (d.k === 'left' && M.phase === 'play') { M.phase = 'over'; M.why = 'left'; M.seq++; onlPersist(); if (ONL.role === 'host') onlSendState(); onlChanged(); }
}
function onlCaption(text) { ONL.cap.text = text; ONL.cap.until = performance.now() + 5000; if (G.state === 'onl') showMsg(onlEsc(text), '', 2.8); }

/* ---------------- Room: join, peers, connection ---------------- */
async function onlJoin(role, code, restore) {
  if (ONL.avail !== 'ok') return false;
  await onlDropRoom();
  ONL.role = role; ONL.code = code; ONL.full = false; ONL.status = 'Connecting…'; ONL.q = 0; ONL.lastQ = Object.create(null); ONL.joinedAt = Date.now(); ONL.ready = false; ONL.rm = false; ONL.M = null; ONL.q2 = []; ONL.rep = null; ONL.oppGoneAt = 0; ONL.opp = restore ? { peer: '', by: restore.by || '', gid: restore.gid || '' } : null; ONL.restoring = !!restore; ONL.seen = Object.create(null); ONL.rate = Object.create(null); ONL.hostPeer = '';
  if (!ONL.gid) ONL.gid = onlRand(12, 'abcdefghjkmnpqrstuvwxyz23456789');
  if (role === 'host') { ONL.slot = ''; ONL.set = ONL.set || { len: TITLE_LENS[G.len] ? G.len : 'front9', diff: DIFFS[G.diff] ? G.diff : 'easy' }; }
  ONL.view = 'lobby'; onlRender();
  try {
    const room = await ONL.root.join(onlRoomName(code)); if (!room) throw new Error('no room');
    ONL.room = room;
    for (const t of ONL_TOPICS) { const u = room.on(t, m => onlRecv(t, m), onlErr); if (typeof u === 'function') ONL.unsub.push(u); }
    if (typeof room.onPeers === 'function') { const u = room.onPeers(() => onlPeersChanged()); if (typeof u === 'function') ONL.unsub.push(u); }
    ONL.conn = typeof room.connected === 'function' ? room.connected() !== false : true;
    if (typeof room.onConnection === 'function') { const u = room.onConnection(c => onlConnection(c)); if (typeof u === 'function') ONL.unsub.push(u); }
    onlMyPresence(); ONL.status = role === 'host' ? '' : 'Looking for the match…';
    clearInterval(ONL.poll); ONL.poll = setInterval(onlPoll, 2500);
    if (role === 'guest') { ONL.guestWait = setTimeout(() => { if (ONL.role === 'guest' && !onlHostP() && !ONL.M) { ONL.status = 'No match with that code yet. Ask your friend to host, or check the code.'; onlRender(); } }, 7000); onlAskSync(); }
    onlRender(); return true;
  } catch (e) { ONL.status = e && e.code === 'not_permitted' ? 'This game page has not opened online play yet.' : 'Could not connect. Check your connection and try again.'; ONL.role = ''; ONL.code = ''; ONL.room = null; ONL.view = 'menu'; onlRender(); return false; }
}
function onlPoll() { // a guest that is behind the host (a lost message, a late join) asks again
  if (ONL.role !== 'guest' || ONL.full || !ONL.room) return; const hp = onlHostP(); if (!hp) return;
  if ((!ONL.M && hp.e > 0) || (ONL.M && (hp.e > ONL.M.e || (hp.e === ONL.M.e && hp.sq > ONL.M.seq)))) onlAskSync();
}
async function onlDropRoom() {
  clearTimeout(ONL.guestWait); clearInterval(ONL.poll); for (const u of ONL.unsub.splice(0)) { try { u(); } catch (e) {} }
  const r = ONL.room; ONL.room = null;
  if (r) { try { await r.presence({ sid: null, role: null, gid: null, name: null, ready: null, fam: null, rm: null, at: null, g: null, set: null, sq: null, e: null }); } catch (e) {} try { if (typeof r.leave === 'function') await r.leave(); } catch (e) {} }
}
function onlConnection(c) {
  const was = ONL.conn; ONL.conn = c !== false; if (!ONL.conn) { ONL.lostAt = performance.now(); return; }
  if (!was) { onlMyPresence(); if (ONL.role === 'host') onlSendState(); else onlAskSync(); } // back online: say so, and resync
}
function onlPin(p) { ONL.opp = { peer: p.peer, by: p.by, gid: p.gid }; delete ONL.lastQ[p.peer]; delete ONL.rate[p.peer]; onlPersist(); }
function onlCandidate(claim, playing) {
  claim = claim.slice(); // who may take the other player's place: while a match runs only the same player (same runtime user id, or without one the same self-declared id once the old tab is gone); in the lobby the first one seen
  claim = claim.filter(p => !ONL.banned[p.peer] && !(p.by && ONL.banned['by:' + p.by])); // (a removed player does not come back)
  if (!ONL.opp) return claim[0] || null;
  if (playing) return claim.find(p => ONL.opp.by ? p.by === ONL.opp.by : ONL.restoring && !!ONL.opp.gid && p.gid === ONL.opp.gid) || null; // (mid-match, a seat is never handed to a peer without a runtime user id; only my own reload may find the other player again by their id)
  return claim[0] || null;
}
function onlPeersChanged() {
  if (!ONL.room) return; const pres = onlPres(), playing = ONL.restoring || (!!ONL.M && ONL.M.phase === 'play');
  if (ONL.role === 'host') { // the guest slot: the first friend the runtime showed us keeps it; a reload gets it back only as the same player
    const claim = pres.filter(p => p.role === 'guest' && !p.me).sort(onlByFirst), here = ONL.opp && claim.some(p => p.peer === ONL.opp.peer);
    if (!here) { const c = onlCandidate(claim, playing); if (c) { onlPin(c); ONL.slot = c.gid; onlMyPresence(); if (ONL.M) { onlSendState(); } } else if (!playing && ONL.opp) { ONL.opp = null; ONL.slot = ''; onlMyPresence(); } }
    onlRematchCheck();
  } else if (ONL.role === 'guest') {
    const claim = pres.filter(p => p.role === 'host' && !p.me).sort(onlByFirst), here = ONL.opp && claim.some(p => p.peer === ONL.opp.peer);
    if (!here) { const c = onlCandidate(claim, playing); if (c) { onlPin(c); ONL.hostPeer = ''; } }
    { const hp0 = onlHostP(), me0 = pres.find(p => p.me); ONL.removedMe = !!(hp0 && me0 && (hp0.bn.includes(me0.peer) || (me0.by && hp0.bn.includes('by:' + me0.by)))); if (ONL.removedMe) ONL.status = "You can't rejoin this match."; }
    const hp = onlHostP(); if (hp && !ONL.full) { clearTimeout(ONL.guestWait); if (ONL.status.startsWith('Looking') || ONL.status.startsWith('No match')) ONL.status = ''; }
    if (hp && hp.g && hp.g !== ONL.gid && pres.some(p => p.role === 'guest' && p.gid === hp.g && !p.me)) { if (!ONL.full) { ONL.full = true; ONL.status = 'This match is full: two players are already in. Try another code.'; onlPresence({ role: null, sid: null, gid: null, name: null, ready: null }); setTimeout(onlDropRoom, 0); } }
    if (hp && hp.peer !== ONL.hostPeer) { ONL.hostPeer = hp.peer; ONL.lastSync = 0; if (!ONL.full) onlAskSync(); } // a (re)joining host: ask for its record
    else if (hp && ((!ONL.M && hp.e > 0) || (ONL.M && (hp.e > ONL.M.e || (hp.e === ONL.M.e && hp.sq > ONL.M.seq))))) onlAskSync(); // the host is ahead of me: a message was lost
    if (!hp) ONL.hostPeer = '';
  }
  onlRender();
}

/* ---------------- Lobby UI ---------------- */
const onlEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const ONL_LENS = { quick: 'Quick', front9: 'Front 9', back9: 'Back 9', full18: 'Full 18' }, ONL_DIFFS = { easy: 'Easy', normal: 'Normal', pro: 'Pro' };
function onlSheet() { return $('onlSheet'); }
function onlTitleSync() {
  const b = $('onlineBtn'); if (!b) return;
  b.hidden = ONL.avail === 'none'; b.disabled = ONL.avail !== 'ok';
  b.querySelector('small').textContent = ONL.avail === 'ok' ? 'Play a friend · 1 v 1' : 'Online play works in the shared game page';
  b.title = ONL.avail === 'ok' ? 'Play a friend online: host a match or join with a code' : 'Online play works in the shared game page. Sign in to Claude and open the game there.';
}
function onlOpen() {
  if (ONL.avail !== 'ok') return; const o = onlSession(), me = ONL.name || (o && o.name) || NameFilter.random();
  ONL.name = ONL.name || me; ONL.gid = ONL.gid || (o && o.gid) || ''; ONL.saved = o;
  if (!ONL.role) ONL.view = 'menu'; onlSheet().classList.remove('hidden'); onlRender(); openSheet('onlSheet');
}
function onlNameOk() { const el = $('onlName'); const v = el ? el.value.trim() : ONL.name; if (!NameFilter.check(v).ok) { ONL.status = 'Pick a nickname with 3 to 12 letters (kept friendly).'; onlRender(); const e2 = $('onlName'); if (e2) e2.focus(); return false; } ONL.name = v; return true; }
function onlRender() {
  const sh = onlSheet(); if (!sh || sh.classList.contains('hidden')) return; const panel = sh.querySelector('.panel'), focusId = document.activeElement && document.activeElement.id; const nameVal = $('onlName') ? $('onlName').value : ONL.name, codeVal = $('onlCode') ? $('onlCode').value : '';
  panel.textContent = ''; panel.append(onlEl('h2', null, 'Play a friend online'));
  const status = onlEl('p', 'sub onlStatus', ONL.status); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  if (ONL.view === 'menu') {
    panel.append(onlEl('p', 'sub', 'A 1 v 1 match: you each swing on your own screen and watch the other\'s ball. You both need to be signed in to Claude and invited to this game page.'));
    const nameRow = onlEl('div', 'voiceRow'); const lab = onlEl('label', null, 'Your nickname'); lab.htmlFor = 'onlName'; const inp = onlEl('input'); inp.id = 'onlName'; inp.type = 'text'; inp.maxLength = 12; inp.autocomplete = 'off'; inp.value = nameVal || ONL.name; nameRow.append(lab, inp); panel.append(nameRow);
    panel.append(status);
    const host = onlEl('button', 'go', 'Host a match'); host.id = 'onlHost'; host.type = 'button'; host.onclick = async () => { if (!onlNameOk()) return; ONL.gid = ONL.gid || ''; await onlHostNew(); };
    const join = onlEl('button', 'go alt', 'Join with a code'); join.id = 'onlJoinGo'; join.type = 'button'; join.onclick = () => { if (!onlNameOk()) return; ONL.view = 'join'; ONL.status = ''; onlRender(); const c = $('onlCode'); if (c) c.focus(); };
    panel.append(host, join);
    if (ONL.saved) { const re = onlEl('button', 'go alt', `Rejoin match ${ONL.saved.code}`); re.id = 'onlRejoin'; re.type = 'button'; re.onclick = () => onlRejoin(); panel.append(re); }
  } else if (ONL.view === 'join') {
    panel.append(onlEl('p', 'sub', 'Enter the 6-letter code your friend sent you.'));
    const row = onlEl('div', 'voiceRow'); const lab = onlEl('label', null, 'Match code'); lab.htmlFor = 'onlCode'; const inp = onlEl('input'); inp.id = 'onlCode'; inp.type = 'text'; inp.maxLength = 10; inp.autocomplete = 'off'; inp.setAttribute('autocapitalize', 'characters'); inp.value = codeVal; inp.className = 'onlCodeIn'; row.append(lab, inp); panel.append(row, status);
    const go = onlEl('button', 'go', 'Join'); go.id = 'onlJoin'; go.type = 'button'; go.onclick = async () => { const c = onlCodeIn($('onlCode').value); if (!c) { ONL.status = 'The code is 6 letters, like KPDMRT.'; onlRender(); $('onlCode').focus(); return; } ONL.status = ''; await onlJoin('guest', c); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') go.click(); });
    const back = onlEl('button', 'go alt', 'Back'); back.type = 'button'; back.onclick = () => { ONL.view = 'menu'; ONL.status = ''; onlRender(); };
    panel.append(go, back);
  } else onlRenderLobby(panel, status);
  const waiting = ONL.role === 'guest' && ONL.view === 'lobby' && !ONL.full && !onlHostP();
  const close = onlEl('button', 'go alt sheetClose', ONL.role ? (waiting ? 'Cancel' : 'Leave') : 'Close'); close.type = 'button'; close.id = 'onlClose'; close.onclick = () => { if (ONL.role) onlLeave(); else closeSheets(); }; (panel.querySelector('.onlFoot') || panel).append(close);
  if (focusId) { const f = document.getElementById(focusId); if (f && f !== document.activeElement) try { f.focus({ preventScroll: true }); } catch (e) {} }
}
function onlRenderLobby(panel, status) {
  if (ONL.full) { panel.append(onlEl('p', 'sub', 'Code ' + ONL.code), status); return; }
  const hp = onlHostP(), gp = onlGuestP(), host = ONL.role === 'host', S = host ? ONL.set : (hp && hp.set) || null, ready = host ? ONL.ready : ONL.ready;
  const wrap = onlEl('div', 'onlLobby'), main = onlEl('div', 'onlMain'); const foot = onlEl('div', 'onlFoot'); wrap.append(main); panel.append(wrap); // (main: players and settings; foot: the buttons. Short landscape screens set them side by side)
  const codeBox = onlEl('div', 'onlCodeBox'); codeBox.append(onlEl('span', 'sub', host ? 'Share this code with your friend' : 'Match code'), onlEl('b', 'onlCode', ONL.code)); codeBox.firstChild.id = 'onlCodeLbl'; codeBox.querySelector('b').id = 'onlCodeShown'; main.append(codeBox);
  if (!host && !hp) { const sp = onlEl('div', 'onlWait'); const ring = onlEl('i', 'onlSpin'); ring.id = 'onlSpin'; ring.setAttribute('aria-hidden', 'true'); sp.append(ring, status); main.append(sp); return; } // (looking for the match: a spinner, and the button below says Cancel)
  if (host) { const cp = onlEl('button', 'go alt', 'Copy invite'); cp.type = 'button'; cp.id = 'onlCopy'; cp.onclick = () => onlCopy(cp); foot.append(cp); }
  const list = onlEl('div', 'onlPlayers'); list.id = 'onlPlayers';
  const row = (p, label, fallback) => { const r = onlEl('div', 'onlPlayer' + (p ? '' : ' empty')); r.append(onlEl('span', 'onlWho', p ? p.name : fallback), onlEl('small', 'onlTag', p ? `${label} · ${p.fam ? 'Family' : 'Full chaos'}` : ''), onlEl('b', 'onlRdy' + (p && p.ready ? ' on' : ''), p ? (p.ready ? 'Ready ✓' : 'Not ready') : '')); return r; };
  const me = onlPres().find(p => p.me); const mine = me || { name: ONL.name, ready: ONL.ready, fam: famOn() };
  list.append(row(host ? mine : hp, 'Host', 'Waiting for the host…'), row(host ? gp : mine, 'Guest', 'Waiting for a friend…')); main.append(list);
  const setRow = (label, key, opts) => { const r = onlEl('div', 'segRow'); r.append(onlEl('span', 'segLabel', label)); const seg = onlEl('div', 'seg'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', label);
    for (const k of Object.keys(opts)) { const b = onlEl('button', S && S[key] === k ? 'on' : '', opts[k]); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', S && S[key] === k ? 'true' : 'false'); b.dataset.k = k; b.disabled = !host; if (host) b.onclick = () => { ONL.set[key] = k; ONL.ready = false; onlMyPresence(); onlRender(); }; seg.append(b); }
    r.append(seg); return r; };
  if (S) { main.append(onlEl('p', 'sub', host ? 'You choose the round and level; your friend\'s game follows.' : 'The host chooses the round and level; your game follows.')); main.append(setRow('Round', 'len', ONL_LENS), setRow('Level', 'diff', ONL_DIFFS)); if (host && gp && gp.pv < ONL_PV && S && S.len === 'full18') main.append(onlEl('p', 'sub onlHint', 'Your friend\'s game is older and cannot play Full 18. Choose Front 9 or Back 9, or ask them to reload the game.')); else if (!host && hp && hp.pv < ONL_PV) main.append(onlEl('p', 'sub onlHint', 'The host\'s game is older. You will play its round as Front 9 or Back 9 of the one course.')); }
  main.append(status);
  wrap.append(foot); // (Ready, Start and Leave stay in view at any text size)
  const rd = onlEl('button', ready ? 'go alt' : 'go', ready ? 'Not ready' : 'Ready'); rd.type = 'button'; rd.id = 'onlReady'; rd.setAttribute('aria-pressed', ready ? 'true' : 'false'); rd.disabled = ONL.full || ONL.removedMe || (!host && !hp); rd.onclick = () => { ONL.ready = !ONL.ready; onlMyPresence(); onlRender(); }; foot.append(rd);
  if (host && gp) { const kk = onlEl('button', 'go alt', 'Remove player'); kk.type = 'button'; kk.id = 'onlKick'; kk.onclick = () => onlKick(); foot.append(kk); }
  if (host) { const ok = !!gp && gp.ready && ONL.ready && !(gp.pv < ONL_PV && ONL.set && ONL.set.len === 'full18'); const st = onlEl('button', 'go', 'Start match'); st.type = 'button'; st.id = 'onlStart'; st.disabled = !ok; st.onclick = () => onlHostStart(); foot.append(st); if (!ok) foot.append(onlEl('p', 'sub onlHint', gp ? 'Both of you press Ready, then start.' : 'Waiting for your friend to join.')); }
  else if (!ONL.full) foot.append(onlEl('p', 'sub onlHint', 'Press Ready. The host starts the match.'));
}
function onlCopy(btn) {
  const line = `Join my Cart Chaos Golf match! Open the game page, tap Online match, then Join, and enter the code ${ONL.code}.`;
  const done = ok => { btn.textContent = ok ? 'Copied ✓' : 'Select and copy: ' + line; if (!ok) ONL.status = line; setTimeout(() => { if (btn.isConnected) btn.textContent = 'Copy invite'; }, 2500); };
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(line).then(() => done(true), () => done(false)); return; } } catch (e) {}
  done(false);
}
async function onlHostNew() {
  for (let i = 0; i < 4; i++) {
    const code = onlNewCode(); if (!(await onlJoin('host', code))) return;
    await new Promise(r => setTimeout(r, ONL.hostWait || 1200)); // is someone already hosting this code?
    const others = onlPres().filter(p => p.role === 'host' && !p.me); if (!others.length) { onlPersist(); return; }
    await onlDropRoom(); ONL.role = ''; ONL.code = '';
  }
  ONL.status = 'Could not find a free code. Try again.'; ONL.view = 'menu'; onlRender();
}
async function onlRejoin() {
  const o = ONL.saved; if (!o) return; ONL.name = onlCleanName(o.name, o.gid); ONL.gid = o.gid;
  const ok = await onlJoin(o.role, o.code, { by: o.ob, gid: o.og }); if (!ok) return;
  if (o.role === 'host') {
    const hm = onlSanitizeM(o.M); if (hm && hm.phase === 'play') { hm.seq += 1; ONL.M = hm; ONL.slot = typeof o.slot === 'string' ? o.slot : ''; ONL.restoring = false; onlMyPresence(); onlBeginLocal(); }
  }
}
function onlKick() { // the host removes the other player (lobby or match): they are told politely, and cannot come back to this code
  if (ONL.role !== 'host' || !ONL.opp) return; const o = ONL.opp; onlSend('cue', { k: 'removed' });
  ONL.banned[o.peer] = true; if (o.by) ONL.banned['by:' + o.by] = true; ONL.opp = null; ONL.slot = ''; ONL.q2 = [];
  if (ONL.M && ONL.M.phase === 'play') { onlEndMatch(); } ONL.ready = false; onlMyPresence(); onlPeersChanged(); onlRender();
}
function onlHostStart() {
  if (ONL.role !== 'host') return; const gp = onlGuestP(); if (!gp || !gp.ready || !ONL.ready) return;
  const set = onlSet(ONL.set); if (!set) return; ONL.rm = false;
  const e = (ONL.M ? ONL.M.e : 0) + 1; ONL.M = onlNewM(set, e, { h: ONL.name, g: gp.name }); ONL.slot = gp.gid; ONL.counted = -1; onlMyPresence(); onlPersist(); onlSendState(); onlBeginLocal();
}
function onlRematchCheck() { // both asked for a rematch: the host starts it
  if (ONL.role !== 'host' || !ONL.M || ONL.M.phase !== 'over' || ONL.M.why) return; const gp = onlGuestP(); if (!gp || !gp.rm || !ONL.rm) return;
  const M = onlNewM(ONL.M.set, ONL.M.e + 1, ONL.M.nm); ONL.M = M; ONL.rm = false; ONL.counted = -1; onlMyPresence(); onlPersist(); onlSendState(); onlBeginLocal();
}
function onlLeave(silent) { // leave the match (and the lobby)
  if (ONL.M && ONL.M.phase === 'play' && ONL.room) { if (ONL.role === 'host') { ONL.M.phase = 'over'; ONL.M.why = 'left'; ONL.M.seq++; onlSendState(); } else onlSend('cue', { k: 'left' }); }
  else if (ONL.M && ONL.M.phase === 'over' && !ONL.M.why && ONL.room) onlSend('cue', { k: 'left' }); // (leaving the final card: the other player's card drops Rematch)
  onlForget(); const wasOn = G.online; ONL.M = null; ONL.opp = null; ONL.restoring = false; ONL.mismatch = false; ONL.removedMe = false; ONL.pendingShot = null; ONL.banned = Object.create(null); ONL.role = ''; ONL.code = ''; ONL.slot = ''; ONL.ready = false; ONL.rm = false; ONL.status = ''; ONL.view = 'menu'; ONL.full = false; ONL.q2 = []; ONL.rep = null; ONL.saved = null;
  const room = ONL.room; setTimeout(() => { onlDropRoom(); }, room ? 150 : 0); // (let the goodbye out first)
  G.online = false; onlRestoreSettings(); document.body.classList.remove('onlPlay'); $('onlBanner').hidden = true;
  if (!silent) { if (wasOn) backToTitle(); else closeSheets(); }
}
function onlRestoreSettings() { const p = ONL.prev; if (p) { G.course = null; G.len = p.len; G.diff = p.diff; G.quick = false; G.vsPaul = p.vsPaul; ONL.prev = null; if (typeof syncLen === 'function') syncLen(); } }

/* ---------------- Playing: starting, resuming and the flow between shots ---------------- */
function onlBeginLocal() { // a match record exists (or was just replaced by a new match): put this device into the match
  const M = ONL.M; if (!M) return;
  if (!ONL.prev) ONL.prev = { len: G.len, diff: G.diff, vsPaul: G.vsPaul };
  audioInit(); closeSheets(); G.online = true; G.quick = false; G.vsPaul = false; G.secret = false; G.volc = false; G.range = false; G.course = null; G.len = M.set.len; G.diff = M.set.diff;
  document.body.classList.remove('driving'); cart.active = false; cart.group.visible = false; seatGirl(); $('card').classList.add('hidden'); G.enc = null; G.sim = null; G.holed = false; G.pickUp = false;
  ONL.q2 = []; ONL.rep = null; ONL.cardKey = ''; ONL.afterEnc = false; ONL.oppGoneAt = 0; ONL.heardAt = performance.now();
  ONL.restoring = false;
  if (ONL.rm) { ONL.rm = false; onlMyPresence(); } // (a rematch has started)
  G.hole = M.phase === 'over' ? Math.min(M.hole, M.n - 1) : M.hole; onlSyncScores(); startHole();
  $('title').classList.add('hidden'); $('hud').classList.remove('hidden'); document.body.classList.add('onlPlay');
}
function onlSyncScores() { const M = ONL.M, me = onlMe(), op = onlOpp(me); G.scores = []; G.pscores = []; for (let i = 0; i < M.n; i++) { if (M.sc[me][i] != null) G.scores[i] = M.sc[me][i]; if (M.sc[op][i] != null) G.pscores[i] = M.sc[op][i]; } }
function onlHoleStarted() { // wraps startHole: put my ball where the record says (a resume) and wait if it is the other player's turn
  const M = ONL.M; if (!M) return; const me = onlMe();
  G.strokes = M.st[me]; if (M.st[me] > 0 || M.ball[me][0] || M.ball[me][1]) { const b = M.ball[me]; G.ball.set(b[0], heightAt(b[0], b[1]) + BALL_R, b[1]); }
  if (M.done[me]) { G.ballHidden = true; G.holed = true; }
  if (G.strokes > 0 && !M.done[me]) { enterAim(); Object.assign(cam, aimCamFor(G.ball, G.aimYaw)); cam.roll = 0; }
  if (M.phase === 'over' || M.done[me] || M.turn !== me) onlWait(); else document.body.classList.remove('onlWatch');
  ONL.rep = null;
}
function onlRollbackNow() { // back to the last agreed spot (strokes, ball), with a short note
  ONL.rollback = false; const M = ONL.M, me = onlMe(); if (!M || M.hole !== G.hole) return; const b = M.ball[me];
  G.strokes = M.st[me]; G.ball.set(b[0], heightAt(b[0], b[1]) + BALL_R, b[1]); G.holed = false; G.pickUp = false; G.ballHidden = M.done[me]; G.sim = null;
  ONL.notes++; showMsg("Shot didn't sync", 'Replaying from the last agreed spot', 3.5);
}
function onlWait() { G.state = 'onl'; G.meter.phase = 0; touchMode('none'); document.body.classList.add('onlWatch'); $('meterWrap').classList.add('hidden'); }
function onlChanged() { /* the record changed under us (a resync): the per-frame flow picks it up */ }
const onlMyTurn = () => { const M = ONL.M; return !!M && M.phase === 'play' && M.hole === G.hole && M.turn === onlMe() && !M.done[onlMe()]; };
const onlOppHere = () => !!onlOppP();
function onlPaused() { return G.online && !!ONL.M && ONL.M.phase === 'play' && (ONL.mismatch || !ONL.conn || !ONL.here); }
{ // hooks into the game's own functions (the same wrapping style as progress.js / caddy.js)
  const sh = startHole; startHole = function () { const r = sh.apply(this, arguments); if (G.online && ONL.M) { onlHoleStarted(); } return r; };
  const hitFn = hit; hit = function (power, acc) { ONL.swing = { power, acc }; return hitFn.apply(this, arguments); };
  const sp = swingPress; swingPress = function () { if (G.online && G.state === 'aim' && (!onlMyTurn() || onlPaused())) return; return sp.apply(this, arguments); };
  const bs = ballStop; ballStop = function (res) {
    if (!G.online || G.pturn || G.range || !ONL.M) return bs.apply(this, arguments);
    const pre = G.ball.clone(), from = G.shotFrom.clone(), club = G.club, yaw = G.aimYaw, land = G.sim && G.sim.land ? G.sim.land.clone() : null, sw = ONL.swing || { power: 1, acc: 0 }; ONL.swing = null; // (a shot made without the swing meter reports full power: the loosest limit)
    const r = bs.apply(this, arguments);
    try { onlReportShot({ res, pre, from, club, yaw, land, sw }); } catch (e) { console.error('online', e); }
    return r;
  };
  const as = afterShot; afterShot = function () { if (G.online && ONL.M && !G.range) { G.pickUp = !G.holed && G.strokes >= H.par + 6; ONL.afterEnc = true; onlWait(); return; } return as.apply(this, arguments); };
  const bt = backToTitle; backToTitle = function () { if (G.online) { onlLeave(true); } return bt.apply(this, arguments); };
}
function onlReportShot(x) { // my shot has just finished: tell the other side, and the record
  const M = ONL.M, me = onlMe(); if (!M || M.phase !== 'play' || M.hole !== G.hole) return;
  const n = M.st[me], st = G.strokes, rd = p => [onlR2(p.x), onlR2(p.z)];
  const s = { hole: G.hole, n, club: x.club, yaw: Math.round(x.yaw * 1000) / 1000, pw: onlR2(clamp(x.sw.power || 0, 0, 1)), ac: onlR2(clamp(x.sw.acc || 0, -1, 1)), from: rd(x.from), land: x.land ? rd(x.land) : null, to: rd(x.pre), end: rd(G.ball), res: x.res, st, pen: Math.max(0, st - n - 1) };
  const clean = onlSanitizeShot(s, M); if (!clean) return;
  ONL.lastShot = clean; ONL.rejectedNow = false; ONL.pendingShot = { hole: clean.hole, st: clean.st };
  if (!onlApplyShot(M, me, clean)) { if (ONL.rejectedNow) ONL.rollback = true; return; } // (my own shot does not pass the same check the other side would make: go back to the last agreed spot instead of sending it, so the match can never lock up)
  onlPersist(); onlSend('shot', clean);
  if (ONL.role === 'host') onlSendState();
  const cue = G.state === 'chase' ? 'chase' : G.state === 'cart' && G.enc && G.enc.type === 'good' ? (famOn() && LINES.bad.includes(G.enc.line) ? 'pep' : 'cheer') : '';
  if (cue) onlSend('cue', { k: cue });
}
function onlSettleEnc() { // after Daisy's visit: a run-over adds a stroke the other side has not heard about
  const M = ONL.M, me = onlMe(); if (!M) return;
  if (M.phase === 'play' && M.hole === G.hole && !M.done[me] && G.strokes === M.st[me] + 1) { onlSend('cue', { k: 'runover', hole: G.hole, st: G.strokes }); ONL.pendingShot = { hole: G.hole, st: G.strokes, cue: true }; onlApplyStrokes(M, me, G.hole, G.strokes); onlPersist(); if (ONL.role === 'host') onlSendState(); }
}

/* ---------------- The other player's shot: replay ---------------- */
const onlG = (x, z) => new V3(x, heightAt(x, z) + BALL_R, z);
function onlStartRep(it) {
  const s = it.s, from = onlG(s.from[0], s.from[1]), to = onlG(s.to[0], s.to[1]), end = onlG(s.end[0], s.end[1]), land = s.land ? onlG(s.land[0], s.land[1]) : null, putt = s.club === PUTTER;
  const dist = Math.hypot(to.x - from.x, to.z - from.z), carry = land ? Math.hypot(land.x - from.x, land.z - from.z) : dist, loft = putt ? 0 : (CLUBS[s.club].loft || 25) * Math.PI / 180;
  const fly = putt ? clamp(.5 + dist / 9, .7, 3.4) : clamp(1.2 + dist / 100, 1.3, 4.2), apex = putt ? 0 : clamp(carry * Math.tan(loft) / 4, 1, 45);
  ONL.rep = { who: it.who, s, from, to, end, land, putt, fly, apex, t: 0, phase: 'fly', hold: 0, yaw: Math.atan2(to.x - from.x, to.z - from.z), shown: false };
  ONL.rep.yaw = yawTo(to.x - from.x, to.z - from.z); try { sfx.thwack(); } catch (e) {}
  document.body.classList.add('onlWatch');
}
function onlRepPos(R, out) {
  const e = u => u * u * (3 - 2 * u), lerp3 = (a, b, u, o) => o.set(a.x + (b.x - a.x) * u, 0, a.z + (b.z - a.z) * u);
  const u = clamp(R.t / R.fly, 0, 1);
  if (R.putt) { lerp3(R.from, R.to, 1 - Math.pow(1 - u, 1.6), out); out.y = heightAt(out.x, out.z) + BALL_R; return out; }
  const airU = R.land ? .72 : 1;
  if (u < airU || !R.land) { const k = R.land ? u / airU : u; lerp3(R.from, R.land || R.to, k, out); out.y = heightAt(out.x, out.z) + BALL_R + R.apex * 4 * k * (1 - k); }
  else { const k = (u - airU) / (1 - airU); lerp3(R.land, R.to, 1 - Math.pow(1 - k, 2), out); out.y = heightAt(out.x, out.z) + BALL_R; void e; }
  return out;
}
function onlRepText(R) {
  const s = R.s, n = ONL.M ? ONL.M.nm[R.who] : 'Friend', h = onlHolesOf(ONL.M.set)[s.hole], dp = Math.hypot(h.pin[0] - s.end[0], h.pin[1] - s.end[1]), yds = Math.round(Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]));
  if (s.res === 'holed') return [holeScoreName(s.st - h.par, s.st), `${n} · ${s.st} stroke${s.st > 1 ? 's' : ''}`];
  if (s.res === 'water') return [`${n}: splash!`, 'Water hazard · +1 penalty stroke'];
  if (s.res === 'ob') return [`${n}: out of bounds`, 'Stroke and distance · +1'];
  return [`${n}: ${yds} yds`, `${Math.round(dp)} to the pin`];
}
function onlPending() { return !!ONL.rep || ONL.q2.some(it => it.hole === G.hole); }
function onlPump(dt) { // advance the replay (any state: the ball moves even while I am chased)
  const R = ONL.rep;
  if (!R) { ONL.q2 = ONL.q2.filter(it => it.hole >= G.hole); const i = ONL.q2.findIndex(it => it.hole === G.hole); if (i >= 0 && G.online) onlStartRep(ONL.q2.splice(i, 1)[0]); return; }
  R.t += dt;
  if (R.phase === 'fly') { onlRepPos(R, ONL.vb); if (R.t >= R.fly) { R.phase = 'hold'; R.hold = 0; ONL.vb.copy(R.to); R.shown = true; const [a, b] = onlRepText(R); if (G.state === 'onl') showMsg(onlEsc(a), onlEsc(b), 2.6); if (R.s.res === 'holed') { try { sfx.cup(); } catch (e) {} } else if (R.s.res === 'water') { try { sfx.splash(); } catch (e) {} } else try { sfx.land(); } catch (e) {} } }
  else if (R.phase === 'hold') { R.hold += dt; if (R.hold > (R.s.res === 'holed' ? 1.4 : .9)) { if (R.s.res !== 'rest' && R.s.res !== 'holed') { ONL.vb.copy(R.end); R.phase = 'drop'; R.hold = 0; } else R.phase = 'done'; } }
  else if (R.phase === 'drop') { R.hold += dt; if (R.hold > .8) R.phase = 'done'; }
  if (R.phase === 'done') ONL.rep = null;
}
function onlSkip() { const R = ONL.rep; if (R) { if (R.phase === 'fly') R.t = R.fly; else if (R.phase === 'hold') R.hold = 9; else R.hold = 9; } }

/* ---------------- Cards ---------------- */
function onlResultText(M) { // "You win 3 and 2" / "Halved" from my side
  const me = onlMe(), ms = matchState(M.sc[me], M.sc[onlOpp(me)], M.n), n = onlOppName();
  if (M.why === 'left' || M.why === 'ended') return { text: M.why === 'left' ? `${n} left the match` : 'Match ended', kind: 'none', ms };
  if (ms.result === 'tie') return { text: 'Halved', kind: 'tie', ms };
  const lead = Math.abs(ms.up), tail = ms.decided && ms.remaining > 0 ? `${lead} and ${ms.remaining}` : `${lead} up`;
  return ms.result === 'win' ? { text: `You win ${tail}`, kind: 'win', ms } : { text: `${n} wins ${tail}`, kind: 'lose', ms };
}
function onlCard(final) {
  const M = ONL.M, me = onlMe(), op = onlOpp(me), hs = onlHolesOf(M.set), n = onlOppName(), ms = matchState(M.sc[me], M.sc[op], M.n);
  const key = final ? 'f' + M.e + M.why : 'h' + M.e + ':' + G.hole; if (ONL.cardKey === key) return; ONL.cardKey = key;
  G.state = 'card'; touchMode('none'); document.body.classList.remove('onlWatch'); onlSyncScores();
  const body = $('cardBody'); body.textContent = '';
  const res = final ? onlResultText(M) : null;
  body.append(onlEl('h2', null, final ? (M.why ? 'Match ended' : 'Match over!') : `Hole ${G.hole + 1} done`));
  const wrap = onlEl('div', 'cardScroll'), tb = onlEl('table', 'sc' + (hs.length > 4 ? ' dense' : '')); const head = onlEl('tr');
  for (const t of ['Hole', 'Par', 'You', n, 'Won']) head.append(onlEl('th', null, t)); tb.append(head);
  let tp = 0, a = 0, b = 0;
  hs.forEach((h, i) => { const x = M.sc[me][i], y = M.sc[op][i]; tp += h.par; if (x != null) a += x; if (y != null) b += y; const r = onlEl('tr'); r.append(onlEl('td', null, `${i + 1}. ${h.name}`), onlEl('td', null, String(h.par)));
    for (const v of [x, y]) r.append(onlEl('td', v != null && v < h.par ? 'under' : v != null && v > h.par ? 'over' : '', v == null ? '–' : String(v)));
    r.append(onlEl('td', 'mres', ms.res[i] === 'W' ? 'You' : ms.res[i] === 'L' ? n : ms.res[i] === 'H' ? '½' : '–')); tb.append(r); });
  const tot = onlEl('tr'); let pp = 0; hs.forEach((h, i) => { if (M.sc[me][i] != null) pp += h.par; }); tot.append(onlEl('td'), onlEl('td', null, String(pp)), onlEl('td'), onlEl('td'), onlEl('td', null, ms.label.replace(/^Paul/, () => n)));
  tot.cells[0].append(onlEl('b', null, 'Total')); tot.cells[2].append(onlEl('b', null, String(a)), ` (${relName(onlRel(M.sc[me], M.n))})`); tot.cells[3].append(onlEl('b', null, String(b)), ` (${relName(onlRel(M.sc[op], M.n))})`); tb.append(tot);
  wrap.append(tb);
  const line = onlEl('p', 'match'); line.style.cssText = 'font:700 18px var(--display);margin:4px 0';
  if (final) { line.textContent = (res.kind === 'win' ? '🏆 ' : '') + res.text + (res.kind === 'win' ? '!' : '.'); wrap.prepend(line); if (res.kind !== 'none') line.after(onlEl('p', 'sub', famOn() ? (res.kind === 'win' ? 'Lemonades are on ' + n + '. 🍋' : res.kind === 'lose' ? 'You owe ' + n + ' a lemonade. 🍋' : 'Lemonades for everyone. 🍋') : (res.kind === 'win' ? n + ' buys the round. 🍹' : res.kind === 'lose' ? 'Drinks are on you. 🍹' : 'Halved: split the round. 🍹'))); }
  else { line.textContent = ms.label.replace(/^Paul/, () => n) + (ms.remaining ? ` · ${ms.remaining} to play` : ''); wrap.append(line); }
  body.append(wrap);
  if (!final) { const nx = onlEl('button', 'go', 'Next hole'); nx.id = 'cardBtn'; nx.type = 'button'; nx.onclick = () => { $('card').classList.add('hidden'); if (ONL.M && ONL.M.phase === 'play' && ONL.M.hole > G.hole) { G.hole = ONL.M.hole; onlSyncScores(); startHole(); } else { ONL.cardKey = ''; } }; body.append(nx); }
  else {
    if (!M.why) { const rm = onlEl('button', 'go', ONL.rm ? 'Waiting for ' + n + '…' : 'Rematch'); rm.id = 'cardBtn'; rm.type = 'button'; rm.disabled = ONL.rm; rm.onclick = () => { ONL.rm = true; onlMyPresence(); rm.textContent = 'Waiting for ' + n + '…'; rm.disabled = true; onlRematchCheck(); }; body.append(rm); }
    const lv = onlEl('button', M.why ? 'go' : 'go alt', 'Leave'); lv.id = 'cardLeave'; lv.type = 'button'; lv.onclick = () => { $('card').classList.add('hidden'); onlLeave(); }; body.append(lv);
    if (ONL.counted !== M.e && !M.why && res.kind !== 'none') { ONL.counted = M.e; if (typeof progOnlineMatch === 'function') progOnlineMatch(res.kind); }
  }
  $('card').classList.remove('hidden'); onlPersist();
}

/* ---------------- Per frame ---------------- */
const onlBallMesh = new THREE.Mesh(new THREE.SphereGeometry(.1, 24, 16), new THREE.MeshStandardMaterial({ color: new THREE.Color(0xe8590c).convertSRGBToLinear(), roughness: .35, emissive: new THREE.Color(0x7a2a00).convertSRGBToLinear() }));
onlBallMesh.castShadow = true; onlBallMesh.visible = false; scene.add(onlBallMesh);
const onlBeacon = new THREE.Mesh(new THREE.ConeGeometry(.06, .2, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a10).convertSRGBToLinear() })); onlBeacon.rotation.x = Math.PI; onlBeacon.visible = false; scene.add(onlBeacon);
{
  const hud = onlEl('div', 'sub'); hud.id = 'onlHud'; hud.style.display = 'none';
  hud.innerHTML = '<span id="oName">Friend</span> <b id="oStrokes">0</b> · Total <b id="oTotal">E</b><div id="oMatch">Match: All square</div><div id="oTurn"></div>';
  $('paulHud').after(hud);
  const mk = onlEl('div'); mk.id = 'oMark'; mk.textContent = '▼'; $('hud').appendChild(mk);
  const bn = onlEl('div', 'card'); bn.id = 'onlBanner'; bn.hidden = true; bn.setAttribute('role', 'status'); bn.setAttribute('aria-live', 'polite');
  bn.innerHTML = '<div id="onlBannerText"></div><button type="button" class="go alt" id="onlEnd" hidden>End match</button>'; $('hud').appendChild(bn);
  $('onlEnd').onclick = () => onlEndMatch();
}
function onlEndMatch() { // the other player is gone for good: close the match without a result
  const M = ONL.M; if (!M) return; if (M.phase === 'play') { M.phase = 'over'; M.why = 'ended'; M.seq++; onlPersist(); if (ONL.role === 'host') onlSendState(); }
  ONL.cardKey = ''; $('onlBanner').hidden = true; G.state = 'idle'; onlCard(true);
}
function onlTick(dt) {
  const M = ONL.M, on = G.online && !!M && !!H && G.state !== 'title';
  if (!on) { onlBallMesh.visible = false; onlBeacon.visible = false; $('onlHud').style.display = 'none'; $('oMark').style.display = 'none'; if (!G.online) $('onlBanner').hidden = true; return; }
  const me = onlMe(), op = onlOpp(me), now = performance.now() / 1000;
  ONL.here = onlOppHere(); onlPump(dt);
  if (ONL.rollback && (G.state === 'onl' || (G.state === 'aim' && G.meter.phase === 0))) { const was = G.state; onlRollbackNow(); if (was === 'aim' && onlMyTurn()) enterAim(); }
  if (G.state === 'onl') onlIdle(dt);
  else if (G.state === 'aim' && (M.hole !== G.hole || M.turn !== me || M.phase !== 'play') && G.meter.phase === 0) onlWait(); // the record moved on (a resync): stop aiming
  // the other player's ball
  const R = ONL.rep, vis = !!R || (M.hole === G.hole && !M.done[op] && M.phase === 'play');
  if (vis) { if (!R) { const b = M.ball[op]; ONL.vb.set(b[0], heightAt(b[0], b[1]) + BALL_R, b[1]); } onlBallMesh.position.copy(ONL.vb);
    if (!R && M.st[op] === 0 && d2(G.ball, ONL.vb) < .35) onlBallMesh.position.addScaledVector(rightOf(G.aimYaw), .3); }
  const hide = R && R.phase !== 'fly' && R.s.res === 'holed';
  onlBallMesh.visible = vis && !hide; onlBeacon.visible = onlBallMesh.visible && G.state !== 'flight' && !(R && R.phase === 'fly'); onlBeacon.position.copy(onlBallMesh.position); onlBeacon.position.y += .75 + Math.sin(now * 3) * .06;
  // HUD
  const hud = $('onlHud'); hud.style.display = G.state === 'card' ? 'none' : ''; hud.classList.toggle('themTurn', M.turn !== me);
  const nm = M.nm[op]; $('oName').textContent = nm; $('oStrokes').textContent = Math.min(M.hole === G.hole ? M.st[op] : 0, H.par + 6); $('oTotal').textContent = relName(onlRel(M.sc[op], M.n));
  const ms = matchState(M.sc[me], M.sc[op], M.n); $('oMatch').textContent = 'Match: ' + ms.label.replace(/^Paul/, () => nm);
  const turnTxt = M.phase !== 'play' ? '' : M.hole !== G.hole ? '' : M.done[me] && !M.done[op] ? `${nm} is finishing` : M.turn === me ? 'Your turn' : `${nm} is playing`;
  $('oTurn').textContent = ONL.cap.until > performance.now() ? ONL.cap.text : turnTxt;
  const mk = $('oMark'), showMk = onlBallMesh.visible && G.state !== 'aim' && G.state !== 'chase' && G.state !== 'cart' && G.state !== 'card';
  if (showMk) { const p = project(onlBallMesh.position), dist = cam.pos.distanceTo(onlBallMesh.position); mk.style.display = (!p.behind && dist > 12) ? 'block' : 'none'; mk.style.left = p.x + 'px'; mk.style.top = (p.y - 6) + 'px'; mk.textContent = '▼ ' + nm; } else mk.style.display = 'none';
  onlBanner(M, nm, now);
}
function onlIdle(dt) { // waiting (or watching): decide what this device does next
  const M = ONL.M, me = onlMe(), R = ONL.rep;
  if (ONL.afterEnc) { ONL.afterEnc = false; onlSettleEnc(); }
  const busy = onlPending();
  if (M.phase === 'over' && (M.why || !busy)) { onlCard(true); return; }
  if (M.phase === 'play' && M.hole > G.hole && !busy) { onlCard(false); return; }
  if (!busy && onlMyTurn() && !onlPaused()) { document.body.classList.remove('onlWatch'); ONL.cap.until = 0; walkToBall(); return; }
  // camera: behind the other player's ball, or following it in flight
  const op = onlOpp(me), b = R ? ONL.vb : onlG(M.ball[op][0], M.ball[op][1]), pin = H.pin;
  let tgt;
  if (R && R.phase === 'fly') { const f = fwdOf(R.yaw), p = b.clone().addScaledVector(f, -11); p.y = Math.max(heightAt(p.x, p.z) + 2.5, b.y + 3.5); const look = b.clone().addScaledVector(f, 9); tgt = { pos: p, yaw: R.yaw, pitch: Math.atan2(look.y - p.y, 20) }; }
  else tgt = aimCamFor(b, yawTo(pin[0] - b.x, pin[1] - b.z));
  const k = Math.min(1, dt * 2.6); cam.pos.lerp(tgt.pos, k); cam.yaw = lerpAngle(cam.yaw, tgt.yaw, k); cam.pitch = lerp(cam.pitch, tgt.pitch, k); cam.roll = 0;
}
function onlBanner(M, nm, now) {
  const bn = $('onlBanner'), txt = $('onlBannerText'), end = $('onlEnd'); let t = '', showEnd = false;
  if (G.state === 'card' && M.phase !== 'play') t = '';
  else if (ONL.mismatch) { t = 'Score mismatch, match paused'; showEnd = true; }
  else if (!ONL.conn) { t = 'Reconnecting…'; if (!ONL.lostAt) ONL.lostAt = performance.now(); showEnd = performance.now() - ONL.lostAt > ONL.endMs; }
  else if (M.phase === 'play' && !onlOppHere()) { if (!ONL.oppGoneAt) ONL.oppGoneAt = performance.now(); t = `Waiting for ${nm}… (reconnecting)`; showEnd = performance.now() - ONL.oppGoneAt > ONL.endMs; }
  else { ONL.oppGoneAt = 0; ONL.lostAt = 0; }
  if (t && G.state === 'aim' && G.meter.phase !== 0) G.meter.phase = 0; // a half-made swing is dropped while the match is paused
  if (!t && M.phase === 'play' && G.state === 'onl' && !ONL.rep && M.turn !== onlMe() && ONL.heardAt && performance.now() - ONL.heardAt > ONL.stallMs) { t = `${nm} has gone quiet…`; showEnd = true; } // present but silent on their turn
  if (t && showEnd && (performance.now() - (ONL.oppGoneAt || ONL.lostAt || ONL.heardAt || performance.now())) > ONL.exitMs) { ONL.status = ''; onlLeave(); return; } // nobody came back: a clean exit to the title
  bn.hidden = !t; if (t && txt.textContent !== t) txt.textContent = t; end.hidden = !showEnd; void now;
}

/* ---------------- Wiring ---------------- */
{
  const sheet = onlEl('div', 'overlay sheet hidden'); sheet.id = 'onlSheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Play a friend online'); sheet.append(onlEl('div', 'panel'));
  $('title').appendChild(sheet); sheet.addEventListener('pointerdown', e => { if (e.target === sheet) closeSheets(); });
  const b = $('onlineBtn'); if (b) b.onclick = () => onlOpen();
  addEventListener('pagehide', () => { try { onlPersist(); } catch (e) {} });
}
function onlSimOn() { return !!window.claude; }
onlTitleSync(); onlProbe(); void onlSimOn;
