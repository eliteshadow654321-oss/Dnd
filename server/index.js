// Emberhold server: serves the web app and keeps every table in sync in real time.
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { Server } from 'socket.io';
import { roll } from '../public/js/shared/dice.js';
import { validateMap, validateProp, resizeMap, createMap, TERRAIN, PROPS, clampSize } from '../public/js/shared/map.js';
import { generate, GENERATORS } from '../public/js/shared/generator.js';
import {
  publicInitiative, DATA_DIR, createRoom, getRoom, save, flushAll, viewFor, createScene, newId, canSeeMessage,
} from './rooms.js';

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 2e6 });

app.use(express.static(path.resolve('public'), { extensions: ['html'] }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true }));

const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
app.post('/api/upload', express.raw({ type: Object.keys(IMAGE_TYPES), limit: '12mb' }), (req, res) => {
  const room = getRoom(String(req.query.table || ''));
  if (!room) return res.status(404).json({ error: 'Unknown table' });
  const ext = IMAGE_TYPES[req.headers['content-type']];
  if (!ext || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: 'Please upload a PNG, JPG, WebP or GIF image' });
  }
  const name = `${crypto.createHash('sha256').update(req.body).digest('hex').slice(0, 32)}.${ext}`;
  const file = path.join(UPLOAD_DIR, name);
  if (!fs.existsSync(file)) fs.writeFileSync(file, req.body);
  res.json({ url: `/uploads/${name}` });
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// ---------- helpers ----------
const str = (v, max = 60) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v, lo, hi, dflt = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : dflt;
};
const color = (v, dflt) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : dflt);
const CONDITIONS = [
  'blinded', 'charmed', 'deafened', 'frightened', 'grappled', 'incapacitated', 'invisible', 'paralyzed',
  'petrified', 'poisoned', 'prone', 'restrained', 'stunned', 'unconscious', 'concentrating', 'exhausted',
];
const PLAYER_COLORS = ['#e8a33d', '#4fb3d9', '#9b7fe6', '#5fc77a', '#e86d6d', '#e0d15a', '#e07ac2', '#7ad1c4'];

function cleanTokenPatch(patch, isGM) {
  const out = {};
  if (!patch || typeof patch !== 'object') return out;
  if ('x' in patch) out.x = num(patch.x, -5, 200);
  if ('y' in patch) out.y = num(patch.y, -5, 200);
  if ('hp' in patch) out.hp = Math.round(num(patch.hp, -999, 9999));
  if ('tempHp' in patch) out.tempHp = Math.round(num(patch.tempHp, 0, 999));
  if ('conditions' in patch && Array.isArray(patch.conditions)) {
    out.conditions = [...new Set(patch.conditions.filter((c) => CONDITIONS.includes(c)))];
  }
  if ('name' in patch) out.name = str(patch.name, 40) || 'Token';
  if ('color' in patch) out.color = color(patch.color, '#888888');
  if ('img' in patch) out.img = typeof patch.img === 'string' && patch.img.startsWith('/uploads/') ? patch.img.slice(0, 120) : null;
  if ('maxHp' in patch) out.maxHp = Math.round(num(patch.maxHp, 0, 9999));
  if ('ac' in patch) out.ac = Math.round(num(patch.ac, 0, 50));
  if ('size' in patch) out.size = num(patch.size, 0.5, 6, 1);
  if ('initMod' in patch) out.initMod = Math.round(num(patch.initMod, -10, 20));
  if (isGM) {
    if ('owner' in patch) out.owner = typeof patch.owner === 'string' ? patch.owner.slice(0, 40) : null;
    if ('hidden' in patch) out.hidden = !!patch.hidden;
    if ('kind' in patch) out.kind = ['pc', 'npc', 'monster'].includes(patch.kind) ? patch.kind : 'monster';
  }
  return out;
}

function newToken(data, isGM, playerId) {
  const base = {
    id: newId('t'),
    name: 'Token', x: 0, y: 0, size: 1, color: '#c0392b', img: null,
    hp: 10, maxHp: 10, tempHp: 0, ac: 10, initMod: 0, conditions: [],
    owner: isGM ? null : playerId, hidden: false, kind: isGM ? 'monster' : 'pc',
  };
  return { ...base, ...cleanTokenPatch(data, isGM), ...(isGM ? {} : { owner: playerId, hidden: false, kind: 'pc' }) };
}

