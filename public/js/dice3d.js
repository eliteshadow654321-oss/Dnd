// 3D dice that tumble across the map for everyone at the table. The server has already rolled:
// the dice are only thrown so that they land on the numbers it picked. No libraries, just a canvas.

const TILT = 0.4; // how far the camera leans back, so you see the sides of a die too
const ROLL_MS = 1050;
const HOLD_MS = 2000;
const FADE_MS = 450;
const MAX_SHOWN = 12;

// ---------------------------------------------------------------- vectors
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const mul = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
const mulM = (a, b) => a.map((r) => [0, 1, 2].map((c) => r[0] * b[0][c] + r[1] * b[1][c] + r[2] * b[2][c]));
function turn([x, y, z], a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const t = 1 - c;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}

// ---------------------------------------------------------------- the shapes
const PHI = (1 + Math.sqrt(5)) / 2;
const signs = [-1, 1];
const pairs = signs.flatMap((a) => signs.map((b) => [a, b]));
const spin = ([a, b, c]) => [[a, b, c], [c, a, b], [b, c, a]];
const VERTS = {
  4: [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]],
  6: pairs.flatMap(([a, b]) => signs.map((c) => [a, b, c])),
  8: signs.flatMap((s) => spin([s, 0, 0])),
  10: [
    ...Array.from({ length: 10 }, (_, k) => {
      const flat = (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5)); // keeps every kite flat
      return [Math.cos((k * Math.PI) / 5), Math.sin((k * Math.PI) / 5), k % 2 ? flat : -flat];
    }),
    [0, 0, 1], [0, 0, -1],
  ],
  12: [...pairs.flatMap(([a, b]) => signs.map((c) => [a, b, c])), ...pairs.flatMap(([a, b]) => spin([0, a / PHI, b * PHI]))],
  20: pairs.flatMap(([a, b]) => spin([0, a, b * PHI])),
};

/** Find the flat faces of a convex shape from its corners. */
function facesOf(verts) {
  const faces = [];
  const n = verts.length;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++)
      for (let k = j + 1; k < n; k++) {
        let normal = unit(cross(sub(verts[j], verts[i]), sub(verts[k], verts[i])));
        let d = dot(normal, verts[i]);
        if (Math.abs(d) < 1e-6) continue;
        if (d < 0) {
          normal = normal.map((v) => -v);
          d = -d;
        }
        if (verts.some((v) => dot(normal, v) > d + 1e-6)) continue;
        if (faces.some((f) => dot(f.normal, normal) > 1 - 1e-6)) continue;
        const pts = verts.filter((v) => dot(normal, v) > d - 1e-6);
        const mid = [0, 1, 2].map((c) => pts.reduce((s, p) => s + p[c], 0) / pts.length);
        const ax = unit(sub(pts[0], mid));
        const ay = cross(normal, ax);
        pts.sort((a, b) => Math.atan2(dot(sub(a, mid), ay), dot(sub(a, mid), ax)) - Math.atan2(dot(sub(b, mid), ay), dot(sub(b, mid), ax)));
        faces.push({ normal, pts, mid });
      }
  return faces;
}

const shapes = new Map();
/** The solid for a die, scaled to radius 1, with a number on every face (opposite faces add up, like real dice). */
export function solid(sides) {
  if (!VERTS[sides]) return null;
  if (shapes.has(sides)) return shapes.get(sides);
  const r = Math.max(...VERTS[sides].map((v) => Math.hypot(...v)));
  const faces = facesOf(VERTS[sides].map((v) => v.map((c) => c / r)));
  let low = 1;
  for (const f of faces) {
    if (f.value) continue;
    f.value = low;
    const back = faces.find((g) => dot(g.normal, f.normal) < -1 + 1e-6);
    if (back) back.value = sides + 1 - low;
    low++;
  }
  for (const f of faces) {
    // which way is up for the number: a corner for triangles and pentagons, a side for squares
    const top = sides === 6 ? f.pts[0].map((c, k) => (c + f.pts[1][k]) / 2) : sides === 10 ? f.pts.reduce((a, b) => (Math.abs(b[2]) < Math.abs(a[2]) ? b : a)) : f.pts[0];
    let up = sub(top, f.mid);
    if (sides === 10) {
      const pole = f.pts.reduce((a, b) => (Math.abs(b[2]) > Math.abs(a[2]) ? b : a));
      up = sub(f.mid, pole);
    }
    f.up = unit(up);
    f.right = cross(f.up, f.normal);
    f.inner = Math.min(...f.pts.map((p, k) => {
      const q = f.pts[(k + 1) % f.pts.length];
      const e = unit(sub(q, p));
      const m = sub(f.mid, p);
      return Math.hypot(...sub(m, e.map((c) => c * dot(m, e))));
    }));
  }
  const out = { sides, faces };
  shapes.set(sides, out);
  return out;
}

