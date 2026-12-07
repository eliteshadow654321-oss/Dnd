// Combat bookkeeping the table usually forgets: saves for everyone in a spell's area,
// concentration checks when a caster is hurt, and effects that run out after some rounds.
// Pure functions: the server rolls the dice and sends the results to everyone.
import { roll as rollDice } from './dice.js';
import { cleanSheet, derive } from './sheet.js';

export const SAVE_ABILITIES = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const ABILITY_NAME = { str: 'Strength', dex: 'Dexterity', con: 'Constitution', int: 'Intelligence', wis: 'Wisdom', cha: 'Charisma' };

/** Is any square of this token inside the cells (indexes y * w + x)? */
export function tokenInCells(tk, cells, map) {
  const size = Math.max(1, Math.round(tk.size || 1));
  const set = cells instanceof Set ? cells : new Set(cells);
  for (let oy = 0; oy < size; oy++) for (let ox = 0; ox < size; ox++) if (set.has((Math.round(tk.y) + oy) * map.w + Math.round(tk.x) + ox)) return true;
  return false;
}

/** A token's saving throw bonus: from its sheet if it has one, else from its stat block, else a best guess. */
export function saveMod(tk, ab) {
  if (tk.sheet) {
    const s = cleanSheet(tk.sheet);
    if (s) return derive(s).saves[ab];
  }
  if (tk.saves && Number.isFinite(tk.saves[ab])) return tk.saves[ab];
  if (ab === 'dex' && Number.isFinite(tk.initMod)) return tk.initMod;
  return 0;
}

const AUTO_FAIL = { str: ['paralyzed', 'stunned', 'unconscious', 'petrified'], dex: ['paralyzed', 'stunned', 'unconscious', 'petrified'] };

/**
 * Everyone in the area rolls a save. opts: { save, dc, damage, half, condition, rounds, name }.
 * Mutates the tokens (hp, tempHp, conditions, effects) and returns one result line per token.
 */
export function resolveArea(tokens, opts, rollFn = rollDice) {
  const out = [];
  const dmgRoll = opts.damage ? rollFn(opts.damage) : null;
  for (const tk of tokens) {
    const mod = saveMod(tk, opts.save);
    const autoFail = (AUTO_FAIL[opts.save] || []).some((c) => (tk.conditions || []).includes(c));
    const r = autoFail ? null : rollFn(`1d20${mod >= 0 ? '+' : ''}${mod}`);
    const passed = !!r && r.total >= opts.dc;
    let dmg = 0;
    if (dmgRoll) dmg = passed ? (opts.half ? Math.floor(dmgRoll.total / 2) : 0) : dmgRoll.total;
    const before = tk.hp;
    if (dmg) takeDamage(tk, dmg);
    let cond = null;
    if (!passed && opts.condition) {
      tk.conditions = [...new Set([...(tk.conditions || []), opts.condition])];
      cond = opts.condition;
      if (opts.rounds) addEffect(tk, { name: opts.name || opts.condition, rounds: opts.rounds, condition: opts.condition });
    }
    out.push({ id: tk.id, name: tk.name, mod, roll: r, autoFail, passed, damage: dmg, before, condition: cond });
  }
  return { results: out, damageRoll: dmgRoll };
}

/** Take damage the 5e way: temporary hit points go first; player characters stop at 0. */
export function takeDamage(tk, amount) {
  const absorbed = Math.min(tk.tempHp || 0, amount);
  tk.tempHp = (tk.tempHp || 0) - absorbed;
  tk.hp -= amount - absorbed;
  if (tk.kind === 'pc') tk.hp = Math.max(0, tk.hp);
  if (tk.hp <= 0 && tk.kind === 'pc') tk.conditions = [...new Set([...(tk.conditions || []), 'unconscious'])];
}

// ---------------------------------------------------------------- concentration
/** Start concentrating on a spell. Returns the spell it replaced, if any. */
export function startConcentration(tk, spell, rounds) {
  const was = tk.concentration || null;
  if (was) dropConcentration(tk);
  tk.concentration = spell;
  tk.conditions = [...new Set([...(tk.conditions || []), 'concentrating'])];
  if (rounds) addEffect(tk, { name: spell, rounds, concentration: true });
  return was;
}

