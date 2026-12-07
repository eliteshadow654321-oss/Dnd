import { test } from 'node:test';
import assert from 'node:assert/strict';
import { castSpell, shortRest, longRest, deathSave, hitDiceLeft } from '../public/js/shared/play.js';
import { SPELLS, spellByName, spellsFor, spellCounts, castDice } from '../public/js/shared/spells.js';
import { CLASSES, buildCharacter, levelUp } from '../public/js/shared/builder.js';
import { cleanSheet } from '../public/js/shared/sheet.js';

const cleric = () => buildCharacter({ cls: 'cleric', ancestry: 'hill-dwarf', background: 'custom', level: 3, base: { str: 14, dex: 10, con: 14, int: 10, wis: 14, cha: 12 }, skills: ['medicine', 'religion'] });

test('every builder default spell is a known SRD spell, and spell names are unique', () => {
  for (const c of CLASSES) for (const n of [...(c.cantrips || []), ...(c.spells || [])]) assert.ok(spellByName(n), `${c.key}: ${n}`);
  assert.equal(new Set(SPELLS.map((s) => s.name)).size, SPELLS.length);
  assert.ok(spellsFor('wizard', 1).some((s) => s.name === 'Magic Missile'));
  assert.ok(!spellsFor('wizard', 1).some((s) => s.name === 'Fireball'));
  assert.ok(!spellsFor('fighter', 9).length);
});

test('spell counts and cantrip scaling', () => {
  assert.deepEqual(spellCounts('cleric', 3, 3), { cantrips: 3, spells: 6, how: 'prepared' });
  assert.equal(spellCounts('bard', 1).spells, 4);
  assert.equal(spellCounts('paladin', 1, 3).spells, 0);
  assert.equal(castDice(spellByName('Fire Bolt'), 5, 3), '2d10');
  assert.equal(castDice(spellByName('Cure Wounds'), 1, 3), '1d8+3');
});

test('built characters carry a spell list; level-up names new spells', () => {
  const t = cleric();
  assert.ok(t.sheet.spellList.includes('Sacred Flame'));
  assert.ok(t.sheet.spellList.includes('Cure Wounds'));
  const pal = buildCharacter({ cls: 'paladin', ancestry: 'human', background: 'custom', level: 1, base: { str: 15, dex: 10, con: 14, int: 8, wis: 12, cha: 13 } });
  assert.deepEqual(pal.sheet.spellList, []);
  const picked = buildCharacter({ cls: 'wizard', ancestry: 'high-elf', background: 'custom', level: 1, base: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 }, cantrips: ['Ray of Frost'], spellPicks: ['Sleep'] });
  assert.deepEqual(picked.sheet.spellList, ['Ray of Frost', 'Sleep']);
  assert.equal(picked.attacks[0].name, 'Ray of Frost');
  const up = levelUp({ ...picked, sheet: picked.sheet });
  assert.ok(up.patch.sheet.spellList.includes('Sleep'));
  const bard = buildCharacter({ cls: 'bard', ancestry: 'human', background: 'custom', level: 1, base: { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 } });
  assert.ok(levelUp(bard).changes.includes('Learn 1 more spell'));
});

test('cleanSheet keeps spells, hit dice, death saves and coins in bounds', () => {
  const s = cleanSheet({ level: 3, spellList: ['Bless', 'bless', 'x'.repeat(80), 5, 'Light'], hitDiceUsed: 9, death: { s: 7, f: -1 }, coins: { gp: 12.4, sp: 'a', zz: 3 } });
  assert.deepEqual(s.spellList, ['Bless', 'Light']);
  assert.equal(s.hitDiceUsed, 3);
  assert.deepEqual(s.death, { s: 3, f: 0 });
  assert.deepEqual(s.coins, { cp: 0, sp: 0, ep: 0, gp: 12, pp: 0 });
});

test('casting spends the lowest free slot and rolls the right dice', () => {
  const t = cleric();
  const r = castSpell(t, 'Cure Wounds');
  assert.equal(r.slot, 1);
  assert.equal(r.sheet.slots[0].used, 1);
  assert.deepEqual(r.rolls.map((x) => x.expr), ['1d8+2']);
  const up = castSpell(t, 'Guiding Bolt', 2);
  assert.equal(up.slot, 2);
  assert.deepEqual(up.rolls.map((x) => x.expr), ['1d20+4', '5d6']);
  const cantrip = castSpell(t, 'Sacred Flame');
  assert.equal(cantrip.slot, 0);
  assert.match(cantrip.text, /DC 12/);
  assert.ok(castSpell(t, 'Fireball').error);
  t.sheet.slots.forEach((s) => (s.used = s.max));
  assert.match(castSpell(t, 'Bless').error, /No spell slots left/);
});

test('short rest spends hit dice; long rest brings everything back', () => {
  const t = { ...cleric(), hp: 5 };
  t.sheet.slots[0].used = 2;
  const sr = shortRest(t, 2, () => ({ total: 4 }));
  assert.equal(sr.patch.hp, 5 + 2 * (4 + 3));
  assert.equal(sr.patch.sheet.hitDiceUsed, 2);
  assert.equal(sr.patch.sheet.slots[0].used, 2, 'clerics keep slots spent on a short rest');
  const tired = { ...t, ...sr.patch, attacks: [{ name: 'Cure Wounds', uses: 0, maxUses: 4 }] };
  const lr = longRest(tired);
  assert.equal(lr.patch.hp, t.maxHp);
  assert.equal(lr.patch.sheet.slots[0].used, 0);
  assert.equal(lr.patch.sheet.hitDiceUsed, 1);
  assert.equal(lr.patch.attacks[0].uses, 4);
  assert.equal(hitDiceLeft(lr.patch.sheet), 2);
  const lock = buildCharacter({ cls: 'warlock', ancestry: 'human', background: 'custom', level: 2, base: { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 } });
  lock.sheet.slots[0].used = 2;
  assert.equal(shortRest(lock, 0).patch.sheet.slots[0].used, 0);
});

test('death saves: 10+ passes, 1 counts twice, 20 wakes up', () => {
  const t = { ...cleric(), hp: 0 };
  let r = deathSave(t, 12);
  assert.deepEqual(r.patch.sheet.death, { s: 1, f: 0 });
  r = deathSave({ ...t, sheet: r.patch.sheet }, 1);
  assert.deepEqual(r.patch.sheet.death, { s: 1, f: 2 });
  r = deathSave({ ...t, sheet: r.patch.sheet }, 4);
  assert.ok(r.dead);
  r = deathSave(t, 20);
  assert.equal(r.patch.hp, 1);
  assert.deepEqual(r.patch.sheet.death, { s: 0, f: 0 });
});
