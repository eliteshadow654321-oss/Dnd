// Dice roller shared by the server (which does the real, tamper-proof rolls)
// and the tests. Supports: 1d20+5, 2d20kh1 (advantage), 2d20kl1 (disadvantage),
// 4d6dl1 (drop lowest), d% , 3d8-2 + 1d6, etc.

const TERM = /^(\d*)d(\d+|%)(?:(kh|kl|dh|dl)(\d+))?$/i;

export const MAX_DICE = 100;
export const MAX_SIDES = 1000;

export function parse(expression) {
  if (typeof expression !== 'string') throw new Error('Roll must be text');
  const src = expression.replace(/\s+/g, '').toLowerCase();
  if (!src) throw new Error('Empty roll');
  if (src.length > 200) throw new Error('Roll is too long');
  const parts = src.match(/[+-]?[^+-]+/g);
  if (!parts || parts.join('') !== src) throw new Error(`Can't read "${expression}"`);
  return parts.map((raw) => {
    let sign = 1;
    let body = raw;
    if (body[0] === '+' || body[0] === '-') {
      sign = body[0] === '-' ? -1 : 1;
      body = body.slice(1);
    }
    if (/^\d+$/.test(body)) return { kind: 'flat', sign, value: Number(body) };
    const m = body.match(TERM);
    if (!m) throw new Error(`Can't read "${raw}"`);
    const count = m[1] === '' ? 1 : Number(m[1]);
    const sides = m[2] === '%' ? 100 : Number(m[2]);
    if (count < 1 || count > MAX_DICE) throw new Error(`Use between 1 and ${MAX_DICE} dice`);
    if (sides < 2 || sides > MAX_SIDES) throw new Error(`Dice need 2 to ${MAX_SIDES} sides`);
    const mod = m[3] ? { op: m[3], n: Number(m[4]) } : null;
    if (mod && (mod.n < 1 || mod.n > count)) throw new Error(`Can't keep/drop ${mod.n} of ${count} dice`);
    return { kind: 'dice', sign, count, sides, mod };
  });
}

function defaultRandom(sides) {
  return 1 + Math.floor(Math.random() * sides);
}

export function roll(expression, rng = defaultRandom) {
  const terms = parse(expression);
  let total = 0;
  const detail = [];
  for (const t of terms) {
    if (t.kind === 'flat') {
      total += t.sign * t.value;
      detail.push({ kind: 'flat', sign: t.sign, value: t.value });
      continue;
    }
    const rolls = Array.from({ length: t.count }, () => ({ value: rng(t.sides), kept: true }));
    if (t.mod) {
      const order = rolls.map((r, i) => i).sort((a, b) => rolls[a].value - rolls[b].value);
      const { op, n } = t.mod;
      let drop;
      if (op === 'kh') drop = order.slice(0, t.count - n);
      else if (op === 'kl') drop = order.slice(n);
      else if (op === 'dh') drop = order.slice(t.count - n);
      else drop = order.slice(0, n);
      for (const i of drop) rolls[i].kept = false;
    }
    const sum = rolls.filter((r) => r.kept).reduce((s, r) => s + r.value, 0);
    total += t.sign * sum;
    detail.push({ kind: 'dice', sign: t.sign, count: t.count, sides: t.sides, mod: t.mod, rolls, sum });
  }
  // Flag natural 20s / 1s on a single kept d20 so the table can celebrate.
  let crit = null;
  const d20 = detail.filter((d) => d.kind === 'dice' && d.sides === 20);
  if (d20.length === 1) {
    const kept = d20[0].rolls.filter((r) => r.kept);
    if (kept.length === 1) crit = kept[0].value === 20 ? 'success' : kept[0].value === 1 ? 'fail' : null;
  }
  return { expression: expression.trim(), total, detail, crit };
}
