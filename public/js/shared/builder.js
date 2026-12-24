// Character builder rules, from the 5e System Reference Document 5.1 (CC BY 4.0).
// Descriptions are short summaries in our own words. Everything is plain data plus a few
// functions that turn builder choices into a finished token and sheet, and level it up.
import { ABILITIES, SKILLS, blankSheet, cleanSheet, abilityMod, profForLevel } from './sheet.js';
import { arcana, spellByName, spellCounts, spellsFor } from './spells.js';
import { SUBCLASSES, defaultSubclass, findSubclass } from './subclasses.js';
import { ARMOR, ITEMS, WEAPONS, gearStats } from './gear.js';
import { cleanFeats, featSum, findFeat } from './feats.js';
import { MORE_BACKGROUNDS, MORE_SPECIES } from './lineages.js';

const AB = ABILITIES.map((a) => a.key);
const skillKey = (name) => SKILLS.find((s) => s.name.toLowerCase() === name.toLowerCase())?.key;
const ALL_SKILLS = SKILLS.map((s) => s.key);

// ---------------------------------------------------------------- ancestries
export const ANCESTRIES = [
  { key: 'hill-dwarf', name: 'Hill Dwarf', bonus: { con: 2, wis: 1 }, speed: 25, darkvision: 60, hpPerLevel: 1,
    traits: ['Darkvision 60 ft.', 'Dwarven Resilience: advantage on saves against poison, resistance to poison damage.', 'Stonecunning: double proficiency on History checks about stonework.', 'Dwarven Toughness: +1 hit point per level.'] },
  { key: 'high-elf', name: 'High Elf', bonus: { dex: 2, int: 1 }, speed: 30, darkvision: 60, skills: ['perception'], cantrip: true,
    traits: ['Darkvision 60 ft.', 'Keen Senses: proficient in Perception.', 'Fey Ancestry: advantage against being charmed; magic can’t put you to sleep.', 'Trance: 4 hours of meditation instead of sleep.', 'One wizard cantrip (Intelligence).'] },
  { key: 'lightfoot-halfling', name: 'Lightfoot Halfling', bonus: { dex: 2, cha: 1 }, speed: 25, size: 'Small',
    traits: ['Lucky: reroll a natural 1 on an attack, check or save.', 'Brave: advantage on saves against being frightened.', 'Halfling Nimbleness: move through the space of bigger creatures.', 'Naturally Stealthy: can hide behind a bigger creature.'] },
  { key: 'human', name: 'Human', bonus: { str: 1, dex: 1, con: 1, int: 1, wis: 1, cha: 1 }, speed: 30,
    traits: ['+1 to every ability score.', 'One extra language.'] },
  { key: 'dragonborn', name: 'Dragonborn', bonus: { str: 2, cha: 1 }, speed: 30, breath: true,
    traits: ['Draconic Ancestry: pick a dragon color for your breath weapon and resistance.', 'Breath Weapon: 2d6 damage in an area (Dex or Con save for half), once per short rest; grows with level.', 'Damage resistance to your ancestry’s damage type.'] },
  { key: 'rock-gnome', name: 'Rock Gnome', bonus: { int: 2, con: 1 }, speed: 25, darkvision: 60, size: 'Small',
    traits: ['Darkvision 60 ft.', 'Gnome Cunning: advantage on Int, Wis and Cha saves against magic.', 'Artificer’s Lore and Tinker: build tiny clockwork toys.'] },
  { key: 'half-elf', name: 'Half-Elf', bonus: { cha: 2 }, choose: { count: 2, amount: 1, not: ['cha'] }, speed: 30, darkvision: 60, extraSkills: 2,
    traits: ['Darkvision 60 ft.', 'Fey Ancestry: advantage against being charmed; magic can’t put you to sleep.', 'Skill Versatility: two extra skills of your choice.', '+1 to two ability scores of your choice.'] },
  { key: 'half-orc', name: 'Half-Orc', bonus: { str: 2, con: 1 }, speed: 30, darkvision: 60, skills: ['intimidation'],
    traits: ['Darkvision 60 ft.', 'Menacing: proficient in Intimidation.', 'Relentless Endurance: drop to 1 hit point instead of 0, once per long rest.', 'Savage Attacks: roll one extra weapon die on a critical hit.'] },
  { key: 'tiefling', name: 'Tiefling', bonus: { cha: 2, int: 1 }, speed: 30, darkvision: 60,
    traits: ['Darkvision 60 ft.', 'Hellish Resistance: resistance to fire damage.', 'Infernal Legacy: thaumaturgy cantrip; later hellish rebuke and darkness once a day each.'] },
  // 2024 rules (SRD 5.2): species give traits only; ability increases come from the background
  ...[
    { key: 'dragonborn', name: 'Dragonborn', speed: 30, darkvision: 60, breath: true,
      traits: ['Draconic Ancestry: a dragon type sets your breath weapon’s damage and a resistance.', 'Breath Weapon: a cone or line of energy instead of one attack (Dex save), a few times per long rest; grows with level.', 'Darkvision 60 ft.', 'Draconic Flight from level 5: spectral wings for a short time once per long rest.'] },
    { key: 'dwarf', name: 'Dwarf', speed: 30, darkvision: 120, hpPerLevel: 1,
      traits: ['Darkvision 120 ft.', 'Dwarven Resilience: resistance to poison damage, advantage against being poisoned.', 'Dwarven Toughness: +1 hit point per level.', 'Stonecunning: sense nearby stone for a short time, a few times per long rest.'] },
    { key: 'elf', name: 'Elf', speed: 30, darkvision: 60, skills: ['perception'],
      traits: ['Darkvision 60 ft.', 'Elven Lineage: drow, high elf or wood elf, each with a cantrip and more spells as you level.', 'Fey Ancestry: advantage against being charmed.', 'Keen Senses: proficient in Perception (or Insight or Survival).', 'Trance: a long rest takes 4 hours.'] },
    { key: 'gnome', name: 'Gnome', speed: 30, darkvision: 60, size: 'Small',
      traits: ['Darkvision 60 ft.', 'Gnomish Cunning: advantage on Intelligence, Wisdom and Charisma saves.', 'Gnomish Lineage: forest gnome (talk to small animals) or rock gnome (clockwork toys).'] },
    { key: 'goliath', name: 'Goliath', speed: 35,
      traits: ['Giant Ancestry: a giant’s gift such as cloud jaunt, fire burn or stone endurance, a few times per long rest.', 'Large Form from level 5: grow to Large for a few minutes once per long rest.', 'Powerful Build: count as one size bigger for carrying and pushing.', 'Speed 35 ft.'] },
    { key: 'halfling', name: 'Halfling', speed: 30, size: 'Small',
      traits: ['Brave: advantage against being frightened.', 'Halfling Nimbleness: move through the space of bigger creatures.', 'Luck: reroll a natural 1 on any d20 test.', 'Naturally Stealthy: hide behind a bigger creature.'] },
    { key: 'human', name: 'Human', speed: 30, extraSkills: 4,
      traits: ['Resourceful: Heroic Inspiration after every long rest.', 'Skillful: one extra skill.', 'Versatile: an extra origin feat (Skilled: three more skills).'] },
    { key: 'orc', name: 'Orc', speed: 30, darkvision: 120,
      traits: ['Adrenaline Rush: Dash as a bonus action and gain temporary hit points, a few times per short rest.', 'Darkvision 120 ft.', 'Relentless Endurance: drop to 1 hit point instead of 0, once per long rest.'] },
    { key: 'tiefling', name: 'Tiefling', speed: 30, darkvision: 60,
      traits: ['Darkvision 60 ft.', 'Fiendish Legacy: abyssal, chthonic or infernal, with a resistance and a cantrip, and more spells as you level.', 'Otherworldly Presence: the thaumaturgy cantrip.'] },
  ].map((a) => ({ ...a, key: `${a.key}-2024`, bonus: {}, rules: '2024' })),
  ...MORE_SPECIES,
];

