import test from 'node:test';
import assert from 'node:assert/strict';
import { ANCESTRIES, BACKGROUNDS, CLASSES, buildCharacter } from '../public/js/shared/builder.js';
import { SPELLS, spellByName, spellsFor, suggestSpells } from '../public/js/shared/spells.js';
import { SKILLS } from '../public/js/shared/sheet.js';
import { castSpell } from '../public/js/shared/play.js';

const base = { str: 14, dex: 14, con: 14, int: 12, wis: 12, cha: 12 };
const make = (o) => buildCharacter({ cls: 'fighter', ancestry: 'human', background: 'custom', base, ...o });

test('every species and background is complete, unique and builds', () => {
  const skills = new Set(SKILLS.map((s) => s.key));
  for (const list of [ANCESTRIES, BACKGROUNDS]) assert.equal(new Set(list.map((x) => x.key)).size, list.length);
  for (const a of ANCESTRIES) {
    assert.ok(a.traits.length && a.speed >= 25 && a.speed <= 40, a.name);
    assert.ok((a.skills || []).every((k) => skills.has(k)), a.name);
    const t = make({ ancestry: a.key, rules: a.rules, flex: ['str', 'con'] });
    assert.ok(t.maxHp > 0 && t.sheet.ancestryKey === a.key && t.sheet.race === a.name, a.name);
  }
  for (const b of BACKGROUNDS.filter((x) => x.book)) {
    assert.ok(b.skills.length === 2 && b.skills.every((k) => skills.has(k)), b.name);
    const t = make({ background: b.key });
    assert.ok(b.skills.every((k) => t.sheet.skills[k]) && !/\d gp/.test(t.sheet.inventory), b.name);
  }
});

test('free-choice bonuses, natural armor and species training', () => {
  const owl = make({ ancestry: 'owlin', flex: ['wis', 'dex'] });
  assert.deepEqual([owl.sheet.abilities.wis, owl.sheet.abilities.dex, owl.sheet.abilities.str], [14, 15, 14]);
  const wiz = (ancestry) => make({ cls: 'wizard', ancestry });
  assert.equal(wiz('tortle').ac, 17);
  assert.equal(wiz('lizardfolk').ac, 15);
  assert.equal(make({ ancestry: 'tortle' }).ac, 19, 'a shield still helps the shell');
  assert.equal(make({ ancestry: 'warforged' }).ac, make({}).ac + 1);
  const dwarf = make({ cls: 'wizard', ancestry: 'mountain-dwarf', shop: true, gold: 100, cart: { scale: 1 } });
  assert.equal(dwarf.ac, 16, 'mountain dwarves wear medium armor whatever their class');
});

test('book spells link to their page, and never push free ones out of the suggestions', () => {
  const book = SPELLS.filter((s) => s.book);
  assert.ok(book.length > 180);
  assert.ok(book.every((s) => /^https:\/\/dnd5e\.wikidot\.com\/spell:[a-z0-9-]+$/.test(s.page)));
  for (const n of ['Warding Bond', 'Spike Growth', 'Tiny Hut', 'Wind Wall']) assert.ok(!spellByName(n).book, n);
  for (const c of CLASSES.filter((x) => x.caster !== 'none' && x.key !== 'artificer')) assert.ok(suggestSpells(c.key, 3, 6, c.spells).filter((n) => spellByName(n).book).length <= 1, c.key);
  assert.ok(spellsFor('warlock', 1).some((s) => s.name === 'Hex') && spellsFor('paladin', 5).some((s) => s.name === 'Holy Weapon'));
  const w = make({ cls: 'warlock', level: 5, spellPicks: ['Hunger of Hadar'], cantrips: ['Toll the Dead', 'Magic Stone'] });
  assert.equal(castSpell(w, 'Toll the Dead').rolls[0].expr, '2d8');
  assert.equal(castSpell(w, 'Magic Stone').rolls.length, 2);
  assert.match(castSpell(w, 'Hunger of Hadar').text, /3rd-level slot/);
});
