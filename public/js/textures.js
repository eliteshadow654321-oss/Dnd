// Hand-made procedural art: every floor, wall and object is drawn in code,
// so there are no asset packs to buy or download.
import { TERRAIN } from './shared/map.js';

export const TILE = 64;
const VARIANTS = 4;

function hash(x, y, s = 0) {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export const cellHash = hash;

function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PALETTE = {
  void: ['#0d0f14'],
  stone: ['#5a5d63', '#4f5258', '#63666c'],
  wood: ['#7a5333', '#6d4a2d', '#86603b'],
  grass: ['#4c7a38', '#447033', '#56853f'],
  dirt: ['#7b6146', '#6f563d', '#86694c'],
  water: ['#2f6f8f', '#2a6584', '#357a9c'],
  sand: ['#c9b07a', '#bfa56f', '#d3ba85'],
  lava: ['#c4401b', '#a83214', '#e0621f'],
  cobble: ['#6b6760', '#5f5b55', '#77736b'],
  snow: ['#dfe6ec', '#d3dbe3', '#eaf0f4'],
  marble: ['#d8d3cb', '#cbc5bc', '#e4e0d9'],
  deepwater: ['#1d4a66', '#19415b', '#215271'],
};

function speckle(ctx, r, colors, count, size) {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = colors[Math.floor(r() * colors.length)];
    ctx.globalAlpha = 0.25 + r() * 0.35;
    const s = size * (0.4 + r());
    ctx.fillRect(r() * TILE, r() * TILE, s, s);
  }
  ctx.globalAlpha = 1;
}

