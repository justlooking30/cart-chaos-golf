'use strict';
// Daily Challenge: one seeded Time Trial track per UTC day, the same for everyone, with a per-day shared board (claude.ai) or a local daily best (offline, iOS).
// The seed, the board rows and the write rule live in js/dailycore.js. Runs reuse the Time Trial (js/challenges.js): TT.run.daily marks a run as today's challenge.

const DAILY_KEY = 'ccg-daily'; // { 'YYYY-MM-DD': best ms } for the last 7 days, on this device only
const DAILY = { shown: null, watchKey: null, unsub: null, docs: {}, status: 'local' };
const dailyToday = () => DailyCore.dayKey();
const dailyToday_challenge = () => DailyCore.challenge(dailyToday(), Object.keys(TRACKS));
function dailyStore() { try { return JSON.parse(localStorage.getItem(DAILY_KEY) || '{}') || {}; } catch (e) { return {}; } }
function dailyLocalBest(key) { const st = dailyStore(), v = Object.prototype.hasOwnProperty.call(st, key) ? st[key] : null; return typeof v === 'number' && isFinite(v) && v >= DailyCore.MS_MIN && v <= DailyCore.MS_MAX ? v : null; } // (an edited save outside a real lap time is ignored)
function dailySaveLocal(key, ms) { try { localStorage.setItem(DAILY_KEY, JSON.stringify(DailyCore.withBest(dailyStore(), key, ms))); } catch (e) {} }

// ---- shared board: collection "daily-<day>", one document per player { name, ms, at }, a player writes only their own document and only when the run beats it ----
const dailyCol = key => SB.db.collection('daily-' + key);
function dailyWatch(key) {
  if (!SB.db || DAILY.watchKey === key) return;
  if (DAILY.unsub) { try { DAILY.unsub(); } catch (e) {} DAILY.unsub = null; }
  DAILY.watchKey = key; DAILY.docs = {}; DAILY.status = 'loading';
  try {
    DAILY.unsub = dailyCol(key).onSnapshot(snap => {
      const next = Object.create(null); for (const d of snap.docs) { const v = d.data(); if (v && typeof v === 'object' && typeof d.id === 'string') next[d.id] = v; } // null prototype: a document id of "__proto__" is just a key
      DAILY.docs = next; DAILY.status = 'live'; dailyRefresh();
    }, () => { DAILY.status = 'offline'; dailyRefresh(); });
  } catch (e) { DAILY.status = 'offline'; }
}
function dailyShared() { return !!SB.db && DAILY.watchKey && DAILY.status !== 'offline'; }
function dailySubmit(key, ms, name) { // one write at a time, after the Time Trial's own writes
  if (!SB.db || !SB.uid) return Promise.resolve('local');
  SB.chain = SB.chain.then(async () => {
    const ref = dailyCol(key).doc(SB.uid); let cur = DAILY.docs[SB.uid];
    if (DAILY.watchKey !== key || DAILY.status !== 'live') { try { const sn = await ref.get(); cur = sn.exists ? sn.data() : undefined; } catch (e) {} }
    const doc = DailyCore.toWrite(cur, ms, name, SB.uid, NameFilter);
    if (!doc) return 'kept';
    await ref.set(doc); return 'saved';
  }).catch(() => 'failed');
  return SB.chain;
}

// ---- starting a run ----
function dailyBegin() { const c = dailyToday_challenge(); ttStart(c.track); if (TT.run) TT.run.daily = c.key; }
function dailyStart() { // from the title: into Free Drive, the flyover, 3-2-1
  const c = dailyToday_challenge(); ttStartFromTitle(c.track); if (TT.run) TT.run.daily = c.key; if (SB.db) dailyWatch(c.key);
}

