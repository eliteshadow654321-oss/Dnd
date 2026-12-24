// Between-fights rules: casting from the spellbook, short and long rests, and death saves.
// Pure functions: the server rolls the dice and applies the patch, so everyone sees a fair result.
import { roll as rollDice } from './dice.js';
import { abilityMod, profForLevel, cleanSheet } from './sheet.js';
import { CLASSES, abilityFor, classParts, slotsFor } from './builder.js';
import { spellByName, castDice } from './spells.js';

const ORD = (n) => `${n}${['st', 'nd', 'rd'][n - 1] || 'th'}`;

/** The class a sheet belongs to, from the builder key or the class name typed on the sheet. */
export function classOf(sheet) {
  if (!sheet) return null;
  const name = String(sheet.cls || '').toLowerCase();
  return CLASSES.find((c) => c.key === sheet.classKey) || CLASSES.find((c) => name.includes(c.name.toLowerCase())) || null;
}

export const hitDieOf = (sheet) => classOf(sheet)?.hitDie || 8;
/** Hit dice not spent yet, biggest first: [10, 10, 6] for a fighter 2 / wizard 1. */
export function hitDicePool(sheet) {
  const parts = sheet?.classes?.length > 1 ? classParts(sheet) : [];
  const all = parts.length ? parts.flatMap((p) => Array(p.lv).fill(p.cls.hitDie)).sort((a, b) => b - a) : Array(sheet?.level || 1).fill(hitDieOf(sheet));
  return all.slice(sheet?.hitDiceUsed || 0);
}
export const hitDiceLeft = (sheet) => Math.max(0, (sheet?.level || 1) - (sheet?.hitDiceUsed || 0));

/**
 * Cast a spell from the list. slot: the slot level to spend (lowest free one that fits if left out).
 * Returns { sheet, slot, spell, rolls: [{expr, label}], text } or { error }.
 */
export function castSpell(token, name, slot) {
  const sheet = cleanSheet(token.sheet);
  const spell = spellByName(name);
  if (!sheet || !spell) return { error: 'That spell isn’t one Emberhold knows.' };
  if (!sheet.spellList.some((n) => n.toLowerCase() === spell.name.toLowerCase())) return { error: `${spell.name} isn’t on this character’s spell list.` };
  const mods = abilityMod(sheet.abilities[sheet.spellAbility && abilityFor(sheet, spell)] || 10);
  const mod = sheet.spellAbility ? mods : 0;
  let used = 0;
  if (spell.level > 0) {
    // a warlock's 6th to 9th level slots are Mystic Arcanum: only for the spell of that very level
    const casters = classParts(sheet).filter((p) => p.cls.caster !== 'none');
    const pact = (casters.length ? casters.every((p) => p.cls.caster === 'pact') : classOf(sheet)?.caster === 'pact');
    const free = (i) => sheet.slots[i] && sheet.slots[i].used < sheet.slots[i].max && !(pact && i > 4 && i !== spell.level - 1);
    let i = slot ? slot - 1 : -1;
    if (slot && (slot < spell.level || !free(i))) return { error: `No ${ORD(slot)}-level slot left for ${spell.name}.` };
    if (!slot) for (let k = spell.level - 1; k < 9; k++) if (free(k)) { i = k; break; }
    if (i < 0) return { error: `No spell slots left for ${spell.name}. A rest will bring them back.` };
    sheet.slots[i].used += 1;
    used = i + 1;
  }
  const rolls = [];
  const r = spell.roll;
  if (r?.attack) rolls.push({ expr: `1d20+${mod + profForLevel(sheet.level)}`.replace('+-', '-'), label: `${spell.name}: spell attack` });
  const dice = castDice(spell, sheet.level, mod);
  if (dice) {
    // casting with a bigger slot adds the spell's extra dice for each level above
    let expr = dice;
    if (spell.level > 0 && used > spell.level && r.up) expr = addDice(expr, r.up, used - spell.level);
    const times = r.beams ? (sheet.level >= 17 ? 4 : sheet.level >= 11 ? 3 : sheet.level >= 5 ? 2 : 1) : r.times || 1;
    for (let k = 0; k < Math.min(times, 4); k++) rolls.push({ expr, label: `${spell.name}: ${r.heal ? 'healing' : /^Roll /.test(spell.text) ? 'roll' : 'damage'}${times > 1 ? ` ${k + 1}` : ''}` });
  }
  const dc = sheet.spellAbility ? 8 + profForLevel(sheet.level) + mod : null;
  const save = /\b(Str|Dex|Con|Int|Wis|Cha) save\b/.exec(spell.text);
  const text = `casts ${spell.name}${used ? ` with a ${ORD(used)}-level slot` : ''}. ${spell.text}${save && dc ? ` (DC ${dc})` : ''}`;
  return { sheet, slot: used, spell, rolls, text };
}

