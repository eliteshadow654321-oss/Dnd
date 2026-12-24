// Feats, taken in place of an Ability Score Improvement. Only Grappler is in the free 2014 rules; the rest are
// listed by name with a one-line reminder in our own words. The full text is in the book, or on the wiki.
// half: abilities it can raise by 1. hp: hit points per level. init, speed: flat bonuses. need: what the rules ask for.
const F = (name, text, extra = {}) => ({ key: name.toLowerCase().replace(/[^a-z]+/g, '-'), name, text, ...extra });
const ALL = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const FEATS = [
  F('Actor', 'A master of voices and disguises, with an edge when pretending to be someone.', { half: ['cha'] }),
  F('Alert', '+5 to initiative. You can’t be surprised while awake.', { init: 5 }),
  F('Athlete', 'You climb, jump and get back on your feet with ease.', { half: ['str', 'dex'] }),
  F('Charger', 'Dash, then hit or shove as a bonus action with extra force.'),
  F('Crossbow Expert', 'Reload instantly and shoot up close without trouble.'),
  F('Defensive Duelist', 'With a finesse weapon, use your reaction to add your proficiency bonus to AC against one hit.', { need: 'Dexterity 13', min: { dex: 13 } }),
  F('Dual Wielder', '+1 AC with a weapon in each hand, and they don’t have to be light.'),
  F('Dungeon Delver', 'Spot secret doors and shrug off traps.'),
  F('Durable', 'You heal more from each hit die.', { half: ['con'] }),
  F('Elemental Adept', 'Your spells of one element ignore resistance and never roll 1s on damage.', { need: 'casting spells', caster: true }),
  F('Grappler', 'Advantage on attacks against a creature you’re grappling, and you can try to pin it.', { need: 'Strength 13', min: { str: 13 }, srd: true }),
  F('Great Weapon Master', 'Take −5 to hit for +10 damage with heavy weapons, and swing again after a crit or a kill.'),
  F('Healer', 'A healer’s kit brings people back with 1 hit point, and can heal more once per rest.'),
  F('Heavily Armored', 'You learn to wear heavy armor.', { half: ['str'], need: 'medium armor training' }),
  F('Heavy Armor Master', 'In heavy armor, ordinary weapon hits hurt you 3 less.', { half: ['str'], need: 'heavy armor training' }),
  F('Inspiring Leader', 'A ten-minute speech gives your friends temporary hit points.', { need: 'Charisma 13', min: { cha: 13 } }),
  F('Keen Mind', 'You always know north and the time, and remember the last month perfectly.', { half: ['int'] }),
  F('Lightly Armored', 'You learn to wear light armor.', { half: ['str', 'dex'] }),
  F('Linguist', 'Learn three languages, and write codes few can break.', { half: ['int'] }),
  F('Lucky', 'Three times a day, roll another d20 and choose which one counts.'),
  F('Mage Slayer', 'You’re trouble for any spellcaster standing next to you.'),
  F('Magic Initiate', 'Learn two cantrips and one 1st-level spell from another class. Add them on the sheet.'),
  F('Martial Adept', 'Learn two battle maneuvers and get a d6 to power them.'),
  F('Medium Armor Master', 'Medium armor doesn’t make you noisy, and up to +3 Dexterity counts toward AC.', { need: 'medium armor training' }),
  F('Mobile', '+10 ft speed, and you can hit and walk away safely.', { speed: 10 }),
  F('Moderately Armored', 'You learn to wear medium armor and use shields.', { half: ['str', 'dex'], need: 'light armor training' }),
  F('Mounted Combatant', 'You and your mount fight as one, and you protect it.'),
  F('Observant', '+5 to passive Perception and Investigation, and you can read lips.', { half: ['int', 'wis'], passive: 5 }),
  F('Polearm Master', 'Hit with the other end of your polearm, and strike as enemies step in.'),
  F('Resilient', 'You become proficient in saving throws with the ability you raise.', { half: ALL, save: true }),
  F('Ritual Caster', 'Keep a book of ritual spells you can cast without slots.', { need: 'Intelligence or Wisdom 13' }),
  F('Savage Attacker', 'Once a turn, roll melee weapon damage twice and keep the better one.'),
  F('Sentinel', 'Enemies you hit on a reaction stop in their tracks.'),
  F('Sharpshooter', 'Long shots and cover don’t bother you. Take −5 to hit for +10 damage.'),
  F('Shield Master', 'Shove with your shield as a bonus action, and hide behind it from blasts.'),
  F('Skilled', 'Three more skills or tools. Tick them on the sheet.'),
  F('Skulker', 'Hide in dim light, and a missed shot doesn’t give you away.', { need: 'Dexterity 13', min: { dex: 13 } }),
  F('Spell Sniper', 'Attack spells reach twice as far and ignore most cover.', { need: 'casting spells', caster: true }),
  F('Tavern Brawler', 'You fight well with fists, chairs and whatever’s lying around.', { half: ['str', 'con'] }),
  F('Tough', '+2 hit points for every level you have.', { hp: 2 }),
  F('War Caster', 'Keep concentration easily, and cast with your hands full.', { need: 'casting spells', caster: true }),
  F('Weapon Master', 'Learn four more weapons.', { half: ['str', 'dex'] }),
];
export const findFeat = (key) => FEATS.find((f) => f.key === key) || null;
export const FEAT_WIKI = 'https://dnd5e.wikidot.com';
/** Only real feats, once each, with a sensible ability for the ones that raise one. */
export function cleanFeats(list) {
  const seen = new Set();
  return (Array.isArray(list) ? list : []).map((f) => ({ f: findFeat(f?.key), ab: f?.ab })).filter(({ f }) => f && !seen.has(f.key) && seen.add(f.key)).slice(0, 12)
    .map(({ f, ab }) => ({ key: f.key, ...(f.half ? { ab: f.half.includes(ab) ? ab : f.half[0] } : {}) }));
}
export const featSum = (feats, what) => (feats || []).reduce((n, f) => n + (findFeat(f.key)?.[what] || 0), 0);
