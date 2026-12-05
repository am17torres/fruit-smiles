// A stand-in for the artifact platform's `room` capability, for tests.
// Each test page gets window.claude.use('room') backed by a relay in this Node process, so several real
// browser pages (separate phones) share named rooms the way the platform does: join(name), presence(patch),
// peers(), onPeers(change), leave(). The relay logs every presence patch a page sends, which lets tests check
// exactly what leaves a player's device.
//
// Modes: 'ok' (default), 'none' (use('room') resolves null: signed out or a public link),
//        'deny' (join() rejects not_permitted).

// runs inside the page, before the game's script
function pageSide(mode) {
  const rooms = {};
  const err = (code, message) => Object.assign(new Error(message || code), { code });
  window.__roomDeliver = ({ name, peers, seq }) => {
    const r = rooms[name];
    if (!r || r.left || seq <= r.seq) return;
    r.seq = seq;
    const prev = new Map(r.peers.map(p => [p.peer, p]));
    const next = peers.map(p => {
      const old = prev.get(p.peer);
      if (old && old.updatedAt === p.updatedAt) return old;
      return Object.freeze({ peer: p.peer, by: null, isMe: p.peer === r.me, sameTab: p.peer === r.me, kind: 'viewer', guest: false,
        presence: Object.freeze({ ...p.presence }), updatedAt: p.updatedAt });
    });
    const ids = new Set(next.map(p => p.peer));
    const change = { peers: Object.freeze(next), joined: next.filter(p => !prev.has(p.peer)), left: [...prev.values()].filter(p => !ids.has(p.peer)), updated: next.filter(p => prev.has(p.peer) && prev.get(p.peer) !== p) };
    r.peers = change.peers;
    for (const l of r.listeners) l.fn(change);
  };
  // the platform ends a room (lost connection that could not be re-joined)
  window.__roomKill = (name, code) => {
    const r = rooms[name];
    if (!r || r.left) return;
    r.left = true;
    for (const l of r.listeners) l.onError && l.onError({ code: code || 'upstream_error', message: 'room ended' });
    r.listeners = [];
  };
  const relay = msg => window.__roomRelay(msg);
  const named = name => {
    const r = rooms[name];
    return Object.freeze({
      name,
      presence: async patch => {
        if (r.left) throw err('invalid_argument', 'left');
        if (!patch || typeof patch !== 'object') throw err('invalid_argument', 'patch');
        for (const k of Object.keys(patch)) if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(k)) throw err('invalid_argument', 'key ' + k);
        const merged = { ...r.mine };
        for (const [k, v] of Object.entries(patch)) { if (v === null) delete merged[k]; else merged[k] = v; }
        if (new TextEncoder().encode(JSON.stringify(merged)).length > 4096) throw err('invalid_argument', 'over 4 KiB');
        r.mine = merged;
        await relay({ op: 'presence', name, patch: JSON.parse(JSON.stringify(patch)) });
      },
      peers: () => r.peers,
      onPeers: (fn, onError) => {
        const l = { fn, onError };
        r.listeners.push(l);
        queueMicrotask(() => { if (!r.left && r.listeners.includes(l)) fn({ peers: r.peers, joined: r.peers, left: [], updated: [] }); });
        return () => { r.listeners = r.listeners.filter(x => x !== l); };
      },
      connected: () => !r.left,
      onConnection: fn => { queueMicrotask(() => fn(!r.left)); return () => {}; },
      emit: async () => {},
      on: () => () => {},
      leave: async () => { if (r.left) return; r.left = true; r.listeners = []; await relay({ op: 'leave', name }); },
    });
  };
  const api = Object.freeze({
    join: async name => {
      if (mode === 'deny') throw err('not_permitted', 'named rooms are not offered');
      if (typeof name !== 'string' || !/^[a-z0-9][a-z0-9_.-]{0,47}$/.test(name)) throw err('invalid_argument', 'room name');
      if (rooms[name] && !rooms[name].left) return rooms[name].obj;
      const { peer } = await relay({ op: 'join', name });
      rooms[name] = { me: peer, peers: Object.freeze([]), listeners: [], seq: -1, mine: {}, left: false };
      rooms[name].obj = named(name);
      return rooms[name].obj;
    },
    presence: async () => {}, peers: () => [], onPeers: () => () => {}, emit: async () => {}, on: () => () => {},
    connected: () => true, onConnection: fn => { queueMicrotask(() => fn(true)); return () => {}; },
  });
  window.claude = { use: async cap => { await new Promise(r => setTimeout(r, 60)); return cap === 'room' && mode !== 'none' ? api : null; } };
}

