// Ready-made creatures and heroes, with stats based on the 5e System Reference Document.
// range is in squares (1 = melee reach). count = attacks per turn (multiattack).
const melee = (name, bonus, damage, extra = {}) => ({ name, bonus, damage, range: 1, ...extra });
const ranged = (name, bonus, damage, range) => ({ name, bonus, damage, range });

export const MONSTERS = [
  { name: 'Goblin', type: 'humanoid', hp: 7, ac: 15, initMod: 2, speed: 30, color: '#5c8a3a', cr: 0.25, attacks: [melee('Scimitar', 4, '1d6+2'), ranged('Shortbow', 4, '1d6+2', 16)] },
  { name: 'Kobold', type: 'humanoid', hp: 5, ac: 12, initMod: 2, speed: 30, color: '#a8642a', cr: 0.125, attacks: [melee('Dagger', 4, '1d4+2'), ranged('Sling', 4, '1d4+2', 6)] },
  { name: 'Bandit', type: 'humanoid', hp: 11, ac: 12, initMod: 1, speed: 30, color: '#7f6a4f', cr: 0.125, attacks: [melee('Scimitar', 3, '1d6+1'), ranged('Light crossbow', 3, '1d8+1', 16)] },
  { name: 'Guard', type: 'humanoid', hp: 11, ac: 16, initMod: 1, speed: 30, color: '#4a6a8a', cr: 0.125, attacks: [melee('Spear', 3, '1d6+1')] },
  { name: 'Skeleton', type: 'undead', hp: 13, ac: 13, initMod: 2, speed: 30, color: '#c8c2b0', cr: 0.25, attacks: [melee('Shortsword', 4, '1d6+2'), ranged('Shortbow', 4, '1d6+2', 16)] },
  { name: 'Zombie', type: 'undead', hp: 22, ac: 8, initMod: -2, speed: 20, color: '#6b7a4a', cr: 0.25, attacks: [melee('Slam', 3, '1d6+1')] },
  { name: 'Wolf', type: 'beast', hp: 11, ac: 13, initMod: 2, speed: 40, color: '#6d6d72', cr: 0.25, attacks: [melee('Bite', 4, '2d4+2')] },
  { name: 'Orc', type: 'humanoid', hp: 15, ac: 13, initMod: 1, speed: 30, color: '#4f6b3a', cr: 0.5, attacks: [melee('Greataxe', 5, '1d12+3'), ranged('Javelin', 5, '1d6+3', 6)] },
  { name: 'Giant Spider', type: 'beast', hp: 26, ac: 14, initMod: 3, speed: 30, color: '#3a2a3a', size: 2, cr: 1, attacks: [melee('Bite', 5, '1d8+3+2d8')] },
  { name: 'Ogre', type: 'giant', hp: 59, ac: 11, initMod: -1, speed: 40, color: '#8a6a3a', size: 2, cr: 2, attacks: [melee('Greatclub', 6, '2d8+4'), ranged('Javelin', 6, '2d6+4', 6)] },
  { name: 'Owlbear', type: 'monstrosity', hp: 59, ac: 13, initMod: 1, speed: 40, color: '#7a5a3a', size: 2, cr: 3, attacks: [melee('Beak & claws', 7, '1d10+5', { count: 2 })] },
  { name: 'Troll', type: 'giant', hp: 84, ac: 15, initMod: 1, speed: 30, color: '#3f6a4a', size: 2, cr: 5, attacks: [melee('Bite & claws', 7, '2d6+4', { count: 3 })] },
];

export const HEROES = [
  {
    key: 'fighter', name: 'Brannoc', title: 'Fighter', blurb: 'Tough, armored, hits hard up close.',
    hp: 28, ac: 18, initMod: 1, speed: 30, color: '#2980b9',
    attacks: [melee('Longsword', 5, '1d8+3', { count: 1 }), ranged('Javelin', 5, '1d6+3', 6)],
  },
  {
    key: 'rogue', name: 'Vex', title: 'Rogue', blurb: 'Quick and sneaky, deadly with a bow.',
    hp: 21, ac: 14, initMod: 4, speed: 30, color: '#8e44ad',
    attacks: [ranged('Shortbow + sneak attack', 6, '1d6+4+2d6', 16), melee('Shortsword', 6, '1d6+4')],
  },
  {
    key: 'wizard', name: 'Elowen', title: 'Wizard', blurb: 'Fragile, but throws fire from afar.',
    hp: 16, ac: 12, initMod: 2, speed: 30, color: '#d35400',
    attacks: [ranged('Fire Bolt', 5, '1d10', 24), { ...ranged('Magic Missile', 20, '3d4+3', 24), uses: 2 }],
  },
  {
    key: 'cleric', name: 'Sister Maren', title: 'Cleric', blurb: 'Armored healer who keeps everyone standing.',
    hp: 24, ac: 18, initMod: 0, speed: 30, color: '#d4a017',
    attacks: [melee('Mace', 4, '1d6+2'), { ...ranged('Guiding Bolt', 5, '4d6', 24), uses: 2 }, { name: 'Healing Word', kind: 'heal', damage: '1d4+3', range: 12, uses: 3, bonus: 0 }],
  },
];

/** Encounter groups for solo play, roughly balanced per hero. */
export const ENCOUNTERS = [
  { name: 'Goblin ambush', groups: [['Goblin', 2]] },
  { name: 'Kobold warren', groups: [['Kobold', 3]] },
  { name: 'Bandit camp', groups: [['Bandit', 2]] },
  { name: 'Restless dead', groups: [['Skeleton', 1], ['Zombie', 1]] },
  { name: 'Wolf pack', groups: [['Wolf', 2]] },
  { name: 'Orc raiders', groups: [['Orc', 1], ['Goblin', 1]] },
];

export const SIZE_LABEL = { 1: 'Small or Medium', 2: 'Large', 3: 'Huge', 4: 'Gargantuan' };
export const CR_BANDS = [['low', 'CR 0 to 1/2', 0, 0.5], ['mid', 'CR 1 to 4', 1, 4], ['high', 'CR 5 to 10', 5, 10], ['epic', 'CR 11 and up', 11, 99]];

const TYPES = ['aberration', 'beast', 'celestial', 'construct', 'dragon', 'elemental', 'fey', 'fiend', 'giant', 'humanoid', 'monstrosity', 'ooze', 'plant', 'undead'];
/** The creature type inside a line like "Medium humanoid (elf), neutral". */
export const typeOf = (m) => TYPES.find((t) => new RegExp(`\\b${t}`, 'i').test(m.type || '')) || '';

/** Narrow a monster list by name, type, size, challenge rating band and source. */
export function filterMonsters(list, { q = '', type = '', size = '', cr = '', source = '' } = {}) {
  const band = CR_BANDS.find((b) => b[0] === cr);
  const words = q.trim().toLowerCase();
  return list.filter((m) => (!words || m.name.toLowerCase().includes(words))
    && (!type || typeOf(m) === type)
    && (!size || (m.size || 1) === Number(size))
    && (!band || (m.cr >= band[2] && m.cr <= band[3]))
    && (!source || (m.pack || 'SRD') === source));
}
