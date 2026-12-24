// Weapons, armor and gear from the SRD, with prices in gold and weights in pounds,
// plus the math that turns what someone has equipped into armor class and attacks.
import { abilityMod, profForLevel } from './sheet.js';
import { NATURAL_ARMOR } from './lineages.js';

// kind: S simple, M martial. v: damage in two hands. Ranges in feet.
export const WEAPONS = {
  club: { name: 'Club', dmg: '1d4', kind: 'S', cost: 0.1, wt: 2, type: 'bludgeoning', light: true },
  dagger: { name: 'Dagger', dmg: '1d4', kind: 'S', cost: 2, wt: 1, type: 'piercing', light: true, finesse: true, thrown: 20 },
  greatclub: { name: 'Greatclub', dmg: '1d8', kind: 'S', cost: 0.2, wt: 10, type: 'bludgeoning', two: true },
  handaxe: { name: 'Handaxe', dmg: '1d6', kind: 'S', cost: 5, wt: 2, type: 'slashing', light: true, thrown: 20 },
  javelin: { name: 'Javelin', dmg: '1d6', kind: 'S', cost: 0.5, wt: 2, type: 'piercing', thrown: 30 },
  lightHammer: { name: 'Light hammer', dmg: '1d4', kind: 'S', cost: 2, wt: 2, type: 'bludgeoning', light: true, thrown: 20 },
  mace: { name: 'Mace', dmg: '1d6', kind: 'S', cost: 5, wt: 4, type: 'bludgeoning' },
  quarterstaff: { name: 'Quarterstaff', dmg: '1d6', kind: 'S', cost: 0.2, wt: 4, type: 'bludgeoning', v: '1d8' },
  sickle: { name: 'Sickle', dmg: '1d4', kind: 'S', cost: 1, wt: 2, type: 'slashing', light: true },
  spear: { name: 'Spear', dmg: '1d6', kind: 'S', cost: 1, wt: 3, type: 'piercing', thrown: 20, v: '1d8' },
  lightCrossbow: { name: 'Light crossbow', dmg: '1d8', kind: 'S', cost: 25, wt: 5, type: 'piercing', two: true, range: 80 },
  dart: { name: 'Dart', dmg: '1d4', kind: 'S', cost: 0.05, wt: 0.25, type: 'piercing', finesse: true, range: 20 },
  shortbow: { name: 'Shortbow', dmg: '1d6', kind: 'S', cost: 25, wt: 2, type: 'piercing', two: true, range: 80 },
  sling: { name: 'Sling', dmg: '1d4', kind: 'S', cost: 0.1, wt: 0, type: 'bludgeoning', range: 30 },
  battleaxe: { name: 'Battleaxe', dmg: '1d8', kind: 'M', cost: 10, wt: 4, type: 'slashing', v: '1d10' },
  flail: { name: 'Flail', dmg: '1d8', kind: 'M', cost: 10, wt: 2, type: 'bludgeoning' },
  glaive: { name: 'Glaive', dmg: '1d10', kind: 'M', cost: 20, wt: 6, type: 'slashing', two: true, reach: true },
  greataxe: { name: 'Greataxe', dmg: '1d12', kind: 'M', cost: 30, wt: 7, type: 'slashing', two: true },
  greatsword: { name: 'Greatsword', dmg: '2d6', kind: 'M', cost: 50, wt: 6, type: 'slashing', two: true },
  halberd: { name: 'Halberd', dmg: '1d10', kind: 'M', cost: 20, wt: 6, type: 'slashing', two: true, reach: true },
  lance: { name: 'Lance', dmg: '1d12', kind: 'M', cost: 10, wt: 6, type: 'piercing', reach: true },
  longsword: { name: 'Longsword', dmg: '1d8', kind: 'M', cost: 15, wt: 3, type: 'slashing', v: '1d10' },
  maul: { name: 'Maul', dmg: '2d6', kind: 'M', cost: 10, wt: 10, type: 'bludgeoning', two: true },
  morningstar: { name: 'Morningstar', dmg: '1d8', kind: 'M', cost: 15, wt: 4, type: 'piercing' },
  pike: { name: 'Pike', dmg: '1d10', kind: 'M', cost: 5, wt: 18, type: 'piercing', two: true, reach: true },
  rapier: { name: 'Rapier', dmg: '1d8', kind: 'M', cost: 25, wt: 2, type: 'piercing', finesse: true },
  scimitar: { name: 'Scimitar', dmg: '1d6', kind: 'M', cost: 25, wt: 3, type: 'slashing', light: true, finesse: true },
  shortsword: { name: 'Shortsword', dmg: '1d6', kind: 'M', cost: 10, wt: 2, type: 'piercing', light: true, finesse: true },
  trident: { name: 'Trident', dmg: '1d6', kind: 'M', cost: 5, wt: 4, type: 'piercing', thrown: 20, v: '1d8' },
  warPick: { name: 'War pick', dmg: '1d8', kind: 'M', cost: 5, wt: 2, type: 'piercing' },
  warhammer: { name: 'Warhammer', dmg: '1d8', kind: 'M', cost: 15, wt: 2, type: 'bludgeoning', v: '1d10' },
  whip: { name: 'Whip', dmg: '1d4', kind: 'M', cost: 2, wt: 3, type: 'slashing', finesse: true, reach: true },
  blowgun: { name: 'Blowgun', dmg: '1', kind: 'M', cost: 10, wt: 1, type: 'piercing', range: 25 },
  handCrossbow: { name: 'Hand crossbow', dmg: '1d6', kind: 'M', cost: 75, wt: 3, type: 'piercing', light: true, range: 30 },
  heavyCrossbow: { name: 'Heavy crossbow', dmg: '1d10', kind: 'M', cost: 50, wt: 18, type: 'piercing', two: true, range: 100 },
  longbow: { name: 'Longbow', dmg: '1d8', kind: 'M', cost: 50, wt: 2, type: 'piercing', two: true, range: 150 },
};

