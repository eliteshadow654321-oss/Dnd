// Random tables for the Game Master: NPCs, names, loot, rumors and encounter math.
// All the flavor text here is original to Emberhold.

const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const between = (r, lo, hi) => lo + Math.floor(r() * (hi - lo + 1));

const FIRST = {
  human: ['Aldric', 'Bryn', 'Cassia', 'Doran', 'Elsa', 'Garrett', 'Hilde', 'Ivo', 'Jessamy', 'Konrad', 'Lena', 'Marek', 'Nell', 'Osric', 'Petra', 'Quill', 'Rowan', 'Sabine', 'Tobias', 'Ulla', 'Wendel', 'Yara'],
  elf: ['Aelar', 'Caelynn', 'Elandor', 'Faelith', 'Ilyrana', 'Lirael', 'Mirathal', 'Naevys', 'Sariel', 'Thaeron', 'Vaelis', 'Ysolde'],
  dwarf: ['Bardrin', 'Dagna', 'Eberk', 'Gunnloda', 'Harbek', 'Kildrak', 'Morgran', 'Ragna', 'Thordak', 'Vistra', 'Brottor', 'Hlin'],
  halfling: ['Andry', 'Bree', 'Cora', 'Eldon', 'Kithri', 'Merric', 'Nedda', 'Pip', 'Roscoe', 'Seraphina', 'Tegan', 'Wellby'],
  gnome: ['Alston', 'Bimpnottin', 'Dabbledob', 'Ellyjobell', 'Fonkin', 'Nissa', 'Orryn', 'Roywyn', 'Tana', 'Zook'],
  'half-orc': ['Dench', 'Engong', 'Grusk', 'Henk', 'Kansif', 'Myev', 'Ovak', 'Shautha', 'Thokk', 'Volen'],
  tiefling: ['Akmen', 'Bryseis', 'Damaia', 'Ekemon', 'Kallista', 'Mordai', 'Orianna', 'Skamos', 'Temperance', 'Zevra'],
  dragonborn: ['Arjhan', 'Biri', 'Donaar', 'Harann', 'Kava', 'Medrash', 'Nala', 'Rhogar', 'Sora', 'Torinn'],
};
const LAST = ['Ashdown', 'Blackbriar', 'Coldwater', 'Dunmore', 'Emberly', 'Fairweather', 'Greymantle', 'Hollowell', 'Ironvale', 'Kettleby', 'Larkspur', 'Mossbank', 'Northcott', 'Oakhart', 'Pennywhistle', 'Quarrel', 'Redfern', 'Stonebrook', 'Thistledown', 'Underhill', 'Vane', 'Whitlock'];
const JOBS = ['blacksmith', 'innkeeper', 'city guard', 'traveling merchant', 'priest', 'farmer', 'fence for stolen goods', 'retired adventurer', 'scholar', 'ferryman', 'herbalist', 'bounty hunter', 'noble’s steward', 'street urchin', 'cartographer', 'gravedigger', 'bard', 'tax collector', 'fortune teller', 'shipwright'];
const LOOKS = ['a burn scar across one hand', 'mismatched eyes', 'an enormous moustache', 'ink-stained fingers', 'a missing front tooth', 'a fine but threadbare coat', 'braided hair full of tiny bells', 'a nervous twitch', 'a faded military tattoo', 'spotless white gloves', 'an eyepatch they keep switching sides', 'a pet ferret on one shoulder'];
const MANNER = ['talks far too fast', 'answers questions with questions', 'whispers like everything is a secret', 'laughs at their own jokes', 'is suspicious of everyone', 'over-shares about their family', 'is unfailingly polite and cold', 'hums constantly', 'uses big words incorrectly', 'stares a little too long', 'is clearly exhausted', 'treats the party like old friends'];
const WANTS = ['wants to pay off a debt to the wrong people', 'is searching for a missing sibling', 'wants revenge on a local noble', 'secretly works for a thieves’ guild', 'is hiding a magical item they don’t understand', 'wants to leave town but can’t', 'is in love with someone unsuitable', 'witnessed a murder and is terrified', 'is collecting rare insects for a mysterious buyer', 'wants to be an adventurer and will not stop asking', 'owes their life to a dragon', 'is quietly planning a heist'];

const TAVERN_A = ['Gilded', 'Prancing', 'Rusty', 'Drunken', 'Sleeping', 'Wandering', 'Laughing', 'Crooked', 'Golden', 'Howling', 'Thirsty', 'Copper'];
const TAVERN_B = ['Griffon', 'Lantern', 'Tankard', 'Badger', 'Mermaid', 'Anvil', 'Dragon', 'Goose', 'Barrel', 'Wyvern', 'Stag', 'Kettle'];
const SHOP_A = ['Odds & Ends', 'Curios', 'Provisions', 'Fine Blades', 'Potions & Poultices', 'Maps & Charts', 'Arcane Supplies'];
const PLACE_A = ['Raven', 'Thorn', 'Ash', 'Frost', 'Mill', 'Wolf', 'Stone', 'Elder', 'Black', 'Bright', 'Salt', 'Iron'];
const PLACE_B = ['ford', 'hollow', 'mere', 'wick', 'barrow', 'haven', 'moor', 'reach', 'cairn', 'dale', 'gate', 'crest'];

