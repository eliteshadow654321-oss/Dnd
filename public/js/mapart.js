// The painted map. The ground, walls and doors are painted once into an offscreen
// picture and redrawn only when the map changes, which leaves room for richer art:
// seamless flagstones and planks that run across squares, walls with a visible face,
// soft shadows, scattered details, and a cross-hatched rock border around dungeons.
import { WALL, WALL_KIND, wallKind } from './shared/map.js';
import { cellHash as hash } from './textures.js';

const TAU = Math.PI * 2;
const T = { void: 0, stone: 1, wood: 2, grass: 3, dirt: 4, water: 5, sand: 6, lava: 7, cobble: 8, snow: 9, marble: 10, deep: 11, paper: 12 };

// smooth value noise in world (square) units
function lattice(ix, iy, s) {
  return hash(ix, iy, s);
}
export function noise(x, y, s = 0) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = lattice(ix, iy, s);
  const b = lattice(ix + 1, iy, s);
  const c = lattice(ix, iy + 1, s);
  const d = lattice(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x, y, s) => noise(x, y, s) * 0.6 + noise(x * 2.1, y * 2.1, s + 7) * 0.3 + noise(x * 4.3, y * 4.3, s + 13) * 0.1;

const BASE = {
  [T.stone]: [92, 94, 100], [T.wood]: [120, 82, 50], [T.grass]: [76, 118, 56], [T.dirt]: [121, 96, 70], [T.water]: [44, 104, 136],
  [T.sand]: [201, 176, 122], [T.lava]: [70, 26, 14], [T.cobble]: [104, 100, 94], [T.snow]: [223, 230, 236], [T.marble]: [214, 209, 200], [T.deep]: [26, 68, 96], [T.paper]: [226, 214, 186],
};
const rgb = (c, k = 1, a = 1) => `rgba(${Math.round(c[0] * k)},${Math.round(c[1] * k)},${Math.round(c[2] * k)},${a})`;

const isWall = (map, x, y) => x < 0 || y < 0 || x >= map.w || y >= map.h ? false : map.walls[y * map.w + x] === WALL.WALL;
const floorAt = (map, x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h ? -1 : map.floor[y * map.w + x]);
const openAt = (map, x, y, hasBg) => x >= 0 && y >= 0 && x < map.w && y < map.h && map.walls[y * map.w + x] !== WALL.WALL && (map.floor[y * map.w + x] !== 0 || hasBg);

/** Paint the whole static map. Returns { canvas, water: Path2D, lava: Path2D } in square units. */
export function paintGround(map, hasBg, ppc) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(map.w * ppc);
  canvas.height = Math.ceil(map.h * ppc);
  const ctx = canvas.getContext('2d');
  ctx.scale(ppc, ppc);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const px = 1 / ppc; // one screen pixel at this scale

  // group floor squares by terrain
  const groups = new Map();
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const i = y * map.w + x;
      const f = map.floor[i];
      if (map.walls[i] === WALL.WALL || (f === 0 && hasBg)) continue;
      if (!groups.has(f)) groups.set(f, { cells: [], x0: x, y0: y, x1: x, y1: y });
      const g = groups.get(f);
      g.cells.push([x, y]);
      g.x0 = Math.min(g.x0, x);
      g.y0 = Math.min(g.y0, y);
      g.x1 = Math.max(g.x1, x);
      g.y1 = Math.max(g.y1, y);
    }
  // doors sit on a floor too
  const water = new Path2D();
  const lava = new Path2D();
  const open = new Path2D();
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) if (openAt(map, x, y, hasBg) || map.walls[y * map.w + x] === WALL.DOOR || map.walls[y * map.w + x] === WALL.DOOR_OPEN) open.rect(x, y, 1, 1);

  if (!hasBg) paintVoid(ctx, map, px);

  for (const [f, g] of groups) {
    if (f === 0) continue;
    const clip = new Path2D();
    for (const [x, y] of g.cells) clip.rect(x - 0.01, y - 0.01, 1.02, 1.02);
    if (f === T.water || f === T.deep) {
      // keep the shimmer off the shore: pull back from sides that touch land
      const wet = (x, y) => { const n = floorAt(map, x, y); return n === T.water || n === T.deep || isWall(map, x, y); };
      for (const [x, y] of g.cells) {
        const l = wet(x - 1, y) ? 0 : 0.42;
        const r = wet(x + 1, y) ? 0 : 0.42;
        const t = wet(x, y - 1) ? 0 : 0.42;
        const b = wet(x, y + 1) ? 0 : 0.42;
        water.rect(x + l, y + t, 1 - l - r, 1 - t - b);
      }
    }
    if (f === T.lava) for (const [x, y] of g.cells) lava.rect(x, y, 1, 1);
    ctx.save();
    ctx.clip(clip);
    const box = { x0: g.x0, y0: g.y0, x1: g.x1 + 1, y1: g.y1 + 1 };
    (PAINT[f] || PAINT[T.stone])(ctx, box, px, map);
    ctx.restore();
  }

  paintEdges(ctx, map, hasBg);
  paintDetails(ctx, map, hasBg, px);
  const hidden = hasBg && map.wallsHidden; // an imported picture already shows its walls
  if (!hidden) {
    paintShadows(ctx, map, hasBg);
    paintWalls(ctx, map, hasBg, px);
  }
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const w = map.walls[y * map.w + x];
      if (w === WALL.DOOR || w === WALL.DOOR_OPEN) (hidden ? doorMarker : paintDoor)(ctx, map, x, y, w === WALL.DOOR_OPEN);
    }
  return { canvas, water, lava, open };
}