// dex: true adds all of it, a number caps it, false adds none
export const ARMOR = {
  padded: { name: 'Padded armor', ac: 11, dex: true, kind: 'light', cost: 5, wt: 8, loud: true },
  leather: { name: 'Leather armor', ac: 11, dex: true, kind: 'light', cost: 10, wt: 10 },
  studded: { name: 'Studded leather', ac: 12, dex: true, kind: 'light', cost: 45, wt: 13 },
  hide: { name: 'Hide armor', ac: 12, dex: 2, kind: 'medium', cost: 10, wt: 12 },
  chainShirt: { name: 'Chain shirt', ac: 13, dex: 2, kind: 'medium', cost: 50, wt: 20 },
  scale: { name: 'Scale mail', ac: 14, dex: 2, kind: 'medium', cost: 50, wt: 45, loud: true },
  breastplate: { name: 'Breastplate', ac: 14, dex: 2, kind: 'medium', cost: 400, wt: 20 },
  halfPlate: { name: 'Half plate', ac: 15, dex: 2, kind: 'medium', cost: 750, wt: 40, loud: true },
  ring: { name: 'Ring mail', ac: 14, dex: false, kind: 'heavy', cost: 30, wt: 40, loud: true },
  chain: { name: 'Chain mail', ac: 16, dex: false, kind: 'heavy', cost: 75, wt: 55, loud: true, str: 13 },
  splint: { name: 'Splint armor', ac: 17, dex: false, kind: 'heavy', cost: 200, wt: 60, loud: true, str: 15 },
  plate: { name: 'Plate armor', ac: 18, dex: false, kind: 'heavy', cost: 1500, wt: 65, loud: true, str: 15 },
};

