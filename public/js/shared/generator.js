// One-click map generators. Each returns a complete map object.
import { createMap, autoWall, idx, inBounds, WALL } from './map.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ri = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
let propSeq = 0;
const prop = (type, x, y, r, extra = {}) => ({
  id: `p${Date.now().toString(36)}${(propSeq++).toString(36)}`,
  type,
  x,
  y,
  rot: r ? Math.floor(r() * 4) * 90 : 0,
  scale: 1,
  ...extra,
});

export const GENERATORS = {
  dungeon: { name: 'Dungeon', blurb: 'Rooms, corridors and doors' },
  cave: { name: 'Cavern', blurb: 'Winding natural caves with pools' },
  forest: { name: 'Forest', blurb: 'Clearing with trees, a path and a pond' },
  tavern: { name: 'Tavern', blurb: 'A cozy inn with tables and a bar' },
};

export function generate(kind, w, h, seed = Date.now()) {
  const r = rng(seed);
  // generators need a little elbow room to make something interesting
  w = Math.max(16, Number(w) || 30);
  h = Math.max(12, Number(h) || 20);
  switch (kind) {
    case 'dungeon':
      return dungeon(w, h, r);
    case 'cave': {
      // caves are random; retry a few times if one comes out cramped
      let best = null;
      for (let attempt = 0; attempt < 6; attempt++) {
        const m = cave(w, h, r);
        const open = m.floor.filter(Boolean).length;
        if (!best || open > best.open) best = { m, open };
        if (open > m.w * m.h * 0.3) break;
      }
      return best.m;
    }
    case 'forest':
      return forest(w, h, r);
    case 'tavern':
      return tavern(w, h, r);
    default:
      throw new Error(`Unknown map type ${kind}`);
  }
}

function dungeon(w, h, r) {
  const map = createMap(w, h);
  const rooms = [];
  const roomOf = new Int16Array(map.w * map.h).fill(-1);
  const attempts = Math.floor((map.w * map.h) / 12);
  for (let a = 0; a < attempts && rooms.length < 14; a++) {
    const rw = ri(r, 4, 9);
    const rh = ri(r, 4, 7);
    const x = ri(r, 1, map.w - rw - 2);
    const y = ri(r, 1, map.h - rh - 2);
    if (x < 1 || y < 1 || x + rw > map.w - 1 || y + rh > map.h - 1) continue;
    const overlaps = rooms.some((o) => x - 2 < o.x + o.w && x + rw + 2 > o.x && y - 2 < o.y + o.h && y + rh + 2 > o.y);
    if (overlaps) continue;
    rooms.push({ x, y, w: rw, h: rh });
  }
  rooms.forEach((room, n) => {
    for (let y = room.y; y < room.y + room.h; y++)
      for (let x = room.x; x < room.x + room.w; x++) {
        map.floor[idx(map, x, y)] = 1;
        roomOf[idx(map, x, y)] = n;
      }
  });
  const center = (o) => ({ x: o.x + Math.floor(o.w / 2), y: o.y + Math.floor(o.h / 2) });
  const corridor = new Set();
  const carve = (x, y) => {
    const i = idx(map, x, y);
    if (map.floor[i] === 0) {
      map.floor[i] = 8;
      corridor.add(i);
    }
  };
  // connect rooms in order of x so the layout reads left-to-right, plus one loop
  const order = rooms.map((_, i) => i).sort((a, b) => rooms[a].x - rooms[b].x);
  const links = [];
  for (let i = 1; i < order.length; i++) links.push([order[i - 1], order[i]]);
  if (rooms.length > 3) links.push([order[0], order[Math.floor(order.length / 2) + 1] ?? order[order.length - 1]]);
  for (const [ai, bi] of links) {
    const a = center(rooms[ai]);
    const b = center(rooms[bi]);
    if (r() < 0.5) {
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) carve(x, a.y);
      for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) carve(b.x, y);
    } else {
      for (let y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++) carve(a.x, y);
      for (let x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) carve(x, b.y);
    }
  }
  autoWall(map);
  // doors: corridor cells next to a room, with walls on both sides across the doorway
  for (const i of corridor) {
    const x = i % map.w;
    const y = Math.floor(i / map.w);
    const nearRoom = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(
      ([dx, dy]) => inBounds(map, x + dx, y + dy) && roomOf[idx(map, x + dx, y + dy)] >= 0,
    );
    if (!nearRoom) continue;
    const wallAt = (dx, dy) => inBounds(map, x + dx, y + dy) && map.walls[idx(map, x + dx, y + dy)] === WALL.WALL;
    if ((wallAt(1, 0) && wallAt(-1, 0)) || (wallAt(0, 1) && wallAt(0, -1))) {
      if (r() < 0.75) map.walls[i] = WALL.DOOR;
    }
  }
  // dress rooms
  rooms.forEach((room, n) => {
    const free = () => {
      for (let t = 0; t < 10; t++) {
        const x = ri(r, room.x, room.x + room.w - 1);
        const y = ri(r, room.y, room.y + room.h - 1);
        if (!map.props.some((p) => p.x === x && p.y === y)) return { x, y };
      }
      return null;
    };
    const theme = n === 0 ? 'entry' : n === rooms.length - 1 ? 'boss' : pick(r, ['store', 'crypt', 'barracks', 'empty', 'library']);
    const put = (type, at = free()) => at && map.props.push(prop(type, at.x, at.y, r));
    put('torch', { x: room.x, y: room.y });
    if (room.w > 5) put('torch', { x: room.x + room.w - 1, y: room.y });
    if (theme === 'entry') put('stairs', { x: room.x + 1, y: room.y + 1 });
    if (theme === 'boss') {
      put('altar', center(room));
      put('chest');
      put('pillar', { x: room.x + 1, y: room.y + room.h - 2 });
      put('pillar', { x: room.x + room.w - 2, y: room.y + room.h - 2 });
    }
    if (theme === 'store') for (let k = 0; k < 4; k++) put(pick(r, ['barrel', 'crate', 'crate']));
    if (theme === 'crypt') {
      put('statue');
      put('bones');
      put('bones');
    }
    if (theme === 'barracks') {
      put('bed');
      put('bed');
      put('table');
      put('chest');
    }
    if (theme === 'library') {
      for (let x = room.x + 1; x < room.x + room.w - 1; x += 2) put('bookshelf', { x, y: room.y });
      put('table');
    }
    if (r() < 0.4) put('rubble');
  });
  return map;
}

