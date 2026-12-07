// Fog of war and lighting: what the party can see right now.
// Uses recursive shadowcasting on the grid, so walls and closed doors throw
// proper shadows. Shared by the browser (drawing the fog) and the tests.
import { WALL } from './map.js';

export const FOG_MODES = ['off', 'manual', 'vision'];
export const LIGHTING = ['day', 'dark'];
// light sources on the map, radius in squares (5 ft each)
export const LIGHT_PROPS = { torch: 4, campfire: 6, altar: 2 };
const DAY_RANGE = 60;
const DEFAULT_SIGHT_FT = 60;

const OCTANTS = [
  [1, 0, 0, -1, -1, 0, 0, 1],
  [0, 1, -1, 0, 0, -1, 1, 0],
  [0, 1, 1, 0, 0, -1, -1, 0],
  [1, 0, 0, 1, -1, 0, 0, -1],
];

export function blocksLight(map, x, y) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return true;
  const w = map.walls[y * map.w + x];
  return w === WALL.WALL || w === WALL.DOOR;
}

/** Every cell visible from (cx, cy) within radius squares. Calls visit(i) for each. */
export function shadowcast(map, cx, cy, radius, visit) {
  if (cx < 0 || cy < 0 || cx >= map.w || cy >= map.h) return;
  visit(cy * map.w + cx);
  for (let o = 0; o < 8; o++) {
    castLight(map, cx, cy, 1, 1, 0, radius, OCTANTS[0][o], OCTANTS[1][o], OCTANTS[2][o], OCTANTS[3][o], visit);
  }
}

function castLight(map, cx, cy, row, start, end, radius, xx, xy, yx, yy, visit) {
  if (start < end) return;
  let newStart = 0;
  for (let distance = row; distance <= radius; distance++) {
    let blocked = false;
    const dy = -distance;
    for (let dx = -distance; dx <= 0; dx++) {
      const X = cx + dx * xx + dy * xy;
      const Y = cy + dx * yx + dy * yy;
      const lSlope = (dx - 0.5) / (dy + 0.5);
      const rSlope = (dx + 0.5) / (dy - 0.5);
      if (start < rSlope) continue;
      if (end > lSlope) break;
      const inMap = X >= 0 && Y >= 0 && X < map.w && Y < map.h;
      if (inMap && dx * dx + dy * dy <= radius * radius + radius) visit(Y * map.w + X);
      const solid = blocksLight(map, X, Y);
      if (blocked) {
        if (solid) {
          newStart = rSlope;
          continue;
        }
        blocked = false;
        start = newStart;
      } else if (solid && distance < radius) {
        blocked = true;
        castLight(map, cx, cy, distance + 1, start, lSlope, radius, xx, xy, yx, yy, visit);
        newStart = rSlope;
      }
    }
    if (blocked) break;
  }
}

/** Light sources on a map: torches, campfires, glowing lava. */
export function lightsOf(map) {
  const lights = [];
  for (const p of map.props || []) {
    const r = LIGHT_PROPS[p.type];
    if (r) lights.push({ x: Math.floor(p.x), y: Math.floor(p.y), r: Math.round(r * (p.scale || 1)), kind: p.type });
  }
  for (const l of map.lights || []) lights.push({ x: l.x, y: l.y, r: l.r, kind: 'light', color: l.color });
  for (let i = 0; i < map.floor.length; i++) {
    if (map.floor[i] === 7) lights.push({ x: i % map.w, y: Math.floor(i / map.w), r: 1, kind: 'lava' });
  }
  return lights;
}

/** Cells lit by the map's light sources (Uint8Array, 1 = lit). */
export function litCells(map, lights = lightsOf(map)) {
  const lit = new Uint8Array(map.w * map.h);
  for (const l of lights) shadowcast(map, l.x, l.y, l.r, (i) => (lit[i] = 1));
  return lit;
}

/** The tokens whose eyes the players share: every hero and every player-owned token. */
export function viewersOf(tokens) {
  return tokens.filter((t) => t.kind === 'pc' || t.owner || t.side === 'party');
}

/**
 * What the given viewers can see. Returns Uint8Array: 1 = visible now.
 * day: line of sight is all you need. dark: a cell must also be lit, within a
 * viewer's darkvision / carried light (token.sight, in feet), or right next to them.
 */
export function visibleCells(map, viewers, lighting = 'day', lit = null) {
  const seen = new Uint8Array(map.w * map.h);
  if (lighting === 'dark') lit ??= litCells(map);
  for (const v of viewers) {
    const size = Math.max(1, Math.round(v.size || 1));
    const sight = Math.max(0, Math.floor((v.sight ?? DEFAULT_SIGHT_FT) / 5));
    for (let oy = 0; oy < size; oy++)
      for (let ox = 0; ox < size; ox++) {
        const cx = v.x + ox;
        const cy = v.y + oy;
        if (lighting !== 'dark') {
          shadowcast(map, cx, cy, DAY_RANGE, (i) => (seen[i] = 1));
          continue;
        }
        shadowcast(map, cx, cy, DAY_RANGE, (i) => {
          if (seen[i]) return;
          const x = i % map.w;
          const y = (i - x) / map.w;
          const d = Math.max(Math.abs(x - cx), Math.abs(y - cy));
          if (d <= 1 || d <= sight || lit[i] || litNeighbourWall(map, lit, i)) seen[i] = 1;
        });
      }
  }
  return seen;
}

// a wall is visible when the floor in front of it is lit
function litNeighbourWall(map, lit, i) {
  if (map.walls[i] !== WALL.WALL && map.walls[i] !== WALL.DOOR) return false;
  const x = i % map.w;
  const y = (i - x) / map.w;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < map.w && ny < map.h && lit[ny * map.w + nx]) return true;
  }
  return false;
}

/** Is any square of a token's footprint in the visible set? */
export function tokenVisible(map, seen, t) {
  const size = Math.max(1, Math.round(t.size || 1));
  for (let oy = 0; oy < size; oy++)
    for (let ox = 0; ox < size; ox++) {
      const x = t.x + ox;
      const y = t.y + oy;
      if (x >= 0 && y >= 0 && x < map.w && y < map.h && seen[y * map.w + x]) return true;
    }
  return false;
}

// explored cells are stored compactly as a string of '0'/'1'
export function emptyExplored(map) {
  return '0'.repeat(map.w * map.h);
}

export function cleanFog(f, map) {
  const n = map.w * map.h;
  const explored = typeof f?.explored === 'string' && f.explored.length === n && /^[01]*$/.test(f.explored) ? f.explored : '0'.repeat(n);
  return {
    mode: FOG_MODES.includes(f?.mode) ? f.mode : 'off',
    light: LIGHTING.includes(f?.light) ? f.light : 'day',
    explored,
  };
}

/** Apply a list of cell indices to an explored string. Returns the new string and the cells that changed. */
export function markExplored(explored, cells, value = '1') {
  const arr = explored.split('');
  const changed = [];
  for (const i of cells) {
    if (Number.isInteger(i) && i >= 0 && i < arr.length && arr[i] !== value) {
      arr[i] = value;
      changed.push(i);
    }
  }
  return { explored: changed.length ? arr.join('') : explored, changed };
}
