// Emberhold server: serves the web app and keeps every table in sync in real time.
import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { Server } from 'socket.io';
import { roll } from '../public/js/shared/dice.js';
import { layerOf, validateMap, validateProp, resizeMap, createMap, PAPER, TERRAIN, PROPS, clampSize } from '../public/js/shared/map.js';
import { parse as parseDice } from '../public/js/shared/dice.js';
import { simulate, resolveAttack, attacksOf, gap, lineOfSight, sideOf, alive, narrate } from '../public/js/shared/combat.js';
import { HEROES } from '../public/js/shared/bestiary.js';
import { maybeRunAI, advanceTurn } from './ai.js';
import { brainEnabled } from './brain.js';
import { buildSoloScene, spottedGroup, placeNear, monstersFromList } from './solo.js';
import { cleanFog, markExplored, emptyExplored, FOG_MODES, LIGHTING } from '../public/js/shared/vision.js';
import { cleanSheet } from '../public/js/shared/sheet.js';
import { ddbCharacterId } from '../public/js/shared/sheetimport.js';
import { HEALS, changeItems, countName, giveItem, takeItem } from '../public/js/shared/items.js';
import { itemName } from '../public/js/shared/gear.js';
import { castSpell, shortRest, longRest, deathSave } from '../public/js/shared/play.js';
import { resolveArea, concentrationCheck, startConcentration, dropConcentration, tickEffects, cleanEffects, spellDuration, tokenInCells, SAVE_ABILITIES, ABILITY_NAME } from '../public/js/shared/effects.js';
import { templateGeom } from '../public/js/shared/areas.js';
import { askSage } from './sage.js';
import { writeRecap } from './recap.js';
import { initDb, loadAllRooms, flushDb, dbEnabled, saveUploadDb, getUploadDb } from './db.js';
import { cleanPack, searchLibrary } from '../public/js/shared/packs.js';
import { createZone, wanderTick, refreshZones, npcReply } from './zones.js';
import { ZONE_SHAPES, zoneCells } from '../public/js/shared/zones.js';
import {
  publicInitiative, DATA_DIR, preloadRooms, createRoom, getRoom, save, flushAll, viewFor, createScene, newId, canSeeMessage, fogOf, cleanAmbience, loadedRooms, publicToken, handoutVisible, librarySummary, libraryFor,
} from './rooms.js';

const PORT = Number(process.env.PORT) || 3000;
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const app = express();
const server = http.createServer(app);
const io = new Server(server, { maxHttpBufferSize: 25e6 });

app.use(express.static(path.resolve('public'), { extensions: ['html'] }));
app.use('/uploads', express.static(UPLOAD_DIR, { maxAge: '30d', immutable: true }));
// with a database, pictures live there too: fetch one into the local cache the first time it's asked for
app.get('/uploads/:name', async (req, res) => {
  const name = String(req.params.name);
  if (!dbEnabled() || !/^[a-f0-9]{32}\.(png|jpg|webp|gif)$/.test(name)) return res.status(404).end();
  try {
    const row = await getUploadDb(name);
    if (!row) return res.status(404).end();
    fs.writeFileSync(path.join(UPLOAD_DIR, name), row.data);
    res.set('Cache-Control', 'public, max-age=2592000, immutable').type(row.type).send(row.data);
  } catch {
    res.status(500).end();
  }
});
// PDF reading happens in the browser, so a book never has to be uploaded whole
app.use('/vendor/pdfjs', express.static(path.resolve('node_modules/pdfjs-dist/build'), { maxAge: '7d' }));

const IMAGE_TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
app.post('/api/upload', express.raw({ type: Object.keys(IMAGE_TYPES), limit: '30mb' }), (req, res) => {
  const room = getRoom(String(req.query.table || ''));
  if (!room) return res.status(404).json({ error: 'Unknown table' });
  const ext = IMAGE_TYPES[req.headers['content-type']];
  if (!ext || !Buffer.isBuffer(req.body) || req.body.length === 0) {
    return res.status(400).json({ error: 'Please upload a PNG, JPG, WebP or GIF image' });
  }
  const name = `${crypto.createHash('sha256').update(req.body).digest('hex').slice(0, 32)}.${ext}`;
  const file = path.join(UPLOAD_DIR, name);
  if (!fs.existsSync(file)) fs.writeFileSync(file, req.body);
  if (dbEnabled()) saveUploadDb(name, req.headers['content-type'], req.body).catch((err) => console.error('[db] upload not saved', err.message));
  res.json({ url: `/uploads/${name}` });
});

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// ---------- campaign backup and restore ----------
// One file with the whole table and every picture it uses, so it can move to another server.
app.get('/api/backup', async (req, res) => {
  const room = getRoom(String(req.query.table || ''));
  if (!room || typeof req.query.key !== 'string' || req.query.key !== room.gmKey) return res.status(403).json({ error: 'Only the GM can download a backup.' });
  flushAll();
  const json = JSON.stringify(room);
  const uploads = {};
  for (const name of new Set(json.match(/\/uploads\/[a-f0-9]{32}\.(?:png|jpg|webp|gif)/g) || [])) {
    const file = name.slice('/uploads/'.length);
    try {
      const p = path.join(UPLOAD_DIR, file);
      if (fs.existsSync(p)) uploads[file] = fs.readFileSync(p).toString('base64');
      else if (dbEnabled()) {
        const row = await getUploadDb(file);
        if (row) uploads[file] = Buffer.from(row.data).toString('base64');
      }
    } catch {
      /* a missing picture shouldn't stop the backup */
    }
  }
  const { gmKey, ...rest } = room;
  const stamp = new Date().toISOString().slice(0, 10);
  const safe = (room.name || 'table').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-').slice(0, 40) || 'table';
  res.set('Content-Disposition', `attachment; filename="${safe}-${stamp}.emberhold-backup.json"`);
  res.type('application/json').send(JSON.stringify({ emberholdBackup: 1, savedAt: Date.now(), room: rest, uploads }));
});

app.post('/api/restore', express.json({ limit: '300mb' }), async (req, res) => {
  const data = req.body;
  if (!data || data.emberholdBackup !== 1 || !data.room || typeof data.room !== 'object') return res.status(400).json({ error: 'That isn’t an Emberhold backup file.' });
  let room;
  try {
    room = restoreRoom(data.room);
  } catch (err) {
    return res.status(400).json({ error: `That backup couldn’t be read: ${err.message}` });
  }
  for (const [name, b64] of Object.entries(data.uploads || {})) {
    const m = /^[a-f0-9]{32}\.(png|jpg|webp|gif)$/.exec(name);
    if (!m || typeof b64 !== 'string') continue;
    const buf = Buffer.from(b64, 'base64');
    if (!buf.length || buf.length > 30 * 1024 * 1024) continue;
    const file = path.join(UPLOAD_DIR, name);
    if (!fs.existsSync(file)) fs.writeFileSync(file, buf);
    if (dbEnabled()) await saveUploadDb(name, `image/${m[1] === 'jpg' ? 'jpeg' : m[1]}`, buf).catch(() => {});
  }
  res.json({ ok: true, code: room.code, gmKey: room.gmKey, name: room.name });
});

const cleanList = (list) => (Array.isArray(list) ? list : [])
  .map((e) => [str(e?.[0], 50), Math.round(num(e?.[1], 0, 20))])
  .filter(([n, c]) => n && c > 0)
  .slice(0, 12);

