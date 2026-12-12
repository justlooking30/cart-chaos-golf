'use strict';
/* Daily Challenge, the pure part (no DOM, no game globals), so tests/daily_challenge.test.js can run it in Node.
   One challenge per UTC calendar day, the same for every player: the day key ('YYYY-MM-DD', UTC) is hashed into a seed, and the seed picks the track.
   (UTC, not local time, so players in different time zones race the same course on the same board.) */
(function (root) {
  const dayKey = d => (d || new Date()).toISOString().slice(0, 10);
  function seedOf(key) { let h = 2166136261; key = String(key); for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  /* tracks: the track ids to choose from (Object.keys(TRACKS)); the same key and list always give the same challenge */
  function challenge(key, tracks) { const r = rng(seedOf(key)); return { key, seed: seedOf(key), track: tracks[Math.floor(r() * tracks.length)] }; }
  /* local daily bests: { 'YYYY-MM-DD': ms }, keeping only the last 7 days */
  function withBest(store, key, ms) { const o = {}; for (const k of Object.keys(store && typeof store === 'object' ? store : {})) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof store[k] === 'number' && isFinite(store[k]) && store[k] > 0) o[k] = store[k]; if (/^\d{4}-\d{2}-\d{2}$/.test(String(key)) && typeof ms === 'number' && isFinite(ms) && ms > 0 && !(o[key] <= ms)) o[key] = ms; /* only a real lap time on a real day, and only when it beats the stored one: a NaN, a negative or a text time used to be written as the best */ const keep = Object.keys(o).sort().slice(-7), out = {}; keep.forEach(k => { out[k] = o[k]; }); return out; }
  /* a shared-board document -> a row, or null if it is not a valid entry. Names are untrusted: they go through the name filter on the way out. */
  const MS_MIN = 5000, MS_MAX = 3600000; // another player's client wrote the document: a time outside 5 s to 1 h is not a lap
  function row(id, d, NF, me) { if (!d || typeof d !== 'object' || typeof d.ms !== 'number' || !isFinite(d.ms) || d.ms < MS_MIN || d.ms > MS_MAX) return null; return { id, name: NF.display(d.name, id), ms: d.ms, at: d.at, me: id === me }; }
  function entries(docs, NF, me) { const out = []; for (const id of Object.keys(docs || {})) { const r = row(id, docs[id], NF, me); if (r) out.push(r); } return out.sort((a, b) => a.ms - b.ms); }
  /* the document to write for a new run, or null when the stored time is as good or better; the name is replaced by the stable fallback if it is not clean */
  function toWrite(cur, ms, name, uid, NF) { if (typeof ms !== 'number' || !isFinite(ms) || ms < MS_MIN || ms > MS_MAX) return null; if (cur && typeof cur.ms === 'number' && cur.ms <= ms) return null; return { name: NF.isClean(name) ? name : NF.fallback(uid), ms, at: Date.now() }; }
  const api = { MS_MIN, MS_MAX, dayKey, seedOf, challenge, withBest, row, entries, toWrite };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DailyCore = api;
})(typeof window !== 'undefined' ? window : globalThis);
