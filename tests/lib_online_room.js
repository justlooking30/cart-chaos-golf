/* Test shim for the artifact runtime's `room` capability (tests only: nothing here ships in js/).
   window.claude does not exist under Playwright, so each test page gets a fake one (injected with addInitScript) whose rooms are bridged through this Node-side bus:
   every page in the same named room hears every emit (the sender too, flagged isMe + sameTab), presence is merged and shared, and a page can be taken "down"
   (messages dropped both ways, connected() false) or "expired" (the others see it leave) to test reconnecting. Built for 2 or 3 pages in one Playwright process. */
const SHIM = String(function () {
  const rooms = {};
  window.__busIn = e => {
    const r = rooms[e.room]; if (!r) return;
    if (e.t === 'msg') { for (const h of (r.on[e.topic] || [])) { try { h(e.msg); } catch (x) { console.error('shim handler', x); } } }
    else if (e.t === 'peers') { r.peers = Object.freeze(e.peers.map(p => Object.freeze(p))); for (const f of r.peerCbs) { try { f({ peers: r.peers, joined: [], left: [], updated: [] }); } catch (x) { console.error('shim peers', x); } } }
    else if (e.t === 'conn') { r.up = e.up; for (const f of r.connCbs) { try { f(e.up); } catch (x) { console.error('shim conn', x); } } }
  };
  const mk = name => {
    const r = rooms[name] = { name, on: {}, peers: Object.freeze([]), peerCbs: [], connCbs: [], up: true };
    const api = {
      emit: async (topic, data) => { if (!/^[a-z][a-z0-9_.-]{0,47}$/.test(topic)) { const e = new Error('invalid_argument'); e.code = 'invalid_argument'; throw e; } if (JSON.stringify(data).length > 4096) { const e = new Error('invalid_argument'); e.code = 'invalid_argument'; throw e; } return window.__bus('emit', { room: name, topic, data: JSON.parse(JSON.stringify(data)) }); },
      on: (topic, fn, onError) => { (r.on[topic] = r.on[topic] || []).push(fn); return () => { r.on[topic] = r.on[topic].filter(x => x !== fn); }; },
      presence: async patch => window.__bus('presence', { room: name, patch: JSON.parse(JSON.stringify(patch)) }),
      peers: () => r.peers,
      onPeers: fn => { r.peerCbs.push(fn); return () => { r.peerCbs = r.peerCbs.filter(x => x !== fn); }; },
      connected: () => r.up,
      onConnection: fn => { r.connCbs.push(fn); return () => { r.connCbs = r.connCbs.filter(x => x !== fn); }; },
      leave: async () => { delete rooms[name]; return window.__bus('leave', { room: name }); },
    };
    return api;
  };
  const cfg = window.__SHIM || {};
  window.claude = { use: async name => {
    if (name === 'room') { if (cfg.noRoom) return null; return { join: async name => { if (!/^[a-z][a-z0-9._-]{0,47}$/.test(name)) { const e = new Error('invalid_argument'); e.code = 'invalid_argument'; throw e; } const api = mk(name); await window.__bus('join', { room: name }); return api; } }; }
    if (name === 'user') return { id: async () => cfg.userId || 'u-test', me: async () => ({ id: cfg.userId || 'u-test', name: 'Tester' }), profiles: async () => ({}) };
    return null; } };
});