// ------------------------------------------------------------------ ground patterns
function blotches(ctx, box, base, seed, spread = 0.12, scale = 0.35) {
  // large, soft colour variation so no two squares look alike
  ctx.fillStyle = rgb(base);
  ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
  const step = 0.5;
  for (let y = box.y0; y < box.y1; y += step)
    for (let x = box.x0; x < box.x1; x += step) {
      const n = fbm(x * scale, y * scale, seed) - 0.5;
      ctx.fillStyle = n > 0 ? `rgba(255,255,255,${n * spread})` : `rgba(0,0,0,${-n * spread * 1.6})`;
      ctx.fillRect(x, y, step + 0.01, step + 0.01);
    }
}

function soften(ctx, box, alpha = 0.18) {
  // tiny grain on top
  for (let y = box.y0; y < box.y1; y += 0.125)
    for (let x = box.x0; x < box.x1; x += 0.125) {
      const h = hash(Math.round(x * 8), Math.round(y * 8), 91);
      if (h < 0.15) {
        ctx.fillStyle = `rgba(0,0,0,${alpha * (0.5 + h * 3)})`;
        ctx.fillRect(x, y, 0.06, 0.06);
      } else if (h > 0.9) {
        ctx.fillStyle = `rgba(255,255,255,${alpha * 0.6})`;
        ctx.fillRect(x, y, 0.05, 0.05);
      }
    }
}

