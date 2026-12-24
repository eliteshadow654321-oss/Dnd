import test from 'node:test';
import assert from 'node:assert/strict';
import { createMap, layerOf, resizeMap, settleWalls, validateMap, wallKind, WALL_KIND } from '../public/js/shared/map.js';

test('a wall keeps its type, whatever ground is painted beside it', () => {
  const m = createMap(12, 12, 1);
  m.walls[5 * 12 + 5] = 1; // an older wall, never given a type
  m.walls[5 * 12 + 6] = 1;
  layerOf(m, 'k')[5 * 12 + 6] = WALL_KIND.WOOD;
  assert.equal(wallKind(m, 5, 5), WALL_KIND.BRICK);
  const grass = m.floor.map((_, i) => [i, 'f', 3]);
  for (const [i, l, v] of [...settleWalls(m, grass), ...grass]) layerOf(m, l)[i] = v;
  assert.equal(wallKind(m, 5, 5), WALL_KIND.BRICK, 'grass next door used to turn it into rock');
  assert.equal(wallKind(m, 6, 5), WALL_KIND.WOOD);
});

test('wall types survive saving, resizing and bad data', () => {
  const m = createMap(10, 10, 3);
  assert.equal(validateMap(m).kinds, undefined);
  layerOf(m, 'k')[33] = 2;
  assert.equal(validateMap(m).kinds[33], 2);
  assert.equal(resizeMap(m, 14, 10).kinds[3 * 14 + 3], 2);
  assert.equal(validateMap({ ...m, kinds: [9] }).kinds, undefined);
});
