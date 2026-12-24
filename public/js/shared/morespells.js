// More spells. FREE rows are SRD 5.1. BOOK rows are from published books: name, numbers and who can learn them,
// with a one-line reminder in our own words. The full text is in the book, or on the wiki page each one links to.
// name | level | school | classes | time | range | reminder | dice | kind | extra dice per higher slot
// classes: A artificer, B bard, C cleric, D druid, P paladin, R ranger, S sorcerer, K warlock, W wizard
const FREE = `
Floating Disk|1|Conjuration|W|A|30 ft|A floating plate of force follows you and carries 500 pounds for 1 hour. Ritual.
Animal Messenger|2|Enchantment|BDR|A|30 ft|A tiny animal carries a 25-word message to someone for 24 hours. Ritual.
Branding Smite|2|Evocation|P|BA|Self|Your next hit deals 2d6 more radiant and makes the target glow (concentration, 1 minute).|2d6||1d6
Locate Animals or Plants|2|Divination|BDR|A|Self|Learn where the nearest animal or plant of one kind is, within 5 miles. Ritual.
Magic Aura|2|Illusion|W|A|Touch|Disguise how a creature or object looks to divination magic for 24 hours.
Spike Growth|2|Transmutation|DR|A|150 ft|Hidden thorns fill a 20-ft circle: 2d4 piercing for every 5 ft walked (concentration, 10 minutes).|2d4
Warding Bond|2|Abjuration|C|A|Touch|A friend gets +1 AC and saves and resists all damage for 1 hour, but you take the same damage they do.
Meld into Stone|3|Transmutation|CDR|A|Touch|Step inside a rock and hide there for 8 hours. Ritual.
Nondetection|3|Abjuration|BRW|A|Touch|Hide a creature, place or thing from divination magic for 8 hours.
Phantom Steed|3|Illusion|W|1 minute|30 ft|Summon a ghostly horse that runs 100 ft a turn for 1 hour. Ritual.
Plant Growth|3|Transmutation|BDR|A|150 ft|Plants grow thick and slow everyone down, or spend 8 hours to bless the harvest.
Speak with Plants|3|Transmutation|BDR|A|Self|Plants within 30 ft can talk to you and help a little for 10 minutes.
Tiny Hut|3|Evocation|BW|1 minute|Self|A dome keeps you and nine friends warm, dry and safe for 8 hours. Ritual.
Wind Wall|3|Evocation|DR|A|120 ft|A wall of wind: Str save, 3d8 bludgeoning (half on a success). Arrows can’t get through (concentration, 1 minute).|3d8`;

