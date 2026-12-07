import test from 'node:test';
import assert from 'node:assert/strict';
import { createMap, WALL } from '../public/js/shared/map.js';
import { visibleCells, litCells, cleanFog, markExplored, tokenVisible } from '../public/js/shared/vision.js';
import { templateGeom } from '../public/js/shared/areas.js';
import { cleanSheet, derive, heroSheet } from '../public/js/shared/sheet.js';
import { searchRules } from '../public/js/shared/rules.js';
import { zoneCells, cannedReply, zonePersona } from '../public/js/shared/zones.js';
import { createZone, wanderTick } from '../server/zones.js';

function room(w = 20, h = 10) {
  const m = createMap(w, h, 1);
  return m;
}

test('walls block sight; open floor is visible', () => {
  const m = room();
  for (let y = 0; y < m.h; y++) m.walls[y * m.w + 10] = WALL.WALL; // a wall down the middle
  const seen = visibleCells(m, [{ x: 2, y: 5 }], 'day');
  assert.equal(seen[5 * m.w + 8], 1, 'floor on my side is visible');
  assert.equal(seen[5 * m.w + 10], 1, 'the wall itself is visible');
  assert.equal(seen[5 * m.w + 14], 0, 'behind the wall is hidden');
});

test('closed doors block sight, open doors do not', () => {
  const m = room();
  for (let y = 0; y < m.h; y++) m.walls[y * m.w + 10] = WALL.WALL;
  m.walls[5 * m.w + 10] = WALL.DOOR;
  assert.equal(visibleCells(m, [{ x: 2, y: 5 }], 'day')[5 * m.w + 14], 0);
  m.walls[5 * m.w + 10] = WALL.DOOR_OPEN;
  assert.equal(visibleCells(m, [{ x: 2, y: 5 }], 'day')[5 * m.w + 14], 1);
});

test('in darkness you see lit squares and as far as your darkvision', () => {
  const m = room(30, 10);
  m.props.push({ id: 'p1', type: 'torch', x: 25, y: 5, rot: 0, scale: 1 });
  const lit = litCells(m);
  assert.equal(lit[5 * m.w + 23], 1);
  const seen = visibleCells(m, [{ x: 2, y: 5, sight: 0 }], 'dark', lit);
  assert.equal(seen[5 * m.w + 3], 1, 'right next to you');
  assert.equal(seen[5 * m.w + 12], 0, 'dark middle of the room');
  assert.equal(seen[5 * m.w + 24], 1, 'torch-lit area far away');
  const dv = visibleCells(m, [{ x: 2, y: 5, sight: 60 }], 'dark', lit);
  assert.equal(dv[5 * m.w + 12], 1, '60 ft darkvision reaches 12 squares');
});

test('fog helpers keep explored squares compact and valid', () => {
  const m = room(8, 8);
  const fog = cleanFog({ mode: 'vision', light: 'dark', explored: 'bad' }, m);
  assert.equal(fog.explored.length, 64);
  const { explored, changed } = markExplored(fog.explored, [0, 1, 1, 99, -1], '1');
  assert.deepEqual(changed, [0, 1]);
  assert.equal(explored.slice(0, 3), '110');
  assert.equal(tokenVisible(m, new Uint8Array(64).fill(0).map((_, i) => (i === 9 ? 1 : 0)), { x: 0, y: 0, size: 2 }), true);
});

test('spell areas cover the right squares', () => {
  const m = room(30, 30);
  const fireball = templateGeom({ kind: 'circle', a: { x: 15, y: 15 }, b: { x: 19, y: 15 } }, m);
  assert.equal(fireball.len, 4); // 20 ft radius
  assert.ok(fireball.cells.includes(15 * 30 + 15));
  assert.ok(!fireball.cells.includes(15 * 30 + 20));
  const cone = templateGeom({ kind: 'cone', a: { x: 10, y: 10 }, b: { x: 13, y: 10 } }, m);
  assert.ok(cone.cells.includes(10 * 30 + 12), 'straight ahead');
  assert.ok(!cone.cells.includes(10 * 30 + 8), 'not behind');
  const line = templateGeom({ kind: 'line', a: { x: 5, y: 5.5 }, b: { x: 11, y: 5.5 } }, m);
  assert.equal(line.cells.length, 6);
  const cube = templateGeom({ kind: 'square', a: { x: 2, y: 2 }, b: { x: 5, y: 5 } }, m);
  assert.equal(cube.cells.length, 9);
});

test('character sheet math', () => {
  const s = cleanSheet({ level: 5, abilities: { dex: 16, wis: 14 }, saves: ['dex', 'bogus'], skills: { stealth: 2, perception: 1, fake: 1 }, spellAbility: 'wis' });
  const d = derive(s);
  assert.equal(d.prof, 3);
  assert.equal(d.mods.dex, 3);
  assert.equal(d.saves.dex, 6);
  assert.equal(d.skills.stealth, 9); // expertise
  assert.equal(d.passivePerception, 15);
  assert.equal(d.spellDC, 13);
  assert.deepEqual(s.saves, ['dex']);
  assert.ok(!('fake' in s.skills));
  assert.equal(heroSheet('wizard').spellAbility, 'int');
});

test('rules notes find the right entry', () => {
  assert.equal(searchRules('how does grappling work?')[0].title, 'Grappling');
  assert.equal(searchRules('what happens at 0 hp, death saves')[0].title, 'Death saving throws');
  assert.match(searchRules('what does prone do')[0].title, /prone/i);
  assert.equal(searchRules('xyzzy').length, 0);
});

test('zones: NPCs spawn inside and never wander out', () => {
  const m = room(30, 20);
  const scene = { id: 's', map: m, tokens: {}, zones: [] };
  const res = createZone(scene, { shape: 'rect', a: { x: 5, y: 5 }, b: { x: 10, y: 9 }, count: 5, theme: 'market' });
  assert.ok(!res.error);
  assert.equal(res.tokens.length, 5);
  scene.zones.push(res.zone);
  for (const t of res.tokens) scene.tokens[t.id] = t;
  const inside = new Set(zoneCells(m, res.zone));
  for (let k = 0; k < 300; k++) wanderTick(scene, Date.now(), new Set());
  for (const t of res.tokens) assert.ok(inside.has(t.y * m.w + t.x), `${t.name} stayed in the zone`);
  // nobody stands on anybody else
  assert.equal(new Set(res.tokens.map((t) => `${t.x},${t.y}`)).size, 5);
});

test('zones: freehand and circle shapes, walls excluded', () => {
  const m = room(20, 20);
  m.walls[10 * 20 + 10] = WALL.WALL;
  const circle = zoneCells(m, { shape: 'circle', a: { x: 10, y: 10 }, b: { x: 13, y: 10 } });
  assert.ok(circle.length > 20);
  assert.ok(!circle.includes(10 * 20 + 10));
  const lasso = zoneCells(m, { shape: 'lasso', pts: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }] });
  assert.equal(lasso.length, 16);
});

test('NPCs answer in character without AI', () => {
  const p = zonePersona('tavern', () => 0.3);
  assert.match(cannedReply(p, 'Heard any rumors?'), new RegExp(p.rumor.slice(0, 10)));
  assert.ok(cannedReply(p, 'what is your name?').includes(p.name.split(' ')[0]));
});
