import test from 'node:test';
import assert from 'node:assert/strict';
import { importCharacter, exportCharacter } from '../public/js/shared/sheetimport.js';

test('imports a plain-text sheet', () => {
  const r = importCharacter(`Thorin Oakenhelm
Level 5 Hill Dwarf Fighter
STR 16 DEX 12 CON 15 INT 10 WIS 13 CHA 8
AC 18  HP 44  Speed 25
Saving Throws: Str +6, Con +5
Skills: Athletics +6, Perception +4, Intimidation (expertise)
Equipment: Longsword, shield, chain mail`);
  assert.equal(r.name, 'Thorin Oakenhelm');
  assert.equal(r.sheet.level, 5);
  assert.equal(r.sheet.cls, 'Fighter');
  assert.equal(r.sheet.race, 'Hill Dwarf');
  assert.equal(r.sheet.abilities.str, 16);
  assert.equal(r.sheet.abilities.cha, 8);
  assert.deepEqual(r.sheet.saves.sort(), ['con', 'str']);
  assert.equal(r.sheet.skills.athletics, 1);
  assert.equal(r.sheet.skills.perception, 1);
  assert.equal(r.sheet.skills.intimidation, 2);
  assert.equal(r.ac, 18);
  assert.equal(r.maxHp, 44);
  assert.equal(r.speed, 25);
  assert.match(r.sheet.inventory, /Longsword/);
});

test('imports a stat-block row and spots expertise from the bonus', () => {
  const r = importCharacter(`Name: Pip
Halfling Rogue 3
STR DEX CON INT WIS CHA
8 (-1) 17 (+3) 14 (+2) 12 (+1) 13 (+1) 12 (+1)
Armor Class 14, Hit Points 21
Stealth +7
Acrobatics +5`);
  assert.equal(r.name, 'Pip');
  assert.equal(r.sheet.abilities.dex, 17);
  assert.equal(r.sheet.abilities.str, 8);
  assert.equal(r.sheet.level, 3);
  assert.equal(r.sheet.skills.stealth, 2);
  assert.equal(r.sheet.skills.acrobatics, 1);
  assert.equal(r.ac, 14);
  assert.equal(r.maxHp, 21);
});

test('imports a Foundry VTT dnd5e actor export', () => {
  const actor = {
    name: 'Seraphine', type: 'character',
    system: {
      abilities: { str: { value: 8 }, dex: { value: 14 }, con: { value: 13, proficient: 0 }, int: { value: 17, proficient: 1 }, wis: { value: 12, proficient: 1 }, cha: { value: 10 } },
      skills: { arc: { value: 1 }, his: { value: 2 }, ste: { value: 0 } },
      attributes: { hp: { value: 20, max: 22 }, ac: { flat: 12 }, movement: { walk: 30 }, spellcasting: 'int' },
      spells: { spell1: { value: 3, max: 4 }, spell2: { value: 2, max: 2 } },
      details: { biography: { value: '<p>Bookish.</p>' } },
    },
    items: [
      { type: 'class', name: 'Wizard', system: { levels: 4 } },
      { type: 'race', name: 'High Elf' },
      { type: 'spell', name: 'Fire Bolt', system: { level: 0 } },
      { type: 'spell', name: 'Shield', system: { level: 1 } },
      { type: 'weapon', name: 'Dagger', system: { damage: { parts: [['1d4 + @mod', 'piercing']] }, properties: { fin: true }, range: { value: 20 }, actionType: 'mwak' } },
    ],
  };
  const r = importCharacter(JSON.stringify(actor));
  assert.equal(r.source, 'Foundry VTT');
  assert.equal(r.name, 'Seraphine');
  assert.equal(r.sheet.cls, 'Wizard');
  assert.equal(r.sheet.level, 4);
  assert.equal(r.sheet.race, 'High Elf');
  assert.deepEqual(r.sheet.saves.sort(), ['int', 'wis']);
  assert.equal(r.sheet.skills.arcana, 1);
  assert.equal(r.sheet.skills.history, 2);
  assert.equal(r.sheet.slots[0].max, 4);
  assert.equal(r.sheet.slots[0].used, 1);
  assert.match(r.sheet.spells, /Cantrips: Fire Bolt/);
  assert.equal(r.maxHp, 22);
  assert.equal(r.hp, 20);
  assert.equal(r.ac, 12);
  assert.equal(r.attacks[0].name, 'Dagger');
  assert.equal(r.attacks[0].bonus, 4); // dex +2, prof +2
  assert.equal(r.attacks[0].damage, '1d4+2');
});

test('round-trips an Emberhold export', () => {
  const token = { name: 'Bram', ac: 15, maxHp: 30, speed: 30, attacks: [{ name: 'Axe', bonus: 5, damage: '1d12+3', range: 1 }], sheet: importCharacter('STR 17 DEX 10 CON 16 INT 8 WIS 12 CHA 10 Barbarian 4').sheet };
  const r = importCharacter(JSON.stringify(exportCharacter(token)));
  assert.equal(r.name, 'Bram');
  assert.equal(r.sheet.abilities.str, 17);
  assert.equal(r.sheet.cls, 'Barbarian');
  assert.equal(r.attacks[0].name, 'Axe');
});

test('explains what is missing when nothing is found', () => {
  assert.throws(() => importCharacter('hello there'), /Couldn't find any character details/);
  assert.throws(() => importCharacter('{"foo":1}'), /isn't a character/);
});

test('D&D Beyond: a public character JSON comes in with scores, skills, spells, HP, AC and coins', async () => {
  const fs = await import('node:fs');
  const { ddbCharacterId } = await import('../public/js/shared/sheetimport.js');
  assert.equal(ddbCharacterId('https://www.dndbeyond.com/characters/12345678'), '12345678');
  assert.equal(ddbCharacterId('dndbeyond.com/profile/someone/characters/987654/builder'), '987654');
  assert.equal(ddbCharacterId('https://example.com/characters/1234'), null);
  const r = importCharacter(fs.readFileSync(new URL('./fixtures/ddb-character.json', import.meta.url), 'utf8'));
  assert.equal(r.source, 'D&D Beyond');
  assert.equal(r.name, 'Brindle Ashfoot');
  assert.equal(r.sheet.abilities.dex, 16);
  assert.equal(r.sheet.abilities.cha, 9);
  assert.equal(r.sheet.level, 3);
  assert.equal(r.sheet.classKey, 'cleric');
  assert.match(r.sheet.cls, /Cleric \(Life Domain\)/);
  assert.deepEqual(r.sheet.saves.sort(), ['cha', 'wis']);
  assert.equal(r.sheet.skills.sleight, 2);
  assert.equal(r.sheet.skills.medicine, 1);
  assert.deepEqual(r.sheet.spellList.sort(), ['Bless', 'Cure Wounds', 'Sacred Flame']);
  assert.deepEqual(r.sheet.slots[0], { max: 4, used: 1 });
  assert.equal(r.maxHp, 17 + 1 * 3);
  assert.equal(r.hp, 15);
  assert.equal(r.ac, 14 + 2 + 2);
  assert.equal(r.speed, 25);
  assert.equal(r.sheet.coins.gp, 41);
  assert.equal(r.sheet.hitDiceUsed, 1);
  assert.ok(!/Destroy Undead|Speed/.test(r.sheet.features));
  assert.equal(r.attacks[0].name, 'Mace');
});