function createRelay() {
  const rooms = new Map();   // name -> Map(peer -> { page, presence, updatedAt })
  const peerOf = new Map();  // page -> peer label
  const queues = new Map();  // page -> promise chain, so each page hears snapshots in order
  const log = [];            // every presence patch: { peer, room, patch }
  let n = 0, seq = 0;
  const deliver = (page, data) => {
    const q = (queues.get(page) || Promise.resolve()).then(() => page.evaluate(d => window.__roomDeliver && window.__roomDeliver(d), data)).catch(() => {});
    queues.set(page, q);
    return q;
  };
  const broadcast = name => {
    const m = rooms.get(name);
    if (!m) return;
    const data = { name, seq: ++seq, peers: [...m.entries()].map(([peer, v]) => ({ peer, presence: v.presence, updatedAt: v.updatedAt })) };
    for (const v of m.values()) deliver(v.page, data);
  };
  const handle = (page, msg) => {
    if (!peerOf.has(page)) {
      peerOf.set(page, 'peer' + (++n));
      page.on('close', () => { for (const [name, m] of rooms) if (m.delete(peerOf.get(page))) broadcast(name); });
    }
    const me = peerOf.get(page);
    if (msg.op === 'join') {
      if (!rooms.has(msg.name)) rooms.set(msg.name, new Map());
      rooms.get(msg.name).set(me, { page, presence: {}, updatedAt: Date.now() });
      setTimeout(() => broadcast(msg.name), 20);
      return { peer: me };
    }
    if (msg.op === 'presence') {
      log.push({ peer: me, room: msg.name, patch: msg.patch });
      const v = rooms.get(msg.name) && rooms.get(msg.name).get(me);
      if (v) {
        const p = { ...v.presence };
        for (const [k, val] of Object.entries(msg.patch)) { if (val === null) delete p[k]; else p[k] = val; }
        v.presence = p; v.updatedAt = Date.now();
        setTimeout(() => broadcast(msg.name), 20);
      }
      return true;
    }
    if (msg.op === 'leave') {
      const m = rooms.get(msg.name);
      if (m && m.delete(me)) broadcast(msg.name);
      return true;
    }
    return false;
  };
  return {
    log, rooms,
    // who is in a room, as the relay sees it
    members: name => [...(rooms.get(name) || new Map()).values()].map(v => v.presence),
    // a peer that sets its own presence (another player the test drives directly from Node)
    attach: async (context, page, mode = 'ok') => {
      await context.exposeBinding('__roomRelay', (src, msg) => handle(src.page, msg));
      await page.addInitScript(pageSide, mode);
    },
    // the platform drops a page out of a room
    kill: async (page, name) => { const m = rooms.get(name); if (m) m.delete(peerOf.get(page)); await page.evaluate(n => window.__roomKill(n), name); broadcast(name); },
  };
}

// another player, as a bare page that only joins a room and sets its presence (cheaper than a whole game)
async function addBot(browser, relay, code, presence) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await relay.attach(context, page);
  await page.goto('data:text/html,<title>bot</title>');
  await page.evaluate(async ([name, p]) => {
    const room = await (await window.claude.use('room')).join(name);
    window.__bot = room;
    await room.presence(p);
  }, ['fs-' + code.toLowerCase(), presence]);
  return {
    set: p => page.evaluate(p => window.__bot.presence(p), p),
    leave: () => page.evaluate(() => window.__bot.leave()),
    close: () => context.close(),
  };
}

module.exports = { createRelay, pageSide, addBot };
