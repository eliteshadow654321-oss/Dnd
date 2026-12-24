import test from 'node:test';
import assert from 'node:assert/strict';
import { CLASSES, buildCharacter, levelUp, classTable, subclassLevel, asiLevels } from '../public/js/shared/builder.js';
import { SUBCLASSES, SOURCES } from '../public/js/shared/subclasses.js';
import { spellsFor } from '../public/js/shared/spells.js';

const base = { str: 14, dex: 14, con: 14, int: 14, wis: 14, cha: 14 };

test('every class has its subclasses, with unique keys, a known book and features that start on time', () => {
  assert.equal(CLASSES.length, 13);
  assert.deepEqual(Object.keys(SUBCLASSES).sort(), CLASSES.map((c) => c.key).sort());
  for (const c of CLASSES) {
    const list = SUBCLASSES[c.key];
    assert.equal(new Set(list.map((s) => s.key)).size, list.length);
    assert.ok(c.beyondSrd || list.some((s) => s.srd), c.key);
    for (const s of list) {
      assert.ok(SOURCES[s.source] && s.text && /^[a-z-]{1,30}$/.test(s.key), s.name);
      assert.equal(s.features[0][0], c.subclass[0], s.name);
      assert.ok(s.features.every(([lv, n], i) => n && lv <= 20 && (!i || lv >= s.features[i - 1][0])), s.name);
      if (s.srd) assert.ok(s.features.every((f) => f[2]), s.name);
    }
    assert.equal(classTable(c).length, 20);
  }
});

test('every subclass builds and climbs from 1 to 20', () => {
  for (const c of CLASSES) for (const s of SUBCLASSES[c.key]) {
    let t = buildCharacter({ ancestry: 'human', cls: c.key, base, level: 1, subclass: s.key });
    for (let lv = 2; lv <= 20; lv++) {
      const r = levelUp(t, asiLevels(c).includes(lv) ? { con: 2 } : {}, s.key);
      t = { ...t, ...r.patch };
    }
    assert.equal(t.sheet.subclassKey, s.key);
    for (const [, n] of s.features) assert.ok(t.sheet.features.includes(n), `${s.name}: ${n}`);
  }
});

test('a subclass only changes what it should', () => {
  const sor = (subclass) => buildCharacter({ ancestry: 'human', cls: 'sorcerer', base, level: 3, subclass });
  assert.equal(sor('draconic').ac - sor('storm-sorcery').ac, 3);
  assert.equal(sor('draconic').maxHp - sor('storm-sorcery').maxHp, 3);
  const f = buildCharacter({ ancestry: 'human', cls: 'fighter', base, level: 5, subclass: 'samurai' });
  assert.equal(f.sheet.subclass, 'Samurai');
  assert.ok(f.sheet.features.includes('Fighting Spirit') && !f.sheet.features.includes('Improved Critical'));
  assert.equal(buildCharacter({ ancestry: 'human', cls: 'fighter', base, level: 2, subclass: 'samurai' }).sheet.subclassKey, undefined);
  assert.equal(subclassLevel(CLASSES.find((c) => c.key === 'cleric'), '2024'), 3);
});

test('artificers cast from level 1 and have spells to pick', () => {
  const a = buildCharacter({ ancestry: 'rock-gnome', cls: 'artificer', base, level: 1 });
  assert.equal(a.sheet.slots[0].max, 2);
  assert.ok(spellsFor('artificer', 0).length >= 12 && spellsFor('artificer', 3).length >= 40);
  assert.equal(buildCharacter({ ancestry: 'human', cls: 'artificer', base, level: 5 }).sheet.slots[1].max, 2);
});

test('spells reach 9th level, every row is well formed, and each caster has something at every level', async () => {
  const { SPELLS, spellByName, suggestSpells } = await import('../public/js/shared/spells.js');
  const { slotsFor } = await import('../public/js/shared/builder.js');
  const { roll: rollDice } = await import('../public/js/shared/dice.js');
  assert.equal(new Set(SPELLS.map((s) => s.name)).size, SPELLS.length);
  for (const s of SPELLS) {
    assert.ok(s.name && s.level >= 0 && s.level <= 9 && /^[A-Z]+$/.test(s.classes) && s.time && s.range && s.text.length > 15, s.name);
    if (s.roll) assert.ok(rollDice(s.roll.dice.replace('+mod', '+3')).total > 0, s.name);
  }
  for (const c of CLASSES.filter((x) => x.caster !== 'none')) {
    const top = slotsFor(c, 20).reduce((m, sl, i) => (sl.max ? i + 1 : m), 0);
    for (let lv = 1; lv <= top; lv++) assert.ok(SPELLS.some((s) => s.level === lv && spellsFor(c.key).includes(s)), `${c.key} level ${lv}`);
    const picks = suggestSpells(c.key, top, 15, c.spells);
    assert.equal(new Set(picks).size, 15);
    assert.ok(picks.some((n) => spellByName(n).level === top), c.key);
  }
});

test('a warlock’s Mystic Arcanum is one cast a day and never fuels other spells', async () => {
  const { castSpell, shortRest } = await import('../public/js/shared/play.js');
  const w = buildCharacter({ cls: 'warlock', ancestry: 'human', background: 'custom', level: 11, base: { str: 8, dex: 14, con: 13, int: 10, wis: 12, cha: 15 }, spellPicks: ['Hold Monster', 'Circle of Death'] });
  assert.deepEqual(w.sheet.slots.map((s) => s.max), [0, 0, 0, 0, 3, 1, 0, 0, 0]);
  let t = w;
  for (let i = 0; i < 3; i++) t = { ...t, sheet: castSpell(t, 'Hold Monster').sheet };
  assert.ok(castSpell(t, 'Hold Monster').error);
  t = { ...t, sheet: castSpell(t, 'Circle of Death').sheet };
  assert.ok(castSpell(t, 'Circle of Death').error);
  t = { ...t, ...shortRest(t, 0).patch };
  assert.ok(!castSpell(t, 'Hold Monster').error && castSpell(t, 'Circle of Death').error);
});

test('level boosts raise scores up to 20, and the details survive cleaning', () => {
  const f = buildCharacter({ cls: 'fighter', ancestry: 'half-orc', background: 'town-guard', level: 8, base: { str: 15, dex: 14, con: 13, int: 8, wis: 12, cha: 10 }, boosts: { str: 3, con: 3 }, bio: { flaw: 'Bets on everything', junk: 'x' } });
  assert.equal(f.sheet.abilities.str, 20);
  assert.equal(f.sheet.abilities.con, 17);
  assert.equal(f.sheet.bio.flaw, 'Bets on everything');
  assert.equal(f.sheet.bio.junk, undefined);
});
