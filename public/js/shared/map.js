// Map data model shared by server, client and generators.
// A map is a grid. Each cell has a terrain (floor) and a structure (wall/door).

export const TERRAIN = [
  { id: 0, key: 'void', name: 'Empty' },
  { id: 1, key: 'stone', name: 'Stone floor' },
  { id: 2, key: 'wood', name: 'Wood planks' },
  { id: 3, key: 'grass', name: 'Grass' },
  { id: 4, key: 'dirt', name: 'Dirt' },
  { id: 5, key: 'water', name: 'Water' },
  { id: 6, key: 'sand', name: 'Sand' },
  { id: 7, key: 'lava', name: 'Lava' },
  { id: 8, key: 'cobble', name: 'Cobblestone' },
  { id: 9, key: 'snow', name: 'Snow' },
  { id: 10, key: 'marble', name: 'Marble' },
  { id: 11, key: 'deepwater', name: 'Deep water' },
  { id: 12, key: 'paper', name: 'Blank page' },
];

/** The empty sheet every new map starts on. Tokens can stand on it; it just has nothing drawn yet. */
export const PAPER = 12;

export const WALL = { NONE: 0, WALL: 1, DOOR: 2, DOOR_OPEN: 3 };

/** What a wall is made of. Kept per square in map.kinds; 0 or missing means "whatever suits the ground around it". */
export const WALL_KIND = { AUTO: 0, BRICK: 1, ROCK: 2, WOOD: 3 };
const BUILT = new Set([1, 2, 8, 10]); // stone, planks, cobble, marble
export const kindForGround = (terrain) => (terrain === 0 || terrain === PAPER || BUILT.has(terrain) ? WALL_KIND.BRICK : WALL_KIND.ROCK);
/** How the wall on a square looks. */
export function wallKind(map, x, y) {
  const set = map.kinds?.[y * map.w + x];
  if (set) return set;
  let built = 0;
  let wild = 0;
  for (let ny = Math.max(0, y - 2); ny <= Math.min(map.h - 1, y + 2); ny++)
    for (let nx = Math.max(0, x - 2); nx <= Math.min(map.w - 1, x + 2); nx++) {
      const f = map.floor[ny * map.w + nx];
      if (!f || f === PAPER || map.walls[ny * map.w + nx] === 1) continue;
      if (BUILT.has(f)) built++;
      else wild++;
    }
  return built >= wild ? WALL_KIND.BRICK : WALL_KIND.ROCK;
}
/** Walls near a change that were only ever guessed at: pin them to how they look now, so building next door can't turn brick into rock. */
export function settleWalls(map, changes) {
  const out = new Map();
  const seen = new Set();
  for (const [i, layer] of changes) {
    if (layer === 'k' || seen.has(i)) continue;
    seen.add(i);
    const x = i % map.w;
    const y = Math.floor(i / map.w);
    for (let ny = Math.max(0, y - 2); ny <= Math.min(map.h - 1, y + 2); ny++)
      for (let nx = Math.max(0, x - 2); nx <= Math.min(map.w - 1, x + 2); nx++) {
        const n = ny * map.w + nx;
        if (map.walls[n] && !map.kinds?.[n] && !out.has(n)) out.set(n, [n, 'k', wallKind(map, nx, ny)]);
      }
  }
  return [...out.values()];
}
/** The list a change belongs to: f floor, w wall, k what the wall is made of. */
export function layerOf(map, layer) {
  if (layer === 'f') return map.floor;
  if (layer === 'w') return map.walls;
  return (map.kinds ||= new Array(map.w * map.h).fill(0));
}

export const PROPS = [
  'tree', 'pine', 'bush', 'rock', 'boulder', 'chest', 'barrel', 'crate', 'table', 'chair',
  'bed', 'bookshelf', 'pillar', 'statue', 'torch', 'campfire', 'altar', 'stairs', 'rubble', 'bones',
];

export const MIN_SIZE = 8;
export const MAX_SIZE = 80;

export function createMap(w = 30, h = 20, fill = 0) {
  w = clampSize(w);
  h = clampSize(h);
  return {
    w,
    h,
    floor: new Array(w * h).fill(fill),
    walls: new Array(w * h).fill(0),
    props: [],
    lights: [],
    bg: null,
  };
}

export function clampSize(n) {
  return Math.max(MIN_SIZE, Math.min(MAX_SIZE, Math.round(Number(n) || 0)));
}

