// SRD 5.1 spells with one-line summaries in our own words. Cantrips to 3rd level here, the rest in highspells.js.
import { HIGH_SPELLS, FAVORITES } from './highspells.js';
import { MORE_SPELLS } from './morespells.js';

// classes: B bard, C cleric, D druid, P paladin, R ranger, S sorcerer, K warlock, W wizard.
// roll: dice to roll when cast (heal: true for healing). "+mod" adds the caster's spellcasting modifier.
const L = (name, level, school, classes, time, range, text, roll) => ({ name, level, school, classes, time, range, text, ...(roll ? { roll } : {}) });
const A = '1 action';
const BA = '1 bonus action';
const R = '1 reaction';

export const SPELLS = [
  // cantrips
  L('Acid Splash', 0, 'Conjuration', 'SW', A, '60 ft', 'Hurl acid at one or two creatures next to each other. Dex save or 1d6 acid.', { dice: '1d6', scales: true }),
  L('Chill Touch', 0, 'Necromancy', 'SKW', A, '120 ft', 'Ghostly hand: spell attack, 1d8 necrotic and the target can’t regain hit points until your next turn.', { dice: '1d8', scales: true, attack: true }),
  L('Dancing Lights', 0, 'Evocation', 'BSW', A, '120 ft', 'Up to four floating lights you can move around (concentration, 1 minute).'),
  L('Druidcraft', 0, 'Transmutation', 'D', A, '30 ft', 'Small nature tricks: predict the weather, make a flower bloom, light or snuff a candle.'),
  L('Eldritch Blast', 0, 'Evocation', 'K', A, '120 ft', 'A crackling beam: spell attack, 1d10 force. More beams at levels 5, 11 and 17.', { dice: '1d10', attack: true, beams: true }),
  L('Fire Bolt', 0, 'Evocation', 'SW', A, '120 ft', 'A mote of fire: spell attack, 1d10 fire. Lights unattended flammable objects.', { dice: '1d10', scales: true, attack: true }),
  L('Guidance', 0, 'Divination', 'CD', A, 'Touch', 'A willing creature adds 1d4 to one ability check (concentration, 1 minute).'),
  L('Light', 0, 'Evocation', 'BCSW', A, 'Touch', 'An object sheds bright light 20 ft and dim light 20 ft more for an hour.'),
  L('Mage Hand', 0, 'Conjuration', 'BSKW', A, '30 ft', 'A spectral hand that can carry up to 10 pounds, open doors and fetch things.'),
  L('Mending', 0, 'Transmutation', 'BCDSW', '1 minute', 'Touch', 'Fix a single break or tear in an object.'),
  L('Message', 0, 'Transmutation', 'BSW', A, '120 ft', 'Whisper a message to a creature; only it hears, and it can whisper back.'),
  L('Minor Illusion', 0, 'Illusion', 'BSKW', A, '30 ft', 'Create a sound or a small still image for a minute. Investigation sees through it.'),
  L('Poison Spray', 0, 'Conjuration', 'DSKW', A, '10 ft', 'A puff of toxic gas. Con save or 1d12 poison.', { dice: '1d12', scales: true }),
  L('Prestidigitation', 0, 'Transmutation', 'BSKW', A, '10 ft', 'Minor magic tricks: sparks, clean or soil, warm or chill, small marks.'),
  L('Produce Flame', 0, 'Conjuration', 'D', A, 'Self', 'A flame in your hand gives light; throw it as a spell attack for 1d8 fire.', { dice: '1d8', scales: true, attack: true }),
  L('Ray of Frost', 0, 'Evocation', 'SW', A, '60 ft', 'Spell attack, 1d8 cold and the target’s speed drops 10 ft until your next turn.', { dice: '1d8', scales: true, attack: true }),
  L('Resistance', 0, 'Abjuration', 'CD', A, 'Touch', 'A willing creature adds 1d4 to one saving throw (concentration, 1 minute).'),
  L('Sacred Flame', 0, 'Evocation', 'C', A, '60 ft', 'Radiant flame falls on a creature. Dex save (no cover bonus) or 1d8 radiant.', { dice: '1d8', scales: true }),
  L('Shillelagh', 0, 'Transmutation', 'D', BA, 'Touch', 'Your club or staff uses your Wisdom and deals 1d8 for a minute.'),
  L('Shocking Grasp', 0, 'Evocation', 'SW', A, 'Touch', 'Melee spell attack with advantage against metal armor, 1d8 lightning; the target can’t take reactions.', { dice: '1d8', scales: true, attack: true }),
  L('Spare the Dying', 0, 'Necromancy', 'C', A, 'Touch', 'A creature at 0 hit points becomes stable.'),
  L('Thaumaturgy', 0, 'Transmutation', 'C', A, '30 ft', 'Small wonders: booming voice, flickering flames, tremors, slamming doors.'),
  L('True Strike', 0, 'Divination', 'BSKW', A, '30 ft', 'Gain advantage on your first attack against the target next turn (concentration).'),
  L('Vicious Mockery', 0, 'Enchantment', 'B', A, '60 ft', 'An enchanted insult. Wis save or 1d4 psychic and disadvantage on its next attack.', { dice: '1d4', scales: true }),
  // 1st level
  L('Alarm', 1, 'Abjuration', 'RW', '1 minute', '30 ft', 'Ward an area for 8 hours: you’re alerted when something enters. Can be cast as a ritual.'),
  L('Animal Friendship', 1, 'Enchantment', 'BDR', A, '30 ft', 'A beast with low Intelligence must make a Wis save or be charmed by you for 24 hours.'),
  L('Bane', 1, 'Enchantment', 'BC', A, '30 ft', 'Up to three creatures (Cha save) subtract 1d4 from attacks and saves (concentration).'),
  L('Bless', 1, 'Enchantment', 'CP', A, '30 ft', 'Up to three creatures add 1d4 to attacks and saves (concentration, 1 minute).'),
  L('Burning Hands', 1, 'Evocation', 'SW', A, '15-ft cone', 'A sheet of flame: Dex save, 3d6 fire (half on a success).', { dice: '3d6' }),
  L('Charm Person', 1, 'Enchantment', 'BDSKW', A, '30 ft', 'A humanoid makes a Wis save or regards you as a friend for an hour.'),
  L('Color Spray', 1, 'Illusion', 'SW', A, '15-ft cone', 'Roll 6d10: creatures with that many hit points or fewer are blinded, weakest first.', { dice: '6d10' }),
  L('Command', 1, 'Enchantment', 'CP', A, '60 ft', 'Speak a one-word command; the target obeys on its next turn unless it makes a Wis save.'),
  L('Comprehend Languages', 1, 'Divination', 'BSKW', A, 'Self', 'Understand any spoken or written language for an hour. Ritual.'),
  L('Create or Destroy Water', 1, 'Transmutation', 'CD', A, '30 ft', 'Create or destroy up to 10 gallons of water.'),
  L('Cure Wounds', 1, 'Evocation', 'BCDPR', A, 'Touch', 'A creature you touch regains 1d8 + your modifier hit points.', { dice: '1d8+mod', heal: true }),
  L('Detect Evil and Good', 1, 'Divination', 'CP', A, 'Self', 'Sense aberrations, celestials, elementals, fey, fiends and undead within 30 ft (concentration).'),
  L('Detect Magic', 1, 'Divination', 'BCDPRSW', A, 'Self', 'Sense magic within 30 ft and see its aura (concentration, 10 minutes). Ritual.'),
  L('Detect Poison and Disease', 1, 'Divination', 'CDPR', A, 'Self', 'Sense poisons, poisonous creatures and diseases within 30 ft (concentration).'),
  L('Disguise Self', 1, 'Illusion', 'BSW', A, 'Self', 'Change how you look, clothes and gear included, for an hour.'),
  L('Divine Favor', 1, 'Evocation', 'P', BA, 'Self', 'Your weapon attacks deal an extra 1d4 radiant (concentration, 1 minute).'),
  L('Entangle', 1, 'Conjuration', 'D', A, '90 ft', 'Grasping weeds fill a 20-ft square. Str save or restrained (concentration).'),
  L('Expeditious Retreat', 1, 'Transmutation', 'SKW', BA, 'Self', 'Dash as a bonus action each turn (concentration, 10 minutes).'),
  L('Faerie Fire', 1, 'Evocation', 'BD', A, '60 ft', 'Creatures in a 20-ft cube (Dex save) glow; attacks against them have advantage and they can’t be invisible.'),
  L('False Life', 1, 'Necromancy', 'SW', A, 'Self', 'Gain 1d4 + 4 temporary hit points for an hour.', { dice: '1d4+4', heal: true }),
  L('Feather Fall', 1, 'Transmutation', 'BSW', R, '60 ft', 'Up to five falling creatures drift down safely.'),
  L('Find Familiar', 1, 'Conjuration', 'W', '1 hour', '10 ft', 'Summon a spirit animal companion that can scout and help. Ritual.'),
  L('Fog Cloud', 1, 'Conjuration', 'DRSW', A, '120 ft', 'A 20-ft sphere of heavy fog (concentration, 1 hour).'),
  L('Goodberry', 1, 'Transmutation', 'DR', A, 'Touch', 'Ten magic berries; each heals 1 hit point and feeds someone for a day.'),
  L('Grease', 1, 'Conjuration', 'W', A, '60 ft', 'A 10-ft square of slick grease. Dex save or fall prone.'),
  L('Guiding Bolt', 1, 'Evocation', 'C', A, '120 ft', 'Spell attack, 4d6 radiant; the next attack on the target has advantage.', { dice: '4d6', attack: true }),
  L('Healing Word', 1, 'Evocation', 'BCD', BA, '60 ft', 'A creature you can see regains 1d4 + your modifier hit points.', { dice: '1d4+mod', heal: true }),
  L('Hellish Rebuke', 1, 'Evocation', 'K', R, '60 ft', 'When something damages you, flames hit it: Dex save, 2d10 fire (half on a success).', { dice: '2d10' }),
  L('Heroism', 1, 'Enchantment', 'BP', A, 'Touch', 'A creature can’t be frightened and gains temporary hit points each turn (concentration).'),
  L('Hideous Laughter', 1, 'Enchantment', 'BW', A, '30 ft', 'Wis save or the target falls prone laughing and is incapacitated (concentration).'),
  L('Hunter’s Mark', 1, 'Divination', 'R', BA, '90 ft', 'Mark a creature: your weapon hits deal an extra 1d6, and you track it easily (concentration).', { dice: '1d6' }),
  L('Identify', 1, 'Divination', 'BW', '1 minute', 'Touch', 'Learn a magic item’s properties and how to use it. Ritual.'),
  L('Illusory Script', 1, 'Illusion', 'BKW', '1 minute', 'Touch', 'Write a message only chosen creatures can read. Ritual.'),
  L('Inflict Wounds', 1, 'Necromancy', 'C', A, 'Touch', 'Melee spell attack, 3d10 necrotic.', { dice: '3d10', attack: true }),
  L('Jump', 1, 'Transmutation', 'DRSW', A, 'Touch', 'A creature’s jump distance triples for a minute.'),
  L('Longstrider', 1, 'Transmutation', 'BDRW', A, 'Touch', 'A creature’s speed goes up by 10 ft for an hour.'),
  L('Mage Armor', 1, 'Abjuration', 'SW', A, 'Touch', 'An unarmored creature’s AC becomes 13 + Dex for 8 hours.'),
  L('Magic Missile', 1, 'Evocation', 'SW', A, '120 ft', 'Three darts that always hit, each 1d4 + 1 force.', { dice: '3d4+3' }),
  L('Protection from Evil and Good', 1, 'Abjuration', 'CPKW', A, 'Touch', 'Protect a creature from aberrations, celestials, elementals, fey, fiends and undead (concentration).'),
  L('Purify Food and Drink', 1, 'Transmutation', 'CDP', A, '10 ft', 'Make food and drink in a 5-ft sphere safe. Ritual.'),
  L('Sanctuary', 1, 'Abjuration', 'C', BA, '30 ft', 'Anyone who targets the warded creature must make a Wis save or pick another target.'),
  L('Shield', 1, 'Abjuration', 'SW', R, 'Self', '+5 AC until your next turn, and no damage from magic missile.'),
  L('Shield of Faith', 1, 'Abjuration', 'CP', BA, '60 ft', '+2 AC to a creature (concentration, 10 minutes).'),
  L('Silent Image', 1, 'Illusion', 'BSW', A, '60 ft', 'A visual illusion up to a 15-ft cube that you can move (concentration).'),
  L('Sleep', 1, 'Enchantment', 'BSW', A, '90 ft', 'Roll 5d8: creatures with that many hit points or fewer fall asleep, weakest first.', { dice: '5d8' }),
  L('Speak with Animals', 1, 'Divination', 'BDR', A, 'Self', 'Talk with beasts for 10 minutes. Ritual.'),
  L('Thunderwave', 1, 'Evocation', 'BDSW', A, '15-ft cube', 'A wave of force: Con save, 2d8 thunder and pushed 10 ft (half and no push on a success).', { dice: '2d8' }),
  L('Unseen Servant', 1, 'Conjuration', 'BKW', A, '60 ft', 'An invisible helper does simple chores for an hour. Ritual.'),
  // 2nd level
  L('Acid Arrow', 2, 'Evocation', 'W', A, '90 ft', 'Spell attack, 4d4 acid now and 2d4 at the end of its next turn.', { dice: '4d4', attack: true }),
  L('Aid', 2, 'Abjuration', 'CP', A, '30 ft', 'Up to three creatures gain 5 to their maximum and current hit points for 8 hours.'),
  L('Alter Self', 2, 'Transmutation', 'SW', A, 'Self', 'Change your body: breathe water, change looks, or grow natural weapons (concentration).'),
  L('Arcane Lock', 2, 'Abjuration', 'W', A, 'Touch', 'Magically lock a door, window or chest.'),
  L('Augury', 2, 'Divination', 'C', '1 minute', 'Self', 'Ask whether a plan in the next 30 minutes brings weal or woe. Ritual.'),
  L('Barkskin', 2, 'Transmutation', 'DR', A, 'Touch', 'A creature’s AC can’t be lower than 16 (concentration, 1 hour).'),
  L('Blindness/Deafness', 2, 'Necromancy', 'BCSW', A, '30 ft', 'Con save or a creature is blinded or deafened for a minute.'),
  L('Blur', 2, 'Illusion', 'SW', A, 'Self', 'Attacks against you have disadvantage (concentration, 1 minute).'),
  L('Calm Emotions', 2, 'Enchantment', 'BC', A, '60 ft', 'Soothe creatures in a 20-ft sphere: end charm and fear, or make them indifferent.'),
  L('Continual Flame', 2, 'Evocation', 'CW', A, 'Touch', 'A heatless flame that lasts until dispelled.'),
  L('Darkness', 2, 'Evocation', 'SKW', A, '60 ft', 'Magical darkness fills a 15-ft sphere (concentration).'),
  L('Darkvision', 2, 'Transmutation', 'DRSW', A, 'Touch', 'A creature sees in the dark up to 60 ft for 8 hours.'),
  L('Detect Thoughts', 2, 'Divination', 'BSW', A, 'Self', 'Read surface thoughts, or probe deeper with a Wis save (concentration).'),
  L('Enhance Ability', 2, 'Transmutation', 'BCDS', A, 'Touch', 'Advantage on checks with one ability, plus a small bonus (concentration).'),
  L('Enlarge/Reduce', 2, 'Transmutation', 'SW', A, '30 ft', 'Make a creature or object bigger or smaller (concentration).'),
  L('Enthrall', 2, 'Enchantment', 'BK', A, '60 ft', 'Creatures that fail a Wis save pay attention only to you.'),
  L('Find Steed', 2, 'Conjuration', 'P', '10 minutes', '30 ft', 'Summon a loyal, intelligent mount.'),
  L('Find Traps', 2, 'Divination', 'CDR', A, '120 ft', 'Sense the presence of traps you can see.'),
  L('Flame Blade', 2, 'Evocation', 'D', BA, 'Self', 'A fiery blade: melee spell attacks for 3d6 fire (concentration).', { dice: '3d6', attack: true }),
  L('Flaming Sphere', 2, 'Conjuration', 'DW', A, '60 ft', 'A rolling ball of fire: Dex save, 2d6 fire to nearby creatures (concentration).', { dice: '2d6' }),
  L('Gentle Repose', 2, 'Necromancy', 'CW', A, 'Touch', 'Keep a corpse from decaying or being raised as undead. Ritual.'),
  L('Gust of Wind', 2, 'Evocation', 'DSW', A, '60-ft line', 'A strong wind pushes creatures 15 ft away (Str save).'),
  L('Heat Metal', 2, 'Transmutation', 'BD', BA, '60 ft', 'Make a metal object red-hot: 2d8 fire to whoever touches it (concentration).', { dice: '2d8' }),
  L('Hold Person', 2, 'Enchantment', 'BCDSKW', A, '60 ft', 'A humanoid makes a Wis save or is paralyzed (concentration, repeats the save each turn).'),
  L('Invisibility', 2, 'Illusion', 'BSKW', A, 'Touch', 'A creature turns invisible until it attacks or casts (concentration, 1 hour).'),
  L('Knock', 2, 'Transmutation', 'BSW', A, '60 ft', 'Unlock a door, chest or lock (loudly).'),
  L('Lesser Restoration', 2, 'Abjuration', 'BCDPR', A, 'Touch', 'End one disease or the blinded, deafened, paralyzed or poisoned condition.'),
  L('Levitate', 2, 'Transmutation', 'SW', A, '60 ft', 'Lift a creature or object up to 20 ft into the air (concentration).'),
  L('Locate Object', 2, 'Divination', 'BCDPRW', A, 'Self', 'Sense the direction of a familiar object within 1,000 ft (concentration).'),
  L('Magic Mouth', 2, 'Illusion', 'BW', '1 minute', '30 ft', 'Plant a message that speaks when something triggers it. Ritual.'),
  L('Magic Weapon', 2, 'Transmutation', 'PW', BA, 'Touch', 'A weapon becomes +1 to hit and damage (concentration, 1 hour).'),
  L('Mirror Image', 2, 'Illusion', 'SKW', A, 'Self', 'Three illusory copies of you draw attacks away.'),
  L('Misty Step', 2, 'Conjuration', 'SKW', BA, 'Self', 'Teleport up to 30 ft to a spot you can see.'),
  L('Moonbeam', 2, 'Evocation', 'D', A, '120 ft', 'A beam of moonlight: Con save, 2d10 radiant to creatures in it (concentration).', { dice: '2d10' }),
  L('Pass without Trace', 2, 'Abjuration', 'DR', A, 'Self', 'You and allies within 30 ft get +10 to Stealth and leave no tracks (concentration).'),
  L('Prayer of Healing', 2, 'Evocation', 'C', '10 minutes', '30 ft', 'Up to six creatures each regain 2d8 + your modifier hit points.', { dice: '2d8+mod', heal: true }),
  L('Protection from Poison', 2, 'Abjuration', 'CDPR', A, 'Touch', 'Neutralize a poison; advantage against being poisoned and resistance to poison for an hour.'),
  L('Ray of Enfeeblement', 2, 'Necromancy', 'KW', A, '60 ft', 'Spell attack: the target deals half damage with Strength weapons (concentration).'),
  L('Scorching Ray', 2, 'Evocation', 'SW', A, '120 ft', 'Three rays, each a spell attack for 2d6 fire.', { dice: '2d6', attack: true, times: 3 }),
  L('See Invisibility', 2, 'Divination', 'BSW', A, 'Self', 'See invisible creatures and objects for an hour.'),
  L('Shatter', 2, 'Evocation', 'BSKW', A, '60 ft', 'A ringing noise in a 10-ft sphere: Con save, 3d8 thunder.', { dice: '3d8' }),
  L('Silence', 2, 'Illusion', 'BCR', A, '120 ft', 'No sound in a 20-ft sphere; no spells with spoken parts (concentration). Ritual.'),
  L('Spider Climb', 2, 'Transmutation', 'SKW', A, 'Touch', 'Climb walls and ceilings hands-free (concentration, 1 hour).'),
  L('Spiritual Weapon', 2, 'Evocation', 'C', BA, '60 ft', 'A floating weapon: melee spell attack for 1d8 + your modifier force, again as a bonus action each turn.', { dice: '1d8+mod', attack: true }),
  L('Suggestion', 2, 'Enchantment', 'BSKW', A, '30 ft', 'Suggest a reasonable course of action; Wis save or the target follows it (concentration).'),
  L('Web', 2, 'Conjuration', 'SW', A, '60 ft', 'Sticky webs fill a 20-ft cube. Dex save or restrained (concentration).'),
  L('Zone of Truth', 2, 'Enchantment', 'BCP', A, '60 ft', 'Creatures in a 15-ft sphere can’t knowingly lie (Cha save).'),
  // 3rd level
  L('Animate Dead', 3, 'Necromancy', 'CW', '1 minute', '10 ft', 'Raise a skeleton or zombie servant from bones or a corpse.'),
  L('Beacon of Hope', 3, 'Abjuration', 'C', A, '30 ft', 'Allies get advantage on Wis and death saves and heal the maximum (concentration).'),
  L('Bestow Curse', 3, 'Necromancy', 'BCW', A, 'Touch', 'Wis save or the target is cursed: disadvantage, lost turns or extra damage (concentration).'),
  L('Blink', 3, 'Transmutation', 'SW', A, 'Self', 'At the end of each turn, roll: on 11+ you vanish into the Ethereal Plane until your next turn.'),
  L('Call Lightning', 3, 'Conjuration', 'D', A, '120 ft', 'A storm cloud: each turn call a bolt, Dex save, 3d10 lightning (concentration).', { dice: '3d10' }),
  L('Clairvoyance', 3, 'Divination', 'BCSW', '10 minutes', '1 mile', 'See or hear a familiar place far away (concentration).'),
  L('Conjure Animals', 3, 'Conjuration', 'DR', A, '60 ft', 'Summon fey spirits in the shape of beasts to fight for you (concentration).'),
  L('Counterspell', 3, 'Abjuration', 'SKW', R, '60 ft', 'Stop a spell being cast; higher-level spells need a check.'),
  L('Create Food and Water', 3, 'Conjuration', 'CP', A, '30 ft', 'Enough food and water for 15 people for a day.'),
  L('Daylight', 3, 'Evocation', 'CDPRS', A, '60 ft', 'A 60-ft sphere of bright light for an hour; dispels darkness.'),
  L('Dispel Magic', 3, 'Abjuration', 'BCDPSKW', A, '120 ft', 'End spells on a creature, object or effect; higher-level ones need a check.'),
  L('Fear', 3, 'Illusion', 'BSKW', A, '30-ft cone', 'Wis save or creatures drop what they hold and flee (concentration).'),
  L('Fireball', 3, 'Evocation', 'SW', A, '150 ft', 'A 20-ft burst of flame: Dex save, 8d6 fire (half on a success).', { dice: '8d6' }),
  L('Fly', 3, 'Transmutation', 'SKW', A, 'Touch', 'A creature gains a 60-ft flying speed (concentration, 10 minutes).'),
  L('Gaseous Form', 3, 'Transmutation', 'SKW', A, 'Touch', 'Turn a creature into slow, drifting mist (concentration).'),
  L('Glyph of Warding', 3, 'Abjuration', 'BCW', '1 hour', 'Touch', 'Inscribe a trap glyph that explodes or casts a stored spell.'),
  L('Haste', 3, 'Transmutation', 'SW', A, '30 ft', 'Double speed, +2 AC and an extra action; lethargic when it ends (concentration).'),
  L('Hypnotic Pattern', 3, 'Illusion', 'BSKW', A, '120 ft', 'Shimmering colors: Wis save or charmed and incapacitated (concentration).'),
  L('Lightning Bolt', 3, 'Evocation', 'SW', A, '100-ft line', 'A line of lightning: Dex save, 8d6 lightning (half on a success).', { dice: '8d6' }),
  L('Magic Circle', 3, 'Abjuration', 'CPKW', '1 minute', '10 ft', 'A cylinder that keeps certain creature types out or in.'),
  L('Major Image', 3, 'Illusion', 'BSKW', A, '120 ft', 'A full illusion with sound, smell and temperature (concentration).'),
  L('Mass Healing Word', 3, 'Evocation', 'C', BA, '60 ft', 'Up to six creatures each regain 1d4 + your modifier hit points.', { dice: '1d4+mod', heal: true }),
  L('Protection from Energy', 3, 'Abjuration', 'CDRSW', A, 'Touch', 'Resistance to acid, cold, fire, lightning or thunder (concentration).'),
  L('Remove Curse', 3, 'Abjuration', 'CPKW', A, 'Touch', 'End all curses on a creature or object.'),
  L('Revivify', 3, 'Necromancy', 'CP', A, 'Touch', 'Bring back a creature that died in the last minute, with 1 hit point (costs 300 gp of diamonds).'),
  L('Sending', 3, 'Evocation', 'BCW', A, 'Unlimited', 'Send a 25-word message to someone you know; they can reply.'),
  L('Sleet Storm', 3, 'Conjuration', 'DSW', A, '150 ft', 'Freezing sleet in a 40-ft cylinder: difficult terrain, prone, broken concentration.'),
  L('Slow', 3, 'Transmutation', 'SW', A, '120 ft', 'Up to six creatures (Wis save) move at half speed with −2 AC and fewer actions (concentration).'),
  L('Speak with Dead', 3, 'Necromancy', 'BC', A, '10 ft', 'Ask a corpse up to five questions.'),
  L('Spirit Guardians', 3, 'Conjuration', 'C', A, 'Self', 'Spirits around you: enemies are slowed and take 3d8 (Wis save for half) (concentration).', { dice: '3d8' }),
  L('Stinking Cloud', 3, 'Conjuration', 'BSW', A, '90 ft', 'Nauseating gas in a 20-ft sphere: Con save or lose your action (concentration).'),
  L('Tongues', 3, 'Divination', 'BCSKW', A, 'Touch', 'A creature understands and is understood in any language for an hour.'),
  L('Vampiric Touch', 3, 'Necromancy', 'KW', A, 'Self', 'Melee spell attack, 3d6 necrotic, and you heal half the damage (concentration).', { dice: '3d6', attack: true }),
  L('Water Breathing', 3, 'Transmutation', 'DRSW', A, '30 ft', 'Up to ten creatures breathe underwater for 24 hours. Ritual.'),
  L('Water Walk', 3, 'Transmutation', 'CDRS', A, '30 ft', 'Up to ten creatures walk on liquid for an hour. Ritual.'),
  ...HIGH_SPELLS,
  ...MORE_SPELLS,
];

