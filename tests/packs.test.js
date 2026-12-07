import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePack, searchLibrary, excerpt, cleanPack } from '../public/js/shared/packs.js';

test('5etools-style JSON: monsters with attacks, spells, items and tables', () => {
  const p = parsePack(JSON.stringify({
    _meta: { sources: [{ full: 'My Homebrew' }] },
    monster: [{
      name: 'Bog Hag', size: ['M'], type: 'fey', ac: [{ ac: 17, from: ['natural armor'] }], hp: { average: 82, formula: '11d8+33' },
      speed: { walk: 30, swim: 30 }, str: 18, dex: 12, con: 16, int: 13, wis: 14, cha: 16, cr: '5',
      action: [
        { name: 'Multiattack', entries: ['The hag makes two claw attacks.'] },
        { name: 'Claws', entries: ['{@atk mw} {@hit 7} to hit, reach 5 ft., one target. {@h}13 ({@damage 2d8 + 4}) slashing damage.'] },
      ],
    }],
    spell: [{ name: 'Mud Grasp', level: 2, school: 'C', time: [{ number: 1, unit: 'action' }], range: { type: 'point', distance: { type: 'feet', amount: 60 } }, components: { v: true, s: true }, duration: [{ type: 'instant' }], entries: ['Mud rises and grabs a creature you can see.'] }],
    item: [{ name: 'Swamp Lantern', rarity: 'uncommon', entries: ['Sheds green light in a {@dice 20}-foot radius.'] }],
    table: [{ name: 'Swamp Smells', rows: [['1', 'Rot'], ['2', 'Peat smoke']] }],
  }), 'brew.json');
  assert.equal(p.name, 'My Homebrew');
  assert.equal(p.source, '5etools');
  const hag = p.monsters[0];
  assert.equal(hag.ac, 17);
  assert.equal(hag.hp, 82);
  assert.equal(hag.cr, 5);
  assert.equal(hag.initMod, 1);
  assert.deepEqual(hag.attacks[0], { name: 'Claws', bonus: 7, damage: '2d8+4', range: 1, count: 2 });
  assert.equal(p.spells[0].level, 2);
  assert.equal(p.spells[0].school, 'Conjuration');
  assert.match(p.items[0].text, /20-foot radius/);
  assert.deepEqual(p.tables[0].rows, ['Rot', 'Peat smoke']);
});

test('stat blocks pasted as text', () => {
  const p = parsePack(`Goblin
Small humanoid (goblinoid), neutral evil
Armor Class 15 (leather armor, shield)
Hit Points 7 (2d6)
Speed 30 ft.
STR DEX CON INT WIS CHA
8 (-1) 14 (+2) 10 (+0) 10 (+0) 8 (-1) 8 (-1)
Challenge 1/4 (50 XP)
Actions
Scimitar. Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 5 (1d6 + 2) slashing damage.
Shortbow. Ranged Weapon Attack: +4 to hit, range 80/320 ft., one target. Hit: 5 (1d6 + 2) piercing damage.

Wolf
Medium beast, unaligned
Armor Class 13 (natural armor)
Hit Points 11 (2d8 + 2)
Speed 40 ft.
Challenge 1/4 (50 XP)
Actions
Bite. Melee Weapon Attack: +4 to hit, reach 5 ft., one target. Hit: 7 (2d4 + 2) piercing damage.`, 'monsters.txt');
  assert.equal(p.monsters.length, 2);
  const [g, w] = p.monsters;
  assert.equal(g.name, 'Goblin');
  assert.equal(g.ac, 15);
  assert.equal(g.hp, 7);
  assert.equal(g.cr, 0.25);
  assert.equal(g.initMod, 2);
  assert.equal(g.attacks.length, 2);
  assert.deepEqual(g.attacks[1], { name: 'Shortbow', bonus: 4, damage: '1d6+2', range: 16 });
  assert.equal(w.name, 'Wolf');
  assert.equal(w.speed, 40);
  assert.equal(w.attacks[0].damage, '2d4+2');
});

test('random tables and book text', () => {
  const t = parsePack(`What is in the crate?
d6
1-2. Rotten apples
3. A sleeping cat
4-6. Nothing at all`, 'crate.txt');
  assert.equal(t.tables[0].name, 'What is in the crate?');
  assert.equal(t.tables[0].rows.length, 6);
  assert.equal(t.tables[0].rows[1], 'Rotten apples');

  const d = parsePack(`# Chapter 1: The Village
The village of Hollowmere sits beside a black lake.

## Resting
After a long day the heroes may rest at the inn for 5 sp a night.

STRANGE WEATHER
Fog rolls in every night at the third bell.`, 'campaign.md');
  assert.deepEqual(d.docs.map((x) => x.title), ['Chapter 1: The Village', 'Resting', 'Strange Weather']);
  const hits = searchLibrary([{ id: 'k', name: 'Campaign', ...d }], 'where can we rest at night');
  assert.equal(hits[0].name, 'Resting');
  assert.match(excerpt(hits[0].entry.text, 'rest inn'), /5 sp a night/);
});

test('Foundry VTT npc exports become monsters', () => {
  const npc = {
    name: 'Bandit Chief', type: 'npc',
    system: { abilities: { str: { value: 15 }, dex: { value: 16 }, con: { value: 14 }, int: { value: 14 }, wis: { value: 11 }, cha: { value: 14 } },
      attributes: { hp: { value: 65, max: 65 }, ac: { flat: 15 }, movement: { walk: 30 } }, details: { cr: 2 }, traits: { size: 'med' } },
    items: [{ type: 'weapon', name: 'Scimitar', system: { damage: { parts: [['1d6 + @mod', 'slashing']] }, properties: { fin: true }, actionType: 'mwak' } }],
  };
  const p = parsePack(JSON.stringify([npc]), 'bandits.json');
  assert.equal(p.monsters[0].name, 'Bandit Chief');
  assert.equal(p.monsters[0].hp, 65);
  assert.deepEqual(p.monsters[0].attacks[0], { name: 'Scimitar', bonus: 5, damage: '1d6+3', range: 1 });
});

test('cleaning throws away junk', () => {
  assert.equal(cleanPack({ monsters: [{ name: '' }] }), null);
  const p = cleanPack({ monsters: [{ name: 'X', attacks: [{ name: 'Bad', damage: 'rm -rf' }] }] });
  assert.equal(p.monsters[0].attacks[0].name, 'Strike', 'bad dice become a plain attack');
  assert.throws(() => parsePack('{"hello": 1}'), /Couldn't find any/);
});