const THINGS = `Arrows (20)|1|1|For a bow
Crossbow bolts (20)|1|1.5|For a crossbow
Sling bullets (20)|0.04|1.5|For a sling
Backpack|2|5|Holds 30 pounds
Bedroll|1|7|Something softer than the ground
Blanket|0.5|3|Warm wool
Rope (50 ft)|1|10|Sooner or later, everyone needs rope
Silk rope (50 ft)|10|5|Lighter and stronger
Torch|0.01|1|Bright light for 20 ft, dim for 20 more, 1 hour
Lantern (hooded)|5|2|Bright light for 30 ft, dim for 30 more
Oil flask|0.1|1|Fills a lantern for 6 hours, or burns when thrown
Tinderbox|0.5|1|Starts a fire
Rations (1 day)|0.5|2|Dried food for the road
Waterskin|0.2|5|Four pints
Healer’s kit|5|3|Ten uses: make a dying creature stable
Potion of healing|50|0.5|Drink as an action to regain 2d4+2 hit points
Antitoxin|50|0|Advantage on saves against poison for 1 hour
Holy water|25|1|2d6 radiant to a fiend or undead you hit
Acid vial|25|1|2d6 acid when it hits
Alchemist’s fire|50|1|Burns for 1d4 fire each turn
Caltrops (bag)|1|2|Slow down anyone who steps on them
Crowbar|2|5|Advantage on Strength checks to pry
Grappling hook|2|4|Goes on the end of the rope
Hammer|1|3|For pitons and nails
Pitons (10)|0.5|2.5|Iron spikes for climbing
Manacles|2|6|DC 20 to slip or break
Lock|10|1|DC 15 to pick
Mirror (steel)|5|0.5|See around corners
Spyglass|1000|1|Things look twice as big
Magnifying glass|100|0|See tiny details, start tiny fires
Book|25|5|Blank or full of lore
Ink and quill|10|0|For letters and maps
Parchment (10 sheets)|1|0|To write on
Chalk (10)|0.1|0|Mark your way
Bell|1|0|Cheapest alarm there is
Tent (two people)|2|20|Room for two
Cook’s tools|1|8|Better meals
Thieves’ tools|25|1|Open locks and disarm traps
Herbalism kit|5|3|Make potions and remedies
Disguise kit|25|3|Look like someone else
Musical instrument|30|3|Lute, flute, drum or another
Playing cards|0.5|0|Win friends, lose gold
Climber’s kit|25|12|Harness, pitons and boot tips
Component pouch|25|2|Bits and pieces for casting spells
Arcane focus|10|1|A crystal, orb, rod, staff or wand
Holy symbol|5|1|Focus for clerics and paladins
Druidic focus|1|0|Mistletoe, a totem or a wooden staff
Spellbook|50|3|A wizard’s most precious thing
Traveler’s clothes|2|4|Sturdy boots and a cloak
Fine clothes|15|6|For impressing people
Burglar’s pack|16|44|Everything for sneaking in
Dungeoneer’s pack|12|61|Rope, torches, food and tools
Explorer’s pack|10|59|Camping and travel gear
Priest’s pack|19|24|Candles, incense and food
Scholar’s pack|40|10|Books, ink and parchment
Entertainer’s pack|40|38|Costumes, candles and a bedroll
Diplomat’s pack|39|36|Fine clothes, ink, perfume and paper`;
const slug = (s) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const ITEMS = {
  ...Object.fromEntries(Object.entries(WEAPONS).map(([k, w]) => [k, { key: k, group: w.kind === 'S' ? 'Simple weapons' : 'Martial weapons', weapon: w, name: w.name, cost: w.cost, wt: w.wt,
    text: [`${w.dmg}${w.v ? ` (${w.v} in two hands)` : ''} ${w.type}`, w.finesse && 'finesse', w.light && 'light', w.two && 'two-handed', w.reach && 'reach', w.thrown && `thrown ${w.thrown} ft`, w.range && `range ${w.range} ft`].filter(Boolean).join(', ') }])),
  ...Object.fromEntries(Object.entries(ARMOR).map(([k, a]) => [k, { key: k, group: 'Armor and shields', armor: a, name: a.name, cost: a.cost, wt: a.wt,
    text: [`AC ${a.ac}${a.dex === true ? ' + Dex' : a.dex ? ` + Dex (up to ${a.dex})` : ''}`, a.kind, a.str && `needs Str ${a.str}`, a.loud && 'noisy'].filter(Boolean).join(', ') }])),
  shield: { key: 'shield', group: 'Armor and shields', shield: true, name: 'Shield', cost: 10, wt: 6, text: '+2 AC, takes one hand' },
  ...Object.fromEntries(THINGS.split('\n').map((row) => {
    const [name, cost, wt, text] = row.split('|');
    return [slug(name), { key: slug(name), group: 'Adventuring gear', name, cost: Number(cost), wt: Number(wt), text }];
  })),
};
export const GROUPS = ['Armor and shields', 'Simple weapons', 'Martial weapons', 'Adventuring gear'];
export const itemName = (i) => `${i.name || ITEMS[i.k]?.name || 'Something'}${i.plus ? ` +${i.plus}` : ''}`;
export const equippable = (i) => !!(ITEMS[i.k]?.weapon || ITEMS[i.k]?.armor || ITEMS[i.k]?.shield);
export const weightOf = (items) => Math.round((items || []).reduce((n, i) => n + (i.wt ?? ITEMS[i.k]?.wt ?? 0) * i.n, 0) * 10) / 10;
/** 0.05 -> '5 cp', 0.5 -> '5 sp', 15 -> '15 gp' */
export const price = (gp) => (gp >= 1 ? `${Number(gp.toFixed(2)).toLocaleString('en-US')} gp` : gp >= 0.1 ? `${Math.round(gp * 10)} sp` : `${Math.round(gp * 100)} cp`);

