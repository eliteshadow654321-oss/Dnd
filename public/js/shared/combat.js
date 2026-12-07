// Combat engine: movement around walls, attacks, and the tactical AI that runs
// monsters (and, in simulations, the party too). Pure functions over plain data
// so the server, the simulator and the tests all share one set of rules.
import { roll } from './dice.js';
import { WALL } from './map.js';

export const DEFAULT_ATTACK = { name: 'Strike', bonus: 3, damage: '1d6+1', range: 1 };
const SIGHT_BLOCK = new Set([WALL.WALL, WALL.DOOR]);
const NO_ACTION = new Set(['incapacitated', 'paralyzed', 'petrified', 'stunned', 'unconscious']);
const ATTACKER_DISADV = new Set(['blinded', 'frightened', 'poisoned', 'prone', 'restrained']);
const TARGET_ADV = new Set(['blinded', 'paralyzed', 'restrained', 'stunned', 'unconscious', 'petrified']);
const AUTO_CRIT = new Set(['paralyzed', 'unconscious']);

export function sideOf(t) {
  if (t.side) return t.side;
  if (t.kind === 'pc') return 'party';
  if (t.kind === 'monster') return 'enemy';
  return 'neutral';
}

export const alive = (t) => t.hp > 0;
const has = (t, c) => (t.conditions || []).includes(c);
const sizeOf = (t) => Math.max(1, Math.round(t.size || 1));
export const attacksOf = (t) => (Array.isArray(t.attacks) && t.attacks.length ? t.attacks : [DEFAULT_ATTACK]);
export const speedOf = (t) => Math.max(0, Math.floor((t.speed || 30) / 5));

/** Squares between two tokens' footprints (5e: diagonals count as 1). 1 = adjacent. */
export function gap(a, b, ax = a.x, ay = a.y) {
  const as = sizeOf(a);
  const bs = sizeOf(b);
  const dx = Math.max(0, ax - (b.x + bs - 1), b.x - (ax + as - 1));
  const dy = Math.max(0, ay - (b.y + bs - 1), b.y - (ay + as - 1));
  return Math.max(dx, dy);
}

// ------------------------------------------------------------------ map helpers
function walkableCell(map, x, y) {
  if (x < 0 || y < 0 || x >= map.w || y >= map.h) return false;
  const i = y * map.w + x;
  if (map.walls[i] === WALL.WALL) return false;
  const f = map.floor[i];
  if (f === 7 || f === 11) return false; // lava, deep water
  if (f === 0 && !map.bg) return false;
  return true;
}

function fits(map, x, y, s) {
  for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) if (!walkableCell(map, x + dx, y + dy)) return false;
  return true;
}

export function lineOfSight(map, a, b) {
  const ax = a.x + sizeOf(a) / 2;
  const ay = a.y + sizeOf(a) / 2;
  const bx = b.x + sizeOf(b) / 2;
  const by = b.y + sizeOf(b) / 2;
  const steps = Math.ceil(Math.hypot(bx - ax, by - ay) * 4);
  for (let k = 1; k < steps; k++) {
    const x = Math.floor(ax + ((bx - ax) * k) / steps);
    const y = Math.floor(ay + ((by - ay) * k) / steps);
    if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
    if (SIGHT_BLOCK.has(map.walls[y * map.w + x])) return false;
  }
  return true;
}

/**
 * Breadth-first search of every top-left position the mover can reach.
 * Allies can be passed through but not stopped on; enemies block.
 */
export function reachable(map, mover, tokens, maxSteps = 200) {
  const s = sizeOf(mover);
  const key = (x, y) => y * map.w + x;
  const occupied = new Map(); // cell -> token
  for (const t of tokens) {
    if (t.id === mover.id || !alive(t)) continue;
    const ts = sizeOf(t);
    for (let dy = 0; dy < ts; dy++) for (let dx = 0; dx < ts; dx++) occupied.set(key(t.x + dx, t.y + dy), t);
  }
  const mySide = sideOf(mover);
  const status = (x, y) => {
    // 0 = blocked, 1 = pass only, 2 = can stop
    if (!fits(map, x, y, s)) return 0;
    let stop = 2;
    for (let dy = 0; dy < s; dy++)
      for (let dx = 0; dx < s; dx++) {
        const o = occupied.get(key(x + dx, y + dy));
        if (!o) continue;
        if (sideOf(o) !== mySide && sideOf(o) !== 'neutral') return 0;
        stop = 1;
      }
    return stop;
  };
  const dist = new Map([[key(mover.x, mover.y), 0]]);
  const prev = new Map();
  const canStop = new Set([key(mover.x, mover.y)]);
  const queue = [[mover.x, mover.y]];
  for (let q = 0; q < queue.length; q++) {
    const [x, y] = queue[q];
    const d = dist.get(key(x, y));
    if (d >= maxSteps) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      const k = key(nx, ny);
      if (dist.has(k)) continue;
      if (dx && dy && (!status(x + dx, y) || !status(x, y + dy))) continue; // no cutting wall corners
      const st = status(nx, ny);
      if (!st) continue;
      dist.set(k, d + 1);
      prev.set(k, key(x, y));
      if (st === 2) canStop.add(k);
      queue.push([nx, ny]);
    }
  }
  const pathTo = (x, y) => {
    const out = [];
    let k = key(x, y);
    while (k !== undefined && k !== key(mover.x, mover.y)) {
      out.push({ x: k % map.w, y: Math.floor(k / map.w) });
      k = prev.get(k);
    }
    return out.reverse();
  };
  return { dist, canStop, pathTo, key };
}

