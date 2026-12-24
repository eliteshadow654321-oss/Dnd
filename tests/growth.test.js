import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, buildCharacter, levelUp, reequip, classParts, finalScores, attacksFor } from '../public/js/shared/builder.js';
import { ITEMS, WEAPONS, ARMOR, TRAINING, gearStats, pay, price, purse } from '../public/js/shared/gear.js';
import { FEATS } from '../public/js/shared/feats.js';
import { cleanSheet } from '../public/js/shared/sheet.js';
import { hitDicePool, castSpell, shortRest } from '../public/js/shared/play.js';

const base = { str: 15, dex: 14, con: 14, int: 13, wis: 10, cha: 8 };
const make = (o) => buildCharacter({ ancestry: 'human', background: 'custom', base, ...o });

test('fighter 3 / wizard 2: levels, hit points, saves, slots, spells and dice all add up', () => {
  const t = make({ cls: 'fighter', level: 3, extra: [{ cls: 'wizard', level: 2 }] });
  assert.equal(t.sheet.level, 5);
  assert.equal(t.sheet.cls, 'Fighter 3 / Wizard 2');
  assert.deepEqual(t.sheet.classes, [{ key: 'fighter', lv: 3, sub: 'champion' }, { key: 'wizard', lv: 2, sub: 'evocation' }]);
  // Con 15 (+2): 10+2, two fighter levels at 6+2, two wizard levels at 4+2
  assert.equal(t.maxHp, 12 + 16 + 12);
  assert.deepEqual(t.sheet.saves, ['str', 'con']);
  assert.deepEqual(t.sheet.slots.slice(0, 2).map((s) => s.max), [3, 0]);
  assert.equal(t.sheet.spellAbility, 'int');
  assert.ok(t.sheet.spellList.includes('Magic Missile'));
  assert.deepEqual(hitDicePool(t.sheet), [10, 10, 10, 6, 6]);
  assert.match(t.sheet.features, /Action Surge \(level 2 Fighter\)/);
  assert.equal(t.attacks.find((a) => a.name === 'Longsword').count, undefined, 'no Extra Attack before fighter 5');
  assert.equal(t.attacks.find((a) => a.name === 'Fire Bolt').damage, '2d10', 'cantrips grow with total level');
});

test('casters share one slot table and warlock slots sit on top, coming back alone on a short rest', () => {
  const pal = make({ cls: 'paladin', level: 6, extra: [{ cls: 'sorcerer', level: 4 }] }); // 3 + 4 = 7th level caster
  assert.deepEqual(pal.sheet.slots.slice(0, 5).map((s) => s.max), [4, 3, 3, 1, 0]);
  let w = make({ cls: 'wizard', level: 3, extra: [{ cls: 'warlock', level: 3 }] });
  assert.deepEqual(w.sheet.slots.slice(0, 2).map((s) => s.max), [4, 4]);
  w.sheet.slots[0].used = 3;
  w.sheet.slots[1].used = 3;
  w = { ...w, ...shortRest(w, 0).patch };
  assert.deepEqual(w.sheet.slots.slice(0, 2).map((s) => s.used), [3, 1]);
});

test('each spell uses the ability of the class that knows it', () => {
  const t = make({ cls: 'cleric', level: 5, extra: [{ cls: 'wizard', level: 1 }], base: { str: 8, dex: 10, con: 12, int: 13, wis: 17, cha: 8 } });
  const at = (n) => castSpell({ ...t, sheet: { ...t.sheet, spellList: [...t.sheet.spellList, n] } }, n).rolls[0].expr;
  assert.equal(at('Guiding Bolt'), '1d20+7'); // Wis 18, prof 3
  assert.equal(at('Ray of Frost'), '1d20+5'); // Int 14, prof 3
});

test('levelling can grow either class, start a new one, and matches building it from scratch', () => {
  for (const a of CLASSES) for (const b of CLASSES) {
    if (a === b) continue;
    let t = make({ cls: a.key, level: 1 });
    t = { ...t, ...levelUp(t, {}, '', { cls: b.key }).patch };
    t = { ...t, ...levelUp(t, {}, '', { cls: a.key }).patch };
    t = { ...t, ...levelUp(t, {}, '', { cls: b.key }).patch };
    const s = make({ cls: a.key, level: 2, extra: [{ cls: b.key, level: 2 }] });
    const label = `${a.key}/${b.key}`;
    assert.equal(t.maxHp, s.maxHp, `${label} hp`);
    assert.equal(t.ac, s.ac, `${label} ac`);
    assert.equal(t.speed, s.speed, `${label} speed`);
    assert.deepEqual(t.sheet.slots, s.sheet.slots, `${label} slots`);
    assert.equal(t.sheet.cls, s.sheet.cls);
  }
  assert.throws(() => levelUp(make({ cls: 'monk', level: 1, extra: [{ cls: 'bard', level: 1 }, { cls: 'rogue', level: 1 }] }), {}, '', { cls: 'cleric' }), /three/);
  const top = make({ cls: 'monk', level: 15, extra: [{ cls: 'bard', level: 15 }] });
  assert.equal(top.sheet.level, 20);
});