const COIN = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 };
export const purse = (coins) => Object.entries(COIN).reduce((n, [k, v]) => n + (coins?.[k] || 0) * v, 0);
/** Pay in gold: takes the coins, gives change in gold, silver and copper. null if there isn't enough. */
export function pay(coins, gp) {
  const left = purse(coins) - Math.round(gp * 100);
  if (left < 0) return null;
  const pp = Math.min(coins.pp || 0, Math.floor(left / 1000));
  const rest = left - pp * 1000;
  return { pp, gp: Math.floor(rest / 100), ep: 0, sp: Math.floor((rest % 100) / 10), cp: rest % 10 };
}

// ---------------------------------------------------------------- who can use what
const ROGUISH = ['handCrossbow', 'longsword', 'rapier', 'shortsword'];
const MAGE = ['dagger', 'dart', 'sling', 'quarterstaff', 'lightCrossbow'];
export const TRAINING = {
  artificer: { armor: ['light', 'medium', 'shield'], weapons: ['S'] }, barbarian: { armor: ['light', 'medium', 'shield'], weapons: ['S', 'M'] },
  bard: { armor: ['light'], weapons: ['S', ...ROGUISH] }, cleric: { armor: ['light', 'medium', 'shield'], weapons: ['S'] },
  druid: { armor: ['light', 'medium', 'shield'], weapons: ['club', 'dagger', 'dart', 'javelin', 'mace', 'quarterstaff', 'scimitar', 'sickle', 'sling', 'spear'] },
  fighter: { armor: ['light', 'medium', 'heavy', 'shield'], weapons: ['S', 'M'] }, monk: { armor: [], weapons: ['S', 'shortsword'] },
  paladin: { armor: ['light', 'medium', 'heavy', 'shield'], weapons: ['S', 'M'] }, ranger: { armor: ['light', 'medium', 'shield'], weapons: ['S', 'M'] },
  rogue: { armor: ['light'], weapons: ['S', ...ROGUISH] }, sorcerer: { armor: [], weapons: MAGE }, warlock: { armor: ['light'], weapons: ['S'] }, wizard: { armor: [], weapons: MAGE },
};
// what a class teaches when it isn't your first
const SECOND = {
  artificer: { armor: ['light', 'medium', 'shield'], weapons: [] }, barbarian: { armor: ['shield'], weapons: ['S', 'M'] }, bard: { armor: ['light'], weapons: [] },
  cleric: { armor: ['light', 'medium', 'shield'], weapons: [] }, druid: { armor: ['light', 'medium', 'shield'], weapons: [] }, fighter: { armor: ['light', 'medium', 'shield'], weapons: ['S', 'M'] },
  monk: { armor: [], weapons: ['S', 'shortsword'] }, paladin: { armor: ['light', 'medium', 'shield'], weapons: ['S', 'M'] }, ranger: { armor: ['light', 'medium', 'shield'], weapons: ['S', 'M'] },
  rogue: { armor: ['light'], weapons: [] }, sorcerer: { armor: [], weapons: [] }, warlock: { armor: ['light'], weapons: ['S'] }, wizard: { armor: [], weapons: [] },
};
/** Everything a character is trained with. parts: [{key, lv}], first class first. */
export function training(parts, feats = [], species = '') {
  const armor = new Set();
  const weapons = new Set();
  parts.forEach((p, i) => {
    const t = (i ? SECOND : TRAINING)[p.key];
    t?.armor.forEach((a) => armor.add(a));
    t?.weapons.forEach((w) => weapons.add(w));
  });
  if (['mountain-dwarf', 'githyanki'].includes(species)) ['light', 'medium'].forEach((a) => armor.add(a));
  if (species === 'mountain-dwarf' || species === 'hill-dwarf') ['battleaxe', 'handaxe', 'lightHammer', 'warhammer'].forEach((w) => weapons.add(w));
  if (species === 'githyanki') ['shortsword', 'longsword', 'greatsword'].forEach((w) => weapons.add(w));
  if (['high-elf', 'wood-elf', 'eladrin'].includes(species)) ['longsword', 'shortsword', 'shortbow', 'longbow'].forEach((w) => weapons.add(w));
  if (species === 'drow') ['rapier', 'shortsword', 'handCrossbow'].forEach((w) => weapons.add(w));
  if (species === 'hobgoblin') armor.add('light');
  for (const f of feats) {
    if (f.key === 'lightly-armored') armor.add('light');
    if (f.key === 'moderately-armored') ['medium', 'shield'].forEach((a) => armor.add(a));
    if (f.key === 'heavily-armored') armor.add('heavy');
  }
  return { armor, weapons };
}
export const trained = (t, key) => {
  const it = ITEMS[key];
  if (it?.armor) return t.armor.has(it.armor.kind);
  if (it?.shield) return t.armor.has('shield');
  if (it?.weapon) return t.weapons.has(it.weapon.kind) || t.weapons.has(key);
  return true;
};
export const trainingText = (t) => ({
  armor: ['light', 'medium', 'heavy', 'shield'].filter((a) => t.armor.has(a)).map((a) => (a === 'shield' ? 'Shields' : `${a[0].toUpperCase()}${a.slice(1)} armor`)).join(', ') || 'None',
  weapons: [t.weapons.has('S') && 'Simple weapons', t.weapons.has('M') && 'Martial weapons', ...[...t.weapons].filter((w) => WEAPONS[w] && !t.weapons.has(WEAPONS[w].kind)).map((w) => WEAPONS[w].name)].filter(Boolean).join(', ') || 'None',
});