// ------------------------------------------------------------------ dice helpers
function avgDamage(expr) {
  let total = 0;
  for (const m of String(expr).replace(/\s+/g, '').matchAll(/([+-]?)(\d*)d(\d+)|([+-]?)(\d+)/g)) {
    if (m[3]) total += (m[1] === '-' ? -1 : 1) * (Number(m[2] || 1) * (Number(m[3]) + 1)) / 2;
    else if (m[5]) total += (m[4] === '-' ? -1 : 1) * Number(m[5]);
  }
  return Math.max(1, total);
}

const doubleDice = (expr) => String(expr).replace(/(\d*)d(\d+)/g, (_, n, s) => `${2 * Number(n || 1)}d${s}`);

function hitChance(bonus, ac, adv) {
  const need = Math.min(20, Math.max(2, ac - bonus));
  const p = (21 - need) / 20;
  if (adv > 0) return 1 - (1 - p) ** 2;
  if (adv < 0) return p * p;
  return p;
}

function advantageFor(attacker, target, attack, tokens, map, ax, ay) {
  let adv = 0;
  let dis = 0;
  if ((attacker.conditions || []).some((c) => ATTACKER_DISADV.has(c))) dis++;
  if ((target.conditions || []).some((c) => TARGET_ADV.has(c))) adv++;
  if (has(target, 'invisible')) dis++;
  if (has(attacker, 'invisible')) adv++;
  const ranged = attack.range > 1;
  if (has(target, 'prone')) ranged ? dis++ : adv++;
  if (ranged) {
    const threatened = tokens.some((t) => alive(t) && sideOf(t) !== sideOf(attacker) && sideOf(t) !== 'neutral' && gap({ ...attacker, x: ax, y: ay }, t) <= 1);
    if (threatened) dis++;
  }
  return adv && dis ? 0 : adv ? 1 : dis ? -1 : 0;
}

// ------------------------------------------------------------------ planning
/**
 * Decide what a creature does this turn. Returns a plan the caller can execute
 * (or hand to an LLM as a list of options).
 */