const BOOK = `
Blade Ward|0|Abjuration|BSKW|A|Self|Resist weapon damage until the end of your next turn.
Booming Blade|0|Evocation|ASKW|A|Self|Hit with a weapon; if the target then moves it takes thunder damage. Grows with level.
Control Flames|0|Transmutation|DSW|A|60 ft|Grow, shrink, color or shape a small fire.
Create Bonfire|0|Conjuration|ADSKW|A|60 ft|A fire on the ground: Dex save or 1d8 fire (concentration, 1 minute).|1d8|scales
Friends|0|Enchantment|BSKW|A|Self|Advantage on Charisma checks with one creature for 1 minute. It knows afterwards (concentration).
Frostbite|0|Evocation|ADSKW|A|60 ft|Con save or 1d6 cold and disadvantage on its next weapon attack.|1d6|scales
Green-Flame Blade|0|Evocation|ASKW|A|Self|Hit with a weapon, and fire leaps to a second creature. Grows with level.
Gust|0|Transmutation|DSW|A|30 ft|A puff of wind pushes a creature or a small object.
Infestation|0|Conjuration|DSKW|A|30 ft|Con save or 1d6 poison and it stumbles 5 ft in a random direction.|1d6|scales
Lightning Lure|0|Evocation|ASKW|A|Self|Str save or it’s pulled 10 ft closer and takes 1d8 lightning if it’s next to you.|1d8|scales
Magic Stone|0|Transmutation|ADK|BA|Touch|Three pebbles become magic ammo: spell attack for 1d6+mod bludgeoning.|1d6+mod|attack
Mind Sliver|0|Enchantment|SKW|A|60 ft|Int save or 1d6 psychic and 1d4 off its next save.|1d6|scales
Mold Earth|0|Transmutation|DSW|A|30 ft|Move, shape or color a 5-ft patch of dirt or stone.
Primal Savagery|0|Transmutation|D|A|Self|Your teeth or nails grow: melee spell attack for 1d10 acid.|1d10|scales attack
Sapping Sting|0|Necromancy|W|A|30 ft|Con save or 1d4 necrotic and knocked down.|1d4|scales
Shape Water|0|Transmutation|DSW|A|30 ft|Move, freeze, color or shape a 5-ft cube of water.
Sword Burst|0|Conjuration|ASKW|A|Self|Ghostly blades spin around you: Dex save or 1d6 force to everyone next to you.|1d6|scales
Thorn Whip|0|Transmutation|AD|A|30 ft|Melee spell attack for 1d6 piercing, and it’s pulled 10 ft closer.|1d6|scales attack
Thunderclap|0|Evocation|ABDSKW|A|5 ft|A burst of noise: Con save or 1d6 thunder to everyone next to you.|1d6|scales
Toll the Dead|0|Necromancy|CKW|A|60 ft|Wis save or 1d8 necrotic. It’s d12s if the target is already hurt.|1d8|scales
Word of Radiance|0|Evocation|C|A|5 ft|Con save or 1d6 radiant to the creatures you choose next to you.|1d6|scales
Absorb Elements|1|Abjuration|ADRSW|R|Self|Resist the elemental damage that just hit you, and add 1d6 of it to your next melee hit.|1d6||1d6
Armor of Agathys|1|Abjuration|K|A|Self|5 temporary hit points for 1 hour, and anyone who hits you up close takes 5 cold.
Arms of Hadar|1|Conjuration|K|A|10 ft|Dark tendrils around you: Str save, 2d6 necrotic (half on a success) and no reactions.|2d6||1d6
Beast Bond|1|Divination|DR|A|Touch|Share thoughts with a friendly beast and help it fight for 10 minutes (concentration).
Catapult|1|Transmutation|ASW|A|60 ft|Fling an object up to 5 pounds: Dex save or 3d8 bludgeoning.|3d8||1d8
Cause Fear|1|Necromancy|KW|A|60 ft|Wis save or frightened of you for 1 minute (concentration).
Ceremony|1|Abjuration|CP|1 hour|Touch|Hold a wedding, funeral, coming of age or another holy rite, with a small blessing. Ritual.
Chaos Bolt|1|Evocation|S|A|120 ft|Spell attack for 2d8+1d6 of a random kind, and it can leap to someone else.|2d8+1d6|attack|1d6
Chromatic Orb|1|Evocation|SW|A|90 ft|Spell attack for 3d8 of an element you choose.|3d8|attack|1d8
Compelled Duel|1|Enchantment|P|BA|30 ft|Wis save or it has trouble attacking anyone but you (concentration, 1 minute).
Dissonant Whispers|1|Enchantment|B|A|60 ft|Wis save, 3d6 psychic (half on a success), and on a fail it runs from you.|3d6||1d6
Distort Value|1|Illusion|BSKW|1 minute|Touch|Make an object look worth twice as much, or half, for 8 hours.
Earth Tremor|1|Evocation|BDSW|A|10 ft|The ground shakes around you: Dex save or 1d6 bludgeoning and knocked down.|1d6||1d6
Ensnaring Strike|1|Conjuration|R|BA|Self|Your next hit wraps the target in vines: Str save or restrained, 1d6 piercing a turn (concentration, 1 minute).|1d6||1d6
Frost Fingers|1|Evocation|W|A|15-ft cone|Con save, 2d8 cold (half on a success).|2d8||1d8
Gift of Alacrity|1|Divination|W|1 minute|Touch|A creature adds 1d8 to initiative for 8 hours.
Hail of Thorns|1|Conjuration|R|BA|Self|Your next arrow bursts into thorns: Dex save, 1d10 piercing (half on a success) around the target (concentration, 1 minute).|1d10||1d10
Hex|1|Enchantment|K|BA|90 ft|Curse a creature: your hits deal 1d6 more necrotic and it’s worse at one kind of check for 1 hour (concentration).|1d6
Ice Knife|1|Conjuration|DSW|A|60 ft|Spell attack for 1d10 piercing, then it bursts: Dex save or 2d6 cold to everyone nearby.|1d10|attack
Magnify Gravity|1|Transmutation|W|A|60 ft|10-ft sphere: Con save, 2d8 force (half on a success) and half speed.|2d8||1d8
Ray of Sickness|1|Necromancy|SW|A|60 ft|Spell attack for 2d8 poison, and it may be poisoned for a turn.|2d8|attack|1d8
Searing Smite|1|Evocation|PR|BA|Self|Your next hit deals 1d6 more fire and sets the target alight (concentration, 1 minute).|1d6||1d6
Silvery Barbs|1|Enchantment|BSW|R|60 ft|Make a creature reroll a success and take the lower roll, then give a friend advantage.
Snare|1|Abjuration|ADRW|1 minute|Touch|Set a hidden rope trap: Dex save or hang upside down, restrained, for up to 8 hours.
Caustic Brew|1|Evocation|ASW|A|30-ft line|Dex save or covered in acid, 2d4 a turn until it’s scraped off (concentration, 1 minute).|2d4||2d4
Thunderous Smite|1|Evocation|P|BA|Self|Your next hit booms for 2d6 more thunder: Str save or pushed and knocked down (concentration, 1 minute).|2d6
Witch Bolt|1|Evocation|SKW|A|30 ft|Spell attack for 1d12 lightning, and 1d12 more each turn you keep it up (concentration, 1 minute).|1d12|attack|1d12
Wrathful Smite|1|Evocation|P|BA|Self|Your next hit deals 1d6 more psychic: Wis save or frightened (concentration, 1 minute).|1d6
Zephyr Strike|1|Transmutation|R|BA|Self|Move without being hit for it, and get one big, fast strike with 1d8 more force (concentration, 1 minute).|1d8
Scorcher|2|Evocation|SW|A|30-ft line|A line of fire: Dex save, 3d8 fire (half on a success).|3d8||1d8
Air Bubble|2|Conjuration|ADRSW|A|60 ft|A globe of fresh air around a creature’s head for 24 hours.
Beast Sense|2|Divination|DR|A|Touch|See and hear through a willing beast for 1 hour. Ritual (concentration).
Borrowed Knowledge|2|Divination|BCKW|A|Self|Become trained in one skill for 1 hour.
Cloud of Daggers|2|Conjuration|BSKW|A|60 ft|Spinning blades fill a 5-ft cube: 4d4 slashing to anyone in it (concentration, 1 minute).|4d4||2d4
Cordon of Arrows|2|Transmutation|R|A|5 ft|Four arrows guard a spot for 8 hours: Dex save or 1d6 piercing for coming close.|1d6
Crown of Madness|2|Enchantment|BSKW|A|120 ft|Wis save or a humanoid attacks whoever you point it at (concentration, 1 minute).
Dragon’s Breath|2|Transmutation|SW|BA|Touch|A creature breathes a 15-ft cone each turn: Dex save, 3d6 (half on a success) (concentration, 1 minute).|3d6||1d6
Dust Devil|2|Conjuration|DSW|A|60 ft|A whirl of dust: Str save, 1d8 bludgeoning (half on a success) and pushed 10 ft (concentration, 1 minute).|1d8||1d8
Earthbind|2|Transmutation|DSKW|A|300 ft|Str save or a flying creature is brought gently to the ground (concentration, 1 minute).
Flock of Familiars|2|Conjuration|KW|1 minute|Touch|Call three familiars at once for 1 hour (concentration).
Fortune’s Favor|2|Divination|W|1 minute|60 ft|A creature can roll one extra d20 and choose, some time in the next hour.
Gift of Gab|2|Enchantment|BW|R|Self|Make people forget the last six seconds of what you said, and say something better.
Healing Spirit|2|Conjuration|DR|BA|60 ft|A spirit heals 1d6 to a creature who steps into its space, a few times over 1 minute (concentration).|1d6|heal|1d6
Immovable Object|2|Transmutation|W|A|Touch|Fix an object in place, even in midair, for 1 hour.
Kinetic Jaunt|2|Transmutation|ABSW|BA|Self|+10 ft speed, and slip past creatures freely (concentration, 1 minute).
Earthen Grasp|2|Transmutation|SW|A|30 ft|A hand of dirt grabs a creature: Str save or 2d6 bludgeoning and restrained (concentration, 1 minute).|2d6
Mind Spike|2|Divination|SKW|A|60 ft|Wis save, 3d8 psychic (half on a success), and on a fail you always know where it is for 1 hour (concentration).|3d8||1d8
Nathair’s Mischief|2|Illusion|BSW|A|60 ft|A 20-ft cube of fey pranks, a random effect each turn (concentration, 1 minute).
Phantasmal Force|2|Illusion|BSW|A|60 ft|Int save or it believes in something you imagine, which can hurt it for 1d6 psychic a turn (concentration, 1 minute).|1d6
Pyrotechnics|2|Transmutation|ABSW|A|60 ft|Turn a fire into blinding fireworks (Con save) or thick smoke.
Rime’s Binding Ice|2|Evocation|SW|A|30-ft cone|Con save, 3d8 cold (half on a success), and frozen in place on a fail.|3d8||1d8
Shadow Blade|2|Illusion|SKW|BA|Self|A sword of shadow, 2d8 psychic a hit, better in the dark (concentration, 1 minute).|2d8
Skywrite|2|Transmutation|ABDW|A|Sight|Write up to ten words in the clouds for 1 hour. Ritual (concentration).
Snowball Swarm|2|Evocation|SW|A|90 ft|Snowballs burst in a 5-ft sphere: Dex save, 3d6 cold (half on a success).|3d6||1d6
Spray of Cards|2|Conjuration|BSKW|A|15-ft cone|Razor-sharp cards: Dex save, 2d10 force (half on a success) and blinded on a fail.|2d10||1d10
Summon Beast|2|Conjuration|DR|A|90 ft|Call a beast spirit of air, land or water that fights beside you for 1 hour (concentration).
Mind Whip|2|Enchantment|SW|A|90 ft|Int save, 3d6 psychic (half on a success), and on a fail it can only move, act or use a bonus action.|3d6
Vortex Warp|2|Conjuration|ASW|A|90 ft|Con save or teleport a creature to another spot in range.
Warding Wind|2|Evocation|BDSW|A|Self|Strong wind around you deafens, scatters gas and spoils arrows (concentration, 10 minutes).
Warp Sense|2|Divination|SKW|A|Self|Sense portals and teleport magic nearby for 10 minutes (concentration).
Wither and Bloom|2|Necromancy|DSW|A|60 ft|10-ft sphere: Con save, 2d6 necrotic (half on a success), while a friend heals with a hit die.|2d6||1d6
Wristpocket|2|Conjuration|W|A|Self|Hide a small object in a pocket of nowhere for 1 hour. Ritual (concentration).
Antagonize|3|Enchantment|BSKW|A|30 ft|Wis save, 4d4 psychic (half on a success), and on a fail it lashes out at someone next to it.|4d4||1d4
Ashardalon’s Stride|3|Transmutation|ARSW|BA|Self|+20 ft speed and burn those you run past for 1d6 fire (concentration, 1 minute).|1d6||1d6
Aura of Vitality|3|Evocation|CDP|A|Self|Heal someone near you for 2d6 as a bonus action each turn (concentration, 1 minute).|2d6|heal
Blinding Smite|3|Evocation|P|BA|Self|Your next hit deals 3d8 more radiant: Con save or blinded (concentration, 1 minute).|3d8
Catnap|3|Enchantment|ABSW|A|30 ft|Three willing creatures get a short rest in 10 minutes.
Conjure Barrage|3|Conjuration|R|A|60-ft cone|One weapon becomes a storm of them: Dex save, 3d8 (half on a success).|3d8
Crusader’s Mantle|3|Evocation|P|A|Self|Friends within 30 ft deal 1d4 more radiant with weapons (concentration, 1 minute).|1d4
Elemental Weapon|3|Transmutation|ADPR|A|Touch|A weapon gets +1 to hit and 1d4 more elemental damage for 1 hour (concentration).|1d4
Enemies Abound|3|Enchantment|BSKW|A|120 ft|Int save or it can’t tell friend from foe (concentration, 1 minute).
Erupting Earth|3|Transmutation|DSW|A|120 ft|The ground bursts in a 20-ft cube: Dex save, 3d12 bludgeoning (half on a success).|3d12||1d12
Fast Friends|3|Enchantment|BCW|A|30 ft|Wis save or a humanoid does favors for you for 1 hour (concentration).
Feign Death|3|Necromancy|BCDW|A|Touch|A willing creature seems dead for 1 hour, and resists most harm. Ritual.
Flame Arrows|3|Transmutation|ADRSW|A|Touch|Twelve arrows deal 1d6 more fire for 1 hour (concentration).|1d6
Galder’s Tower|3|Conjuration|W|10 minutes|30 ft|Raise a two-story tower of your own design for 24 hours.
Hunger of Hadar|3|Conjuration|K|A|150 ft|A 20-ft sphere of cold, whispering dark: 2d6 cold, then Dex save or 2d6 acid (concentration, 1 minute).|2d6
Incite Greed|3|Enchantment|CSKW|A|30 ft|Wis save or stare, charmed, at a gem you hold (concentration, 1 minute).
Intellect Fortress|3|Abjuration|ABSKW|A|30 ft|Resist psychic damage, with advantage on mental saves, for 1 hour (concentration).
Life Transference|3|Necromancy|CW|A|30 ft|Take 4d8 necrotic yourself to heal a friend for twice that.|4d8||1d8
Lightning Arrow|3|Transmutation|R|BA|Self|Your next shot becomes lightning: 4d8, and Dex save, 2d8 (half on a success) to those nearby (concentration, 1 minute).|4d8||1d8
Minute Meteors|3|Evocation|SW|A|Self|Six tiny meteors circle you. Throw two a turn: Dex save, 2d6 fire (half on a success) (concentration, 10 minutes).|2d6
Motivational Speech|3|Enchantment|BC|1 minute|60 ft|Up to five friends get temporary hit points and courage for 1 hour.
Pulse Wave|3|Evocation|W|A|30-ft cone|Con save, 6d6 force (half on a success), and pushed or pulled 15 ft on a fail.|6d6||1d6
Spirit Shroud|3|Necromancy|CPKW|BA|Self|Your hits up close deal 1d8 more, stop healing, and slow (concentration, 1 minute).|1d8
Summon Fey|3|Conjuration|DRKW|A|90 ft|Call a fey spirit that fights beside you for 1 hour (concentration).
Summon Lesser Demons|3|Conjuration|KW|A|60 ft|A few demons appear and attack whoever is closest for 1 hour (concentration).
Summon Shadowspawn|3|Conjuration|KW|A|90 ft|Call a shadow spirit that fights beside you for 1 hour (concentration).
Summon Undead|3|Necromancy|KW|A|90 ft|Call an undead spirit that fights beside you for 1 hour (concentration).
Thunder Step|3|Conjuration|SKW|A|90 ft|Teleport with a boom where you stood: Con save, 3d10 thunder (half on a success).|3d10||1d10
Tidal Wave|3|Conjuration|DSW|A|120 ft|A crashing wave: Dex save, 4d8 bludgeoning (half on a success), and knocked down on a fail.|4d8
Tiny Servant|3|Transmutation|AW|1 minute|Touch|A tiny object grows arms and legs and obeys you for 8 hours.
Wall of Sand|3|Evocation|W|A|90 ft|A swirling wall blocks sight and slows (concentration, 10 minutes).
Wall of Water|3|Evocation|DSW|A|60 ft|A wall of water weakens arrows and fire, and can be frozen (concentration, 10 minutes).
Aura of Life|4|Abjuration|CP|A|Self|Friends within 30 ft resist necrotic damage and get up from 0 hit points (concentration, 10 minutes).
Aura of Purity|4|Abjuration|CP|A|Self|Friends within 30 ft shrug off disease, poison and most conditions (concentration, 10 minutes).
Charm Monster|4|Enchantment|BDSKW|A|30 ft|Wis save or any creature is friendly to you for 1 hour.
Elemental Bane|4|Transmutation|ADKW|A|90 ft|Con save or it loses its resistance to one element and takes 2d6 more of it (concentration, 1 minute).|2d6
Speedy Courier|4|Conjuration|KW|A|10 ft|A small air spirit delivers a chest anywhere on this plane.
Gate Seal|4|Abjuration|SKW|1 minute|60 ft|No portals or teleporting in a 30-ft cube for 24 hours.
Grasping Vine|4|Conjuration|DR|BA|30 ft|A vine drags a creature 20 ft each turn: Dex save (concentration, 1 minute).
Gravity Sinkhole|4|Evocation|W|A|120 ft|20-ft sphere: Con save, 5d10 force (half on a success), and pulled to the middle on a fail.|5d10||1d10
Guardian of Nature|4|Transmutation|DR|BA|Self|Become a fierce beast or a sturdy tree in spirit (concentration, 1 minute).
Psychic Lance|4|Enchantment|BSKW|A|120 ft|Int save, 7d6 psychic (half on a success), and stunned for a turn on a fail. Say its name and it can’t hide.|7d6||1d6
Shadow of Moil|4|Necromancy|K|A|Self|Hide in flickering shadow: hard to hit, and attackers take 2d8 necrotic (concentration, 1 minute).|2d8
Sickening Radiance|4|Evocation|SKW|A|120 ft|A sickly glow in a 30-ft sphere: Con save or 4d10 radiant and exhausted (concentration, 10 minutes).|4d10
Spirit of Death|4|Necromancy|SKW|A|60 ft|Call a reaper spirit that hunts one creature for 1 hour (concentration).
Staggering Smite|4|Evocation|P|BA|Self|Your next hit deals 4d6 more psychic: Wis save or fumbles for a turn (concentration, 1 minute).|4d6
Storm Sphere|4|Evocation|SW|A|150 ft|A ball of storm: Str save or 2d6 bludgeoning, and throw a 4d6 bolt each turn (concentration, 1 minute).|4d6||1d6
Summon Aberration|4|Conjuration|KW|A|90 ft|Call an aberrant spirit that fights beside you for 1 hour (concentration).
Summon Construct|4|Conjuration|AW|A|90 ft|Call a construct spirit that fights beside you for 1 hour (concentration).
Summon Elemental|4|Conjuration|DRW|A|90 ft|Call an elemental spirit that fights beside you for 1 hour (concentration).
Summon Greater Demon|4|Conjuration|KW|A|60 ft|Call one demon and hope it keeps obeying: it gets a Cha save each turn (concentration, 1 hour).
Vitriolic Sphere|4|Evocation|SW|A|150 ft|A ball of acid bursts 20 ft wide: Dex save, 10d4 acid (half on a success), then 5d4 more on a fail.|10d4||2d4
Watery Sphere|4|Conjuration|DSW|A|90 ft|A rolling ball of water: Str save or caught inside (concentration, 1 minute).
Banishing Smite|5|Abjuration|P|BA|Self|Your next hit deals 5d10 more force, and banishes a creature left with 50 hit points or fewer (concentration, 1 minute).|5d10
Circle of Power|5|Abjuration|P|A|Self|Friends within 30 ft get advantage on saves against magic, and take nothing on a success (concentration, 10 minutes).
Conjure Volley|5|Conjuration|R|A|150 ft|Arrows rain on a 40-ft circle: Dex save, 8d8 (half on a success).|8d8
Control Winds|5|Transmutation|DSW|A|300 ft|Command the wind in a 100-ft cube for 1 hour (concentration).
Danse Macabre|5|Necromancy|KW|A|60 ft|Up to five bodies rise and fight for you for 1 hour (concentration).
Dawn|5|Evocation|CW|A|60 ft|Sunlight fills a 30-ft cylinder: Con save, 4d10 radiant (half on a success) (concentration, 1 minute).|4d10
Destructive Wave|5|Evocation|P|A|Self|A blast around you: Con save, 5d6 thunder and 5d6 radiant or necrotic (half on a success), and knocked down on a fail.|10d6
Enervation|5|Necromancy|SKW|A|60 ft|Dex save or 4d8 necrotic each turn while it feeds you half (concentration, 1 minute).|4d8||1d8
Far Step|5|Conjuration|SKW|BA|Self|Teleport 60 ft as a bonus action every turn (concentration, 1 minute).
Holy Weapon|5|Evocation|CP|BA|Touch|A weapon deals 2d8 more radiant for 1 hour, and can end in a burst of light (concentration).|2d8
Immolation|5|Evocation|SW|A|90 ft|Dex save, 8d6 fire (half on a success), then 4d6 a turn while it burns on a fail (concentration, 1 minute).|8d6
Infernal Calling|5|Conjuration|KW|1 minute|90 ft|Call a devil, then bargain with it or fool it, for 1 hour (concentration).
Maelstrom|5|Evocation|D|A|120 ft|A whirlpool 30 ft wide: Str save or 6d6 bludgeoning and pulled in (concentration, 1 minute).|6d6
Negative Energy Flood|5|Necromancy|KW|A|60 ft|Con save, 5d12 necrotic (half on a success). Whoever it kills rises as a zombie.|5d12
Skill Empowerment|5|Transmutation|ABSW|A|Touch|Double someone’s training in one skill for 1 hour (concentration).
Steel Wind Strike|5|Conjuration|RW|A|30 ft|Vanish and strike up to five creatures: spell attack for 6d10 force each.|6d10|attack
Summon Celestial|5|Conjuration|CP|A|90 ft|Call a celestial spirit that fights beside you for 1 hour (concentration).
Summon Draconic Spirit|5|Conjuration|DSW|A|60 ft|Call a dragon spirit that fights beside you for 1 hour (concentration).
Swift Quiver|5|Transmutation|R|BA|Touch|Endless arrows, and two extra shots as a bonus action each turn (concentration, 1 minute).
Synaptic Static|5|Enchantment|BSKW|A|120 ft|20-ft sphere: Int save, 8d6 psychic (half on a success), and muddled for a minute on a fail.|8d6
Temporal Shunt|5|Transmutation|W|R|120 ft|Wis save or knock a creature out of time for a turn, wasting what it was doing.
Transmute Rock|5|Transmutation|ADW|A|120 ft|Turn rock to mud, or mud to rock, in a 40-ft cube.
Wall of Light|5|Evocation|SKW|A|120 ft|A shining wall: Con save, 4d8 radiant (half on a success), and throw beams from it (concentration, 10 minutes).|4d8||1d8
Wrath of Nature|5|Evocation|DR|A|120 ft|Trees, roots and rocks in a 60-ft cube attack your enemies (concentration, 1 minute).
Arcane Gate|6|Conjuration|SKW|A|500 ft|Two linked portals up to 500 ft apart (concentration, 10 minutes).
Bones of the Earth|6|Transmutation|D|A|120 ft|Up to six stone pillars burst from the ground, lifting or crushing: 6d6 bludgeoning.|6d6
Create Homunculus|6|Transmutation|W|1 hour|Touch|Make a tiny loyal helper from clay and your own blood.
Druid Grove|6|Abjuration|D|10 minutes|Touch|Guard a natural place with fog, vines and walking trees for 24 hours.
Platinum Shield|6|Abjuration|SW|BA|60 ft|Cover, resistance to elements, and no damage on good Dex saves for one creature (concentration, 1 minute).
Gravity Fissure|6|Evocation|W|A|100-ft line|Con save, 8d8 force (half on a success), and those nearby are pulled in.|8d8||1d8
Investiture of Flame|6|Transmutation|DSKW|A|Self|Wreathed in fire: immune to fire, burn those near, shoot lines of 4d8 (concentration, 10 minutes).|4d8
Investiture of Ice|6|Transmutation|DSKW|A|Self|Wreathed in frost: immune to cold, icy ground, breathe cones of 4d6 (concentration, 10 minutes).|4d6
Investiture of Stone|6|Transmutation|DSKW|A|Self|Skin of rock: resist weapons, shake the ground, walk through earth (concentration, 10 minutes).
Investiture of Wind|6|Transmutation|DSKW|A|Self|Fly 60 ft, foul arrows, and blast 15-ft cubes for 2d10 (concentration, 10 minutes).|2d10
Mental Prison|6|Illusion|SKW|A|60 ft|Int save, 5d10 psychic either way, and on a fail it’s trapped by what it sees (concentration, 1 minute).|5d10
Primordial Ward|6|Abjuration|D|A|Self|Resist five elements, or give that up to ignore one completely (concentration, 1 minute).
Scatter|6|Conjuration|SKW|A|30 ft|Teleport up to five creatures to spots you choose; Wis save to resist.
Soul Cage|6|Necromancy|KW|R|60 ft|Catch a dying humanoid’s soul and use it for healing, answers or luck for 8 hours.
Summon Fiend|6|Conjuration|KW|A|90 ft|Call a fiendish spirit that fights beside you for 1 hour (concentration).
Otherworldly Guise|6|Transmutation|SKW|BA|Self|Take on a holy or fiendish form with wings, +2 AC and two attacks (concentration, 1 minute).
Battle Transformation|6|Transmutation|W|A|Self|Become a warrior: 50 temporary hit points and hard hits, but no spells (concentration, 10 minutes).
Create Magen|7|Transmutation|W|1 hour|Touch|Turn a doll and quicksilver into a living servant, at a cost to yourself.
Crown of Stars|7|Evocation|SKW|A|Self|Seven stars circle you for 1 hour. Throw one a turn: spell attack for 4d12 radiant.|4d12|attack
Draconic Transformation|7|Transmutation|DSW|BA|Self|Grow dragon wings and breathe 6d8 force each turn (concentration, 1 minute).|6d8
Dream of the Blue Veil|7|Conjuration|BSKW|10 minutes|20 ft|You and eight others dream your way to another world.
Power Word Pain|7|Enchantment|SKW|A|60 ft|A creature with 100 hit points or fewer is wracked with pain and can barely move.
Temple of the Gods|7|Conjuration|C|1 hour|120 ft|A holy temple stands where you point for 24 hours.
Tether Essence|7|Necromancy|W|A|60 ft|Link two creatures: Con save, or what hurts or heals one does the same to the other for 1 hour (concentration).
Whirlwind|7|Evocation|DW|A|300 ft|A moving tornado: Dex save, 10d6 bludgeoning (half on a success), and swept up on a fail (concentration, 1 minute).|10d6
Horrid Wilting|8|Necromancy|SW|A|150 ft|Pull the water out of everything in a 30-ft cube: Con save, 12d8 necrotic (half on a success).|12d8
Dark Star|8|Evocation|W|A|150 ft|A sphere of crushing dark: Con save, 8d10 force (half on a success) (concentration, 1 minute).|8d10
Illusory Dragon|8|Illusion|W|A|120 ft|A huge shadow dragon frightens and breathes for 7d6: Int save, half on a success (concentration, 1 minute).|7d6
Maddening Darkness|8|Evocation|KW|A|150 ft|Whispering dark in a 60-ft sphere: Wis save, 8d8 psychic (half on a success) (concentration, 10 minutes).|8d8
Mighty Fortress|8|Conjuration|W|1 minute|1 mile|A stone fortress rises, servants and food included, for 7 days.
Reality Break|8|Conjuration|W|A|60 ft|Wis save or a creature is lost between worlds, with a random horror each turn (concentration, 1 minute).
Telepathy|8|Evocation|W|A|Unlimited|Share thoughts with someone you know anywhere on this plane for 24 hours.
Tsunami|8|Conjuration|D|1 minute|Sight|A wall of water 300 ft long: Str save, 6d10 bludgeoning (half on a success), and it keeps rolling (concentration, 6 rounds).|6d10
Blade of Disaster|9|Conjuration|SKW|BA|60 ft|A tear in space strikes twice a turn: spell attack for 4d12 force, critting on 18 or more (concentration, 1 minute).|4d12|attack
Invulnerability|9|Abjuration|W|A|Self|Nothing can hurt you for 10 minutes (concentration).
Mass Polymorph|9|Transmutation|BSW|A|120 ft|Turn up to ten creatures into beasts for 1 hour; Wis save if unwilling (concentration).
Power Word Heal|9|Evocation|BC|A|Touch|A creature regains all its hit points and shakes off most conditions.
Psychic Scream|9|Enchantment|BSKW|A|90 ft|Up to ten creatures: Int save, 14d6 psychic (half on a success), and stunned on a fail.|14d6
Ravenous Void|9|Evocation|W|A|1000 ft|A black hole pulls in everything for 100 ft: 5d10 force a turn (concentration, 1 minute).|5d10
Time Ravage|9|Necromancy|W|A|90 ft|Con save, 10d12 necrotic (half on a success), and on a fail it ages to within 30 days of death.|10d12`;