// extra dice for each slot level above the spell's own
const UPCAST = {
  'Burning Hands': '1d6', 'Cure Wounds': '1d8', 'Guiding Bolt': '1d6', 'Healing Word': '1d4', 'Hellish Rebuke': '1d10',
  'Inflict Wounds': '1d10', 'Thunderwave': '1d8', 'Shatter': '1d8', 'Moonbeam': '1d10', 'Flaming Sphere': '1d6',
  'Fireball': '1d6', 'Lightning Bolt': '1d6', 'Call Lightning': '1d10', 'Spirit Guardians': '1d8', 'Vampiric Touch': '1d6',
  'Prayer of Healing': '1d8', 'Mass Healing Word': '1d4', 'Sleep': '2d8', 'Color Spray': '2d10',
};
for (const s of SPELLS) if (s.roll && UPCAST[s.name]) s.roll.up = UPCAST[s.name];

// the artificer isn't in the free rules, but plenty of the spells it can learn are
for (const n of ['Acid Splash', 'Dancing Lights', 'Fire Bolt', 'Guidance', 'Light', 'Mage Hand', 'Mending', 'Message', 'Poison Spray', 'Prestidigitation', 'Ray of Frost', 'Resistance', 'Shocking Grasp', 'Spare the Dying',
  'Alarm', 'Cure Wounds', 'Detect Magic', 'Disguise Self', 'Expeditious Retreat', 'Faerie Fire', 'False Life', 'Feather Fall', 'Grease', 'Identify', 'Jump', 'Longstrider', 'Purify Food and Drink', 'Sanctuary',
  'Aid', 'Alter Self', 'Arcane Lock', 'Blur', 'Continual Flame', 'Darkvision', 'Enhance Ability', 'Enlarge/Reduce', 'Heat Metal', 'Invisibility', 'Lesser Restoration', 'Levitate', 'Magic Mouth', 'Magic Weapon', 'Protection from Poison', 'Rope Trick', 'See Invisibility', 'Spider Climb', 'Web',
  'Blink', 'Create Food and Water', 'Dispel Magic', 'Fly', 'Glyph of Warding', 'Haste', 'Protection from Energy', 'Revivify', 'Water Breathing', 'Water Walk']) {
  const s = SPELLS.find((x) => x.name === n);
  if (s) s.classes += 'A';
}