// (every join gets a new peer label, so a reload is a new peer but the same user)
class Bus {
  constructor() { this.rooms = new Map(); this.members = new Map(); this.down = new Set(); this.expired = new Set(); this.nextPeer = 1; this.log = []; this.dropTopics = new Set(); }
  attach(id, page) { this.members.set(id, { id, page, peer: this.nextPeer++ }); page.on('framenavigated', f => { if (f === page.mainFrame()) this.reset(id); }); }
  async handle(id, cmd, a) {
    const m = this.members.get(id);
    if (cmd === 'join') { this.room(a.room).set(id, { id, presence: {}, peer: 'p' + (this.nextPeer++) }); this.sendPeers(a.room); return true; }
    if (cmd === 'leave') { const r = this.rooms.get(a.room); if (r) { r.delete(id); this.sendPeers(a.room); } return true; }
    if (cmd === 'presence') { const r = this.rooms.get(a.room), me = r && r.get(id); if (!me) return false; if (this.down.has(id)) return true; for (const k of Object.keys(a.patch)) { if (a.patch[k] === null) delete me.presence[k]; else me.presence[k] = a.patch[k]; } me.updatedAt = Date.now(); this.sendPeers(a.room); return true; }
    if (cmd === 'emit') {
      if (this.down.has(id) || this.dropTopics.has(a.topic)) return true;
      const r = this.rooms.get(a.room); if (!r) return false; this.log.push({ from: id, room: a.room, topic: a.topic, data: a.data });
      const fp = r.get(id) && r.get(id).peer;
      for (const [rid, mem] of r) { if (this.down.has(rid)) continue; this.deliver(rid, a.room, a.topic, a.data, id === rid ? 'self' : 'other', id, fp); }
      return true;
    }
    return null;
  }
  deliver(rid, room, topic, data, who, from, fromPeer) {
    const send = () => this.push(rid, { t: 'msg', room, topic, msg: { topic, data, peer: fromPeer || 'p' + from, by: from === 'rogue' ? null : 'u-' + from, isMe: who === 'self', sameTab: who === 'self', kind: 'user', guest: false } });
    if (this.delay) setTimeout(send, this.delay); else send();
  }
  room(name) { if (!this.rooms.has(name)) this.rooms.set(name, new Map()); return this.rooms.get(name); }
  push(id, evt) { const m = this.members.get(id); if (m) m.page.evaluate(e => window.__busIn && window.__busIn(e), evt).catch(() => {}); }
  peersFor(room, rid) { const r = this.rooms.get(room); if (!r) return []; return [...r].filter(([id]) => !this.expired.has(id) || id === rid).map(([id, mem]) => ({ peer: mem.peer, by: 'u-' + id, isMe: id === rid, sameTab: id === rid, kind: 'user', guest: false, presence: Object.assign({}, mem.presence), updatedAt: mem.updatedAt || 0 })); }
  sendPeers(room) { const r = this.rooms.get(room); if (!r) return; for (const [rid] of r) if (!this.down.has(rid)) this.push(rid, { t: 'peers', room, peers: this.peersFor(room, rid) }); }
  reset(id) { for (const [name, r] of this.rooms) if (r.delete(id)) this.sendPeers(name); this.down.delete(id); this.expired.delete(id); }
  setDown(id, down, expire) { // down: messages are dropped both ways and connected() is false. expire: the others see this player leave the room.
    if (down) { this.down.add(id); if (expire) this.expired.add(id); } else { this.down.delete(id); this.expired.delete(id); }
    for (const [name, r] of this.rooms) if (r.has(id)) { this.sendPeers(name); this.push(id, { t: 'conn', room: name, up: !down }); } // (a connection event is per room)
  }
  inject(room, topic, data, toIds) { const r = this.rooms.get(room); if (!r) return; for (const [rid] of r) if (!toIds || toIds.includes(rid)) this.deliver(rid, room, topic, data, 'other', 'rogue'); } // a message from nobody in particular (hostile or broken)
}

// Give a page a fake window.claude wired to the bus. opt.noClaude leaves window.claude absent; opt.noRoom makes claude.use('room') return null.
async function attachRoom(page, bus, id, opt = {}) {
  if (opt.noClaude) return;
  bus.attach(id, page);
  await page.exposeBinding('__bus', (src, cmd, a) => bus.handle(id, cmd, a));
  await page.addInitScript(o => { window.__SHIM = o; }, { noRoom: !!opt.noRoom, userId: 'u-' + id });
  await page.addInitScript('(' + SHIM + ')()');
}
module.exports = { Bus, attachRoom };
