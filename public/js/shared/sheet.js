// Character sheets: abilities, saves, skills, spell slots and notes, with the
// math done for you. Shared so the server can validate what it stores.
import { cleanFeats, featSum } from './feats.js';
export const ABILITIES = [
  { key: 'str', name: 'Strength' },
  { key: 'dex', name: 'Dexterity' },
  { key: 'con', name: 'Constitution' },
  { key: 'int', name: 'Intelligence' },
  { key: 'wis', name: 'Wisdom' },
  { key: 'cha', name: 'Charisma' },
];

export const SKILLS = [
  ['acrobatics', 'Acrobatics', 'dex'], ['animal', 'Animal Handling', 'wis'], ['arcana', 'Arcana', 'int'],
  ['athletics', 'Athletics', 'str'], ['deception', 'Deception', 'cha'], ['history', 'History', 'int'],
  ['insight', 'Insight', 'wis'], ['intimidation', 'Intimidation', 'cha'], ['investigation', 'Investigation', 'int'],
  ['medicine', 'Medicine', 'wis'], ['nature', 'Nature', 'int'], ['perception', 'Perception', 'wis'],
  ['performance', 'Performance', 'cha'], ['persuasion', 'Persuasion', 'cha'], ['religion', 'Religion', 'int'],
  ['sleight', 'Sleight of Hand', 'dex'], ['stealth', 'Stealth', 'dex'], ['survival', 'Survival', 'wis'],
].map(([key, name, ability]) => ({ key, name, ability }));

const SKILL_KEYS = new Set(SKILLS.map((s) => s.key));
const AB_KEYS = ABILITIES.map((a) => a.key);

export const abilityMod = (score) => Math.floor(((Number(score) || 10) - 10) / 2);
export const profForLevel = (level) => 2 + Math.floor((Math.max(1, Math.min(20, level || 1)) - 1) / 4);
export const signed = (n) => (n >= 0 ? `+${n}` : `${n}`);

/** Who they are, and how long each part may be. */
export const BIO = { alignment: 40, faith: 60, age: 30, height: 30, look: 300, personality: 300, ideal: 300, bond: 300, flaw: 300, backstory: 4000 };

export function blankSheet() {
  return {
    cls: '', race: '', level: 1,
    abilities: { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 },
    saves: [], skills: {},
    slots: Array.from({ length: 9 }, () => ({ max: 0, used: 0 })),
    spellAbility: '',
    features: '', spells: '', inventory: '', notes: '', bio: Object.fromEntries(Object.keys(BIO).map((k) => [k, ''])),
    spellList: [], hitDiceUsed: 0, death: { s: 0, f: 0 }, coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
  };
}

const int = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};
const text = (v, max) => (typeof v === 'string' ? v.slice(0, max) : '');