// ---- finishing a run: the name prompt (when a shared board exists), the local best, the shared board, then a short results card ----
function dailyFinish() {
  const t = TT.run, key = t.daily, track = t.track, ms = Math.round(t.t * 1000);
  tone(1046, .3, 'triangle', .2); chFanfare(); ttStop(); if (G.state === 'drive') chComplete('lap');
  const prev = dailyLocalBest(key), newBest = prev == null || ms < prev; dailySaveLocal(key, ms);
  const show = name => {
    const status = SB.db && SB.uid ? dailySubmit(key, ms, name || CHS.name || NameFilter.fallback(SB.uid)) : Promise.resolve('local');
    dailyCard(key, track, ms, newBest, prev); status.then(s => { const n = chEl('chFinish').querySelector('[data-dnote]'); if (n) n.textContent = s === 'saved' ? 'Posted to today\'s board' : s === 'kept' ? 'Your posted time is still faster' : s === 'failed' ? 'Could not post to the board; your best is kept on this device' : ''; });
  };
  if (SB.db && SB.uid) { dailyWatch(key); chNamePrompt(track, t.t, show); } else show(null);
}
function dailyCard(key, track, ms, newBest, prev) {
  const el = chEl('chFinish'), tr = TRACKS[track]; CH.hold = 'ui'; DAILY.shown = { key, track, ms };
  const best = dailyLocalBest(key), us = prev == null ? '' : `Your previous best ${chFmt(prev / 1000)}`;
  el.innerHTML = `<div class="chBox"><h2>📅 Daily challenge <span style="font-size:13px;opacity:.7">${key}</span></h2><div style="text-align:center;opacity:.85;font-size:14px">${tr.name}</div><div class="big">${chFmt(ms / 1000)}</div>
  <div style="text-align:center;font-size:14px;opacity:.9">${newBest ? '🏅 New best for today!' : `Your best today ${chFmt(best / 1000)}`}${us && newBest ? ' · ' + us : ''}</div>
  <div data-dnote="1" style="text-align:center;font-size:12.5px;opacity:.85;min-height:16px;margin-top:4px"></div>
  <h3>Today's best</h3><div id="dailyLb" data-daily-lb="1"></div>
  <div class="chBtns" style="justify-content:center;margin-top:12px"><button id="dRetry" type="button">Retry</button><button id="dailyMenu" type="button">Main menu</button><button class="pri" id="dDone" type="button">Keep driving</button></div></div>`;
  el.classList.add('open'); dailyRender(chEl('dailyLb'));
  chEl('dDone').onclick = () => chFinishClose();
  chEl('dRetry').onclick = () => { chFinishClose(); dailyBegin(); };
  chEl('dailyMenu').onclick = () => { chFinishClose(); exitDrive(); }; // not dMenu: the Free Drive HUD's Exit to title button already has that id
}
function dailyRender(el) {
  el.textContent = ''; const key = DAILY.shown ? DAILY.shown.key : dailyToday(), mine = dailyLocalBest(key);
  let rows, note;
  if (dailyShared() && DAILY.status === 'live') { rows = DailyCore.entries(DAILY.docs, NameFilter, SB.uid).map(e => ({ name: e.name, ms: e.ms, me: e.me })); note = 'Shared board: everyone who plays today';
    if (mine != null && !(SB.uid in DAILY.docs)) { rows.push({ name: CHS.name || NameFilter.fallback(SB.uid), ms: mine, me: true }); rows.sort((x, y) => x.ms - y.ms); } } // your post can lag behind the live board: show your best meanwhile
  else { rows = mine != null ? [{ name: CHS.name || 'You', ms: mine, me: true }] : []; note = SB.db ? (DAILY.status === 'loading' ? 'Loading the shared board...' : 'Offline: your best on this device') : 'Your best on this device'; }
  const n = document.createElement('div'); n.style.cssText = 'font-size:12px;opacity:.65;margin:0 0 4px'; n.textContent = note;
  const tbl = document.createElement('table'); tbl.className = 'chLb';
  const hr = tbl.insertRow(); for (const h of ['#', 'Name', 'Time']) { const th = document.createElement('th'); th.textContent = h; hr.appendChild(th); }
  rows.slice(0, 10).forEach((e, i) => { const r = tbl.insertRow(); if (e.me) r.className = 'me'; [i + 1, (e.name || '—') + (e.me && DAILY.status === 'live' ? ' (you)' : ''), chFmt(e.ms / 1000)].forEach(v => { r.insertCell().textContent = String(v); }); });
  if (!rows.length) { const r = tbl.insertRow(), c = r.insertCell(); c.colSpan = 3; c.style.opacity = .6; c.textContent = 'No times yet. Be the first!'; }
  el.append(n, tbl);
}
function dailyRefresh() { document.querySelectorAll('[data-daily-lb]').forEach(el => { if (el.isConnected) dailyRender(el); }); }

// ---- the title button: shows today's track and your best, and follows the day change ----
function dailyTitleRefresh() {
  const b = document.getElementById('dailyBtn'); if (!b) return; const c = dailyToday_challenge(), best = dailyLocalBest(c.key);
  const s = b.querySelector('small'); if (s) s.textContent = TRACKS[c.track].name + (best != null ? ' · your best ' + chFmt(best / 1000) : '');
}
{
  const b = document.getElementById('dailyBtn'); if (b) b.onclick = dailyStart;
  dailyTitleRefresh(); setInterval(dailyTitleRefresh, 30000); document.addEventListener('visibilitychange', dailyTitleRefresh);
}