export const idx = (map, x, y) => y * map.w + x;
export const inBounds = (map, x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h;

/** Put walls on every empty cell touching a floor cell. Returns changed indices. */
export function autoWall(map) {
  const changed = [];
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const i = idx(map, x, y);
      if (map.floor[i] !== 0 || map.walls[i] !== 0) continue;
      let touches = false;
      for (let dy = -1; dy <= 1 && !touches; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if ((dx || dy) && inBounds(map, nx, ny) && map.floor[idx(map, nx, ny)] !== 0) {
            touches = true;
            break;
          }
        }
      }
      if (touches) {
        map.walls[i] = 1;
        changed.push(i);
      }
    }
  }
  return changed;
}

/** Walls around one room, wherever it borders bare page or empty space. Returns changed indices. */
export function wallAround(map, r) {
  const changed = [];
  for (let y = r.y - 1; y <= r.y + r.h; y++)
    for (let x = r.x - 1; x <= r.x + r.w; x++) {
      const inside = x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
      if (inside || !inBounds(map, x, y)) continue;
      const i = idx(map, x, y);
      if (map.walls[i] !== 0 || (map.floor[i] !== 0 && map.floor[i] !== PAPER)) continue;
      map.walls[i] = 1;
      changed.push(i);
    }
  return changed;
}

/** Resize keeping existing content anchored at the top-left. */
export function resizeMap(map, w, h) {
  // a map on blank page grows more page, not black space
  const next = createMap(w, h, map.floor.includes(PAPER) ? PAPER : 0);
  for (let y = 0; y < Math.min(h, map.h); y++) {
    for (let x = 0; x < Math.min(w, map.w); x++) {
      next.floor[y * next.w + x] = map.floor[y * map.w + x];
      next.walls[y * next.w + x] = map.walls[y * map.w + x];
      if (map.kinds) layerOf(next, 'k')[y * next.w + x] = map.kinds[y * map.w + x];
    }
  }
  next.props = map.props.filter((p) => p.x < next.w && p.y < next.h);
  next.bg = map.bg;
  next.lights = (map.lights || []).filter((l) => l.x < next.w && l.y < next.h);
  if (map.wallsHidden) next.wallsHidden = true;
  return next;
}

/** Cells that block sight (used for fog/lighting later) */
export function blocksSight(map, i) {
  return map.walls[i] === 1 || map.walls[i] === 2;
}

export function validateMap(m) {
  if (!m || typeof m !== 'object') return null;
  const w = clampSize(m.w);
  const h = clampSize(m.h);
  const n = w * h;
  const okArr = (a, max) => Array.isArray(a) && a.length === n && a.every((v) => Number.isInteger(v) && v >= 0 && v <= max);
  if (!okArr(m.floor, TERRAIN.length - 1) || !okArr(m.walls, 3)) return null;
  const props = Array.isArray(m.props) ? m.props.map(validateProp).filter(Boolean).slice(0, 2000) : [];
  const bg = typeof m.bg === 'string' && m.bg.startsWith('/uploads/') ? m.bg : null;
  const out = { w, h, floor: m.floor.slice(), walls: m.walls.slice(), props, bg, lights: cleanLights(m.lights, w, h) };
  // walls painted on an imported picture: keep them working but don't draw them again
  if (m.wallsHidden) out.wallsHidden = true;
  if (okArr(m.kinds, 3) && m.kinds.some(Boolean)) out.kinds = m.kinds.slice();
  return out;
}

/** Light sources that came with an imported map (no object drawn, just light). */
export function cleanLights(list, w, h) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 100).map((l) => ({
    x: Math.round(Number(l?.x)),
    y: Math.round(Number(l?.y)),
    r: Math.max(1, Math.min(20, Math.round(Number(l?.r) || 4))),
    color: typeof l?.color === 'string' && /^#[0-9a-f]{6}$/i.test(l.color) ? l.color.toLowerCase() : '#ffd27a',
  })).filter((l) => l.x >= 0 && l.y >= 0 && l.x < w && l.y < h);
}

export function validateProp(p) {
  if (!p || !PROPS.includes(p.type)) return null;
  const x = Number(p.x);
  const y = Number(p.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return {
    id: typeof p.id === 'string' ? p.id.slice(0, 40) : Math.random().toString(36).slice(2, 10),
    type: p.type,
    x,
    y,
    rot: Number.isFinite(Number(p.rot)) ? Number(p.rot) % 360 : 0,
    scale: Math.max(0.5, Math.min(3, Number(p.scale) || 1)),
  };
}
