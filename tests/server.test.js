// End-to-end checks of the realtime server: joining, permissions, and secrets.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { io } from 'socket.io-client';

const PORT = 3900 + Math.floor(Math.random() * 90);
const URL = `http://localhost:${PORT}`;
let proc;
let dataDir;

before(async () => {
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberhold-'));
  proc = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, DATA_DIR: dataDir, AI_BRAIN: 'off', WANDER_MS: '100' }, stdio: 'pipe' });
  await new Promise((resolve, reject) => {
    proc.stdout.on('data', (d) => String(d).includes('running') && resolve());
    proc.on('exit', reject);
  });
});
after(() => {
  proc.kill();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

const connect = () => new Promise((resolve) => {
  const s = io(URL, { transports: ['websocket'] });
  s.on('connect', () => resolve(s));
});
const call = (s, evt, data) => new Promise((resolve) => s.emit(evt, data, resolve));
const next = (s, evt) => new Promise((resolve) => s.once(evt, resolve));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('GM creates a table, a player joins, secrets stay secret', async () => {
  const gm = await connect();
  const created = await call(gm, 'table:create', { name: 'Test table' });
  assert.ok(created.ok && created.code && created.gmKey);
  const gmJoin = await call(gm, 'table:join', { code: created.code, name: 'GM', playerId: 'gm-1', gmKey: created.gmKey });
  assert.equal(gmJoin.isGM, true);
  const sceneId = gmJoin.state.activeScene;

  const pl = await connect();
  const plJoin = await call(pl, 'table:join', { code: created.code, name: 'Pat', playerId: 'p-1', gmKey: 'wrong' });
  assert.equal(plJoin.ok, true);
  assert.equal(plJoin.isGM, false);
  assert.equal(JSON.stringify(plJoin.state).includes(created.gmKey), false, 'player never sees the GM key');

  // hidden monster: GM sees it, player doesn't
  const gmSees = next(gm, 'token:upsert');
  gm.emit('token:add', { sceneId, token: { name: 'Lurking Ghoul', x: 3, y: 3 } });
  const { token } = await gmSees;
  // hiding a token that players could see removes it from their screens
  const removed = next(pl, 'token:remove');
  gm.emit('token:update', { sceneId, id: token.id, patch: { hidden: true } });
  assert.equal((await removed).id, token.id);
  const rejoin = await call(pl, 'table:join', { code: created.code, name: 'Pat', playerId: 'p-1' });
  assert.equal(Object.values(rejoin.state.scenes[sceneId].tokens).some((t) => t.id === token.id), false);

  // player can't edit the map or move the GM's tokens
  const before = rejoin.state.scenes[sceneId].map.floor.slice(0, 5);
  pl.emit('map:paint', { sceneId, changes: [[0, 'f', 7], [1, 'f', 7]] });
  pl.emit('token:update', { sceneId, id: token.id, patch: { x: 9 } });
  await wait(150);
  const gmState = await call(gm, 'table:join', { code: created.code, name: 'GM', playerId: 'gm-1', gmKey: created.gmKey });
  assert.deepEqual(gmState.state.scenes[sceneId].map.floor.slice(0, 5), before);
  assert.equal(gmState.state.scenes[sceneId].tokens[token.id].x, 3);

  // player can add and move their own character, but can't make it hidden
  const mine = next(pl, 'token:upsert');
  pl.emit('token:add', { sceneId, token: { name: 'Pat the Bard', x: 1, y: 1, hidden: true, owner: 'someone-else' } });
  const own = (await mine).token;
  assert.equal(own.owner, 'p-1');
  assert.equal(own.hidden, false);
  const moved = next(gm, 'token:upsert');
  pl.emit('token:update', { sceneId, id: own.id, patch: { x: 4, y: 5 } });
  assert.equal((await moved).token.x, 4);

  // secret GM rolls never reach players
  let leaked = false;
  pl.on('chat:new', (m) => m.gmOnly && (leaked = true));
  const gmRoll = next(gm, 'chat:new');
  gm.emit('roll', { expr: '1d20+3', secret: true });
  const msg = await gmRoll;
  assert.ok(msg.roll.total >= 4 && msg.roll.total <= 23);
  await wait(150);
  assert.equal(leaked, false);

  gm.close();
  pl.close();
});

test('wrong table code is a friendly error', async () => {
  const s = await connect();
  const res = await call(s, 'table:join', { code: 'NOPE12', name: 'X', playerId: 'x' });
  assert.equal(res.ok, false);
  assert.match(res.error, /couldn't find/);
  s.close();
});

test('solo adventure: heroes, monsters, range checks, and the simulator', async () => {
  const s = await connect();
  const made = await call(s, 'solo:create', { heroes: ['fighter', 'wizard'], playerId: 'solo-1' });
  assert.ok(made.ok);
  const joined = await call(s, 'table:join', { code: made.code, name: 'Solo', playerId: 'solo-1', gmKey: made.gmKey });
  assert.equal(joined.state.ai.enemies, true);
  const scene = joined.state.scenes[joined.state.activeScene];
  const tokens = Object.values(scene.tokens);
  const heroes = tokens.filter((t) => t.kind === 'pc');
  const monsters = tokens.filter((t) => t.kind === 'monster');
  assert.equal(heroes.length, 2);
  assert.ok(heroes.every((h) => h.owner === 'solo-1' && h.attacks.length));
  assert.ok(monsters.length >= 4, 'several monster groups');
  assert.equal(new Set(monsters.map((m) => m.name)).size, monsters.length, 'monster names are unique');
  const far = monsters[0];
  const res = await call(s, 'attack:make', { attackerId: heroes[0].id, targetId: far.id, attackIndex: 0 });
  assert.match(res.error, /Out of range/);
  const sim = await call(s, 'sim:run', { runs: 20 });
  assert.ok(sim.runs >= 20 && ['Easy', 'Medium', 'Hard', 'Deadly'].includes(sim.verdict));
  s.close();
});

async function table() {
  const gm = await connect();
  const created = await call(gm, 'table:create', { name: 'Feature table' });
  const gmJoin = await call(gm, 'table:join', { code: created.code, name: 'GM', playerId: 'gm-f', gmKey: created.gmKey });
  const pl = await connect();
  const plJoin = await call(pl, 'table:join', { code: created.code, name: 'Robin', playerId: 'p-f' });
  const p2 = await connect();
  await call(p2, 'table:join', { code: created.code, name: 'Sam', playerId: 'p-g' });
  return { gm, pl, p2, sceneId: gmJoin.state.activeScene, plJoin, code: created.code, gmKey: created.gmKey };
}

test('fog of war: GM turns it on, the party shares what it has explored', async () => {
  const { gm, pl, p2, sceneId, plJoin, code } = await table();
  assert.equal(plJoin.state.scenes[sceneId].fog.mode, 'off');
  const cfg = next(pl, 'fog:config');
  gm.emit('fog:config', { sceneId, mode: 'vision', light: 'dark' });
  const { fog } = await cfg;
  assert.equal(fog.mode, 'vision');
  assert.equal(fog.light, 'dark', 'the starting dungeon is dark');
  const cells = next(p2, 'fog:cells');
  pl.emit('fog:explore', { sceneId, cells: [0, 1, 2] });
  assert.deepEqual((await cells).cells, [0, 1, 2]);
  // players can't use the GM's hide brush
  pl.emit('fog:set', { sceneId, cells: [0], value: false });
  pl.emit('fog:config', { sceneId, mode: 'off' });
  await wait(100);
  const again = await call(p2, 'table:join', { code, name: 'Sam', playerId: 'p-g' });
  const f = again.state.scenes[sceneId].fog;
  assert.equal(f.mode, 'vision', 'players cannot turn fog off');
  assert.equal(f.explored.slice(0, 3), '111', 'explored squares are remembered, and players cannot hide them');
  [gm, pl, p2].forEach((s) => s.close());
});

test('drawings: everyone sees them, only the owner or GM can erase', async () => {
  const { gm, pl, p2, sceneId } = await table();
  const seen = next(p2, 'draw:add');
  pl.emit('draw:add', { sceneId, drawing: { kind: 'circle', a: { x: 5, y: 5 }, b: { x: 8, y: 5 }, template: true, color: '#ff0000' } });
  const { drawing } = await seen;
  assert.equal(drawing.owner, 'p-f');
  let removed = false;
  pl.once('draw:remove', () => (removed = true));
  p2.emit('draw:remove', { sceneId, ids: [drawing.id] });
  await wait(150);
  assert.equal(removed, false, 'someone else cannot erase it');
  const gone = next(pl, 'draw:remove');
  gm.emit('draw:remove', { sceneId, ids: [drawing.id] });
  assert.deepEqual((await gone).ids, [drawing.id]);
  [gm, pl, p2].forEach((s) => s.close());
});

test('whispers reach only the two people talking', async () => {
  const { gm, pl, p2 } = await table();
  let gmGot = false;
  gm.on('chat:new', (m) => m.text === 'psst' && (gmGot = true));
  const got = next(p2, 'chat:new');
  pl.emit('chat', { text: 'psst', to: 'p-g' });
  const m = await got;
  assert.equal(m.text, 'psst');
  assert.equal(m.toName, 'Sam');
  await wait(150);
  assert.equal(gmGot, false);
  [gm, pl, p2].forEach((s) => s.close());
});

test('rules sage answers privately from the built-in notes', async () => {
  const { gm, pl, p2 } = await table();
  let otherGot = false;
  p2.on('chat:new', (m) => m.from === 'sage' && (otherGot = true));
  const answer = next(pl, 'chat:new');
  const ack = await call(pl, 'rules:ask', { question: 'How does grappling work?' });
  assert.ok(ack.ok);
  const m = await answer;
  assert.equal(m.from, 'sage');
  assert.match(m.text, /Athletics/);
  await wait(100);
  assert.equal(otherGot, false);
  [gm, pl, p2].forEach((s) => s.close());
});

test('weather and sound are set by the GM for everyone', async () => {
  const { gm, pl, p2, sceneId } = await table();
  const got = next(pl, 'ambience');
  gm.emit('ambience:set', { sceneId, weather: 'storm', sound: 'rain' });
  assert.deepEqual((await got).ambience, { weather: 'storm', sound: 'rain' });
  let changed = false;
  gm.once('ambience', () => (changed = true));
  pl.emit('ambience:set', { sceneId, weather: 'snow' });
  await wait(100);
  assert.equal(changed, false);
  [gm, pl, p2].forEach((s) => s.close());
});

test('zones: NPCs appear, wander, keep their secrets from players, and talk back', async () => {
  const { gm, pl, p2, sceneId } = await table();
  const upserts = [];
  pl.on('token:upsert', (e) => upserts.push(e.token));
  const zoneMade = next(gm, 'zone:upsert');
  const res = await call(gm, 'zone:create', { sceneId, shape: 'rect', a: { x: 0, y: 0 }, b: { x: 32, y: 22 }, count: 3, theme: 'tavern' });
  assert.ok(res.ok, res.error);
  await wait(600);
  const npcs = upserts.filter((t) => t.kind === 'npc');
  assert.ok(npcs.length >= 3);
  assert.ok(npcs.every((t) => !('persona' in t)), 'players never see NPC secrets');
  assert.ok(upserts.length > 3, 'they wander around');
  const said = new Promise((resolve) => pl.on('npc:say', (e) => e.id === npcs[0].id && !e.bark && resolve(e)));
  const ack = await call(pl, 'npc:talk', { sceneId, id: npcs[0].id, text: 'Heard any rumors?' });
  assert.ok(ack.ok, ack.error);
  const reply = await said;
  assert.ok(reply.text.length > 5);
  const { zone } = await zoneMade;
  const removed = new Set();
  pl.on('token:remove', (e) => removed.add(e.id));
  gm.emit('zone:remove', { sceneId, id: zone.id });
  await wait(200);
  assert.ok(npcs.every((t) => removed.has(t.id)), 'removing a zone takes its people with it');
  [gm, pl, p2].forEach((s) => s.close());
});

test('voice chat: the server passes connection messages between people on voice', async () => {
  const { gm, pl, p2 } = await table();
  const a = await call(pl, 'voice:join', {});
  assert.ok(a.ok && a.iceServers.length);
  const b = await call(p2, 'voice:join', {});
  assert.equal(b.peers.length, 1);
  assert.equal(b.peers[0].id, a.self);
  const relayed = next(pl, 'voice:signal');
  p2.emit('voice:signal', { to: a.self, data: { sdp: { type: 'offer', sdp: 'v=0' } } });
  const msg = await relayed;
  assert.equal(msg.from, b.self);
  // someone not on voice can't be signalled
  let gmGot = false;
  gm.on('voice:signal', () => (gmGot = true));
  p2.emit('voice:signal', { to: gm.id, data: { sdp: { type: 'offer', sdp: 'v=0' } } });
  await wait(100);
  assert.equal(gmGot, false);
  [gm, pl, p2].forEach((s) => s.close());
});

test('handouts can go to just one player, and the journal keeps notes', async () => {
  const { gm, pl, p2, code } = await table();
  const { id } = await call(gm, 'handout:save', { title: 'Secret letter', body: 'Meet me at midnight' });
  let p2Got = false;
  p2.on('handout:show', () => (p2Got = true));
  const shown = next(pl, 'handout:show');
  gm.emit('handout:share', { id, shared: true, to: ['p-f'] });
  assert.equal((await shown).title, 'Secret letter');
  await wait(150);
  assert.equal(p2Got, false, 'the other player does not get it');
  const p2View = await call(p2, 'table:join', { code, name: 'Sam', playerId: 'p-g' });
  assert.equal(p2View.state.handouts.length, 0);
  assert.equal(p2View.state.chat.some((m) => m.handout === id), false, 'nor the chat line about it');

  // shared party notes reach everyone; private notes stay private
  const notes = next(p2, 'party:notes');
  pl.emit('party:notes', { text: 'Owe the innkeeper 20 gp' });
  assert.equal((await notes).text, 'Owe the innkeeper 20 gp');
  pl.emit('journal:save', { text: 'I think Sam is a spy' });
  await wait(100);
  const mine = await call(pl, 'table:join', { code, name: 'Robin', playerId: 'p-f' });
  assert.equal(mine.state.journal, 'I think Sam is a spy');
  assert.equal(mine.state.partyNotes, 'Owe the innkeeper 20 gp');
  const theirs = await call(p2, 'table:join', { code, name: 'Sam', playerId: 'p-g' });
  assert.equal(theirs.state.journal, '');
  [gm, pl, p2].forEach((s) => s.close());
});

test('saved encounters: GM only, kept with the table, placed on the map', async () => {
  const { gm, pl, p2, code, sceneId } = await table();
  const saved = next(gm, 'encounters');
  const r = await call(gm, 'encounter:save', { name: 'Bridge ambush', monsters: [['Goblin', 3], ['Wolf', 1]], level: 2 });
  assert.ok(r.id);
  const list = await saved;
  assert.equal(list[0].name, 'Bridge ambush');
  assert.deepEqual(list[0].monsters, [['Goblin', 3], ['Wolf', 1]]);
  const nope = await new Promise((res) => { pl.emit('encounter:save', { name: 'x', monsters: [['Goblin', 1]] }, res); setTimeout(() => res('ignored'), 200); });
  assert.equal(nope, 'ignored');
  const plView = await call(pl, 'table:join', { code, name: 'Robin', playerId: 'p-f' });
  assert.equal(plView.state.encounters, undefined, 'players never see the GM’s plans');
  let placed = 0;
  gm.on('token:upsert', () => placed++);
  gm.emit('encounter:place', { sceneId, monsters: list[0].monsters, x: 5, y: 5 });
  await wait(200);
  assert.equal(placed, 4);
  const after = next(gm, 'encounters');
  gm.emit('encounter:delete', { id: r.id });
  assert.equal((await after).length, 0);
  [gm, pl, p2].forEach((s) => s.close());
});

test('library: GM imports a pack, players see it only when shared, monsters and books work', async () => {
  const { gm, pl, p2, code, sceneId } = await table();
  const pack = {
    name: 'Swamp Homebrew', source: 'test',
    monsters: [{ name: 'Bog Hag', cr: 5, hp: 82, ac: 17, speed: 30, attacks: [{ name: 'Claws', bonus: 7, damage: '2d8+4', range: 1, count: 2 }] }],
    tables: [{ name: 'Swamp Smells', rows: ['Rot', 'Peat smoke'] }],
    docs: [{ title: 'Sinking Mud', text: 'A creature that ends its turn in sinking mud sinks 1 foot and is restrained.' }],
  };
  const refused = await call(gm, 'library:add', { pack, owned: false });
  assert.match(refused.error, /own this content/);
  const nope = await call(pl, 'library:add', { pack, owned: true });
  assert.match(nope.error, /Only the GM/);
  const { id } = await call(gm, 'library:add', { pack, owned: true });
  assert.ok(id);

  let view = await call(pl, 'table:join', { code, name: 'Robin', playerId: 'p-f' });
  assert.equal(view.state.library.length, 0, 'hidden from players until shared');
  assert.equal((await call(pl, 'library:search', { q: 'hag' })).hits.length, 0);
  const shared = next(pl, 'library');
  gm.emit('library:share', { id, shared: true });
  assert.equal((await shared)[0].name, 'Swamp Homebrew');
  assert.equal((await call(pl, 'library:search', { q: 'bog hag' })).hits[0].entry.hp, 82);

  // imported monsters can be placed like the built-in ones
  let placed = null;
  gm.on('token:upsert', ({ token }) => token.name.startsWith('Bog Hag') && (placed = token));
  gm.emit('encounter:place', { sceneId, monsters: [['Bog Hag', 1]], x: 5, y: 5 });
  await wait(200);
  assert.equal(placed?.maxHp, 82);
  assert.equal(placed?.attacks[0].count, 2);

  // the Rules Sage reads the table's books
  const ans = next(pl, 'chat:new');
  await call(pl, 'rules:ask', { question: 'what happens in sinking mud?' });
  const m = await ans;
  assert.match(m.text, /sinks 1 foot/);
  assert.match(m.text, /Swamp Homebrew/);

  const rolled = next(pl, 'chat:new');
  pl.emit('library:roll', { id, table: 'Swamp Smells' });
  assert.match((await rolled).text, /Swamp Smells/);
  [gm, pl, p2].forEach((s) => s.close());
});

test('spells, rests and death saves: the server rolls and keeps the sheet honest', async () => {
  const { buildCharacter } = await import('../public/js/shared/builder.js');
  const { gm, pl, p2, sceneId } = await table();
  const hero = buildCharacter({ cls: 'cleric', ancestry: 'human', background: 'custom', level: 3, base: { str: 13, dex: 10, con: 14, int: 8, wis: 15, cha: 12 }, skills: ['medicine', 'religion'] });
  const added = next(pl, 'token:upsert');
  pl.emit('token:add', { sceneId, token: { ...hero, x: 2, y: 2 } });
  const { token } = await added;
  assert.ok(token.sheet.spellList.includes('Cure Wounds'));

  // casting spends a slot and posts the spell and its dice to chat
  const chat = [];
  pl.on('chat:new', (m) => chat.push(m));
  let up = next(pl, 'token:upsert');
  pl.emit('char:cast', { sceneId, id: token.id, spell: 'Cure Wounds' });
  assert.equal((await up).token.sheet.slots[0].used, 1);
  await wait(80);
  assert.ok(chat.some((m) => /casts Cure Wounds with a 1st-level slot/.test(m.text || '')));
  assert.ok(chat.some((m) => m.roll && m.label === 'Cure Wounds: healing'));

  // someone else can't cast for you; spells off the list are refused
  const err = next(p2, 'toast');
  p2.emit('char:cast', { sceneId, id: token.id, spell: 'Cure Wounds' });
  await Promise.race([err, wait(150)]);
  const toast = next(pl, 'toast');
  pl.emit('char:cast', { sceneId, id: token.id, spell: 'Fireball' });
  assert.match((await toast).text, /isn’t|not/);

  // drop to 0 and roll death saves
  pl.emit('token:update', { sceneId, id: token.id, patch: { hp: 0 } });
  await next(pl, 'token:upsert');
  up = next(pl, 'token:upsert');
  pl.emit('char:deathsave', { sceneId, id: token.id });
  const after = (await up).token;
  const d = after.sheet.death;
  assert.ok(after.hp === 1 || d.s + d.f >= 1);

  // short rest spends a hit die; long rest puts everything back
  up = next(pl, 'token:upsert');
  pl.emit('char:rest', { sceneId, id: token.id, kind: 'short', dice: 1 });
  const rested = (await up).token;
  assert.equal(rested.sheet.hitDiceUsed, 1);
  up = next(pl, 'token:upsert');
  pl.emit('char:rest', { sceneId, id: token.id, kind: 'long' });
  const fresh = (await up).token;
  assert.equal(fresh.hp, fresh.maxHp);
  assert.equal(fresh.sheet.slots[0].used, 0);
  assert.deepEqual(fresh.sheet.death, { s: 0, f: 0 });
  [gm, pl, p2].forEach((s) => s.close());
});

test('players hand items to each other, drink potions, and can only give away their own things', async () => {
  const { gm, pl, p2, sceneId } = await table();
  const { blankSheet } = await import('../public/js/shared/sheet.js');
  const add = async (who, name, items, hp) => {
    const up = new Promise((r) => who.on('token:upsert', (x) => x.token.name === name && r(x)));
    who.emit('token:add', { sceneId, token: { name, kind: 'pc', x: 1, y: 1, hp, maxHp: 20, sheet: { ...blankSheet(), items } } });
    return (await up).token;
  };
  const a = await add(pl, 'Ana', [{ k: 'potion-of-healing', n: 2 }, { name: 'Odd key', n: 1, text: 'Hums' }], 1);
  const b = await add(p2, 'Bo', [], 20);
  const ask = (who, evt, d) => new Promise((r) => who.emit(evt, d, r));
  assert.ok((await ask(p2, 'item:give', { sceneId, id: a.id, to: b.id, at: 1, name: 'Odd key', n: 1 })).error);
  assert.ok((await ask(pl, 'item:give', { sceneId, id: a.id, to: b.id, at: 0, name: 'Odd key', n: 1 })).error, 'the wrong place');
  const seen = [];
  gm.on('token:upsert', (x) => seen.push(x.token));
  assert.deepEqual(await ask(pl, 'item:give', { sceneId, id: a.id, to: b.id, at: 1, name: 'Odd key', n: 1 }), { ok: true });
  const up = new Promise((r) => pl.on('token:upsert', (x) => x.token.hp > 1 && x.token.id === a.id && r()));
  pl.emit('item:use', { sceneId, id: a.id, at: 0 });
  await up;
  await new Promise((r) => setTimeout(r, 80));
  const last = (id) => seen.filter((t) => t.id === id).at(-1);
  assert.deepEqual(last(b.id).sheet.items, [{ name: 'Odd key', n: 1, text: 'Hums' }]);
  assert.deepEqual(last(a.id).sheet.items, [{ k: 'potion-of-healing', n: 1 }]);
  assert.ok(last(a.id).hp >= 5 && last(a.id).hp <= 11);
  [gm, pl, p2].forEach((s) => s.close());
});

test('spell areas roll saves for everyone inside; damage tests concentration; effects tick each turn', async () => {
  const { gm, pl, p2, sceneId } = await table();
  const ids = [];
  for (const [name, x] of [['Goblin A', 5], ['Goblin B', 6]]) {
    const up = next(gm, 'token:upsert');
    gm.emit('token:add', { sceneId, token: { name, x, y: 5, hp: 40, maxHp: 40, kind: 'monster' } });
    ids.push((await up).token.id);
  }
  const drawn = next(gm, 'draw:add');
  gm.emit('draw:add', { sceneId, drawing: { kind: 'circle', a: { x: 6, y: 6 }, b: { x: 8, y: 6 }, template: true, color: '#ff8800' } });
  const d = (await drawn).drawing;
  // a player can't use the GM's area
  assert.ok((await call(pl, 'area:resolve', { sceneId, drawingId: d.id, save: 'dex', dc: 15, damage: '8d6' })).error);
  const r = await call(gm, 'area:resolve', { sceneId, drawingId: d.id, save: 'dex', dc: 15, damage: '8d6', half: true, name: 'Fireball' });
  assert.equal(r.results.length, 2);
  for (const x of r.results) assert.ok(x.damage > 0 || !x.passed);

  // concentration: damage via the HP buttons triggers a Con save
  const chat = [];
  gm.on('chat:new', (m) => chat.push(m));
  gm.emit('token:update', { sceneId, id: ids[0], patch: { concentration: 'Bless', conditions: ['concentrating'] } });
  await wait(80);
  gm.emit('token:update', { sceneId, id: ids[0], patch: { hp: 1 } });
  await wait(120);
  assert.ok(chat.some((m) => /Concentration on Bless/.test(m.label || '')));

  // a condition that lasts one round ends at the start of that creature's next turn
  gm.emit('token:update', { sceneId, id: ids[1], patch: { conditions: ['prone'], effects: [{ name: 'prone', rounds: 1, condition: 'prone' }] } });
  await wait(80);
  gm.emit('initiative:set', { initiative: { entries: [{ tokenId: ids[0], name: 'A', value: 15 }, { tokenId: ids[1], name: 'B', value: 10 }], turn: 0, round: 1, active: true } });
  await wait(80);
  const ticked = next(gm, 'token:upsert');
  gm.emit('initiative:set', { initiative: { entries: [{ tokenId: ids[0], name: 'A', value: 15 }, { tokenId: ids[1], name: 'B', value: 10 }], turn: 1, round: 1, active: true } });
  const t = (await ticked).token;
  assert.deepEqual(t.conditions, []);
  assert.deepEqual(t.effects, []);
  assert.ok(chat.some((m) => /prone ends on Goblin B/.test(m.text || '')));
  [gm, pl, p2].forEach((s) => s.close());
});

test('campaign backup: GM downloads one file with pictures, and restores it as a new table', async () => {
  const { gm, pl, p2, sceneId, code, gmKey } = await table();
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
  const up = await (await fetch(`${URL}/api/upload?table=${code}`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: png })).json();
  const added = next(gm, 'token:upsert');
  gm.emit('token:add', { sceneId, token: { name: 'Painted Ogre', x: 2, y: 2, img: up.url, hp: 59, maxHp: 59 } });
  await added;
  await call(gm, 'handout:save', { title: 'Old map', body: 'X marks the spot' });
  await wait(100);
  // players can't download it
  assert.equal((await fetch(`${URL}/api/backup?table=${code}&key=nope`)).status, 403);
  const res = await fetch(`${URL}/api/backup?table=${code}&key=${encodeURIComponent(gmKey)}`);
  assert.equal(res.status, 200);
  const backup = await res.json();
  assert.equal(backup.emberholdBackup, 1);
  assert.ok(!('gmKey' in backup.room), 'the GM key stays out of the file');
  assert.ok(backup.uploads[up.url.slice('/uploads/'.length)]);

  // a tampered token is cleaned on the way in
  const sc = Object.values(backup.room.scenes)[0];
  Object.values(sc.tokens)[0].hp = 'lots';
  const r = await (await fetch(`${URL}/api/restore`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(backup) })).json();
  assert.ok(r.ok && r.code && r.gmKey && r.code !== code);
  const back = await call(gm, 'table:join', { code: r.code, name: 'GM', playerId: 'gm-f', gmKey: r.gmKey });
  const s = back.state.scenes[back.state.activeScene];
  const ogre = Object.values(s.tokens).find((t) => t.name === 'Painted Ogre');
  assert.ok(ogre && Number.isFinite(ogre.hp));
  assert.ok(back.state.handouts.some((h) => h.title === 'Old map'));
  assert.equal((await fetch(`${URL}/api/restore`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"hello":1}' })).status, 400);
  [gm, pl, p2].forEach((x) => x.close());
});