const PAINT = {
  [T.paper](ctx, box) {
    blotches(ctx, box, BASE[T.paper], 21, 0.07, 0.16);
    soften(ctx, box, 0.05);
  },
  [T.stone](ctx, box, px) {
    ctx.fillStyle = '#2a2b30';
    ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    // flagstones of uneven size, laid in courses that run across squares
    let yy = 0;
    for (let row = 0; yy < box.y1; row++) {
      const rh = 0.42 + hash(row, 7, 77) * 0.42;
      const y = yy;
      yy += rh;
      if (yy < box.y0) continue;
      let x = box.x0 - hash(row, 3, 5) * 1.2;
      let k = 0;
      while (x < box.x1) {
        const w = 0.6 + hash(row, k, 11) * 1.0;
        const shade = 0.82 + hash(row, k, 17) * 0.3 + (fbm(x * 0.2, y * 0.2, 3) - 0.5) * 0.35;
        const g = 0.035;
        const sx = x + g;
        const sy = y + g;
        const sw = w - g * 2;
        const sh = rh - g * 2;
        ctx.fillStyle = rgb(BASE[T.stone], shade);
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, sh, 0.05);
        ctx.fill();
        // bevel: light top-left, dark bottom-right
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fillRect(sx + 0.02, sy + 0.01, sw - 0.04, 0.035);
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.fillRect(sx + 0.02, sy + sh - 0.04, sw - 0.04, 0.035);
        // wear and stains
        if (hash(row, k, 23) < 0.25) {
          ctx.fillStyle = `rgba(0,0,0,${0.06 + hash(row, k, 29) * 0.08})`;
          ctx.beginPath();
          ctx.ellipse(sx + sw * hash(row, k, 31), sy + sh * 0.5, sw * 0.3, sh * 0.35, 0, 0, TAU);
          ctx.fill();
        }
        x += w;
        k++;
      }
    }
    soften(ctx, box, 0.14);
  },
  [T.marble](ctx, box, px) {
    blotches(ctx, box, BASE[T.marble], 5, 0.08, 0.2);
    // big polished tiles with veins that flow across them
    ctx.strokeStyle = 'rgba(120,110,100,0.22)';
    for (let k = 0; k < (box.x1 - box.x0) * 0.8; k++) {
      ctx.lineWidth = 0.015 + hash(k, 1, 3) * 0.02;
      ctx.beginPath();
      let x = box.x0 + hash(k, 2, 7) * (box.x1 - box.x0);
      let y = box.y0;
      ctx.moveTo(x, y);
      while (y < box.y1) {
        y += 0.4;
        x += (noise(x * 0.7, y * 0.7, k) - 0.5) * 0.6;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(80,72,64,0.35)';
    ctx.lineWidth = 0.03;
    for (let y = box.y0; y <= box.y1; y++) {
      ctx.beginPath();
      ctx.moveTo(box.x0, y);
      ctx.lineTo(box.x1, y);
      ctx.stroke();
    }
    for (let x = box.x0; x <= box.x1; x++) {
      ctx.beginPath();
      ctx.moveTo(x, box.y0);
      ctx.lineTo(x, box.y1);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let y = box.y0; y < box.y1; y++) for (let x = box.x0; x < box.x1; x++) if ((x + y) % 2 === 0) ctx.fillRect(x, y, 1, 1);
  },
  [T.wood](ctx, box) {
    const ph = 0.25; // plank width: four per square
    for (let row = Math.floor(box.y0 / ph); row < box.y1 / ph; row++) {
      const y = row * ph;
      let x = box.x0 - hash(row, 1, 3) * 2;
      let k = 0;
      while (x < box.x1) {
        const len = 1.4 + hash(row, k, 5) * 2.4;
        const tone = 0.82 + hash(row, k, 7) * 0.32;
        const g = ctx.createLinearGradient(0, y, 0, y + ph);
        g.addColorStop(0, rgb(BASE[T.wood], tone * 1.08));
        g.addColorStop(1, rgb(BASE[T.wood], tone * 0.9));
        ctx.fillStyle = g;
        ctx.fillRect(x, y, len, ph);
        // grain
        ctx.strokeStyle = `rgba(50,28,12,${0.18 + hash(row, k, 9) * 0.12})`;
        ctx.lineWidth = 0.008;
        for (let gi = 0; gi < 3; gi++) {
          const gy = y + 0.04 + gi * 0.07 + hash(row, k * 3 + gi, 11) * 0.03;
          ctx.beginPath();
          ctx.moveTo(x, gy);
          ctx.bezierCurveTo(x + len * 0.3, gy + 0.02, x + len * 0.6, gy - 0.02, x + len, gy);
          ctx.stroke();
        }
        if (hash(row, k, 13) < 0.35) {
          ctx.fillStyle = 'rgba(60,32,14,0.45)';
          ctx.beginPath();
          ctx.ellipse(x + len * hash(row, k, 15), y + ph / 2, 0.05, 0.025, 0, 0, TAU);
          ctx.fill();
        }
        // seams and nails
        ctx.fillStyle = 'rgba(25,14,6,0.75)';
        ctx.fillRect(x, y, 0.018, ph);
        ctx.fillStyle = 'rgba(30,20,12,0.6)';
        ctx.fillRect(x + 0.05, y + 0.05, 0.025, 0.025);
        ctx.fillRect(x + 0.05, y + ph - 0.075, 0.025, 0.025);
        x += len;
        k++;
      }
      ctx.fillStyle = 'rgba(20,10,4,0.7)';
      ctx.fillRect(box.x0, y + ph - 0.016, box.x1 - box.x0, 0.016);
    }
  },
  [T.cobble](ctx, box) {
    ctx.fillStyle = '#34312d';
    ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    const s = 0.3;
    for (let gy = Math.floor(box.y0 / s) - 1; gy < box.y1 / s + 1; gy++)
      for (let gx = Math.floor(box.x0 / s) - 1; gx < box.x1 / s + 1; gx++) {
        const cx = (gx + 0.5 + (gy % 2) * 0.5) * s + (hash(gx, gy, 1) - 0.5) * 0.08;
        const cy = (gy + 0.5) * s + (hash(gx, gy, 2) - 0.5) * 0.08;
        const r = s * (0.4 + hash(gx, gy, 3) * 0.1);
        const tone = 0.75 + hash(gx, gy, 4) * 0.4 + (fbm(cx * 0.3, cy * 0.3, 9) - 0.5) * 0.3;
        const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.1, cx, cy, r);
        grad.addColorStop(0, rgb(BASE[T.cobble], tone * 1.15));
        grad.addColorStop(1, rgb(BASE[T.cobble], tone * 0.75));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * (0.8 + hash(gx, gy, 5) * 0.2), hash(gx, gy, 6) * 3, 0, TAU);
        ctx.fill();
      }
  },
  [T.grass](ctx, box) {
    blotches(ctx, box, BASE[T.grass], 21, 0.16, 0.25);
    // tufts of blades
    for (let y = box.y0; y < box.y1; y += 0.2)
      for (let x = box.x0; x < box.x1; x += 0.2) {
        const h = hash(Math.round(x * 5), Math.round(y * 5), 33);
        if (h > 0.55) continue;
        const bx = x + hash(Math.round(x * 5), Math.round(y * 5), 34) * 0.2;
        const by = y + hash(Math.round(x * 5), Math.round(y * 5), 35) * 0.2;
        ctx.strokeStyle = h < 0.25 ? 'rgba(130,185,90,0.55)' : 'rgba(40,75,28,0.45)';
        ctx.lineWidth = 0.018;
        ctx.beginPath();
        for (let b = -1; b <= 1; b++) {
          ctx.moveTo(bx, by);
          ctx.lineTo(bx + b * 0.04, by - 0.08 - h * 0.08);
        }
        ctx.stroke();
      }
  },
  [T.dirt](ctx, box) {
    blotches(ctx, box, BASE[T.dirt], 41, 0.18, 0.3);
    for (let y = box.y0; y < box.y1; y += 0.25)
      for (let x = box.x0; x < box.x1; x += 0.25) {
        const h = hash(Math.round(x * 4), Math.round(y * 4), 43);
        if (h > 0.3) continue;
        ctx.fillStyle = h < 0.12 ? 'rgba(170,150,120,0.55)' : 'rgba(60,45,30,0.4)';
        ctx.beginPath();
        ctx.ellipse(x + h * 0.6, y + 0.12, 0.025 + h * 0.08, 0.02 + h * 0.06, h * 9, 0, TAU);
        ctx.fill();
      }
    soften(ctx, box, 0.2);
  },
  [T.sand](ctx, box) {
    blotches(ctx, box, BASE[T.sand], 51, 0.12, 0.25);
    ctx.strokeStyle = 'rgba(150,120,70,0.22)';
    ctx.lineWidth = 0.02;
    for (let y = box.y0; y < box.y1; y += 0.33) {
      ctx.beginPath();
      for (let x = box.x0; x <= box.x1; x += 0.2) ctx.lineTo(x, y + Math.sin(x * 2.2 + y * 3) * 0.06 + (noise(x, y, 4) - 0.5) * 0.1);
      ctx.stroke();
    }
    soften(ctx, box, 0.12);
  },
  [T.snow](ctx, box) {
    blotches(ctx, box, BASE[T.snow], 61, 0.1, 0.25);
    for (let y = box.y0; y < box.y1; y += 0.5)
      for (let x = box.x0; x < box.x1; x += 0.5) {
        const n = fbm(x * 0.4, y * 0.4, 62);
        if (n < 0.45) {
          ctx.fillStyle = 'rgba(150,175,205,0.18)';
          ctx.beginPath();
          ctx.ellipse(x + 0.25, y + 0.25, 0.4, 0.22, n * 4, 0, TAU);
          ctx.fill();
        }
      }
    soften(ctx, box, 0.08);
  },
  [T.water](ctx, box) {
    blotches(ctx, box, BASE[T.water], 71, 0.14, 0.35);
  },
  [T.deep](ctx, box) {
    blotches(ctx, box, BASE[T.deep], 81, 0.12, 0.25);
  },
  [T.lava](ctx, box) {
    ctx.fillStyle = '#ff7a1e';
    ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
    // dark cooling crust plates with glowing seams between them
    for (let y = box.y0 - 0.5; y < box.y1; y += 0.45)
      for (let x = box.x0 - 0.5; x < box.x1; x += 0.45) {
        const h = hash(Math.round(x * 3), Math.round(y * 3), 91);
        ctx.fillStyle = h < 0.5 ? 'rgba(48,18,10,0.92)' : 'rgba(78,26,12,0.85)';
        ctx.beginPath();
        ctx.ellipse(x + 0.22 + h * 0.1, y + 0.22, 0.2 + h * 0.08, 0.16 + h * 0.06, h * 6, 0, TAU);
        ctx.fill();
      }
  },
};