function cave(w, h, r) {
  const map = createMap(w, h);
  let solid = new Uint8Array(map.w * map.h).map((_, i) => {
    const x = i % map.w;
    const y = Math.floor(i / map.w);
    return x === 0 || y === 0 || x === map.w - 1 || y === map.h - 1 || r() < 0.45 ? 1 : 0;
  });
  for (let step = 0; step < 5; step++) {
    const next = new Uint8Array(solid.length);
    for (let y = 0; y < map.h; y++)
      for (let x = 0; x < map.w; x++) {
        let n = 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx;
            const ny = y + dy;
            n += !inBounds(map, nx, ny) || solid[idx(map, nx, ny)] ? 1 : 0;
          }
        next[idx(map, x, y)] = n > 4 || (n === 4 && solid[idx(map, x, y)]) ? 1 : 0;
        if (x === 0 || y === 0 || x === map.w - 1 || y === map.h - 1) next[idx(map, x, y)] = 1;
      }
    solid = next;
  }
  // keep only the largest open region so every part is reachable
  const region = new Int32Array(solid.length).fill(-1);
  let best = -1;
  let bestSize = 0;
  let id = 0;
  for (let i = 0; i < solid.length; i++) {
    if (solid[i] || region[i] >= 0) continue;
    const stack = [i];
    region[i] = id;
    let size = 0;
    while (stack.length) {
      const c = stack.pop();
      size++;
      const cx = c % map.w;
      const cy = Math.floor(c / map.w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(map, nx, ny)) continue;
        const ni = idx(map, nx, ny);
        if (!solid[ni] && region[ni] < 0) {
          region[ni] = id;
          stack.push(ni);
        }
      }
    }
    if (size > bestSize) {
      bestSize = size;
      best = id;
    }
    id++;
  }
  for (let i = 0; i < solid.length; i++) if (region[i] === best) map.floor[i] = 4;
  // a pool or two
  const open = [];
  for (let i = 0; i < solid.length; i++) if (map.floor[i]) open.push(i);
  for (let p = 0; p < 2 && open.length; p++) {
    const c = pick(r, open);
    const cx = c % map.w;
    const cy = Math.floor(c / map.w);
    const rad = ri(r, 1, 3);
    for (let dy = -rad; dy <= rad; dy++)
      for (let dx = -rad; dx <= rad; dx++) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!inBounds(map, nx, ny) || dx * dx + dy * dy > rad * rad + 1) continue;
        const ni = idx(map, nx, ny);
        if (map.floor[ni]) map.floor[ni] = dx * dx + dy * dy <= (rad - 1) * (rad - 1) ? 11 : 5;
      }
  }
  autoWall(map);
  const dry = open.filter((i) => map.floor[i] === 4);
  const count = Math.floor(dry.length / 25);
  for (let k = 0; k < count; k++) {
    const c = pick(r, dry);
    map.props.push(prop(pick(r, ['rock', 'rock', 'boulder', 'rubble', 'bones']), c % map.w, Math.floor(c / map.w), r));
  }
  if (dry.length) {
    const c = pick(r, dry);
    map.props.push(prop('campfire', c % map.w, Math.floor(c / map.w), null));
  }
  return map;
}