export function planOptions(actor, tokens, map) {
  const foes = tokens.filter((t) => t.id !== actor.id && alive(t) && sideOf(t) !== sideOf(actor) && sideOf(t) !== 'neutral');
  const friends = tokens.filter((t) => sideOf(t) === sideOf(actor));
  const speed = has(actor, 'grappled') || has(actor, 'restrained') ? 0 : speedOf(actor);
  const r = reachable(map, actor, tokens);
  const stops = [...r.canStop].filter((k) => r.dist.get(k) <= speed).map((k) => ({ x: k % map.w, y: Math.floor(k / map.w), d: r.dist.get(k) }));
  const options = [];

  // healing
  for (const [ai, atk] of attacksOf(actor).entries()) {
    if (atk.kind !== 'heal' || !(atk.uses > 0)) continue;
    for (const ally of friends) {
      const frac = ally.maxHp ? ally.hp / ally.maxHp : 1;
      if (frac > 0.4) continue;
      const spot = bestSpot(stops, (p) => gap({ ...actor, x: p.x, y: p.y }, ally) <= atk.range && lineOfSight(map, { ...actor, x: p.x, y: p.y }, ally));
      if (!spot) continue;
      const urgency = ally.hp <= 0 ? 3 : 1.5 - frac;
      options.push({ kind: 'heal', attackIndex: ai, targetId: ally.id, to: spot, score: avgDamage(atk.damage) * urgency * 2, label: `${atk.name} on ${ally.name}` });
    }
  }

  // attacks
  for (const [ai, atk] of attacksOf(actor).entries()) {
    if (atk.kind === 'heal' || (atk.uses !== undefined && atk.uses <= 0)) continue;
    for (const foe of foes) {
      const spot = bestSpot(stops, (p) => {
        const g = gap({ ...actor, x: p.x, y: p.y }, foe);
        if (g > atk.range) return false;
        return atk.range <= 1 || lineOfSight(map, { ...actor, x: p.x, y: p.y }, foe);
      }, (p) => {
        // ranged attackers prefer not to stand next to enemies
        if (atk.range <= 1) return p.d;
        const threatened = foes.some((f) => gap({ ...actor, x: p.x, y: p.y }, f) <= 1);
        return p.d + (threatened ? 20 : 0);
      });
      if (!spot) continue;
      const adv = advantageFor(actor, foe, atk, tokens, map, spot.x, spot.y);
      const count = atk.count || 1;
      const expected = hitChance(atk.bonus, foe.ac || 10, adv) * avgDamage(atk.damage) * count;
      const effectiveHp = Math.max(1, foe.hp + (foe.tempHp || 0));
      let score = expected;
      if (expected >= effectiveHp) score *= 1.6; // finish them off
      score *= 1 + 0.5 * (1 - Math.min(1, effectiveHp / Math.max(1, foe.maxHp || effectiveHp))); // focus the wounded
      if (foe.hp <= 0) score *= 0.1; // don't beat a downed hero (usually)
      score -= spot.d * 0.05;
      options.push({ kind: 'attack', attackIndex: ai, targetId: foe.id, to: spot, adv, score, label: `${atk.name} → ${foe.name}` });
    }
  }

  // run away when it's hopeless (monsters only, not mindless undead)
  const allies = tokens.filter((t) => sideOf(t) === sideOf(actor) && t.id !== actor.id);
  const fallen = allies.filter((t) => !alive(t)).length;
  const bravery = /skeleton|zombie|undead|golem/i.test(actor.name) ? 0 : 1;
  if (bravery && sideOf(actor) === 'enemy' && actor.maxHp && actor.hp / actor.maxHp <= 0.25 && fallen >= allies.length / 2 && stops.length > 1 && foes.length) {
    const far = stops.reduce((best, p) => {
      const d = Math.min(...foes.map((f) => gap({ ...actor, x: p.x, y: p.y }, f)));
      return d > best.score ? { p, score: d } : best;
    }, { p: null, score: -1 });
    if (far.p) options.push({ kind: 'flee', to: far.p, score: 6, label: 'Flee' });
  }

  // nothing in reach: close the distance toward the most tempting target
  if (!options.some((o) => o.kind === 'attack') && foes.length && speed > 0) {
    let best = null;
    for (const foe of foes) {
      // walk toward any square next to the foe, using the full (unlimited) search
      let goal = null;
      for (const k of r.canStop) {
        const p = { x: k % map.w, y: Math.floor(k / map.w) };
        if (gap({ ...actor, x: p.x, y: p.y }, foe) <= 1) {
          const d = r.dist.get(k);
          if (!goal || d < goal.d) goal = { ...p, d };
        }
      }
      if (!goal) continue;
      const weight = goal.d - (foe.maxHp ? (1 - foe.hp / foe.maxHp) * 3 : 0);
      if (!best || weight < best.weight) best = { foe, goal, weight };
    }
    if (best) {
      const path = r.pathTo(best.goal.x, best.goal.y);
      // stop at the furthest square within speed we can actually stand on
      let to = null;
      for (let k = Math.min(speed, path.length) - 1; k >= 0; k--) {
        if (r.canStop.has(r.key(path[k].x, path[k].y))) {
          to = { ...path[k], d: k + 1 };
          break;
        }
      }
      if (to) options.push({ kind: 'advance', targetId: best.foe.id, to, score: 0.5, label: `Move toward ${best.foe.name}` });
    }
  }

  options.push({ kind: 'hold', to: { x: actor.x, y: actor.y, d: 0 }, score: 0, label: 'Hold position' });
  options.sort((a, b) => b.score - a.score);
  return { options, reach: r };
}

function bestSpot(stops, ok, cost = (p) => p.d) {
  let best = null;
  let bestCost = Infinity;
  for (const p of stops) {
    if (!ok(p)) continue;
    const c = cost(p);
    if (c < bestCost) {
      best = p;
      bestCost = c;
    }
  }
  return best;
}