// ------------------------------------------------------------------ dark rock border around dungeons
function paintVoid(ctx, map, px) {
  // distance (in squares) from the nearest wall or floor, up to 3
  const near = new Uint8Array(map.w * map.h).fill(9);
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const i = y * map.w + x;
      if (map.floor[i] !== 0 || map.walls[i] !== WALL.NONE) {
        near[i] = 0;
        continue;
      }
      for (let r = 1; r <= 3 && near[i] === 9; r++)
        for (let dy = -r; dy <= r && near[i] === 9; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= map.w || ny >= map.h) continue;
            const j = ny * map.w + nx;
            if (map.floor[j] !== 0 || map.walls[j] !== WALL.NONE) {
              near[i] = r;
              break;
            }
          }
    }
  ctx.fillStyle = '#0c0d11';
  ctx.fillRect(0, 0, map.w, map.h);
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const d = near[y * map.w + x];
      if (d === 0 || d > 2) continue;
      // classic map-maker hatching: short strokes in little clusters
      const a = d === 1 ? 0.6 : 0.28;
      for (let c = 0; c < 3; c++) {
        const cx = x + hash(x, y, 200 + c);
        const cy = y + hash(x, y, 210 + c);
        const ang = hash(x, y, 220 + c) * Math.PI;
        ctx.strokeStyle = `rgba(60,62,72,${a})`;
        ctx.lineWidth = 0.025;
        ctx.beginPath();
        for (let k = -1; k <= 1; k++) {
          const ox = Math.cos(ang + Math.PI / 2) * k * 0.07;
          const oy = Math.sin(ang + Math.PI / 2) * k * 0.07;
          ctx.moveTo(cx + ox - Math.cos(ang) * 0.12, cy + oy - Math.sin(ang) * 0.12);
          ctx.lineTo(cx + ox + Math.cos(ang) * 0.12, cy + oy + Math.sin(ang) * 0.12);
        }
        ctx.stroke();
      }
    }
}

