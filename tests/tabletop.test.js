// Blank page, shape fog, monster filters and 3D dice.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createMap, wallAround, resizeMap, validateMap, idx, PAPER } from '../public/js/shared/map.js';
import { cellsInPolygon } from '../public/js/shared/areas.js';
import { MONSTERS, filterMonsters, typeOf } from '../public/js/shared/bestiary.js';
import { solid, diceFor, restingPose, faceText } from '../public/js/dice3d.js';
import { roll } from '../public/js/shared/dice.js';

test('a room drawn on a blank page gets walls, and the page survives saving and resizing', () => {
  const m = createMap(12, 10, PAPER);
  for (let y = 3; y < 6; y++) for (let x = 3; x < 7; x++) m.floor[idx(m, x, y)] = 1;
  assert.equal(wallAround(m, { x: 3, y: 3, w: 4, h: 3 }).length, 6 * 5 - 4 * 3);
  assert.equal(m.walls[idx(m, 4, 4)], 0);
  assert.ok(validateMap(m));
  assert.equal(resizeMap(m, 20, 20).floor[19 * 20 + 19], PAPER);
  assert.equal(resizeMap(createMap(10, 10), 20, 20).floor[399], 0, 'older maps still grow empty space');
});

test('fog shapes cover the squares inside them', () => {
  const m = createMap(10, 10);
  const box = cellsInPolygon(m, [{ x: 2, y: 2 }, { x: 5, y: 2 }, { x: 5, y: 4 }, { x: 2, y: 4 }]);
  assert.deepEqual(box, [22, 23, 24, 32, 33, 34]);
  // an L shape leaves its notch out
  const ell = cellsInPolygon(m, [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 2, y: 2 }, { x: 2, y: 4 }, { x: 0, y: 4 }]);
  assert.equal(ell.length, 12);
  assert.ok(!ell.includes(33));
  assert.equal(cellsInPolygon(m, [{ x: 0, y: 0 }, { x: 4, y: 0 }]).length, 0);
});

test('monster filters combine', () => {
  assert.ok(MONSTERS.every(typeOf));
  assert.deepEqual(filterMonsters(MONSTERS, { type: 'giant', cr: 'high' }).map((m) => m.name), ['Troll']);
  assert.deepEqual(filterMonsters(MONSTERS, { type: 'undead', q: 'zom' }).map((m) => m.name), ['Zombie']);
  const mine = { name: 'Bog Hag', cr: 3, size: 1, type: 'Medium fey', pack: 'My book' };
  assert.deepEqual(filterMonsters([...MONSTERS, mine], { source: 'My book', type: 'fey' }), [mine]);
  assert.ok(!filterMonsters([...MONSTERS, mine], { source: 'SRD' }).includes(mine));
});

test('every die has the right faces, and lands showing the number the server rolled', () => {
  const corners = { 4: 3, 6: 4, 8: 3, 10: 4, 12: 5, 20: 3 };
  for (const sides of [4, 6, 8, 10, 12, 20]) {
    const s = solid(sides);
    assert.equal(s.faces.length, sides, `d${sides}`);
    assert.deepEqual(s.faces.map((f) => f.value).sort((a, b) => a - b), Array.from({ length: sides }, (_, k) => k + 1));
    for (const f of s.faces) {
      assert.equal(f.pts.length, corners[sides]);
      const pose = restingPose(s, f.value);
      const up = s.faces.map((g) => ({ v: g.value, z: pose[2].reduce((sum, c, k) => sum + c * g.normal[k], 0) })).sort((a, b) => b.z - a.z);
      assert.equal(up[0].v, f.value);
      assert.ok(up[0].z > 0.999 && up[1].z < 0.95);
      // not mirrored: right × up points at the viewer
      const [a, b] = [f.right, f.up];
      const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      assert.ok(n.reduce((sum, c, k) => sum + c * f.normal[k], 0) > 0.999);
    }
  }
});

test('dice thrown match the roll, including d100 and dropped dice', () => {
  assert.deepEqual(diceFor(roll('2d20kh1+3', (() => { const q = [4, 17]; return () => q.shift(); })())).map((d) => [d.face, d.kept]), [[4, false], [17, true]]);
  const read = (v) => diceFor(roll('1d100', () => v)).map((d) => faceText(d.sides, d.face, d.tens));
  assert.deepEqual(read(37), ['30', '7']);
  assert.deepEqual(read(100), ['00', '0']);
  assert.deepEqual(read(40), ['40', '0']);
  assert.deepEqual(read(5), ['00', '5']);
  assert.deepEqual(diceFor(roll('1d3')), []);
});
