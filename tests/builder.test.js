import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCharacter, levelUp, finalScores, pointsSpent, rollScores, CLASSES, ANCESTRIES } from '../public/js/shared/builder.js';
import { cleanSheet } from '../public/js/shared/sheet.js';

const base = { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 };

test('a level 1 hill dwarf fighter comes out right', () => {
  const c = buildCharacter({ name: 'Bruni', ancestry: 'hill-dwarf', cls: 'fighter', background: 'acolyte', base, skills: ['athletics', 'perception'], kit: 0 });
  assert.equal(c.sheet.abilities.con, 15); // 13 + 2
  assert.equal(c.sheet.abilities.wis, 13); // 12 + 1
  assert.equal(c.maxHp, 10 + 2 + 1); // d10 + Con + dwarven toughness
  assert.equal(c.ac, 16 + 2 + 1); // chain + shield + Defense
  assert.equal(c.speed, 25);
  assert.equal(c.sight, 60);
  assert.deepEqual(c.attacks[0], { name: 'Longsword', bonus: 4, damage: '1d8+2', range: 1 });
  assert.equal(c.attacks[1].range, 16);
  assert.deepEqual(Object.keys(c.sheet.skills).sort(), ['athletics', 'insight', 'perception', 'religion']);
  assert.deepEqual(c.sheet.saves, ['str', 'con']);
  assert.equal(cleanSheet(c.sheet).classKey, 'fighter', 'the server keeps the class key');
});

test('casters get slots, a cantrip attack and healing', () => {
  const c = buildCharacter({ ancestry: 'human', cls: 'cleric', base: { str: 14, dex: 10, con: 13, int: 8, wis: 15, cha: 12 }, skills: ['medicine', 'history'] });
  assert.equal(c.sheet.slots[0].max, 2);
  assert.equal(c.sheet.spellAbility, 'wis');
  assert.equal(c.attacks[0].name, 'Sacred Flame');
  assert.equal(c.attacks[0].bonus, 3 + 2);
  const heal = c.attacks.find((a) => a.kind === 'heal');
  assert.equal(heal.damage, '1d8+6');
  assert.equal(heal.uses, 2);
  const w = buildCharacter({ ancestry: 'tiefling', cls: 'warlock', base: { str: 8, dex: 14, con: 13, int: 12, wis: 10, cha: 15 } });
  assert.equal(w.sheet.slots[0].max, 1);
  assert.equal(w.attacks[0].name, 'Eldritch Blast');
});

test('half-elves pick two +1s, point buy and rolling work', () => {
  const s = finalScores({ ancestry: 'half-elf', base, bonusPicks: ['str', 'cha'] });
  assert.equal(s.str, 16);
  assert.equal(s.cha, 12, 'can’t double up on Charisma');
  assert.equal(pointsSpent({ str: 15, dex: 15, con: 15, int: 8, wis: 8, cha: 8 }), 27);
  const r = rollScores(() => 0.99);
  assert.deepEqual(r, [18, 18, 18, 18, 18, 18]);
});

test('levelling up adds hit points, features, slots and an ability increase at 4', () => {
  let tok = buildCharacter({ ancestry: 'high-elf', cls: 'wizard', base: { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 } });
  const hp1 = tok.maxHp;
  let r = levelUp(tok);
  assert.equal(r.level, 2);
  assert.equal(r.patch.maxHp, hp1 + 5); // d6 average 4 + Con 1
  assert.ok(r.changes.some((c) => c.includes('Sculpt Spells')));
  tok = { ...tok, ...r.patch };
  tok = { ...tok, ...levelUp(tok).patch };
  assert.throws(() => levelUp(tok), /Pick \+2/);
  r = levelUp(tok, { int: 2 });
  assert.equal(r.patch.sheet.abilities.int, 18);
  assert.equal(r.patch.sheet.level, 4);
  assert.equal(r.patch.sheet.slots[1].max, 3);
  assert.equal(r.patch.attacks[0].name, 'Fire Bolt');
  assert.equal(r.patch.attacks[0].bonus, 4 + 2);
  const f5 = levelUp({ ...buildCharacter({ ancestry: 'human', cls: 'fighter', base, level: 4 }) }).patch;
  assert.equal(f5.attacks[0].count, 2, 'Extra Attack at 5');
});

test('every class and ancestry builds', () => {
  for (const c of CLASSES) for (const a of ANCESTRIES) {
    const t = buildCharacter({ ancestry: a.key, cls: c.key, base: { str: 12, dex: 12, con: 12, int: 12, wis: 12, cha: 12 }, level: 7 });
    assert.ok(t.maxHp > 0 && t.ac >= 10 && t.attacks.length, `${a.name} ${c.name}`);
  }
});

test('2024 rules: background raises abilities and grants an origin feat; half casters cast at level 1', async () => {
  const { bgBonusOk, BACKGROUNDS } = await import('../public/js/shared/builder.js');
  const sage = BACKGROUNDS.find((b) => b.key === 'sage-2024');
  assert.ok(bgBonusOk(sage, { int: 2, wis: 1 }));
  assert.ok(bgBonusOk(sage, { con: 1, int: 1, wis: 1 }));
  assert.ok(!bgBonusOk(sage, { int: 2, cha: 1 }));
  assert.ok(!bgBonusOk(sage, { int: 2, wis: 2 }));
  const base = { str: 8, dex: 14, con: 13, int: 15, wis: 12, cha: 10 };
  const w = buildCharacter({ rules: '2024', ancestry: 'elf-2024', cls: 'wizard', background: 'sage-2024', bgBonus: { int: 2, con: 1 }, base, level: 1 });
  assert.equal(w.sheet.abilities.int, 17);
  assert.equal(w.sheet.abilities.dex, 14, 'species give no ability bonus in 2024');
  assert.equal(w.sheet.rules, '2024');
  assert.match(w.sheet.features, /Origin feat, Magic Initiate \(Wizard\)/);
  const crim = buildCharacter({ rules: '2024', ancestry: 'orc-2024', cls: 'rogue', background: 'criminal-2024', bgBonus: { dex: 2, con: 1 }, base, level: 1 });
  assert.equal(crim.initMod, 3 + 2, 'Alert adds proficiency to initiative');
  assert.equal(crim.sight, 120);
  const pal = buildCharacter({ rules: '2024', ancestry: 'human-2024', cls: 'paladin', background: 'soldier-2024', bgBonus: { str: 2, con: 1 }, base, level: 1 });
  assert.equal(pal.sheet.slots[0].max, 2);
  assert.ok(pal.sheet.spellList.length > 0);
  assert.match(pal.sheet.features, /Weapon Mastery/);
  const up = levelUp(pal);
  assert.equal(up.patch.sheet.rules, '2024');
});