test('feats: every one works at build and level-up, and does what it says', () => {
  const plain = make({ cls: 'fighter', level: 4 });
  for (const f of FEATS) {
    const t = make({ cls: 'fighter', level: 4, feats: [{ key: f.key, ab: f.half?.[0] }] });
    assert.ok(t.sheet.features.includes(`Feat, ${f.name}`));
    assert.equal(t.sheet.feats[0].key, f.key);
    if (f.half) assert.equal(t.sheet.abilities[f.half[0]], plain.sheet.abilities[f.half[0]] + 1);
    let l = make({ cls: 'fighter', level: 3 });
    l = { ...l, ...levelUp(l, {}, '', { feat: { key: f.key, ab: f.half?.[0] } }).patch };
    for (const k of ['maxHp', 'ac', 'speed', 'initMod']) assert.equal(l[k], t[k], `${f.name} ${k}`);
    assert.deepEqual([...l.sheet.saves].sort(), [...t.sheet.saves].sort(), f.name);
  }
  assert.equal(make({ cls: 'fighter', level: 4, feats: [{ key: 'tough' }] }).maxHp, plain.maxHp + 8);
  assert.equal(make({ cls: 'fighter', level: 4, feats: [{ key: 'alert' }] }).initMod, plain.initMod + 5);
  const tough = { ...make({ cls: 'fighter', level: 5 }), ...{} };
  assert.throws(() => levelUp(tough, {}, '', { feat: { key: 'nope' } }), /Pick a feat/);
});

test('the shop: every kit is made of known things, bought gear is worn, and coins are counted', () => {
  for (const c of CLASSES) {
    assert.ok(TRAINING[c.key]);
    c.kits.forEach((k, kit) => {
      const t = make({ cls: c.key, kit });
      assert.ok(t.sheet.items.every((i) => ITEMS[i.k]), c.key);
      assert.deepEqual(gearStats(t.sheet, classParts(t.sheet)).notes, [], `${c.key} is trained in its own kit`);
    });
  }
  const t = make({ cls: 'fighter', shop: true, gold: 125, cart: { chain: 1, longsword: 1, shield: 1, torch: 3 } });
  assert.equal(t.ac, 18);
  assert.deepEqual(t.sheet.coins, { cp: 7, sp: 9, ep: 0, gp: 34, pp: 0 }); // 125 - 100.03 + 10 from the background
  const wiz = make({ cls: 'wizard', shop: true, cart: { chain: 1, quarterstaff: 1 } });
  assert.ok(!wiz.sheet.items.find((i) => i.k === 'chain').on, 'armor they can’t use stays in the pack');
  assert.deepEqual(pay({ pp: 1, gp: 2, ep: 0, sp: 5, cp: 0 }, 3.2), { pp: 0, gp: 9, ep: 0, sp: 3, cp: 0 });
  assert.equal(pay({ gp: 1 }, 2), null);
  assert.equal(purse({ gp: 1, sp: 2, cp: 3 }), 123);
  assert.deepEqual([price(0.05), price(0.5), price(1500)], ['5 cp', '5 sp', '1,500 gp']);
});

test('taking gear on and off changes armor and attacks but keeps hand-made changes', () => {
  const t = make({ cls: 'fighter' });
  t.ac += 1; // a ring of protection the DM handed out
  t.attacks.push({ name: 'Bite', bonus: 3, damage: '1d4' });
  const off = reequip(t, t.sheet.items.map((i) => (i.k === 'shield' || i.k === 'longsword' ? { ...i, on: false } : i)));
  assert.equal(off.ac, t.ac - 2);
  assert.deepEqual(off.attacks.map((a) => a.name), ['Light crossbow', 'Bite']);
  const magic = reequip({ ...t, ...off }, t.sheet.items.map((i) => (i.k === 'longsword' ? { ...i, on: true, plus: 2 } : i)));
  assert.equal(magic.ac, t.ac);
  const strong = reequip(t, t.sheet.items, { abilities: { ...t.sheet.abilities, str: 20, dex: 18 } });
  assert.deepEqual([strong.attacks[0].bonus, strong.initMod, strong.ac], [5 + 2, 4, t.ac]);
  const sword = magic.attacks.find((a) => a.name === 'Longsword +2');
  assert.deepEqual([sword.bonus, sword.damage], [2 + 3 + 2, '1d8+5']);
});

test('the server keeps classes, feats and gear, and drops nonsense', () => {
  const s = cleanSheet({ level: 3, classes: [{ key: 'bard', lv: 2 }, { key: '<x>', lv: 1 }], feats: [{ key: 'lucky' }, { key: 'lucky' }, { key: 'zzz' }], items: [{ k: 'dagger', n: 2, on: true, plus: 9 }, { name: 'Odd key' }, { k: '<b>' }, null] });
  assert.deepEqual(s.classes, [{ key: 'bard', lv: 2 }]);
  assert.deepEqual(s.feats, [{ key: 'lucky' }]);
  assert.deepEqual(s.items, [{ k: 'dagger', n: 2, on: true, plus: 3 }, { name: 'Odd key', n: 1 }]);
  assert.equal(Object.keys(WEAPONS).length + Object.keys(ARMOR).length, 48);
  assert.ok(attacksFor(make({ cls: 'rogue' }).sheet).length && finalScores({ base, ancestry: 'human' }).str === 16);
});