/** What to throw for a server roll: one entry per physical die. A d100 is a tens die and a ones die. */
export function diceFor(roll) {
  const out = [];
  for (const term of roll?.detail || []) {
    if (term.kind !== 'dice') continue;
    for (const { value, kept } of term.rolls) {
      if (term.sides === 100) {
        const tens = Math.floor(value / 10) % 10;
        out.push({ sides: 10, face: tens || 10, tens: true, kept }, { sides: 10, face: value % 10 || 10, kept });
      } else if (VERTS[term.sides]) out.push({ sides: term.sides, face: value, kept });
    }
  }
  return out;
}

export function faceText(sides, value, tens) {
  if (tens) return `${value % 10}0`;
  if (sides === 10) return String(value % 10);
  return String(value);
}

/** Turn a die so the given face looks straight up, number the right way round (plus a small twist). */
export function restingPose(shape, value, twist = 0) {
  const f = shape.faces.find((x) => x.value === value) || shape.faces[0];
  return mulM(turn([0, 0, 1], twist), [f.right, f.up, f.normal]);
}

// ---------------------------------------------------------------- throwing
const ls = {
  get() {
    try {
      return localStorage.getItem('emberhold:dice3d');
    } catch {
      return null;
    }
  },
  set(v) {
    try {
      localStorage.setItem('emberhold:dice3d', v);
    } catch {
      /* private window: the choice just lasts until the page closes */
    }
  },
};
let enabled = null;
export function diceOn() {
  if (enabled === null) {
    const saved = ls.get();
    enabled = saved ? saved === '1' : !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }
  return enabled;
}
export function setDiceOn(v) {
  enabled = !!v;
  ls.set(enabled ? '1' : '0');
  if (!enabled) throws.length = 0;
}

const throws = [];
let canvas;
let ctx;
let ticking = false;
const LIGHT = unit([-0.45, 0.6, 0.85]);
const VIEW = turn([1, 0, 0], -TILT);