// ------------------------------------------------------------------ resolution
/** Roll one attack (or heal) and apply it. Returns an event describing what happened. */
export function resolveAttack(attacker, target, attack, tokens, map, rng) {
  if (attack.kind === 'heal') {
    const r = roll(attack.damage, rng);
    const before = target.hp;
    target.hp = Math.min(target.maxHp || 9999, Math.max(0, target.hp) + r.total);
    if (target.hp > 0) target.conditions = (target.conditions || []).filter((c) => c !== 'unconscious');
    attack.uses = (attack.uses || 1) - 1;
    return { type: 'heal', attackerId: attacker.id, targetId: target.id, name: attack.name, amount: target.hp - Math.max(0, before), roll: r, revived: before <= 0 && target.hp > 0 };
  }
  const adv = advantageFor(attacker, target, attack, tokens, map, attacker.x, attacker.y);
  const expr = `${adv > 0 ? '2d20kh1' : adv < 0 ? '2d20kl1' : '1d20'}${attack.bonus >= 0 ? '+' : ''}${attack.bonus}`;
  const toHit = roll(expr, rng);
  const natural = toHit.detail[0].rolls.find((x) => x.kept).value;
  let crit = natural === 20;
  const hit = natural !== 1 && (crit || toHit.total >= (target.ac || 10));
  if (hit && attack.range <= 1 && gap(attacker, target) <= 1 && (target.conditions || []).some((c) => AUTO_CRIT.has(c))) crit = true;
  const ev = { type: 'attack', attackerId: attacker.id, targetId: target.id, name: attack.name, toHit, adv, hit, crit, natural, damage: 0 };
  if (hit) {
    const dmg = roll(crit ? doubleDice(attack.damage) : attack.damage, rng);
    let amount = Math.max(1, dmg.total);
    ev.dmgRoll = dmg;
    const absorbed = Math.min(target.tempHp || 0, amount);
    target.tempHp = (target.tempHp || 0) - absorbed;
    amount -= absorbed;
    const wasUp = target.hp > 0;
    if (target.hp <= 0 && sideOf(target) === 'party') {
      ev.deathSaveFail = crit ? 2 : 1;
    }
    target.hp -= amount;
    if (sideOf(target) === 'party') target.hp = Math.max(0, target.hp);
    ev.damage = absorbed + amount;
    if (wasUp && target.hp <= 0) {
      ev.downed = true;
      if (sideOf(target) === 'party') target.conditions = [...new Set([...(target.conditions || []), 'unconscious'])];
    }
  }
  return ev;
}

/**
 * Run one creature's whole turn. Mutates tokens. `choose` can override the
 * built-in pick (that's where a smarter brain plugs in).
 */
export function runTurn(actor, tokens, map, rng = undefined, choose = null) {
  const events = [];
  if (!alive(actor) || (actor.conditions || []).some((c) => NO_ACTION.has(c))) {
    events.push({ type: 'skip', actorId: actor.id, reason: alive(actor) ? 'incapacitated' : 'down' });
    return events;
  }
  const { options, reach } = planOptions(actor, tokens, map);
  const plan = (choose && choose(options)) || options[0];
  if (plan.to && (plan.to.x !== actor.x || plan.to.y !== actor.y)) {
    const path = reach.pathTo(plan.to.x, plan.to.y);
    actor.x = plan.to.x;
    actor.y = plan.to.y;
    events.push({ type: 'move', actorId: actor.id, path, flee: plan.kind === 'flee' });
  }
  if (plan.kind === 'attack' || plan.kind === 'heal') {
    const target = tokens.find((t) => t.id === plan.targetId);
    const attack = attacksOf(actor)[plan.attackIndex];
    if (plan.kind === 'attack' && attack.uses !== undefined) attack.uses -= 1;
    for (let n = 0; n < (attack.count || 1); n++) {
      if (!target || (plan.kind === 'attack' && !alive(target) && sideOf(target) !== 'party')) break;
      events.push(resolveAttack(actor, target, attack, tokens, map, rng));
      if (plan.kind === 'heal') break;
    }
  } else if (plan.kind === 'hold') {
    events.push({ type: 'hold', actorId: actor.id });
  }
  if (plan.narration) events.push({ type: 'say', actorId: actor.id, text: plan.narration });
  return events;
}