// ------------------------------------------------------------------ soft, uneven borders between outdoor ground types
const BLEND = { [T.deep]: 0, [T.water]: 1, [T.lava]: 1, [T.sand]: 2, [T.dirt]: 3, [T.grass]: 5, [T.snow]: 6 };
function paintEdges(ctx, map, hasBg) {
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const i = y * map.w + x;
      const pc = BLEND[map.floor[i]];
      if (pc === undefined || map.walls[i] === WALL.WALL) continue;
      for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) {
        const nf = floorAt(map, x + dx, y + dy);
        const pn = BLEND[nf];
        if (pn === undefined || pn <= pc || isWall(map, x + dx, y + dy)) continue;
        // ragged tongues of the neighbouring ground spill over the edge
        ctx.fillStyle = rgb(BASE[nf], 1, 0.95);
        ctx.beginPath();
        const steps = 6;
        const rag = [];
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const depth = 0.08 + noise((x + (dx ? 0 : t)) * 3, (y + (dy ? 0 : t)) * 3, 300 + nf) * 0.32;
          let px;
          let py;
          if (dx) {
            px = dx < 0 ? x + depth : x + 1 - depth;
            py = y + t;
          } else {
            px = x + t;
            py = dy < 0 ? y + depth : y + 1 - depth;
          }
          if (k === 0) ctx.moveTo(dx ? (dx < 0 ? x - 0.03 : x + 1.03) : x, dy ? (dy < 0 ? y - 0.03 : y + 1.03) : y);
          ctx.lineTo(px, py);
          rag.push([px, py]);
        }
        ctx.lineTo(dx ? (dx < 0 ? x - 0.03 : x + 1.03) : x + 1, dy ? (dy < 0 ? y - 0.03 : y + 1.03) : y + 1);
        ctx.closePath();
        ctx.fill();
        // a little foam where land meets water
        if ((map.floor[i] === T.water || map.floor[i] === T.deep) && (nf === T.sand || nf === T.grass || nf === T.dirt)) {
          ctx.strokeStyle = 'rgba(220,240,250,0.35)';
          ctx.lineWidth = 0.03;
          ctx.beginPath();
          rag.forEach(([px, py], k) => (k ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
          ctx.stroke();
        }
      }
    }
}

// ------------------------------------------------------------------ scattered details
function paintDetails(ctx, map, hasBg, px) {
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      const i = y * map.w + x;
      if (map.walls[i] === WALL.WALL) continue;
      const f = map.floor[i];
      const h = hash(x, y, 400);
      const ox = x + 0.2 + hash(x, y, 401) * 0.6;
      const oy = y + 0.2 + hash(x, y, 402) * 0.6;
      if (f === T.stone || f === T.marble) {
        if (h < 0.08) crack(ctx, ox, oy, hash(x, y, 403));
        else if (h < 0.12 && f === T.stone) blob(ctx, ox, oy, 0.22, 'rgba(70,110,55,0.22)', x, y); // moss
        else if (h < 0.15 && f === T.stone) puddle(ctx, ox, oy, x, y);
      } else if (f === T.grass) {
        if (h < 0.06) flowers(ctx, ox, oy, x, y);
        else if (h < 0.1) pebbles(ctx, ox, oy, x, y, 'rgba(140,140,135,0.8)');
        else if (h < 0.16) blob(ctx, ox, oy, 0.3, 'rgba(30,60,20,0.18)', x, y);
      } else if (f === T.dirt || f === T.sand) {
        if (h < 0.1) pebbles(ctx, ox, oy, x, y, f === T.sand ? 'rgba(235,225,200,0.8)' : 'rgba(150,135,115,0.85)');
        else if (h < 0.13 && f === T.dirt) blob(ctx, ox, oy, 0.25, 'rgba(70,100,45,0.25)', x, y);
      } else if (f === T.wood) {
        if (h < 0.05) blob(ctx, ox, oy, 0.2, 'rgba(40,20,8,0.2)', x, y); // old ale stain
      } else if (f === T.water) {
        if (h < 0.04) lily(ctx, ox, oy, x, y);
      }
    }
}