const RUMORS = [
  'The old lighthouse has been dark for a week, yet the keeper still buys oil every morning.',
  'Someone has been paying children in silver to collect black cats.',
  'A wagon came back from the mines with no driver and the horses would not stop shaking.',
  'The baron’s new advisor has never been seen eating, drinking or sleeping.',
  'Fishermen are pulling up nets full of coins stamped with a king who never existed.',
  'A bell tolls under the lake at midnight, thirteen times exactly.',
  'The well in the market square whispers names if you drop a copper in.',
  'Bandits on the north road are letting travelers pass, but only if they hand over a single shoe.',
  'The temple’s holy relic was swapped for a fake, and only the head priest knows.',
  'A traveling circus left town, but one of its tents is still standing in the field, and it is occupied.',
  'Every mirror in the tailor’s shop cracked on the same night.',
  'Goblins have been seen trading peacefully at the edge of the forest. They want something specific.',
];
const HOOKS = [
  'A dying courier presses a sealed letter into a hero’s hand: “Don’t let the Duke read it.”',
  'The party wakes up in a cell with no memory of the last three days, and with new tattoos.',
  'A merchant offers triple pay to escort a locked chest that occasionally knocks from the inside.',
  'A village asks for help against a monster, but the “monster” is asking for help too.',
  'An old map shows a dungeon entrance right under the town’s busiest tavern.',
  'A noble hires the party to steal back an heirloom from their own sister.',
  'A child insists the party already promised to rescue her father, “last Tuesday”.',
  'The heroes are mistaken for a famous adventuring party and offered a dangerous contract.',
];

const TRINKETS = ['a silver locket with a stranger’s portrait', 'a bone die that always rolls 3', 'a tiny brass key with no lock', 'a letter in a language nobody speaks', 'a jar of fireflies that never die', 'a compass pointing at the nearest graveyard', 'a carved wooden owl that blinks at night', 'half of a torn treasure map', 'a ring engraved “never again”', 'a glass eye', 'a music box that plays a funeral march', 'a small pouch of teeth'];
const GEMS = ['a polished agate', 'a moonstone', 'a pearl', 'a piece of jade', 'an amethyst', 'a garnet', 'a topaz', 'a sapphire chip', 'a black onyx'];
const ART = ['a gilded goblet', 'a silk tapestry', 'a jeweled dagger sheath', 'a carved ivory statuette', 'a silver bracelet', 'a painted portrait of a forgotten queen'];
const MAGIC = {
  low: ['Potion of Healing', 'Potion of Climbing', 'Scroll of a 1st-level spell', 'Bag of Holding', 'Driftglobe', 'Cloak of Many Fashions', 'Potion of Water Breathing', 'Elixir of Bravery (advantage on saves vs. fear for 1 hour)'],
  mid: ['Potion of Greater Healing', '+1 weapon', '+1 shield', 'Wand of Magic Missiles', 'Boots of Elvenkind', 'Cloak of Protection', 'Ring of Jumping', 'Scroll of a 3rd-level spell'],
  high: ['Potion of Superior Healing', '+2 weapon', 'Flame Tongue sword', 'Ring of Protection', 'Wand of Fireballs', 'Cloak of Displacement', 'Staff of the Woodlands'],
};

/** A memorable NPC ready to drop into a scene. */
export function npc(r = Math.random) {
  const race = pick(r, Object.keys(FIRST));
  return {
    name: `${pick(r, FIRST[race])} ${pick(r, LAST)}`,
    race,
    job: pick(r, JOBS),
    look: pick(r, LOOKS),
    manner: pick(r, MANNER),
    want: pick(r, WANTS),
  };
}

export function names(kind, r = Math.random, n = 6) {
  const out = new Set();
  for (let k = 0; k < n * 4 && out.size < n; k++) {
    if (kind === 'tavern') out.add(`The ${pick(r, TAVERN_A)} ${pick(r, TAVERN_B)}`);
    else if (kind === 'shop') out.add(`${pick(r, LAST)}’s ${pick(r, SHOP_A)}`);
    else if (kind === 'place') out.add(`${pick(r, PLACE_A)}${pick(r, PLACE_B)}`);
    else {
      const race = pick(r, Object.keys(FIRST));
      out.add(`${pick(r, FIRST[race])} ${pick(r, LAST)} (${race})`);
    }
  }
  return [...out];
}

export const rumor = (r = Math.random) => pick(r, RUMORS);
export const hook = (r = Math.random) => pick(r, HOOKS);

