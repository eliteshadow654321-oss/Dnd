// Solo adventures: a generated dungeon, your chosen heroes at the entrance,
// and groups of monsters waiting in the rooms beyond, run by the AI.
import { generate } from '../public/js/shared/generator.js';
import { HEROES, MONSTERS, ENCOUNTERS } from '../public/js/shared/bestiary.js';
import { reachable, sideOf, alive, lineOfSight, gap } from '../public/js/shared/combat.js';
import { newId } from './rooms.js';
import { heroSheet } from '../public/js/shared/sheet.js';
import { spellByName } from '../public/js/shared/spells.js';

function openCells(map) {
  const out = [];
  for (let i = 0; i < map.floor.length; i++) if (map.floor[i] && map.floor[i] !== 7 && map.floor[i] !== 11 && !map.walls[i]) out.push({ x: i % map.w, y: Math.floor(i / map.w) });
  return out;
}

const statsFrom = (base) => ({
  size: base.size || 1, hp: base.hp, maxHp: base.hp, ac: base.ac, initMod: base.initMod || 0, speed: base.speed || 30,
  color: base.color, attacks: base.attacks.map((a) => ({ ...a, ...(a.uses !== undefined ? { maxUses: a.uses } : {}) })), tempHp: 0, conditions: [], img: null,
});

export function heroToken(key, owner) {
  const h = HEROES.find((x) => x.key === key);
  if (!h) return null;
  const sheet = heroSheet(key);
  // the ready-made heroes list their spells as text: put the ones we know on the spell list so they can be cast
  if (sheet?.spells && !sheet.spellList.length) {
    sheet.spellList = sheet.spells.split('\n').flatMap((l) => l.replace(/^[^:]*:/, '').split(','))
      .map((n) => spellByName(n.trim().replace(/’/g, "'"))?.name).filter(Boolean);
  }
  return { id: newId('t'), name: `${h.name} the ${h.title}`, kind: 'pc', owner, hidden: false, x: 0, y: 0, ...statsFrom(h), sight: 60, sheet };
}

export function monsterToken(name, extra = {}, more = []) {
  const m = more.find((x) => x.name === name) || MONSTERS.find((x) => x.name === name);
  if (!m) return null;
  return { id: newId('t'), name: m.name, kind: 'monster', owner: null, hidden: false, x: 0, y: 0, ...statsFrom(m), ...extra };
}

/** Build a solo scene: returns { map, tokens } */
export function buildSoloScene(heroKeys, owner, difficulty = 'normal', seed = Date.now()) {
  const map = generate('dungeon', 36, 26, seed);
  const cells = openCells(map);
  const stairs = map.props.find((p) => p.type === 'stairs');
  const start = stairs ? { x: stairs.x + 1, y: stairs.y } : cells[0];
  const tokens = {};
  const taken = new Set();
  const free = (x, y) => !taken.has(`${x},${y}`) && cells.some((c) => c.x === x && c.y === y);
  const place = (t, near, sizeCheck = 1) => {
    for (let r = 0; r < 8; r++)
      for (let dy = -r; dy <= r; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const x = near.x + dx;
          const y = near.y + dy;
          let ok = true;
          for (let sy = 0; sy < sizeCheck && ok; sy++) for (let sx = 0; sx < sizeCheck && ok; sx++) ok = free(x + sx, y + sy);
          if (!ok) continue;
          for (let sy = 0; sy < sizeCheck; sy++) for (let sx = 0; sx < sizeCheck; sx++) taken.add(`${x + sx},${y + sy}`);
          t.x = x;
          t.y = y;
          tokens[t.id] = t;
          return true;
        }
    return false;
  };
  const heroes = heroKeys.map((k) => heroToken(k, owner)).filter(Boolean);
  for (const h of heroes) place(h, start);

  // pick encounter spots far from the start, spread apart
  const probe = { id: 'probe', kind: 'pc', x: start.x, y: start.y, size: 1 };
  const r = reachable(map, probe, []);
  const byDist = cells.map((c) => ({ ...c, d: r.dist.get(c.y * map.w + c.x) ?? -1 })).filter((c) => c.d > 8).sort((a, b) => a.d - b.d);
  const spots = [];
  const wanted = 3;
  for (let k = 1; k <= wanted; k++) {
    const target = byDist[Math.floor((byDist.length - 1) * (k / wanted))];
    if (target && spots.every((s) => Math.max(Math.abs(s.x - target.x), Math.abs(s.y - target.y)) > 6)) spots.push(target);
  }
  const extra = Math.max(0, heroes.length - 1);
  const pool = [...ENCOUNTERS];
  const plan = [];
  spots.forEach((spot, n) => {
    const enc = pool.splice(Math.floor(((seed >>> (n * 3)) % 997) / 997 * pool.length), 1)[0] || ENCOUNTERS[0];
    const group = newId('g');
    const list = enc.groups.flatMap(([name, count]) => Array(count + (difficulty === 'hard' ? 1 : 0) + Math.floor(extra * (n === spots.length - 1 ? 1 : 0.5))).fill(name));
    if (n === spots.length - 1) list.push(heroes.length >= 3 ? 'Ogre' : 'Orc'); // a tougher final room
    plan.push({ spot, group, enc, list });
  });
  // number creatures across the whole dungeon so every name is unique
  const totals = {};
  for (const g of plan) for (const name of g.list) totals[name] = (totals[name] || 0) + 1;
  const counts = {};
  for (const g of plan) {
    for (const name of g.list) {
      const m = monsterToken(name, { group: g.group, groupName: g.enc.name });
      counts[name] = (counts[name] || 0) + 1;
      if (totals[name] > 1) m.name = `${name} ${counts[name]}`;
      place(m, g.spot, m.size);
    }
  }
  return { map, tokens, start };
}