export function cleanSheet(s) {
  if (!s || typeof s !== 'object') return null;
  const out = blankSheet();
  out.cls = text(s.cls, 60).trim();
  out.race = text(s.race, 30).trim();
  out.level = int(s.level, 1, 20, 1);
  for (const k of AB_KEYS) out.abilities[k] = int(s.abilities?.[k], 1, 30, 10);
  out.saves = Array.isArray(s.saves) ? [...new Set(s.saves.filter((k) => AB_KEYS.includes(k)))] : [];
  if (s.skills && typeof s.skills === 'object') {
    for (const [k, v] of Object.entries(s.skills)) if (SKILL_KEYS.has(k) && (v === 1 || v === 2)) out.skills[k] = v;
  }
  if (Array.isArray(s.slots)) {
    out.slots = out.slots.map((_, i) => {
      const max = int(s.slots[i]?.max, 0, 9, 0);
      return { max, used: int(s.slots[i]?.used, 0, max, 0) };
    });
  }
  out.spellAbility = AB_KEYS.includes(s.spellAbility) ? s.spellAbility : '';
  out.features = text(s.features, 8000);
  out.spells = text(s.spells, 4000);
  out.inventory = text(s.inventory, 4000);
  out.notes = text(s.notes, 4000);
  for (const [k, max] of Object.entries(BIO)) out.bio[k] = text(s.bio?.[k], max);
  // spells the character knows or has prepared (names from the spell list)
  if (Array.isArray(s.spellList)) {
    const seen = new Set();
    out.spellList = s.spellList.filter((n) => typeof n === 'string' && n.trim() && n.length <= 60)
      .map((n) => n.trim()).filter((n) => !seen.has(n.toLowerCase()) && seen.add(n.toLowerCase())).slice(0, 120);
  }
  out.hitDiceUsed = int(s.hitDiceUsed, 0, out.level, 0);
  out.death = { s: int(s.death?.s, 0, 3, 0), f: int(s.death?.f, 0, 3, 0) };
  for (const k of Object.keys(out.coins)) out.coins[k] = int(s.coins?.[k], 0, 9_999_999, 0);
  // set by the character builder, so level-up knows the class and ancestry
  if (typeof s.classKey === 'string' && /^[a-z-]{1,30}$/.test(s.classKey)) out.classKey = s.classKey;
  if (typeof s.subclassKey === 'string' && /^[a-z-]{1,30}$/.test(s.subclassKey)) out.subclassKey = s.subclassKey;
  if (text(s.subclass, 90).trim()) out.subclass = text(s.subclass, 90).trim();
  if (typeof s.ancestryKey === 'string' && /^[a-z0-9-]{1,30}$/.test(s.ancestryKey)) out.ancestryKey = s.ancestryKey;
  if (Number.isInteger(s.kit) && s.kit >= 0 && s.kit < 6) out.kit = s.kit;
  if (s.rules === '2024') out.rules = '2024';
  // more than one class: each with its own level and subclass, first class first
  if (Array.isArray(s.classes) && s.classes.length > 1) {
    out.classes = s.classes.slice(0, 3).filter((c) => /^[a-z-]{1,30}$/.test(c?.key || '')).map((c) => ({ key: c.key, lv: int(c.lv, 1, 20, 1), ...(/^[a-z-]{1,30}$/.test(c.sub || '') ? { sub: c.sub } : {}) }));
  }
  const feats = cleanFeats(s.feats);
  if (feats.length) out.feats = feats;
  if (typeof s.style === 'string' && s.style.length < 40 && s.style) out.style = s.style;
  // what they carry. Known things by key, anything else by name
  if (Array.isArray(s.items)) {
    out.items = s.items.filter((i) => i && (/^[A-Za-z0-9-]{1,40}$/.test(i.k || '') || text(i.name, 60).trim())).slice(0, 80).map((i) => ({
      ...(/^[A-Za-z0-9-]{1,40}$/.test(i.k || '') ? { k: i.k } : {}), ...(text(i.name, 60).trim() ? { name: text(i.name, 60).trim() } : {}), n: int(i.n, 1, 999, 1), ...(i.on ? { on: true } : {}), ...(int(i.plus, 0, 3, 0) ? { plus: int(i.plus, 0, 3, 0) } : {}),
      ...(text(i.text, 400).trim() ? { text: text(i.text, 400).trim() } : {}), ...(Number(i.wt) > 0 ? { wt: Math.min(999, Math.round(Number(i.wt) * 10) / 10) } : {}),
    }));
  }
  return out;
}

/** Every derived number a sheet shows. */
export function derive(sheet) {
  const prof = profForLevel(sheet.level);
  const mods = Object.fromEntries(AB_KEYS.map((k) => [k, abilityMod(sheet.abilities[k])]));
  const saves = Object.fromEntries(AB_KEYS.map((k) => [k, mods[k] + (sheet.saves.includes(k) ? prof : 0)]));
  const skills = Object.fromEntries(SKILLS.map((s) => [s.key, mods[s.ability] + prof * (sheet.skills[s.key] || 0)]));
  const spellMod = sheet.spellAbility ? mods[sheet.spellAbility] : null;
  return {
    prof, mods, saves, skills,
    passivePerception: 10 + skills.perception + featSum(sheet.feats, 'passive'),
    spellDC: spellMod === null ? null : 8 + prof + spellMod,
    spellAttack: spellMod === null ? null : prof + spellMod,
  };
}

