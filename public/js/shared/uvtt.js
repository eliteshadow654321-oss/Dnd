// Universal VTT import (.dd2vtt / .uvtt / .df2vtt): the format Dungeondraft, Dungeon Alchemist,
// Arkenforge and others export. It carries the map picture plus walls, doors and lights in grid units.
// Emberhold walls fill whole squares, so thin walls are turned into wall squares on the outside of rooms.
import { createMap, MAX_SIZE, WALL } from './map.js';

const EPS = 1e-6;

/**
 * @param {object} data  the parsed file
 * @returns {{ map: object, image: string|null, ppg: number, dark: boolean, warnings: string[] }}
 *   map has no bg yet (upload the image, then set it); image is base64 PNG/WebP data without a prefix.
 */
export function parseUVTT(data) {
  if (!data || typeof data !== 'object' || !data.resolution) throw new Error("That isn't a Universal VTT map file.");
  const res = data.resolution;
  const ox = Number(res.map_origin?.x) || 0;
  const oy = Number(res.map_origin?.y) || 0;
  const W = Number(res.map_size?.x);
  const H = Number(res.map_size?.y);
  if (!(W > 0 && H > 0)) throw new Error('The map file has no size.');
  const warnings = [];
  if (W > MAX_SIZE || H > MAX_SIZE) throw new Error(`This map is ${Math.ceil(W)}×${Math.ceil(H)} squares. Emberhold maps can be up to ${MAX_SIZE}×${MAX_SIZE}.`);
  const w = Math.max(1, Math.ceil(W - EPS));
  const h = Math.max(1, Math.ceil(H - EPS));
  const map = createMap(w, h, 0);
  if (map.w !== w || map.h !== h) warnings.push('The map was smaller than Emberhold allows, so it got a little extra space.');
  const inB = (x, y) => x >= 0 && y >= 0 && x < map.w && y < map.h;
  const at = (x, y) => y * map.w + x;

  const pt = (p) => ({ x: Number(p?.x) - ox, y: Number(p?.y) - oy });
  const lines = (Array.isArray(data.line_of_sight) ? data.line_of_sight : []).filter(Array.isArray).map((l) => l.map(pt));
  const portals = (Array.isArray(data.portals) ? data.portals : []).map((p) => ({
    a: pt(p.bounds?.[0] ?? p.position),
    b: pt(p.bounds?.[1] ?? p.position),
    mid: pt(p.position),
    closed: p.closed !== false,
  }));

  // edges between two squares that a wall runs along: key "x,y,v" = the left side of square x,y (v) or its top (h)
  const edges = new Map();
  const solid = new Set();
  const addEdge = (x, y, dir, kind) => {
    const key = `${x},${y},${dir}`;
    if (!edges.has(key) || kind === 'door') edges.set(key, { x, y, dir, kind });
  };
  const trace = (a, b, kind) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len < EPS) return;
    if (Math.abs(dx) < 0.05 && Math.abs(a.x - Math.round(a.x)) < 0.2) {
      // runs down a vertical grid line
      const gx = Math.round((a.x + b.x) / 2);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);
      for (let y = Math.floor(y0); y < Math.ceil(y1); y++) if (Math.min(y1, y + 1) - Math.max(y0, y) >= 0.2) addEdge(gx, y, 'v', kind);
    } else if (Math.abs(dy) < 0.05 && Math.abs(a.y - Math.round(a.y)) < 0.2) {
      const gy = Math.round((a.y + b.y) / 2);
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      for (let x = Math.floor(x0); x < Math.ceil(x1); x++) if (Math.min(x1, x + 1) - Math.max(x0, x) >= 0.2) addEdge(x, gy, 'h', kind);
    } else {
      // diagonal or off the grid: the squares it passes through become wall
      const steps = Math.ceil(len * 4);
      for (let k = 0; k <= steps; k++) {
        const x = Math.floor(a.x + (dx * k) / steps);
        const y = Math.floor(a.y + (dy * k) / steps);
        if (inB(x, y)) solid.add(at(x, y));
      }
    }
  };
  for (const l of lines) for (let k = 0; k + 1 < l.length; k++) trace(l[k], l[k + 1], 'wall');
  for (const p of portals) trace(p.a, p.b, 'door');

  // the two squares either side of an edge
  const sides = (e) => (e.dir === 'v' ? [[e.x - 1, e.y], [e.x, e.y]] : [[e.x, e.y - 1], [e.x, e.y]]);
  const blocked = new Set([...edges.values()].map((e) => sides(e).map(([x, y]) => `${x},${y}`).sort().join('|')));
  const crosses = (x1, y1, x2, y2) => blocked.has([`${x1},${y1}`, `${x2},${y2}`].sort().join('|'));

  // find the open ground outside every room: flood in from the map's border
  const outside = new Uint8Array(map.w * map.h);
  const stack = [];
  for (let x = 0; x < map.w; x++) stack.push([x, 0, x, -1], [x, map.h - 1, x, map.h]);
  for (let y = 0; y < map.h; y++) stack.push([0, y, -1, y], [map.w - 1, y, map.w, y]);
  while (stack.length) {
    const [x, y, fx, fy] = stack.pop();
    if (!inB(x, y) || outside[at(x, y)] || solid.has(at(x, y)) || crosses(fx, fy, x, y)) continue;
    outside[at(x, y)] = 1;
    stack.push([x + 1, y, x, y], [x - 1, y, x, y], [x, y + 1, x, y], [x, y - 1, x, y]);
  }

  // put each wall on the outside of the room it bounds; between two rooms, on the left/top
  const pick = (e) => {
    const [a, b] = sides(e).filter(([x, y]) => inB(x, y)).map(([x, y]) => ({ x, y, out: !!outside[at(x, y)] }));
    if (!b) return a;
    if (a.out !== b.out) return a.out ? a : b;
    return a;
  };
  for (const i of solid) map.walls[i] = WALL.WALL;
  for (const e of edges.values()) {
    if (e.kind !== 'wall') continue;
    const c = pick(e);
    if (c) map.walls[at(c.x, c.y)] = WALL.WALL;
  }
  let doors = 0;
  for (const p of portals) {
    const mx = p.mid.x;
    const my = p.mid.y;
    const vertical = Math.abs(p.b.x - p.a.x) < Math.abs(p.b.y - p.a.y);
    const e = vertical ? { x: Math.round(mx), y: Math.floor(my + EPS), dir: 'v' } : { x: Math.floor(mx + EPS), y: Math.round(my), dir: 'h' };
    const c = pick(e);
    if (!c) continue;
    map.walls[at(c.x, c.y)] = p.closed ? WALL.DOOR : WALL.DOOR_OPEN;
    doors++;
  }

  map.lights = (Array.isArray(data.lights) ? data.lights : []).slice(0, 100).map((l) => {
    const p = pt(l.position);
    const hex = String(l.color || '').replace(/^#/, '');
    const rgb = hex.length === 8 ? hex.slice(2) : hex.length === 6 ? hex : 'ffd27a';
    return { x: Math.floor(p.x), y: Math.floor(p.y), r: Math.max(1, Math.min(20, Math.round(Number(l.range) || 4))), color: /^[0-9a-f]{6}$/i.test(rgb) ? `#${rgb.toLowerCase()}` : '#ffd27a' };
  }).filter((l) => inB(l.x, l.y));
  map.wallsHidden = true;

  const amb = String(data.environment?.ambient_light || 'ffffffff').replace(/^#/, '');
  const ah = amb.length === 8 ? amb.slice(2) : amb;
  const bright = /^[0-9a-f]{6}$/i.test(ah) ? (parseInt(ah.slice(0, 2), 16) + parseInt(ah.slice(2, 4), 16) + parseInt(ah.slice(4, 6), 16)) / 765 : 1;
  const dark = !data.environment?.baked_lighting && bright < 0.5;

  if (!lines.length) warnings.push('The file had no walls, so only the picture came across.');
  return {
    map,
    image: typeof data.image === 'string' && data.image.length > 100 ? data.image.replace(/^data:[^,]+,/, '') : null,
    ppg: Number(res.pixels_per_grid) || 0,
    dark,
    stats: { walls: map.walls.filter((v) => v === WALL.WALL).length, doors, lights: map.lights.length },
    warnings,
  };
}

/** For a plain picture: guess how many pixels make one square, from sizes map makers commonly use. */
export function guessGrid(width, height) {
  const common = [70, 100, 140, 128, 256, 200, 150, 72, 50, 64, 300, 120, 96, 75, 80, 60, 112, 144, 160];
  let best = null;
  for (const ppg of common) {
    const cw = width / ppg;
    const ch = height / ppg;
    if (cw < 8 || ch < 8 || cw > MAX_SIZE || ch > MAX_SIZE) continue;
    const off = Math.abs(cw - Math.round(cw)) + Math.abs(ch - Math.round(ch));
    const score = off + Math.abs(Math.max(cw, ch) - 30) / 200;
    if (!best || score < best.score) best = { ppg, score };
  }
  const ppg = best?.ppg || Math.max(width, height) / 30;
  return { ppg, w: Math.max(8, Math.min(MAX_SIZE, Math.round(width / ppg))), h: Math.max(8, Math.min(MAX_SIZE, Math.round(height / ppg))) };
}