/** If a hero has wandered into view of a monster group that isn't fighting yet, return that group's tokens. */
export function spottedGroup(scene) {
  const tokens = Object.values(scene.tokens);
  const heroes = tokens.filter((t) => sideOf(t) === 'party' && alive(t));
  for (const m of tokens) {
    if (sideOf(m) !== 'enemy' || !alive(m)) continue;
    for (const h of heroes) {
      if (gap(m, h) <= 8 && lineOfSight(scene.map, m, h)) {
        return tokens.filter((t) => sideOf(t) === 'enemy' && alive(t) && (m.group ? t.group === m.group : gap(t, m) <= 6));
      }
    }
  }
  return null;
}

/** Place new tokens on free floor squares as close as possible to `near`. Mutates and returns them. */
export function placeNear(map, existing, newTokens, near) {
  const taken = new Set();
  for (const t of existing) {
    const ts = Math.max(1, Math.round(t.size || 1));
    for (let dy = 0; dy < ts; dy++) for (let dx = 0; dx < ts; dx++) taken.add(`${t.x + dx},${t.y + dy}`);
  }
  const ok = (x, y) => {
    if (x < 0 || y < 0 || x >= map.w || y >= map.h || taken.has(`${x},${y}`)) return false;
    const i = y * map.w + x;
    if (map.walls[i] === 1 || map.floor[i] === 7 || map.floor[i] === 11) return false;
    return map.floor[i] !== 0 || !!map.bg;
  };
  const placed = [];
  for (const t of newTokens) {
    const s = Math.max(1, Math.round(t.size || 1));
    let done = false;
    for (let r = 0; r < 20 && !done; r++)
      for (let dy = -r; dy <= r && !done; dy++)
        for (let dx = -r; dx <= r && !done; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = Math.round(near.x) + dx;
          const y = Math.round(near.y) + dy;
          let fits = true;
          for (let sy = 0; sy < s && fits; sy++) for (let sx = 0; sx < s && fits; sx++) fits = ok(x + sx, y + sy);
          if (!fits) continue;
          for (let sy = 0; sy < s; sy++) for (let sx = 0; sx < s; sx++) taken.add(`${x + sx},${y + sy}`);
          t.x = x;
          t.y = y;
          placed.push(t);
          done = true;
        }
  }
  return placed;
}

/** Turn [[name, count], ...] into monster tokens, numbered so names stay unique on the scene. */
export function monstersFromList(list, existingTokens, more = []) {
  const out = [];
  const group = newId('g');
  for (const [name, count] of list) {
    const already = existingTokens.filter((t) => t.name === name || t.name.startsWith(`${name} `)).length;
    for (let k = 0; k < Math.min(20, count); k++) {
      const m = monsterToken(name, { group }, more);
      if (!m) continue;
      if (count > 1 || already) m.name = `${name} ${already + k + 1}`;
      out.push(m);
    }
  }
  return out;
}