/** Treasure for a defeated group. tier: 'low' (CR 0-4), 'mid' (5-10), 'high' (11+). */
export function loot(tier = 'low', r = Math.random) {
  const items = [];
  const coins =
    tier === 'high'
      ? { gp: between(r, 4, 12) * 100, pp: between(r, 2, 8) * 10 }
      : tier === 'mid'
        ? { gp: between(r, 2, 10) * 20, sp: between(r, 1, 6) * 10 }
        : { gp: between(r, 1, 6) * 3, sp: between(r, 2, 12) * 2, cp: between(r, 3, 18) * 5 };
  const gems = between(r, 0, tier === 'low' ? 1 : 3);
  for (let i = 0; i < gems; i++) items.push(`${pick(r, GEMS)} (${tier === 'low' ? 10 : tier === 'mid' ? 50 : 100} gp)`);
  if (tier !== 'low' && r() < 0.5) items.push(`${pick(r, ART)} (${tier === 'mid' ? 25 : 250} gp)`);
  if (r() < 0.6) items.push(pick(r, TRINKETS));
  const magicChance = tier === 'low' ? 0.35 : tier === 'mid' ? 0.6 : 0.85;
  if (r() < magicChance) items.push(`✨ ${pick(r, MAGIC[tier])}`);
  if (tier !== 'low' && r() < 0.3) items.push(`✨ ${pick(r, MAGIC[tier])}`);
  return { coins, items };
}

// ------------------------------------------------------------------ encounter math (5e basic rules)
export const CR_XP = {
  0: 10, 0.125: 25, 0.25: 50, 0.5: 100, 1: 200, 2: 450, 3: 700, 4: 1100, 5: 1800, 6: 2300, 7: 2900, 8: 3900, 9: 5000, 10: 5900,
  11: 7200, 12: 8400, 13: 10000, 14: 11500, 15: 13000, 16: 15000, 17: 18000, 18: 20000, 19: 22000, 20: 25000, 21: 33000, 22: 41000,
  23: 50000, 24: 62000, 25: 75000, 26: 90000, 27: 105000, 28: 120000, 29: 135000, 30: 155000,
};
const THRESHOLDS = {
  1: [25, 50, 75, 100], 2: [50, 100, 150, 200], 3: [75, 150, 225, 400], 4: [125, 250, 375, 500], 5: [250, 500, 750, 1100],
  6: [300, 600, 900, 1400], 7: [350, 750, 1100, 1700], 8: [450, 900, 1400, 2100], 9: [550, 1100, 1600, 2400], 10: [600, 1200, 1900, 2800],
};

export function crLabel(cr) {
  return cr === 0.125 ? '1/8' : cr === 0.25 ? '1/4' : cr === 0.5 ? '1/2' : String(cr);
}

function multiplier(count) {
  if (count <= 1) return 1;
  if (count === 2) return 1.5;
  if (count <= 6) return 2;
  if (count <= 10) return 2.5;
  if (count <= 14) return 3;
  return 4;
}

/**
 * Rate a group of monsters against a party.
 * monsters: [{ cr, count }], party: { size, level }
 */
export function rateEncounter(monsters, party) {
  const level = Math.max(1, Math.min(10, Math.round(party.level || 1)));
  const size = Math.max(1, Math.round(party.size || 4));
  const count = monsters.reduce((s, m) => s + m.count, 0);
  const xp = monsters.reduce((s, m) => s + (CR_XP[m.cr] ?? 0) * m.count, 0);
  const adjusted = Math.round(xp * multiplier(count));
  const [easy, medium, hard, deadly] = THRESHOLDS[level].map((t) => t * size);
  const rating = !count ? '—' : adjusted >= deadly ? 'Deadly' : adjusted >= hard ? 'Hard' : adjusted >= medium ? 'Medium' : adjusted >= easy ? 'Easy' : 'Trivial';
  return { xp, adjusted, count, rating, thresholds: { easy, medium, hard, deadly }, xpEach: Math.floor(xp / size) };
}

export const CONDITIONS_HELP = {
  blinded: 'Can’t see. Fails sight checks. Attacks against it have advantage; its attacks have disadvantage.',
  charmed: 'Can’t attack the charmer. The charmer has advantage on social checks against it.',
  deafened: 'Can’t hear. Fails hearing checks.',
  frightened: 'Disadvantage on checks and attacks while the source is in sight. Can’t move closer to it.',
  grappled: 'Speed 0. Ends if the grappler is incapacitated or it’s moved out of reach.',
  incapacitated: 'Can’t take actions or reactions.',
  invisible: 'Can’t be seen without magic. Its attacks have advantage; attacks against it have disadvantage.',
  paralyzed: 'Incapacitated, can’t move or speak. Fails Str and Dex saves. Hits from within 5 ft are critical.',
  petrified: 'Turned to stone. Incapacitated, resistant to all damage, fails Str and Dex saves.',
  poisoned: 'Disadvantage on attack rolls and ability checks.',
  prone: 'Can only crawl. Disadvantage on attacks. Melee attacks against it have advantage, ranged have disadvantage.',
  restrained: 'Speed 0. Disadvantage on attacks and Dex saves. Attacks against it have advantage.',
  stunned: 'Incapacitated, can’t move, speaks falteringly. Fails Str and Dex saves. Attacks against it have advantage.',
  unconscious: 'Drops prone, incapacitated, unaware. Fails Str and Dex saves. Hits from within 5 ft are critical.',
  exhausted: 'Levels of exhaustion: 1 disadvantage on checks, 2 half speed, 3 disadvantage on attacks and saves, more is worse.',
};