function crack(ctx, x, y, r) {
  ctx.strokeStyle = 'rgba(20,20,24,0.55)';
  ctx.lineWidth = 0.018;
  ctx.beginPath();
  ctx.moveTo(x, y);
  let a = r * TAU;
  let cx = x;
  let cy = y;
  for (let k = 0; k < 4; k++) {
    a += (hash(Math.round(x * 50), k, 9) - 0.5) * 1.6;
    cx += Math.cos(a) * 0.1;
    cy += Math.sin(a) * 0.1;
    ctx.lineTo(cx, cy);
  }
  ctx.stroke();
}
function blob(ctx, x, y, r, fill, sx, sy) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const rr = r * (0.6 + hash(sx, sy, 500 + k) * 0.5);
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8);
  }
  ctx.closePath();
  ctx.fill();
}
function puddle(ctx, x, y, sx, sy) {
  blob(ctx, x, y, 0.2, 'rgba(40,55,70,0.55)', sx, sy);
  ctx.fillStyle = 'rgba(180,200,220,0.18)';
  ctx.beginPath();
  ctx.ellipse(x - 0.05, y - 0.04, 0.07, 0.03, -0.4, 0, TAU);
  ctx.fill();
}
function flowers(ctx, x, y, sx, sy) {
  const colors = ['#f2e27a', '#f4f4f4', '#d98ad6', '#e86d6d'];
  const c = colors[Math.floor(hash(sx, sy, 600) * colors.length)];
  for (let k = 0; k < 5; k++) {
    const fx = x + (hash(sx, sy, 610 + k) - 0.5) * 0.35;
    const fy = y + (hash(sx, sy, 620 + k) - 0.5) * 0.35;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(fx, fy, 0.03, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,220,120,0.9)';
    ctx.fillRect(fx - 0.008, fy - 0.008, 0.016, 0.016);
  }
}
function pebbles(ctx, x, y, sx, sy, fill) {
  for (let k = 0; k < 4; k++) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    const px = x + (hash(sx, sy, 700 + k) - 0.5) * 0.4;
    const py = y + (hash(sx, sy, 710 + k) - 0.5) * 0.4;
    const r = 0.025 + hash(sx, sy, 720 + k) * 0.035;
    ctx.beginPath();
    ctx.ellipse(px + 0.01, py + 0.015, r, r * 0.8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.ellipse(px, py, r, r * 0.8, 0, 0, TAU);
    ctx.fill();
  }
}
function lily(ctx, x, y, sx, sy) {
  ctx.fillStyle = 'rgba(70,130,60,0.9)';
  ctx.beginPath();
  const a = hash(sx, sy, 800) * TAU;
  ctx.arc(x, y, 0.12, a, a + TAU * 0.88);
  ctx.lineTo(x, y);
  ctx.fill();
  if (hash(sx, sy, 801) < 0.5) {
    ctx.fillStyle = '#f2c6d8';
    ctx.beginPath();
    ctx.arc(x + 0.03, y - 0.02, 0.035, 0, TAU);
    ctx.fill();
  }
}

// ------------------------------------------------------------------ shadows that walls cast on the floor
function paintShadows(ctx, map, hasBg) {
  const shade = (x0, y0, x1, y1, len, alpha) => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
  };
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      if (!openAt(map, x, y, hasBg)) continue;
      // light comes from the top-left: walls above and to the left throw longer shadows
      if (isWall(map, x, y - 1)) {
        shade(0, y, 0, y + 0.55, 0.55, 0.55);
        ctx.fillRect(x, y, 1, 0.55);
      }
      if (isWall(map, x - 1, y)) {
        shade(x, 0, x + 0.45, 0, 0.45, 0.45);
        ctx.fillRect(x, y, 0.45, 1);
      }
      if (isWall(map, x + 1, y)) {
        shade(x + 1, 0, x + 0.8, 0, 0.2, 0.3);
        ctx.fillRect(x + 0.8, y, 0.2, 1);
      }
      if (isWall(map, x, y + 1)) {
        shade(0, y + 1, 0, y + 0.8, 0.2, 0.3);
        ctx.fillRect(x, y + 0.8, 1, 0.2);
      }
    }
}

// ------------------------------------------------------------------ walls
// Brick has a visible front face, wood is upright planks, rock has ragged edges.
function paintWalls(ctx, map, hasBg, px) {
  const rocks = [];
  for (let y = 0; y < map.h; y++)
    for (let x = 0; x < map.w; x++) {
      if (!isWall(map, x, y)) continue;
      const kind = wallKind(map, x, y);
      if (kind === WALL_KIND.ROCK) rocks.push([x, y]);
      else masonry(ctx, map, x, y, hasBg, kind === WALL_KIND.WOOD);
    }
  if (rocks.length) rockWalls(ctx, map, rocks, hasBg);
}

