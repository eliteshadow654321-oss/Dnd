import test from 'node:test';
import assert from 'node:assert/strict';
import { addItem, changeItems, giveItem, readItems, takeItem, unpack } from '../public/js/shared/items.js';
import { itemName, weightOf } from '../public/js/shared/gear.js';
import { buildCharacter } from '../public/js/shared/builder.js';
import { cleanSheet, heroSheet } from '../public/js/shared/sheet.js';

const hero = (o) => buildCharacter({ cls: 'fighter', ancestry: 'human', background: 'custom', base: { str: 16, dex: 12, con: 14, int: 10, wis: 10, cha: 8 }, ...o });

test('your own items keep their name, note and weight, and can work like a real weapon', () => {
  const t = hero();
  const items = addItem(t.sheet.items, { k: 'longsword', name: 'Frostbrand', n: 1, on: true, plus: 2, text: 'Cold to the touch', wt: 4 });
  const after = changeItems(t, cleanSheet({ ...t.sheet, items }).items);
  const f = after.sheet.items.at(-1);
  assert.deepEqual([itemName(f), f.text, f.wt], ['Frostbrand +2', 'Cold to the touch', 4]);
  const atk = after.attacks.find((a) => a.name === 'Frostbrand +2');
  assert.ok(atk && atk.damage.startsWith('1d8+5'));
  assert.equal(weightOf([f]), 4);
});

test('matching things pile up, different ones do not, and the pack has a limit', () => {
  let l = addItem([], { k: 'torch', n: 2 });
  l = addItem(l, { k: 'torch', n: 3 });
  l = addItem(l, { k: 'torch', n: 1, text: 'soaked' });
  assert.deepEqual(l.map((i) => i.n), [5, 1]);
  assert.equal(takeItem(l, 0, 5).length, 1);
  assert.equal(addItem(Array.from({ length: 80 }, (_, i) => ({ name: `x${i}`, n: 1 })), { name: 'y', n: 1 }), null);
});

test('carrying something never touches armor or attacks; giving away worn armor does', () => {
  const a = { ...hero(), ac: 19, attacks: [{ name: 'House rule', damage: '3d6' }] };
  assert.deepEqual(Object.keys(changeItems(a, addItem(a.sheet.items, { name: 'Key', n: 1 }))), ['sheet']);
  const from = hero();
  const at = from.sheet.items.findIndex((i) => i.k === 'chain');
  assert.ok(at >= 0);
  const r = giveItem(from, { name: 'Mira', ac: 10, sheet: null }, at, 1);
  assert.ok(r.from.ac < from.ac);
  assert.ok(!r.to.sheet.items[0].on && r.to.sheet.items[0].k === 'chain');
  assert.ok(giveItem(from, from, 99, 1).error);
});

test('a written list turns into items without changing the numbers', () => {
  const { items, coins } = readItems('Chain mail, shield, longsword +1, 4 javelins, Rope (50 ft) ×2, 20 arrows, Studded Leather Armor, moonstone, 15 gp');
  assert.deepEqual(items.map((i) => [i.k || i.name, i.n, i.plus || 0]), [['chain', 1, 0], ['shield', 1, 0], ['longsword', 1, 1], ['javelin', 4, 0], ['rope-50-ft', 2, 0], ['arrows', 20, 0], ['studded', 1, 0], ['moonstone', 1, 0]]);
  assert.equal(coins.gp, 15);
  const s = unpack(heroSheet('fighter'));
  assert.equal(s.coins.gp, 10);
  assert.equal(s.inventory, '');
  assert.ok(s.items.find((i) => i.k === 'chain').on);
});
