// Bring a character in from elsewhere: an Emberhold export, a Foundry VTT (dnd5e) actor
// export, or plain text pasted from any sheet. Returns token stats plus a full sheet.
import { ABILITIES, SKILLS, blankSheet, cleanSheet, abilityMod, profForLevel } from './sheet.js';
import { CLASSES as BUILD_CLASSES, slotsFor } from './builder.js';

const AB = ABILITIES.map((a) => a.key);
const CLASSES = ['Barbarian', 'Bard', 'Cleric', 'Druid', 'Fighter', 'Monk', 'Paladin', 'Ranger', 'Rogue', 'Sorcerer', 'Warlock', 'Wizard', 'Artificer'];
const ANCESTRIES = ['Half-Elf', 'Half-Orc', 'Wood Elf', 'High Elf', 'Hill Dwarf', 'Mountain Dwarf', 'Dragonborn', 'Halfling', 'Tiefling', 'Gnome', 'Dwarf', 'Human', 'Elf', 'Orc'];
const CASTER_ABILITY = { bard: 'cha', cleric: 'wis', druid: 'wis', paladin: 'cha', ranger: 'wis', sorcerer: 'cha', warlock: 'cha', wizard: 'int', artificer: 'int' };
// Foundry's short skill keys -> ours
const FOUNDRY_SKILLS = {
  acr: 'acrobatics', ani: 'animal', arc: 'arcana', ath: 'athletics', dec: 'deception', his: 'history', ins: 'insight', itm: 'intimidation',
  inv: 'investigation', med: 'medicine', nat: 'nature', prc: 'perception', prf: 'performance', per: 'persuasion', rel: 'religion',
  slt: 'sleight', ste: 'stealth', sur: 'survival',
};

const clampInt = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};

/**
 * @param {string} input  file contents or pasted text
 * @returns {{ name?: string, ac?: number, hp?: number, maxHp?: number, speed?: number, attacks?: object[], sheet: object, source: string, found: string[] }}
 */
export function importCharacter(input) {
  const raw = String(input || '').trim();
  if (!raw) throw new Error('Paste a character or choose a file first.');
  if (raw.startsWith('{')) {
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error('That file looks like JSON but could not be read.');
    }
    if (data.emberhold) return fromEmberhold(data);
    if (isDdb(data)) return fromDdb(data.data || data);
    if (data.system?.abilities || data.data?.abilities) return fromFoundry(data);
    throw new Error("That JSON isn't a character Emberhold knows. Try an Emberhold, D&D Beyond or Foundry VTT export, or paste the sheet as text.");
  }
  return fromText(raw);
}

/** What the sheet's Export button saves. */
export function exportCharacter(token) {
  return {
    emberhold: 1,
    name: token.name,
    ac: token.ac,
    maxHp: token.maxHp,
    speed: token.speed,
    sight: token.sight,
    attacks: token.attacks || [],
    sheet: token.sheet || blankSheet(),
  };
}

function fromEmberhold(d) {
  const sheet = cleanSheet(d.sheet || {});
  return {
    name: typeof d.name === 'string' ? d.name.slice(0, 40) : undefined,
    ac: clampInt(d.ac, 0, 50, undefined),
    maxHp: clampInt(d.maxHp, 1, 9999, undefined),
    hp: clampInt(d.maxHp, 1, 9999, undefined),
    speed: clampInt(d.speed, 0, 120, undefined),
    attacks: Array.isArray(d.attacks) ? d.attacks.slice(0, 6) : undefined,
    sheet,
    source: 'Emberhold',
    found: summary(sheet, d),
  };
}