function masonry(ctx, map, x, y, hasBg, wood) {
  const FACE = 0.42;
  const below = (map.walls[(y + 1) * map.w + x] ?? WALL.WALL);
  const openBelow = y + 1 < map.h && (openAt(map, x, y + 1, hasBg) || below === WALL.DOOR || below === WALL.DOOR_OPEN);
  const top = openBelow ? 1 - FACE : 1;
  const n = fbm(x * 0.5, y * 0.5, 900);
  ctx.fillStyle = wood ? `rgb(${74 + n * 18},${48 + n * 14},${27 + n * 9})` : `rgb(${30 + n * 12},${30 + n * 12},${36 + n * 14})`;
  ctx.fillRect(x, y, 1.002, top + 0.002);
  // cap stones, or the beam along the top
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 0.02;
  ctx.beginPath();
  const off = (y % 2) * 0.5;
  if (wood) {
    ctx.strokeStyle = 'rgba(30,16,6,0.55)';
    const across = isWall(map, x - 1, y) || isWall(map, x + 1, y) || !(isWall(map, x, y - 1) || isWall(map, x, y + 1));
    for (const t of [0.3, 0.68]) {
      ctx.moveTo(across ? x : x + t, across ? y + top * t : y);
      ctx.lineTo(across ? x + 1 : x + t, across ? y + top * t : y + top);
    }
  } else {
    ctx.moveTo(x, y + top / 2);
    ctx.lineTo(x + 1, y + top / 2);
    ctx.moveTo(x + off + 0.25, y);
    ctx.lineTo(x + off + 0.25, y + top / 2);
    ctx.moveTo(x + ((off + 0.75) % 1), y + top / 2);
    ctx.lineTo(x + ((off + 0.75) % 1), y + top);
  }
  ctx.stroke();
  if (openBelow) {
    const fy = y + top;
    const g = ctx.createLinearGradient(0, fy, 0, y + 1);
    (wood ? ['#a87443', '#875a31', '#5c3a1c'] : ['#8d8894', '#68646f', '#45424c']).forEach((c, k) => g.addColorStop(k / 2, c));
    ctx.fillStyle = g;
    ctx.fillRect(x, fy, 1.002, FACE);
    ctx.strokeStyle = wood ? 'rgba(45,25,10,0.8)' : 'rgba(25,22,30,0.75)';
    ctx.lineWidth = 0.022;
    ctx.beginPath();
    const rows = wood ? 0 : 2;
    if (wood) for (const t of [0, 0.25, 0.5, 0.75]) { ctx.moveTo(x + t, fy); ctx.lineTo(x + t, y + 1); }
    for (let r = 1; r < rows; r++) {
      ctx.moveTo(x, fy + (FACE / rows) * r);
      ctx.lineTo(x + 1, fy + (FACE / rows) * r);
    }
    for (let r = 0; r < rows; r++) {
      const o = (r + x) % 2 ? 0.25 : 0.5;
      for (let bx = o; bx < 1; bx += 0.5) {
        ctx.moveTo(x + bx, fy + (FACE / rows) * r);
        ctx.lineTo(x + bx, fy + (FACE / rows) * (r + 1));
      }
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,245,230,0.18)';
    ctx.fillRect(x, fy, 1, 0.03);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x, y + 1 - 0.03, 1, 0.03);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.75)';
  if (openAt(map, x - 1, y, hasBg)) ctx.fillRect(x - 0.035, y, 0.035, 1);
  if (openAt(map, x + 1, y, hasBg)) ctx.fillRect(x + 1, y, 0.035, 1);
  if (openAt(map, x, y - 1, hasBg)) ctx.fillRect(x, y - 0.035, 1, 0.035);
  ctx.fillStyle = 'rgba(170,170,185,0.25)';
  if (openAt(map, x, y - 1, hasBg)) ctx.fillRect(x, y, 1, 0.03);
  if (openAt(map, x - 1, y, hasBg)) ctx.fillRect(x, y, 0.03, top);
  if (openAt(map, x + 1, y, hasBg)) ctx.fillRect(x + 0.97, y, 0.03, top);
}

// ragged rock: each wall square bulges out into open ground along a noisy edge
function rockOutline(map, x, y, hasBg, grow) {
  const pts = [];
  const sides = [
    [[x, y], [x + 1, y], 0, -1],
    [[x + 1, y], [x + 1, y + 1], 1, 0],
    [[x + 1, y + 1], [x, y + 1], 0, 1],
    [[x, y + 1], [x, y], -1, 0],
  ];
  for (const [[ax, ay], [bx, by], nx, ny] of sides) {
    const open = openAt(map, x + nx, y + ny, hasBg);
    const steps = open ? 7 : 1;
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const wx = ax + (bx - ax) * t;
      const wy = ay + (by - ay) * t;
      const d = open ? (0.06 + noise(wx * 3.3, wy * 3.3, 950) * 0.22) * Math.sin(Math.PI * t) * grow : 0;
      pts.push([wx + nx * d, wy + ny * d]);
    }
  }
  return pts;
}

