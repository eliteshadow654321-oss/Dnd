// What characters carry: adding, giving away, using, and turning a written list into real items.
import { ITEMS, equippable, itemName } from './gear.js';
import { classParts, reequip } from './builder.js';
import { blankSheet } from './sheet.js';

export const MAX_ITEMS = 80;
/** Things you can use up at the table, and what they heal. */
export const HEALS = { 'potion-of-healing': '2d4+2' };

const mark = (i) => JSON.stringify([i.k || '', i.name || '', i.plus || 0, i.text || '', i.wt || 0]);
export const sameItem = (a, b) => !!a && !!b && mark(a) === mark(b);

/** Add to the pack, on top of a matching pile if there is one. */
export function addItem(items, item) {
  const list = items || [];
  const at = list.findIndex((i) => sameItem(i, item));
  if (at >= 0) return list.map((i, k) => (k === at ? { ...i, n: Math.min(999, i.n + item.n) } : i));
  return list.length >= MAX_ITEMS ? null : [...list, item];
}

/** Take some of one item away. */
export const takeItem = (items, at, n) => items.map((i, k) => (k === at ? { ...i, n: i.n - n } : i)).filter((i) => i.n > 0);

const worn = (items) => JSON.stringify((items || []).filter((i) => i.on && equippable(i)));
/** The change to a character when what they carry changes. Armor and attacks only move when something worn does. */
export function changeItems(token, items) {
  const sheet = token.sheet || blankSheet();
  if (!classParts(sheet).length || worn(sheet.items) === worn(items)) return { sheet: { ...sheet, items } };
  return reequip({ ...token, sheet }, items);
}

/** Hand something over: the changes for both characters, or an error. */
export function giveItem(from, to, at, n) {
  const item = from.sheet?.items?.[at];
  if (!item) return { error: 'That isn’t there any more.' };
  const count = Math.max(1, Math.min(item.n, Math.round(Number(n)) || 1));
  const { on, ...plain } = item;
  const theirs = addItem(to.sheet?.items, { ...plain, n: count });
  if (!theirs) return { error: `${to.name} can’t carry any more.` };
  return { item, count, from: changeItems(from, takeItem(from.sheet.items, at, count)), to: changeItems(to, theirs) };
}

const simple = (s) => s.toLowerCase().replace(/[’'`]/g, '').replace(/\barmou?r\b/g, 'armor').replace(/[^a-z0-9]+/g, ' ').trim();
const KNOWN = new Map(Object.values(ITEMS).flatMap((i) => [[simple(i.name), i.key], [simple(i.name.replace(/\(.*?\)/g, '')), i.key]]));
KNOWN.set('studded leather armor', 'studded').set('half plate armor', 'halfPlate').set('plate', 'plate').set('leather', 'leather').set('crossbow light', 'lightCrossbow').set('crossbow heavy', 'heavyCrossbow').set('crossbow hand', 'handCrossbow').set('hammer light', 'lightHammer');
/** Turn "Longsword, 3 torches, Rope ×2, 10 gp" into items and coins. Anything unknown keeps its name. */
export function readItems(text) {
  const items = [];
  const coins = {};
  for (const raw of String(text || '').split(/[\n,;]+(?![^(]*\))/)) {
    let name = raw.replace(/^[\s•*-]+|[\s.]+$/g, '').replace(/^and\s+/i, '');
    if (!name) continue;
    const money = name.match(/^(\d+)\s*(cp|sp|ep|gp|pp)$/i);
    if (money) {
      coins[money[2].toLowerCase()] = (coins[money[2].toLowerCase()] || 0) + Number(money[1]);
      continue;
    }
    let n = 1;
    let plus = 0;
    const after = name.match(/\s*(?:[×x]\s*(\d+)|\((\d+)\))$/i);
    const before = name.match(/^(\d+)\s*[×x]?\s+/i);
    const whole = KNOWN.get(simple(name));
    if (!whole && after) {
      n = Number(after[1] || after[2]);
      name = name.slice(0, after.index);
    } else if (!whole && before) {
      n = Number(before[1]);
      name = name.slice(before[0].length);
    }
    const magic = name.match(/,?\s*\+([1-3])$|^\+([1-3])\s+/);
    if (magic) {
      plus = Number(magic[1] || magic[2]);
      name = name.replace(magic[0], '');
    }
    const s = simple(name);
    const k = whole || KNOWN.get(s) || KNOWN.get(s.replace(/s$/, ''));
    // arrows and the like are sold by the bundle, so loose ones keep their own count
    const loose = k && /\(\d+\)/.test(ITEMS[k].name) && n > 1;
    items.push({ ...(k && !loose ? { k } : { name: (name.trim() || raw.trim()).slice(0, 60) }), n: Math.max(1, Math.min(999, n)), ...(plus ? { plus } : {}) });
  }
  return { items: items.slice(0, MAX_ITEMS), coins };
}

/** Swap a character's written list for real items. What they fight with is already in their numbers, so it counts as worn. */
export function unpack(sheet) {
  const { items, coins } = readItems(sheet.inventory);
  const had = (sheet.items || []).some((i) => i.on);
  let suit = false;
  let shield = false;
  const list = items.map((i) => {
    const it = ITEMS[i.k];
    const on = !had && (it?.weapon || (it?.armor && !suit) || (it?.shield && !shield));
    if (it?.armor) suit = true;
    if (it?.shield) shield = true;
    return on ? { ...i, on: true } : i;
  });
  return { ...sheet, items: [...(sheet.items || []), ...list].slice(0, MAX_ITEMS), inventory: '', coins: Object.fromEntries(Object.entries(sheet.coins).map(([k, v]) => [k, v + (coins[k] || 0)])) };
}

export const countName = (i, n) => `${n > 1 ? `${n} × ` : ''}${itemName(i)}`;