// Starting sheets for the ready-made solo heroes (level 3)
export const HERO_SHEETS = {
  fighter: { cls: 'Fighter', race: 'Human', level: 3, abilities: { str: 16, dex: 12, con: 15, int: 10, wis: 12, cha: 10 }, saves: ['str', 'con'], skills: { athletics: 1, perception: 1, intimidation: 1 },
    features: 'Second Wind: bonus action, heal 1d10 + 3 once per short rest.\nAction Surge: one extra action once per short rest.\nFighting style: Defense (+1 AC in armor).', inventory: 'Chain mail, shield, longsword, 4 javelins, explorer’s pack, 10 gp' },
  rogue: { cls: 'Rogue', race: 'Halfling', level: 3, abilities: { str: 8, dex: 17, con: 14, int: 12, wis: 13, cha: 12 }, saves: ['dex', 'int'], skills: { stealth: 2, acrobatics: 1, perception: 2, sleight: 1, investigation: 1, deception: 1 },
    features: 'Sneak Attack: +2d6 once per turn with advantage or an ally next to the target.\nCunning Action: Dash, Disengage or Hide as a bonus action.\nLucky: reroll natural 1s.', inventory: 'Leather armor, shortbow and 20 arrows, shortsword, thieves’ tools, 15 gp' },
  cleric: { cls: 'Cleric', race: 'Dwarf', level: 3, abilities: { str: 14, dex: 10, con: 14, int: 10, wis: 16, cha: 12 }, saves: ['wis', 'cha'], skills: { medicine: 1, religion: 1, insight: 1 }, spellAbility: 'wis',
    slots: [{ max: 4, used: 0 }, { max: 2, used: 0 }], features: 'Channel Divinity: Turn Undead.\nDarkvision 60 ft.', spells: 'Cantrips: sacred flame, guidance, light\n1st: cure wounds, bless, healing word, shield of faith\n2nd: spiritual weapon, lesser restoration', inventory: 'Scale mail, shield, mace, holy symbol, 10 gp' },
  wizard: { cls: 'Wizard', race: 'Elf', level: 3, abilities: { str: 8, dex: 14, con: 13, int: 17, wis: 12, cha: 10 }, saves: ['int', 'wis'], skills: { arcana: 1, history: 1, investigation: 1, perception: 1 }, spellAbility: 'int',
    slots: [{ max: 4, used: 0 }, { max: 2, used: 0 }], features: 'Arcane Recovery: regain 2 levels of slots on a short rest, once a day.\nDarkvision 60 ft.', spells: 'Cantrips: fire bolt, mage hand, light\n1st: magic missile, shield, sleep, detect magic\n2nd: scorching ray, misty step', inventory: 'Quarterstaff, spellbook, component pouch, 10 gp' },
  ranger: { cls: 'Ranger', race: 'Wood elf', level: 3, abilities: { str: 12, dex: 17, con: 13, int: 10, wis: 14, cha: 8 }, saves: ['str', 'dex'], skills: { survival: 1, perception: 1, stealth: 1, nature: 1 }, spellAbility: 'wis',
    slots: [{ max: 3, used: 0 }], features: 'Favored Enemy and Natural Explorer.\nHunter’s Mark (spell).\nDarkvision 60 ft.', spells: '1st: hunter’s mark, cure wounds', inventory: 'Longbow and 20 arrows, two shortswords, leather armor, 10 gp' },
  barbarian: { cls: 'Barbarian', race: 'Half-orc', level: 3, abilities: { str: 17, dex: 13, con: 16, int: 8, wis: 12, cha: 10 }, saves: ['str', 'con'], skills: { athletics: 1, intimidation: 1, survival: 1 },
    features: 'Rage (3/day): bonus damage, resistance to physical damage.\nReckless Attack.\nDanger Sense.\nDarkvision 60 ft.', inventory: 'Greataxe, 4 handaxes, explorer’s pack, 10 gp' },
};

export function heroSheet(key) {
  const base = HERO_SHEETS[key];
  return base ? cleanSheet({ ...blankSheet(), ...base }) : null;
}