// ---------- realtime ----------
io.on('connection', (socket) => {
  let room = null;
  let me = null; // { playerId, isGM }

  const gmChan = () => `${room.code}:gm`;
  const playerChan = () => `${room.code}:players`;
  const requireGM = () => room && me?.isGM;
  const scene = (id) => room?.scenes[id];
  const touch = () => save(room);

  /** Send to GM (everything) and to players (only if visible & on the active scene). */
  function emitScoped(event, sceneId, payload, visibleToPlayers = true) {
    io.to(gmChan()).emit(event, payload);
    if (visibleToPlayers && sceneId === room.activeScene) io.to(playerChan()).emit(event, payload);
  }

  function emitToken(sceneId, token, prevHidden = token.hidden) {
    io.to(gmChan()).emit('token:upsert', { sceneId, token });
    if (sceneId !== room.activeScene) return;
    if (token.hidden) {
      if (!prevHidden) io.to(playerChan()).emit('token:remove', { sceneId, id: token.id });
    } else io.to(playerChan()).emit('token:upsert', { sceneId, token });
  }

  function pushChat(msg) {
    const full = { id: newId('m'), ts: Date.now(), ...msg };
    room.chat.push(full);
    if (room.chat.length > 300) room.chat.splice(0, room.chat.length - 300);
    for (const s of io.sockets.adapter.rooms.get(room.code) || []) {
      const sock = io.sockets.sockets.get(s);
      if (sock && canSeeMessage(full, sock.data.isGM, sock.data.playerId)) sock.emit('chat:new', full);
    }
    touch();
    return full;
  }

  function sendInitiative() {
    io.to(gmChan()).emit('initiative', room.initiative);
    io.to(playerChan()).emit('initiative', publicInitiative(room.initiative));
  }

  function sendPlayers() {
    const online = new Set();
    for (const s of io.sockets.adapter.rooms.get(room.code) || []) online.add(io.sockets.sockets.get(s)?.data.playerId);
    for (const [id, p] of Object.entries(room.players)) p.online = online.has(id);
    io.to(room.code).emit('players', room.players);
  }

  socket.on('table:create', (data, ack) => {
    if (typeof ack !== 'function') return;
    const r = createRoom(str(data?.name, 60) || 'Our adventure');
    ack({ ok: true, code: r.code, gmKey: r.gmKey });
  });

  socket.on('table:join', (data, ack) => {
    if (typeof ack !== 'function') return;
    const r = getRoom(str(data?.code, 8).toUpperCase());
    if (!r) return ack({ ok: false, error: "We couldn't find a table with that code." });
    const playerId = str(data?.playerId, 40);
    const name = str(data?.name, 30);
    if (!playerId || !name) return ack({ ok: false, error: 'Please enter your name.' });
    const isGM = typeof data?.gmKey === 'string' && data.gmKey.length === r.gmKey.length
      && crypto.timingSafeEqual(Buffer.from(data.gmKey), Buffer.from(r.gmKey));
    if (room) socket.leave(room.code);
    room = r;
    me = { playerId, isGM };
    socket.data.playerId = playerId;
    socket.data.isGM = isGM;
    const existing = room.players[playerId];
    const usedColors = Object.values(room.players).map((p) => p.color);
    room.players[playerId] = {
      id: playerId,
      name,
      isGM: isGM || existing?.isGM || false,
      color: existing?.color || PLAYER_COLORS.find((c) => !usedColors.includes(c)) || PLAYER_COLORS[0],
      online: true,
    };
    if (isGM) room.players[playerId].isGM = true;
    socket.join(room.code);
    socket.join(isGM ? gmChan() : playerChan());
    touch();
    ack({ ok: true, isGM, playerId, state: viewFor(room, isGM, playerId) });
    sendPlayers();
  });

  socket.on('disconnect', () => {
    if (room) sendPlayers();
  });

  // ----- scenes (GM only) -----
  socket.on('scene:create', (data, ack) => {
    if (!requireGM()) return;
    let map;
    try {
      map = data?.generator ? generate(data.generator, data.w ?? 30, data.h ?? 20, Date.now()) : createMap(data?.w ?? 30, data?.h ?? 20, 3);
    } catch {
      map = createMap(30, 20, 3);
    }
    const s = createScene(str(data?.name, 40) || 'New scene', map);
    room.scenes[s.id] = s;
    room.sceneOrder.push(s.id);
    touch();
    io.to(gmChan()).emit('scene:upsert', { scene: s, sceneOrder: room.sceneOrder });
    if (typeof ack === 'function') ack({ id: s.id });
  });

  socket.on('scene:rename', (data) => {
    if (!requireGM() || !scene(data?.id)) return;
    room.scenes[data.id].name = str(data.name, 40) || 'Scene';
    touch();
    emitScoped('scene:rename', data.id, { id: data.id, name: room.scenes[data.id].name });
  });

  socket.on('scene:delete', (data) => {
    if (!requireGM() || !scene(data?.id) || room.sceneOrder.length <= 1 || data.id === room.activeScene) return;
    delete room.scenes[data.id];
    room.sceneOrder = room.sceneOrder.filter((id) => id !== data.id);
    touch();
    io.to(gmChan()).emit('scene:delete', { id: data.id, sceneOrder: room.sceneOrder });
  });

  socket.on('scene:activate', (data) => {
    if (!requireGM() || !scene(data?.id)) return;
    room.activeScene = data.id;
    touch();
    io.to(gmChan()).emit('scene:activate', { id: data.id });
    for (const s of io.sockets.adapter.rooms.get(playerChan()) || []) {
      const sock = io.sockets.sockets.get(s);
      sock?.emit('state', viewFor(room, false, sock.data.playerId));
    }
    pushChat({ from: 'system', name: 'Table', text: `The party moves to ${room.scenes[data.id].name}.` });
  });

  // ----- map editing (GM only) -----
  socket.on('map:paint', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    if (!s || !Array.isArray(data.changes) || data.changes.length > 20000) return;
    const applied = [];
    for (const c of data.changes) {
      if (!Array.isArray(c)) continue;
      const [i, layer, v] = c;
      if (!Number.isInteger(i) || i < 0 || i >= s.map.w * s.map.h || !Number.isInteger(v)) continue;
      if (layer === 'f' && v >= 0 && v < TERRAIN.length) s.map.floor[i] = v;
      else if (layer === 'w' && v >= 0 && v <= 3) s.map.walls[i] = v;
      else continue;
      applied.push([i, layer, v]);
    }
    if (!applied.length) return;
    touch();
    socket.to(gmChan()).emit('map:paint', { sceneId: s.id, changes: applied });
    if (s.id === room.activeScene) io.to(playerChan()).emit('map:paint', { sceneId: s.id, changes: applied });
  });

  // Players can open/close doors (that's half the fun)
  socket.on('door:toggle', (data) => {
    const s = room && me && scene(data?.sceneId);
    if (!s || (!me.isGM && s.id !== room.activeScene)) return;
    const i = data.i;
    if (!Number.isInteger(i) || i < 0 || i >= s.map.walls.length) return;
    const w = s.map.walls[i];
    if (w !== 2 && w !== 3) return;
    s.map.walls[i] = w === 2 ? 3 : 2;
    touch();
    emitScoped('map:paint', s.id, { sceneId: s.id, changes: [[i, 'w', s.map.walls[i]]] });
  });

  socket.on('map:replace', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    if (!s) return;
    let map;
    if (data.generator) {
      if (!GENERATORS[data.generator]) return;
      map = generate(data.generator, clampSize(data.w ?? s.map.w), clampSize(data.h ?? s.map.h), Number(data.seed) || Date.now());
      map.bg = null;
    } else if (data.resize) {
      map = resizeMap(s.map, data.w, data.h);
    } else if (data.clear) {
      map = createMap(s.map.w, s.map.h, Number.isInteger(data.fill) ? data.fill : 0);
    } else {
      map = validateMap(data.map);
    }
    if (!map) return;
    s.map = map;
    touch();
    emitScoped('map:replace', s.id, { sceneId: s.id, map });
  });

  socket.on('map:bg', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    if (!s) return;
    s.map.bg = typeof data.bg === 'string' && data.bg.startsWith('/uploads/') ? data.bg.slice(0, 120) : null;
    touch();
    emitScoped('map:bg', s.id, { sceneId: s.id, bg: s.map.bg });
  });

  socket.on('prop:add', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    const p = s && validateProp({ ...data.prop, id: newId('p') });
    if (!p || s.map.props.length >= 2000) return;
    s.map.props.push(p);
    touch();
    emitScoped('prop:upsert', s.id, { sceneId: s.id, prop: p });
  });

  socket.on('prop:update', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    if (!s) return;
    const k = s.map.props.findIndex((p) => p.id === data.prop?.id);
    const p = k >= 0 && validateProp({ ...s.map.props[k], ...data.prop, type: s.map.props[k].type });
    if (!p) return;
    s.map.props[k] = p;
    touch();
    emitScoped('prop:upsert', s.id, { sceneId: s.id, prop: p });
  });

  socket.on('prop:remove', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    if (!s) return;
    const ids = new Set(Array.isArray(data.ids) ? data.ids : [data.id]);
    s.map.props = s.map.props.filter((p) => !ids.has(p.id));
    touch();
    emitScoped('prop:remove', s.id, { sceneId: s.id, ids: [...ids] });
  });

  // ----- tokens -----
  socket.on('token:add', (data) => {
    const s = room && me && scene(data?.sceneId);
    if (!s || (!me.isGM && s.id !== room.activeScene)) return;
    if (Object.keys(s.tokens).length >= 500) return;
    const t = newToken(data.token, me.isGM, me.playerId);
    s.tokens[t.id] = t;
    touch();
    emitToken(s.id, t, true);
  });

  socket.on('token:update', (data) => {
    const s = room && me && scene(data?.sceneId);
    const t = s?.tokens[data?.id];
    if (!t) return;
    if (!me.isGM && (t.owner !== me.playerId || s.id !== room.activeScene)) return;
    const prevHidden = t.hidden;
    Object.assign(t, cleanTokenPatch(data.patch, me.isGM));
    touch();
    emitToken(s.id, t, prevHidden);
  });

  socket.on('token:remove', (data) => {
    const s = room && me && scene(data?.sceneId);
    const t = s?.tokens[data?.id];
    if (!t || (!me.isGM && t.owner !== me.playerId)) return;
    delete s.tokens[t.id];
    room.initiative.entries = room.initiative.entries.filter((e) => e.tokenId !== t.id);
    touch();
    emitScoped('token:remove', s.id, { sceneId: s.id, id: t.id });
    sendInitiative();
  });

  // ----- dice & chat -----
  socket.on('roll', (data) => {
    if (!room || !me) return;
    const who = room.players[me.playerId];
    try {
      const result = roll(str(data?.expr, 200));
      pushChat({
        from: me.playerId,
        name: str(data?.as, 40) || who?.name || 'Someone',
        color: who?.color,
        label: str(data?.label, 60),
        roll: result,
        gmOnly: !!data?.secret,
      });
    } catch (err) {
      socket.emit('toast', { kind: 'error', text: err.message });
    }
  });

  socket.on('chat', (data) => {
    if (!room || !me) return;
    const text = str(data?.text, 1000);
    if (!text) return;
    const who = room.players[me.playerId];
    pushChat({ from: me.playerId, name: who?.name || 'Someone', color: who?.color, text, gmOnly: !!data?.secret });
  });

  socket.on('ping', (data) => {
    if (!room || !me) return;
    const who = room.players[me.playerId];
    socket.to(room.code).emit('ping', {
      sceneId: str(data?.sceneId, 40), x: num(data?.x, -10, 500), y: num(data?.y, -10, 500),
      color: who?.color || '#fff', name: who?.name, focus: me.isGM && !!data?.focus,
    });
  });

  // ----- initiative -----
  socket.on('initiative:roll', (data) => {
    if (!room || !me) return;
    const s = scene(room.activeScene);
    const ids = Array.isArray(data?.tokenIds) ? data.tokenIds : [];
    for (const id of ids) {
      const t = s.tokens[id];
      if (!t || (!me.isGM && t.owner !== me.playerId)) continue;
      const mod = t.initMod || 0;
      const r = roll(`1d20${mod >= 0 ? '+' : ''}${mod}`);
      room.initiative.entries = room.initiative.entries.filter((e) => e.tokenId !== id);
      room.initiative.entries.push({ tokenId: id, name: t.name, value: r.total, hidden: t.hidden });
      pushChat({ from: me.playerId, name: t.name, color: t.color, label: 'Initiative', roll: r, gmOnly: t.hidden });
    }
    room.initiative.entries.sort((a, b) => b.value - a.value);
    touch();
    sendInitiative();
  });

  socket.on('initiative:set', (data) => {
    if (!requireGM()) return;
    const init = data?.initiative;
    if (!init || !Array.isArray(init.entries)) return;
    room.initiative = {
      entries: init.entries.slice(0, 100).map((e) => ({
        tokenId: str(e.tokenId, 40) || null, name: str(e.name, 40) || '?', value: Math.round(num(e.value, -50, 100)), hidden: !!e.hidden,
      })),
      turn: Math.round(num(init.turn, 0, 99)),
      round: Math.round(num(init.round, 1, 9999, 1)),
      active: !!init.active,
    };
    touch();
    sendInitiative();
  });

  socket.on('table:rename', (data) => {
    if (!requireGM()) return;
    room.name = str(data?.name, 60) || room.name;
    touch();
    io.to(room.code).emit('table:rename', { name: room.name });
  });
});

server.listen(PORT, () => {
  console.log(`\n  Emberhold is running → http://localhost:${PORT}\n`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    flushAll();
    process.exit(0);
  });
}