// '3d6' + ('1d6' x 2) -> '5d6'; mixed dice are appended instead
function addDice(expr, up, times) {
  const m = /^(\d+)d(\d+)(.*)$/.exec(expr);
  const u = /^(\d+)d(\d+)$/.exec(up);
  if (m && u && m[2] === u[2]) return `${Number(m[1]) + Number(u[1]) * times}d${m[2]}${m[3]}`;
  return `${expr}+${Number(u?.[1] || 1) * times}d${u?.[2] || 6}`;
}

/** Short rest: spend hit dice to heal. Warlock slots come back. rollFn(expr) -> { total } */
export function shortRest(token, spend, rollFn = rollDice) {
  const sheet = cleanSheet(token.sheet);
  if (!sheet) return { error: 'This token has no character sheet.' };
  const n = Math.max(0, Math.min(hitDiceLeft(sheet), Math.round(Number(spend) || 0)));
  const dice = hitDicePool(sheet).slice(0, n);
  const con = abilityMod(sheet.abilities.con);
  const lines = [];
  let healed = 0;
  const results = [];
  for (let i = 0; i < n; i++) {
    const r = rollFn(`1d${dice[i]}`);
    results.push(r);
    healed += Math.max(0, r.total + con);
  }
  sheet.hitDiceUsed += n;
  const maxHp = token.maxHp || 0;
  const hp = Math.min(maxHp, Math.max(0, token.hp || 0) + healed);
  if (n) lines.push(`spent ${n} hit ${n === 1 ? 'die' : 'dice'} (${[...new Set(dice)].map((d) => `d${d}`).join(', ')} ${con >= 0 ? '+' : ''}${con} each) and got back ${hp - Math.max(0, token.hp || 0)} hit points`);
  const warlock = classParts(sheet).find((p) => p.cls.caster === 'pact') || (classOf(sheet)?.caster === 'pact' ? { cls: classOf(sheet), lv: sheet.level } : null);
  // pact slots come back; slots from another class, and Mystic Arcanum, wait for a long rest
  const pact = warlock ? slotsFor(warlock.cls, warlock.lv).slice(0, 5).map((s) => s.max) : [];
  if (pact.some((m, i) => m && sheet.slots[i].used)) {
    pact.forEach((m, i) => (sheet.slots[i].used = Math.max(0, sheet.slots[i].used - m)));
    lines.push('pact magic slots are back');
  }
  const attacks = (token.attacks || []).map((a) => (a.maxUses && a.recharge === 'short' ? { ...a, uses: a.maxUses } : a));
  return { patch: { hp, sheet, attacks }, results, text: `takes a short rest${lines.length ? `: ${lines.join('; ')}` : ''}. ${hitDiceLeft(sheet)} of ${sheet.level} hit dice left.` };
}

/** Long rest: full hit points, every slot and limited use back, half the hit dice back. */
export function longRest(token) {
  const sheet = cleanSheet(token.sheet);
  if (!sheet) return { error: 'This token has no character sheet.' };
  const back = Math.min(sheet.hitDiceUsed, Math.max(1, Math.floor(sheet.level / 2)));
  sheet.hitDiceUsed -= back;
  sheet.slots.forEach((s) => (s.used = 0));
  sheet.death = { s: 0, f: 0 };
  const attacks = (token.attacks || []).map((a) => (a.maxUses ? { ...a, uses: a.maxUses } : a));
  return {
    patch: { hp: token.maxHp || token.hp, tempHp: 0, sheet, attacks },
    text: `takes a long rest: full hit points, spell slots and abilities are back${back ? `, and ${back} hit ${back === 1 ? 'die' : 'dice'}` : ''}.`,
  };
}

/** A death saving throw at 0 hit points. d20: the number rolled. */
export function deathSave(token, d20) {
  const sheet = cleanSheet(token.sheet) || null;
  const death = { ...(sheet?.death || { s: 0, f: 0 }) };
  let text;
  let hp = token.hp;
  if (d20 === 20) {
    hp = 1;
    death.s = 0;
    death.f = 0;
    text = 'rolls a 20 on a death save and wakes up with 1 hit point!';
  } else {
    if (d20 === 1) death.f += 2;
    else if (d20 >= 10) death.s += 1;
    else death.f += 1;
    death.s = Math.min(3, death.s);
    death.f = Math.min(3, death.f);
    if (death.f >= 3) text = 'fails a third death save and dies.';
    else if (death.s >= 3) text = 'is stable: no more death saves, still at 0 hit points.';
    else text = `${d20 >= 10 ? 'passes' : 'fails'} a death save${d20 === 1 ? ' (a 1 counts twice)' : ''}: ${death.s} passed, ${death.f} failed.`;
  }
  const patch = { hp };
  if (sheet) patch.sheet = { ...sheet, death };
  return { patch, text, dead: death.f >= 3, stable: death.s >= 3 };
}