// ---------------------------------------------------------------- backgrounds
export const BACKGROUNDS = [
  { key: 'acolyte', name: 'Acolyte', skills: ['insight', 'religion'], text: 'You served in a temple. Shelter of the Faithful: you and your companions get free healing and care at temples of your faith.', gear: 'Holy symbol, prayer book, 5 sticks of incense, vestments, common clothes, 15 gp' },
  // Emberhold's own ready-made pasts: any two skills that fit, as the rules allow
  { key: 'town-guard', name: 'Town guard', skills: ['athletics', 'intimidation'], text: 'You walked the walls at night and broke up fights by day.', gear: 'Old uniform badge, a whistle, a lantern, common clothes, 10 gp' },
  { key: 'street-kid', name: 'Street kid', skills: ['sleight', 'stealth'], text: 'You grew up with no home, quick fingers and a good sense of when to run.', gear: 'A small knife, a map of the city’s back alleys, a pet mouse, common clothes, 10 gp' },
  { key: 'book-keeper', name: 'Library apprentice', skills: ['arcana', 'history'], text: 'You spent your youth among dusty shelves, reading things you weren’t supposed to.', gear: 'Ink and quill, a half-finished notebook, a library key, common clothes, 10 gp' },
  { key: 'healers-helper', name: 'Healer’s helper', skills: ['medicine', 'insight'], text: 'You mixed herbs and held hands at a village healer’s door.', gear: 'Bundle of dried herbs, clean bandages, a mortar and pestle, common clothes, 10 gp' },
  { key: 'woods-child', name: 'Child of the woods', skills: ['survival', 'nature'], text: 'You were raised far from any road and know the forest better than any town.', gear: 'A hunting trap, an animal’s tooth on a cord, a walking staff, traveler’s clothes, 10 gp' },
  { key: 'stage-player', name: 'Traveling player', skills: ['performance', 'persuasion'], text: 'You went from town to town with a painted wagon, singing for your supper.', gear: 'A musical instrument, a stage costume, a letter from an admirer, 10 gp' },
  { key: 'deckhand', name: 'Deckhand', skills: ['athletics', 'perception'], text: 'You hauled ropes, watched the horizon and learned to sleep in a storm.', gear: '50 ft of rope, a lucky coin, a belaying pin, common clothes, 10 gp' },
  { key: 'con-artist', name: 'Smooth talker', skills: ['deception', 'persuasion'], text: 'You could sell a farmer his own cow, and once you did.', gear: 'A set of fine clothes, a fake seal, a deck of marked cards, 10 gp' },
  { key: 'estate-heir', name: 'Heir to a small estate', skills: ['history', 'persuasion'], text: 'You had tutors, manners and a family name that opens some doors.', gear: 'Fine clothes, a signet ring, a family letter, 10 gp' },
  { key: 'custom', name: 'Your own background', choose: 2, text: 'Make up your own past: a soldier, sailor, scholar, street kid… Pick any two skills that fit it.', gear: 'A set of clothes, a keepsake from your past, 10 gp' },
  // 2024 rules: each background raises three abilities (+2/+1 or +1/+1/+1) and gives an origin feat
  { key: 'acolyte-2024', rules: '2024', name: 'Acolyte', abilities: ['int', 'wis', 'cha'], feat: 'Magic Initiate (Cleric)', skills: ['insight', 'religion'], text: 'You served in a temple, copying texts and helping at rites.', gear: 'Calligrapher’s supplies, book of prayers, holy symbol, parchment, robe, 8 gp' },
  { key: 'criminal-2024', rules: '2024', name: 'Criminal', abilities: ['dex', 'con', 'int'], feat: 'Alert', skills: ['sleight', 'stealth'], text: 'You made a living in dark alleys, picking pockets and breaking into houses.', gear: '2 daggers, thieves’ tools, crowbar, 2 pouches, traveler’s clothes, 16 gp' },
  { key: 'sage-2024', rules: '2024', name: 'Sage', abilities: ['con', 'int', 'wis'], feat: 'Magic Initiate (Wizard)', skills: ['arcana', 'history'], text: 'You spent years in libraries and with scholars, learning the lore of the world.', gear: 'Quarterstaff, calligrapher’s supplies, history book, parchment, robe, 8 gp' },
  { key: 'soldier-2024', rules: '2024', name: 'Soldier', abilities: ['str', 'dex', 'con'], feat: 'Savage Attacker', skills: ['athletics', 'intimidation'], text: 'You trained for war from a young age and know the rhythm of battle.', gear: 'Spear, shortbow, 20 arrows, gaming set, healer’s kit, quiver, traveler’s clothes, 14 gp' },
  ...MORE_BACKGROUNDS,
];

export const ORIGIN_FEATS = {
  Alert: 'Add your proficiency bonus to initiative, and you can swap initiative with a willing ally.',
  'Magic Initiate (Cleric)': 'Two cleric cantrips and one 1st-level cleric spell, which you can cast once per long rest without a slot.',
  'Magic Initiate (Wizard)': 'Two wizard cantrips and one 1st-level wizard spell, which you can cast once per long rest without a slot.',
  'Savage Attacker': 'Once per turn, roll a weapon’s damage dice twice and use either roll.',
  Skilled: 'Proficiency in three more skills.',
};
const INITIATE = { 'Magic Initiate (Cleric)': { ability: 'wis', spells: ['Guidance', 'Sacred Flame', 'Bless'] }, 'Magic Initiate (Wizard)': { ability: 'int', spells: ['Fire Bolt', 'Mage Hand', 'Magic Missile'] } };
export const RULES = { '2014': 'SRD 5.1 (2014 rules)', '2024': 'SRD 5.2 (2024 rules)' };
const MARTIAL = ['barbarian', 'fighter', 'paladin', 'ranger', 'rogue'];

/** 2024 background bonus: { int: 2, wis: 1 } or { int: 1, wis: 1, cha: 1 } using only the background's three abilities. */
export function bgBonusOk(bg, bonus) {
  if (!bg?.abilities) return false;
  const e = Object.entries(bonus || {}).filter(([, v]) => v);
  if (e.some(([k, v]) => !bg.abilities.includes(k) || (v !== 1 && v !== 2))) return false;
  const vals = e.map(([, v]) => v).sort();
  return (vals.length === 2 && vals[0] === 1 && vals[1] === 2) || (vals.length === 3 && vals.every((v) => v === 1));
}

