import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, GENERATORS } from '../public/js/shared/generator.js';
import { validateMap, autoWall, createMap, resizeMap } from '../public/js/shared/map.js';

for (const kind of Object.keys(GENERATORS)) {
  for (const [w, h] of [[8, 8], [20, 14], [32, 22], [46, 32], [80, 80]]) {
    test(`${kind} ${w}x${h} produces a valid, usable map`, () => {
      for (let seed = 1; seed <= 5; seed++) {
        const map = generate(kind, w, h, seed * 7919);
        assert.ok(validateMap(map), 'map passes validation');
        const open = map.floor.filter((f, i) => f && map.walls[i] !== 1).length;
        assert.ok(open > (map.w * map.h) / 10, `has room to play (${open} open squares)`);
        for (const p of map.props) assert.ok(p.x >= 0 && p.y >= 0 && p.x < map.w && p.y < map.h, 'props inside map');
      }
    });
  }
}

test('same seed gives the same map', () => {
  const a = generate('dungeon', 30, 20, 42);
  const b = generate('dungeon', 30, 20, 42);
  assert.deepEqual(a.floor, b.floor);
  assert.deepEqual(a.walls, b.walls);
});

test('autoWall surrounds a painted room', () => {
  const m = createMap(10, 10);
  for (let y = 3; y < 6; y++) for (let x = 3; x < 6; x++) m.floor[y * 10 + x] = 1;
  autoWall(m);
  assert.equal(m.walls.filter((w) => w === 1).length, 16);
});

test('resize keeps content', () => {
  const m = createMap(10, 10, 3);
  const r = resizeMap(m, 12, 8);
  assert.equal(r.w, 12);
  assert.equal(r.floor[0], 3);
  assert.equal(r.floor[11], 0);
});