export function dropConcentration(tk) {
  const was = tk.concentration;
  tk.concentration = null;
  tk.conditions = (tk.conditions || []).filter((c) => c !== 'concentrating');
  tk.effects = (tk.effects || []).filter((e) => !e.concentration);
  return was;
}

/** After damage: a Constitution save, DC 10 or half the damage, whichever is higher. 0 hit points ends it outright. */
export function concentrationCheck(tk, damage, rollFn = rollDice) {
  if (!tk.concentration || damage <= 0) return null;
  const spell = tk.concentration;
  if (tk.hp <= 0) {
    dropConcentration(tk);
    return { spell, dc: 0, roll: null, kept: false, down: true };
  }
  const dc = Math.max(10, Math.floor(damage / 2));
  const mod = saveMod(tk, 'con');
  const r = rollFn(`1d20${mod >= 0 ? '+' : ''}${mod}`);
  const kept = r.total >= dc;
  if (!kept) dropConcentration(tk);
  return { spell, dc, roll: r, kept };
}

// ---------------------------------------------------------------- timed effects
let seq = 0;
/** Something that lasts some rounds: a spell, or a condition that ends on its own. */
export function addEffect(tk, { name, rounds, condition = null, concentration = false }) {
  tk.effects = (tk.effects || []).filter((e) => e.name !== name);
  tk.effects.push({ id: `e${Date.now().toString(36)}${(seq++).toString(36)}`, name: String(name).slice(0, 40), rounds: Math.max(1, Math.min(1000, Math.round(rounds))), ...(condition ? { condition } : {}), ...(concentration ? { concentration: true } : {}) });
  if (tk.effects.length > 12) tk.effects.shift();
}

/** At the start of a creature's turn its effects count down. Returns the ones that ended. */
export function tickEffects(tk) {
  const ended = [];
  const keep = [];
  for (const e of tk.effects || []) {
    const left = e.rounds - 1;
    if (left > 0) keep.push({ ...e, rounds: left });
    else ended.push(e);
  }
  tk.effects = keep;
  for (const e of ended) {
    if (e.condition && !keep.some((k) => k.condition === e.condition)) tk.conditions = (tk.conditions || []).filter((c) => c !== e.condition);
    if (e.concentration && tk.concentration === e.name) {
      tk.concentration = null;
      tk.conditions = (tk.conditions || []).filter((c) => c !== 'concentrating');
    }
  }
  return ended;
}

export function cleanEffects(list, conditions) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 12).map((e) => ({
    id: typeof e?.id === 'string' ? e.id.slice(0, 24) : `e${Math.random().toString(36).slice(2, 9)}`,
    name: typeof e?.name === 'string' ? e.name.slice(0, 40) : 'Effect',
    rounds: Math.max(1, Math.min(1000, Math.round(Number(e?.rounds) || 1))),
    ...(conditions.includes(e?.condition) ? { condition: e.condition } : {}),
    ...(e?.concentration ? { concentration: true } : {}),
  }));
}

/** "(concentration, 1 minute)" -> { concentration: true, rounds: 10 }. A round is 6 seconds. */
export function spellDuration(text) {
  const t = String(text || '');
  const concentration = /concentration/i.test(t);
  const m = /(\d+)\s*(round|minute|hour)s?/i.exec(t);
  let rounds = 0;
  if (m) rounds = Number(m[1]) * { round: 1, minute: 10, hour: 600 }[m[2].toLowerCase()];
  return { concentration, rounds };
}

/** What a spell's text says about its save: "Dex save", "3d6 fire (half on a success)". */
export function spellSave(spell) {
  const m = /\b(Str|Dex|Con|Int|Wis|Cha) save\b/.exec(spell?.text || '');
  if (!m) return null;
  return { save: m[1].toLowerCase(), half: /half/i.test(spell.text), damage: spell.roll && !spell.roll.heal && !spell.roll.attack ? spell.roll.dice : '' };
}