function fromFoundry(d) {
  const sys = d.system || d.data;
  const items = Array.isArray(d.items) ? d.items : [];
  const sheet = blankSheet();
  for (const k of AB) {
    const a = sys.abilities?.[k];
    sheet.abilities[k] = clampInt(a?.value, 1, 30, 10);
    if (a?.proficient) sheet.saves.push(k);
  }
  for (const [fk, ours] of Object.entries(FOUNDRY_SKILLS)) {
    const v = Number(sys.skills?.[fk]?.value ?? sys.skills?.[fk]?.proficient);
    if (v >= 2) sheet.skills[ours] = 2;
    else if (v >= 1) sheet.skills[ours] = 1;
  }
  const classes = items.filter((i) => i.type === 'class');
  const level = classes.reduce((n, c) => n + (Number((c.system || c.data)?.levels) || 0), 0) || Number(sys.details?.level) || 1;
  sheet.level = clampInt(level, 1, 20, 1);
  sheet.cls = classes.map((c) => c.name).join(' / ').slice(0, 40);
  const race = items.find((i) => i.type === 'race')?.name || (typeof sys.details?.race === 'string' ? sys.details.race : '');
  sheet.race = String(race || '').slice(0, 30);
  const sa = sys.attributes?.spellcasting || CASTER_ABILITY[classes[0]?.name?.toLowerCase()] || '';
  sheet.spellAbility = AB.includes(sa) ? sa : '';
  for (let i = 0; i < 9; i++) {
    const sl = sys.spells?.[`spell${i + 1}`];
    const max = clampInt(sl?.override ?? sl?.max, 0, 9, 0);
    if (max) sheet.slots[i] = { max, used: Math.max(0, max - clampInt(sl?.value, 0, 9, max)) };
  }
  const spells = items.filter((i) => i.type === 'spell');
  const byLevel = new Map();
  for (const s of spells) {
    const lv = Number((s.system || s.data)?.level) || 0;
    if (!byLevel.has(lv)) byLevel.set(lv, []);
    byLevel.get(lv).push(s.name);
  }
  sheet.spells = [...byLevel.keys()].sort((a, b) => a - b).map((lv) => `${lv ? `${ordinal(lv)}` : 'Cantrips'}: ${byLevel.get(lv).join(', ')}`).join('\n');
  sheet.features = items.filter((i) => i.type === 'feat').map((i) => i.name).join('\n');
  sheet.inventory = items.filter((i) => ['weapon', 'equipment', 'consumable', 'tool', 'loot', 'container', 'backpack'].includes(i.type)).map((i) => {
    const q = Number((i.system || i.data)?.quantity) || 1;
    return q > 1 ? `${i.name} ×${q}` : i.name;
  }).join(', ');
  const bio = (sys.details?.biography?.value || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  sheet.notes = bio.slice(0, 1000);

  const prof = profForLevel(sheet.level);
  const mods = Object.fromEntries(AB.map((k) => [k, abilityMod(sheet.abilities[k])]));
  const attacks = items.filter((i) => i.type === 'weapon').slice(0, 4).map((w) => {
    const ws = w.system || w.data || {};
    const finesse = ws.properties?.fin || (Array.isArray(ws.properties) && ws.properties.includes('fin'));
    const ranged = /^r/.test(ws.actionType || '') || ws.type?.value?.includes('R') || /bow|crossbow|sling|dart/i.test(w.name);
    const ab = ws.ability && AB.includes(ws.ability) ? ws.ability : ranged || (finesse && mods.dex > mods.str) ? 'dex' : 'str';
    const part = ws.damage?.parts?.[0]?.[0] || (ws.damage?.base ? `${ws.damage.base.number || 1}d${ws.damage.base.denomination || 6}` : '1d6');
    const dice = String(part).match(/\d+d\d+/)?.[0] || '1d6';
    const mod = mods[ab];
    const range = Math.max(1, Math.round((Number(ws.range?.value) || (ranged ? 80 : 5)) / 5));
    return { name: w.name.slice(0, 30), bonus: mod + prof, damage: mod ? `${dice}${mod > 0 ? '+' : ''}${mod}` : dice, range };
  });
  const hp = sys.attributes?.hp || {};
  const ac = sys.attributes?.ac?.flat ?? sys.attributes?.ac?.value;
  const clean = cleanSheet(sheet);
  return {
    name: typeof d.name === 'string' ? d.name.slice(0, 40) : undefined,
    ac: clampInt(ac, 0, 50, undefined),
    maxHp: clampInt(hp.max, 1, 9999, undefined),
    hp: clampInt(hp.value ?? hp.max, 0, 9999, undefined),
    speed: clampInt(sys.attributes?.movement?.walk, 0, 120, undefined),
    attacks: attacks.length ? attacks : undefined,
    sheet: clean,
    source: 'Foundry VTT',
    found: summary(clean, { attacks }),
  };
}

// ---------------------------------------------------------------- D&D Beyond
// The character JSON D&D Beyond's own sheet loads (for a character set to Public).
const isDdb = (d) => { const c = d?.data || d; return Array.isArray(c?.stats) && Array.isArray(c?.classes) && 'baseHitPoints' in c; };
/** "https://www.dndbeyond.com/characters/12345678" or "dndbeyond.com/profile/x/characters/12345678" -> "12345678" */
export function ddbCharacterId(text) {
  const m = /dndbeyond\.com\/(?:profile\/[^/\s]+\/)?characters\/(\d{3,12})/i.exec(String(text || ''));
  return m ? m[1] : null;
}
const DDB_AB = { 1: 'str', 2: 'dex', 3: 'con', 4: 'int', 5: 'wis', 6: 'cha' };
const DDB_SCORE = { 'strength-score': 'str', 'dexterity-score': 'dex', 'constitution-score': 'con', 'intelligence-score': 'int', 'wisdom-score': 'wis', 'charisma-score': 'cha' };
const DDB_SAVE = { 'strength-saving-throws': 'str', 'dexterity-saving-throws': 'dex', 'constitution-saving-throws': 'con', 'intelligence-saving-throws': 'int', 'wisdom-saving-throws': 'wis', 'charisma-saving-throws': 'cha' };

function fromDdb(c) {
  const mods = Object.values(c.modifiers || {}).flat().filter((m) => m && typeof m === 'object');
  const sheet = blankSheet();
  // ability scores: base, plus bonuses from race, background, feats and items, unless overridden
  for (const st of c.stats || []) if (DDB_AB[st.id]) sheet.abilities[DDB_AB[st.id]] = clampInt(st.value, 1, 30, 10);
  for (const m of mods) if (m.type === 'bonus' && DDB_SCORE[m.subType]) sheet.abilities[DDB_SCORE[m.subType]] += Number(m.value) || 0;
  for (const st of c.bonusStats || []) if (DDB_AB[st.id] && st.value) sheet.abilities[DDB_AB[st.id]] += Number(st.value) || 0;
  for (const st of c.overrideStats || []) if (DDB_AB[st.id] && st.value) sheet.abilities[DDB_AB[st.id]] = Number(st.value);
  for (const k of AB) sheet.abilities[k] = clampInt(sheet.abilities[k], 1, 30, 10);

  const classes = (c.classes || []).filter((x) => x?.definition?.name);
  const main = [...classes].sort((a, b) => (b.isStartingClass ? 1 : 0) - (a.isStartingClass ? 1 : 0) || b.level - a.level)[0];
  sheet.level = clampInt(classes.reduce((n, x) => n + (Number(x.level) || 0), 0), 1, 20, 1);
  sheet.cls = classes.map((x) => `${x.definition.name}${classes.length > 1 ? ` ${x.level}` : ''}${x.subclassDefinition?.name ? ` (${x.subclassDefinition.name})` : ''}`).join(' / ').slice(0, 40);
  sheet.race = String(c.race?.fullName || c.race?.baseName || '').slice(0, 30);
  const key = main?.definition.name.toLowerCase();
  if (key && /^[a-z-]{1,30}$/.test(key)) sheet.classKey = key;
  sheet.spellAbility = CASTER_ABILITY[key] || '';

  for (const m of mods) {
    if (m.type === 'proficiency' && DDB_SAVE[m.subType]) sheet.saves.push(DDB_SAVE[m.subType]);
    const sk = SKILLS.find((x) => x.name.toLowerCase().replace(/\s+/g, '-') === m.subType);
    if (sk && (m.type === 'proficiency' || m.type === 'expertise')) sheet.skills[sk.key] = Math.max(sheet.skills[sk.key] || 0, m.type === 'expertise' ? 2 : 1);
  }
  sheet.saves = [...new Set(sheet.saves)];

  // spell list: class spells (prepared or always prepared) and spells from race, feats and items
  const names = [];
  for (const cs of c.classSpells || []) for (const sp of cs.spells || []) if (sp?.definition?.name && (sp.prepared || sp.alwaysPrepared || sp.definition.level === 0 || !('prepared' in sp))) names.push(sp.definition.name);
  for (const list of Object.values(c.spells || {})) if (Array.isArray(list)) for (const sp of list) if (sp?.definition?.name) names.push(sp.definition.name);
  sheet.spellList = [...new Set(names)];
  const bc = BUILD_CLASSES.find((x) => x.key === key);
  if (bc) sheet.slots = slotsFor(bc, sheet.level);
  const pact = (c.pactMagic || []).find((p) => p.available || p.used);
  for (const sl of [...(c.spellSlots || []), ...(pact ? [pact] : [])]) if (sl.level >= 1 && sl.level <= 9) {
    const max = Math.max(sheet.slots[sl.level - 1].max, clampInt(sl.available, 0, 9, 0));
    sheet.slots[sl.level - 1] = { max, used: Math.min(max, clampInt(sl.used, 0, 9, 0)) };
  }

  const inv = (c.inventory || []).filter((i) => i?.definition?.name);
  sheet.inventory = inv.map((i) => (i.quantity > 1 ? `${i.definition.name} ×${i.quantity}` : i.definition.name)).join(', ').slice(0, 4000);
  sheet.coins = { cp: c.currencies?.cp || 0, sp: c.currencies?.sp || 0, ep: c.currencies?.ep || 0, gp: c.currencies?.gp || 0, pp: c.currencies?.pp || 0 };
  const feats = [
    ...classes.flatMap((x) => (x.classFeatures || []).filter((f) => (f.definition?.requiredLevel || 1) <= x.level).map((f) => f.definition?.name)),
    ...(c.race?.racialTraits || []).map((t) => t.definition?.name),
    ...(c.feats || []).map((f) => f.definition?.name),
  ].filter((n) => n && !/^(Ability Score (Increase|Improvement)|Proficiencies|Hit Points|Equipment|Core .* Traits|Languages|Size|Speed|Creature Type)$/i.test(n));
  sheet.features = [...new Set(feats)].join('\n').slice(0, 4000);
  sheet.notes = [c.notes?.backstory, c.notes?.personalityTraits].filter(Boolean).join('\n').replace(/<[^>]+>/g, ' ').slice(0, 1000);
  sheet.hitDiceUsed = clampInt(classes.reduce((n, x) => n + (Number(x.hitDiceUsed) || 0), 0), 0, sheet.level, 0);
  sheet.death = { s: clampInt(c.deathSaves?.successCount, 0, 3, 0), f: clampInt(c.deathSaves?.failCount, 0, 3, 0) };

  // hit points: base + Con per level + bonuses, unless overridden
  const con = abilityMod(sheet.abilities.con);
  let hpPer = 0;
  for (const m of mods) if (m.type === 'bonus' && m.subType === 'hit-points-per-level') hpPer += Number(m.value) || 0;
  const maxHp = c.overrideHitPoints || (Number(c.baseHitPoints) || 0) + (Number(c.bonusHitPoints) || 0) + (con + hpPer) * sheet.level;
  const hp = Math.max(0, maxHp - (Number(c.removedHitPoints) || 0));

  // armor class from equipped armor and shield, else 10 + Dex
  const dex = abilityMod(sheet.abilities.dex);
  const worn = inv.filter((i) => i.equipped && i.definition.armorClass);
  const armor = worn.find((i) => i.definition.armorTypeId && i.definition.armorTypeId !== 4);
  const shield = worn.find((i) => i.definition.armorTypeId === 4);
  let ac = 10 + dex;
  if (armor) {
    const t = armor.definition.armorTypeId; // 1 light, 2 medium, 3 heavy
    ac = armor.definition.armorClass + (t === 1 ? dex : t === 2 ? Math.min(2, dex) : 0);
  } else if (key === 'barbarian') ac = 10 + dex + con;
  else if (key === 'monk') ac = 10 + dex + abilityMod(sheet.abilities.wis);
  if (shield) ac += shield.definition.armorClass || 2;
  for (const m of mods) if (m.type === 'bonus' && m.subType === 'armor-class') ac += Number(m.value) || 0;

  const speed = Number(c.race?.weightSpeeds?.normal?.walk) || 30;
  const prof = profForLevel(sheet.level);
  const abm = Object.fromEntries(AB.map((k) => [k, abilityMod(sheet.abilities[k])]));
  const attacks = inv.filter((i) => i.equipped && i.definition.filterType === 'Weapon' && i.definition.damage?.diceString).slice(0, 4).map((w) => {
    const props = (w.definition.properties || []).map((p) => p.name);
    const ranged = w.definition.attackType === 2 || /bow|crossbow|sling|dart/i.test(w.definition.name);
    const ab = ranged ? 'dex' : props.includes('Finesse') && abm.dex > abm.str ? 'dex' : 'str';
    const m = abm[ab];
    const dice = w.definition.damage.diceString;
    return { name: w.definition.name.slice(0, 30), bonus: m + prof, damage: m ? `${dice}${m > 0 ? '+' : ''}${m}` : dice, range: Math.max(1, Math.round((Number(w.definition.range) || (ranged ? 80 : 5)) / 5)) };
  });
  const clean = cleanSheet(sheet);
  return {
    name: typeof c.name === 'string' ? c.name.slice(0, 40) : undefined,
    ac: clampInt(ac, 1, 50, undefined),
    maxHp: clampInt(maxHp, 1, 9999, undefined),
    hp: clampInt(hp, 0, 9999, undefined),
    speed: clampInt(speed, 0, 120, undefined),
    initMod: abm.dex,
    attacks: attacks.length ? attacks : undefined,
    sheet: clean,
    source: 'D&D Beyond',
    found: summary(clean, { attacks }),
  };
}

const ordinal = (n) => `${n}${['st', 'nd', 'rd'][n - 1] || 'th'}`;
const words = (s) => s.toLowerCase().replace(/[^a-z]/g, '');

function fromText(text) {
  const sheet = blankSheet();
  const t = text.replace(/\r/g, '');
  const got = { abilities: 0 };

  // abilities: "STR 16", "Strength: 16 (+3)", "STR 16 (+3)", or a stat-block row "STR DEX CON ... / 16 (+3) 12 (+1) ..."
  for (const a of ABILITIES) {
    const short = a.key.toUpperCase();
    const re = new RegExp(`\\b(?:${short}|${a.name})\\b[\\s:=]*(\\d{1,2})\\b`, 'i');
    const m = t.match(re);
    if (m) {
      sheet.abilities[a.key] = clampInt(m[1], 1, 30, 10);
      got.abilities++;
    }
  }
  if (got.abilities < 3) {
    const header = t.match(/STR\s+DEX\s+CON\s+INT\s+WIS\s+CHA\s*\n?\s*([\s\S]{0,120})/i);
    const nums = header?.[1].match(/\b\d{1,2}\b(?!\))/g);
    if (nums?.length >= 6) AB.forEach((k, i) => (sheet.abilities[k] = clampInt(nums[i], 1, 30, 10)));
  }

  const num = (re) => {
    const m = t.match(re);
    return m ? Number(m[1]) : undefined;
  };
  const level = num(/\blevel\s*(\d{1,2})\b/i) ?? num(/\b(\d{1,2})(?:st|nd|rd|th)[-\s]*level\b/i) ?? num(new RegExp(`\\b(?:${CLASSES.join('|')})\\s+(\\d{1,2})\\b`, 'i'));
  sheet.level = clampInt(level, 1, 20, 1);
  const classes = CLASSES.filter((c) => new RegExp(`\\b${c}\\b`, 'i').test(t));
  sheet.cls = classes.slice(0, 2).join(' / ');
  sheet.race = ANCESTRIES.find((r) => new RegExp(`\\b${r.replace('-', '[- ]?')}\\b`, 'i').test(t)) || '';

  const prof = profForLevel(sheet.level);
  const mods = Object.fromEntries(AB.map((k) => [k, abilityMod(sheet.abilities[k])]));

  // saving throws: "Saving Throws: Str +5, Con +4" or "Saves: Strength, Constitution"
  const saveLine = t.match(/sav(?:ing throws?|es)\s*[:\-]?\s*([^\n]+)/i)?.[1] || '';
  for (const a of ABILITIES) if (new RegExp(`\\b(${a.key}|${a.name})\\b`, 'i').test(saveLine)) sheet.saves.push(a.key);

  // skills: a "Skills:" line, or one skill per line with a bonus
  const skillLine = t.match(/skills?\s*(?:proficiencies)?\s*[:\-]\s*([^\n]+)/i)?.[1] || '';
  for (const sk of SKILLS) {
    const label = sk.name.replace(/ /g, '\\s*');
    const inLine = new RegExp(`\\b${label}\\b\\s*(?:\\((expertise)\\)|([+-]\\d+))?`, 'i').exec(skillLine);
    const anywhere = new RegExp(`(?:^|\\n)\\s*[•*\\-]?\\s*(?:\\[x\\]|●|■|☑|✓|\\*)?\\s*${label}\\b[^\\n\\d+-]{0,12}([+-]\\d+)`, 'i').exec(t);
    const m = inLine || null;
    let bonus = m?.[2] ?? anywhere?.[1];
    if (m?.[1]) sheet.skills[sk.key] = 2;
    else if (bonus !== undefined) {
      bonus = Number(bonus);
      const base = mods[sk.ability];
      if (bonus >= base + prof * 2) sheet.skills[sk.key] = 2;
      else if (bonus >= base + prof) sheet.skills[sk.key] = 1;
    } else if (m) sheet.skills[sk.key] = 1;
  }

  const ac = num(/\b(?:AC|Armou?r Class)\b\s*[:=]?\s*(\d{1,2})/i);
  const maxHp = num(/\b(?:HP|Hit Points|Max HP|Hit Point Maximum)\b\s*[:=]?\s*(?:\d+\s*\/\s*)?(\d{1,4})/i);
  const speed = num(/\bspeed\b\s*[:=]?\s*(\d{1,3})/i);

  const firstLine = t.split('\n').map((l) => l.trim()).find(Boolean) || '';
  const named = t.match(/\b(?:name|character name)\s*[:\-]\s*([^\n,]+)/i)?.[1];
  let name = named || (firstLine.length <= 40 && !/\d|:/.test(firstLine) ? firstLine : undefined);
  if (name && CLASSES.some((c) => words(name) === words(c))) name = undefined;

  const sa = CASTER_ABILITY[classes[0]?.toLowerCase()];
  if (sa) sheet.spellAbility = sa;
  const spellLine = t.match(/\bspells?(?: known| prepared)?\s*[:\-]\s*([^\n]+)/i)?.[1];
  if (spellLine) sheet.spells = spellLine.trim();
  const inv = t.match(/\b(?:equipment|inventory|gear)\s*[:\-]\s*([^\n]+)/i)?.[1];
  if (inv) sheet.inventory = inv.trim();

  if (got.abilities === 0 && !level && !classes.length && ac === undefined && maxHp === undefined) {
    throw new Error("Couldn't find any character details in that text. Include ability scores like “STR 16 DEX 12…”, the class and level, AC and HP.");
  }
  const clean = cleanSheet(sheet);
  return {
    name: name?.trim().slice(0, 40),
    ac: ac === undefined ? undefined : clampInt(ac, 0, 50, 10),
    maxHp: maxHp === undefined ? undefined : clampInt(maxHp, 1, 9999, 10),
    hp: maxHp === undefined ? undefined : clampInt(maxHp, 1, 9999, 10),
    speed: speed === undefined ? undefined : clampInt(speed, 0, 120, 30),
    sheet: clean,
    source: 'text',
    found: summary(clean, { ac, maxHp }),
  };
}

function summary(sheet, extra = {}) {
  const out = [];
  if (sheet.cls) out.push(`${sheet.race ? `${sheet.race} ` : ''}${sheet.cls} ${sheet.level}`);
  out.push(AB.map((k) => `${k.toUpperCase()} ${sheet.abilities[k]}`).join(' '));
  const sk = Object.keys(sheet.skills).length;
  if (sk) out.push(`${sk} skill${sk === 1 ? '' : 's'}`);
  if (sheet.saves.length) out.push(`saves: ${sheet.saves.join(', ')}`);
  if (extra.attacks?.length) out.push(`${extra.attacks.length} attack${extra.attacks.length === 1 ? '' : 's'}`);
  return out;
}