const LETTER = { artificer: 'A', bard: 'B', cleric: 'C', druid: 'D', paladin: 'P', ranger: 'R', sorcerer: 'S', warlock: 'K', wizard: 'W' };
export const spellByName = (n) => SPELLS.find((s) => s.name.toLowerCase() === String(n).toLowerCase());
export const spellsFor = (classKey, maxLevel = 9) => SPELLS.filter((s) => s.classes.includes(LETTER[classKey] || '?') && s.level <= maxLevel);

/** A sensible starting set: spread over the levels you can cast, popular ones first. */
export function suggestSpells(classKey, maxLevel, count, first = []) {
  const all = spellsFor(classKey, maxLevel).filter((s) => s.level > 0);
  // free-rules spells first: they come with everything you need to run them
  const rank = (s) => (first.includes(s.name) ? 0 : FAVORITES.includes(s.name) ? 1 : s.book ? 3 : 2);
  const at = Array.from({ length: maxLevel }, (_, i) => all.filter((s) => s.level === i + 1).sort((a, b) => rank(a) - rank(b)));
  const out = [];
  // round after round, one from each level, highest first so the big spells make the cut
  while (out.length < count && at.some((l) => l.length)) for (let i = maxLevel - 1; i >= 0 && out.length < count; i--) if (at[i].length) out.push(at[i].shift().name);
  return out;
}
/** Warlocks learn one spell each of 6th to 9th level (Mystic Arcanum), cast once a day. */
export const arcana = (level) => [11, 13, 15, 17].filter((l) => level >= l).length;