// Rebuild a table from a backup, cleaning every part the same way live edits are cleaned.
function restoreRoom(src) {
  const plain = (o, maxLen = 2000) => Object.fromEntries(Object.entries(o && typeof o === 'object' && !Array.isArray(o) ? o : {}).slice(0, 40).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => [String(k).slice(0, 40), typeof v === 'string' ? v.slice(0, maxLen) : v]));
  const fresh = createRoom(str(src.name, 60) || 'Restored table');
  const scenes = {};
  const order = [];
  for (const id of (Array.isArray(src.sceneOrder) ? src.sceneOrder : Object.keys(src.scenes || {})).slice(0, 60)) {
    const sc = src.scenes?.[id];
    const map = sc && validateMap(sc.map);
    if (!map || typeof id !== 'string' || !/^[\w-]{1,40}$/.test(id)) continue;
    const s = createScene(str(sc.name, 40) || 'Scene', map);
    s.id = id;
    s.fog = cleanFog(sc.fog || {}, map);
    s.ambience = cleanAmbience(sc.ambience || {});
    s.drawings = (Array.isArray(sc.drawings) ? sc.drawings : []).slice(0, 300).map((d) => {
      const c = cleanDrawing(d);
      if (c) Object.assign(c, { id: str(d.id, 40) || newId('d'), owner: str(d.owner, 40) || null });
      return c;
    }).filter(Boolean);
    for (const t of Object.values(sc.tokens || {}).slice(0, 500)) {
      if (!t || typeof t !== 'object') continue;
      const tk = { ...newToken(t, true, null), id: /^[\w-]{1,40}$/.test(t.id || '') ? t.id : newId('t') };
      if (t.kind === 'npc') {
        if (t.persona) tk.persona = plain(t.persona, 300);
        if (Array.isArray(t.talk)) tk.talk = t.talk.slice(-20).map((x) => plain(x, 600));
        if (typeof t.zoneId === 'string') tk.zoneId = t.zoneId.slice(0, 40);
        if (typeof t.side === 'string') tk.side = t.side.slice(0, 20);
      }
      if (typeof t.concentration === 'string') tk.concentration = t.concentration.slice(0, 40);
      s.tokens[tk.id] = tk;
    }
    s.zones = (Array.isArray(sc.zones) ? sc.zones : []).slice(0, 40).filter((z) => z && ZONE_SHAPES.includes(z.shape)).map((z) => {
      const pt = (p) => ({ x: num(p?.x, 0, 200), y: num(p?.y, 0, 200) });
      const zone = { id: str(z.id, 40) || newId('z'), name: str(z.name, 40) || 'Zone', shape: z.shape, theme: str(z.theme, 30) || 'townsfolk', color: color(z.color, '#888888') };
      if (z.shape === 'lasso') zone.pts = (Array.isArray(z.pts) ? z.pts : []).slice(0, 400).map(pt);
      else Object.assign(zone, { a: pt(z.a), b: pt(z.b) });
      zone.cells = zoneCells(map, zone);
      return zone;
    });
    scenes[id] = s;
    order.push(id);
  }
  if (!order.length) throw new Error('it has no maps in it');
  fresh.scenes = scenes;
  fresh.sceneOrder = order;
  fresh.activeScene = order.includes(src.activeScene) ? src.activeScene : order[0];
  for (const [pid, p] of Object.entries(src.players || {}).slice(0, 50)) {
    if (!/^[\w-]{1,40}$/.test(pid) || !p) continue;
    fresh.players[pid] = { name: str(p.name, 30) || 'Player', color: color(p.color, '#888888'), ...(p.isGM ? { isGM: true } : {}) };
  }
  fresh.journals = Object.fromEntries(Object.entries(src.journals || {}).filter(([pid, t]) => fresh.players[pid] && typeof t === 'string').map(([pid, t]) => [pid, t.slice(0, 20000)]));
  fresh.chat = (Array.isArray(src.chat) ? src.chat : []).slice(-300).filter((m) => m && typeof m === 'object').map((m) => ({
    id: str(m.id, 40) || newId('m'), ts: num(m.ts, 0, 9e15, Date.now()), from: str(m.from, 40), name: str(m.name, 40), color: color(m.color, '#888888'),
    ...(typeof m.text === 'string' ? { text: m.text.slice(0, 2000) } : {}), ...(m.label ? { label: str(m.label, 60) } : {}),
    ...(m.roll && Number.isFinite(m.roll.total) ? { roll: { expression: str(m.roll.expression, 200), total: m.roll.total, detail: [], crit: ['success', 'fail'].includes(m.roll.crit) ? m.roll.crit : null } } : {}),
    ...(m.gmOnly ? { gmOnly: true } : {}), ...(m.to ? { to: str(m.to, 40), toName: str(m.toName, 40) } : {}), ...(m.big ? { big: true } : {}),
  }));
  fresh.handouts = (Array.isArray(src.handouts) ? src.handouts : []).slice(0, 100).map((h) => ({
    id: str(h?.id, 40) || newId('h'), title: str(h?.title, 80) || 'Handout', body: typeof h?.body === 'string' ? h.body.slice(0, 10000) : '',
    img: typeof h?.img === 'string' && h.img.startsWith('/uploads/') ? h.img.slice(0, 120) : null, shared: !!h?.shared,
    to: Array.isArray(h?.to) ? h.to.filter((x) => typeof x === 'string').slice(0, 20) : [], ts: num(h?.ts, 0, 9e15, Date.now()),
  }));
  fresh.notes = typeof src.notes === 'string' ? src.notes.slice(0, 20000) : '';
  fresh.partyNotes = typeof src.partyNotes === 'string' ? src.partyNotes.slice(0, 20000) : '';
  fresh.library = (Array.isArray(src.library) ? src.library : []).slice(0, 40).map((e) => {
    const pack = cleanPack(e);
    return pack ? { id: str(e.id, 40) || newId('lib'), ...pack, shared: !!e.shared, ts: num(e.ts, 0, 9e15, Date.now()) } : null;
  }).filter(Boolean);
  fresh.encounters = (Array.isArray(src.encounters) ? src.encounters : []).slice(0, 60).map((e) => ({ id: str(e?.id, 40) || newId('e'), name: str(e?.name, 50) || 'Encounter', monsters: cleanList(e?.monsters), level: Math.round(num(e?.level, 1, 20, 3)), ts: num(e?.ts, 0, 9e15, Date.now()) })).filter((e) => e.monsters.length);
  fresh.recap = { auto: !!src.recap?.auto, ai: !!src.recap?.ai };
  save(fresh, true);
  return fresh;
}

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
  if ('speed' in patch) out.speed = Math.round(num(patch.speed, 0, 120, 30) / 5) * 5;
  if ('attacks' in patch && Array.isArray(patch.attacks)) out.attacks = patch.attacks.slice(0, 6).map(cleanAttack).filter(Boolean);
  if ('sight' in patch) out.sight = Math.round(num(patch.sight, 0, 300, 60) / 5) * 5;
  if ('sheet' in patch) out.sheet = patch.sheet === null ? null : cleanSheet(patch.sheet);
  if ('effects' in patch) out.effects = cleanEffects(patch.effects, CONDITIONS);
  if ('concentration' in patch) out.concentration = typeof patch.concentration === 'string' && patch.concentration.trim() ? patch.concentration.trim().slice(0, 40) : null;
  if (isGM) {
    if ('owner' in patch) out.owner = typeof patch.owner === 'string' ? patch.owner.slice(0, 40) : null;
    if ('hidden' in patch) out.hidden = !!patch.hidden;
    if ('kind' in patch) out.kind = ['pc', 'npc', 'monster'].includes(patch.kind) ? patch.kind : 'monster';
    if ('group' in patch) out.group = str(patch.group, 40) || null;
  }
  return out;
}

function cleanAttack(a) {
  if (!a || typeof a !== 'object') return null;
  const damage = str(a.damage, 40) || '1d6';
  try {
    parseDice(damage);
  } catch {
    return null;
  }
  const out = {
    name: str(a.name, 30) || 'Attack',
    bonus: Math.round(num(a.bonus, -5, 20)),
    damage,
    range: Math.round(num(a.range, 1, 60, 1)),
  };
  if (a.count) out.count = Math.round(num(a.count, 1, 4, 1));
  if (a.kind === 'heal') out.kind = 'heal';
  if (a.uses !== undefined && a.uses !== null && a.uses !== '') out.uses = Math.round(num(a.uses, 0, 20));
  if (a.maxUses !== undefined && a.maxUses !== null) out.maxUses = Math.round(num(a.maxUses, 0, 20));
  return out;
}

function newToken(data, isGM, playerId) {
  const base = {
    id: newId('t'),
    name: 'Token', x: 0, y: 0, size: 1, color: '#c0392b', img: null,
    hp: 10, maxHp: 10, tempHp: 0, ac: 10, initMod: 0, speed: 30, attacks: [], conditions: [],
    owner: isGM ? null : playerId, hidden: false, kind: isGM ? 'monster' : 'pc',
  };
  return { ...base, ...cleanTokenPatch(data, isGM), ...(isGM ? {} : { owner: playerId, hidden: false, kind: 'pc' }) };
}



// Voice chat connects browsers directly. A STUN server helps them find each other;
// set ICE_SERVERS (JSON) to add a TURN server for very strict networks.
let ICE_SERVERS = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
try {
  if (process.env.ICE_SERVERS) ICE_SERVERS = JSON.parse(process.env.ICE_SERVERS);
} catch {
  console.warn('ICE_SERVERS is not valid JSON; using the default STUN server.');
}