// ------------------------------------------------------------------ narration
const pick = (arr, n) => arr[Math.abs(n) % arr.length];
export function narrate(ev, byId) {
  const a = byId(ev.attackerId || ev.actorId);
  const t = byId(ev.targetId);
  const seed = Math.floor((ev.toHit?.total || 0) + (ev.damage || 0) + (a?.name?.length || 0));
  switch (ev.type) {
    case 'move':
      return ev.flee ? `${a.name} breaks and runs!` : null;
    case 'attack': {
      if (!ev.hit) return pick([`${a.name}'s ${ev.name} misses ${t.name}.`, `${t.name} dodges ${a.name}'s ${ev.name}.`, `${a.name} swings at ${t.name} — and misses.`], seed);
      const how = ev.crit ? 'lands a critical hit on' : pick(['hits', 'strikes', 'catches'], seed);
      let s = `${a.name} ${how} ${t.name} with ${ev.name} for ${ev.damage} damage.`;
      if (ev.downed) s += sideOf(t) === 'party' ? ` ${t.name} falls unconscious!` : ` ${t.name} is defeated!`;
      return s;
    }
    case 'heal':
      return `${a.name} casts ${ev.name} on ${t.name}, restoring ${ev.amount} HP.${ev.revived ? ` ${t.name} is back on their feet!` : ''}`;
    case 'hold':
      return `${a.name} holds its position.`;
    case 'skip':
      return ev.reason === 'down' ? null : `${a.name} can't act this turn.`;
    case 'say':
      return ev.text;
    default:
      return null;
  }
}

// ------------------------------------------------------------------ simulation
export function rollInitiative(tokens, rng) {
  return tokens
    .map((t) => ({ id: t.id, value: roll(`1d20${(t.initMod || 0) >= 0 ? '+' : ''}${t.initMod || 0}`, rng).total + (t.initMod || 0) / 100 }))
    .sort((a, b) => b.value - a.value)
    .map((e) => e.id);
}

export function fightOver(tokens) {
  const party = tokens.filter((t) => sideOf(t) === 'party');
  const enemy = tokens.filter((t) => sideOf(t) === 'enemy');
  if (!party.length || !enemy.length) return 'none';
  if (!enemy.some(alive)) return 'party';
  if (!party.some(alive)) return 'enemy';
  return null;
}

/** Fight it out to the end with AI on both sides. */
export function simulateOnce(startTokens, map, rng, maxRounds = 30) {
  const tokens = startTokens.map((t) => ({ ...t, conditions: [...(t.conditions || [])], attacks: attacksOf(t).map((a) => ({ ...a })) }));
  const order = rollInitiative(tokens.filter((t) => sideOf(t) !== 'neutral'), rng);
  const byId = (id) => tokens.find((t) => t.id === id);
  let round = 1;
  for (; round <= maxRounds; round++) {
    for (const id of order) {
      const t = byId(id);
      runTurn(t, tokens, map, rng);
      if (fightOver(tokens)) break;
    }
    if (fightOver(tokens)) break;
  }
  return { winner: fightOver(tokens) || 'stalemate', rounds: Math.min(round, maxRounds), tokens };
}

export function simulate(startTokens, map, runs = 200, rng = undefined, timeBudgetMs = 2500) {
  const fighters = startTokens.filter((t) => sideOf(t) !== 'neutral' && alive(t));
  const party = fighters.filter((t) => sideOf(t) === 'party');
  const enemies = fighters.filter((t) => sideOf(t) === 'enemy');
  if (!party.length || !enemies.length) return { error: 'Put at least one player character and one monster on the map first.' };
  const downs = Object.fromEntries(party.map((t) => [t.id, 0]));
  let partyWins = 0;
  let rounds = 0;
  let hpLeft = 0;
  let kills = 0;
  const partyMax = party.reduce((s, t) => s + (t.maxHp || t.hp), 0);
  const started = Date.now();
  let n = 0;
  for (; n < runs; n++) {
    if (n >= 20 && Date.now() - started > timeBudgetMs) break; // keep the server responsive
    const res = simulateOnce(fighters, map, rng);
    if (res.winner === 'party') partyWins++;
    rounds += res.rounds;
    for (const t of res.tokens) {
      if (sideOf(t) === 'party') {
        if (t.hp <= 0) downs[t.id]++;
        hpLeft += Math.max(0, t.hp);
      } else if (!alive(t)) kills++;
    }
  }
  runs = n;
  const winRate = partyWins / runs;
  const hpFrac = hpLeft / runs / Math.max(1, partyMax);
  const downRate = Object.values(downs).reduce((s, v) => s + v, 0) / runs / party.length;
  let verdict;
  if (winRate < 0.6 || downRate > 0.5) verdict = 'Deadly';
  else if (winRate < 0.85 || hpFrac < 0.35 || downRate > 0.25) verdict = 'Hard';
  else if (hpFrac < 0.65 || downRate > 0.05) verdict = 'Medium';
  else verdict = 'Easy';
  return {
    runs,
    winRate,
    avgRounds: rounds / runs,
    partyHpLeft: hpFrac,
    enemiesKilled: kills / runs / enemies.length,
    downs: party.map((t) => ({ id: t.id, name: t.name, rate: downs[t.id] / runs })),
    verdict,
  };
}
