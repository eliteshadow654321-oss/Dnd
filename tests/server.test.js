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
  proc = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT, DATA_DIR: dataDir }, stdio: 'pipe' });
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
