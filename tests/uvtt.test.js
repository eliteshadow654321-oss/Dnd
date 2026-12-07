import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUVTT, guessGrid } from '../public/js/shared/uvtt.js';
import { validateMap, WALL } from '../public/js/shared/map.js';
import { lightsOf } from '../public/js/shared/vision.js';

// a room from (3,2) to (11,10) with an inner wall at x=7 and a door in it
const sample = {
  format: 0.3,
  resolution: { map_origin: { x: 2, y: 1 }, map_size: { x: 10, y: 10 }, pixels_per_grid: 100 },
  line_of_sight: [
    [{ x: 7, y: 2 }, { x: 7, y: 2.5 }], [{ x: 7, y: 3.5 }, { x: 7, y: 10 }],
    [{ x: 11, y: 10 }, { x: 3, y: 10 }, { x: 3, y: 2 }, { x: 11, y: 2 }, { x: 11, y: 10 }],
  ],
  portals: [{ position: { x: 7, y: 3 }, bounds: [{ x: 7, y: 2.5 }, { x: 7, y: 3.5 }], rotation: 1.57, closed: true, freestanding: false }],
  lights: [{ position: { x: 8.5, y: 6 }, range: 5, intensity: 1, color: 'ffeccd8b', shadows: true }],
  environment: { baked_lighting: false, ambient_light: 'ff202020' },
  image: 'iVBORw0KGgo' + 'A'.repeat(200),
};

test('Universal VTT: walls go outside the room, the door lands in the wall, lights come too', () => {
  const r = parseUVTT(sample);
  const m = r.map;
  const at = (x, y) => m.walls[y * m.w + x];
  // room in local squares: x 1..8, y 1..8 (origin shifted by 2,1)
  assert.equal(at(0, 4), WALL.WALL, 'left wall is outside the room');
  assert.equal(at(1, 4), 0, 'the room keeps its first column');
  assert.equal(at(4, 0), WALL.WALL, 'top wall is outside the room');
  assert.equal(at(4, 1), 0);
  assert.equal(at(9, 4), WALL.WALL, 'right wall');
  assert.equal(at(4, 9), WALL.WALL, 'bottom wall');
  assert.equal(at(4, 5), WALL.WALL, 'inner wall');
  assert.equal(at(4, 2), WALL.DOOR, 'door in the inner wall');
  assert.equal(m.lights.length, 1);
  assert.deepEqual(m.lights[0], { x: 6, y: 5, r: 5, color: '#eccd8b' });
  assert.equal(r.dark, true);
  assert.ok(r.image.startsWith('iVBOR'));
  // it survives the server's checks and lights the scene
  const v = validateMap({ ...m, bg: '/uploads/x.png' });
  assert.equal(v.wallsHidden, true);
  assert.equal(v.lights.length, 1);
  assert.ok(lightsOf(v).some((l) => l.kind === 'light' && l.r === 5));
});

test('Universal VTT: explains files that are too big or not maps', () => {
  assert.throws(() => parseUVTT({ foo: 1 }), /isn't a Universal VTT/);
  assert.throws(() => parseUVTT({ resolution: { map_size: { x: 120, y: 40 } } }), /up to 80/);
});

test('grid guess for plain pictures', () => {
  assert.deepEqual(guessGrid(2240, 1540), { ppg: 70, w: 32, h: 22 });
  assert.deepEqual(guessGrid(3000, 2000), { ppg: 100, w: 30, h: 20 });
});
