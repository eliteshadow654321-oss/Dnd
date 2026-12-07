// Table ("room") state and saving to disk. Each table is one JSON file.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createMap } from '../public/js/shared/map.js';
import { generate } from '../public/js/shared/generator.js';
import { cleanFog } from '../public/js/shared/vision.js';
import { dbEnabled, saveRoomDb } from './db.js';

export const DATA_DIR = process.env.DATA_DIR || path.resolve('data');
const ROOM_DIR = path.join(DATA_DIR, 'rooms');
fs.mkdirSync(ROOM_DIR, { recursive: true });

const rooms = new Map();
const saveTimers = new Map();

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function newCode() {
  let code;
  do {
    code = Array.from(crypto.randomBytes(6), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
  } while (rooms.has(code) || fs.existsSync(roomFile(code)));
  return code;
}

export const newId = (prefix = '') => prefix + crypto.randomBytes(6).toString('hex');

function roomFile(code) {
  return path.join(ROOM_DIR, `${code}.json`);
}

export function isValidCode(code) {
  return typeof code === 'string' && /^[A-Z0-9]{4,8}$/.test(code);
}

export function createScene(name, map, fog = {}) {
  const m = map || createMap(30, 20);
  return { id: newId('s'), name, map: m, tokens: {}, fog: cleanFog(fog, m), drawings: [], ambience: cleanAmbience({}) };
}

/** Make sure a scene (maybe saved by an older version) has valid fog, drawings and ambience. */
export function fogOf(s) {
  if (!s.fog || s.fog.explored?.length !== s.map.w * s.map.h) s.fog = cleanFog(s.fog, s.map);
  return s.fog;
}

export const WEATHER = ['none', 'rain', 'storm', 'snow', 'fog', 'embers', 'ash'];
export const SOUNDS = ['none', 'dungeon', 'cave', 'rain', 'storm', 'wind', 'forest', 'tavern', 'fire', 'sea'];
export function cleanAmbience(a) {
  return {
    weather: WEATHER.includes(a?.weather) ? a.weather : 'none',
    sound: SOUNDS.includes(a?.sound) ? a.sound : 'none',
  };
}

export function createRoom(name) {
  const code = newCode();
  const scene = createScene('Starting dungeon', generate('dungeon', 32, 22, Date.now()), { light: 'dark' });
  const room = {
    code,
    name: (name || 'New table').slice(0, 60),
    gmKey: crypto.randomBytes(16).toString('hex'),
    createdAt: Date.now(),
    scenes: { [scene.id]: scene },
    sceneOrder: [scene.id],
    activeScene: scene.id,
    players: {},
    chat: [],
    initiative: { entries: [], turn: 0, round: 1, active: false },
  };
  rooms.set(code, room);
  save(room, true);
  return room;
}

export function getRoom(code) {
  if (!isValidCode(code)) return null;
  if (rooms.has(code)) return rooms.get(code);
  const file = roomFile(code);
  if (!fs.existsSync(file)) return null;
  try {
    const room = JSON.parse(fs.readFileSync(file, 'utf8'));
    rooms.set(code, room);
    return room;
  } catch (err) {
    console.error('Could not load table', code, err);
    return null;
  }
}

export function save(room, now = false) {
  clearTimeout(saveTimers.get(room.code));
  const write = () => {
    saveTimers.delete(room.code);
    if (dbEnabled()) return saveRoomDb(room);
    const tmp = roomFile(room.code) + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(room));
    fs.renameSync(tmp, roomFile(room.code));
  };
  if (now) write();
  else saveTimers.set(room.code, setTimeout(write, 1000));
}

/** Tables loaded from the database at start-up. */
export function preloadRooms(list) {
  for (const r of list) if (r && isValidCode(r.code)) rooms.set(r.code, r);
}

export function loadedRooms() {
  return [...rooms.values()];
}

/** A token as players see it: NPC personalities and chat memory stay with the GM. */
export function publicToken(t) {
  if (!t.persona && !t.talk) return t;
  const { persona, talk, talkingUntil, lastBark, ...rest } = t;
  return rest;
}

export function flushAll() {
  for (const code of saveTimers.keys()) {
    const room = rooms.get(code);
    if (room) save(room, true);
  }
}

/** What a given viewer is allowed to see. Players don't get GM secrets or hidden tokens. */
export function viewFor(room, isGM, playerId) {
  const sceneView = (s) => ({
    id: s.id,
    name: s.name,
    map: s.map,
    fog: fogOf(s),
    drawings: s.drawings || [],
    ambience: cleanAmbience(s.ambience),
    tokens: Object.fromEntries(Object.entries(s.tokens).filter(([, t]) => isGM || !t.hidden).map(([id, t]) => [id, isGM ? t : publicToken(t)])),
    ...(isGM ? { zones: (s.zones || []).map(({ cells, ...z }) => z) } : {}),
  });
  const scenes = isGM
    ? Object.fromEntries(Object.values(room.scenes).map((s) => [s.id, sceneView(s)]))
    : { [room.activeScene]: sceneView(room.scenes[room.activeScene]) };
  return {
    code: room.code,
    name: room.name,
    scenes,
    sceneOrder: isGM ? room.sceneOrder : [room.activeScene],
    activeScene: room.activeScene,
    players: room.players,
    chat: room.chat.filter((m) => canSeeMessage(m, isGM, playerId)),
    initiative: isGM ? room.initiative : publicInitiative(room.initiative),
    handouts: (room.handouts || []).filter((h) => handoutVisible(h, isGM, playerId)),
    journal: room.journals?.[playerId] || '',
    partyNotes: room.partyNotes || '',
    library: librarySummary(room, isGM),
    ...(isGM ? { notes: room.notes || '', session: room.session || null, encounters: room.encounters || [], recap: room.recap || {} } : {}),
  };
}

/** What the library looks like from one seat: the GM sees every pack, players only shared ones. Entries are fetched when needed. */
export function librarySummary(room, isGM) {
  return (room.library || []).filter((p) => isGM || p.shared).map((p) => ({
    id: p.id, name: p.name, source: p.source, shared: !!p.shared, ts: p.ts,
    counts: { monsters: p.monsters.length, spells: p.spells.length, items: p.items.length, tables: p.tables.length, docs: p.docs.length },
    monsters: p.monsters.map((m) => [m.name, m.cr]),
    tables: p.tables.map((t) => t.name),
  }));
}

export const libraryFor = (room, isGM) => (room.library || []).filter((p) => isGM || p.shared);

/** Handouts can go to everyone or to just some players. */
export function handoutVisible(h, isGM, playerId) {
  return isGM || (!!h.shared && (!h.to?.length || h.to.includes(playerId)));
}

export function canSeeMessage(m, isGM, playerId) {
  if (m.to) return m.to === playerId || m.from === playerId;
  if (m.toList) return isGM || m.toList.includes(playerId);
  return isGM || !m.gmOnly || m.from === playerId;
}

export function publicInitiative(init) {
  return {
    ...init,
    entries: init.entries.map((e) => (e.hidden ? { tokenId: null, name: 'Unknown creature', value: null, hidden: true } : e)),
  };
}
