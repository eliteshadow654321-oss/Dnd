// SRD 5.1 spells of 4th to 9th level, one line each in our own words.
// name | level | school | classes | time | range | text | dice | kind (heal, attack) | extra dice per higher slot
const ROWS = `
Arcane Eye|4|Divination|WA|A|30 ft|An invisible floating eye shows you what it sees for 1 hour (concentration).
Banishment|4|Abjuration|CPSKW|A|60 ft|Cha save or the creature vanishes to another plane for 1 minute (concentration).
Black Tentacles|4|Conjuration|W|A|90 ft|Tentacles fill a 20-ft square: Dex save or 3d6 bludgeoning and restrained (concentration, 1 minute).|3d6
Blight|4|Necromancy|DSKW|A|30 ft|Drain the life from a creature: Con save, 8d8 necrotic (half on a success).|8d8||1d8
Compulsion|4|Enchantment|B|A|30 ft|Creatures you choose: Wis save or you decide which way they walk (concentration, 1 minute).
Confusion|4|Enchantment|BDSW|A|90 ft|10-ft sphere: Wis save or act at random each turn (concentration, 1 minute).
Conjure Minor Elementals|4|Conjuration|DW|1 minute|90 ft|Call up to eight small elementals that obey you for 1 hour (concentration).
Conjure Woodland Beings|4|Conjuration|DR|A|60 ft|Call up to eight fey creatures that obey you for 1 hour (concentration).
Control Water|4|Transmutation|CDW|A|300 ft|Part, flood, redirect or swirl a large area of water for 10 minutes (concentration).
Death Ward|4|Abjuration|CP|A|Touch|The next time the creature would drop to 0 hit points within 8 hours, it stays at 1 instead.
Dimension Door|4|Conjuration|BSKW|A|500 ft|Teleport yourself and one willing creature to any spot in range.
Divination|4|Divination|C|A|Self|Ask your god one question about something in the next 7 days and get a truthful hint. Ritual.
Dominate Beast|4|Enchantment|DS|A|60 ft|Wis save or a beast obeys your commands for 1 minute (concentration).
Fabricate|4|Transmutation|WA|10 minutes|120 ft|Turn raw materials into a finished object of the same stuff.
Faithful Hound|4|Conjuration|WA|A|30 ft|An unseen guard dog barks at strangers and bites them for 4d8 for 8 hours.|4d8|attack
Fire Shield|4|Evocation|W|A|Self|For 10 minutes you resist cold or fire, and anyone who hits you up close takes 2d8.|2d8
Freedom of Movement|4|Abjuration|BCDRA|A|Touch|For 1 hour the creature can’t be slowed, held or restrained by magic or difficult ground.
Giant Insect|4|Transmutation|D|A|30 ft|Turn small insects into giant ones that obey you for 10 minutes (concentration).
Greater Invisibility|4|Illusion|BSW|A|Touch|Invisible for 1 minute, even while attacking or casting (concentration).
Guardian of Faith|4|Conjuration|C|A|30 ft|A huge spectral guardian for 8 hours. Enemies who come near: Dex save, 20 radiant (half on a success).
Hallucinatory Terrain|4|Illusion|BDKW|10 minutes|300 ft|Make natural ground look like a different kind of land for 24 hours.
Ice Storm|4|Evocation|DSW|A|300 ft|Hail in a 20-ft cylinder: Dex save, 2d8 bludgeoning and 4d6 cold (half on a success). The ground turns slippery.|2d8+4d6||1d8
Locate Creature|4|Divination|BCDPRW|A|Self|Sense the direction to a creature you know within 1,000 ft for 1 hour (concentration).
Phantasmal Killer|4|Illusion|W|A|120 ft|Its worst fear made real: Wis save or frightened and 4d10 psychic each turn (concentration, 1 minute).|4d10||1d10
Polymorph|4|Transmutation|BDSW|A|60 ft|Turn a creature into a beast for 1 hour; Wis save if it’s unwilling (concentration).
Private Sanctum|4|Abjuration|WA|10 minutes|120 ft|Seal an area against spying, sound and teleporting for 24 hours.
Resilient Sphere|4|Evocation|WA|A|30 ft|Dex save or enclosed in an unbreakable bubble for 1 minute (concentration).
Secret Chest|4|Conjuration|WA|A|Touch|Hide a chest on another plane and call it back whenever you like.
Stone Shape|4|Transmutation|CDWA|A|Touch|Mold a piece of stone up to 5 ft across into any shape.
Stoneskin|4|Abjuration|DRSWA|A|Touch|Resistance to nonmagical weapon damage for 1 hour (concentration).
Wall of Fire|4|Evocation|DSW|A|120 ft|A wall of flame up to 60 ft long: Dex save, 5d8 fire (half on a success), and again for passing through (concentration, 1 minute).|5d8||1d8
Animate Objects|5|Transmutation|BSWA|A|120 ft|Bring up to ten objects to life to fight for you for 1 minute (concentration).
Antilife Shell|5|Abjuration|D|A|Self|A 10-ft barrier that living creatures can’t cross for 1 hour (concentration).
Arcane Hand|5|Evocation|WA|A|120 ft|A giant hand of force punches, pushes, grabs or shields for 1 minute (concentration).|4d8|attack|2d8
Awaken|5|Transmutation|BD|8 hours|Touch|Give a beast or plant a mind and speech. It’s charmed by you for 30 days.
Cloudkill|5|Conjuration|SW|A|120 ft|Rolling poison fog in a 20-ft sphere: Con save, 5d8 poison (half on a success) (concentration, 10 minutes).|5d8||1d8
Commune|5|Divination|C|1 minute|Self|Ask your god three yes-or-no questions. Ritual.
Commune with Nature|5|Divination|DR|1 minute|Self|Learn three facts about the land for miles around. Ritual.
Cone of Cold|5|Evocation|SW|A|60-ft cone|A blast of icy air: Con save, 8d8 cold (half on a success).|8d8||1d8
Conjure Elemental|5|Conjuration|DW|1 minute|90 ft|Call an elemental that obeys you for 1 hour (concentration).
Contact Other Plane|5|Divination|KW|1 minute|Self|Ask a distant power five questions, after an Int save against madness. Ritual.
Contagion|5|Necromancy|CD|A|Touch|Melee spell attack that infects the target with a terrible disease.
Creation|5|Illusion|SWA|1 minute|30 ft|Make an object from shadow, up to a 5-ft cube. Harder materials fade sooner.
Dispel Evil and Good|5|Abjuration|CP|A|Self|Fiends, fey, undead and their kind attack you with disadvantage for 1 minute (concentration).
Dominate Person|5|Enchantment|BSW|A|60 ft|Wis save or a humanoid obeys your commands for 1 minute (concentration).
Dream|5|Illusion|BKW|1 minute|Unlimited|Visit someone’s dreams to talk, or send a nightmare that steals their rest.
Flame Strike|5|Evocation|C|A|60 ft|A column of holy fire, 10 ft across: Dex save, 4d6 fire and 4d6 radiant (half on a success).|8d6||1d6
Geas|5|Enchantment|BCDPW|1 minute|60 ft|Wis save or bound to follow one command for 30 days, with 5d10 psychic for disobeying.
Greater Restoration|5|Abjuration|BCDA|A|Touch|End a curse, charm, petrification, or one level of exhaustion.
Hallow|5|Evocation|C|24 hours|Touch|Make a place holy (or unholy), keeping out certain creatures and adding one more effect.
Hold Monster|5|Enchantment|BSKW|A|90 ft|Wis save or any creature is paralyzed for 1 minute (concentration).
Insect Plague|5|Conjuration|CDS|A|300 ft|Biting locusts in a 20-ft sphere: Con save, 4d10 piercing (half on a success) (concentration, 10 minutes).|4d10||1d10
Legend Lore|5|Divination|BCW|10 minutes|Self|Learn the famous stories about a person, place or object.
Mass Cure Wounds|5|Evocation|BCD|A|60 ft|Up to six creatures in a 30-ft sphere each regain 3d8 plus your modifier.|3d8+mod|heal|1d8
Mislead|5|Illusion|BW|A|Self|Turn invisible while a double of you walks and talks for 1 hour (concentration).
Modify Memory|5|Enchantment|BW|A|30 ft|Wis save or you rewrite up to 10 minutes of its memory (concentration).
Passwall|5|Transmutation|W|A|30 ft|Open a passage up to 20 ft deep through a wall for 1 hour.
Planar Binding|5|Abjuration|BCDW|1 hour|60 ft|Cha save or a fiend, fey, celestial or elemental serves you for 24 hours.
Raise Dead|5|Necromancy|BCP|1 hour|Touch|Bring back someone who died within 10 days.
Reincarnate|5|Transmutation|D|1 hour|Touch|Bring back someone dead up to 10 days, in a brand-new body.
Scrying|5|Divination|BCDKW|10 minutes|Self|Watch and hear a creature anywhere, if it fails a Wis save (concentration, 10 minutes).
Seeming|5|Illusion|BSW|A|30 ft|Change how any number of creatures look for 8 hours.
Telekinesis|5|Transmutation|SW|A|60 ft|Move creatures or things up to 1,000 pounds with your mind for 10 minutes (concentration).
Telepathic Bond|5|Divination|W|A|30 ft|Up to eight friends share thoughts for 1 hour. Ritual.
Teleportation Circle|5|Conjuration|BSW|1 minute|10 ft|Open a portal to a permanent circle you know.
Tree Stride|5|Conjuration|DR|A|Self|Step into one tree and out of another within 500 ft for 1 minute (concentration).
Wall of Force|5|Evocation|W|A|120 ft|An invisible wall nothing can get through for 10 minutes (concentration).
Wall of Stone|5|Evocation|DSWA|A|120 ft|Raise a stone wall. Hold it for 10 minutes and it’s permanent (concentration).
Blade Barrier|6|Evocation|C|A|90 ft|A wall of whirling blades: Dex save, 6d10 slashing (half on a success) (concentration, 10 minutes).|6d10
Chain Lightning|6|Evocation|SW|A|150 ft|Lightning leaps to four targets: Dex save, 10d8 lightning (half on a success).|10d8
Circle of Death|6|Necromancy|SKW|A|150 ft|Deathly energy in a 60-ft sphere: Con save, 8d6 necrotic (half on a success).|8d6||2d6
Conjure Fey|6|Conjuration|DK|1 minute|90 ft|Call a powerful fey creature that obeys you for 1 hour (concentration).
Contingency|6|Evocation|W|10 minutes|Self|Store a spell that goes off by itself when something you name happens, within 10 days.
Create Undead|6|Necromancy|CKW|1 minute|10 ft|At night, raise up to three ghouls that obey you for 24 hours.
Disintegrate|6|Transmutation|SW|A|60 ft|A green ray: Dex save or 10d6+40 force. At 0 hit points the target is dust.|10d6+40||3d6
Eyebite|6|Necromancy|BSKW|A|Self|Each turn for 1 minute, a glance makes a creature sleep, panic or sicken: Wis save (concentration).
Find the Path|6|Divination|BCD|1 minute|Self|Know the shortest way to a place you’ve heard of for 24 hours (concentration).
Flesh to Stone|6|Transmutation|KW|A|60 ft|Con save or slowly turn to stone over 1 minute (concentration).
Forbiddance|6|Abjuration|C|10 minutes|Touch|Ward a large area against teleporting and chosen kinds of creature for 24 hours. Ritual.
Freezing Sphere|6|Evocation|W|A|300 ft|An icy globe bursts 60 ft wide: Con save, 10d6 cold (half on a success).|10d6||1d6
Globe of Invulnerability|6|Abjuration|SW|A|Self|Spells of 5th level or lower can’t get in for 1 minute (concentration).
Guards and Wards|6|Abjuration|BW|10 minutes|Touch|Fill a building with fog, locked doors and tricks for 24 hours.
Harm|6|Necromancy|C|A|60 ft|A terrible sickness: Con save, 14d6 necrotic (half on a success).|14d6
Heal|6|Evocation|CD|A|60 ft|A creature regains 70 hit points and is no longer blind, deaf or sick.
Heroes’ Feast|6|Conjuration|CD|10 minutes|30 ft|A magical meal for twelve: immune to fear and poison, and more hit points, for 24 hours.
Instant Summons|6|Conjuration|W|1 minute|Touch|Mark an object, then call it to your hand from anywhere. Ritual.
Irresistible Dance|6|Enchantment|BW|A|30 ft|A creature can’t stop dancing for 1 minute; Wis save each turn to end it (concentration).
Magic Jar|6|Necromancy|W|1 minute|Self|Put your soul in a gem and take over bodies: Cha save to resist.
Mass Suggestion|6|Enchantment|BSKW|A|60 ft|Up to twelve creatures: Wis save or follow a reasonable suggestion for 24 hours.
Move Earth|6|Transmutation|DSW|A|120 ft|Reshape a 40-ft area of dirt, sand or clay over 2 hours (concentration).
Planar Ally|6|Conjuration|C|10 minutes|60 ft|Ask a higher power to send a celestial, elemental or fiend to bargain with.
Programmed Illusion|6|Illusion|BW|A|120 ft|An illusion that plays out by itself whenever its trigger happens.
Sunbeam|6|Evocation|DSW|A|60-ft line|Each turn, a beam of sunlight: Con save, 6d8 radiant (half on a success) and blinded (concentration, 1 minute).|6d8
Transport via Plants|6|Conjuration|D|A|10 ft|Open a door from one large plant to another, any distance away.
True Seeing|6|Divination|BCSKW|A|Touch|See through darkness, illusions and disguises for 1 hour.
Wall of Ice|6|Evocation|W|A|120 ft|A wall of ice: Dex save, 10d6 cold (half on a success) as it rises (concentration, 10 minutes).|10d6||2d6
Wall of Thorns|6|Conjuration|D|A|120 ft|A wall of thorns: Dex save, 7d8 piercing (half on a success) as it grows (concentration, 10 minutes).|7d8||1d8
Wind Walk|6|Transmutation|D|1 minute|30 ft|You and up to ten friends become clouds that fly 300 ft a turn for 8 hours.
Word of Recall|6|Conjuration|C|A|5 ft|You and up to five friends return at once to a holy place you’ve prepared.
Arcane Sword|7|Evocation|BW|A|60 ft|A blade of force fights for you: spell attack, 3d10 force each turn for 1 minute (concentration).|3d10|attack
Conjure Celestial|7|Conjuration|C|1 minute|90 ft|Call a celestial that helps you for 1 hour (concentration).
Delayed Blast Fireball|7|Evocation|SW|A|150 ft|A bead that grows until it bursts, 20-ft sphere: Dex save, 12d6 fire (half on a success) (concentration, 1 minute).|12d6||1d6
Divine Word|7|Evocation|C|BA|30 ft|A word of power: Cha save, or be deafened, blinded, stunned or slain, depending on hit points left.
Etherealness|7|Transmutation|BCSKW|A|Self|Walk unseen through walls on the Ethereal Plane for up to 8 hours.
Finger of Death|7|Necromancy|SKW|A|60 ft|Con save, 7d8+30 necrotic (half on a success). A person slain this way rises as your zombie.|7d8+30
Fire Storm|7|Evocation|CDS|A|150 ft|Roaring flame in ten 10-ft cubes: Dex save, 7d10 fire (half on a success).|7d10
Forcecage|7|Evocation|BKW|A|100 ft|Trap creatures in an unbreakable cage or box for 1 hour.
Magnificent Mansion|7|Conjuration|BW|1 minute|300 ft|Open a door to a grand house with food and servants for 24 hours.
Mirage Arcane|7|Illusion|BDW|10 minutes|Sight|Make up to a square mile look, sound and feel like somewhere else for 10 days.
Plane Shift|7|Conjuration|CDSKW|A|Touch|Take up to eight others to another plane, or banish one creature: Cha save.
Prismatic Spray|7|Evocation|SW|A|60-ft cone|Colored rays, a random one per creature: Dex save, 10d6 of some kind (half on a success), or stranger effects.|10d6
Project Image|7|Illusion|BW|A|500 miles|Send a copy of yourself to see, hear and speak for you for 24 hours (concentration).
Regenerate|7|Transmutation|BCD|1 minute|Touch|Heal 4d8+15, then 1 hit point a turn for 1 hour. Lost limbs grow back.|4d8+15|heal
Resurrection|7|Necromancy|BC|1 hour|Touch|Bring back someone who died up to a century ago.
Reverse Gravity|7|Transmutation|DSW|A|100 ft|Everything in a 50-ft circle falls upward; Dex save to grab on (concentration, 1 minute).
Sequester|7|Transmutation|W|A|Touch|Hide a willing creature or object from sight and magic until something you name happens.
Simulacrum|7|Illusion|W|12 hours|Touch|Make a loyal copy of a creature out of snow, with half its hit points.
Symbol|7|Abjuration|BCW|1 minute|Touch|Draw a hidden rune that harms, stuns, frightens or maddens whoever sets it off.
Teleport|7|Conjuration|BSW|A|10 ft|Whisk up to nine creatures anywhere you know. The better you know it, the safer the landing.
Animal Shapes|8|Transmutation|D|A|30 ft|Turn willing friends into beasts, changing them each turn, for 24 hours (concentration).
Antimagic Field|8|Abjuration|CW|A|Self|No magic works within 10 ft of you for 1 hour (concentration).
Antipathy/Sympathy|8|Enchantment|DW|1 hour|60 ft|A place or thing drives away or draws in a kind of creature for 10 days: Wis save.
Clone|8|Necromancy|W|1 hour|Touch|Grow a spare body. If the original dies, the soul moves in.
Control Weather|8|Transmutation|CDW|10 minutes|Self|Choose the weather for 5 miles around for 8 hours (concentration).
Demiplane|8|Conjuration|KW|A|60 ft|Open a door to a small empty room outside the world for 1 hour.
Dominate Monster|8|Enchantment|BSKW|A|60 ft|Wis save or any creature obeys your commands for 1 hour (concentration).
Earthquake|8|Evocation|CDS|A|500 ft|The ground shakes in a 100-ft circle: Dex save or fall, with cracks and falling buildings (concentration, 1 minute).
Feeblemind|8|Enchantment|BDKW|A|150 ft|4d6 psychic, and an Int save or its mind is shattered for 30 days.|4d6
Glibness|8|Transmutation|BK|A|Self|Your Charisma checks can’t roll lower than 15 for 1 hour, and magic can’t catch you lying.
Holy Aura|8|Abjuration|C|A|Self|Friends within 30 ft have advantage on saves, and enemies attack them with disadvantage, for 1 minute (concentration).
Incendiary Cloud|8|Conjuration|SW|A|150 ft|Burning smoke in a 20-ft sphere: Dex save, 10d8 fire (half on a success) (concentration, 1 minute).|10d8
Maze|8|Conjuration|W|A|60 ft|Send a creature into a maze for up to 10 minutes, until it finds its way out (concentration).
Mind Blank|8|Abjuration|BW|A|Touch|No mind reading, charm or psychic damage for 24 hours.
Power Word Stun|8|Enchantment|BSKW|A|60 ft|A creature with 150 hit points or fewer is stunned until it makes a Con save.
Sunburst|8|Evocation|DSW|A|150 ft|Blazing light in a 60-ft sphere: Con save, 12d6 radiant (half on a success) and blinded.|12d6
Astral Projection|9|Necromancy|CKW|1 hour|10 ft|Send your spirit and up to eight others to the Astral Plane.
Foresight|9|Divination|BDKW|1 minute|Touch|For 8 hours the creature has advantage on everything, and attacks against it have disadvantage.
Gate|9|Conjuration|CSW|A|60 ft|Open a portal to another plane, and even pull a named creature through, for 1 minute (concentration).
Imprisonment|9|Abjuration|KW|1 minute|30 ft|Wis save or trapped forever: buried, asleep, or shrunk inside a gem.
Mass Heal|9|Evocation|C|A|60 ft|Share out 700 hit points of healing among creatures you can see, and cure their sickness.
Meteor Swarm|9|Evocation|SW|A|1 mile|Four 40-ft blasts: Dex save, 20d6 fire and 20d6 bludgeoning (half on a success).|40d6
Power Word Kill|9|Enchantment|BSKW|A|60 ft|A creature with 100 hit points or fewer dies.
Prismatic Wall|9|Abjuration|W|A|60 ft|A wall of seven colored layers, each with its own nasty effect, for 10 minutes.
Shapechange|9|Transmutation|DW|A|Self|Become almost any creature, and change again each turn, for 1 hour (concentration).
Storm of Vengeance|9|Conjuration|D|A|Sight|A huge storm grows worse every round: thunder, acid, lightning, hail (concentration, 1 minute).|2d6
Time Stop|9|Transmutation|SW|A|Self|Take 1d4+1 turns in a row while time stands still for everyone else.
True Polymorph|9|Transmutation|BKW|A|30 ft|Turn a creature or object into another for 1 hour, or for good if you hold it that long; Wis save (concentration).
True Resurrection|9|Necromancy|CD|1 hour|Touch|Bring back anyone who died within 200 years, whole and healthy, even with no body.
Weird|9|Illusion|W|A|120 ft|Nightmares in a 30-ft sphere: Wis save or frightened and 4d10 psychic each turn (concentration, 1 minute).|4d10
Wish|9|Conjuration|SW|A|Self|Copy any spell of 8th level or lower, or say a wish out loud. Bigger wishes can backfire.
`;
const TIME = { A: '1 action', BA: '1 bonus action', R: '1 reaction' };
export const HIGH_SPELLS = ROWS.trim().split('\n').map((row) => {
  const [name, level, school, classes, time, range, text, dice, kind, up] = row.split('|');
  return { name, level: Number(level), school, classes, time: TIME[time] || time, range, text, ...(dice ? { roll: { dice, ...(kind ? { [kind]: true } : {}), ...(up ? { up } : {}) } } : {}) };
});