const painters = {
  void(ctx) {
    ctx.fillStyle = '#0d0f14';
    ctx.fillRect(0, 0, TILE, TILE);
  },
  stone(ctx, r) {
    const [a, b, c] = PALETTE.stone;
    ctx.fillStyle = a;
    ctx.fillRect(0, 0, TILE, TILE);
    // two large flagstones per tile with mortar lines
    const split = 24 + r() * 16;
    const horiz = r() < 0.5;
    ctx.fillStyle = r() < 0.5 ? b : c;
    if (horiz) ctx.fillRect(0, 0, TILE, split);
    else ctx.fillRect(0, 0, split, TILE);
    speckle(ctx, r, ['#3e4146', '#73767c'], 60, 3);
    ctx.strokeStyle = 'rgba(20,20,24,0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (horiz) {
      ctx.moveTo(0, split);
      ctx.lineTo(TILE, split);
    } else {
      ctx.moveTo(split, 0);
      ctx.lineTo(split, TILE);
    }
    ctx.rect(1, 1, TILE - 2, TILE - 2);
    ctx.stroke();
  },
  wood(ctx, r) {
    const boards = 4;
    const h = TILE / boards;
    for (let i = 0; i < boards; i++) {
      ctx.fillStyle = PALETTE.wood[Math.floor(r() * 3)];
      ctx.fillRect(0, i * h, TILE, h);
      ctx.strokeStyle = 'rgba(60,35,15,0.35)';
      ctx.lineWidth = 1;
      for (let g = 0; g < 3; g++) {
        ctx.beginPath();
        const y = i * h + 3 + r() * (h - 6);
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(TILE * 0.3, y + r() * 2 - 1, TILE * 0.6, y + r() * 2 - 1, TILE, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(30,18,8,0.6)';
      ctx.fillRect(0, i * h + h - 1.5, TILE, 1.5);
      const seam = r() * TILE;
      ctx.fillRect(seam, i * h, 1.5, h);
    }
  },
  grass(ctx, r) {
    ctx.fillStyle = PALETTE.grass[0];
    ctx.fillRect(0, 0, TILE, TILE);
    speckle(ctx, r, ['#3b6229', '#5f9447', '#6aa04f'], 90, 4);
    ctx.strokeStyle = 'rgba(120,170,80,0.5)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 26; i++) {
      const x = r() * TILE;
      const y = r() * TILE;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + r() * 4 - 2, y - 3 - r() * 4);
      ctx.stroke();
    }
    if (r() < 0.3) {
      ctx.fillStyle = r() < 0.5 ? '#e8d86a' : '#e9eef0';
      for (let i = 0; i < 3; i++) ctx.fillRect(r() * TILE, r() * TILE, 2.5, 2.5);
    }
  },
  dirt(ctx, r) {
    ctx.fillStyle = PALETTE.dirt[0];
    ctx.fillRect(0, 0, TILE, TILE);
    speckle(ctx, r, ['#5e4935', '#937659', '#6b5440'], 120, 4);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = 'rgba(160,140,115,0.6)';
      ctx.beginPath();
      ctx.arc(r() * TILE, r() * TILE, 1 + r() * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  water(ctx, r) {
    ctx.fillStyle = PALETTE.water[0];
    ctx.fillRect(0, 0, TILE, TILE);
    speckle(ctx, r, ['#28607d', '#3d86a8'], 40, 6);
  },
  deepwater(ctx, r) {
    ctx.fillStyle = PALETTE.deepwater[0];
    ctx.fillRect(0, 0, TILE, TILE);
    speckle(ctx, r, ['#163a52', '#245a7a'], 40, 8);
  },
  sand(ctx, r) {
    ctx.fillStyle = PALETTE.sand[0];
    ctx.fillRect(0, 0, TILE, TILE);
    speckle(ctx, r, ['#b39a64', '#e0c995', '#a88f5c'], 160, 2);
  },
  lava(ctx, r) {
    ctx.fillStyle = '#3a1a10';
    ctx.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < 7; i++) {
      const g = ctx.createRadialGradient(r() * TILE, r() * TILE, 0, r() * TILE, r() * TILE, 18 + r() * 18);
      g.addColorStop(0, '#ffb43a');
      g.addColorStop(0.5, '#e0531c');
      g.addColorStop(1, 'rgba(120,30,10,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, TILE, TILE);
    }
  },
  cobble(ctx, r) {
    ctx.fillStyle = '#3d3a36';
    ctx.fillRect(0, 0, TILE, TILE);
    const n = 4;
    const s = TILE / n;
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        ctx.fillStyle = PALETTE.cobble[Math.floor(r() * 3)];
        const ox = (y % 2) * (s / 2);
        ctx.beginPath();
        ctx.ellipse(((x * s + ox + s / 2) % TILE), y * s + s / 2, s / 2 - 1.5 - r(), s / 2 - 1.5 - r(), r(), 0, Math.PI * 2);
        ctx.fill();
      }
    speckle(ctx, r, ['#86817a', '#4a4743'], 40, 2);
  },
  snow(ctx, r) {
    ctx.fillStyle = PALETTE.snow[0];
    ctx.fillRect(0, 0, TILE, TILE);
    speckle(ctx, r, ['#c4cfd9', '#ffffff', '#b8c6d4'], 70, 5);
  },
  marble(ctx, r) {
    ctx.fillStyle = PALETTE.marble[0];
    ctx.fillRect(0, 0, TILE, TILE);
    ctx.strokeStyle = 'rgba(130,120,110,0.35)';
    for (let i = 0; i < 3; i++) {
      ctx.lineWidth = 0.5 + r();
      ctx.beginPath();
      ctx.moveTo(r() * TILE, 0);
      ctx.bezierCurveTo(r() * TILE, TILE * 0.3, r() * TILE, TILE * 0.6, r() * TILE, TILE);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(90,80,70,0.4)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.75, 0.75, TILE - 1.5, TILE - 1.5);
  },
};

const tiles = new Map();
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function terrainTile(id, x, y) {
  const key = TERRAIN[id]?.key || 'void';
  let set = tiles.get(key);
  if (!set) {
    set = [];
    for (let v = 0; v < VARIANTS; v++) {
      const c = makeCanvas(TILE, TILE);
      painters[key](c.getContext('2d'), seeded(id * 1000 + v * 7919 + 13));
      set.push(c);
    }
    tiles.set(key, set);
  }
  return set[Math.floor(hash(x, y) * VARIANTS)];
}

export function terrainColor(id) {
  return PALETTE[TERRAIN[id]?.key || 'void'][0];
}

