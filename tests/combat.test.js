import test from 'node:test';
import assert from 'node:assert/strict';
import { createMap, WALL } from '../public/js/shared/map.js';
import { generate } from '../public/js/shared/generator.js';
import { reachable, runTurn, simulate, gap, lineOfSight, planOptions } from '../public/js/shared/combat.js';
import { MONSTERS, HEROES } from '../public/js/shared/bestiary.js';

const open = (w = 12, h = 8) => createMap(w, h, 1);
const hero = (o = {}) => ({ id: 'h', name: 'Hero', kind: 'pc', x: 1, y: 1, size: 1, hp: 20, maxHp: 20, ac: 14, speed: 30, attacks: [{ name: 'Sword', bonus: 5, damage: '1d8+3', range: 1 }], ...o });
const gob = (o = {}) => ({ id: 'g', name: 'Goblin', kind: 'monster', x: 8, y: 1, size: 1, hp: 7, maxHp: 7, ac: 15, speed: 30, attacks: [{ name: 'Scimitar', bonus: 4, damage: '1d6+2', range: 1 }], ...o });
const fixed = (v) => () => v;

test('gap measures squares between footprints, size-aware', () => {
  assert.equal(gap(hero(), gob({ x: 2 })), 1);
  assert.equal(gap(hero(), gob({ x: 5, y: 4 })), 4);
  assert.equal(gap(hero(), gob({ x: 3, size: 2 })), 2);
});

test('walls block movement; the AI walks around them', () => {
  const map = open(12, 8);
  for (let y = 0; y < 7; y++) map.walls[y * 12 + 5] = WALL.WALL; // wall with a gap at the bottom
  const g = gob({ x: 8, y: 1 });
  const h = hero({ x: 1, y: 1 });
  const r = reachable(map, g, [g, h]);
  assert.ok(!r.dist.has(1 * 12 + 5), 'cannot stand in a wall');
  assert.ok(r.dist.get(1 * 12 + 4) > 4, 'has to go the long way round');
  const events = runTurn(g, [g, h], map, fixed(10));
  assert.equal(events[0].type, 'move');
  for (const step of events[0].path) assert.notEqual(map.walls[step.y * 12 + step.x], WALL.WALL);
  assert.ok(events[0].path.length <= 6, 'moves no more than its speed');
});

test('walls block line of sight for ranged attacks', () => {
  const map = open(12, 8);
  for (let y = 0; y < 8; y++) map.walls[y * 12 + 5] = WALL.WALL;
  assert.equal(lineOfSight(map, hero({ x: 1, y: 3 }), gob({ x: 9, y: 3 })), false);
  map.walls.fill(0);
  assert.equal(lineOfSight(map, hero({ x: 1, y: 3 }), gob({ x: 9, y: 3 })), true);
});

test('a monster next to a hero attacks it', () => {
  const map = open();
  const g = gob({ x: 2, y: 1 });
  const h = hero();
  const events = runTurn(g, [g, h], map, fixed(15));
  const atk = events.find((e) => e.type === 'attack');
  assert.ok(atk, 'attacked');
  assert.equal(atk.targetId, 'h');
  assert.ok(atk.hit);
  assert.ok(h.hp < 20);
});

test('archers prefer to shoot from range', () => {
  const map = open(20, 8);
  const archer = gob({ x: 14, y: 3, attacks: [{ name: 'Scimitar', bonus: 4, damage: '1d6+2', range: 1 }, { name: 'Shortbow', bonus: 4, damage: '1d6+2', range: 16 }] });
  const h = hero({ x: 2, y: 3 });
  const { options } = planOptions(archer, [archer, h], map);
  assert.equal(options[0].kind, 'attack');
  assert.equal(options[0].attackIndex, 1);
});

test('heroes knocked to 0 fall unconscious instead of dying', () => {
  const map = open();
  const g = gob({ x: 2, y: 1, attacks: [{ name: 'Big hit', bonus: 10, damage: '50', range: 1 }] });
  const h = hero();
  runTurn(g, [g, h], map, fixed(15));
  assert.equal(h.hp, 0);
  assert.ok(h.conditions.includes('unconscious'));
  const skip = runTurn(h, [g, h], map, fixed(15));
  assert.equal(skip[0].type, 'skip');
});

test('the cleric heals a downed ally', () => {
  const map = open();
  const cleric = { ...HEROES.find((x) => x.key === 'cleric'), id: 'c', kind: 'pc', x: 3, y: 3, attacks: HEROES[3].attacks.map((a) => ({ ...a })) };
  const friend = hero({ id: 'f', x: 4, y: 3, hp: 0, conditions: ['unconscious'] });
  const g = gob({ x: 10, y: 6 });
  const events = runTurn(cleric, [cleric, friend, g], map, fixed(3));
  const heal = events.find((e) => e.type === 'heal');
  assert.ok(heal, 'healed');
  assert.ok(friend.hp > 0);
  assert.ok(!friend.conditions.includes('unconscious'));
});

test('simulation rates a lopsided fight as easy and a hopeless one as deadly', () => {
  const map = generate('cave', 30, 20, 7);
  const spots = [];
  for (let i = 0; i < map.floor.length && spots.length < 10; i++) if (map.floor[i] && !map.walls[i]) spots.push({ x: i % map.w, y: Math.floor(i / map.w) });
  const fighter = { ...HEROES[0], id: 'f', kind: 'pc', ...spots[0] };
  const kobold = { ...MONSTERS.find((m) => m.name === 'Kobold'), id: 'k', kind: 'monster', maxHp: 5, ...spots[5] };
  const easy = simulate([fighter, kobold], map, 100);
  assert.ok(easy.winRate > 0.95, `fighter beats a kobold (${easy.winRate})`);
  assert.equal(easy.verdict, 'Easy');
  const troll = { ...MONSTERS.find((m) => m.name === 'Troll'), id: 't', kind: 'monster', maxHp: 84, ...spots[5] };
  const deadly = simulate([{ ...fighter, maxHp: 28 }, troll], map, 100);
  assert.equal(deadly.verdict, 'Deadly');
  assert.ok(deadly.winRate < 0.2);
});

test('simulation needs both sides', () => {
  assert.ok(simulate([hero()], open(), 10).error);
});