const DRAW_KINDS = ['free', 'line', 'circle', 'cone', 'square'];
function cleanDrawing(d) {
  if (!d || !DRAW_KINDS.includes(d.kind)) return null;
  const pt = (p) => (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)) ? { x: num(p.x, -10, 200), y: num(p.y, -10, 200) } : null);
  const out = { kind: d.kind, color: color(d.color, '#ffd27a'), template: !!d.template };
  if (d.kind === 'free') {
    if (!Array.isArray(d.pts)) return null;
    out.pts = d.pts.slice(0, 800).map(pt).filter(Boolean).map((p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 }));
    if (out.pts.length < 2) return null;
    out.width = num(d.width, 0.03, 1, 0.08);
  } else {
    out.a = pt(d.a);
    out.b = pt(d.b);
    if (!out.a || !out.b) return null;
  }
  return out;
}

// ---------- broadcasting helpers (shared by players' actions and the AI) ----------
const gmChanOf = (room) => `${room.code}:gm`;
const playerChanOf = (room) => `${room.code}:players`;

/** Send to the GM (everything) and to players (only if visible & on the active scene). */
function emitScopedFor(room, event, sceneId, payload, visibleToPlayers = true) {
  io.to(gmChanOf(room)).emit(event, payload);
  if (visibleToPlayers && sceneId === room.activeScene) io.to(playerChanOf(room)).emit(event, payload);
}

function emitTokenFor(room, sceneId, token, prevHidden = token.hidden) {
  io.to(gmChanOf(room)).emit('token:upsert', { sceneId, token });
  if (sceneId !== room.activeScene) return;
  if (token.hidden) {
    if (!prevHidden) io.to(playerChanOf(room)).emit('token:remove', { sceneId, id: token.id });
  } else io.to(playerChanOf(room)).emit('token:upsert', { sceneId, token: publicToken(token) });
}

function pushChatFor(room, msg) {
  const full = { id: newId('m'), ts: Date.now(), ...msg };
  room.chat.push(full);
  if (room.chat.length > 300) room.chat.splice(0, room.chat.length - 300);
  for (const s of io.sockets.adapter.rooms.get(room.code) || []) {
    const sock = io.sockets.sockets.get(s);
    if (sock && canSeeMessage(full, sock.data.isGM, sock.data.playerId)) sock.emit('chat:new', full);
  }
  save(room);
  return full;
}

function sendInitiativeFor(room) {
  io.to(gmChanOf(room)).emit('initiative', room.initiative);
  io.to(playerChanOf(room)).emit('initiative', publicInitiative(room.initiative));
}

function sendPlayersFor(room) {
  const online = new Set();
  for (const s of io.sockets.adapter.rooms.get(room.code) || []) online.add(io.sockets.sockets.get(s)?.data.playerId);
  for (const [id, p] of Object.entries(room.players)) p.online = online.has(id);
  io.to(room.code).emit('players', room.players);
}

function aiInfo(room) {
  return { enemies: !!room.ai?.enemies, party: !!room.ai?.party, claude: brainEnabled(), solo: !!room.solo };
}

function startCombat(room, fighters) {
  const entries = fighters.map((t) => {
    const r = roll(`1d20${(t.initMod || 0) >= 0 ? '+' : ''}${t.initMod || 0}`);
    return { tokenId: t.id, name: t.name, value: r.total, hidden: t.hidden };
  }).sort((a, b) => b.value - a.value);
  room.initiative = { entries, turn: 0, round: 1, active: true };
  pushChatFor(room, { from: 'narrator', name: 'Narrator', text: `⚔️ Roll for initiative! ${entries.map((e) => `${e.hidden ? 'Unknown creature' : e.name} ${e.value}`).join(' · ')}` });
  save(room);
  sendInitiativeFor(room);
  maybeRunAI(room, broadcast);
}

function checkSpottedFor(room, scene) {
  if (room.initiative.active) return;
  const group = spottedGroup(scene);
  if (!group?.length) return;
  const heroes = Object.values(scene.tokens).filter((t) => sideOf(t) === 'party' && alive(t));
  const name = group[0].groupName;
  pushChatFor(room, { from: 'narrator', name: 'Narrator', big: true, text: `${name ? `${name}! ` : ''}${group.length === 1 ? `${group[0].name} spots you` : `${group.length} enemies spot you`}. Combat begins!` });
  startCombat(room, [...heroes, ...group]);
}

// a concentrating creature that takes damage makes a Constitution save, rolled here for all to see
function afterHurt(room, t, damage) {
  const c = concentrationCheck(t, damage, (e) => roll(e));
  if (!c) return null;
  const gmOnly = !!t.hidden;
  if (c.down) pushChatFor(room, { from: 'narrator', name: 'Narrator', text: `${t.name} drops to 0 hit points and loses concentration on ${c.spell}.`, gmOnly });
  else {
    pushChatFor(room, { from: 'ai', name: t.name, color: t.color, label: `Concentration on ${c.spell} (DC ${c.dc})`, roll: c.roll, gmOnly });
    pushChatFor(room, { from: 'narrator', name: 'Narrator', text: c.kept ? `${t.name} keeps concentrating on ${c.spell}.` : `${t.name} loses concentration: ${c.spell} ends.`, gmOnly });
  }
  return c;
}

// effects count down at the start of each creature's turn
function startTurn(room) {
  const init = room.initiative;
  const s = room.scenes[room.activeScene];
  const t = s?.tokens[init.entries[init.turn]?.tokenId];
  if (!init.active || !t?.effects?.length) return;
  const ended = tickEffects(t);
  for (const e of ended) pushChatFor(room, { from: 'narrator', name: 'Narrator', text: `${e.name} ends on ${t.name}.`, gmOnly: !!t.hidden });
  emitTokenFor(room, s.id, t);
}

const broadcast = { emitScoped: emitScopedFor, emitToken: emitTokenFor, pushChat: pushChatFor, sendInitiative: sendInitiativeFor, afterHurt, startTurn };

// ---------- zone NPCs wander on their own ----------
const WANDER_MS = Number(process.env.WANDER_MS) || 1600;
setInterval(() => {
  for (const room of loadedRooms()) {
    if (!io.sockets.adapter.rooms.get(room.code)?.size) continue;
    const s = room.scenes[room.activeScene];
    if (!s?.zones?.length) continue;
    const inFight = new Set(room.initiative.active ? room.initiative.entries.map((e) => e.tokenId) : []);
    const { moved, barks } = wanderTick(s, Date.now(), inFight);
    for (const t of moved) emitTokenFor(room, s.id, t);
    for (const b of barks) io.to(room.code).emit('npc:say', { sceneId: s.id, id: b.id, text: b.text, bark: true });
    if (moved.length) save(room);
  }
}, WANDER_MS).unref();