let wallTile;
export function wallTexture() {
  if (wallTile) return wallTile;
  const c = makeCanvas(TILE, TILE);
  const ctx = c.getContext('2d');
  const r = seeded(99);
  ctx.fillStyle = '#2b2a2e';
  ctx.fillRect(0, 0, TILE, TILE);
  const rows = 4;
  const h = TILE / rows;
  for (let y = 0; y < rows; y++) {
    let x = y % 2 ? -h : 0;
    while (x < TILE) {
      const w = h * (1.2 + r() * 0.9);
      const shade = 52 + Math.floor(r() * 22);
      ctx.fillStyle = `rgb(${shade},${shade - 2},${shade + 4})`;
      ctx.fillRect(x + 1, y * h + 1, w - 2, h - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x + 1, y * h + 1, w - 2, 2);
      x += w;
    }
  }
  wallTile = c;
  return c;
}

// ------------------------------------------------------------------ props
const TAU = Math.PI * 2;

function circle(ctx, x, y, r, fill, stroke, lw = 0.03) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function shadow(ctx, r = 0.4, dx = 0.08, dy = 0.1) {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(dx, dy, r, r * 0.9, 0, 0, TAU);
  ctx.fill();
}

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

// Each prop draws in a unit cell centered on (0,0): coordinates run -0.5..0.5
export const PROP_ART = {
  tree(ctx, seed) {
    shadow(ctx, 0.62, 0.12, 0.14);
    const r = seeded(seed);
    const greens = ['#2f5e2a', '#3a7032', '#467f3a', '#2a5224'];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + r();
      circle(ctx, Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0.26 + r() * 0.08, greens[i % 4]);
    }
    circle(ctx, 0, 0, 0.3, '#4f8a40');
    circle(ctx, -0.08, -0.1, 0.14, 'rgba(140,200,110,0.35)');
  },
  pine(ctx) {
    shadow(ctx, 0.5, 0.12, 0.14);
    for (let i = 0; i < 3; i++) {
      const s = 0.5 - i * 0.14;
      ctx.fillStyle = ['#1f4a2c', '#275a35', '#30693f'][i];
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        const rr = k % 2 ? s * 0.65 : s;
        ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.fill();
    }
    circle(ctx, 0, 0, 0.05, '#5a3d22');
  },
  bush(ctx, seed) {
    shadow(ctx, 0.32);
    const r = seeded(seed);
    for (let i = 0; i < 5; i++) circle(ctx, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3, 0.16 + r() * 0.06, i % 2 ? '#3f7a34' : '#4b8c3e');
    circle(ctx, 0.05, -0.05, 0.04, '#c94a4a');
    circle(ctx, -0.08, 0.06, 0.04, '#c94a4a');
  },
  rock(ctx, seed) {
    const r = seeded(seed);
    shadow(ctx, 0.28);
    ctx.fillStyle = '#7d7f84';
    ctx.beginPath();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU;
      const rr = 0.2 + r() * 0.1;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#4e5054';
    ctx.lineWidth = 0.025;
    ctx.stroke();
    circle(ctx, -0.06, -0.06, 0.07, 'rgba(255,255,255,0.15)');
  },
  boulder(ctx, seed) {
    ctx.save();
    ctx.scale(1.7, 1.7);
    PROP_ART.rock(ctx, seed);
    ctx.restore();
  },
  chest(ctx) {
    shadow(ctx, 0.3);
    rrect(ctx, -0.3, -0.2, 0.6, 0.4, 0.05);
    ctx.fillStyle = '#7a4a22';
    ctx.fill();
    ctx.strokeStyle = '#3d220e';
    ctx.lineWidth = 0.03;
    ctx.stroke();
    ctx.fillStyle = '#d4a93a';
    ctx.fillRect(-0.3, -0.03, 0.6, 0.06);
    ctx.fillRect(-0.18, -0.2, 0.05, 0.4);
    ctx.fillRect(0.13, -0.2, 0.05, 0.4);
    circle(ctx, 0, 0, 0.05, '#f2cf5b', '#7b5a12');
  },
  barrel(ctx) {
    shadow(ctx, 0.28);
    circle(ctx, 0, 0, 0.27, '#80522c', '#3b2210');
    circle(ctx, 0, 0, 0.2, null, '#4a4a4a', 0.035);
    circle(ctx, 0, 0, 0.13, '#94643a');
    ctx.strokeStyle = 'rgba(40,20,5,0.5)';
    ctx.lineWidth = 0.015;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-0.12, i * 0.06);
      ctx.lineTo(0.12, i * 0.06);
      ctx.stroke();
    }
  },
  crate(ctx) {
    shadow(ctx, 0.32);
    ctx.fillStyle = '#a57843';
    ctx.fillRect(-0.3, -0.3, 0.6, 0.6);
    ctx.strokeStyle = '#5a3d1c';
    ctx.lineWidth = 0.05;
    ctx.strokeRect(-0.28, -0.28, 0.56, 0.56);
    ctx.beginPath();
    ctx.moveTo(-0.28, -0.28);
    ctx.lineTo(0.28, 0.28);
    ctx.stroke();
  },
  table(ctx) {
    shadow(ctx, 0.36);
    circle(ctx, 0, 0, 0.36, '#8b5e34', '#4a2f16', 0.04);
    circle(ctx, 0, 0, 0.26, null, 'rgba(60,35,15,0.4)', 0.015);
    circle(ctx, 0.08, -0.05, 0.06, '#d8d0c0', '#8a8070', 0.015);
    circle(ctx, -0.12, 0.08, 0.045, '#b9863b', '#6a4a1a', 0.015);
  },
  chair(ctx) {
    shadow(ctx, 0.2);
    ctx.fillStyle = '#6d4625';
    ctx.fillRect(-0.16, -0.16, 0.32, 0.32);
    ctx.fillStyle = '#4e3018';
    ctx.fillRect(-0.18, -0.2, 0.36, 0.08);
  },
  bed(ctx) {
    shadow(ctx, 0.4);
    rrect(ctx, -0.28, -0.42, 0.56, 0.84, 0.05);
    ctx.fillStyle = '#5c3a1e';
    ctx.fill();
    ctx.fillStyle = '#8f3b3b';
    ctx.fillRect(-0.24, -0.1, 0.48, 0.48);
    rrect(ctx, -0.2, -0.36, 0.4, 0.18, 0.06);
    ctx.fillStyle = '#e8e1d0';
    ctx.fill();
  },
  bookshelf(ctx) {
    ctx.fillStyle = '#4a2f18';
    ctx.fillRect(-0.48, -0.48, 0.96, 0.32);
    const cols = ['#8e2f2f', '#2f5b8e', '#3f7a3a', '#c9a23a', '#6b3f8e'];
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.fillRect(-0.44 + i * 0.088, -0.45, 0.07, 0.24);
    }
  },
  pillar(ctx) {
    shadow(ctx, 0.36, 0.1, 0.12);
    circle(ctx, 0, 0, 0.36, '#8a8a8e', '#505055', 0.04);
    circle(ctx, 0, 0, 0.26, '#a3a3a8');
    circle(ctx, -0.07, -0.07, 0.1, 'rgba(255,255,255,0.2)');
  },
  statue(ctx) {
    shadow(ctx, 0.38);
    ctx.fillStyle = '#6b6d72';
    ctx.fillRect(-0.38, -0.38, 0.76, 0.76);
    circle(ctx, 0, 0.04, 0.22, '#a9abb0', '#6b6d72');
    circle(ctx, 0, -0.16, 0.12, '#bfc1c6', '#6b6d72');
  },
  torch(ctx, _seed, t = 0) {
    const flick = 0.85 + Math.sin(t * 0.011) * 0.06 + Math.sin(t * 0.037) * 0.05;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.6 * flick);
    g.addColorStop(0, 'rgba(255,190,90,0.35)');
    g.addColorStop(1, 'rgba(255,150,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1.6, -1.6, 3.2, 3.2);
    circle(ctx, 0, 0, 0.1, '#4a2f18');
    circle(ctx, 0, 0, 0.08 * flick, '#ffd56b');
    circle(ctx, 0, 0, 0.04, '#fff6d6');
  },
  campfire(ctx, _seed, t = 0) {
    const flick = 0.9 + Math.sin(t * 0.013) * 0.07 + Math.sin(t * 0.041) * 0.05;
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 2.4 * flick);
    g.addColorStop(0, 'rgba(255,170,70,0.4)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      circle(ctx, Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0.08, '#77777c', '#3e3e42', 0.02);
    }
    ctx.strokeStyle = '#4a2f18';
    ctx.lineWidth = 0.07;
    ctx.beginPath();
    ctx.moveTo(-0.18, -0.12);
    ctx.lineTo(0.18, 0.12);
    ctx.moveTo(-0.18, 0.12);
    ctx.lineTo(0.18, -0.12);
    ctx.stroke();
    circle(ctx, 0, 0, 0.14 * flick, '#ff8a2a');
    circle(ctx, 0, 0, 0.08 * flick, '#ffd56b');
  },
  altar(ctx) {
    shadow(ctx, 0.45);
    ctx.fillStyle = '#4b4650';
    ctx.fillRect(-0.45, -0.28, 0.9, 0.56);
    ctx.fillStyle = '#635d6a';
    ctx.fillRect(-0.4, -0.23, 0.8, 0.46);
    ctx.fillStyle = '#7d1f2a';
    ctx.fillRect(-0.1, -0.23, 0.2, 0.46);
    circle(ctx, -0.28, 0, 0.05, '#ffe7a8');
    circle(ctx, 0.28, 0, 0.05, '#ffe7a8');
  },
  stairs(ctx) {
    for (let i = 0; i < 6; i++) {
      const s = 30 + i * 18;
      ctx.fillStyle = `rgb(${s + 20},${s + 18},${s + 16})`;
      ctx.fillRect(-0.45, -0.45 + i * 0.15, 0.9, 0.15);
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 0.02;
    ctx.strokeRect(-0.45, -0.45, 0.9, 0.9);
  },
  rubble(ctx, seed) {
    const r = seeded(seed);
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = ['#6b6b70', '#55555a', '#808085'][i % 3];
      const s = 0.06 + r() * 0.1;
      ctx.save();
      ctx.translate((r() - 0.5) * 0.7, (r() - 0.5) * 0.7);
      ctx.rotate(r() * 3);
      ctx.fillRect(-s / 2, -s / 2, s, s);
      ctx.restore();
    }
  },
  bones(ctx, seed) {
    const r = seeded(seed);
    ctx.strokeStyle = '#ddd5c2';
    ctx.lineCap = 'round';
    ctx.lineWidth = 0.05;
    for (let i = 0; i < 3; i++) {
      ctx.save();
      ctx.translate((r() - 0.5) * 0.5, (r() - 0.5) * 0.5);
      ctx.rotate(r() * 3);
      ctx.beginPath();
      ctx.moveTo(-0.14, 0);
      ctx.lineTo(0.14, 0);
      ctx.stroke();
      circle(ctx, -0.15, 0, 0.035, '#ddd5c2');
      circle(ctx, 0.15, 0, 0.035, '#ddd5c2');
      ctx.restore();
    }
    circle(ctx, 0.1, 0.12, 0.09, '#e6dfcd', '#9a907a', 0.015);
    circle(ctx, 0.07, 0.11, 0.02, '#2a2520');
    circle(ctx, 0.13, 0.11, 0.02, '#2a2520');
  },
};

export const ANIMATED_PROPS = new Set(['torch', 'campfire']);
export const LIGHT_PROPS = { torch: 4, campfire: 6 };

/** Small preview icons for the build palette */
export function propIcon(type, size = 44) {
  const c = makeCanvas(size * 2, size * 2);
  const ctx = c.getContext('2d');
  ctx.scale(size * 2, size * 2);
  ctx.translate(0.5, 0.5);
  const sc = type === 'boulder' ? 0.55 : type === 'campfire' || type === 'torch' ? 0.9 : 0.9;
  ctx.scale(sc, sc);
  PROP_ART[type](ctx, 7, 0);
  return c.toDataURL();
}

export function terrainIcon(id, size = 44) {
  const c = makeCanvas(size * 2, size * 2);
  c.getContext('2d').drawImage(terrainTile(id, 1, 2), 0, 0, size * 2, size * 2);
  return c.toDataURL();
}