// ---------------------------------------------------------------- classes
// caster: full | half | pact | none. Features: [level, name, what it does]
export const CLASSES = [
  { key: 'artificer', name: 'Artificer', hitDie: 8, saves: ['con', 'int'], primary: ['int', 'con'], skillCount: 2, skills: ['Arcana', 'History', 'Investigation', 'Medicine', 'Nature', 'Perception', 'Sleight of Hand'], caster: 'artificer', spellAbility: 'int',
    blurb: 'An inventor who puts magic into everyday things.', kits: [{ name: 'Light crossbow and scale mail', armor: 'scale', shield: true, weapons: ['lightCrossbow', 'dagger'], gear: 'Scale mail, shield, light crossbow and 20 bolts, dagger, thieves’ tools, dungeoneer’s pack' }],
    cantrips: ['Fire Bolt', 'Mending'], spells: ['Cure Wounds', 'Faerie Fire', 'Detect Magic'], heal: 'Cure Wounds', subclass: [3, 'Artificer Specialist'], beyondSrd: true,
    features: [[1, 'Magical Tinkering', 'Give tiny objects a small magical trick, like light, a smell or a recorded message.'], [1, 'Spellcasting', 'Intelligence-based spells cast through your tools; prepare spells each day.'], [2, 'Infuse Item', 'Turn ordinary gear into magic items after a long rest.'], [3, 'The Right Tool for the Job', 'Make a set of artisan’s tools out of magic.'], [6, 'Tool Expertise', 'Double proficiency with tools.'], [7, 'Flash of Genius', 'Use your reaction to add Intelligence to a nearby check or save.'], [10, 'Magic Item Adept', 'Attune to four magic items, and craft simple ones faster.'], [11, 'Spell-Storing Item', 'Put a low-level spell in an object for anyone to use.'], [14, 'Magic Item Savant', 'Attune to five magic items, whatever they require.'], [18, 'Magic Item Master', 'Attune to six magic items.'], [20, 'Soul of Artifice', 'A bonus to saves for each attuned item, and a way to cheat death.']] },
  { key: 'barbarian', name: 'Barbarian', hitDie: 12, saves: ['str', 'con'], primary: ['str', 'con'], skillCount: 2,
    skills: ['Animal Handling', 'Athletics', 'Intimidation', 'Nature', 'Perception', 'Survival'], caster: 'none', unarmored: 'con',
    blurb: 'A fierce warrior who fights in a battle rage.', kits: [{ name: 'Greataxe and handaxes', armor: 'none', weapons: ['greataxe', 'handaxe'], gear: 'Greataxe, two handaxes, explorer’s pack, four javelins' }],
    subclass: [3, 'Path of the Berserker'],
    features: [[1, 'Rage', 'Bonus action: advantage on Strength checks and saves, +2 melee damage, resistance to bludgeoning, piercing and slashing. Uses grow with level.'], [1, 'Unarmored Defense', 'AC 10 + Dex + Con without armor.'], [2, 'Reckless Attack', 'Advantage on your Strength attacks this turn, but attacks against you have advantage too.'], [2, 'Danger Sense', 'Advantage on Dex saves against effects you can see.'], [5, 'Extra Attack', 'Attack twice when you take the Attack action.'], [5, 'Fast Movement', '+10 ft. speed without heavy armor.'], [7, 'Feral Instinct', 'Advantage on initiative.'], [9, 'Brutal Critical', 'One extra weapon die on critical hits.'], [11, 'Relentless Rage', 'Drop to 1 hp instead of 0 while raging (Con save).'], [15, 'Persistent Rage', 'Rage only ends early if you choose.'], [18, 'Indomitable Might', 'Strength checks are at least your Strength score.'], [20, 'Primal Champion', '+4 Strength and Constitution.']] },
  { key: 'bard', name: 'Bard', hitDie: 8, saves: ['dex', 'cha'], primary: ['cha', 'dex'], skillCount: 3, skills: 'any', caster: 'full', spellAbility: 'cha',
    blurb: 'A magician of music and words who inspires allies.', kits: [{ name: 'Rapier and lute', armor: 'leather', weapons: ['rapier', 'dagger'], gear: 'Rapier, dagger, leather armor, lute, entertainer’s pack' }],
    cantrips: ['Vicious Mockery', 'Mage Hand'], spells: ['Healing Word', 'Charm Person', 'Thunderwave', 'Faerie Fire'], heal: 'Healing Word', subclass: [3, 'College of Lore'],
    features: [[1, 'Bardic Inspiration', 'Bonus action: give an ally a d6 to add to one roll. Uses = Charisma modifier per long rest; the die grows with level.'], [1, 'Spellcasting', 'Charisma-based spells.'], [2, 'Jack of All Trades', 'Add half your proficiency to checks you aren’t proficient in.'], [2, 'Song of Rest', 'Allies regain extra hit points on a short rest.'], [3, 'Expertise', 'Double proficiency in two skills.'], [5, 'Font of Inspiration', 'Inspiration comes back on a short rest.'], [6, 'Countercharm', 'Help allies resist fear and charms.'], [10, 'Magical Secrets', 'Learn spells from any class.'], [20, 'Superior Inspiration', 'Regain one Inspiration when you roll initiative with none left.']] },
  { key: 'cleric', name: 'Cleric', hitDie: 8, saves: ['wis', 'cha'], primary: ['wis', 'con'], skillCount: 2, skills: ['History', 'Insight', 'Medicine', 'Persuasion', 'Religion'], caster: 'full', spellAbility: 'wis',
    blurb: 'A priestly champion who wields divine magic.', kits: [{ name: 'Mace, shield and scale mail', armor: 'scale', shield: true, weapons: ['mace', 'lightCrossbow'], gear: 'Mace, scale mail, shield, light crossbow and 20 bolts, priest’s pack, holy symbol' }],
    cantrips: ['Sacred Flame', 'Guidance', 'Light'], spells: ['Cure Wounds', 'Bless', 'Healing Word', 'Shield of Faith', 'Guiding Bolt'], heal: 'Cure Wounds', subclass: [1, 'Life Domain'],
    features: [[1, 'Spellcasting', 'Wisdom-based spells; prepare spells each day.'], [2, 'Channel Divinity', 'Turn Undead, or your domain’s own power, once per short rest.'], [5, 'Destroy Undead', 'Turned weak undead are destroyed.'], [10, 'Divine Intervention', 'Call on your god for help.']] },
  { key: 'druid', name: 'Druid', hitDie: 8, saves: ['int', 'wis'], primary: ['wis', 'con'], skillCount: 2, skills: ['Arcana', 'Animal Handling', 'Insight', 'Medicine', 'Nature', 'Perception', 'Religion', 'Survival'], caster: 'full', spellAbility: 'wis',
    blurb: 'A priest of nature who can take animal shapes.', kits: [{ name: 'Scimitar and wooden shield', armor: 'leather', shield: true, weapons: ['scimitar', 'quarterstaff'], gear: 'Wooden shield, scimitar, leather armor, explorer’s pack, druidic focus' }],
    cantrips: ['Produce Flame', 'Druidcraft'], spells: ['Cure Wounds', 'Entangle', 'Faerie Fire', 'Thunderwave'], heal: 'Cure Wounds', subclass: [2, 'Circle of the Land'],
    features: [[1, 'Druidic', 'The secret language of druids.'], [1, 'Spellcasting', 'Wisdom-based spells; prepare spells each day.'], [2, 'Wild Shape', 'Turn into a beast you have seen, twice per short rest.'], [18, 'Timeless Body', 'You age slowly.'], [20, 'Archdruid', 'Unlimited Wild Shape.'], [18, 'Beast Spells', 'Cast spells while in Wild Shape.']] },
  { key: 'fighter', name: 'Fighter', hitDie: 10, saves: ['str', 'con'], primary: ['str', 'con'], skillCount: 2, skills: ['Acrobatics', 'Animal Handling', 'Athletics', 'History', 'Insight', 'Intimidation', 'Perception', 'Survival'], caster: 'none',
    blurb: 'A master of weapons and armor.', kits: [
      { name: 'Longsword, shield and chain mail', armor: 'chain', shield: true, weapons: ['longsword', 'lightCrossbow'], gear: 'Chain mail, longsword, shield, light crossbow and 20 bolts, dungeoneer’s pack', fightingStyle: 'Defense' },
      { name: 'Greatsword and chain mail', armor: 'chain', weapons: ['greatsword', 'handaxe'], gear: 'Chain mail, greatsword, two handaxes, dungeoneer’s pack', fightingStyle: 'Great Weapon Fighting' },
      { name: 'Longbow and leather', armor: 'leather', weapons: ['longbow', 'shortsword'], gear: 'Leather armor, longbow and 20 arrows, two shortswords, explorer’s pack', fightingStyle: 'Archery' }],
    subclass: [3, 'Champion'],
    features: [[1, 'Fighting Style', 'A combat specialty (from your gear choice).'], [1, 'Second Wind', 'Bonus action: regain 1d10 + fighter level hit points, once per short rest.'], [2, 'Action Surge', 'Take one extra action, once per short rest.'], [5, 'Extra Attack', 'Attack twice when you take the Attack action (three times at 11, four at 20).'], [9, 'Indomitable', 'Reroll a failed save, once per long rest.']] },
  { key: 'monk', name: 'Monk', hitDie: 8, saves: ['str', 'dex'], primary: ['dex', 'wis'], skillCount: 2, skills: ['Acrobatics', 'Athletics', 'History', 'Insight', 'Religion', 'Stealth'], caster: 'none', unarmored: 'wis',
    blurb: 'A martial artist who channels inner power.', kits: [{ name: 'Shortsword and darts', armor: 'none', weapons: ['shortsword', 'dart'], gear: 'Shortsword, 10 darts, explorer’s pack' }],
    subclass: [3, 'Way of the Open Hand'],
    features: [[1, 'Unarmored Defense', 'AC 10 + Dex + Wis without armor or shield.'], [1, 'Martial Arts', 'Use Dex for unarmed strikes and monk weapons; a bonus unarmed strike after attacking.'], [2, 'Ki', 'Flurry of Blows, Patient Defense and Step of the Wind.'], [2, 'Unarmored Movement', 'Extra speed without armor.'], [3, 'Deflect Missiles', 'Reduce ranged weapon damage with your reaction.'], [4, 'Slow Fall', 'Reduce falling damage.'], [5, 'Extra Attack', 'Attack twice.'], [5, 'Stunning Strike', 'Spend ki to try to stun a creature you hit.'], [7, 'Evasion', 'Take no damage on a successful Dex save, half on a fail.'], [6, 'Ki-Empowered Strikes', 'Your unarmed strikes count as magical.'], [7, 'Stillness of Mind', 'Use your action to end being charmed or frightened.'], [10, 'Purity of Body', 'Immune to disease and poison.'], [13, 'Tongue of the Sun and Moon', 'Understand and be understood in any spoken language.'], [14, 'Diamond Soul', 'Proficient in every saving throw; spend ki to reroll one.'], [15, 'Timeless Body', 'No frailty of old age, and no need for food or water.'], [18, 'Empty Body', 'Spend ki to turn invisible or project onto the Astral Plane.'], [20, 'Perfect Self', 'Regain 4 ki when you roll initiative with none left.']] },
  { key: 'paladin', name: 'Paladin', hitDie: 10, saves: ['wis', 'cha'], primary: ['str', 'cha'], skillCount: 2, skills: ['Athletics', 'Insight', 'Intimidation', 'Medicine', 'Persuasion', 'Religion'], caster: 'half', spellAbility: 'cha',
    blurb: 'A holy warrior bound to a sacred oath.', kits: [{ name: 'Longsword, shield and chain mail', armor: 'chain', shield: true, weapons: ['longsword', 'javelin'], gear: 'Chain mail, longsword, shield, five javelins, priest’s pack, holy symbol' }],
    spells: ['Cure Wounds', 'Bless', 'Shield of Faith', 'Divine Favor'], heal: 'Cure Wounds', subclass: [3, 'Oath of Devotion'],
    features: [[1, 'Divine Sense', 'Sense celestials, fiends and undead nearby.'], [1, 'Lay on Hands', 'A pool of healing equal to 5 × paladin level.'], [2, 'Fighting Style', 'A combat specialty.'], [2, 'Divine Smite', 'Spend a spell slot for 2d8 extra radiant damage on a hit.'], [3, 'Divine Health', 'Immune to disease.'], [5, 'Extra Attack', 'Attack twice.'], [6, 'Aura of Protection', 'You and nearby allies add your Charisma modifier to saves.'], [2, 'Spellcasting', 'Charisma-based spells; prepare spells each day.'], [10, 'Aura of Courage', 'You and nearby allies can’t be frightened.'], [11, 'Improved Divine Smite', 'Every melee hit deals 1d8 extra radiant damage.'], [14, 'Cleansing Touch', 'End a spell on yourself or a willing creature.']] },
  { key: 'ranger', name: 'Ranger', hitDie: 10, saves: ['str', 'dex'], primary: ['dex', 'wis'], skillCount: 3, skills: ['Animal Handling', 'Athletics', 'Insight', 'Investigation', 'Nature', 'Perception', 'Stealth', 'Survival'], caster: 'half', spellAbility: 'wis',
    blurb: 'A hunter and tracker of the wilds.', kits: [{ name: 'Longbow and two shortswords', armor: 'scale', weapons: ['longbow', 'shortsword'], gear: 'Scale mail, two shortswords, longbow and 20 arrows, explorer’s pack' }],
    spells: ['Hunter’s Mark', 'Cure Wounds', 'Goodberry'], subclass: [3, 'Hunter'],
    features: [[1, 'Favored Enemy', 'Advantage on tracking and recalling lore about one kind of creature.'], [1, 'Natural Explorer', 'Expert at travel in one kind of terrain.'], [2, 'Fighting Style', 'A combat specialty.'], [2, 'Spellcasting', 'Wisdom-based spells.'], [5, 'Extra Attack', 'Attack twice.'], [3, 'Primeval Awareness', 'Spend a spell slot to sense certain kinds of creatures nearby.'], [8, 'Land’s Stride', 'Natural difficult terrain and plants don’t slow you.'], [10, 'Hide in Plain Sight', 'Camouflage yourself for a big Stealth bonus while still.'], [14, 'Vanish', 'Hide as a bonus action and leave no trail.'], [18, 'Feral Senses', 'Fight unseen creatures without disadvantage.'], [20, 'Foe Slayer', 'Add Wisdom to one attack or damage roll a turn against favored enemies.']] },
  { key: 'rogue', name: 'Rogue', hitDie: 8, saves: ['dex', 'int'], primary: ['dex', 'int'], skillCount: 4, skills: ['Acrobatics', 'Athletics', 'Deception', 'Insight', 'Intimidation', 'Investigation', 'Perception', 'Performance', 'Persuasion', 'Sleight of Hand', 'Stealth'], caster: 'none', expertise: 2,
    blurb: 'A sneaky expert who strikes where it hurts.', kits: [{ name: 'Rapier and shortbow', armor: 'leather', weapons: ['rapier', 'shortbow'], gear: 'Rapier, shortbow and 20 arrows, leather armor, two daggers, thieves’ tools, burglar’s pack' }],
    subclass: [3, 'Thief'],
    features: [[1, 'Expertise', 'Double proficiency in two skills.'], [1, 'Sneak Attack', 'Extra damage once per turn when you have advantage or an ally is next to the target (1d6, growing every other level).'], [1, 'Thieves’ Cant', 'A secret code.'], [2, 'Cunning Action', 'Dash, Disengage or Hide as a bonus action.'], [5, 'Uncanny Dodge', 'Halve an attack’s damage with your reaction.'], [7, 'Evasion', 'Take no damage on a successful Dex save, half on a fail.'], [11, 'Reliable Talent', 'Treat any roll under 10 as a 10 on skills you’re proficient in.'], [14, 'Blindsense', 'Know where hidden creatures within 10 ft are.'], [15, 'Slippery Mind', 'Proficient in Wisdom saves.'], [18, 'Elusive', 'Attacks never have advantage against you while you can act.'], [20, 'Stroke of Luck', 'Turn a miss into a hit, or a failed check into a 20, once per rest.']] },
  { key: 'sorcerer', name: 'Sorcerer', hitDie: 6, saves: ['con', 'cha'], primary: ['cha', 'con'], skillCount: 2, skills: ['Arcana', 'Deception', 'Insight', 'Intimidation', 'Persuasion', 'Religion'], caster: 'full', spellAbility: 'cha',
    blurb: 'A spellcaster with magic in the blood.', kits: [{ name: 'Light crossbow and daggers', armor: 'none', weapons: ['lightCrossbow', 'dagger'], gear: 'Light crossbow and 20 bolts, two daggers, component pouch, dungeoneer’s pack' }],
    cantrips: ['Fire Bolt', 'Light', 'Prestidigitation', 'Ray of Frost'], spells: ['Magic Missile', 'Shield'], subclass: [1, 'Draconic Bloodline'],
    features: [[1, 'Spellcasting', 'Charisma-based spells.'], [2, 'Font of Magic', 'Sorcery points to make spell slots and the other way round.'], [3, 'Metamagic', 'Twist your spells: quicken, extend, twin and more.'], [20, 'Sorcerous Restoration', 'Regain 4 sorcery points on a short rest.']] },
  { key: 'warlock', name: 'Warlock', hitDie: 8, saves: ['wis', 'cha'], primary: ['cha', 'con'], skillCount: 2, skills: ['Arcana', 'Deception', 'History', 'Intimidation', 'Investigation', 'Nature', 'Religion'], caster: 'pact', spellAbility: 'cha',
    blurb: 'A wielder of magic granted by an otherworldly patron.', kits: [{ name: 'Light crossbow and leather', armor: 'leather', weapons: ['lightCrossbow', 'dagger'], gear: 'Light crossbow and 20 bolts, leather armor, two daggers, component pouch, scholar’s pack' }],
    cantrips: ['Eldritch Blast', 'Minor Illusion'], spells: ['Hellish Rebuke', 'Charm Person'], subclass: [1, 'The Fiend'],
    features: [[1, 'Pact Magic', 'A few spell slots that come back on a short rest.'], [2, 'Eldritch Invocations', 'Customize your magic.'], [3, 'Pact Boon', 'Chain, blade or tome.'], [11, 'Mystic Arcanum', 'One 6th-level spell a day without a slot, with higher ones at 13, 15 and 17.'], [20, 'Eldritch Master', 'Spend a minute to get your pact slots back, once per long rest.']] },
  { key: 'wizard', name: 'Wizard', hitDie: 6, saves: ['int', 'wis'], primary: ['int', 'con'], skillCount: 2, skills: ['Arcana', 'History', 'Insight', 'Investigation', 'Medicine', 'Religion'], caster: 'full', spellAbility: 'int',
    blurb: 'A scholar of arcane magic.', kits: [{ name: 'Quarterstaff and spellbook', armor: 'none', weapons: ['quarterstaff', 'dagger'], gear: 'Quarterstaff, spellbook, component pouch, scholar’s pack' }],
    cantrips: ['Fire Bolt', 'Mage Hand', 'Light'], spells: ['Magic Missile', 'Shield', 'Sleep', 'Detect Magic', 'Burning Hands', 'Mage Armor'], subclass: [2, 'School of Evocation'],
    features: [[1, 'Spellcasting', 'Intelligence-based spells from your spellbook.'], [1, 'Arcane Recovery', 'Regain some spell slots on a short rest, once a day.'], [18, 'Spell Mastery', 'Cast one 1st-level and one 2nd-level spell at will.'], [20, 'Signature Spells', 'Two 3rd-level spells always prepared, each free once per short rest.']] },
];