// ---------- realtime ----------
io.on('connection', (socket) => {
  let room = null;
  let me = null; // { playerId, isGM }

  const gmChan = () => `${room.code}:gm`;
  const playerChan = () => `${room.code}:players`;
  const requireGM = () => room && me?.isGM;
  const scene = (id) => room?.scenes[id];
  const touch = () => save(room);

  const emitScoped = (...a) => emitScopedFor(room, ...a);
  const emitToken = (...a) => emitTokenFor(room, ...a);
  const pushChat = (msg) => pushChatFor(room, msg);
  const sendInitiative = () => sendInitiativeFor(room);
  const sendPlayers = () => sendPlayersFor(room);
  const checkSpotted = (s) => checkSpottedFor(room, s);

  socket.on('table:create', (data, ack) => {
    if (typeof ack !== 'function') return;
    const r = createRoom(str(data?.name, 60) || 'Our adventure');
    ack({ ok: true, code: r.code, gmKey: r.gmKey });
  });

  socket.on('solo:create', (data, ack) => {
    if (typeof ack !== 'function') return;
    const keys = (Array.isArray(data?.heroes) ? data.heroes : []).filter((k) => HEROES.some((h) => h.key === k)).slice(0, 4);
    const playerId = str(data?.playerId, 40);
    if (!keys.length || !playerId) return ack({ ok: false, error: 'Pick at least one hero.' });
    const r = createRoom(str(data?.name, 60) || 'Solo adventure');
    const built = buildSoloScene(keys, playerId, data?.difficulty === 'hard' ? 'hard' : 'normal', Math.floor(Math.random() * 1e9));
    const s = r.scenes[r.activeScene];
    s.name = 'The Forgotten Halls';
    s.map = built.map;
    s.tokens = built.tokens;
    s.fog = cleanFog({ mode: 'vision', light: 'dark' }, s.map);
    s.ambience = cleanAmbience({ sound: 'dungeon' });
    r.solo = true;
    r.ai = { enemies: true, party: false };
    r.chat.push({ id: newId('m'), ts: Date.now(), from: 'narrator', name: 'Narrator', big: true,
      text: 'Torchlight flickers on wet stone as you descend into the Forgotten Halls. Somewhere ahead, something is waiting. Explore by dragging your heroes. When enemies spot you, combat begins and the AI fights back.' });
    save(r, true);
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
    ack({ ok: true, isGM, playerId, state: { ...viewFor(room, isGM, playerId), ai: aiInfo(room) } });
    if (room.initiative.active) maybeRunAI(room, broadcast);
    sendPlayers();
  });

  socket.on('disconnect', () => {
    if (!room) return;
    if (socket.data.voice) leaveVoice();
    sendPlayers();
  });

  // ----- scenes (GM only) -----
  socket.on('scene:create', (data, ack) => {
    if (!requireGM()) return;
    let map;
    try {
      map = createMap(data?.w ?? 30, data?.h ?? 20, PAPER);
    } catch {
      map = createMap(30, 20, PAPER);
    }
    const s = createScene(str(data?.name, 40) || 'New scene', map, { light: 'day' });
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
      else if (layer === 'k' && v >= 0 && v <= 3) layerOf(s.map, 'k')[i] = v;
      else continue;
      applied.push([i, layer, v]);
    }
    if (!applied.length) return;
    refreshZones(s);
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
    if (data.resize) {
      map = resizeMap(s.map, data.w, data.h);
    } else if (data.clear) {
      map = createMap(s.map.w, s.map.h, TERRAIN[data.fill] ? data.fill : 0);
    } else {
      map = validateMap(data.map);
    }
    if (!map) return;
    s.map = map;
    const light = s.fog?.light;
    s.fog = cleanFog({ mode: s.fog?.mode, light }, map);
    refreshZones(s);
    touch();
    emitScoped('map:replace', s.id, { sceneId: s.id, map, fog: s.fog });
  });

  socket.on('map:bg', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    if (!s) return;
    if ('bg' in data) s.map.bg = typeof data.bg === 'string' && data.bg.startsWith('/uploads/') ? data.bg.slice(0, 120) : null;
    if ('wallsHidden' in data) {
      if (data.wallsHidden) s.map.wallsHidden = true;
      else delete s.map.wallsHidden;
    }
    touch();
    emitScoped('map:bg', s.id, { sceneId: s.id, bg: s.map.bg, wallsHidden: !!s.map.wallsHidden });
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
    const prevHp = t.hp;
    Object.assign(t, cleanTokenPatch(data.patch, me.isGM));
    if (t.hp > 0 && (t.sheet?.death?.s || t.sheet?.death?.f)) t.sheet.death = { s: 0, f: 0 };
    if (t.hp < prevHp) afterHurt(room, t, prevHp - t.hp);
    touch();
    emitToken(s.id, t, prevHidden);
    if (room.solo && s.id === room.activeScene && ('x' in (data.patch || {}) || 'y' in (data.patch || {}))) checkSpotted(s);
    if ('hp' in (data.patch || {}) && room.initiative.active) maybeRunAI(room, broadcast);
  });

  // ----- spells, rests and death saves: the server rolls, so everyone sees a fair result -----
  const myCharacter = (data) => {
    const s = room && me && scene(data?.sceneId);
    const t = s?.tokens[data?.id];
    if (!t || (!me.isGM && t.owner !== me.playerId)) return null;
    if (!t.sheet) {
      socket.emit('toast', { kind: 'error', text: 'This token has no character sheet.' });
      return null;
    }
    return { s, t };
  };
  const applyChar = (s, t, patch) => {
    const prevHidden = t.hidden;
    Object.assign(t, cleanTokenPatch(patch, true));
    if (t.hp > 0 && (t.sheet?.death?.s || t.sheet?.death?.f)) t.sheet.death = { s: 0, f: 0 };
    touch();
    emitToken(s.id, t, prevHidden);
  };
  const charSay = (t, text, extra = {}) => {
    const who = room.players[me.playerId];
    pushChat({ from: me.playerId, name: t.name, color: t.color || who?.color, text: `${t.name} ${text}`, gmOnly: !!t.hidden, ...extra });
  };
  const charRoll = (t, expr, label) => {
    const who = room.players[me.playerId];
    const result = roll(expr);
    pushChat({ from: me.playerId, name: t.name, color: t.color || who?.color, label: str(label, 60), roll: result, gmOnly: !!t.hidden });
    return result;
  };

  // D&D Beyond: fetch a character the player has set to Public, the same data its own sheet loads
  let lastDdb = 0;
  socket.on('ddb:fetch', async (data, ack) => {
    const reply = (r) => typeof ack === 'function' && ack(r);
    if (!room || !me) return reply({ error: 'Join a table first.' });
    const id = ddbCharacterId(data?.url);
    if (!id) return reply({ error: 'Paste the link to the character, like https://www.dndbeyond.com/characters/12345678' });
    if (Date.now() - lastDdb < 3000) return reply({ error: 'One moment, then try again.' });
    lastDdb = Date.now();
    try {
      const res = await fetch(`https://character-service.dndbeyond.com/character/v5/character/${id}`, { signal: AbortSignal.timeout(10000), headers: { accept: 'application/json' } });
      if (res.status === 403 || res.status === 401) return reply({ error: 'D&D Beyond says that character is private. On D&D Beyond open the character, then Manage, Character Settings, and set Character Privacy to Public. Then try again.' });
      if (!res.ok) return reply({ error: `D&D Beyond didn’t send the character (error ${res.status}). Check the link, or try again later.` });
      const text = await res.text();
      if (text.length > 5_000_000) return reply({ error: 'That character is too big to bring in.' });
      reply({ json: text });
    } catch {
      reply({ error: 'Couldn’t reach D&D Beyond. Try again in a minute.' });
    }
  });

  socket.on('char:cast', (data) => {
    const c = myCharacter(data);
    if (!c) return;
    const r = castSpell(c.t, str(data?.spell, 60), Number(data?.slot) || 0);
    if (r.error) return socket.emit('toast', { kind: 'error', text: r.error });
    if (r.slot) applyChar(c.s, c.t, { sheet: { ...r.sheet, classKey: c.t.sheet.classKey, ancestryKey: c.t.sheet.ancestryKey, kit: c.t.sheet.kit } });
    charSay(c.t, r.text);
    const dur = spellDuration(r.spell.text);
    if (dur.concentration) {
      const was = startConcentration(c.t, r.spell.name, dur.rounds);
      if (was && was !== r.spell.name) charSay(c.t, `stops concentrating on ${was}.`);
      charSay(c.t, `is concentrating on ${r.spell.name}${dur.rounds ? ` (up to ${dur.rounds} rounds)` : ''}. Taking damage means a Constitution save to keep it.`);
      applyChar(c.s, c.t, {});
    }
    for (const x of r.rolls) charRoll(c.t, x.expr, x.label);
  });

  socket.on('char:rest', (data) => {
    const c = myCharacter(data);
    if (!c) return;
    const r = data?.kind === 'long' ? longRest(c.t) : shortRest(c.t, data?.dice, (e) => roll(e));
    if (r.error) return socket.emit('toast', { kind: 'error', text: r.error });
    applyChar(c.s, c.t, r.patch);
    charSay(c.t, r.text);
    if (c.t.hp > 0 && room.initiative.active) maybeRunAI(room, broadcast);
  });

  // hand something to another character. Which item is named twice, by place and by name, in case the list just changed
  socket.on('item:give', (data, reply = () => {}) => {
    const c = myCharacter(data);
    if (!c) return reply({ error: 'That isn’t your character.' });
    const to = c.s.tokens[str(data?.to, 40)];
    if (!to || to.id === c.t.id || (!me.isGM && (to.hidden || c.s.id !== room.activeScene || (to.kind === 'monster')))) return reply({ error: 'They aren’t here.' });
    const at = Math.round(Number(data?.at));
    if (!c.t.sheet.items?.[at] || itemName(c.t.sheet.items[at]) !== data?.name) return reply({ error: 'That isn’t there any more.' });
    const r = giveItem(c.t, to, at, data?.n);
    if (r.error) return reply({ error: r.error });
    applyChar(c.s, c.t, r.from);
    applyChar(c.s, to, r.to);
    charSay(c.t, `gives ${countName(r.item, r.count)} to ${to.name}.`, { gmOnly: !!(c.t.hidden || to.hidden) });
    reply({ ok: true });
  });

  socket.on('item:use', (data) => {
    const c = myCharacter(data);
    if (!c) return;
    const at = Math.round(Number(data?.at));
    const item = c.t.sheet.items?.[at];
    if (!item || !HEALS[item.k]) return;
    if (c.t.maxHp && c.t.hp >= c.t.maxHp) return socket.emit('toast', { kind: 'error', text: `${c.t.name} is already at full health.` });
    const got = charRoll(c.t, HEALS[item.k], itemName(item)).total;
    const hp = Math.min(c.t.maxHp || 9999, Math.max(0, c.t.hp) + got);
    const healed = hp - Math.max(0, c.t.hp);
    applyChar(c.s, c.t, { ...changeItems(c.t, takeItem(c.t.sheet.items, at, 1)), hp });
    charSay(c.t, `uses ${itemName(item)} and regains ${healed} hit points.`);
    if (room.initiative.active) maybeRunAI(room, broadcast);
  });

  socket.on('char:deathsave', (data) => {
    const c = myCharacter(data);
    if (!c) return;
    if (c.t.hp > 0) return socket.emit('toast', { kind: 'error', text: 'Death saves are only for characters at 0 hit points.' });
    const result = charRoll(c.t, '1d20', 'Death save');
    const r = deathSave(c.t, result.total);
    applyChar(c.s, c.t, r.patch);
    charSay(c.t, r.text);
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
    const to = str(data?.to, 40);
    if (to) {
      // a whisper: only the two of you see it
      const target = room.players[to];
      if (!target) return socket.emit('toast', { kind: 'error', text: 'Nobody by that name is at this table.' });
      return pushChat({ from: me.playerId, name: who?.name || 'Someone', color: who?.color, text, to, toName: target.name });
    }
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
    maybeRunAI(room, broadcast);
  });

  socket.on('initiative:set', (data) => {
    if (!requireGM()) return;
    const init = data?.initiative;
    if (!init || !Array.isArray(init.entries)) return;
    const was = { turn: room.initiative.turn, round: room.initiative.round };
    room.initiative = {
      entries: init.entries.slice(0, 100).map((e) => ({
        tokenId: str(e.tokenId, 40) || null, name: str(e.name, 40) || '?', value: Math.round(num(e.value, -50, 100)), hidden: !!e.hidden,
      })),
      turn: Math.round(num(init.turn, 0, 99)),
      round: Math.round(num(init.round, 1, 9999, 1)),
      active: !!init.active,
    };
    if (room.initiative.active && (room.initiative.turn !== was.turn || room.initiative.round !== was.round)) startTurn(room);
    touch();
    sendInitiative();
    maybeRunAI(room, broadcast);
  });

  // ----- combat actions -----
  socket.on('initiative:end-turn', () => {
    if (!room || !me) return;
    const init = room.initiative;
    const entry = init.entries[init.turn];
    const t = room.scenes[room.activeScene]?.tokens[entry?.tokenId];
    if (!init.active || (!me.isGM && t?.owner !== me.playerId)) return;
    advanceTurn(room);
    startTurn(room);
    touch();
    sendInitiative();
    maybeRunAI(room, broadcast);
  });

  socket.on('ai:set', (data) => {
    if (!requireGM()) return;
    room.ai = { ...(room.ai || {}), enemies: !!data?.enemies };
    touch();
    io.to(room.code).emit('ai', aiInfo(room));
    maybeRunAI(room, broadcast);
  });

  socket.on('attack:make', (data, ack) => {
    const reply = (r) => typeof ack === 'function' && ack(r);
    const s = room && me && scene(room.activeScene);
    const attacker = s?.tokens[data?.attackerId];
    const target = s?.tokens[data?.targetId];
    if (!attacker || !target) return reply({ error: 'Pick a target on the map.' });
    if (!me.isGM && attacker.owner !== me.playerId) return reply({ error: "That isn't your character." });
    const attack = attacksOf(attacker)[Number(data.attackIndex) || 0];
    if (!attack) return reply({ error: 'Unknown attack.' });
    if (attack.uses !== undefined && attack.uses <= 0) return reply({ error: `${attack.name} is used up.` });
    const g = gap(attacker, target);
    if (g > attack.range) return reply({ error: `Out of range: ${target.name} is ${g * 5} ft away and ${attack.name} reaches ${attack.range * 5} ft.` });
    if (attack.range > 1 && !lineOfSight(s.map, attacker, target)) return reply({ error: `You can't see ${target.name} from there.` });
    const tokens = Object.values(s.tokens);
    const prevHidden = target.hidden;
    if (attack.uses !== undefined && attack.kind !== 'heal') attack.uses -= 1;
    const ev = resolveAttack(attacker, target, attack, tokens, s.map);
    const byId = (id) => s.tokens[id];
    if (ev.type === 'attack') {
      pushChat({ from: me.playerId, name: attacker.name, color: attacker.color, label: `${attack.name} vs ${target.name}${me.isGM || !target.hidden ? ` (AC ${target.ac})` : ''}`, roll: ev.toHit, dmg: ev.dmgRoll ? { total: ev.damage, expression: ev.dmgRoll.expression } : null, hit: ev.hit });
    }
    const text = narrate(ev, byId);
    if (text) pushChat({ from: 'narrator', name: 'Narrator', text });
    if (ev.damage) afterHurt(room, target, ev.damage);
    touch();
    emitToken(s.id, target, prevHidden);
    emitToken(s.id, attacker);
    reply({ ok: true });
    maybeRunAI(room, broadcast);
  });

  socket.on('sim:run', (data, ack) => {
    if (!requireGM() || typeof ack !== 'function') return;
    const s = scene(room.activeScene);
    const tokens = Object.values(s.tokens);
    const started = Date.now();
    const result = simulate(tokens, s.map, Math.round(num(data?.runs, 10, 1000, 300)));
    ack({ ...result, ms: Date.now() - started });
  });

  socket.on('sim:watch', () => {
    if (!requireGM()) return;
    const s = scene(room.activeScene);
    const fighters = Object.values(s.tokens).filter((t) => sideOf(t) !== 'neutral' && alive(t));
    if (!fighters.some((t) => sideOf(t) === 'party') || !fighters.some((t) => sideOf(t) === 'enemy')) {
      return socket.emit('toast', { kind: 'error', text: 'Put at least one player character and one monster on the map first.' });
    }
    room.ai = { ...(room.ai || {}), enemies: true, party: true };
    io.to(room.code).emit('ai', aiInfo(room));
    pushChat({ from: 'narrator', name: 'Narrator', text: 'Simulation: the AI takes control of both sides. Watch how the fight plays out!', big: true });
    startCombat(room, fighters);
  });

  // ----- GM tools -----
  socket.on('gm:notes', (data) => {
    if (!requireGM()) return;
    room.notes = typeof data?.text === 'string' ? data.text.slice(0, 50000) : '';
    touch();
    socket.to(gmChan()).emit('gm:notes', { text: room.notes });
  });

  // each player gets only the handouts meant for them
  const eachPlayer = (fn) => {
    for (const id of io.sockets.adapter.rooms.get(playerChan()) || []) {
      const sock = io.sockets.sockets.get(id);
      if (sock) fn(sock, sock.data.playerId);
    }
  };
  const sendHandouts = () => {
    io.to(gmChan()).emit('handouts', room.handouts);
    eachPlayer((sock, pid) => sock.emit('handouts', room.handouts.filter((h) => handoutVisible(h, false, pid))));
  };

  socket.on('handout:save', (data, ack) => {
    if (!requireGM()) return;
    room.handouts ||= [];
    const title = str(data?.title, 80) || 'Untitled handout';
    const body = typeof data?.body === 'string' ? data.body.slice(0, 10000) : '';
    const img = typeof data?.img === 'string' && data.img.startsWith('/uploads/') ? data.img.slice(0, 120) : null;
    let h = room.handouts.find((x) => x.id === data?.id);
    if (h) Object.assign(h, { title, body, img });
    else {
      h = { id: newId('h'), title, body, img, shared: false, ts: Date.now() };
      room.handouts.unshift(h);
      room.handouts = room.handouts.slice(0, 100);
    }
    touch();
    sendHandouts();
    if (typeof ack === 'function') ack({ id: h.id });
  });

  socket.on('handout:share', (data) => {
    if (!requireGM()) return;
    const h = (room.handouts || []).find((x) => x.id === data?.id);
    if (!h) return;
    h.shared = data.shared !== false;
    const to = Array.isArray(data.to) ? [...new Set(data.to.filter((pid) => typeof pid === 'string' && room.players[pid] && !room.players[pid].isGM))].slice(0, 20) : [];
    if (h.shared) h.to = to;
    touch();
    sendHandouts();
    if (h.shared) {
      eachPlayer((sock, pid) => handoutVisible(h, false, pid) && sock.emit('handout:show', h));
      const names = to.map((pid) => room.players[pid].name);
      pushChat({ from: 'narrator', name: 'Narrator', text: `📜 New handout: ${h.title}${names.length ? ` (for ${names.join(', ')})` : ''}`, handout: h.id, ...(to.length ? { toList: to } : {}) });
    }
  });

  // ----- journal: a private notebook for each player, and one shared by the party -----
  socket.on('journal:save', (data) => {
    if (!room || !me) return;
    room.journals ||= {};
    room.journals[me.playerId] = typeof data?.text === 'string' ? data.text.slice(0, 20000) : '';
    touch();
  });

  socket.on('party:notes', (data) => {
    if (!room || !me) return;
    room.partyNotes = typeof data?.text === 'string' ? data.text.slice(0, 30000) : '';
    room.partyNotesBy = room.players[me.playerId]?.name || '';
    touch();
    socket.to(room.code).emit('party:notes', { text: room.partyNotes, by: room.partyNotesBy });
  });

  // ----- the table's library: add-on packs and the group's own books -----
  // Emberhold ships only the free SRD. What a table imports stays in that table.
  const libMonsters = () => (room.library || []).flatMap((p) => p.monsters);
  const sendLibrary = () => {
    io.to(gmChan()).emit('library', librarySummary(room, true));
    io.to(playerChan()).emit('library', librarySummary(room, false));
  };
  const LIBRARY_BYTES = 40 * 1024 * 1024;
  socket.on('library:add', (data, ack) => {
    const reply = (r) => typeof ack === 'function' && ack(r);
    if (!requireGM()) return reply({ error: 'Only the GM can add to the library.' });
    if (!data?.owned) return reply({ error: 'Please confirm you own this content or have the right to use it.' });
    const pack = cleanPack(data.pack);
    if (!pack) return reply({ error: "Couldn't find anything to add in that." });
    room.library ||= [];
    const size = JSON.stringify(room.library).length + JSON.stringify(pack).length;
    if (size > LIBRARY_BYTES) return reply({ error: 'This table’s library is full. Remove a pack you no longer use first.' });
    const entry = { id: newId('lib'), ...pack, shared: !!data.shared, ts: Date.now() };
    room.library.unshift(entry);
    touch();
    sendLibrary();
    reply({ id: entry.id });
  });
  socket.on('library:share', (data) => {
    if (!requireGM()) return;
    const p = (room.library || []).find((x) => x.id === data?.id);
    if (!p) return;
    p.shared = !!data.shared;
    touch();
    sendLibrary();
  });
  socket.on('library:remove', (data) => {
    if (!requireGM()) return;
    room.library = (room.library || []).filter((x) => x.id !== data?.id);
    touch();
    sendLibrary();
  });
  socket.on('library:search', (data, ack) => {
    if (!room || !me || typeof ack !== 'function') return;
    const q = str(data?.q, 200);
    const hits = searchLibrary(libraryFor(room, me.isGM), q, 30);
    ack({ hits: hits.map(({ kind, pack, packId, name, entry }) => ({ kind, pack, packId, name, entry })) });
  });
  socket.on('library:get', (data, ack) => {
    if (!room || !me || typeof ack !== 'function') return;
    const p = libraryFor(room, me.isGM).find((x) => x.id === data?.id);
    if (!p) return ack({ error: 'Not found' });
    const kind = ['monsters', 'spells', 'items', 'tables', 'docs'].includes(data.kind) ? data.kind : null;
    // one kind at a time keeps big books from flooding the connection
    ack(kind ? { list: p[kind] } : { error: 'Not found' });
  });
  socket.on('library:roll', (data) => {
    if (!room || !me) return;
    const p = libraryFor(room, me.isGM).find((x) => x.id === data?.id);
    const t = p?.tables.find((x) => x.name === data?.table);
    if (!t) return;
    const k = Math.floor(Math.random() * t.rows.length);
    const who = room.players[me.playerId]?.name || 'Someone';
    pushChat({ from: me.playerId, name: who, text: `🎲 ${t.name} (d${t.rows.length}: ${k + 1}): ${t.rows[k]}`, ...(data.secret && me.isGM ? { gmOnly: true } : {}) });
  });

  // ----- saved encounters: build once, drop on any map later -----
  socket.on('encounter:save', (data, ack) => {
    if (!requireGM()) return;
    const monsters = cleanList(data?.monsters);
    if (!monsters.length) return typeof ack === 'function' && ack({ error: 'Add some monsters first.' });
    room.encounters ||= [];
    const name = str(data?.name, 50) || 'Encounter';
    let e = room.encounters.find((x) => x.id === data?.id) || room.encounters.find((x) => x.name.toLowerCase() === name.toLowerCase());
    if (e) Object.assign(e, { name, monsters, level: Math.round(num(data?.level, 1, 20, 3)) });
    else {
      e = { id: newId('e'), name, monsters, level: Math.round(num(data?.level, 1, 20, 3)), ts: Date.now() };
      room.encounters.unshift(e);
      room.encounters = room.encounters.slice(0, 60);
    }
    touch();
    io.to(gmChan()).emit('encounters', room.encounters);
    if (typeof ack === 'function') ack({ id: e.id });
  });

  socket.on('encounter:delete', (data) => {
    if (!requireGM()) return;
    room.encounters = (room.encounters || []).filter((x) => x.id !== data?.id);
    touch();
    io.to(gmChan()).emit('encounters', room.encounters);
  });

  socket.on('handout:delete', (data) => {
    if (!requireGM()) return;
    room.handouts = (room.handouts || []).filter((x) => x.id !== data?.id);
    touch();
    sendHandouts();
  });

  socket.on('session:timer', (data) => {
    if (!requireGM()) return;
    const was = room.session;
    room.session = data?.action === 'start' ? { startedAt: Date.now() } : null;
    touch();
    io.to(gmChan()).emit('session', room.session);
    if (!room.session && was?.startedAt && room.recap?.auto) makeRecap(was.startedAt);
  });

  // ----- session recaps: a plain summary always; Claude's story version only if the GM turns it on -----
  const makeRecap = async (since) => {
    const r = room;
    const from = since || r.lastRecap || Date.now() - 6 * 3600_000;
    const recap = await writeRecap(r, { since: from, ai: !!r.recap?.ai });
    if (!recap) return { error: 'Nothing has happened in chat since the last recap.' };
    const date = new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
    const h = { id: newId('h'), title: `Session recap, ${date}`, body: recap.text, img: null, shared: true, to: [], ts: Date.now(), recap: true };
    r.handouts = [h, ...(r.handouts || [])].slice(0, 100);
    r.lastRecap = Date.now();
    touch();
    sendHandouts();
    pushChat({ from: 'narrator', name: 'Narrator', text: `📜 The session recap is ready in the Journal tab${recap.source === 'claude' ? ' (written by Claude)' : ''}.`, big: true });
    return { ok: true, source: recap.source };
  };
  socket.on('recap:settings', (data) => {
    if (!requireGM()) return;
    room.recap = { auto: !!data?.auto, ai: !!data?.ai };
    touch();
    io.to(gmChan()).emit('recap', { ...room.recap, aiAvailable: brainEnabled() });
  });
  socket.on('recap:write', async (data, ack) => {
    if (!requireGM()) return;
    const r = await makeRecap(room.session?.startedAt);
    if (typeof ack === 'function') ack(r);
  });

  socket.on('party:rest', (data) => {
    if (!requireGM()) return;
    const s = scene(room.activeScene);
    const long = data?.kind === 'long';
    const lines = [];
    for (const t of Object.values(s.tokens)) {
      if (t.kind !== 'pc') continue;
      const before = t.hp;
      if (long) {
        t.hp = t.maxHp;
        t.tempHp = 0;
        for (const a of t.attacks || []) if (a.maxUses !== undefined) a.uses = a.maxUses;
        t.conditions = (t.conditions || []).filter((c) => !['unconscious', 'exhausted', 'poisoned'].includes(c));
      } else {
        t.hp = Math.min(t.maxHp, Math.max(0, t.hp) + Math.ceil(t.maxHp / 4));
        if (t.hp > 0) t.conditions = (t.conditions || []).filter((c) => c !== 'unconscious');
      }
      if (t.hp !== before) lines.push(`${t.name} +${t.hp - before} HP`);
      emitToken(s.id, t);
    }
    touch();
    pushChat({ from: 'narrator', name: 'Narrator', big: true, text: long
      ? `🌙 The party takes a long rest. Wounds close and spells return.${lines.length ? ` (${lines.join(', ')})` : ''}`
      : `☕ The party catches its breath with a short rest.${lines.length ? ` (${lines.join(', ')})` : ''}` });
  });

  socket.on('encounter:test', (data, ack) => {
    if (!requireGM() || typeof ack !== 'function') return;
    const s = scene(room.activeScene);
    const existing = Object.values(s.tokens);
    const party = existing.filter((t) => t.kind === 'pc');
    if (!party.length) return ack({ error: 'Add your party to the map first (tokens marked “Player character”).' });
    const monsters = monstersFromList(cleanList(data?.monsters), existing, libMonsters());
    if (!monsters.length) return ack({ error: 'Add some monsters to the encounter first.' });
    const near = { x: num(data?.x, 0, s.map.w - 1), y: num(data?.y, 0, s.map.h - 1) };
    placeNear(s.map, existing, monsters, near);
    const fighters = [...party.map((t) => ({ ...t, hp: t.maxHp || t.hp, conditions: [] })), ...monsters];
    ack(simulate(fighters, s.map, Math.round(num(data?.runs, 10, 500, 200))));
  });

  socket.on('encounter:place', (data) => {
    if (!requireGM()) return;
    const target = scene(data?.sceneId) || scene(room.activeScene);
    const existing = Object.values(target.tokens);
    const monsters = monstersFromList(cleanList(data?.monsters), existing, libMonsters());
    placeNear(target.map, existing, monsters, { x: num(data?.x, 0, target.map.w - 1), y: num(data?.y, 0, target.map.h - 1) });
    for (const m of monsters) {
      m.hidden = !!data?.hidden;
      target.tokens[m.id] = m;
      emitToken(target.id, m, true);
    }
    touch();
  });

  // ----- zones: wandering, talking NPCs -----
  socket.on('zone:create', (data, ack) => {
    const s = requireGM() && scene(data?.sceneId);
    if (!s || !ZONE_SHAPES.includes(data.shape)) return;
    const pt = (p) => (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)) ? { x: num(p.x, -5, 200), y: num(p.y, -5, 200) } : null);
    const spec = { shape: data.shape, theme: str(data.theme, 20), name: str(data.name, 40), count: Math.round(num(data.count, 1, 12, 4)) };
    if (data.shape === 'lasso') {
      spec.pts = Array.isArray(data.pts) ? data.pts.slice(0, 400).map(pt).filter(Boolean) : [];
      if (spec.pts.length < 3) return typeof ack === 'function' && ack({ error: 'Draw a bigger shape.' });
    } else {
      spec.a = pt(data.a);
      spec.b = pt(data.b);
      if (!spec.a || !spec.b) return;
    }
    if ((s.zones || []).length >= 20) return typeof ack === 'function' && ack({ error: 'That scene already has 20 zones.' });
    const res = createZone(s, spec);
    if (res.error) return typeof ack === 'function' && ack({ error: res.error });
    s.zones ||= [];
    s.zones.push(res.zone);
    for (const t of res.tokens) {
      s.tokens[t.id] = t;
      emitToken(s.id, t, true);
    }
    touch();
    const { cells, ...pub } = res.zone;
    io.to(gmChan()).emit('zone:upsert', { sceneId: s.id, zone: pub });
    if (typeof ack === 'function') ack({ ok: true, count: res.tokens.length });
  });

  socket.on('zone:remove', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    const z = s?.zones?.find((x) => x.id === data.id);
    if (!z) return;
    s.zones = s.zones.filter((x) => x !== z);
    if (data.keepNpcs) {
      for (const t of Object.values(s.tokens)) if (t.zoneId === z.id) delete t.zoneId;
    } else {
      for (const t of Object.values(s.tokens)) {
        if (t.zoneId !== z.id) continue;
        delete s.tokens[t.id];
        room.initiative.entries = room.initiative.entries.filter((e) => e.tokenId !== t.id);
        emitScoped('token:remove', s.id, { sceneId: s.id, id: t.id });
      }
    }
    touch();
    io.to(gmChan()).emit('zone:remove', { sceneId: s.id, id: z.id });
  });

  // talk to an NPC: it answers in character
  socket.on('npc:talk', async (data, ack) => {
    if (!room || !me || typeof ack !== 'function') return;
    const s = scene(data?.sceneId);
    const npcTok = s?.tokens[data?.id];
    if (!npcTok || (!me.isGM && s.id !== room.activeScene) || npcTok.kind !== 'npc') return ack({ error: 'There’s nobody to talk to there.' });
    const text = str(data?.text, 300);
    if (!text) return ack({ error: 'Say something first.' });
    if (npcTok.hp <= 0) return ack({ error: `${npcTok.name} can’t answer.` });
    const now = Date.now();
    if (now - (socket.data.lastTalk || 0) < 2000) return ack({ error: 'Give them a moment to answer.' });
    // who's speaking: a token you control, standing close enough
    const dist = (t) => Math.max(Math.abs(t.x - npcTok.x), Math.abs(t.y - npcTok.y));
    const mine = Object.values(s.tokens).filter((t) => t.owner === me.playerId && t.hp > 0).sort((a, b) => dist(a) - dist(b));
    let speaker = s.tokens[data?.speakerId];
    if (speaker && ((!me.isGM && speaker.owner !== me.playerId) || dist(speaker) > 4)) speaker = null;
    if (!speaker && mine.length) speaker = mine[0];
    if (!me.isGM && speaker && Math.max(Math.abs(speaker.x - npcTok.x), Math.abs(speaker.y - npcTok.y)) > 4) {
      return ack({ error: `Walk closer to ${npcTok.name} to talk (within 20 ft).` });
    }
    socket.data.lastTalk = now;
    const who = speaker?.name || room.players[me.playerId]?.name || 'Someone';
    const r = room;
    const sid = s.id;
    npcTok.talkingUntil = now + 15000;
    ack({ ok: true });
    pushChatFor(r, { from: me.playerId, name: who, color: r.players[me.playerId]?.color, text: `“${text}”`, toNpc: npcTok.name });
    io.to(r.code).emit('npc:say', { sceneId: sid, id: speaker?.id, text, speaker: true });
    io.to(r.code).emit('npc:typing', { sceneId: sid, id: npcTok.id });
    npcTok.talk ||= [];
    const reply = await npcReply(npcTok.persona || { name: npcTok.name, race: 'human', job: 'local', look: '', manner: 'is polite', want: 'wants a quiet life', rumor: 'Nothing much happens here.' }, npcTok.talk, who, text);
    npcTok.talk.push({ who, text }, { who: npcTok.name, text: reply });
    if (npcTok.talk.length > 16) npcTok.talk.splice(0, npcTok.talk.length - 16);
    npcTok.talkingUntil = Date.now() + 6000;
    pushChatFor(r, { from: 'npc', name: npcTok.name, color: npcTok.color, text: reply, npcId: npcTok.id });
    io.to(r.code).emit('npc:say', { sceneId: sid, id: npcTok.id, text: reply });
    save(r);
  });

  // ----- fog of war -----
  socket.on('fog:config', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    if (!s) return;
    const fog = fogOf(s);
    if (FOG_MODES.includes(data.mode)) fog.mode = data.mode;
    if (LIGHTING.includes(data.light)) fog.light = data.light;
    if (data.reset) fog.explored = emptyExplored(s.map);
    if (data.revealAll) fog.explored = '1'.repeat(s.map.w * s.map.h);
    touch();
    emitScoped('fog:config', s.id, { sceneId: s.id, fog });
  });

  // players report what their heroes have seen, so the party shares one explored map
  socket.on('fog:explore', (data) => {
    const s = room && me && scene(data?.sceneId);
    if (!s || (!me.isGM && s.id !== room.activeScene) || !Array.isArray(data.cells) || data.cells.length > 20000) return;
    const fog = fogOf(s);
    if (fog.mode !== 'vision') return;
    const { explored, changed } = markExplored(fog.explored, data.cells, '1');
    if (!changed.length) return;
    fog.explored = explored;
    touch();
    emitScoped('fog:cells', s.id, { sceneId: s.id, cells: changed, value: '1' });
  });

  // the GM's reveal / hide brush
  socket.on('fog:set', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    if (!s || !Array.isArray(data.cells) || data.cells.length > 20000) return;
    const value = data.value ? '1' : '0';
    const fog = fogOf(s);
    const { explored, changed } = markExplored(fog.explored, data.cells, value);
    if (!changed.length) return;
    fog.explored = explored;
    touch();
    emitScoped('fog:cells', s.id, { sceneId: s.id, cells: changed, value });
  });

  // ----- drawings and spell templates -----
  socket.on('draw:add', (data) => {
    const s = room && me && scene(data?.sceneId);
    if (!s || (!me.isGM && s.id !== room.activeScene)) return;
    const d = cleanDrawing(data.drawing);
    if (!d) return;
    d.id = newId('d');
    d.owner = me.playerId;
    s.drawings ||= [];
    s.drawings.push(d);
    if (s.drawings.length > 300) s.drawings.splice(0, s.drawings.length - 300);
    touch();
    emitScoped('draw:add', s.id, { sceneId: s.id, drawing: d });
  });

  socket.on('draw:remove', (data) => {
    const s = room && me && scene(data?.sceneId);
    if (!s?.drawings) return;
    const ids = new Set(Array.isArray(data.ids) ? data.ids : []);
    const gone = s.drawings.filter((d) => ids.has(d.id) && (me.isGM || d.owner === me.playerId)).map((d) => d.id);
    if (!gone.length) return;
    s.drawings = s.drawings.filter((d) => !gone.includes(d.id));
    touch();
    emitScoped('draw:remove', s.id, { sceneId: s.id, ids: gone });
  });

  socket.on('draw:clear', (data) => {
    const s = room && me && scene(data?.sceneId);
    if (!s?.drawings) return;
    const all = me.isGM && data.all;
    const gone = s.drawings.filter((d) => all || d.owner === me.playerId).map((d) => d.id);
    if (!gone.length) return;
    s.drawings = s.drawings.filter((d) => !gone.includes(d.id));
    touch();
    emitScoped('draw:remove', s.id, { sceneId: s.id, ids: gone });
  });

  // a spell area: everyone caught in it rolls a save, damage and conditions are applied
  socket.on('area:resolve', (data, ack) => {
    const reply = (r) => typeof ack === 'function' && ack(r);
    const s = room && me && scene(data?.sceneId);
    const d = s?.drawings?.find((x) => x.id === data?.drawingId);
    if (!d || !d.template) return reply({ error: 'That spell area is gone.' });
    if (!me.isGM && d.owner !== me.playerId) return reply({ error: 'Only the person who placed it, or the GM, can use it.' });
    const save = SAVE_ABILITIES.includes(data.save) ? data.save : 'dex';
    const dc = Math.round(num(data.dc, 1, 40, 13));
    const damage = str(data.damage, 40).replace(/\s+/g, '');
    if (damage) {
      try {
        roll(damage);
      } catch {
        return reply({ error: `“${damage}” isn’t a dice roll Emberhold understands. Try 8d6.` });
      }
    }
    const condition = CONDITIONS.includes(data.condition) ? data.condition : null;
    const g = templateGeom(d, s.map);
    const caught = Object.values(s.tokens).filter((t) => tokenInCells(t, g.cells, s.map) && (me.isGM || !t.hidden) && !(Array.isArray(data.skip) && data.skip.includes(t.id)));
    if (!caught.length) return reply({ error: 'Nobody is inside the area.' });
    const name = str(data.name, 40) || 'The spell';
    const res = resolveArea(caught, { save, dc, damage, half: !!data.half, condition, rounds: Math.round(num(data.rounds, 0, 1000, 0)), name }, (e) => roll(e));
    const who = room.players[me.playerId];
    if (res.damageRoll) pushChat({ from: me.playerId, name: who?.name || 'Someone', color: who?.color, label: `${name}: damage`, roll: res.damageRoll });
    const lines = res.results.map((r) => `${r.name}: ${r.autoFail ? 'fails automatically' : `${r.roll.total} (${r.passed ? 'saved' : 'failed'})`}${r.damage ? `, takes ${r.damage}` : ''}${r.condition ? `, ${r.condition}` : ''}`);
    pushChat({ from: 'narrator', name: 'Narrator', text: `${name}, DC ${dc} ${ABILITY_NAME[save]} save. ${lines.join('; ')}.`, gmOnly: caught.every((t) => t.hidden) });
    for (const r of res.results) {
      const t = s.tokens[r.id];
      if (r.damage) afterHurt(room, t, r.damage);
      emitToken(s.id, t);
    }
    touch();
    reply({ ok: true, results: res.results.map(({ id, name: n, passed, damage: dmg }) => ({ id, name: n, passed, damage: dmg })) });
    if (room.initiative.active) maybeRunAI(room, broadcast);
  });

  socket.on('concentration:drop', (data) => {
    const s = room && me && scene(data?.sceneId);
    const t = s?.tokens[data?.id];
    if (!t || (!me.isGM && t.owner !== me.playerId) || !t.concentration) return;
    const was = dropConcentration(t);
    pushChat({ from: 'narrator', name: 'Narrator', text: `${t.name} stops concentrating on ${was}.`, gmOnly: !!t.hidden });
    touch();
    emitToken(s.id, t);
  });

  // ----- weather and ambient sound -----
  socket.on('ambience:set', (data) => {
    const s = requireGM() && scene(data?.sceneId);
    if (!s) return;
    s.ambience = cleanAmbience({ ...cleanAmbience(s.ambience), ...data });
    touch();
    emitScoped('ambience', s.id, { sceneId: s.id, ambience: s.ambience });
  });

  // ----- Rules Sage -----
  socket.on('rules:ask', async (data, ack) => {
    if (!room || !me || typeof ack !== 'function') return;
    const question = str(data?.question, 500);
    if (!question) return ack({ error: 'Ask me a rules question.' });
    const now = Date.now();
    if (now - (socket.data.lastAsk || 0) < 3000) return ack({ error: 'One question at a time, please.' });
    socket.data.lastAsk = now;
    const r = room;
    const who = r.players[me.playerId];
    const share = !!data?.share;
    ack({ ok: true });
    const answer = await askSage(question, libraryFor(r, me.isGM));
    pushChatFor(r, {
      from: 'sage', name: 'Rules Sage', text: answer.text, question, askedBy: who?.name || 'Someone', source: answer.source,
      ...(share ? {} : { to: me.playerId, toName: who?.name }),
    });
  });

  // ----- voice chat (the server only passes connection messages between browsers) -----
  const voiceRoster = () => {
    const list = [];
    for (const id of io.sockets.adapter.rooms.get(room.code) || []) {
      const sock = io.sockets.sockets.get(id);
      if (sock?.data.voice) list.push({ id, playerId: sock.data.playerId, muted: !!sock.data.muted });
    }
    return list;
  };
  const sendRoster = () => io.to(room.code).emit('voice:roster', voiceRoster());
  function leaveVoice() {
    socket.data.voice = false;
    socket.to(room.code).emit('voice:peer-left', { id: socket.id });
    sendRoster();
  }

  socket.on('voice:join', (_data, ack) => {
    if (!room || !me || typeof ack !== 'function') return;
    const peers = voiceRoster().filter((p) => p.id !== socket.id);
    if (peers.length >= 12) return ack({ error: 'Voice is full (12 people).' });
    socket.data.voice = true;
    socket.data.muted = false;
    ack({ ok: true, self: socket.id, peers, iceServers: ICE_SERVERS });
    sendRoster();
  });

  socket.on('voice:leave', () => {
    if (room && socket.data.voice) leaveVoice();
  });

  socket.on('voice:mute', (data) => {
    if (!room || !socket.data.voice) return;
    socket.data.muted = !!data?.muted;
    sendRoster();
  });

  socket.on('voice:signal', (data) => {
    if (!room || !socket.data.voice) return;
    const target = io.sockets.sockets.get(str(data?.to, 40));
    if (!target?.data.voice || !target.rooms.has(room.code)) return;
    const payload = data.data;
    if (!payload || typeof payload !== 'object' || JSON.stringify(payload).length > 20000) return;
    target.emit('voice:signal', { from: socket.id, data: payload });
  });

  socket.on('voice:roster', (_d, ack) => {
    if (room && typeof ack === 'function') ack(voiceRoster());
  });

  socket.on('table:rename', (data) => {
    if (!requireGM()) return;
    room.name = str(data?.name, 60) || room.name;
    touch();
    io.to(room.code).emit('table:rename', { name: room.name });
  });
});

if (process.env.DATABASE_URL) {
  try {
    await initDb();
    const list = await loadAllRooms();
    preloadRooms(list);
    console.log(`  Using the database: ${list.length} table${list.length === 1 ? '' : 's'} loaded.`);
  } catch (err) {
    console.error('Could not connect to the database in DATABASE_URL:', err.message);
    process.exit(1);
  }
}

server.listen(PORT, () => {
  console.log(`\n  Emberhold is running → http://localhost:${PORT}\n`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, async () => {
    flushAll();
    await flushDb();
    process.exit(0);
  });
}