function seeded(text) {
  let a = 7;
  for (const c of String(text)) a = (Math.imul(a, 31) + c.charCodeAt(0)) | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Throw the dice for a chat message. Returns how long until they settle (0 = nothing to show). */
export function throwDice(msg) {
  if (!diceOn() || document.hidden) return 0;
  const all = diceFor(msg.roll);
  if (!all.length) return 0;
  canvas ||= document.querySelector('#dice-canvas');
  const box = canvas?.getBoundingClientRect();
  if (!box?.width) return 0;
  const r = seeded(msg.id); // the same throw on everyone's screen
  const list = all.slice(0, MAX_SHOWN);
  const R = Math.max(24, Math.min(46, Math.min(box.width, box.height) * 0.07)) * (list.length > 6 ? 0.8 : 1);
  const perRow = Math.max(2, Math.min(6, Math.floor((box.width * 0.86) / (R * 2.3))));
  const rows = Math.ceil(list.length / perRow);
  if (throws.length >= 3) throws.shift();
  const lane = [0, 1, 2].find((k) => !throws.some((t) => t.lane === k)) ?? 0;
  const from = r() < 0.5 ? -1 : 1;
  const dice = list.map((d, k) => {
    const row = Math.floor(k / perRow);
    const inRow = Math.min(perRow, list.length - row * perRow);
    const heading = (from < 0 ? 0 : Math.PI) + (r() - 0.5) * 0.7;
    return {
      ...d,
      shape: solid(d.sides),
      pose: restingPose(solid(d.sides), d.face, (r() - 0.5) * 0.5),
      x: ((k % perRow) - (inRow - 1) / 2) * R * 2.3 + (r() - 0.5) * R * 0.25,
      y: (row - (rows - 1) / 2) * R * 2.3 + (r() - 0.5) * R * 0.25,
      heading,
      travel: R * (11 + r() * 5),
      wait: r() * 130,
      bounce: 1.6 + r() * 1.2,
    };
  });
  throws.push({ dice, R, rows, lane, t0: performance.now(), name: msg.name, total: 'hit' in msg ? null : msg.roll.total, extra: all.length - list.length, color: /^#[0-9a-f]{6}$/i.test(msg.color || '') ? msg.color : '#b5482f', crit: msg.roll.crit });
  if (!ticking) {
    ticking = true;
    requestAnimationFrame(tick);
  }
  return ROLL_MS + 130;
}

function tick(now) {
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  ctx ||= canvas.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (let k = throws.length - 1; k >= 0; k--) if (now - throws[k].t0 > ROLL_MS + 130 + HOLD_MS + FADE_MS) throws.splice(k, 1);
  for (const t of throws) drawThrow(t, now, W, H, dpr);
  if (throws.length) requestAnimationFrame(tick);
  else ticking = false;
}

function drawThrow(t, now, W, H, dpr) {
  const age = Math.max(0, now - t.t0);
  const settled = age > ROLL_MS + 130;
  const fade = 1 - Math.max(0, Math.min(1, (age - ROLL_MS - 130 - HOLD_MS) / FADE_MS));
  const cx = W / 2;
  const cy = H * [0.52, 0.27, 0.77][t.lane];
  ctx.globalAlpha = fade;
  for (const d of t.dice) {
    const p = Math.max(0, Math.min(1, (age - d.wait) / ROLL_MS));
    const left = d.travel * (1 - p) ** 2.4; // distance still to roll
    const dir = [Math.cos(d.heading), Math.sin(d.heading), 0];
    const x = cx + d.x - dir[0] * left;
    const y = cy + d.y + dir[1] * left;
    const hop = Math.abs(Math.cos(p * Math.PI * 2.5)) * (1 - p) ** 1.6 * d.bounce * t.R;
    // rolling without slipping: the turn still to make is the distance left over the radius
    const pose = mulM(VIEW, mulM(turn([-dir[1], dir[0], 0], -left / (t.R * 0.85)), d.pose));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = `rgba(0,0,0,${0.42 - Math.min(0.25, hop / t.R / 10)})`;
    ctx.beginPath();
    ctx.ellipse(x + t.R * 0.15, y + t.R * 0.5, t.R * 0.95, t.R * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = fade * (settled && !d.kept ? 0.4 : 1);
    drawDie(d, pose, x, y - hop, t.R, t.color, dpr, settled && d.kept && t.crit && d.sides === 20 ? t.crit : null);
    ctx.globalAlpha = fade;
  }
  if (settled && t.total !== null) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const text = `${t.name}: ${t.total}${t.extra > 0 ? ` (${t.extra} more dice)` : ''}`;
    ctx.font = '700 17px "Alegreya Sans", system-ui, sans-serif';
    const w = ctx.measureText(text).width + 26;
    const y = cy + (t.rows / 2) * t.R * 2.3 + 18;
    ctx.fillStyle = 'rgba(12,14,20,0.88)';
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, y - 15, w, 30, 15);
    ctx.fill();
    ctx.fillStyle = '#ffd27a';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, y + 1);
  }
  ctx.globalAlpha = 1;
}

function drawDie(d, pose, x, y, R, color, dpr, crit) {
  const n = parseInt(color.slice(1), 16);
  const base = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const pale = base[0] * 0.3 + base[1] * 0.59 + base[2] * 0.11 > 150;
  const at = (v) => [x + v[0] * R, y - v[1] * R];
  for (const f of d.shape.faces) {
    const normal = mul(pose, f.normal);
    if (normal[2] <= 0.01) continue; // facing away
    const light = 0.5 + 0.62 * Math.max(0, dot(normal, LIGHT));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.beginPath();
    f.pts.forEach((p, k) => {
      const [sx, sy] = at(mul(pose, p));
      if (k) ctx.lineTo(sx, sy);
      else ctx.moveTo(sx, sy);
    });
    ctx.closePath();
    ctx.fillStyle = `rgb(${base.map((c) => Math.min(255, Math.round(c * light + (light > 0.95 ? 18 : 0)))).join(',')})`;
    ctx.fill();
    ctx.lineJoin = 'round';
    ctx.lineWidth = crit && f.value === d.face ? 3 : 1.2;
    ctx.strokeStyle = crit && f.value === d.face ? (crit === 'success' ? '#ffe08a' : '#ff6b57') : pale ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.32)';
    ctx.stroke();
    // the number, printed flat on the face
    const u = mul(pose, f.right);
    const v = mul(pose, f.up);
    const [mx, my] = at(mul(pose, f.mid));
    const s = R / 100;
    ctx.setTransform(dpr * u[0] * s, -dpr * u[1] * s, -dpr * v[0] * s, dpr * v[1] * s, dpr * mx, dpr * my);
    const text = faceText(d.sides, f.value, d.tens);
    ctx.font = `700 ${Math.round(f.inner * 100 * (text.length > 1 ? 1.05 : 1.3))}px Cinzel, Georgia, serif`;
    ctx.fillStyle = pale ? '#1c1712' : '#fff6e2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 4);
    if (d.sides > 8 && (text === '6' || text === '9')) ctx.fillRect(-f.inner * 32, f.inner * 62, f.inner * 64, 5);
  }
}