const TIME = { A: '1 action', BA: '1 bonus action', R: '1 reaction' };
// pages whose address keeps the wizard's name we leave off
const PAGE = { 'Floating Disk': 'tensers-floating-disk', 'Magic Aura': 'nystuls-magic-aura', 'Tiny Hut': 'leomunds-tiny-hut', 'Caustic Brew': 'tashas-caustic-brew', Scorcher: 'aganazzars-scorcher', 'Earthen Grasp': 'maximillians-earthen-grasp', 'Snowball Swarm': 'snillocs-snowball-swarm', 'Mind Whip': 'tashas-mind-whip',
  'Minute Meteors': 'melfs-minute-meteors', 'Speedy Courier': 'galders-speedy-courier', 'Psychic Lance': 'raulothims-psychic-lance', 'Platinum Shield': 'fizbans-platinum-shield', 'Otherworldly Guise': 'tashas-otherworldly-guise', 'Battle Transformation': 'tensers-transformation', 'Horrid Wilting': 'abi-dalzims-horrid-wilting' };
const slug = (s) => s.toLowerCase().replace(/[’']/g, '').replace(/[^a-z0-9]+/g, '-');
const read = (rows, book) => rows.trim().split('\n').map((row) => {
  const [name, level, school, classes, time, range, text, dice, kind = '', up] = row.split('|');
  const flags = Object.fromEntries(kind.split(' ').filter(Boolean).map((k) => [k, true]));
  return { name, level: Number(level), school, classes, time: TIME[time] || time, range, text, ...(book ? { book: true, page: `https://dnd5e.wikidot.com/spell:${PAGE[name] || slug(name)}` } : {}), ...(dice ? { roll: { dice, ...flags, ...(up ? { up } : {}) } } : {}) };
});
export const MORE_SPELLS = [...read(FREE, false), ...read(BOOK, true)];