// Damage-dealing cantrips we can turn into attacks (range in feet)
const CANTRIP_ATTACKS = {
  'Fire Bolt': { die: 'd10', range: 120 }, 'Eldritch Blast': { die: 'd10', range: 120 }, 'Ray of Frost': { die: 'd8', range: 60 },
  'Sacred Flame': { die: 'd8', range: 60 }, 'Produce Flame': { die: 'd8', range: 30 }, 'Vicious Mockery': { die: 'd4', range: 60 },
};

// spell slots by character level
const FULL = [[2], [3], [4, 2], [4, 3], [4, 3, 2], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 2, 1, 1, 1, 1], [4, 3, 3, 3, 3, 1, 1, 1, 1], [4, 3, 3, 3, 3, 2, 1, 1, 1], [4, 3, 3, 3, 3, 2, 2, 1, 1]];
const HALF = [[], [2], [3], [3], [4, 2], [4, 2], [4, 3], [4, 3], [4, 3, 2], [4, 3, 2], [4, 3, 3], [4, 3, 3], [4, 3, 3, 1], [4, 3, 3, 1], [4, 3, 3, 2], [4, 3, 3, 2], [4, 3, 3, 3, 1], [4, 3, 3, 3, 1], [4, 3, 3, 3, 2], [4, 3, 3, 3, 2]];
// warlock: [slots, slot level]
const PACT = [[1, 1], [2, 1], [2, 2], [2, 2], [2, 3], [2, 3], [2, 4], [2, 4], [2, 5], [2, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [3, 5], [4, 5], [4, 5], [4, 5], [4, 5]];
export const ASI_LEVELS = [4, 8, 12, 16, 19];
/** Fighters and rogues get extra ability score improvements. */
export const asiLevels = (cls) => ({ fighter: [4, 6, 8, 12, 14, 16, 19], rogue: [4, 8, 10, 12, 16, 19] })[cls?.key] || ASI_LEVELS;
/** The level a class chooses its subclass (always 3 in the 2024 rules). */
export const subclassLevel = (cls, rules = '2014') => (rules === '2024' ? 3 : cls.subclass[0]);
/** A subclass's features by level, moved to level 3 where the 2024 rules start them later. */
export const subclassFeatures = (cls, sub, rules = '2014') => (sub?.features || []).map(([lv, n, d]) => [Math.max(lv, subclassLevel(cls, rules)), n, d]);
/** The whole 1 to 20 table for a class: what you get at each level. */
export function classTable(cls) {
  const subLevels = new Set((SUBCLASSES[cls.key] || []).flatMap((x) => x.features.map(([lv]) => lv)));
  const shared = [...subLevels].filter((lv) => lv > cls.subclass[0] && SUBCLASSES[cls.key].filter((x) => x.features.some(([l]) => l === lv)).length > SUBCLASSES[cls.key].length / 2);
  return Array.from({ length: 20 }, (_, i) => {
    const level = i + 1;
    const slots = slotsFor(cls, level).map((x) => x.max);
    return {
      level, prof: profForLevel(level), slots,
      features: [...cls.features.filter(([lv]) => lv === level).map(([, n]) => n), ...(level === cls.subclass[0] ? ['Choose a subclass'] : shared.includes(level) ? ['Subclass feature'] : []), ...(asiLevels(cls).includes(level) ? ['Ability Score Improvement'] : [])],
    };
  });
}

export function slotsFor(cls, level, rules = '2014') {
  const out = Array.from({ length: 9 }, () => ({ max: 0, used: 0 }));
  const L = Math.max(1, Math.min(20, level)) - 1;
  if (cls.caster === 'full') FULL[L].forEach((n, i) => (out[i].max = n));
  if (cls.caster === 'artificer') (L === 0 ? [2] : HALF[L]).forEach((n, i) => (out[i].max = n)); // rounds up, so slots from level 1
  if (cls.caster === 'half') (L === 0 && rules === '2024' ? [2] : HALF[L]).forEach((n, i) => (out[i].max = n)); // 2024: paladins and rangers cast from level 1
  if (cls.caster === 'pact') {
    out[PACT[L][1] - 1].max = PACT[L][0];
    for (let i = 0; i < arcana(L + 1); i++) out[5 + i].max = 1; // Mystic Arcanum: once a day each
  }
  return out;
}

// ---------------------------------------------------------------- more than one class
/** The classes on a sheet or in a set of builder choices, first class first: [{key, lv, sub, cls}] */
export function classParts(sheet) {
  const list = sheet?.classes?.length > 1 ? sheet.classes : [{ key: sheet?.classKey, lv: sheet?.level || 1, sub: sheet?.subclassKey }];
  return list.map((p) => ({ ...p, cls: CLASSES.find((c) => c.key === p.key) || CLASSES.find((c) => c.name === sheet?.cls) })).filter((p) => p.cls).map((p) => ({ ...p, key: p.cls.key }));
}
/** The scores the rules ask for before mixing a class with another. Any one group is enough. */
export const MULTI_NEEDS = { artificer: [['int']], barbarian: [['str']], bard: [['cha']], cleric: [['wis']], druid: [['wis']], fighter: [['str'], ['dex']], monk: [['dex', 'wis']], paladin: [['str', 'cha']], ranger: [['dex', 'wis']], rogue: [['dex']], sorcerer: [['cha']], warlock: [['cha']], wizard: [['int']] };
export const meetsNeeds = (key, scores) => MULTI_NEEDS[key].some((g) => g.every((k) => scores[k] >= 13));
export const needsText = (key) => MULTI_NEEDS[key].map((g) => g.map((k) => ABILITIES.find((a) => a.key === k).name).join(' and ')).join(' or ');

/** Spell slots for any mix of classes: casters add up on one table, warlock slots sit on top. */
export function slotsForParts(parts, rules) {
  const casters = parts.filter((p) => ['full', 'half', 'artificer'].includes(p.cls.caster));
  const pact = parts.find((p) => p.cls.caster === 'pact');
  let out = Array.from({ length: 9 }, () => ({ max: 0, used: 0 }));
  if (casters.length === 1) out = slotsFor(casters[0].cls, casters[0].lv, rules);
  else if (casters.length) {
    const n = casters.reduce((t, p) => t + (p.cls.caster === 'full' ? p.lv : p.cls.caster === 'artificer' ? Math.ceil(p.lv / 2) : Math.floor(p.lv / 2)), 0);
    if (n) FULL[Math.min(20, n) - 1].forEach((v, i) => (out[i].max = v));
  }
  if (pact) slotsFor(pact.cls, pact.lv, rules).forEach((sl, i) => (out[i].max = Math.min(9, out[i].max + sl.max)));
  return out;
}
export const asiCount = (parts) => parts.reduce((n, p) => n + asiLevels(p.cls).filter((l) => l <= p.lv).length, 0);
/** How many skills get double proficiency. */
export const expertCount = (parts) => parts.reduce((n, p) => n + (p.key === 'rogue' ? (p.lv >= 6 ? 4 : 2) : p.key === 'bard' ? (p.lv >= 10 ? 4 : p.lv >= 3 ? 2 : 0) : 0), 0);
const classLine = (parts) => (parts.length > 1 ? parts.map((p) => `${p.cls.name} ${p.lv}`).join(' / ') : parts[0].cls.name);
const subNames = (parts) => parts.map((p) => findSubclass(p.key, p.sub)?.name).filter(Boolean).join(' / ');

// ---------------------------------------------------------------- ability scores
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
export const POINT_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const POINT_BUDGET = 27;
export const pointsSpent = (scores) => AB.reduce((n, k) => n + (POINT_COST[scores[k]] ?? 99), 0);

/** Roll 4d6, drop the lowest, six times. rand() -> [0,1) */
export function rollScores(rand = Math.random) {
  return Array.from({ length: 6 }, () => {
    const d = Array.from({ length: 4 }, () => 1 + Math.floor(rand() * 6)).sort((a, b) => a - b);
    return d[1] + d[2] + d[3];
  }).sort((a, b) => b - a);
}

/** Final scores after ancestry bonuses. choice.bonusPicks: abilities for "+1 to two of your choice". */
// Ability Score Improvements from starting above level 1, two points each, or a feat. Nothing goes past 20.
function boosted(out, choice) {
  const feats = cleanFeats(choice.feats);
  for (const k of AB) out[k] = Math.min(20, out[k] + (choice.boosts?.[k] || 0) + feats.filter((f) => f.ab === k).length);
  return out;
}
export function finalScores(choice) {
  if (choice.final) return { ...choice.base };
  if (choice.rules === '2024') {
    const out = { ...choice.base };
    const bg = BACKGROUNDS.find((b) => b.key === choice.background);
    if (bgBonusOk(bg, choice.bgBonus)) for (const [k, v] of Object.entries(choice.bgBonus)) out[k] += v;
    return boosted(out, choice);
  }
  const anc = ANCESTRIES.find((a) => a.key === choice.ancestry);
  const out = { ...choice.base };
  for (const [k, v] of Object.entries(anc?.bonus || {})) out[k] += v;
  // species that let you put +2 and +1 where you like
  const [two, one] = choice.flex || [];
  if (anc?.flex || anc?.flexTwo) {
    if (AB.includes(two)) out[two] += 2;
    if (anc.flex && AB.includes(one) && one !== two) out[one] += 1;
  }
  if (anc?.choose) for (const k of (choice.bonusPicks || []).slice(0, anc.choose.count)) if (!anc.choose.not.includes(k)) out[k] += anc.choose.amount;
  return boosted(out, choice);
}

/** Which skills a choice still allows, and how many to pick from the class. */
export function classSkillOptions(cls) {
  return cls.skills === 'any' ? ALL_SKILLS : cls.skills.map(skillKey).filter(Boolean);
}

// ---------------------------------------------------------------- building the character
// what a ready-made kit puts in the pack: worn and wielded things as items, the rest as text
const RENAMED = { 'wooden shield': 'shield', bolts: 'lightCrossbow' };
function kitItems(kit) {
  const items = [];
  if (kit.armor && kit.armor !== 'none') items.push({ k: kit.armor, n: 1, on: true });
  if (kit.shield) items.push({ k: 'shield', n: 1, on: true });
  const words = { two: 2, three: 3, four: 4, five: 5, 10: 10 };
  const rest = [];
  const find = (name) => Object.keys(ITEMS).find((k) => ITEMS[k].name.toLowerCase() === name || `${ITEMS[k].name.toLowerCase()}s` === name);
  for (const w of kit.weapons) items.push({ k: w, n: 1, on: true });
  for (const raw of (kit.gear || '').split(/,\s*/)) {
    const t = raw.trim().toLowerCase();
    if (!t) continue;
    const [, num, body] = /^(?:(two|three|four|five|10)\s+)?(.*?)$/.exec(t.replace(/ and \d+ (arrows|bolts)$/, ''));
    const k = RENAMED[body] || find(body) || find(body.replace(/^leather$/, 'leather armor')) || (body.startsWith('chain mail') ? 'chain' : null);
    const n = words[num] || 1;
    const have = items.find((i) => i.k === k);
    if (have) have.n = Math.max(have.n, n);
    else if (k) items.push({ k, n });
    else rest.push(raw.trim());
    if (/arrows$/.test(t) && /bow/.test(t)) items.push({ k: 'arrows-20', n: 1 });
    if (/bolts$/.test(t)) items.push({ k: 'crossbow-bolts-20', n: 1 });
  }
  return { items, rest };
}
/** Average starting gold when you buy your own gear instead. */
export const START_GOLD = { artificer: 125, barbarian: 50, bard: 125, cleric: 125, druid: 50, fighter: 125, monk: 13, paladin: 125, ranger: 125, rogue: 100, sorcerer: 75, warlock: 100, wizard: 100 };
/** Bought things, with the best of it put on: one suit of armor, a shield if there's a hand free, and up to four weapons. */
export function shopItems(cart, choice, parts) {
  const items = Object.entries(cart || {}).filter(([k, n]) => ITEMS[k] && n > 0).map(([k, n]) => ({ k, n }));
  const base = { abilities: finalScores(choice), level: 1, feats: cleanFeats(choice.feats), style: choice.style, ancestryKey: choice.ancestry };
  const ac = (i) => gearStats({ ...base, items: [{ ...i, on: true }] }, parts);
  const suits = items.filter((i) => ITEMS[i.k].armor && !ac(i).notes.some((n) => n.startsWith('Not trained'))).sort((a, b) => ac(b).ac - ac(a).ac);
  if (suits[0] && ac(suits[0]).ac > gearStats({ ...base, items: [] }, parts).ac) suits[0].on = true;
  items.filter((i) => ITEMS[i.k].weapon).slice(0, 4).forEach((i) => (i.on = true));
  const shield = items.find((i) => ITEMS[i.k].shield);
  if (shield && !ac(shield).notes.length && !items.some((i) => i.on && WEAPONS[i.k]?.two && !WEAPONS[i.k].range)) shield.on = true;
  return items;
}

/** Every attack a sheet gives: a cantrip, equipped weapons, and healing. */
export function attacksFor(sheet) {
  const parts = classParts(sheet);
  const prof = profForLevel(sheet.level);
  const attacks = gearStats(sheet, parts).attacks;
  const casters = parts.filter((p) => p.cls.spellAbility);
  const c = (sheet.spellList || []).find((n) => CANTRIP_ATTACKS[n]);
  if (c && (casters.length || sheet.spellAbility)) {
    const sm = abilityMod(sheet.abilities[abilityFor(sheet, spellByName(c))]);
    attacks.unshift({ name: c, bonus: sm + prof, damage: `${cantripDice(sheet.level)}${CANTRIP_ATTACKS[c].die}`, range: Math.round(CANTRIP_ATTACKS[c].range / 5) });
  }
  const healer = casters.find((p) => p.cls.heal);
  const slots = sheet.slots?.[0]?.max;
  if (healer && slots) {
    const { heal } = healer.cls;
    const sm = Math.max(0, abilityMod(sheet.abilities[healer.cls.spellAbility]));
    attacks.push({ name: heal, bonus: 0, damage: `1d${heal === 'Healing Word' ? 4 : 8}+${sm + (healer.sub === 'life' ? 3 : 0)}`, range: heal === 'Healing Word' ? 12 : 1, kind: 'heal', uses: slots, maxUses: slots });
  }
  return attacks.slice(0, 6);
}
/** Which ability a spell is cast with: the class that knows it, or the sheet's own setting. */
export function abilityFor(sheet, spell) {
  const casters = classParts(sheet).filter((p) => p.cls.spellAbility);
  if (casters.length < 2) return sheet.spellAbility || casters[0]?.cls.spellAbility || 'int';
  const main = casters.find((p) => p.cls.spellAbility === sheet.spellAbility) || casters[0];
  const knows = (p) => spellsFor(p.key).includes(spell);
  return (knows(main) ? main : casters.find(knows) || main).cls.spellAbility;
}

const cantripDice = (level) => (level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1);
const featureLine = ([lv, n, d, from = '']) => `${n} (level ${lv}${from})${d ? `: ${d}` : ''}`;

/** The classes in a set of builder choices, capped at 20 levels in all. */
export function choiceParts(choice) {
  const rules = choice.rules === '2024' ? '2024' : '2014';
  let left = 20;
  return [{ cls: choice.cls, level: choice.level, subclass: choice.subclass }, ...(choice.extra || [])].map((p) => {
    const cls = CLASSES.find((c) => c.key === p.cls);
    const lv = Math.max(1, Math.min(left, Number(p.level) || 1));
    if (!cls || left < 1) return null;
    left -= lv;
    const sub = lv >= subclassLevel(cls, rules) ? findSubclass(cls.key, p.subclass) || defaultSubclass(cls.key) : null;
    return { key: cls.key, lv, cls, ...(sub ? { sub: sub.key } : {}), skill: p.skill, cantrips: p.cantripPicks, spells: p.spellPicks };
  }).filter(Boolean);
}

// hit points: the first class's whole die at level 1, then each class's average
function hitPoints(parts, con, perLevel) {
  const level = parts.reduce((n, p) => n + p.lv, 0);
  const extra = perLevel * level + parts.reduce((n, p) => n + (p.sub === 'draconic' ? p.lv : 0), 0);
  return Math.max(1, parts[0].cls.hitDie + con + parts.reduce((n, p, i) => n + (p.lv - (i ? 0 : 1)) * Math.max(1, p.cls.hitDie / 2 + 1 + con), 0) + extra);
}
const speedFor = (parts, base, feats) => {
  const at = (key) => parts.find((p) => p.key === key)?.lv || 0;
  return base + (at('barbarian') >= 5 ? 10 : 0) + (at('monk') >= 2 ? 10 + Math.floor((at('monk') - 2) / 4) * 5 : 0) + featSum(feats, 'speed');
};
const classFeatures = (p, rules, many) => {
  const sub = findSubclass(p.key, p.sub);
  return [...p.cls.features.map((f) => [...f, many ? ` ${p.cls.name}` : '']), ...subclassFeatures(p.cls, sub, rules).map((f) => [...f, ` · ${sub.name}`])];
};
const featLine = (f) => {
  const d = findFeat(f.key);
  return `Feat, ${d.name}${f.ab ? ` (+1 ${f.ab.toUpperCase()})` : ''}: ${d.text}`;
};

export function buildCharacter(choice) {
  const anc = ANCESTRIES.find((a) => a.key === choice.ancestry);
  const rules = choice.rules === '2024' || anc?.rules === '2024' ? '2024' : '2014';
  const parts = choiceParts({ ...choice, rules });
  const cls = parts[0]?.key === choice.cls ? parts[0].cls : null;
  const bg = BACKGROUNDS.find((b) => b.key === choice.background) || BACKGROUNDS.find((b) => b.key === (rules === '2024' ? 'acolyte-2024' : 'custom'));
  if (!cls || !anc) throw new Error('Pick an ancestry and a class.');
  const many = parts.length > 1;
  const level = parts.reduce((n, p) => n + p.lv, 0);
  const kit = cls.kits[choice.kit || 0] || cls.kits[0];
  const feats = cleanFeats(choice.feats);
  const scores = finalScores(choice);
  const prof = profForLevel(level);
  const con = abilityMod(scores.con);
  const casters = parts.filter((p) => p.cls.spellAbility);

  const sheet = blankSheet();
  sheet.cls = classLine(parts);
  sheet.classKey = cls.key;
  sheet.ancestryKey = anc.key;
  sheet.kit = choice.kit || 0;
  if (many) sheet.classes = parts.map(({ key, lv, sub }) => ({ key, lv, ...(sub ? { sub } : {}) }));
  if (parts[0].sub) sheet.subclassKey = parts[0].sub;
  if (subNames(parts)) sheet.subclass = subNames(parts);
  sheet.race = anc.name;
  sheet.level = level;
  sheet.rules = rules;
  sheet.feats = feats;
  sheet.abilities = scores;
  sheet.saves = [...new Set([...cls.saves, ...feats.filter((f) => findFeat(f.key).save).map((f) => f.ab)])];
  for (const k of [...(anc.skills || []), ...(bg.skills || []), ...(choice.skills || []), ...(choice.extraSkills || []), ...parts.slice(1).map((p) => p.skill)]) if (ALL_SKILLS.includes(k)) sheet.skills[k] = 1;
  for (const k of (choice.expertise || []).slice(0, expertCount(parts))) if (sheet.skills[k]) sheet.skills[k] = 2;
  // the class with the most casting levels sets the sheet's main spell numbers
  sheet.spellAbility = [...casters].sort((a, b) => b.lv - a.lv)[0]?.cls.spellAbility || '';
  sheet.slots = slotsForParts(parts, rules);
  const feats2024 = rules === '2024' ? [bg.feat, anc.key === 'human-2024' && 'Skilled'].filter(Boolean) : [];

  // features, each once: a second class doesn't repeat Extra Attack
  const seen = new Set();
  const lines = parts.flatMap((p) => classFeatures(p, rules, many).filter(([lv]) => lv <= p.lv).sort((a, b) => a[0] - b[0])).filter(([, n]) => !['Extra Attack', 'Unarmored Defense'].includes(n) || (!seen.has(n) && seen.add(n))).map(featureLine);
  if (rules === '2024') {
    for (const f of feats2024) lines.unshift(`Origin feat, ${f}: ${ORIGIN_FEATS[f]}`);
    if (parts.some((p) => MARTIAL.includes(p.key))) lines.push('Weapon Mastery (2024): use the mastery property (cleave, graze, nick, push, sap, slow, topple or vex) of a few weapons you know.');
  }
  const style = choice.style || (choice.shop ? '' : kit.fightingStyle) || '';
  if (style) {
    sheet.style = style;
    lines.unshift(`Fighting Style: ${style}.`);
  }
  const asi = asiCount(parts) - feats.length;
  sheet.features = [`${anc.name}: ${anc.traits.join(' ')}`, `${bg.name}: ${bg.text}`, ...feats.map(featLine), ...lines, ...(asi > 0 ? [`Ability Score Improvements so far: ${asi} (already in your scores).`] : [])].join('\n').slice(0, 8000);

  // spells: each class picks its own
  casters.forEach((p, i) => {
    const mine = p === parts[0] ? { cantrips: choice.cantrips, spells: choice.spellPicks } : p;
    const cantrips = Array.isArray(mine.cantrips) ? mine.cantrips : p.cls.cantrips || [];
    const spells = Array.isArray(mine.spells) ? mine.spells : p.lv < 2 && p.cls.caster === 'half' && rules !== '2024' ? [] : p.cls.spells || [];
    sheet.spellList.push(...cantrips, ...spells);
  });
  if (rules === '2024') {
    const mi = INITIATE[bg.feat];
    if (mi) {
      sheet.spellList.push(...mi.spells);
      if (!sheet.spellAbility) sheet.spellAbility = mi.ability;
    }
  }
  const at = (n) => spellByName(n)?.level || 0;
  sheet.spellList = [...new Set(sheet.spellList)].map((n, i) => [n, i]).sort((a, b) => at(a[0]) - at(b[0]) || a[1] - b[1]).map(([n]) => n);

  // gear: a ready-made kit, or whatever was bought. The background's coins go in the purse
  const bgGold = Number(/(\d+) gp/.exec(bg.gear)?.[1]) || 0;
  const bgThings = bg.gear.replace(/,?\s*\d+ gp$/, '');
  const got = choice.shop ? { items: shopItems(choice.cart, choice, parts), rest: [] } : kitItems(kit);
  sheet.items = got.items;
  sheet.inventory = [...got.rest, bgThings].filter(Boolean).join(', ').replace(/^./, (x) => x.toUpperCase());
  const spent = choice.shop ? Object.entries(choice.cart || {}).reduce((n, [k, q]) => n + (ITEMS[k]?.cost || 0) * q, 0) : 0;
  const cp = Math.max(0, Math.round(((choice.shop ? (choice.gold ?? START_GOLD[cls.key]) - spent : 0) + bgGold) * 100));
  Object.assign(sheet.coins, { gp: Math.floor(cp / 100), sp: Math.floor((cp % 100) / 10), cp: cp % 10 });
  sheet.notes = choice.notes || '';
  sheet.bio = choice.bio;

  const maxHp = hitPoints(parts, con, (anc.hpPerLevel || 0) + featSum(feats, 'hp'));
  return {
    name: (choice.name || '').trim().slice(0, 40) || `${anc.name} ${cls.name}`,
    kind: 'pc',
    ac: gearStats(sheet, parts).ac,
    hp: maxHp,
    maxHp,
    speed: speedFor(parts, anc.speed, feats),
    initMod: abilityMod(scores.dex) + (feats2024.includes('Alert') ? prof : 0) + featSum(feats, 'init'),
    sight: anc.darkvision || 30,
    attacks: attacksFor(sheet),
    sheet: cleanSheet(sheet),
  };
}

/** What can be chosen when this character goes up a level in a class (their first one if left out). */
export function nextLevel(token, classKey) {
  const sheet = token.sheet || {};
  const parts = classParts(sheet);
  if (!parts.length) throw new Error('Level up needs a class Emberhold knows. Set the class on the sheet first.');
  if ((sheet.level || 1) >= 20) throw new Error('Already at level 20.');
  const key = classKey || parts[0].key;
  const old = parts.find((p) => p.key === key);
  const cls = CLASSES.find((c) => c.key === key);
  if (!cls || (!old && parts.length >= 3)) throw new Error('That’s as many classes as Emberhold can track: three.');
  const lv = (old?.lv || 0) + 1;
  return { cls, lv, isNew: !old, asi: asiLevels(cls).includes(lv), subclass: !old?.sub && lv >= subclassLevel(cls, sheet.rules), parts };
}

/**
 * One level up. asi: { str: 2 } or { str: 1, con: 1 }. pick: { cls, feat: {key, ab} } to grow another class or take a feat.
 * Returns { patch, changes, level }.
 */
export function levelUp(token, asi = {}, subclass = '', pick = {}) {
  const sheet = token.sheet || {};
  const next = nextLevel(token, pick.cls);
  const { cls, lv } = next;
  const rules = sheet.rules === '2024' ? '2024' : '2014';
  const anc = ANCESTRIES.find((a) => a.key === sheet.ancestryKey || a.name === sheet.race);
  const level = (sheet.level || 1) + 1;
  const changes = [];
  const scores = { ...sheet.abilities };
  const feats = [...(sheet.feats || [])];
  const saves = [...(sheet.saves || [])];
  let feat = null;
  if (next.asi && pick.feat) {
    [feat] = cleanFeats([pick.feat]);
    if (!feat || feats.some((f) => f.key === feat.key)) throw new Error('Pick a feat you don’t have yet.');
    feats.push(feat);
    if (feat.ab) {
      scores[feat.ab] = Math.min(20, scores[feat.ab] + 1);
      if (findFeat(feat.key).save && !saves.includes(feat.ab)) saves.push(feat.ab);
    }
    changes.push(`Feat: ${findFeat(feat.key).name}`);
  } else if (next.asi) {
    const total = Object.values(asi).reduce((a, b) => a + b, 0);
    if (total !== 2) throw new Error('Pick +2 to one ability or +1 to two.');
    for (const [k, v] of Object.entries(asi)) {
      scores[k] = Math.min(20, scores[k] + v);
      changes.push(`${k.toUpperCase()} +${v}`);
    }
  }
  // characters made before subclasses could be chosen had the free-rules one
  const newSub = next.subclass ? findSubclass(cls.key, subclass) || defaultSubclass(cls.key) : null;
  const before = next.parts;
  const parts = next.isNew ? [...before, { key: cls.key, cls, lv: 1, ...(newSub ? { sub: newSub.key } : {}) }]
    : before.map((p) => (p.key === cls.key ? { ...p, lv, ...(newSub ? { sub: newSub.key } : {}) } : p));
  const many = parts.length > 1;
  const oldCon = abilityMod(sheet.abilities.con);
  const con = abilityMod(scores.con);
  // hit points: the difference the rules make, so a hand-edited total keeps its extras
  const each = (list) => (anc?.hpPerLevel || 0) + featSum(list, 'hp');
  const gain = Math.max(1, hitPoints(parts, con, each(feats)) - hitPoints(before, oldCon, each(sheet.feats)));
  changes.push(`+${gain} max hit points`);
  if (profForLevel(level) > profForLevel(level - 1)) changes.push(`Proficiency bonus is now +${profForLevel(level)}`);
  const have = String(sheet.features || '');
  const grown = parts.find((p) => p.key === cls.key);
  const newFeatures = classFeatures(grown, rules, many).filter(([l, n, , from]) => (l === lv || (newSub && l < lv && from.includes('·'))) && !(next.isNew && ['Extra Attack', 'Unarmored Defense'].includes(n) && have.includes(n)));
  if (next.isNew) changes.push(`New class: ${cls.name}`);
  for (const [, n] of newFeatures) changes.push(`New: ${n}`);
  if (newSub) changes.push(`Subclass: ${newSub.name}`);
  const slots = slotsForParts(parts, rules);
  if (JSON.stringify(slots.map((s) => s.max)) !== JSON.stringify((sheet.slots || []).map((s) => s.max))) changes.push('More spell slots');
  if (cls.spellAbility) {
    const m = abilityMod(scores[cls.spellAbility]);
    const was = next.isNew ? { cantrips: 0, spells: 0 } : spellCounts(cls.key, lv - 1, m);
    const now = spellCounts(cls.key, lv, m);
    if (now.cantrips > was.cantrips) changes.push(`Learn ${now.cantrips - was.cantrips} more ${many ? `${cls.name.toLowerCase()} ` : ''}cantrip${now.cantrips - was.cantrips > 1 ? 's' : ''}`);
    if (now.spells > was.spells && (now.how === 'known' || next.isNew)) changes.push(`Learn ${now.spells - was.spells} more ${many ? `${cls.name.toLowerCase()} ` : ''}spell${now.spells - was.spells > 1 ? 's' : ''}`);
  }

  const added = [...(feat ? [featLine(feat)] : []), ...newFeatures.map(featureLine)].join('\n');
  const casters = parts.filter((p) => p.cls.spellAbility).sort((a, b) => b.lv - a.lv);
  // sheets from before gear was tracked get their kit's things now
  const items = sheet.items || (cls && sheet.kit !== undefined ? kitItems(before[0].cls.kits[sheet.kit] || before[0].cls.kits[0]).items : []);
  const style = sheet.style || (sheet.items ? '' : before[0].cls.kits[sheet.kit || 0]?.fightingStyle) || '';
  const grownSheet = {
    ...sheet, level, abilities: scores, feats, saves, items, style,
    cls: classLine(parts), classKey: parts[0].key, ancestryKey: anc?.key || '', kit: sheet.kit || 0,
    subclassKey: parts[0].sub || '', subclass: subNames(parts),
    ...(many ? { classes: parts.map(({ key, lv: l, sub }) => ({ key, lv: l, ...(sub ? { sub } : {}) })) } : {}),
    spellAbility: sheet.spellAbility || casters[0]?.cls.spellAbility || '',
    slots: slots.map((s, i) => ({ max: s.max, used: Math.min(sheet.slots?.[i]?.used || 0, s.max) })),
    features: `${have}${added ? `\n${added}` : ''}`.slice(0, 8000),
  };
  // new numbers for the attacks the rules give, keeping any the player added by hand
  const oldSheet = { ...sheet, items, style, classKey: before[0].key };
  const gone = new Set(attacksFor(oldSheet).map((a) => a.name));
  const fresh = attacksFor(grownSheet);
  const names = new Set(fresh.map((a) => a.name));
  const patch = {
    maxHp: (token.maxHp || 0) + gain,
    hp: (token.hp || 0) + gain,
    attacks: [...fresh, ...(token.attacks || []).filter((a) => !names.has(a.name) && !gone.has(a.name))].slice(0, 6),
    speed: (token.speed ?? 30) + speedFor(parts, 0, feats) - speedFor(before, 0, sheet.feats),
    ac: (token.ac ?? 10) + gearStats(grownSheet, parts).ac - gearStats(oldSheet, before).ac,
    initMod: (token.initMod ?? abilityMod(sheet.abilities.dex)) - abilityMod(sheet.abilities.dex) + abilityMod(scores.dex) + (feat ? findFeat(feat.key).init || 0 : 0),
    sheet: cleanSheet(grownSheet),
  };
  return { patch, changes, level };
}

/** After changing what's worn or wielded, or anything else on the sheet (changes): the armor class and attacks that follow. Hand-made changes to either are kept. */
export function reequip(token, items, changes = {}) {
  const before = { ...token.sheet };
  const after = { ...before, ...changes, items };
  const parts = classParts(before);
  const gone = new Set(attacksFor(before).map((a) => a.name));
  const fresh = attacksFor(after).map((a) => ({ ...a, ...((token.attacks || []).find((x) => x.name === a.name && x.uses !== undefined) || {}) }));
  const names = new Set(fresh.map((a) => a.name));
  return {
    ac: Math.max(0, (token.ac ?? 10) + gearStats(after, parts).ac - gearStats(before, parts).ac),
    attacks: [...fresh, ...(token.attacks || []).filter((a) => !names.has(a.name) && !gone.has(a.name))].slice(0, 6),
    initMod: (token.initMod || 0) + abilityMod(after.abilities.dex) - abilityMod(before.abilities.dex),
    sheet: cleanSheet(after),
  };
}