function forest(w, h, r) {
  const map = createMap(w, h, 3);
  // winding path left to right
  let py = Math.floor(map.h / 2);
  const path = new Set();
  for (let x = 0; x < map.w; x++) {
    if (r() < 0.35) py += r() < 0.5 ? -1 : 1;
    py = Math.max(2, Math.min(map.h - 3, py));
    for (let dy = 0; dy < 2; dy++) {
      map.floor[idx(map, x, py + dy)] = 4;
      path.add(idx(map, x, py + dy));
    }
  }
  // pond
  const pcx = ri(r, 4, map.w - 5);
  const pcy = r() < 0.5 ? ri(r, 3, Math.max(3, py - 4)) : ri(r, Math.min(map.h - 4, py + 5), map.h - 4);
  const prad = ri(r, 2, 3);
  for (let dy = -prad - 1; dy <= prad + 1; dy++)
    for (let dx = -prad - 1; dx <= prad + 1; dx++) {
      const nx = pcx + dx;
      const ny = pcy + dy;
      if (!inBounds(map, nx, ny) || path.has(idx(map, nx, ny))) continue;
      const d = dx * dx + dy * dy;
      if (d <= prad * prad) map.floor[idx(map, nx, ny)] = d <= (prad - 1) * (prad - 1) ? 11 : 5;
      else if (d <= (prad + 1) * (prad + 1)) map.floor[idx(map, nx, ny)] = 6;
    }
  // trees & scatter, denser at the edges
  const taken = new Set(path);
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const i = idx(map, x, y);
      if (map.floor[i] !== 3 || taken.has(i)) continue;
      const edge = Math.min(x, y, map.w - 1 - x, map.h - 1 - y);
      const density = edge < 2 ? 0.55 : edge < 4 ? 0.25 : 0.07;
      const roll = r();
      if (roll < density) {
        map.props.push(prop(r() < 0.5 ? 'tree' : 'pine', x, y, null, { scale: 1 + r() * 0.6 }));
        taken.add(i);
      } else if (roll < density + 0.03) {
        map.props.push(prop(pick(r, ['bush', 'bush', 'rock']), x, y, r));
        taken.add(i);
      }
    }
  return map;
}

function tavern(w, h, r) {
  const map = createMap(w, h, 8);
  const bw = Math.min(map.w - 4, Math.max(12, Math.floor(map.w * 0.7)));
  const bh = Math.min(map.h - 4, Math.max(9, Math.floor(map.h * 0.7)));
  const bx = Math.floor((map.w - bw) / 2);
  const by = Math.floor((map.h - bh) / 2);
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const i = idx(map, x, y);
      const inside = x >= bx && x < bx + bw && y >= by && y < by + bh;
      const border = inside && (x === bx || y === by || x === bx + bw - 1 || y === by + bh - 1);
      if (!inside && (x < 2 || y < 2 || x > map.w - 3 || y > map.h - 3) && r() < 0.8) map.floor[i] = 3;
      if (inside) map.floor[i] = 2;
      if (border) {
        map.floor[i] = 0;
        map.walls[i] = WALL.WALL;
      }
    }
  // front door + back door
  const doorX = bx + Math.floor(bw / 2);
  map.floor[idx(map, doorX, by + bh - 1)] = 2;
  map.walls[idx(map, doorX, by + bh - 1)] = WALL.DOOR;
  map.floor[idx(map, bx, by + 2)] = 2;
  map.walls[idx(map, bx, by + 2)] = WALL.DOOR;
  // bar along the top wall
  for (let x = bx + 2; x < bx + Math.min(bw - 2, 9); x++) map.props.push(prop('table', x, by + 2, null, { scale: 0.9 }));
  map.props.push(prop('barrel', bx + 1, by + 1, null));
  map.props.push(prop('barrel', bx + 2, by + 1, null));
  map.props.push(prop('bookshelf', bx + bw - 3, by + 1, null));
  // fireplace
  map.props.push(prop('campfire', bx + bw - 2, by + Math.floor(bh / 2), null));
  // tables with chairs
  for (let y = by + 5; y < by + bh - 2; y += 3)
    for (let x = bx + 2; x < bx + bw - 3; x += 4) {
      if (r() < 0.2) continue;
      map.props.push(prop('table', x + 1, y, null));
      map.props.push(prop('chair', x, y, null, { rot: 90 }));
      map.props.push(prop('chair', x + 2, y, null, { rot: 270 }));
    }
  map.props.push(prop('torch', bx + 1, by + bh - 2, null));
  map.props.push(prop('torch', bx + bw - 2, by + bh - 2, null));
  // outside scenery
  for (let k = 0; k < 6; k++) {
    const x = ri(r, 0, map.w - 1);
    const y = r() < 0.5 ? ri(r, 0, Math.max(0, by - 1)) : ri(r, Math.min(map.h - 1, by + bh), map.h - 1);
    if (map.floor[idx(map, x, y)] === 3) map.props.push(prop(pick(r, ['tree', 'bush', 'barrel']), x, y, r));
  }
  return map;
}