const byLevel = (table, level) => table[Math.max(1, Math.min(20, level)) - 1];
const CANTRIPS = {
  bard: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4], cleric: [3, 3, 3, 4, 4, 4, 4, 4, 4, 5], druid: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4],
  sorcerer: [4, 4, 4, 5, 5, 5, 5, 5, 5, 6], warlock: [2, 2, 2, 3, 3, 3, 3, 3, 3, 4], wizard: [3, 3, 3, 4, 4, 4, 4, 4, 4, 5],
};
const KNOWN = {
  bard: [4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15, 15, 16, 18, 19, 19, 20, 22, 22, 22],
  sorcerer: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 13, 14, 14, 15, 15, 15, 15],
  warlock: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
  ranger: [0, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11],
};

/** How many cantrips and spells a character picks at this level. */
export function spellCounts(classKey, level, mod = 0) {
  const c = CANTRIPS[classKey];
  const cantrips = classKey === 'artificer' ? (level >= 14 ? 4 : level >= 10 ? 3 : 2) : c ? c[Math.min(level, 10) - 1] : 0;
  let spells = 0;
  let how = 'known';
  if (KNOWN[classKey]) spells = byLevel(KNOWN[classKey], level);
  else if (classKey === 'paladin') {
    spells = level < 2 ? 0 : Math.max(1, mod + Math.floor(level / 2));
    how = 'prepared';
  } else if (classKey === 'artificer') {
    spells = Math.max(1, mod + Math.floor(level / 2));
    how = 'prepared';
  } else if (classKey === 'cleric' || classKey === 'druid') {
    spells = Math.max(1, mod + level);
    how = 'prepared';
  } else if (classKey === 'wizard') {
    spells = 6 + 2 * (level - 1);
    how = 'in your spellbook';
  }
  return { cantrips, spells, how };
}

/** The dice for a spell cast by a character: cantrips grow at 5, 11 and 17. */
export function castDice(spell, level, mod) {
  if (!spell.roll) return null;
  let dice = spell.roll.dice;
  if (spell.level === 0 && (spell.roll.scales || spell.roll.beams)) {
    const n = level >= 17 ? 4 : level >= 11 ? 3 : level >= 5 ? 2 : 1;
    dice = dice.replace(/^1d/, `${n}d`);
  }
  return dice.replace('+mod', mod >= 0 ? `+${mod}` : `${mod}`);
}