// ---------------------------------------------------------------- the numbers
/** Armor class and weapon attacks from a sheet's equipped items. parts: [{key, lv, sub, cls}] with the class data attached. */
export function gearStats(sheet, parts) {
  const on = (sheet.items || []).filter((i) => i.on && ITEMS[i.k]);
  const mods = Object.fromEntries(Object.entries(sheet.abilities).map(([k, v]) => [k, abilityMod(v)]));
  const prof = profForLevel(sheet.level);
  const know = training(parts, sheet.feats, sheet.ancestryKey);
  const has = (feat) => (sheet.feats || []).some((f) => f.key === feat);
  const armorItem = on.find((i) => ITEMS[i.k].armor);
  const armor = armorItem && ITEMS[armorItem.k].armor;
  const shield = on.find((i) => ITEMS[i.k].shield);
  let ac;
  if (armor) {
    const cap = armor.dex === 2 && has('medium-armor-master') ? 3 : armor.dex;
    ac = armor.ac + (cap === true ? mods.dex : cap ? Math.min(cap, mods.dex) : 0) + (armorItem.plus || 0) + (sheet.style === 'Defense' ? 1 : 0);
  } else {
    ac = 10 + mods.dex;
    // the first class that brings its own way of dodging unarmored; monks can't use it with a shield
    const bare = parts.find((p) => p.cls?.unarmored);
    if (bare && !(bare.key === 'monk' && shield)) ac = Math.max(ac, 10 + mods.dex + mods[bare.cls.unarmored]);
    if (has('dragon-hide')) ac = Math.max(ac, 13 + mods.dex);
    if (parts.some((p) => p.sub === 'draconic')) ac = Math.max(ac, 13 + mods.dex);
  }
  // scales and shells count when they beat what's worn over them
  const hide = NATURAL_ARMOR[sheet.ancestryKey];
  if (hide) ac = Math.max(ac, hide[0] + (hide[1] ? mods[hide[1]] : 0));
  // a tortle's shell beats most armor, and nothing fits over it
  if (sheet.ancestryKey === 'tortle') ac = 17;
  if (sheet.ancestryKey === 'warforged') ac += 1;
  if (shield) ac += 2 + (shield.plus || 0);

  const weapons = on.filter((i) => ITEMS[i.k].weapon);
  if (has('dual-wielder') && weapons.filter((i) => !WEAPONS[i.k].two && !WEAPONS[i.k].range).length > 1 && !shield) ac += 1;
  const count = Math.max(1, ...parts.map((p) => (p.cls?.features.some(([lv, n]) => n === 'Extra Attack' && lv <= p.lv) ? (p.key === 'fighter' ? (p.lv >= 20 ? 4 : p.lv >= 11 ? 3 : 2) : 2) : 1)));
  const attacks = weapons.map((i) => {
    const w = WEAPONS[i.k];
    const monkish = parts.some((p) => p.key === 'monk') && ['shortsword', 'dart', 'quarterstaff', 'club', 'dagger', 'handaxe', 'javelin', 'mace', 'sickle', 'spear', 'lightHammer'].includes(i.k);
    const m = w.range && !w.finesse ? mods.dex : w.finesse || monkish ? Math.max(mods.str, mods.dex) : mods.str;
    const plus = i.plus || 0;
    const archery = sheet.style === 'Archery' && w.range ? 2 : 0;
    const dueling = sheet.style === 'Dueling' && !w.range && !w.two && weapons.filter((x) => !WEAPONS[x.k].range).length === 1 ? 2 : 0;
    const add = m + plus + dueling;
    const out = {
      name: itemName(i), bonus: m + (trained(know, i.k) ? prof : 0) + archery + plus, damage: add ? `${w.dmg}${add > 0 ? '+' : ''}${add}` : w.dmg,
      range: Math.max(1, Math.round((w.range || (w.reach ? 10 : 5)) / 5)),
    };
    if (count > 1) out.count = count;
    return out;
  });
  const notes = [];
  if (armor && !know.armor.has(armor.kind)) notes.push(`Not trained in ${armor.kind} armor: disadvantage on Strength and Dexterity rolls, and no spellcasting.`);
  if (shield && !know.armor.has('shield')) notes.push('Not trained with shields: disadvantage on Strength and Dexterity rolls, and no spellcasting.');
  if (armor?.str && sheet.abilities.str < armor.str) notes.push(`${armor.name} needs Strength ${armor.str}: your speed drops by 10 ft.`);
  if (shield && weapons.some((i) => WEAPONS[i.k].two && !WEAPONS[i.k].range)) notes.push('A two-handed weapon needs both hands, so put the shield away to use it.');
  return { ac, attacks, notes };
}