/** Popular picks at each level, suggested first in the builder. */
export const FAVORITES = ['Misty Step', 'Spiritual Weapon', 'Hold Person', 'Invisibility', 'Scorching Ray', 'Moonbeam', 'Aid', 'Lesser Restoration', 'Pass without Trace', 'Web', 'Heat Metal', 'Suggestion',
  'Fireball', 'Counterspell', 'Spirit Guardians', 'Revivify', 'Call Lightning', 'Fly', 'Haste', 'Hypnotic Pattern', 'Mass Healing Word', 'Dispel Magic', 'Conjure Animals',
  'Polymorph', 'Greater Invisibility', 'Banishment', 'Dimension Door', 'Wall of Fire', 'Guardian of Faith', 'Ice Storm', 'Blight', 'Freedom of Movement', 'Death Ward', 'Stoneskin',
  'Cone of Cold', 'Hold Monster', 'Mass Cure Wounds', 'Flame Strike', 'Wall of Force', 'Animate Objects', 'Greater Restoration', 'Insect Plague', 'Raise Dead', 'Tree Stride', 'Scrying',
  'Chain Lightning', 'Heal', 'Disintegrate', 'Sunbeam', 'Circle of Death', 'Mass Suggestion', 'True Seeing', 'Heroes’ Feast', 'Teleport', 'Fire Storm', 'Finger of Death', 'Regenerate', 'Plane Shift', 'Forcecage',
  'Sunburst', 'Dominate Monster', 'Power Word Stun', 'Holy Aura', 'Earthquake', 'Wish', 'Meteor Swarm', 'Mass Heal', 'Foresight', 'Storm of Vengeance', 'Power Word Kill', 'Time Stop'];