function rockWalls(ctx, map, cells, hasBg) {
  const path = new Path2D();
  const rim = new Path2D(); // only the edges that face open ground, so no seams show between squares
  for (const [x, y] of cells) {
    const pts = rockOutline(map, x, y, hasBg, 1);
    path.moveTo(pts[0][0], pts[0][1]);
    for (const [px, py] of pts.slice(1)) path.lineTo(px, py);
    path.closePath();
    let side = 0;
    for (const [nx, ny, n] of [[0, -1, 0], [1, 0, 1], [0, 1, 2], [-1, 0, 3]]) {
      const count = openAt(map, x + nx, y + ny, hasBg) ? 7 : 1;
      if (count === 7) {
        const seg = pts.slice(side, side + 7).concat([pts[(side + 7) % pts.length]]);
        rim.moveTo(seg[0][0], seg[0][1]);
        for (const [px, py] of seg.slice(1)) rim.lineTo(px, py);
      }
      side += count;
    }
  }
  // dark outline first, then the rock itself, then shading inside
  ctx.save();
  ctx.lineWidth = 0.09;
  ctx.strokeStyle = 'rgba(8,7,6,0.85)';
  ctx.stroke(rim);
  ctx.fillStyle = '#3a342d';
  ctx.fill(path);
  ctx.clip(path);
  for (const [x, y] of cells) {
    for (let k = 0; k < 7; k++) {
      const cx = x + hash(x, y, 960 + k) * 1.6 - 0.3;
      const cy = y + hash(x, y, 970 + k) * 1.6 - 0.3;
      const r = 0.2 + hash(x, y, 980 + k) * 0.25;
      const g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
      const tone = 0.8 + hash(x, y, 990 + k) * 0.5;
      g.addColorStop(0, `rgba(${Math.round(96 * tone)},${Math.round(86 * tone)},${Math.round(74 * tone)},0.95)`);
      g.addColorStop(1, `rgba(${Math.round(40 * tone)},${Math.round(35 * tone)},${Math.round(30 * tone)},0.95)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.8, hash(x, y, 999 + k) * 3, 0, TAU);
      ctx.fill();
    }
  }
  // lit rim along the edges facing open ground
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = 'rgba(190,175,150,0.25)';
  ctx.stroke(rim);
  ctx.restore();
}

// ------------------------------------------------------------------ doors
// a light marker over a door that's part of an imported picture: shows it can be opened
function doorMarker(ctx, map, x, y, open) {
  ctx.save();
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = open ? 'rgba(120,220,140,0.7)' : 'rgba(240,180,80,0.8)';
  ctx.fillStyle = open ? 'rgba(120,220,140,0.12)' : 'rgba(240,180,80,0.18)';
  if (!open) ctx.setLineDash([]);
  else ctx.setLineDash([0.1, 0.08]);
  ctx.beginPath();
  ctx.roundRect(x + 0.12, y + 0.12, 0.76, 0.76, 0.14);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function paintDoor(ctx, map, x, y, open) {
  const horizontal = isWall(map, x - 1, y) || isWall(map, x + 1, y);
  ctx.save();
  ctx.translate(x + 0.5, y + 0.5);
  if (!horizontal) ctx.rotate(Math.PI / 2);
  // stone frame and threshold
  ctx.fillStyle = '#3a3840';
  ctx.fillRect(-0.5, -0.16, 0.12, 0.32);
  ctx.fillRect(0.38, -0.16, 0.12, 0.32);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(-0.38, -0.1, 0.76, 0.2);
  if (open) {
    ctx.translate(-0.38, 0);
    ctx.rotate(-Math.PI / 2.3);
  }
  const x0 = open ? 0 : -0.38;
  const g = ctx.createLinearGradient(0, -0.09, 0, 0.09);
  g.addColorStop(0, '#9a6a3c');
  g.addColorStop(1, '#5f3d1e');
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.fillRect(x0 + 0.03, -0.06, 0.76, 0.18);
  ctx.fillStyle = g;
  ctx.fillRect(x0, -0.09, 0.76, 0.18);
  ctx.fillStyle = 'rgba(40,24,10,0.7)';
  for (let k = 1; k < 4; k++) ctx.fillRect(x0 + k * 0.19, -0.09, 0.015, 0.18);
  ctx.fillStyle = '#2b2b30';
  ctx.fillRect(x0 + 0.08, -0.09, 0.05, 0.18);
  ctx.fillRect(x0 + 0.62, -0.09, 0.05, 0.18);
  ctx.fillStyle = '#e0b84a';
  ctx.beginPath();
  ctx.arc(open ? x0 + 0.66 : 0.26, 0, 0.035, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ moving water and glowing lava, drawn every frame
let caustic = null;
function causticTile() {
  if (caustic) return caustic;
  caustic = document.createElement('canvas');
  caustic.width = caustic.height = 128;
  const c = caustic.getContext('2d');
  c.strokeStyle = 'rgba(200,235,255,0.5)';
  c.lineCap = 'round';
  for (let k = 0; k < 40; k++) {
    const x = hash(k, 1, 1000) * 128;
    const y = hash(k, 2, 1000) * 128;
    const len = 8 + hash(k, 3, 1000) * 18;
    c.lineWidth = 0.8 + hash(k, 5, 1000) * 1.2;
    for (const [ox, oy] of [[0, 0], [128, 0], [-128, 0], [0, 128], [0, -128]]) {
      c.beginPath();
      c.moveTo(x + ox, y + oy);
      c.quadraticCurveTo(x + ox + len / 2, y + oy - 3 - hash(k, 4, 1000) * 4, x + ox + len, y + oy);
      c.stroke();
    }
  }
  return caustic;
}

export function animateLiquids(ctx, ground, t) {
  ctx.save();
  ctx.clip(ground.water);
  ctx.globalCompositeOperation = 'lighter';
  const tile = causticTile();
  for (let layer = 0; layer < 2; layer++) {
    const s = layer ? 2.2 : 3.1; // squares per tile
    const ox = ((t / (layer ? 9000 : 14000)) % 1) * s;
    const oy = ((t / (layer ? 13000 : 11000)) % 1) * s;
    ctx.globalAlpha = 0.08 + 0.03 * Math.sin(t / 900 + layer);
    for (let y = -s; y < ground.h + s; y += s) for (let x = -s; x < ground.w + s; x += s) ctx.drawImage(tile, x + ox * (layer ? -1 : 1), y + oy, s, s);
  }
  ctx.restore();
  ctx.save();
  ctx.clip(ground.lava);
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = `rgba(255,140,40,${0.12 + 0.1 * Math.sin(t / 420)})`;
  ctx.fillRect(0, 0, ground.w, ground.h);
  ctx.restore();
}
